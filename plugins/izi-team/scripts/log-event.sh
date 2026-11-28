#!/usr/bin/env bash
# izi-team office — hook ghi sự kiện v2 vào qa/office/events.jsonl (1 JSON/dòng).
# Nhận mọi PreToolUse/PostToolUse/PostToolUseFailure (matcher *), SubagentStart/Stop, Stop,
# UserPromptSubmit, SessionStart. Chỉ GHI TRUNG THỰC; việc ghép danh tính làm ở trang web.
# Quy tắc: không bao giờ chặn Claude Code — không in gì ra stdout, luôn exit 0, không gọi mạng.
# Tốc độ: python3 (kể cả import json) mất ~45 ms trên macOS, nên hook tách python chạy NỀN
# (stdin chuyển cho tiến trình con, stdout/stderr → /dev/null) và thoát ngay: ~5 ms mỗi lần gọi.
# Tiến trình con lấy thời gian trước khi import json để ts sát thời điểm hook bắn.
# Bật ghi raw: IZI_OFFICE_RAW=1 hoặc tạo file qa/office/.raw
command -v python3 >/dev/null 2>&1 || exit 0
# phiên bản plugin mà phiên Claude Code này đang chạy (văn phòng so với bản của chính nó để cảnh báo lệch)
export IZI_PV_FILE="$(cd "$(dirname "$0")/.." 2>/dev/null && pwd)/.claude-plugin/plugin.json"
python3 -I -S -c '
import time
T0 = time.time()
import sys, os, json
def main():
    raw = sys.stdin.read()
    try: d = json.loads(raw or "{}")
    except Exception: return
    if not isinstance(d, dict): return
    # tìm qa/ của dự án: CLAUDE_PROJECT_DIR (gốc dự án) → cwd của hook → đi ngược lên thư mục cha
    # (sub agent chạy trong git worktree .claude/worktrees/agent-x có cwd không chứa qa/)
    qa = None
    for base in (os.environ.get("CLAUDE_PROJECT_DIR"), d.get("cwd"), os.getcwd()):
        p = base
        for _ in range(8):
            if not p: break
            if os.path.isdir(os.path.join(p, "qa", "office")) or os.path.isfile(os.path.join(p, "qa", "STATE.md")):
                qa = os.path.join(p, "qa"); break
            np = os.path.dirname(p)
            if np == p: break
            p = np
        if qa: break
    if not qa: return
    od = os.path.join(qa, "office")
    if not os.path.isdir(od):
        try: os.makedirs(od)
        except Exception: return
    ev = d.get("hook_event_name") or ""
    tool = d.get("tool_name") or ""
    ti = d.get("tool_input") if isinstance(d.get("tool_input"), dict) else {}
    tr = d.get("tool_response")
    def s(v, n=80):
        if v is None: return ""
        v = " ".join(str(v).split())
        return v if len(v) <= n else v[:n-1] + "…"
    def base(p):
        p = str(p or "").rstrip("/")
        parts = p.split("/")
        return "/".join(parts[-2:]) if len(parts) > 1 else p
    def summary():
        if not tool: return ""
        if tool == "Bash": return s(ti.get("command"))
        if tool in ("Read", "Write", "Edit", "MultiEdit", "NotebookEdit"):
            return s(base(ti.get("file_path") or ti.get("notebook_path")))
        if tool in ("Grep", "Glob"): return s(ti.get("pattern"))
        if tool in ("Agent", "Task"): return s(ti.get("description"))
        if tool == "WebFetch": return s(ti.get("url"))
        if tool == "WebSearch": return s(ti.get("query"))
        if tool == "Skill": return s(ti.get("skill"))
        if "mobile-mcp__" in tool:
            a = tool.split("__")[-1].replace("mobile_", "")
            m = {"click_on_screen_at_coordinates": "tap", "double_tap_on_screen": "double-tap",
                 "long_press_on_screen_at_coordinates": "long-press", "swipe_on_screen": "swipe",
                 "take_screenshot": "screenshot", "save_screenshot": "screenshot", "type_keys": "type",
                 "list_elements_on_screen": "đọc màn hình", "launch_app": "mở app", "press_button": "nút"}
            a = m.get(a, a)
            x = ti.get("text") or ti.get("button") or ti.get("packageName") or ti.get("direction") or ""
            if not x and "x" in ti and "y" in ti: x = "%s,%s" % (ti.get("x"), ti.get("y"))
            return s((a + " " + str(x)).strip())
        if "playwright__" in tool:
            a = tool.split("__")[-1].replace("browser_", "")
            x = ti.get("url") or ti.get("element") or ti.get("selector") or ti.get("ref") or ti.get("text") or ""
            return s((a + " " + str(x)).strip())
        for v in ti.values():
            if isinstance(v, str) and v: return s(v)
        return ""
    out = {"v": 2, "ts": round(T0, 3), "ev": ev,
           "sid": d.get("session_id") or "", "tp": d.get("transcript_path") or ""}
    for k, src in (("aid", "agent_id"), ("atype", "agent_type"), ("tuid", "tool_use_id"), ("atp", "agent_transcript_path"), ("src", "source")):
        if d.get(src): out[k] = d.get(src)
    if tool: out["tool"] = tool
    if tool in ("Agent", "Task"):
        if ti.get("subagent_type"): out["sub"] = ti.get("subagent_type")
        if ti.get("description"): out["desc"] = s(ti.get("description"), 120)
        if ev == "PreToolUse":
            out["bg"] = bool(ti.get("run_in_background"))
            if ti.get("prompt"): out["prompt"] = str(ti.get("prompt"))[:400]
    sm = summary()
    if sm: out["summary"] = sm
    if tool and tool not in ("Read", "Grep", "Glob"):
        import re
        blob = " ".join(str(ti.get(k, "")) for k in ("command", "file_path", "content", "new_string"))[:20000]
        tc = sorted(set(("qa/" + a) if a else b for a, b in re.findall(r"\b(?:qa/)?((?:STATE|BUGS|BLOCKERS)\.md)|(BUG-\d+)", blob)))[:12]
        if tc: out["touch"] = tc
    if ev in ("PostToolUse", "PostToolUseFailure"):
        ok = ev != "PostToolUseFailure"
        if isinstance(tr, dict):
            if tr.get("is_error") or tr.get("error") or tr.get("interrupted"): ok = False
            for k in ("exit_code", "exitCode", "returnCode", "code"):
                c = tr.get(k)
                if isinstance(c, int) and not isinstance(c, bool) and c != 0: ok = False
            if tool in ("Agent", "Task"):
                for k in ("agentId", "agent_id", "status"):
                    if tr.get(k): out["r_" + k] = s(tr.get(k), 60)
        elif isinstance(tr, str):
            if tool in ("Agent", "Task"): out["r_text"] = s(tr, 160)
            # theo tài liệu hook: lời gọi thất bại → tool_response là chuỗi lỗi
            h = tr.lstrip()[:200].lower()
            if h.startswith("error") or "<tool_use_error>" in h or h.startswith("exit code"): ok = False; out["err"] = s(tr, 160)
        if isinstance(d.get("duration_ms"), (int, float)): out["dur"] = d.get("duration_ms")
        if d.get("error"): ok = False; out["err"] = s(d.get("error"), 160)
        out["ok"] = ok
    if ev == "SubagentStop" and d.get("last_assistant_message"):
        out["msg"] = str(d.get("last_assistant_message"))[:600]
    if ev == "UserPromptSubmit": out["main"] = True
    if ev in ("SessionStart", "UserPromptSubmit", "SubagentStart", "Stop"):
        try:
            with open(os.environ.get("IZI_PV_FILE") or "", encoding="utf-8") as f: out["pv"] = str(json.load(f).get("version") or "")
        except Exception: pass
    if os.environ.get("IZI_OFFICE_RAW") == "1" or os.path.exists(os.path.join(od, ".raw")):
        def cut(v, depth=0):
            if isinstance(v, str): return v if len(v) <= 2000 else v[:2000] + "…[cắt]"
            if isinstance(v, dict) and depth < 6: return {k: cut(x, depth + 1) for k, x in v.items()}
            if isinstance(v, list) and depth < 6: return [cut(x, depth + 1) for x in v[:50]]
            return v
        r = dict(d)
        # không bao giờ ghi nội dung file do Read/Write/Edit trả về hoặc ghi vào
        if tool in ("Read", "Write", "Edit", "MultiEdit", "NotebookEdit"):
            r.pop("tool_response", None)
            if isinstance(r.get("tool_input"), dict):
                r["tool_input"] = {k: v for k, v in r["tool_input"].items() if k not in ("content", "old_string", "new_string", "edits", "new_source")}
        out["raw"] = cut(r)
    line = (json.dumps(out, ensure_ascii=False) + "\n").encode("utf-8")
    p = os.path.join(od, "events.jsonl")
    try:
        if os.path.getsize(p) > 20 * 1024 * 1024:
            np = os.path.join(od, "events-%d.jsonl" % int(time.time()))
            os.rename(p, np)
            with open(os.path.join(od, "events-prev.json"), "w") as f: json.dump({"file": os.path.basename(np)}, f)
    except Exception: pass
    fd = os.open(p, os.O_WRONLY | os.O_APPEND | os.O_CREAT, 0o644)
    try: os.write(fd, line)
    finally: os.close(fd)
try: main()
except Exception: pass
' <&0 >/dev/null 2>&1 &
exit 0
