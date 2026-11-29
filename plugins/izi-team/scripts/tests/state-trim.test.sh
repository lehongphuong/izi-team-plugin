#!/usr/bin/env bash
# Kiểm thử scripts/state-trim.sh (+ phần STATE_LOG của archive.sh). Chạy: bash scripts/tests/state-trim.test.sh → PASS n/n
set -u
HERE=$(cd "$(dirname "$0")/.." && pwd)
TRIM="$HERE/state-trim.sh"; ARCH="$HERE/archive.sh"
unset CLAUDE_PROJECT_DIR
ROOT=$(mktemp -d "${TMPDIR:-/tmp}/state-trim-test.XXXXXX")
trap 'rm -rf "$ROOT"' EXIT
pass=0; total=0
ok() { total=$((total+1)); if eval "$2"; then pass=$((pass+1)); else echo "FAIL: $1"; fi; }
entries() { grep -c '^- ' "$1" 2>/dev/null || true; }          # số mục (dòng `- ` đầu dòng)
nk() { awk '/^## Nhật ký/{f=1;next} f&&/^#{1,2} /{exit} f' "$1"; } # thân mục Nhật ký

# make_state <dir> <số mục> : STATE có đầu file, Nhật ký (mục có dòng thụt lề), mục sau
make_state() {
  mkdir -p "$1/qa"
  {
    printf '# STATE — izi-team loop\n\nSTATUS: RUNNING\nĐợt: 2\n\n## Giả định\n- server-new\n\n## Nhật ký\n'
    i=1; while [ $i -le "$2" ]; do
      printf -- '- E%03d sự kiện số %d\n' $i $i
      [ $((i % 10)) -eq 0 ] && printf '  - chi tiết thụt lề của E%03d\n    dòng sâu hơn E%03d\n' $i $i
      i=$((i+1))
    done
    printf '\n## Chuyến hiện tại\nT5 · base develop@abc\n- dev#1 BUG-001\n'
  } > "$1/qa/STATE.md"
}
tail_after_nk() { awk 'f&&/^## /{p=1} /^## Nhật ký/{f=1} p' "$1"; }

# 1. 120 mục → giữ 40 + dòng tham chiếu, STATE_LOG có 80
T=$ROOT/t1; make_state "$T" 120; cp "$T/qa/STATE.md" "$ROOT/orig1"
out=$(cd "$T" && bash "$TRIM"); rc=$?
ok "exit 0" '[ $rc -eq 0 ]'
ok "dòng in ra đúng mẫu" '[ "$(printf "%s\n" "$out" | head -1)" = "STATE_TRIM: moved 80 · kept 40 · $(wc -c < "$T/qa/STATE.md" | tr -d " ")B" ]'
ok "chỉ một dòng in ra khi < 16KB" '[ "$(printf "%s\n" "$out" | wc -l | tr -d " ")" = 1 ]'
ok "STATE còn 40 mục + 1 tham chiếu" '[ "$(nk "$T/qa/STATE.md" | grep -c "^- ")" = 41 ]'
ok "dòng tham chiếu ở đầu mục, tổng 80" '[ "$(nk "$T/qa/STATE.md" | head -1)" = "- (nhật ký cũ: qa/STATE_LOG.md — tổng 80 dòng)" ]'
ok "STATE giữ 40 mục MỚI nhất (E081…E120)" 'nk "$T/qa/STATE.md" | sed -n 2p | grep -q "^- E081 " && nk "$T/qa/STATE.md" | grep "^- E" | tail -1 | grep -q "^- E120 "'
ok "STATE_LOG có tiêu đề + 80 mục đúng thứ tự" '[ "$(head -1 "$T/qa/STATE_LOG.md")" = "# STATE_LOG — nhật ký cũ của qa/STATE.md (chỉ đọc khi cần tra lại)" ] && [ "$(entries "$T/qa/STATE_LOG.md")" = 80 ] && [ "$(grep "^- E" "$T/qa/STATE_LOG.md" | sed -n "1p;80p" | cut -c1-6 | tr "\n" " ")" = "- E001 - E080 " ]'
ok "dòng thụt lề đi theo mục" 'grep -q "^  - chi tiết thụt lề của E080$" "$T/qa/STATE_LOG.md" && grep -A1 "^- E080 " "$T/qa/STATE_LOG.md" | grep -q "chi tiết thụt lề của E080" && grep -q "^    dòng sâu hơn E120$" "$T/qa/STATE.md" && ! grep -q "E080" "$T/qa/STATE.md"'
ok "đầu file + mục khác giữ nguyên byte" '[ "$(sed -n "1,/^## Nhật ký/p" "$T/qa/STATE.md")" = "$(sed -n "1,/^## Nhật ký/p" "$ROOT/orig1")" ] && [ "$(tail_after_nk "$T/qa/STATE.md")" = "$(tail_after_nk "$ROOT/orig1")" ]'
ok "không để lại file tạm" '[ -z "$(ls "$T/qa" | grep -v "^STATE.md$" | grep -v "^STATE_LOG.md$")" ]'

# 2. chạy lại → không đổi byte nào
cp "$T/qa/STATE.md" "$ROOT/s1"; cp "$T/qa/STATE_LOG.md" "$ROOT/l1"
out2=$(cd "$T" && bash "$TRIM")
ok "chạy lại: STATE + STATE_LOG giữ nguyên byte" 'cmp -s "$ROOT/s1" "$T/qa/STATE.md" && cmp -s "$ROOT/l1" "$T/qa/STATE_LOG.md"'
ok "chạy lại: moved 0" 'printf "%s" "$out2" | grep -q "^STATE_TRIM: moved 0 · kept 40 · "'

# 3. thêm 30 mục mới sau → STATE_LOG nối thêm 30, tổng cập nhật, không nhân bản dòng tham chiếu
i=121; while [ $i -le 150 ]; do printf -- '- E%03d sự kiện số %d\n' $i $i; i=$((i+1)); done > "$ROOT/more"
python3 -I -S - "$T/qa/STATE.md" "$ROOT/more" <<'PY'
import sys
p, m = sys.argv[1], sys.argv[2]
s = open(p, encoding="utf-8").read(); add = open(m, encoding="utf-8").read()
s = s.replace("\n\n## Chuyến hiện tại", "\n" + add.rstrip("\n") + "\n\n## Chuyến hiện tại", 1)
open(p, "w", encoding="utf-8").write(s)
PY
out3=$(cd "$T" && bash "$TRIM")
ok "đợt 2: moved 30" 'printf "%s" "$out3" | grep -q "^STATE_TRIM: moved 30 · kept 40 · "'
ok "đợt 2: STATE_LOG 110 mục, nối cuối đúng thứ tự" '[ "$(entries "$T/qa/STATE_LOG.md")" = 110 ] && grep "^- E" "$T/qa/STATE_LOG.md" | sed -n "81p;110p" | cut -c1-6 | tr "\n" " " | grep -qx "\- E081 - E110 "'
ok "đợt 2: một dòng tham chiếu, tổng 110" '[ "$(grep -c "^- (nhật ký cũ:" "$T/qa/STATE.md")" = 1 ] && grep -q "^- (nhật ký cũ: qa/STATE_LOG.md — tổng 110 dòng)$" "$T/qa/STATE.md"'
ok "đợt 2: STATE giữ E111…E150" '[ "$(nk "$T/qa/STATE.md" | grep -c "^- E")" = 40 ] && nk "$T/qa/STATE.md" | grep "^- E" | head -1 | grep -q "^- E111 "'

# 4. dòng dài > 300 ký tự: STATE cắt còn 200 + …, STATE_LOG giữ đủ (cả mục được giữ lẫn mục bị chuyển)
T=$ROOT/t4; make_state "$T" 50
LONGK=$(python3 -I -S -c 'print("- DÀI-GIỮ " + "ă" * 340)')
LONGM=$(python3 -I -S -c 'print("- DÀI-CHUYỂN " + "ơ" * 400)')
python3 -I -S - "$T/qa/STATE.md" "$LONGK" "$LONGM" <<'PY'
import sys
p, k, m = sys.argv[1:4]
s = open(p, encoding="utf-8").read()
s = s.replace("- E003 sự kiện số 3\n", m + "\n", 1).replace("- E045 sự kiện số 45\n", k + "\n", 1)
open(p, "w", encoding="utf-8").write(s)
PY
(cd "$T" && bash "$TRIM" >/dev/null)
CUTK=$(python3 -I -S -c 'import sys; print(sys.argv[1][:200] + "…")' "$LONGK")
ok "mục dài được giữ: STATE còn 200 ký tự + …" 'grep -qxF -- "$CUTK" "$T/qa/STATE.md" && ! grep -qxF -- "$LONGK" "$T/qa/STATE.md"'
ok "mục dài được giữ: bản đầy đủ ở STATE_LOG" 'grep -qxF -- "$LONGK" "$T/qa/STATE_LOG.md"'
ok "mục dài bị chuyển: bản đầy đủ ở STATE_LOG" 'grep -qxF -- "$LONGM" "$T/qa/STATE_LOG.md" && ! grep -q "DÀI-CHUYỂN" "$T/qa/STATE.md"'
cp "$T/qa/STATE.md" "$ROOT/s4"; cp "$T/qa/STATE_LOG.md" "$ROOT/l4"
(cd "$T" && bash "$TRIM" >/dev/null)
ok "dòng dài: chạy lại không đổi byte" 'cmp -s "$ROOT/s4" "$T/qa/STATE.md" && cmp -s "$ROOT/l4" "$T/qa/STATE_LOG.md"'
# mục đã cắt về sau bị chuyển đi → không chép trùng vào STATE_LOG
(cd "$T" && bash "$TRIM" 3 >/dev/null)
ok "mục đã cắt bị chuyển sau: STATE_LOG không trùng, không có bản cắt" '[ "$(grep -c "DÀI-GIỮ" "$T/qa/STATE_LOG.md")" = 1 ] && ! grep -qF -- "$CUTK" "$T/qa/STATE_LOG.md" && [ "$(nk "$T/qa/STATE.md" | grep -c "^- E")" = 3 ]'
ok "tổng = số mục trong STATE_LOG" 'grep -q "tổng $(entries "$T/qa/STATE_LOG.md") dòng)" "$T/qa/STATE.md"'

# 5. STATE không có mục Nhật ký → giữ nguyên byte, không tạo STATE_LOG
T=$ROOT/t5; mkdir -p "$T/qa"
printf '# STATE\nSTATUS: RUNNING\n\n## Chuyến hiện tại\n- dev#1 BUG-001\n- dev#2 BUG-002' > "$T/qa/STATE.md"; cp "$T/qa/STATE.md" "$ROOT/o5"
out5=$(cd "$T" && bash "$TRIM")
ok "không có Nhật ký: giữ nguyên byte, không STATE_LOG" 'cmp -s "$ROOT/o5" "$T/qa/STATE.md" && [ ! -e "$T/qa/STATE_LOG.md" ]'
ok "không có Nhật ký: in moved 0" 'printf "%s" "$out5" | grep -q "^STATE_TRIM: moved 0 · kept 0 · "'
# Nhật ký ≤ 40 mục và không có dòng dài → không đổi byte (kể cả file không có \n cuối)
T=$ROOT/t5b; make_state "$T" 40; printf -- '- cuối không xuống dòng' >> "$T/qa/STATE.md"; cp "$T/qa/STATE.md" "$ROOT/o5b"
(cd "$T" && bash "$TRIM" >/dev/null)
ok "≤40 mục: giữ nguyên byte" 'cmp -s "$ROOT/o5b" "$T/qa/STATE.md" && [ ! -e "$T/qa/STATE_LOG.md" ]'

# 6. không có qa/STATE.md → exit 0, không in gì, không traceback
T=$ROOT/t6; mkdir -p "$T"
out6=$(cd "$T" && bash "$TRIM" 2>&1); rc=$?
ok "không có STATE: exit 0, không in gì" '[ $rc -eq 0 ] && [ -z "$out6" ] && [ ! -e "$T/qa" ]'
out6b=$(cd "$ROOT/t1" && bash "$TRIM" abc 2>&1); rc=$?
ok "tham số rác: exit 0, dùng mặc định 40" '[ $rc -eq 0 ] && printf "%s" "$out6b" | grep -q "kept 40"'

# 7. STATE vẫn > 16KB vì mục khác → STATE_WARN nêu tên mục lớn nhất
T=$ROOT/t7; make_state "$T" 60
{ printf '\n## Agent đang chạy\n'; i=0; while [ $i -lt 300 ]; do printf -- '- agent %03d đang chạy việc rất dài dòng cho đủ dung lượng của mục này ......\n' $i; i=$((i+1)); done; } >> "$T/qa/STATE.md"
out7=$(cd "$T" && bash "$TRIM")
ok "STATE_WARN khi > 16KB" '[ "$(printf "%s\n" "$out7" | wc -l | tr -d " ")" = 2 ] && printf "%s\n" "$out7" | sed -n 2p | grep -q "^STATE_WARN: các mục khác quá dài (Agent đang chạy"'

# 8. chạy từ bản chép qa/bin/ và từ CLAUDE_PROJECT_DIR (cwd khác)
T=$ROOT/t8; make_state "$T" 45; mkdir -p "$T/qa/bin"; cp "$TRIM" "$T/qa/bin/"
(cd "$T" && bash qa/bin/state-trim.sh >/dev/null)
ok "chạy từ qa/bin/state-trim.sh" '[ "$(entries "$T/qa/STATE_LOG.md")" = 5 ]'
T=$ROOT/t8b; make_state "$T" 45
(cd "$ROOT" && CLAUDE_PROJECT_DIR="$T" bash "$TRIM" >/dev/null)
ok "cwd không có qa/ → dùng CLAUDE_PROJECT_DIR" '[ "$(entries "$T/qa/STATE_LOG.md")" = 5 ]'

# 9. archive.sh: STATE_LOG cất vào qa/runs/<id>/ rồi xoá ở gốc; .gitignore có 3 dòng mới
ok "archive.sh: bash -n" 'bash -n "$ARCH"'
T=$ROOT/t9; make_state "$T" 60
if command -v git >/dev/null 2>&1; then
  (cd "$T" && git init -q . && bash "$TRIM" >/dev/null && bash "$ARCH" >/dev/null 2>&1)
  RUN=$(ls -d "$T"/qa/runs/*-dot2 2>/dev/null | head -1)
  ok "archive.sh: STATE_LOG vào runs/<id>/, gốc không còn" '[ -n "$RUN" ] && [ -f "$RUN/STATE_LOG.md" ] && [ "$(entries "$RUN/STATE_LOG.md")" = 20 ] && [ ! -e "$T/qa/STATE_LOG.md" ] && [ -f "$RUN/STATE.md" ]'
  ok "archive.sh: Nhật ký rút gọn, không còn dòng tham chiếu" '! grep -q "^- (nhật ký cũ:" "$T/qa/STATE.md" && grep -q "^- đợt 2: nhật ký đầy đủ ở qa/runs/.*/STATE.md + STATE_LOG.md$" "$T/qa/STATE.md"'
  ok "archive.sh: .gitignore có qa/.agents/ qa/.pm-sessions qa/.pm-guard-off qa/evidence/ test-results/" 'grep -qxF "qa/evidence/" "$T/.gitignore" && grep -qxF "test-results/" "$T/.gitignore" && grep -qxF "qa/.agents/" "$T/.gitignore" && grep -qxF "qa/.pm-sessions" "$T/.gitignore" && grep -qxF "qa/.pm-guard-off" "$T/.gitignore"'
  cp "$T/qa/STATE.md" "$ROOT/s9"; (cd "$T" && bash "$TRIM" >/dev/null)
  ok "sau archive: state-trim không đổi gì" 'cmp -s "$ROOT/s9" "$T/qa/STATE.md" && [ ! -e "$T/qa/STATE_LOG.md" ]'
fi

# 10. archive.sh: blocker dạng mục `## BLK-xx … RESOLVED`, bằng chứng lẻ, qa/ui/, bản build cũ
T=$ROOT/t10; make_state "$T" 5
mkdir -p "$T/qa/evidence/screens" "$T/qa/evidence/store" "$T/qa/evidence/BUG-001" "$T/qa/evidence/round2" "$T/qa/ui/before" "$T/qa/builds" "$T/qa/bugs"
echo x > "$T/qa/evidence/screens/home.png"; echo x > "$T/qa/evidence/store/1.png"; echo x > "$T/qa/evidence/BUG-001/a.png"
echo x > "$T/qa/evidence/round2/r.png"; echo x > "$T/qa/evidence/T21-api-smoke.txt"; echo x > "$T/qa/ui/before/b.png"
printf 'status: open\n' > "$T/qa/bugs/BUG-001-x.md"
for v in 1 2 3; do echo "$v" > "$T/qa/builds/app-vc$v.apk"; touch -t 20260101010$v "$T/qa/builds/app-vc$v.apk"; done
cat > "$T/qa/BLOCKERS.md" <<'B'
# BLOCKERS

## BLK-01 — build lỗi — RESOLVED
- chi tiết 1

## BLK-02 — push FCM — RESOLVED (Android; iOS chờ APNs key)
- còn iOS

## BLK-03 — SSH bị chặn
- đang chờ

- [x] BLK-04 | RESOLVED | ok
- [ ] BLK-05 | mở
B
(cd "$T" && git init -q . && bash "$ARCH" >/dev/null 2>&1)
RUN=$(ls -d "$T"/qa/runs/*-dot* 2>/dev/null | head -1)
ok "archive: BLOCKERS cất BLK-01 + dòng [x], giữ BLK-02/03 + [ ]" 'grep -q "BLK-01" "$RUN/BLOCKERS.md" && grep -q "BLK-04" "$RUN/BLOCKERS.md" && ! grep -q "BLK-01\|BLK-04\|chi tiết 1" "$T/qa/BLOCKERS.md" && grep -q "BLK-02" "$T/qa/BLOCKERS.md" && grep -q "BLK-03" "$T/qa/BLOCKERS.md" && grep -q "BLK-05" "$T/qa/BLOCKERS.md"'
ok "archive: evidence lẻ + qa/ui vào evidence.tar.gz" '[ ! -e "$T/qa/evidence/round2" ] && [ ! -e "$T/qa/evidence/T21-api-smoke.txt" ] && [ ! -e "$T/qa/ui" ] && tar -tzf "$RUN/evidence.tar.gz" | grep -q "evidence/round2/r.png" && tar -tzf "$RUN/evidence.tar.gz" | grep -q "evidence/ui/before/b.png"'
ok "archive: giữ screens/, store/, bằng chứng bug còn mở" '[ -f "$T/qa/evidence/screens/home.png" ] && [ -f "$T/qa/evidence/store/1.png" ] && [ -f "$T/qa/evidence/BUG-001/a.png" ]'
ok "archive: builds chỉ còn bản mới nhất" '[ "$(ls "$T/qa/builds" | tr "\n" " ")" = "app-vc3.apk " ] && grep -qxF "qa/builds/" "$T/.gitignore"'

# 11. archive.sh: qa/release giữ bản mới nhất, chứng chỉ chép ra trước khi xoá
T=$ROOT/t11; make_state "$T" 5
mkdir -p "$T/qa/release/1.0.1" "$T/qa/release/1.0.2-store" "$T/qa/release/1.0.3-store" "$T/qa/release/store"
echo a > "$T/qa/release/1.0.1/app.apk"; echo c > "$T/qa/release/1.0.2-store/app.aab"; echo k > "$T/qa/release/1.0.2-store/upload_certificate.pem"
echo i > "$T/qa/release/1.0.3-store/app.ipa"; echo s > "$T/qa/release/store/1.png"
echo z > "$T/qa/release/web-1.zip"; echo z > "$T/qa/release/web-2.zip"
touch -t 202601010101 "$T/qa/release/1.0.1" "$T/qa/release/web-1.zip"; touch -t 202601020101 "$T/qa/release/1.0.2-store"
touch -t 202601030101 "$T/qa/release/1.0.3-store" "$T/qa/release/web-2.zip"
(cd "$T" && git init -q . && bash "$ARCH" >/dev/null 2>&1)
ok "archive: release chỉ giữ bản mới nhất + store/ + zip mới nhất" '[ -f "$T/qa/release/1.0.3-store/app.ipa" ] && [ ! -e "$T/qa/release/1.0.1" ] && [ ! -e "$T/qa/release/1.0.2-store" ] && [ -f "$T/qa/release/store/1.png" ] && [ -f "$T/qa/release/web-2.zip" ] && [ ! -e "$T/qa/release/web-1.zip" ]'
ok "archive: chứng chỉ trong bản cũ được giữ ở qa/release/" '[ -f "$T/qa/release/upload_certificate.pem" ]'

if [ $pass -eq $total ]; then echo "PASS $pass/$total"; exit 0; fi
echo "FAIL $((total-pass))/$total (PASS $pass/$total)"; exit 1
