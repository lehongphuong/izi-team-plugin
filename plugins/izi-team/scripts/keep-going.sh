#!/usr/bin/env bash
# Stop hook: không cho phiên điều phối dừng khi vòng lặp /team chưa xong — NHƯNG không ép khi
# đang có agent nền chạy (harness tự đánh thức phiên khi agent xong) và không ép phiên phụ.
# Claude Code gọi script này mỗi khi Claude định kết thúc lượt. Nếu in ra
# {"decision":"block","reason":"..."} thì Claude phải tiếp tục làm theo reason.
# Cho dừng khi:
#   - không có qa/STATE.md, hoặc STATUS: DONE | NEED_HUMAN (DONE → tắt máy ảo của dự án một lần);
#   - có qa/.pm-sessions mà session_id không nằm trong đó (phiên phụ của người dùng);
#   - có file trong qa/.agents/ (pm-guard.sh ghi ở SubagentStart, xoá ở SubagentStop) của phiên
#     này, sửa trong 3 giờ qua. File cũ hơn 3 giờ là rác → xoá.
# Còn lại → block. Bộ đếm MAX_CONTINUES chỉ tăng khi thật sự block.
# Mọi nhánh khi có STATE: STATE > 16KB và có state-trim.sh cạnh script này → chạy (im lặng).
# Lỗi đọc JSON / thiếu python3 → hành xử như bản cũ (block khi chưa xong). Luôn exit 0.

IN=$(cat 2>/dev/null) || IN=""
DIR=$(cd "$(dirname "$0")" 2>/dev/null && pwd)
MAX_CONTINUES=${TEAM_MAX_CONTINUES:-200}
case "$MAX_CONTINUES" in ''|*[!0-9]*) MAX_CONTINUES=200 ;; esac

re_cwd='"cwd"[[:space:]]*:[[:space:]]*"([^"]*)"'
JCWD=""; [[ $IN =~ $re_cwd ]] && JCWD=${BASH_REMATCH[1]}

# gốc dự án có qa/STATE.md: CLAUDE_PROJECT_DIR → cwd của hook → thư mục hiện tại, đi ngược lên ≤8 cấp
ROOT=""
for b in "$CLAUDE_PROJECT_DIR" "$JCWD" "$PWD"; do
  p=$b; i=0
  while [ -n "$p" ] && [ "$i" -lt 8 ]; do
    if [ -f "$p/qa/STATE.md" ]; then ROOT=$p; break 2; fi
    q=${p%/*}; [ -n "$q" ] || q=/
    [ "$q" = "$p" ] && break
    p=$q; i=$((i+1))
  done
done

# Không có vòng lặp /team đang chạy -> cho dừng bình thường
[ -n "$ROOT" ] || exit 0
STATE="$ROOT/qa/STATE.md"
COUNTER="$ROOT/qa/.team-continues"

trim() {
  [ -f "$DIR/state-trim.sh" ] || return 0
  local sz
  sz=$(( $(wc -c < "$STATE" 2>/dev/null) + 0 ))
  [ "$sz" -gt 16384 ] || return 0
  (cd "$ROOT" && bash "$DIR/state-trim.sh") </dev/null >/dev/null 2>&1 || true
}

# STATUS: DONE → tắt máy ảo của dự án MỘT lần (device.sh up xoá dấu qa/.devices-released). Chạy nền, im lặng.
release_devices() {
  [ -f "$DIR/device.sh" ] && [ -f "$ROOT/qa/.devices" ] || return 0
  [ -e "$ROOT/qa/.devices-released" ] && return 0
  : > "$ROOT/qa/.devices-released" 2>/dev/null || return 0
  (cd "$ROOT" && IZI_PROJECT_DIR="$ROOT" nohup bash "$DIR/device.sh" down all </dev/null >/dev/null 2>&1 &) 2>/dev/null
  return 0
}

# STATUS: DONE → dọn đĩa MỘT lần mỗi đợt: gỡ worktree đã merge/đã push, DerivedData mồ côi; đĩa thấp thì
# thêm máy ảo izi-* bỏ quên + cache. Chạy nền, im lặng (log qa/.disk-cleaned). /team đợt mới xoá dấu này.
cleanup_disk() {
  [ -f "$DIR/disk.sh" ] || return 0
  [ -e "$ROOT/qa/.disk-cleaned" ] && return 0
  : > "$ROOT/qa/.disk-cleaned" 2>/dev/null || return 0
  (cd "$ROOT" && IZI_PROJECT_DIR="$ROOT" IZI_WT_MIN_AGE_MIN=5 nohup bash "$DIR/disk.sh" auto </dev/null >"$ROOT/qa/.disk-cleaned" 2>&1 &) 2>/dev/null
  return 0
}

# Đã xong hoặc cần người thật -> cho dừng
if grep -qE '^STATUS:[[:space:]]*(DONE|NEED_HUMAN)' "$STATE" 2>/dev/null; then
  rm -f "$COUNTER"
  grep -qE '^STATUS:[[:space:]]*DONE' "$STATE" 2>/dev/null && { release_devices; cleanup_disk; }
  trim
  exit 0
fi

DEC=""
if command -v python3 >/dev/null 2>&1; then
  DEC=$(printf '%s' "$IN" | KG_QA="$ROOT/qa" python3 -I -S -c '
import sys, os, json, time
def decide():
    try: d = json.loads(sys.stdin.read())
    except Exception: return "block"
    if not isinstance(d, dict): return "block"
    qa = os.environ.get("KG_QA") or ""
    if not qa: return "block"
    sid = "".join(str(d.get("session_id") or "").split())
    sp = os.path.join(qa, ".pm-sessions")
    if sid and os.path.isfile(sp):
        try:
            with open(sp, encoding="utf-8", errors="replace") as f: have = set(l.strip() for l in f)
            if sid not in have: return "allow:other-session"
        except Exception: pass
    ad = os.path.join(qa, ".agents")
    try: names = os.listdir(ad)
    except Exception: names = []
    now, live = time.time(), False
    for n in names:
        p = os.path.join(ad, n)
        try:
            if not os.path.isfile(p): continue
            if now - os.path.getmtime(p) > 3 * 3600:
                os.remove(p); continue
            fs = ""
            with open(p, encoding="utf-8", errors="replace") as f:
                for l in f:
                    if l.startswith("session_id="): fs = l.split("=", 1)[1].strip()
            # agent của phiên khác (vd. phiên điều phối cũ đã chết) không giữ phiên này
            if not fs or not sid or fs == sid: live = True
        except Exception: continue
    return "allow:agents" if live else "block"
try: print(decide())
except Exception: print("block")
' 2>/dev/null)
fi

case "$DEC" in
  allow*) trim; exit 0 ;;
esac

# Chống chạy vô hạn — chỉ đếm khi thật sự block
n=0; [ -f "$COUNTER" ] && n=$(cat "$COUNTER" 2>/dev/null)
case "$n" in ''|*[!0-9]*) n=0 ;; esac
n=$((n+1)); echo "$n" > "$COUNTER" 2>/dev/null
trim
if [ "$n" -gt "$MAX_CONTINUES" ]; then
  echo "{\"decision\":\"block\",\"reason\":\"Đã tiếp tục $n lần. Ghi STATUS: NEED_HUMAN vào qa/STATE.md kèm lý do, in tóm tắt tiến độ, rồi dừng.\"}"
  exit 0
fi

cat <<'EOF'
{"decision":"block","reason":"Vòng lặp /team chưa xong và không còn agent nền nào chạy. Giao việc kế tiếp theo skill team (STATE có `GIAI ĐOẠN: BUILD` → team-build). Chỉ đọc phần đầu STATE (`sed -n '1,/^## Nhật ký/p' qa/STATE.md`) nếu vừa bị nén ngữ cảnh. Đạt điều kiện dừng hoặc phải hỏi người dùng → ghi STATUS: DONE / NEED_HUMAN rồi dừng."}
EOF
exit 0
