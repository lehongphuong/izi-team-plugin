#!/usr/bin/env python3
"""izi-team office server — chỉ dùng thư viện chuẩn (http.server).

Chế độ:
  server.py --qa <dir/qa> --port N           văn phòng 1 dự án (gốc web = qa/)
  server.py --hub --port 7700                hub nhiều dự án, đọc ~/.izi-team/offices.tsv, map /p/<slug>/ → qa/ của dự án
  server.py --qa <demo/qa> --demo FILE       như trên + phát lại FILE vào events.jsonl theo thời gian thật (lặp vòng)

Ngoài phục vụ file tĩnh, server có:
  GET /office/api/events?off=N   trả phần events.jsonl từ byte N (header X-Next-Offset, X-Size, X-Prev-File)
  watcher 2 s/lần: STATE.md, BUGS.md, BLOCKERS.md, FEATURES.md thay đổi → ghi {"ev":"fs:change","source":"fs","file","text"} vào events.jsonl;
  bugs/BUG-*.md → fs:bugmeta ; reviews/BUG-*.md, reviews/FEAT-*.md → fs:review ; release/RELEASE_NOTES.md → fs:release.
  Nhờ vậy trang web suy diễn mọi thứ từ một luồng events (live và replay giống hệt nhau).
"""
import argparse, json, os, re, shutil, sys, threading, time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs, unquote

HERE = os.path.dirname(os.path.abspath(__file__))
REG = os.path.expanduser("~/.izi-team/offices.tsv")
MAX_TEXT = 64 * 1024
SERVER_VERSION = 4   # tăng khi đổi server: office.sh start sẽ tự thay server cũ đang chạy


def _plugin_version():
    try:
        p = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".claude-plugin", "plugin.json")
        with open(p, encoding="utf-8") as f:
            return str(json.load(f).get("version") or "")
    except Exception:
        return ""


PLUGIN_VERSION = _plugin_version()   # phiên bản plugin của chính server văn phòng (hiện trên header)


def append_event(qa, obj):
    od = os.path.join(qa, "office")
    os.makedirs(od, exist_ok=True)
    line = (json.dumps(obj, ensure_ascii=False) + "\n").encode("utf-8")
    fd = os.open(os.path.join(od, "events.jsonl"), os.O_WRONLY | os.O_APPEND | os.O_CREAT, 0o644)
    try:
        os.write(fd, line)
    finally:
        os.close(fd)


def pid_alive(pid):
    try:
        os.kill(int(pid), 0)
        return True
    except Exception:
        return False


# ---------------- tóm tắt tool (giống scripts/log-event.sh) ----------------
def _s(v, n=80):
    if v is None:
        return ""
    v = " ".join(str(v).split())
    return v if len(v) <= n else v[:n - 1] + "…"


def _base(p):
    parts = str(p or "").rstrip("/").split("/")
    return "/".join(parts[-2:]) if len(parts) > 1 else (parts[0] if parts else "")


MOBILE_ACT = {"click_on_screen_at_coordinates": "tap", "double_tap_on_screen": "double-tap", "long_press_on_screen_at_coordinates": "long-press",
              "swipe_on_screen": "swipe", "take_screenshot": "screenshot", "save_screenshot": "screenshot", "type_keys": "type",
              "list_elements_on_screen": "đọc màn hình", "launch_app": "mở app", "press_button": "nút"}


def summarize(tool, ti):
    ti = ti if isinstance(ti, dict) else {}
    if tool == "Bash":
        return _s(ti.get("command"))
    if tool in ("Read", "Write", "Edit", "MultiEdit", "NotebookEdit"):
        return _s(_base(ti.get("file_path") or ti.get("notebook_path")))
    if tool in ("Grep", "Glob"):
        return _s(ti.get("pattern"))
    if tool in ("Agent", "Task"):
        return _s(ti.get("description"))
    if tool == "WebFetch":
        return _s(ti.get("url"))
    if tool == "WebSearch":
        return _s(ti.get("query"))
    if tool == "Skill":
        return _s(ti.get("skill"))
    if "mobile-mcp__" in tool:
        a = tool.split("__")[-1].replace("mobile_", "")
        a = MOBILE_ACT.get(a, a)
        x = ti.get("text") or ti.get("button") or ti.get("packageName") or ti.get("direction") or ""
        if not x and "x" in ti and "y" in ti:
            x = "%s,%s" % (ti.get("x"), ti.get("y"))
        return _s((a + " " + str(x)).strip())
    if "playwright__" in tool:
        a = tool.split("__")[-1].replace("browser_", "")
        x = ti.get("url") or ti.get("element") or ti.get("selector") or ti.get("ref") or ti.get("text") or ""
        return _s((a + " " + str(x)).strip())
    for v in ti.values():
        if isinstance(v, str) and v:
            return _s(v)
    return ""


def touches(tool, ti):
    """File điều phối qa/ mà lời gọi tool chạm vào (đọc cả lệnh Bash đầy đủ, không chỉ 80 ký tự tóm tắt)."""
    if tool in ("Read", "Grep", "Glob") or not isinstance(ti, dict):
        return []
    blob = " ".join(str(ti.get(k, "")) for k in ("command", "file_path", "content", "new_string"))[:20000]
    out = sorted(set(("qa/" + a) if a else b for a, b in re.findall(r"\b(?:qa/)?((?:STATE|BUGS|BLOCKERS|FEATURES)\.md)|((?:BUG|FEAT)-\d+)", blob)))
    return out[:12]


def iso_ts(s):
    try:
        from datetime import datetime
        return datetime.strptime(s[:19], "%Y-%m-%dT%H:%M:%S").replace(tzinfo=__import__("datetime").timezone.utc).timestamp() + (float("0" + s[19:23]) if s[19:20] == "." else 0)
    except Exception:
        return time.time()


# ---------------- transcript sub agent ----------------
class Transcripts:
    """Đọc ~/.claude/projects/<dự án>/<phiên>/subagents/agent-*.{meta.json,jsonl} và transcript phiên chính của phiên team.
    Nguồn này không phụ thuộc hook: vẫn đúng khi sub agent chạy trong git worktree (hook không thấy qa/) hoặc phiên
    Claude mở trước khi cập nhật plugin (cấu hình hook cũ). Phát: tx:agent (bắt đầu/kết thúc) + PreToolUse/PostToolUse (source tx)."""

    def __init__(self, qa, emit, proj=None):
        self.qa, self.emit = qa, emit
        proj = proj or os.path.dirname(os.path.abspath(qa))
        root = os.environ.get("CLAUDE_CONFIG_DIR") or os.path.expanduser("~/.claude")
        self.base = os.path.join(root, "projects", re.sub(r"[^A-Za-z0-9]", "-", proj))
        self.agents = {}   # aid -> dict(off, started, finished, sid, atype, desc, tuid, last_ts, last_text, tools)
        self.mains = {}    # sid -> dict(off, tools)
        self.t_start = time.time()
        self.recorded = set()

    def load_recorded(self, path):
        try:
            with open(path, "rb") as f:
                for raw in f:
                    if b'"tx:agent"' in raw:
                        try:
                            e = json.loads(raw)
                            self.recorded.add((e.get("aid"), bool(e.get("finished"))))
                        except Exception:
                            pass
        except Exception:
            pass

    def scan(self):
        if not os.path.isdir(self.base):
            return
        now = time.time()
        for sid in os.listdir(self.base):
            sd = os.path.join(self.base, sid, "subagents")
            if not os.path.isdir(sd):
                continue
            try:
                if now - os.path.getmtime(sd) > 6 * 3600 and not any(a["sid"] == sid and not a["finished"] for a in self.agents.values()):
                    continue
            except Exception:
                continue
            team = False
            for fn in os.listdir(sd):
                m = re.match(r"agent-([A-Za-z0-9]+)\.meta\.json$", fn)
                if not m:
                    continue
                aid = m.group(1)
                a = self.agents.get(aid)
                mp = os.path.join(sd, fn)
                try:
                    mt = os.path.getmtime(mp)
                except Exception:
                    continue
                if a is None or mt != a["mt"]:
                    try:
                        with open(mp) as f:
                            meta = json.load(f)
                    except Exception:
                        continue
                    if a is None:
                        a = self.agents[aid] = {"sid": sid, "off": None, "started": False, "finished": False, "tools": {}, "last_ts": 0, "first_ts": 0, "last_text": ""}
                    a.update({"mt": mt, "atype": meta.get("agentType", ""), "desc": meta.get("description", ""), "tuid": meta.get("toolUseId", ""), "meta_finished": bool(meta.get("finished"))})
                if str(a["atype"]).startswith("izi-team:"):
                    team = True
                self.tail_agent(aid, a, os.path.join(sd, "agent-%s.jsonl" % aid))
            if team:
                self.tail_main(sid, os.path.join(self.base, sid + ".jsonl"))

    def lines(self, path, st):
        try:
            size = os.path.getsize(path)
        except Exception:
            return []
        if st["off"] is None:
            st["off"] = 0
        if size < st["off"]:
            st["off"] = 0
        if size == st["off"]:
            return []
        with open(path, "rb") as f:
            f.seek(st["off"])
            data = f.read(16 * 1024 * 1024)
        cut = data.rfind(b"\n") + 1
        st["off"] += cut
        out = []
        for raw in data[:cut].splitlines():
            try:
                out.append(json.loads(raw))
            except Exception:
                pass
        return out

    def tail_agent(self, aid, a, path):
        # agent đã xử lý trọn ở lần chạy server trước → bỏ qua (không ghi lặp vào events.jsonl)
        if a["off"] is None and (aid, True) in self.recorded:
            a["started"] = a["finished"] = True
            try:
                a["off"] = os.path.getsize(path)
            except Exception:
                a["off"] = 0
            return
        backfill = a["off"] is None
        buf = []
        for e in self.lines(path, a):
            ts = iso_ts(e.get("timestamp") or "")
            if e.get("timestamp"):
                a["first_ts"] = a["first_ts"] or ts
                a["last_ts"] = ts
            self.parse(e, ts, a["tools"], {"aid": aid, "atype": a["atype"], "sid": a["sid"]}, a, True, buf)
        if not a["started"]:
            a["started"] = True
            if (aid, False) not in self.recorded:
                self.emit({"ev": "tx:agent", "ts": round(a["first_ts"] or time.time(), 3), "aid": aid, "atype": a["atype"], "sid": a["sid"], "tuid": a["tuid"],
                           "desc": _s(a["desc"], 120), "finished": False, "backfill": backfill})
        for ev in buf:
            self.emit(ev)
        if a["meta_finished"] and not a["finished"]:
            a["finished"] = True
            self.emit({"ev": "tx:agent", "ts": round(a["last_ts"] or time.time(), 3), "aid": aid, "atype": a["atype"], "sid": a["sid"], "tuid": a["tuid"],
                       "desc": _s(a["desc"], 120), "finished": True, "start": round(a["first_ts"], 3), "msg": a["last_text"][:600]})

    def tail_main(self, sid, path):
        st = self.mains.get(sid)
        if st is None:
            st = self.mains[sid] = {"off": None, "tools": {}}
            try:
                st["off"] = os.path.getsize(path)   # phiên chính: chỉ đọc phần mới (file có thể rất lớn)
            except Exception:
                return
        for e in self.lines(path, st):
            if e.get("isSidechain"):
                continue
            self.parse(e, iso_ts(e.get("timestamp") or ""), st["tools"], {"sid": sid}, None, True, None)

    def parse(self, e, ts, tools, who, agent, emit, buf=None):
        out = buf.append if buf is not None else self.emit
        msg = e.get("message") or {}
        content = msg.get("content")
        if not isinstance(content, list):
            return
        for c in content:
            if not isinstance(c, dict):
                continue
            if c.get("type") == "text" and agent is not None and msg.get("role") == "assistant":
                agent["last_text"] = c.get("text") or ""
            if c.get("type") == "tool_use":
                name, ti, tid = c.get("name") or "", c.get("input") or {}, c.get("id") or ""
                tools[tid] = (name, ti)
                if len(tools) > 400:
                    tools.pop(next(iter(tools)))
                if not emit:
                    continue
                ev = dict(who, ev="PreToolUse", ts=round(ts, 3), tool=name, tuid=tid, summary=summarize(name, ti), source="tx")
                tc = touches(name, ti)
                if tc:
                    ev["touch"] = tc
                if name in ("Agent", "Task"):
                    ev.update({"sub": ti.get("subagent_type", ""), "desc": _s(ti.get("description"), 120), "bg": bool(ti.get("run_in_background")), "prompt": str(ti.get("prompt") or "")[:400]})
                out(ev)
            elif c.get("type") == "tool_result" and emit:
                tid = c.get("tool_use_id") or ""
                name, ti = tools.get(tid, ("", {}))
                ev = dict(who, ev="PostToolUse", ts=round(ts, 3), tool=name, tuid=tid, summary=summarize(name, ti), ok=not c.get("is_error"), source="tx")
                if name in ("Agent", "Task"):
                    txt = c.get("content")
                    txt = " ".join(x.get("text", "") for x in txt if isinstance(x, dict)) if isinstance(txt, list) else str(txt or "")
                    m = re.search(r"agentId:\s*([A-Za-z0-9]+)", txt)
                    if m:
                        ev["r_agentId"] = m.group(1)
                    ev["sub"] = ti.get("subagent_type", "")
                    ev["r_text"] = _s(txt, 160)
                out(ev)


# ---------------- watcher ----------------
class Watcher(threading.Thread):
    """Theo dõi file qa/ và ghi sự kiện fs:* — một watcher cho mỗi dự án (khóa bằng qa/office/.watcher.pid)."""

    TX_PROJECT = None   # ghi đè thư mục dự án để đọc transcript (dùng khi thử trên bản sao qa/)

    def __init__(self, qa, interval=2.0):
        super().__init__(daemon=True)
        self.qa, self.interval = qa, interval
        self.seen = {}
        self.lock = os.path.join(qa, "office", ".watcher.pid")

    def own_lock(self):
        try:
            with open(self.lock) as f:
                pid = int(f.read().strip() or 0)
            if pid and pid != os.getpid() and pid_alive(pid):
                return False
        except Exception:
            pass
        try:
            os.makedirs(os.path.dirname(self.lock), exist_ok=True)
            with open(self.lock, "w") as f:
                f.write(str(os.getpid()))
        except Exception:
            return False
        return True

    def last_fs_texts(self):
        """Đọc events.jsonl để biết nội dung cuối đã ghi của mỗi file (tránh ghi trùng sau khi server khởi động lại)."""
        last = {}
        p = os.path.join(self.qa, "office", "events.jsonl")
        try:
            with open(p, "rb") as f:
                f.seek(0, 2)
                size = f.tell()
                f.seek(max(0, size - 4 * 1024 * 1024))
                for raw in f:
                    if b'"fs:' not in raw:
                        continue
                    try:
                        e = json.loads(raw)
                    except Exception:
                        continue
                    if e.get("ev") == "fs:change":
                        last["c:" + e.get("file", "")] = e.get("text", "")
                    elif e.get("ev") == "fs:bugmeta":
                        last["bugmeta"] = json.dumps(e.get("bugs", {}), sort_keys=True, ensure_ascii=False)
                    elif e.get("ev") == "fs:review":
                        last["r:" + e.get("id", "")] = e.get("verdict", "")
                    elif e.get("ev") == "fs:release":
                        last["release"] = "1"
        except Exception:
            pass
        return last

    def run(self):
        while not self.own_lock():
            time.sleep(5)
        self.seen = self.last_fs_texts()
        self.tx = Transcripts(self.qa, self.emit_tx, Watcher.TX_PROJECT)
        self.tx.load_recorded(os.path.join(self.qa, "office", "events.jsonl"))
        n = 0
        while True:
            try:
                self.tx.scan()          # transcript: mỗi 1 s
            except Exception:
                pass
            if n % 2 == 0:
                try:
                    self.scan()         # file qa/: mỗi 2 s
                except Exception:
                    pass
            n += 1
            time.sleep(1.0)

    def emit_tx(self, obj):
        obj.setdefault("v", 2)
        obj.setdefault("source", "tx")
        append_event(self.qa, obj)

    def emit(self, obj):
        obj.update({"v": 2, "ts": round(time.time(), 3), "source": "fs"})
        append_event(self.qa, obj)

    def scan(self):
        qa = self.qa
        for name in ("STATE.md", "BUGS.md", "BLOCKERS.md", "FEATURES.md"):
            p = os.path.join(qa, name)
            if not os.path.exists(p):
                continue
            try:
                with open(p, encoding="utf-8", errors="replace") as f:
                    text = f.read(MAX_TEXT)
            except Exception:
                continue
            k = "c:" + name
            if self.seen.get(k) != text:
                obj = {"ev": "fs:change", "file": name, "text": text}
                if k not in self.seen:
                    obj["init"] = True   # nội dung có sẵn khi bắt đầu theo dõi: trang không coi là bug/blocker mới
                self.seen[k] = text
                self.emit(obj)
        # frontmatter bug
        bd = os.path.join(qa, "bugs")
        meta = {}
        if os.path.isdir(bd):
            for fn in sorted(os.listdir(bd)):
                m = re.match(r"(BUG-\d+)[^/]*\.md$", fn)
                if not m:
                    continue
                info = {"file": fn}
                try:
                    with open(os.path.join(bd, fn), encoding="utf-8", errors="replace") as f:
                        head = f.read(3000)
                    for key in ("title", "found_by", "assignee", "priority", "status", "component", "retest_count"):
                        mm = re.search(r"^%s:\s*(.+)$" % key, head, re.M)
                        if mm:
                            info[key] = mm.group(1).strip().strip('"')[:160]
                except Exception:
                    pass
                meta[m.group(1)] = info
        mj = json.dumps(meta, sort_keys=True, ensure_ascii=False)
        if meta and self.seen.get("bugmeta") != mj:
            old = json.loads(self.seen["bugmeta"]) if self.seen.get("bugmeta") else {}
            changed = {k: v for k, v in meta.items() if old.get(k) != v}
            self.seen["bugmeta"] = mj
            self.emit({"ev": "fs:bugmeta", "bugs": changed})
        rd = os.path.join(qa, "reviews")
        if os.path.isdir(rd):
            for fn in sorted(os.listdir(rd)):
                m = re.match(r"((?:BUG|FEAT)-\d+)[^/]*\.md$", fn)
                if not m:
                    continue
                try:
                    with open(os.path.join(rd, fn), encoding="utf-8", errors="replace") as f:
                        txt = f.read(4000)
                except Exception:
                    continue
                v = re.search(r"VERDICT\s*[:\-]?\s*\**\s*(APPROVE|REQUEST_CHANGES)", txt, re.I) or re.search(r"\b(APPROVE|REQUEST_CHANGES)\b", txt)
                verdict = v.group(1).upper() if v else ""
                k = "r:" + m.group(1)
                if verdict and self.seen.get(k) != verdict:
                    self.seen[k] = verdict
                    self.emit({"ev": "fs:review", "id": m.group(1), "verdict": verdict})
        if os.path.exists(os.path.join(qa, "release", "RELEASE_NOTES.md")) and not self.seen.get("release"):
            self.seen["release"] = "1"
            self.emit({"ev": "fs:release"})


# ---------------- demo feeder ----------------
class DemoFeeder(threading.Thread):
    """Phát lại file sự kiện mẫu vào qa/office/events.jsonl với ts = bây giờ. fs:change cũng được ghi ra file thật
    (để link mở file bug hoạt động). Khoảng nghỉ giữa 2 sự kiện bị nén tối đa `gap` giây. Hết file → chờ 20 s, lặp lại."""

    def __init__(self, qa, src, gap=2.5, speed=1.0):
        super().__init__(daemon=True)
        self.qa, self.src, self.gap, self.speed = qa, src, gap, speed

    def run(self):
        with open(self.src, encoding="utf-8") as f:
            evs = [json.loads(l) for l in f if l.strip()]
        evs.sort(key=lambda e: e.get("ts", 0))
        while True:
            p = os.path.join(self.qa, "office", "events.jsonl")
            open(p, "w").close()
            for name in ("STATE.md", "BUGS.md", "BLOCKERS.md", "FEATURES.md"):
                try:
                    os.remove(os.path.join(self.qa, name))
                except Exception:
                    pass
            prev = None
            for e in evs:
                if prev is not None:
                    time.sleep(min(self.gap, max(0.0, e["ts"] - prev)) / self.speed)
                prev = e["ts"]
                e2 = dict(e)
                e2["ts"] = round(time.time(), 3)
                if e2.get("ev") == "fs:change" and e2.get("file"):
                    try:
                        with open(os.path.join(self.qa, e2["file"]), "w", encoding="utf-8") as f:
                            f.write(e2.get("text", ""))
                    except Exception:
                        pass
                append_event(self.qa, e2)
            time.sleep(20)


# ---------------- registry / hub ----------------
def read_registry():
    out = []
    try:
        with open(REG, encoding="utf-8") as f:
            for line in f:
                parts = line.rstrip("\n").split("\t")
                if len(parts) >= 4:
                    out.append({"dir": parts[0], "port": parts[1], "pid": parts[2], "name": parts[3]})
    except Exception:
        pass
    return out


class Hub:
    def __init__(self):
        self.known = {}  # slug -> info (giữ cả dự án đã tắt server để tab báo mất kết nối)

    def projects(self):
        used = {}
        for p in read_registry():
            slug = re.sub(r"[^a-zA-Z0-9_-]+", "-", p["name"]) or "p"
            found = next((s for s, v in self.known.items() if v["dir"] == p["dir"]), None)
            if not found:
                s, i = slug, 2
                while s in self.known and self.known[s]["dir"] != p["dir"]:
                    s = "%s-%d" % (slug, i)
                    i += 1
                found = s
            self.known[found] = dict(p, slug=found)
        res = []
        for s, v in self.known.items():
            v = dict(v)
            v["alive"] = pid_alive(v["pid"])
            res.append(v)
        return res


# ---------------- HTTP ----------------
class Handler(SimpleHTTPRequestHandler):
    root = "."          # thư mục qa/ (chế độ dự án)
    hub = None
    meta = {}

    def log_message(self, *a):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def translate_path(self, path):
        # /office/index.html|hub.html luôn lấy bản build mới nhất trong plugin
        u = urlparse(path).path
        qa, rest = self.resolve(u)
        if qa is None:
            return os.path.join(HERE, "__none__")
        rest = unquote(rest)
        if rest in ("/office/", "/office/index.html"):
            return os.path.join(HERE, "index.html")
        if rest in ("/hub.html",) and self.hub:
            return os.path.join(HERE, "hub.html")
        full = os.path.normpath(os.path.join(qa, rest.lstrip("/")))
        if not full.startswith(os.path.normpath(qa)):
            return os.path.join(HERE, "__none__")
        return full

    def resolve(self, u):
        """→ (thư mục qa, đường dẫn còn lại). Hub: /p/<slug>/... ; dự án: gốc là qa/."""
        if self.hub is None:
            return self.root, u
        if u in ("/", "/hub.html"):
            return HERE, "/hub.html"
        m = re.match(r"^/p/([^/]+)(/.*)?$", u)
        if not m:
            return None, u
        info = next((p for p in self.hub.projects() if p["slug"] == m.group(1)), None)
        if not info:
            return None, u
        return os.path.join(info["dir"], "qa"), (m.group(2) or "/")

    def do_GET(self):
        u = urlparse(self.path)
        if self.hub is not None:
            if u.path == "/api/projects":
                return self.json(self.hub.projects())
            m = re.match(r"^/p/([^/]+)/", u.path)
            if m:
                info = next((p for p in self.hub.projects() if p["slug"] == m.group(1)), None)
                # server dự án đã tắt → báo mất kết nối (503) trừ trang index để tab vẫn hiện khung
                if info and not info["alive"] and not u.path.endswith("/office/"):
                    self.send_response(503)
                    self.end_headers()
                    return
        if u.path.endswith("/office/api/events"):
            return self.events(u)
        if u.path.endswith("/office/meta.json") and self.hub is None:
            return self.json(self.meta)
        return super().do_GET()

    def do_POST(self):
        # lưu ảnh/GIF xuất từ trang vào qa/office/exports/ (chỉ server 127.0.0.1)
        u = urlparse(self.path)
        if not u.path.endswith("/office/api/export"):
            self.send_response(404)
            self.end_headers()
            return
        qa, _ = self.resolve(u.path)
        name = parse_qs(u.query).get("name", [""])[0]
        n = int(self.headers.get("Content-Length") or 0)
        if qa is None or not re.match(r"^[\w.-]{1,80}\.(gif|png|webm)$", name) or n <= 0 or n > 60 * 1024 * 1024:
            self.send_response(400)
            self.end_headers()
            return
        d = os.path.join(qa, "office", "exports")
        os.makedirs(d, exist_ok=True)
        data = self.rfile.read(n)
        with open(os.path.join(d, name), "wb") as f:
            f.write(data)
        return self.json({"path": "qa/office/exports/" + name, "url": "exports/" + name})

    def json(self, obj, code=200):
        b = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def events(self, u):
        qa, _ = self.resolve(u.path)
        if qa is None:
            self.send_response(404)
            self.end_headers()
            return
        q = parse_qs(u.query)
        name = q.get("file", ["events.jsonl"])[0]
        if not re.match(r"^events(-\d+)?\.jsonl$", name):
            name = "events.jsonl"
        off = int(q.get("off", ["0"])[0] or 0)
        p = os.path.join(qa, "office", name)
        prev = ""
        try:
            with open(os.path.join(qa, "office", "events-prev.json")) as f:
                prev = json.load(f).get("file", "")
        except Exception:
            pass
        data, size = b"", 0
        try:
            with open(p, "rb") as f:
                f.seek(0, 2)
                size = f.tell()
                if off > size:
                    off = size   # file đã xoay; header X-Size báo cho trang
                f.seek(off)
                data = f.read(8 * 1024 * 1024)
            cut = data.rfind(b"\n") + 1   # chỉ trả các dòng trọn vẹn
            data = data[:cut]
        except FileNotFoundError:
            pass
        self.send_response(200)
        self.send_header("Content-Type", "application/x-ndjson; charset=utf-8")
        self.send_header("X-Next-Offset", str(off + len(data)))
        self.send_header("X-Size", str(size))
        self.send_header("X-Prev-File", prev)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--qa")
    ap.add_argument("--port", type=int, default=7777)
    ap.add_argument("--hub", action="store_true")
    ap.add_argument("--demo")
    ap.add_argument("--project", default="")
    ap.add_argument("--no-watch", action="store_true")
    ap.add_argument("--tx-project", help="đọc transcript Claude Code của thư mục dự án này (mặc định: cha của --qa)")
    a = ap.parse_args()
    Watcher.TX_PROJECT = a.tx_project
    if a.hub:
        Handler.hub = Hub()
        # hub chạy watcher cho dự án nào chưa có watcher (khóa .watcher.pid ngăn trùng)
        def hub_watch():
            started = set()
            while True:
                for p in Handler.hub.projects():
                    qa = os.path.join(p["dir"], "qa")
                    if p["dir"] not in started and os.path.isdir(qa):
                        started.add(p["dir"])
                        Watcher(qa).start()
                time.sleep(10)
        threading.Thread(target=hub_watch, daemon=True).start()
    else:
        qa = os.path.abspath(a.qa or "qa")
        os.makedirs(os.path.join(qa, "office"), exist_ok=True)
        Handler.root = qa
        Handler.meta = {"project": a.project or os.path.basename(os.path.dirname(qa)), "dir": os.path.dirname(qa), "port": a.port,
                        "watcher": not a.no_watch, "mode": "demo" if a.demo else "live", "v": 2, "sv": SERVER_VERSION,
                        "pv": PLUGIN_VERSION}
        if a.demo:
            DemoFeeder(qa, a.demo).start()
        elif not a.no_watch:
            Watcher(qa).start()
    srv = ThreadingHTTPServer(("127.0.0.1", a.port), Handler)
    srv.daemon_threads = True
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
