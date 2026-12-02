#!/usr/bin/env bash
# izi-team pm-guard — một script cho 4 hook, tách nhánh theo hook_event_name:
#   UserPromptSubmit : prompt là lệnh /team, /team-build (kể cả dạng <command-name>/izi-team:team…)
#                      → ghi session_id vào qa/.pm-sessions (sổ phiên điều phối). Ghi cả khi
#                      chưa có qa/STATE.md (lệnh /team tạo STATE sau).
#   SubagentStart    : tạo qa/.agents/<agent_id> (agent_type, session_id, thời điểm) — chỉ khi đã có qa/.
#   SubagentStop     : xoá qa/.agents/<agent_id>.
#   PreToolUse       : (1) phiên chính ghi vào qa/STATE.md → cũng ghi vào sổ phiên điều phối;
#                      (2) khi STATE có STATUS: RUNNING, phiên chính nằm trong sổ, không tắt
#                      → chặn điều phối tự làm tay: R1 chờ bằng vòng lặp, R2 thao tác trình duyệt/
#                      máy ảo, R3 build, R4 sửa file ngoài qa/ và .claude/.
# Tắt chặn: IZI_PM_GUARD=0 hoặc touch qa/.pm-guard-off.
# Quy tắc: không bao giờ làm hỏng Claude Code — chỉ in JSON deny khi chặn, còn lại im lặng, luôn exit 0.
# Tốc độ: PreToolUse bắn ở MỌI lời gọi tool, nên lọc nhanh bằng bash thuần (không gọi python) cho
# sub agent, tool không liên quan, STATE không RUNNING, phiên không phải điều phối.
# Tương thích bash 3.2 (macOS) và công cụ BSD.

IN=$(cat 2>/dev/null) || IN=""
[ -n "$IN" ] || exit 0

re_ev='"hook_event_name"[[:space:]]*:[[:space:]]*"([A-Za-z]+)"'
re_tool='"tool_name"[[:space:]]*:[[:space:]]*"([^"]*)"'
re_sid='"session_id"[[:space:]]*:[[:space:]]*"([^"]*)"'
re_cwd='"cwd"[[:space:]]*:[[:space:]]*"([^"]*)"'
# khoá agent_id ở cấp JSON (giá trị chuỗi trong tool_input có dấu " đã thoát nên không khớp)
re_aid='"agent_id"[[:space:]]*:[[:space:]]*"[^"]'

EV=""; [[ $IN =~ $re_ev ]] && EV=${BASH_REMATCH[1]}
JCWD=""; [[ $IN =~ $re_cwd ]] && JCWD=${BASH_REMATCH[1]}

# find_root f|d — thư mục gốc dự án có qa/STATE.md (f) hoặc có qa/ (d):
# CLAUDE_PROJECT_DIR → cwd của hook → thư mục hiện tại, mỗi nơi đi ngược lên tối đa 8 cấp
# (sub agent chạy trong git worktree .claude/worktrees/agent-x không có qa/).
find_root() {
  local b p q i
  for b in "$CLAUDE_PROJECT_DIR" "$JCWD" "$PWD"; do
    p=$b; i=0
    while [ -n "$p" ] && [ "$i" -lt 8 ]; do
      if [ "$1" = f ]; then
        [ -f "$p/qa/STATE.md" ] && { printf '%s' "$p"; return 0; }
      else
        [ -d "$p/qa" ] && { printf '%s' "$p"; return 0; }
      fi
      q=${p%/*}; [ -n "$q" ] || q=/
      [ "$q" = "$p" ] && break
      p=$q; i=$((i+1))
    done
  done
  return 1
}

ROOT=""; QAROOT=""

case "$EV" in
  PreToolUse)
    # sub agent: không ghi sổ, không chặn
    [[ $IN =~ $re_aid ]] && exit 0
    TOOL=""; [[ $IN =~ $re_tool ]] && TOOL=${BASH_REMATCH[1]}
    REG=0; GUARD=0
    case "$TOOL" in
      Write|Edit|MultiEdit|Bash) case "$IN" in *STATE.md*) REG=1 ;; esac ;;
    esac
    case "$TOOL" in
      Bash|Write|Edit|MultiEdit|NotebookEdit) GUARD=1 ;;
      mcp__claude-in-chrome__*|mcp__mobile-mcp__*|mcp__plugin_izi-team_mobile-mcp__*) GUARD=1 ;;
      mcp__plugin_izi-team_playwright__*|mcp__plugin_izi-team_e2e-playwright__*|mcp__playwright__*) GUARD=1 ;;
    esac
    [ "$REG" = 1 ] || [ "$GUARD" = 1 ] || exit 0
    ROOT=$(find_root f) || ROOT=""
    RUNNING=0
    if [ -n "$ROOT" ] && grep -qE '^STATUS:[[:space:]]*RUNNING' "$ROOT/qa/STATE.md" 2>/dev/null; then RUNNING=1; fi
    if [ "$REG" = 0 ]; then
      [ "$RUNNING" = 1 ] || exit 0
      [ "${IZI_PM_GUARD:-1}" = 0 ] && exit 0
      [ -f "$ROOT/qa/.pm-guard-off" ] && exit 0
      [ -f "$ROOT/qa/.pm-sessions" ] || exit 0
      SID=""; [[ $IN =~ $re_sid ]] && SID=${BASH_REMATCH[1]}
      [ -n "$SID" ] || exit 0
      grep -qxF -- "$SID" "$ROOT/qa/.pm-sessions" 2>/dev/null || exit 0
    fi
    QAROOT=$ROOT
    [ -n "$QAROOT" ] || QAROOT=$(find_root d) || QAROOT=""
    ;;
  UserPromptSubmit)
    case "$IN" in *team*) ;; *) exit 0 ;; esac
    QAROOT=$(find_root d) || QAROOT=""
    ;;
  SubagentStart|SubagentStop)
    QAROOT=$(find_root d) || exit 0
    ;;
  *) exit 0 ;;
esac

command -v python3 >/dev/null 2>&1 || exit 0
FALLBACK=${CLAUDE_PROJECT_DIR:-${JCWD:-$PWD}}

printf '%s' "$IN" | PMG_ROOT="$ROOT" PMG_QAROOT="$QAROOT" PMG_FALLBACK="$FALLBACK" python3 -I -S -c '
import sys, os, json, re, time

GUARD_OFF = " (tắt: touch qa/.pm-guard-off)"
TEAM_RE = re.compile(r"(^|\s|>)/(izi-team:)?team(-build)?(\s|$|<)")
TEAM_TAG_RE = re.compile(r"<command-name>/?(izi-team:)?team(-build)?</command-name>")

R2_PREFIX = ("mcp__claude-in-chrome__", "mcp__mobile-mcp__", "mcp__plugin_izi-team_mobile-mcp__",
             "mcp__plugin_izi-team_playwright__", "mcp__plugin_izi-team_e2e-playwright__", "mcp__playwright__")
R1_MSG = "Không chờ bằng vòng lặp. Agent nền xong sẽ tự báo; hết việc giao thì kết thúc lượt."
R2_MSG = "Điều phối không thao tác trình duyệt/máy ảo. Store → giao `release`; Firebase/server → `devops`; test → `qa-*`."
R3_MSG = "Build/test là việc của devops/dev — giao sub agent."
R4_MSG = "Điều phối không sửa code — giao dev."

# so trên lệnh đã bỏ nội dung chuỗi/heredoc (để không bắt nhầm chữ trong commit message hay ghi chú),
# trừ khi lệnh gọi trình thông dịch (bash -c, perl -e, python, ssh…) — khi đó so cả lệnh gốc
R1_CODE = [re.compile(p, f) for p, f in (
    (r"\bsleep\s+[0-9]", 0),
    (r"\buntil\b", 0),
    (r"\bwhile\s+(true\b|:(\s|;|$))", re.I | re.M),
    (r"\bwhile\b.*\bsleep\b", re.S),
    (r"(?<![\w-])watch\s", 0),
    (r"\btail\b[^\n|;&]*\s-[A-Za-z0-9]*[fF]\b", 0),
)]
# so trên lệnh gốc: so mốc thời gian / mã băm của file để đợi nó đổi
R1_RAW = [re.compile(p) for p in (
    r"\bstat\s+(-[A-Za-z]+\s+)*-f\s*[\x27\"]?%m",
    r"\bstat\s+(-[A-Za-z]+\s+)*-c\s*[\x27\"]?%[YZ]",
    r"\bmd5(sum)?\b",
)]
R3_CODE = [re.compile(p) for p in (
    r"\bflutter\s+(build|run|test|install)\b",
    r"\bgradlew\b",
    r"\bxcodebuild\b",
    r"\bfastlane\b",
    r"\bpod\s+install\b",
    r"\b(npm|pnpm|yarn)\s+(run\s+)?build\b",
    r"\bturbo\s+(run\s+)?build\b",
    r"\bheavy\.sh\b",
)]
INTERP = re.compile(r"(?<![\w./-])(bash|sh|zsh|dash|eval|perl|python[0-9.]*|ruby|node|ssh|osascript|xargs)\b")
HEREDOC = re.compile(r"(?<!<)<<(?!<)-?\s*([\x27\"]?)([A-Za-z_][A-Za-z0-9_]*)\1")

def strip_heredocs(s):
    out, pend = [], []
    for line in s.split("\n"):
        if pend:
            if line.strip() == pend[0]: pend.pop(0)
            continue
        out.append(line)
        pend.extend(m.group(2) for m in HEREDOC.finditer(line))
    return "\n".join(out)

def strip_quotes(s):
    out, i, n = [], 0, len(s)
    while i < n:
        c = s[i]
        if c == "\\" and i + 1 < n:
            out.append(s[i:i + 2]); i += 2; continue
        if c == "\x27":
            j = s.find("\x27", i + 1)
            i = n if j < 0 else j + 1
            out.append("\x27\x27"); continue
        if c == "\"":
            j = i + 1
            while j < n and s[j] != "\"":
                j += 2 if s[j] == "\\" else 1
            i = j + 1
            out.append("\"\""); continue
        out.append(c); i += 1
    return "".join(out)

def bash_rule(cmd):
    stripped = strip_quotes(strip_heredocs(cmd))
    code = cmd if INTERP.search(stripped) else stripped
    if any(r.search(code) for r in R1_CODE) or any(r.search(cmd) for r in R1_RAW): return R1_MSG
    if any(r.search(code) for r in R3_CODE): return R3_MSG
    return None

def variants(p):
    out = set()
    try: out.add(os.path.normpath(p))
    except Exception: pass
    try: out.add(os.path.realpath(p))
    except Exception: pass
    return out

def under(p, d):
    d = d.rstrip("/") or "/"
    return p == d or p.startswith(d if d.endswith("/") else d + "/")

def write_rule(fp, root, cwd):
    if not isinstance(fp, str) or not fp: return None
    if not os.path.isabs(fp): fp = os.path.join(cwd or root, fp)
    cands = variants(fp)
    blocked, allowed = set(), set()
    for r in variants(root):
        allowed.add(os.path.join(r, "qa")); allowed.add(os.path.join(r, ".claude"))
        blocked.add(os.path.join(r, ".claude", "worktrees"))
    home = os.environ.get("HOME")
    if home:
        for h in variants(home): allowed.add(os.path.join(h, ".claude"))
    for c in cands:
        if any(under(c, b) for b in blocked): return R4_MSG
    for c in cands:
        if any(under(c, a) for a in allowed): return None
    return R4_MSG

def writes_state(tool, ti):
    if tool in ("Write", "Edit", "MultiEdit"):
        fp = str(ti.get("file_path") or "").replace("\\", "/")
        return fp == "qa/STATE.md" or fp.endswith("/qa/STATE.md")
    if tool == "Bash":
        c = str(ti.get("command") or "")
        if "STATE.md" not in c: return False
        if not re.search(r"(^|[\s\x27\"/=>])qa/STATE\.md", c): return False   # STATE.md của plugin khác (company/, scout/, mkt/) không tính
        if re.search(r"(>>?|\btee\b(\s+-a)?)\s*[\x27\"]?[^\s;&|]*qa/STATE\.md", c): return True
        if re.search(r"\bsed\s+(-[A-Za-z]*\s+)*-[A-Za-z]*i|\bperl\s+(-[A-Za-z]*\s+)*-[A-Za-z]*i|open\(", c): return True
    return False

def read_lines(p):
    try:
        with open(p, encoding="utf-8", errors="replace") as f: return set(l.strip() for l in f)
    except Exception: return None

def main():
    try: d = json.loads(sys.stdin.read() or "{}")
    except Exception: return
    if not isinstance(d, dict): return
    ev = d.get("hook_event_name") or ""
    sid = re.sub(r"\s", "", str(d.get("session_id") or ""))
    aid = d.get("agent_id")
    root = os.environ.get("PMG_ROOT") or ""
    qaroot = os.environ.get("PMG_QAROOT") or root
    cwd = d.get("cwd") if isinstance(d.get("cwd"), str) else ""

    def register(create=False):
        # create=True chỉ khi người dùng gõ lệnh /team: lúc đó mới được tạo qa/. Ghi STATE bằng tool thì qa/ phải có sẵn
        # (plugin cài toàn máy: không rải qa/.pm-sessions vào repo không dùng izi-team).
        if not sid or aid: return
        base = qaroot or ((os.environ.get("PMG_FALLBACK") or cwd) if create else "")
        if not base: return
        qa = os.path.join(base, "qa")
        try:
            if not os.path.isdir(qa):
                if not create: return
                os.makedirs(qa)
            p = os.path.join(qa, ".pm-sessions")
            have = read_lines(p) or set()
            if sid in have: return
            with open(p, "a", encoding="utf-8") as f: f.write(sid + "\n")
        except Exception: pass

    def agent_file():
        if not qaroot or not isinstance(aid, str): return None
        name = re.sub(r"[^A-Za-z0-9_.-]", "_", aid)[:120].lstrip(".")
        if not name: return None
        return os.path.join(qaroot, "qa", ".agents", name)

    if ev == "UserPromptSubmit":
        pr = d.get("prompt")
        pr = pr if isinstance(pr, str) else ""
        if TEAM_RE.search(pr) or TEAM_TAG_RE.search(pr): register(True)
        return
    if ev == "SubagentStart":
        p = agent_file()
        if not p: return
        try:
            if not os.path.isdir(os.path.dirname(p)): os.makedirs(os.path.dirname(p))
            with open(p, "w", encoding="utf-8") as f:
                f.write("agent_type=%s\nsession_id=%s\nstarted=%d\n" % (
                    re.sub(r"\s", " ", str(d.get("agent_type") or "")), sid, int(time.time())))
        except Exception: pass
        return
    if ev == "SubagentStop":
        p = agent_file()
        if p:
            try: os.remove(p)
            except Exception: pass
        return
    if ev != "PreToolUse" or aid: return

    tool = str(d.get("tool_name") or "")
    ti = d.get("tool_input") if isinstance(d.get("tool_input"), dict) else {}
    if writes_state(tool, ti): register()

    # chặn: chỉ khi STATUS: RUNNING, không tắt, phiên chính nằm trong sổ điều phối
    if not root: return
    try:
        with open(os.path.join(root, "qa", "STATE.md"), encoding="utf-8", errors="replace") as f:
            if not re.search(r"^STATUS:\s*RUNNING", f.read(), re.M): return
    except Exception: return
    if os.environ.get("IZI_PM_GUARD") == "0" or os.path.exists(os.path.join(root, "qa", ".pm-guard-off")): return
    have = read_lines(os.path.join(root, "qa", ".pm-sessions"))
    if not have or sid not in have: return

    msg = None
    if tool.startswith(R2_PREFIX): msg = R2_MSG
    elif tool == "Bash": msg = bash_rule(str(ti.get("command") or ""))
    elif tool in ("Write", "Edit", "MultiEdit", "NotebookEdit"):
        msg = write_rule(ti.get("file_path") or ti.get("notebook_path"), root, cwd)
    if not msg: return
    out = {"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "deny",
                                  "permissionDecisionReason": msg + GUARD_OFF}}
    sys.stdout.buffer.write(json.dumps(out, ensure_ascii=False).encode("utf-8"))
    sys.stdout.flush()

try: main()
except Exception: pass
' 2>/dev/null
exit 0
