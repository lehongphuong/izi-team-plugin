#!/usr/bin/env python3
"""Sinh office/fixtures/sample-events.jsonl + office/fixtures/qa/* — một phiên /team mẫu (TỔNG HỢP, không phải log thật).

Hình dạng từng trường bám theo sự kiện thật quan sát được (xem office/FIELDS.md): subagent_type/agent_type có tiền tố
"izi-team:", Agent chạy nền trả tool_response {status: async_launched, agentId}, tool bên trong sub agent mang agent_id.
Không chứa thông tin server/tài khoản thật. Chạy lại: python3 office/fixtures/gen.py
"""
import json, os, random

random.seed(7)
HERE = os.path.dirname(os.path.abspath(__file__))
T0 = 1795833600.0   # 10:00 sáng giờ VN (demo ban ngày)
SID = "demo-session-0001"
events = []


def ev(ts, **kw):
    e = {"v": 2, "ts": round(ts, 3), "sid": SID, "tp": "/home/demo/.claude/projects/demo/%s.jsonl" % SID}
    e.update(kw)
    events.append(e)


state = {"round": "0", "step": "0 — Khởi tạo", "status": "RUNNING", "log": [], "train": "(trống)"}
bugs = {}      # id -> dict
blockers = []  # lines


def state_text():
    return ("# STATE — izi-team loop\n\nENV_MODE: local\nSTATUS: %s\nPhạm vi: toàn hệ thống (apps/mobile, apps/web-admin, apps/backend)\n"
            "Tham số: (trống) → fix urgent+high; có release cuối\nVòng: %s\nBước: %s\n\n## Chuyến hiện tại\n%s\n\n## Nhật ký\n%s\n"
            % (state["status"], state["round"], state["step"], state["train"], "\n".join("- " + l for l in state["log"])))


def bugs_text():
    rows = ["| %s | %s | %s | %s | %s | %s | %s |" % (b["id"], b["pri"], b["type"], b["comp"], b["status"], b["title"], b["assignee"]) for b in sorted(bugs.values(), key=lambda x: x["id"])]
    return "# BUGS\n\n| ID | Pri | Type | Comp | Status | Title | Assignee |\n|---|---|---|---|---|---|---|\n" + "\n".join(rows) + "\n"


def blk_text():
    return "# BLOCKERS\n\n" + "\n".join(blockers) + "\n"


def fs_state(ts):
    ev(ts, ev="fs:change", source="fs", file="STATE.md", text=state_text())


def fs_bugs(ts):
    ev(ts, ev="fs:change", source="fs", file="BUGS.md", text=bugs_text())


def fs_blk(ts):
    ev(ts, ev="fs:change", source="fs", file="BLOCKERS.md", text=blk_text())


def set_step(ts, rnd, step, note):
    state["round"], state["step"] = rnd, step
    state["log"].append(note)
    pm_tool(ts, "Edit", "qa/STATE.md")
    fs_state(ts + 1.5)


tu = [0]


def tuid():
    tu[0] += 1
    return "toolu_demo%04d" % tu[0]


def pm_tool(ts, tool, summary, ok=True):
    t = tuid()
    ev(ts, ev="PreToolUse", tool=tool, tuid=t, summary=summary)
    ev(ts + 0.4, ev="PostToolUse", tool=tool, tuid=t, summary=summary, ok=ok)


agents = {}


def dispatch(ts, role, desc, prompt, key=None):
    t = tuid()
    aid = "a%015x" % random.getrandbits(60)
    sub = "izi-team:" + role
    ev(ts, ev="PreToolUse", tool="Agent", tuid=t, sub=sub, desc=desc, bg=True, prompt=prompt, summary=desc)
    ev(ts + 0.3, ev="PostToolUse", tool="Agent", tuid=t, sub=sub, desc=desc, summary=desc, r_agentId=aid, r_status="async_launched", ok=True)
    ev(ts + 0.35, ev="SubagentStart", aid=aid, atype=sub)
    agents[key or role] = aid
    return aid


def work(ts, role, steps, key=None):
    """steps: list (gap, tool, summary, ok, dur). Trả thời điểm kết thúc. key: phân biệt nhiều agent cùng vai chạy song song."""
    aid = agents[key or role]
    for gap, tool, summary, ok, dur in steps:
        ts += gap
        t = tuid()
        ev(ts, ev="PreToolUse", aid=aid, atype="izi-team:" + role, tool=tool, tuid=t, summary=summary)
        ev(ts + dur, ev="PostToolUseFailure" if not ok else "PostToolUse", aid=aid, atype="izi-team:" + role, tool=tool, tuid=t, summary=summary, ok=ok,
           **({"err": "Error: Exit code 1"} if not ok else {}))
        ts += dur
    return ts


def stop(ts, role, status, extra="", key=None):
    aid = agents[key or role]
    ev(ts, ev="SubagentStop", aid=aid, atype="izi-team:" + role,
       atp="/home/demo/.claude/projects/demo/%s/subagents/agent-%s.jsonl" % (SID, aid),
       msg="STATUS: %s\n%s" % (status, extra))


def B(tool, summary, gap=None, ok=True, dur=None):
    return (gap if gap is not None else random.uniform(4, 14), tool, summary, ok, dur if dur is not None else random.uniform(0.3, 3))


def new_bug(ts, role, bid, pri, typ, comp, title, slug):
    bugs[bid] = {"id": bid, "pri": pri, "type": typ, "comp": comp, "status": "open", "title": title, "assignee": "-", "slug": slug, "found_by": role}
    ev(ts, ev="fs:bugmeta", source="fs", bugs={bid: {"file": "%s-%s.md" % (bid, slug), "title": title, "found_by": role, "assignee": "-", "priority": pri, "status": "open", "component": comp}})
    fs_bugs(ts + 0.2)


def bug_status(ts, ids, st, assignee=None):
    for i in ids:
        bugs[i]["status"] = st
        if assignee:
            bugs[i]["assignee"] = assignee
    fs_bugs(ts)


t = T0
ev(t, ev="SessionStart", src="startup")
ev(t + 3, ev="UserPromptSubmit", main=True)
pm_tool(t + 6, "Read", "qa/STATE.md", ok=False)
pm_tool(t + 9, "Bash", "ls qa/ apps/")
pm_tool(t + 14, "Write", "qa/STATE.md")
fs_state(t + 15)

# ---- Bước 0: BA + DevOps song song ----
t = T0 + 20
dispatch(t, "ba", "BA khám phá hệ thống", "ENV_MODE: local\nRepo demo — monorepo apps/mobile (Flutter), apps/web-admin, apps/backend.\nMục tiêu: khám phá toàn hệ thống, viết PROJECT_CONTEXT + TEST_PLAN…")
dispatch(t + 0.8, "devops", "DevOps dựng môi trường", "ENV_MODE: local\nDựng backend local, web admin, cài app lên emulator, ghi qa/ENV.md…")
te_ba = work(t + 1, "ba", [B("Glob", "apps/**/*.dart"), B("Read", "backend/README.md"), B("Grep", "@Controller"), B("Read", "src/app.module.ts"),
                             B("Read", "lib/router.dart"), B("Grep", "RoleGuard"), B("Read", "docs/spec.md"), B("Glob", "apps/web-admin/src/pages/**"),
                             B("Read", "pages/orders.tsx"), B("Write", "qa/PROJECT_CONTEXT.md"), B("Write", "qa/TEST_PLAN.md", dur=1.2)])
te_dv = work(t + 2, "devops", [B("Bash", "docker compose up -d postgres redis", dur=9), B("Bash", "pnpm install", dur=24), B("Bash", "pnpm --filter backend build", dur=31),
                                B("Bash", "pm2 start ecosystem.config.js --only backend", dur=3), B("Bash", "curl -s localhost:3000/health"),
                                B("mcp__mobile-mcp__mobile_list_available_devices", "list_available_devices"), B("Bash", "fvm flutter build apk --debug", dur=48),
                                B("Bash", "adb -s emulator-5554 install -r app-debug.apk", dur=6), B("Write", "qa/ENV.md")])
stop(te_ba + 2, "ba", "DONE", "DID: 18 story, E2E-01…12; LUỒNG CHÍNH = E2E-01…05")
stop(te_dv + 2, "devops", "DONE", "DID: backend :3000, web :5173, app đã cài emulator-5554")
t = max(te_ba, te_dv) + 8
pm_tool(t, "Read", "qa/TEST_PLAN.md")
state["log"].append("0 ba DONE, devops DONE")

# ---- Vòng 1 · Bước 1: QA mobile ∥ QA web ----
set_step(t + 3, "1", "1 — QA vòng 1 (qa-mobile ∥ qa-web)", "Vòng 1: giao qa-mobile ∥ qa-web")
t += 6
dispatch(t, "qa-mobile", "QA mobile vòng 1", "Test app mobile theo TEST_PLAN mục MB-T…")
dispatch(t + 0.6, "qa-web", "QA web vòng 1", "Test web admin theo TEST_PLAN mục WB-T…")
m = t + 1
m = work(m, "qa-mobile", [B("Read", "qa/TEST_PLAN.md"), B("mcp__mobile-mcp__mobile_launch_app", "mở app vn.demo.app"), B("mcp__mobile-mcp__mobile_list_elements_on_screen", "đọc màn hình"),
                           B("mcp__mobile-mcp__mobile_click_on_screen_at_coordinates", "tap 540,1620"), B("mcp__mobile-mcp__mobile_type_keys", "type 0900000010"),
                           B("mcp__mobile-mcp__mobile_click_on_screen_at_coordinates", "tap 540,1900"), B("mcp__mobile-mcp__mobile_take_screenshot", "screenshot")])
blockers.append("- [ ] BLK-01 | 10:21 | qa-mobile | cần OTP dev cho SĐT test (backend gửi SMS thật) | chặn: MB-T03, MB-T04")
m = work(m, "qa-mobile", [B("Edit", "qa/BLOCKERS.md")])
fs_blk(m + 1)
w = t + 1.5
w = work(w, "qa-web", [B("mcp__playwright__browser_navigate", "navigate http://localhost:5173/login"), B("mcp__playwright__browser_snapshot", "snapshot"),
                       B("mcp__playwright__browser_fill_form", "fill_form email/mật khẩu"), B("mcp__playwright__browser_click", "click Đăng nhập"),
                       B("mcp__playwright__browser_navigate", "navigate http://localhost:5173/orders"), B("mcp__playwright__browser_click", "click Lọc trạng thái"),
                       B("mcp__playwright__browser_console_messages", "console_messages"), B("mcp__playwright__browser_take_screenshot", "take_screenshot")])
w = work(w, "qa-web", [B("Write", "bugs/BUG-001-loc-don-sai-trang-thai.md"), B("Edit", "qa/BUGS.md", dur=0.5)])
new_bug(w + 1, "qa-web", "BUG-001", "high", "bug", "web", "[Bug][Web][Đơn hàng] Lọc 'Đã giao' vẫn hiện đơn đang giao", "loc-don-sai-trang-thai")
m = work(m, "qa-mobile", [B("mcp__mobile-mcp__mobile_swipe_on_screen", "swipe up"), B("mcp__mobile-mcp__mobile_take_screenshot", "screenshot"),
                           B("Bash", "adb logcat -d | tail -200")])
stop(m + 3, "qa-mobile", "BLOCKED", "BLOCKERS: BLK-01 cần OTP dev")
w = work(w, "qa-web", [B("mcp__playwright__browser_navigate", "navigate /users"), B("mcp__playwright__browser_click", "click Xóa"), B("mcp__playwright__browser_take_screenshot", "take_screenshot"),
                       B("Write", "bugs/BUG-003-nut-xoa-khong-xac-nhan.md"), B("Edit", "qa/BUGS.md", dur=0.5)])
new_bug(w + 1, "qa-web", "BUG-003", "medium", "ux", "web", "[UX][Web][Người dùng] Nút Xóa không hỏi xác nhận", "nut-xoa-khong-xac-nhan")
stop(w + 4, "qa-web", "DONE", "BUGS: tạo BUG-001, BUG-003")

# ---- Bước 2: gỡ blocker ----
t = max(m, w) + 10
pm_tool(t, "Read", "qa/BLOCKERS.md")
set_step(t + 3, "1", "2 — Gỡ blocker BLK-01 (dev)", "Bước 2: giao dev gỡ BLK-01")
t += 6
dispatch(t, "dev", "Dev gỡ BLK-01 OTP", "Đọc qa/BLOCKERS.md, gỡ BLK-01: bật OTP cố định cho môi trường dev…")
d = work(t + 1, "dev", [B("Grep", "sendOtp"), B("Read", "src/auth/otp.service.ts"), B("Bash", "grep -n OTP_FIXED .env.example"), B("Edit", "backend/.env"),
                         B("Bash", "pm2 restart backend", dur=4), B("Bash", "curl -s -X POST localhost:3000/auth/otp -d phone=0900000010")])
blockers[0] = "- [x] BLK-01 | RESOLVED | dev: bật OTP_FIXED=123456 trên môi trường local, mọi SĐT test dùng 123456"
d = work(d, "dev", [B("Edit", "qa/BLOCKERS.md")])
fs_blk(d + 1)
stop(d + 3, "dev", "DONE", "DID: BLK-01 RESOLVED (OTP 123456)")

# ---- QA mobile tiếp + QA e2e ----
t = d + 10
dispatch(t, "qa-mobile", "QA mobile tiếp TC dở (BLK-01 đã gỡ)", "BLK-01 RESOLVED: OTP 123456. Tiếp MB-T03…")
m = work(t + 1, "qa-mobile", [B("mcp__mobile-mcp__mobile_type_keys", "type 123456"), B("mcp__mobile-mcp__mobile_take_screenshot", "screenshot"),
                               B("mcp__mobile-mcp__mobile_click_on_screen_at_coordinates", "tap 980,160"), B("mcp__mobile-mcp__mobile_list_elements_on_screen", "đọc màn hình"),
                               B("mcp__mobile-mcp__mobile_click_on_screen_at_coordinates", "tap 540,2100"), B("mcp__mobile-mcp__mobile_take_screenshot", "screenshot"),
                               B("Bash", "adb logcat -d | grep -i exception"), B("Write", "bugs/BUG-002-crash-dat-don-khong-anh.md"), B("Edit", "qa/BUGS.md", dur=0.5)])
new_bug(m + 1, "qa-mobile", "BUG-002", "urgent", "bug", "mobile", "[Bug][Mobile][Đặt đơn] Crash khi đặt đơn không đính kèm ảnh", "crash-dat-don-khong-anh")
m = work(m, "qa-mobile", [B("mcp__mobile-mcp__mobile_launch_app", "mở app vn.demo.app"), B("mcp__mobile-mcp__mobile_take_screenshot", "screenshot")])
stop(m + 3, "qa-mobile", "DONE", "BUGS: tạo BUG-002")
t = m + 8
dispatch(t, "qa-e2e", "QA e2e luồng chính", "Chạy E2E-01…05: khách đặt đơn trên app → admin duyệt web → tài xế nhận…")
e = work(t + 1, "qa-e2e", [B("mcp__mobile-mcp__mobile_launch_app", "mở app vn.demo.app"), B("mcp__mobile-mcp__mobile_click_on_screen_at_coordinates", "tap 540,1700"),
                            B("mcp__playwright__browser_navigate", "navigate http://localhost:5173/orders"), B("mcp__playwright__browser_click", "click Duyệt đơn"),
                            B("Bash", "psql -c \"select status from orders order by id desc limit 1\"", dur=1.5), B("mcp__mobile-mcp__mobile_take_screenshot", "screenshot"),
                            B("Write", "bugs/BUG-004-duyet-don-khong-dong-bo.md"), B("Edit", "qa/BUGS.md", dur=0.5)])
new_bug(e + 1, "qa-e2e", "BUG-004", "urgent", "bug", "e2e", "[Bug][E2E][Đơn hàng] Admin duyệt đơn, app tài xế không nhận được", "duyet-don-khong-dong-bo")
stop(e + 3, "qa-e2e", "DONE", "BUGS: tạo BUG-004")

# ---- Designer: chấm UI trên ảnh QA đã chụp (không giành thiết bị), thiết kế lại trang chủ — chạy song song với qa-e2e ----
dispatch(m + 9, "designer", "Designer review UI app + thiết kế lại trang chủ", "Làm trên ảnh qa/evidence/screens/mobile/: DESIGN_SYSTEM, DESIGN_REVIEW, spec + mockup trang chủ, bug ui…")
dd = work(m + 10, "designer", [B("Bash", "ls qa/evidence/screens/mobile"), B("Read", "qa/evidence/screens/mobile/trang-chu.png"), B("Read", "qa/evidence/screens/mobile/dat-don.png"),
                               B("Grep", "ThemeData"), B("Read", "lib/theme/app_theme.dart"), B("Write", "qa/DESIGN_SYSTEM.md"), B("Write", "qa/DESIGN_REVIEW.md"),
                               B("Write", "qa/design/home.md"), B("Write", "qa/design/home.html"), B("Write", "bugs/BUG-005-thiet-ke-lai-trang-chu.md"), B("Edit", "qa/BUGS.md", dur=0.5)])
dd = max(dd, e + 2)
new_bug(dd, "designer", "BUG-005", "medium", "ui", "mobile", "[UI][Mobile][Trang chủ] Thiết kế lại trang chủ theo qa/design/home.md", "thiet-ke-lai-trang-chu")
stop(dd + 2, "designer", "DONE", "DID: 9 màn · điểm TB 2.6 · trang chủ 2/5 → spec qa/design/home.md + mockup\nBUGS: tạo BUG-005")

# ---- Bước 3–4: chuyến T1 — 3 dev fix SONG SONG, mỗi dev một worktree ----
t = e + 10
pm_tool(t, "Read", "qa/BUGS.md")
state["train"] = "T1: dev#1 BUG-002; dev#2 BUG-004; dev#3 BUG-001 · base develop@9f3c2e1"
set_step(t + 3, "1", "4 — Chuyến T1: 3 dev song song", "Bước 4: chuyến T1 — dev#1 BUG-002, dev#2 BUG-004, dev#3 BUG-001")
t += 6
GROUPS = [
    ("dev1", "BUG-002", "crash-dat-don-khong-anh", [B("Grep", "uploadImages"), B("Read", "lib/order/order_form.dart"), B("Edit", "lib/order/order_form.dart"),
                                                    B("Bash", "fvm flutter test test/order_test.dart", dur=22, ok=False), B("Edit", "lib/order/order_form.dart"),
                                                    B("Bash", "fvm flutter test test/order_test.dart", dur=21)], "null ảnh khi đặt đơn", "mobile"),
    ("dev2", "BUG-004", "duyet-don-khong-dong-bo", [B("Grep", "order.approved"), B("Read", "src/orders/orders.service.ts"), B("Edit", "src/orders/orders.service.ts"),
                                                    B("Bash", "pnpm --filter backend test orders", dur=18)], "thiếu emit socket khi duyệt", "backend"),
    ("dev3", "BUG-001", "loc-don-sai", [B("Read", "pages/orders.tsx"), B("Grep", "statusFilter"), B("Edit", "pages/orders.tsx"), B("Bash", "pnpm --filter web-admin build", dur=16)],
     "sai điều kiện lọc", "web"),
]
starts = []
for i, (key, bid, slug, steps, cause, comp) in enumerate(GROUPS):
    ts = t + i * 0.6
    dispatch(ts, "dev", "Dev T1 · " + bid, "Chuyến T1, worktree .izi-wt/fix/%s-%s, fix %s, push nhánh, KHÔNG deploy…" % (bid, slug, bid), key=key)
    starts.append(work(ts + 1, "dev", [B("Bash", "git worktree add .izi-wt/fix/%s -b fix/%s origin/develop" % (bid, bid), dur=1.5), B("Read", "bugs/%s-%s.md" % (bid, slug)), B("Edit", "qa/BUGS.md", dur=0.4)], key=key))
# BUGS.md là ảnh chụp theo thời điểm sinh → đổi trạng thái cả chuyến một lần để không bị lùi trạng thái khi sắp theo ts
bug_status(max(starts) + 1, [g[1] for g in GROUPS], "in_progress", "dev")
ends = []
for i, (key, bid, slug, steps, cause, comp) in enumerate(GROUPS):
    d = work(max(starts) + 2 + i * 0.5, "dev", steps + [B("Bash", "git commit -am 'fix(%s): %s (%s)' && git push -u origin fix/%s" % (comp, cause, bid, bid), dur=2.5)], key=key)
    stop(d + 3, "dev", "DONE", "DID: %s %s → fix/%s (đã push)\nNEEDS_DEPLOY: %s" % (bid, cause, bid, comp), key=key)
    ends.append(d + 3)
d = max(ends)

# ---- Bước 4.5: review (lần 1 REQUEST_CHANGES BUG-004) ----
t = d + 10
set_step(t, "1", "4.5 — Review nhánh fix", "Bước 4.5: reviewer đọc diff")
t += 4
dispatch(t, "reviewer", "Review chuyến T1 (3 nhánh)", "Review MỘT lượt cả chuyến T1: fix/BUG-002, fix/BUG-004, fix/BUG-001 — kiểm xung đột chéo…")
r = work(t + 1, "reviewer", [B("Bash", "git diff develop...fix/BUG-002 --stat"), B("Bash", "git diff develop...fix/BUG-004"), B("Bash", "git merge-tree origin/develop fix/BUG-002 fix/BUG-001"), B("Read", "src/orders/orders.service.ts"),
                              B("Grep", "emit\\('order"), B("Bash", "mkdir -p qa/reviews")])
ev(r + 2, ev="fs:review", source="fs", id="BUG-002", verdict="APPROVE")
ev(r + 2.2, ev="fs:review", source="fs", id="BUG-004", verdict="REQUEST_CHANGES")
stop(r + 4, "reviewer", "DONE", "VERDICT: BUG-002 APPROVE · BUG-004 REQUEST_CHANGES (emit trước khi commit transaction)")
t = r + 10
dispatch(t, "dev", "Dev sửa theo review BUG-004", "Reviewer REQUEST_CHANGES BUG-004: emit socket trước commit…")
d = work(t + 1, "dev", [B("Read", "qa/reviews/BUG-004.md"), B("Edit", "src/orders/orders.service.ts"), B("Bash", "pnpm --filter backend test orders", dur=17), B("Bash", "git commit -am 'fix: emit sau commit'")])
stop(d + 3, "dev", "DONE", "DID: BUG-004 emit sau commit")
t = d + 6
dispatch(t, "reviewer", "Review lại BUG-004", "Review lại BUG-004…")
r = work(t + 1, "reviewer", [B("Bash", "git diff HEAD~1"), B("Read", "src/orders/orders.service.ts")])
ev(r + 2, ev="fs:review", source="fs", id="BUG-004", verdict="APPROVE")
ev(r + 2.2, ev="fs:review", source="fs", id="BUG-001", verdict="APPROVE")
stop(r + 4, "reviewer", "DONE", "VERDICT: BUG-004 APPROVE · BUG-001 APPROVE")

# ---- Bước 5: deploy ----
t = r + 10
set_step(t, "1", "5 — Deploy (devops)", "Bước 5: devops deploy nhánh đã APPROVE")
t += 4
dispatch(t, "devops", "Deploy chuyến T1 (BUG-001,002,004)", "Merge nhánh đã APPROVE → deploy local → rebuild app → smoke test…")
o = work(t + 1, "devops", [B("Bash", "git worktree add .izi-wt/deploy-T1 origin/develop && git merge --no-ff fix/BUG-002 fix/BUG-004 fix/BUG-001", dur=3), B("Bash", "pnpm --filter backend build", dur=29), B("Bash", "pm2 restart backend", dur=4, ok=False),
                            B("Bash", "pm2 logs backend --lines 50 --nostream"), B("Bash", "pm2 restart backend --update-env", dur=4), B("Bash", "curl -s localhost:3000/health"),
                            B("Bash", "fvm flutter build apk --debug", dur=46), B("Bash", "adb -s emulator-5554 install -r app-debug.apk", dur=6),
                            B("mcp__mobile-mcp__mobile_launch_app", "mở app vn.demo.app"), B("Edit", "qa/BUGS.md", dur=0.5)])
bug_status(o + 1, ["BUG-001", "BUG-002", "BUG-004"], "in_review")
stop(o + 3, "devops", "DONE", "BUGS: in_review BUG-001,002,004 · deployed abc1234")

state["train"] = "(trống) — T1 đã deploy abc1234"
# ---- Bước 6: retest ----
t = o + 10
set_step(t, "1", "6 — Retest bug in_review", "Bước 6: retest")
t += 4
dispatch(t, "qa-mobile", "Retest BUG-002", "Retest BUG-002 trên build abc1234…")
dispatch(t + 0.5, "qa-web", "Retest BUG-001", "Retest BUG-001…")
dispatch(t + 1.0, "qa-e2e", "Retest BUG-004", "Retest BUG-004…")
m = work(t + 2, "qa-mobile", [B("mcp__mobile-mcp__mobile_launch_app", "mở app vn.demo.app"), B("mcp__mobile-mcp__mobile_click_on_screen_at_coordinates", "tap 540,2100"),
                               B("mcp__mobile-mcp__mobile_take_screenshot", "screenshot"), B("Edit", "bugs/BUG-002-crash-dat-don-khong-anh.md"), B("Edit", "qa/BUGS.md", dur=0.4)])
w = work(t + 2.5, "qa-web", [B("mcp__playwright__browser_navigate", "navigate http://localhost:5173/orders"), B("mcp__playwright__browser_click", "click Lọc trạng thái"),
                             B("mcp__playwright__browser_take_screenshot", "take_screenshot"), B("Edit", "bugs/BUG-001-loc-don-sai-trang-thai.md"), B("Edit", "qa/BUGS.md", dur=0.4)])
e = work(t + 3, "qa-e2e", [B("mcp__mobile-mcp__mobile_launch_app", "mở app vn.demo.app"), B("mcp__playwright__browser_click", "click Duyệt đơn"),
                            B("mcp__mobile-mcp__mobile_take_screenshot", "screenshot"), B("Edit", "bugs/BUG-004-duyet-don-khong-dong-bo.md"), B("Edit", "qa/BUGS.md", dur=0.4)])
# 3 QA chạy song song: ghi BUGS.md theo đúng thứ tự thời gian
for when, role, bid, st, msg in sorted([(m, "qa-mobile", "BUG-002", "done", "BUGS: done BUG-002"), (w, "qa-web", "BUG-001", "reopened", "BUGS: reopened BUG-001 (vẫn sai khi phân trang)"),
                                        (e, "qa-e2e", "BUG-004", "done", "BUGS: done BUG-004")]):
    bug_status(when + 0.5, [bid], st)
    stop(when + 3, role, "DONE", msg)

# ---- vòng 2: fix lại BUG-001 ----
t = max(m, w, e) + 10
set_step(t, "2", "4 — Dev fix BUG-001 (reopened)", "Vòng 2: BUG-001 reopened → dev")
t += 4
dispatch(t, "dev", "Dev fix BUG-001 reopened", "BUG-001 reopened: lọc sai khi phân trang…")
d = work(t + 1, "dev", [B("Edit", "qa/BUGS.md", dur=0.4)])
bug_status(d + 1, ["BUG-001"], "in_progress", "dev")
d = work(d, "dev", [B("Read", "pages/orders.tsx"), B("Edit", "pages/orders.tsx"), B("Bash", "pnpm --filter web-admin test", dur=14), B("Bash", "git commit -am 'fix: giữ filter khi phân trang'")])
stop(d + 3, "dev", "DONE", "DID: BUG-001 giữ query filter khi đổi trang")
t = d + 6
dispatch(t, "reviewer", "Review BUG-001 vòng 2", "Review BUG-001…")
r = work(t + 1, "reviewer", [B("Bash", "git diff HEAD~1"), B("Read", "pages/orders.tsx")])
ev(r + 2, ev="fs:review", source="fs", id="BUG-001", verdict="APPROVE")
stop(r + 3, "reviewer", "DONE", "VERDICT: BUG-001 APPROVE")
t = r + 6
set_step(t, "2", "5 — Deploy web admin", "Vòng 2 Bước 5: deploy")
dispatch(t + 3, "devops", "Deploy BUG-001", "Deploy web admin…")
o = work(t + 4, "devops", [B("Bash", "pnpm --filter web-admin build", dur=26), B("Bash", "pm2 restart web-admin"), B("Bash", "curl -sI localhost:5173"), B("Edit", "qa/BUGS.md", dur=0.4)])
bug_status(o + 1, ["BUG-001"], "in_review")
stop(o + 3, "devops", "DONE", "BUGS: in_review BUG-001")
t = o + 6
set_step(t, "2", "6 — Retest BUG-001", "Vòng 2 Bước 6: retest")
dispatch(t + 3, "qa-web", "Retest BUG-001 vòng 2", "Retest BUG-001…")
w = work(t + 4, "qa-web", [B("mcp__playwright__browser_navigate", "navigate http://localhost:5173/orders?page=2"), B("mcp__playwright__browser_click", "click Lọc trạng thái"),
                           B("mcp__playwright__browser_take_screenshot", "take_screenshot"), B("Edit", "qa/BUGS.md", dur=0.4)])
bug_status(w + 1, ["BUG-001"], "done")
stop(w + 3, "qa-web", "DONE", "BUGS: done BUG-001")

# ---- Bước 7–8: kết thúc ----
t = w + 10
set_step(t, "2", "8 — Kết thúc: báo cáo + release", "Bước 7: đạt điều kiện dừng → Bước 8")
t += 4
dispatch(t, "ba", "BA viết FINAL_REPORT", "Viết qa/FINAL_REPORT.md…")
dispatch(t + 0.6, "release", "Release build bản phát hành", "Build APK release + web build + RELEASE_NOTES…")
b = work(t + 1, "ba", [B("Read", "qa/BUGS.md"), B("Read", "qa/TEST_PLAN.md"), B("Write", "qa/FINAL_REPORT.md")])
stop(b + 2, "ba", "DONE", "NOTES: qa/FINAL_REPORT.md")
rl = work(t + 2, "release", [B("Bash", "fvm flutter build apk --release", dur=58), B("Bash", "pnpm --filter web-admin build", dur=24), B("Bash", "zip -r qa/release/web-build.zip dist"),
                              B("Write", "qa/release/RELEASE_NOTES.md")])
ev(rl + 1.5, ev="fs:release", source="fs")
stop(rl + 3, "release", "DONE", "NOTES: qa/release/RELEASE_NOTES.md")
t = max(b, rl) + 8
state["status"] = "DONE"
state["log"].append("DONE: 4 bug (2 urgent, 1 high) đã fix; 2 medium còn mở")
pm_tool(t, "Edit", "qa/STATE.md")
fs_state(t + 1.5)
ev(t + 4, ev="Stop")

events.sort(key=lambda e: e["ts"])
with open(os.path.join(HERE, "sample-events.jsonl"), "w", encoding="utf-8") as f:
    for e in events:
        f.write(json.dumps(e, ensure_ascii=False) + "\n")
qa = os.path.join(HERE, "qa")
os.makedirs(os.path.join(qa, "bugs"), exist_ok=True)
os.makedirs(os.path.join(qa, "reviews"), exist_ok=True)
os.makedirs(os.path.join(qa, "release"), exist_ok=True)
open(os.path.join(qa, "STATE.md"), "w", encoding="utf-8").write(state_text())
open(os.path.join(qa, "BUGS.md"), "w", encoding="utf-8").write(bugs_text())
open(os.path.join(qa, "BLOCKERS.md"), "w", encoding="utf-8").write(blk_text())
for b in bugs.values():
    open(os.path.join(qa, "bugs", "%s-%s.md" % (b["id"], b["slug"])), "w", encoding="utf-8").write(
        "---\nid: %s\ntitle: \"%s\"\ntype: %s\ncomponent: %s\npriority: %s\nstatus: %s\nfound_by: %s\nassignee: %s\n---\n\n(dữ liệu mẫu cho demo văn phòng)\n"
        % (b["id"], b["title"], b["type"], b["comp"], b["pri"], b["status"], b["found_by"], b["assignee"]))
for bid in ("BUG-001", "BUG-002", "BUG-004"):
    open(os.path.join(qa, "reviews", bid + ".md"), "w", encoding="utf-8").write("# Review %s\n\nVERDICT: APPROVE\n\n(dữ liệu mẫu)\n" % bid)
open(os.path.join(qa, "release", "RELEASE_NOTES.md"), "w", encoding="utf-8").write("# Release notes (mẫu)\n\n- BUG-001, BUG-002, BUG-004 đã sửa\n")
print("sample-events.jsonl: %d dòng" % len(events))
