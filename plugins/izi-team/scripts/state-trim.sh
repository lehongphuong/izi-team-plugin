#!/usr/bin/env bash
# state-trim.sh — giữ qa/STATE.md nhỏ (≤16KB): chuyển nhật ký cũ sang qa/STATE_LOG.md.
# Chạy từ gốc dự án (Stop hook gọi khi STATE > 16KB; điều phối chạy tay được):
#   bash qa/bin/state-trim.sh        # giữ 40 dòng Nhật ký mới nhất
#   bash qa/bin/state-trim.sh 30     # giữ 30 dòng
# Tìm STATE: ./qa/STATE.md, không có thì $CLAUDE_PROJECT_DIR/qa/STATE.md. Không phụ thuộc thư mục của script.
# Làm gì (chỉ đụng mục `## Nhật ký`, mục khác giữ nguyên byte):
#   - mỗi dòng `- ` ở đầu dòng = một mục nhật ký; dòng thụt lề/dòng tiếp theo đi kèm mục phía trên nó.
#   - > N mục → mục cũ nhất chuyển xuống CUỐI qa/STATE_LOG.md (giữ thứ tự), STATE giữ N mục cuối.
#   - dòng > 300 ký tự → bản đầy đủ nằm ở STATE_LOG, trong STATE cắt còn 200 ký tự + `…`.
#   - đầu mục Nhật ký có đúng một dòng `- (nhật ký cũ: qa/STATE_LOG.md — tổng <k> dòng)` (k = số mục trong STATE_LOG).
#   - ghi nguyên tử (file tạm + mv), STATE_LOG ghi trước STATE; chạy lại không đổi gì. Không có mục Nhật ký → không đụng.
# In: `STATE_TRIM: moved <k> · kept <N> · <bytes>B` (+ `STATE_WARN: …` nếu vẫn > 16KB). Luôn exit 0.
command -v python3 >/dev/null 2>&1 || exit 0
python3 -I -S - "${1:-40}" <<'PY' 2>/dev/null || true
import sys, os, re, unicodedata

LIMIT = 16384
LONG, CUT = 300, 200
LOG_TITLE = "# STATE_LOG — nhật ký cũ của qa/STATE.md (chỉ đọc khi cần tra lại)\n"
REF_RE = re.compile(r"^- \(nhật ký cũ: qa/STATE_LOG\.md\b")
HEAD_RE = re.compile(r"^#{1,2} ")          # hết mục khi gặp tiêu đề # hoặc ## (### vẫn thuộc mục)
NK_RE = re.compile(r"^## Nhật ký")

def nfc(s): return unicodedata.normalize("NFC", s)
def body(l): return l.rstrip("\r\n")
def eol(l): return l[len(body(l)):]

def find_state():
    for base in (os.getcwd(), os.environ.get("CLAUDE_PROJECT_DIR") or ""):
        if base and os.path.isfile(os.path.join(base, "qa", "STATE.md")):
            return os.path.join(base, "qa")
    return None

def read(p):
    with open(p, "rb") as f:
        return f.read().decode("utf-8", "surrogateescape")

def write_atomic(p, text):
    tmp = "%s.tmp.%d" % (p, os.getpid())
    with open(tmp, "wb") as f:
        f.write(text.encode("utf-8", "surrogateescape"))
    os.replace(tmp, p)

def split_entries(lines):
    """lines của thân mục → (đầu mục: dòng trước mục đầu tiên, [mục], đuôi: dòng trống cuối mục)."""
    end = len(lines)
    while end > 0 and body(lines[end - 1]).strip() == "":
        end -= 1
    pre, entries = [], []
    for l in lines[:end]:
        if l.startswith("- "):
            entries.append([l])
        elif entries:
            entries[-1].append(l)
        else:
            pre.append(l)
    return pre, entries, lines[end:]

def cut(entry):
    out = []
    for l in entry:
        b = body(l)
        out.append(b[:CUT] + "…" + eol(l) if len(b) > LONG else l)
    return out

def is_long(entry):
    return any(len(body(l)) > LONG for l in entry)

def norm(entry):
    return "".join(body(l) + "\n" for l in entry)

def main():
    try:
        keep = max(0, int(sys.argv[1]))
    except Exception:
        keep = 40
    qa = find_state()
    if not qa:
        return
    sp, lp = os.path.join(qa, "STATE.md"), os.path.join(qa, "STATE_LOG.md")
    st = read(sp)
    lines = st.splitlines(True)
    no_final_nl = bool(st) and not st.endswith("\n")
    if no_final_nl:
        lines[-1] += "\n"

    hi = next((i for i, l in enumerate(lines) if NK_RE.match(nfc(l))), None)
    if hi is None:
        report(st, 0, 0)
        return
    ei = next((i for i in range(hi + 1, len(lines)) if HEAD_RE.match(lines[i])), len(lines))
    pre, entries, trail = split_entries(lines[hi + 1:ei])
    pre = [l for l in pre if not REF_RE.match(nfc(l))]
    entries = [e for e in entries if not REF_RE.match(nfc(e[0]))]   # dòng tham chiếu cũ (và đuôi của nó) bỏ, ghi lại

    old_log = read(lp) if os.path.isfile(lp) else ""
    log_lines = old_log.splitlines(True)
    if log_lines and not log_lines[-1].endswith("\n"):
        log_lines[-1] += "\n"
    _, log_entries, _ = split_entries(log_lines)
    # mục dài đã có bản đầy đủ trong STATE_LOG: dạng đã cắt của nó → khi chuyển đi thì bỏ, không chép trùng
    have_full = set(norm(cut(e)) for e in log_entries if is_long(e))

    n_move = max(0, len(entries) - keep)
    moving, kept = entries[:n_move], entries[n_move:]
    add = []
    for e in moving:
        if norm(e) in have_full:
            continue
        add.append(e)
    new_kept = []
    for e in kept:
        if is_long(e):                       # còn ở STATE nhưng quá dài → bản đầy đủ sang STATE_LOG
            add.append(e)
            e = cut(e)
        new_kept.append(e)

    total = len(log_entries) + len(add)
    if add:
        base = old_log if old_log else LOG_TITLE + "\n"
        if base and not base.endswith("\n"):
            base += "\n"
        new_log = base + "".join("".join(e) for e in add)
    else:
        new_log = old_log

    ref = ["- (nhật ký cũ: qa/STATE_LOG.md — tổng %d dòng)\n" % total] if total else []
    sec = [lines[hi]] + ref + pre + [l for e in new_kept for l in e] + trail
    new_st = "".join(lines[:hi] + sec + lines[ei:])
    if no_final_nl and new_st.endswith("\n"):
        new_st = new_st[:-1]                 # file gốc không có \n cuối → giữ như cũ

    if new_log != old_log:
        write_atomic(lp, new_log)
    if new_st != st:
        write_atomic(sp, new_st)
    report(new_st, n_move, len(new_kept))

def report(st, moved, kept):
    size = len(st.encode("utf-8", "surrogateescape"))
    print("STATE_TRIM: moved %d · kept %d · %dB" % (moved, kept, size))
    if size <= LIMIT:
        return
    secs, name, cur = [], "(đầu file)", 0
    for l in st.splitlines(True):
        if l.startswith("## "):
            secs.append((cur, name)); name, cur = body(l)[3:].strip(), 0
        cur += len(l.encode("utf-8", "surrogateescape"))
    secs.append((cur, name))
    others = [s for s in secs if not NK_RE.match(nfc("## " + s[1]))] or secs
    big = max(others)
    print("STATE_WARN: các mục khác quá dài (%s · %dB)" % (big[1], big[0]))

try:
    main()
except Exception:
    pass
PY
exit 0
