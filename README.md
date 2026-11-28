<div align="center">

# 🏢 izi-team

**Một team phần mềm ảo chạy trong Claude Code — tự test, tự fix, tự deploy, tự test lại, đến khi app sạch bug.**

*A virtual software team for Claude Code: BA → QA → Dev → Reviewer → DevOps → Release, looping until your mobile app + web admin are bug-free.*

[![Claude Code Plugin](https://img.shields.io/badge/Claude%20Code-plugin-5A45FF)](https://code.claude.com/docs/en/plugins)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Made by IZI Software](https://img.shields.io/badge/made%20by-IZI%20Software-ff6b35)](https://izisoft.io)

<img src="docs/office-demo.gif" alt="IZI Team Office — PM giao việc, QA test, bug bay lên Kanban, dev fix, devops deploy, retest" width="900">

</div>

---

## Vấn đề nó giải quyết

Bạn dùng Claude Code làm xong một app mobile + web admin. App chạy, nhưng:

- nhiều bug, luồng đi không hợp lý vì **không có BA/QA** ngồi test như người thật;
- bảo Claude "test đi" thì nó chạy được một lúc rồi **dừng** — hết context, hoặc kẹt OTP/tài khoản rồi quay sang hỏi bạn;
- mỗi lần fix xong lại phải tự deploy, tự test lại, tự nhắc nó tiếp.

`izi-team` biến một phiên Claude Code thành **một team đủ vai**, có người điều phối, có quy trình, có bug tracker, và quan trọng nhất: **không dừng giữa chừng**.

## Team gồm ai

```
/team  ─ ĐIỀU PHỐI (PM) — chỉ giao việc, đọc báo cáo ≤20 dòng, giữ vòng lặp
          │
          ├─ 🧑‍🏫 ba          khám phá hệ thống, viết test plan & luồng e2e, phân xử nghiệp vụ, báo cáo cuối
          ├─ 🧑‍🔬 qa-mobile   test app trên emulator (mobile-mcp): chức năng · edge case · UI · UX
          ├─ 👩‍💻 qa-web      test web admin trên trình duyệt (playwright): chức năng · phân quyền · UI
          ├─ 🕵️ qa-e2e      luồng chéo mobile ↔ web ↔ DB (khách đặt đơn → admin duyệt → tài xế nhận)
          ├─ 👨‍💻 dev         fix theo nguyên nhân gốc; gỡ kẹt cho QA: tạo tài khoản, lấy OTP, seed, mock
          ├─ 🧐 reviewer    đọc diff trước khi deploy: APPROVE / REQUEST_CHANGES
          ├─ 🧑‍🔧 devops      dựng môi trường, deploy server dev, rebuild app, smoke test
          └─ 🚀 release     build APK/AAB/TestFlight/web + RELEASE_NOTES khi sạch bug
```

Mỗi vai là một sub agent với context riêng. Điều phối chỉ giữ trạng thái trong `qa/STATE.md` nên không bao giờ "đầy đầu".

## Vòng lặp

```
Bước 0   hỏi 1 câu: môi trường local / server-new / server-live  →  ba ∥ devops ∥ dev chuẩn bị
Bước 1   qa-mobile ∥ qa-web  →  qa-e2e                       (ghi bug + bằng chứng vào qa/ NGAY)
Bước 2   QA kẹt gì? → dev (OTP, tài khoản, data) / devops (server) gỡ → giao lại QA tiếp
Bước 3   gom bug urgent/high từ qa/BUGS.md
Bước 4   dev fix (≤3 bug/lượt, song song nếu độc lập) → nhánh fix/BUG-xxx
Bước 4.5 reviewer đọc diff → APPROVE hay trả lại dev
Bước 5   devops deploy + rebuild app → bug sang in_review
Bước 6   QA retest → done / reopened
Bước 7   còn urgent/high hoặc có bug mới? → quay lại Bước 1 (tối đa 8 vòng)
Bước 8   server-live: dev DỌN DỮ LIỆU TEST → ba viết FINAL_REPORT → release build bản gửi khách
```

## Cài đặt (5 phút)

**Yêu cầu:** [Claude Code](https://code.claude.com) · Node ≥ 18 · Android Studio (có `adb` + 1 máy ảo) hoặc Xcode · dự án của bạn chạy được theo README của nó.

**1. Cài plugin** — gõ trong Claude Code:
```
/plugin marketplace add lehongphuong/izi-team-plugin
/plugin install izi-team@izisoft
```
Plugin mang theo sẵn 2 MCP: `mobile-mcp` (điều khiển emulator) và `playwright` (điều khiển trình duyệt). Không cần cài thêm.

**2. Mở Claude Code ở thư mục cha chứa các repo của dự án** (mobile + web + backend nằm cạnh nhau là tốt nhất):
```
my-project/
  mobile-app/      ← Flutter / React Native / native
  web-admin/       ← React / Vue / Next…
  backend/         ← API + DB (hoặc chỉ cần URL dev trong .env)
```
```bash
cd my-project && claude
```

**3. Chuẩn bị một lần cho dự án:**
```
/team-setup
```
Nó ghi `.claude/settings.local.json` (allowlist lệnh để không bị hỏi quyền), tạo thư mục `qa/`, kiểm tra adb/emulator/node.

**4. Chạy:**
```
/team
```
Nó sẽ hỏi đúng một câu về môi trường (xem bên dưới), bật trang văn phòng theo dõi, rồi tự chạy tới khi xong.

## Chế độ môi trường — câu hỏi duy nhất

| Trả lời | Khi nào dùng | Team được làm gì |
|---|---|---|
| `local` | backend/DB chạy local hoặc staging riêng | toàn quyền |
| `server-new` | dùng thẳng server chính, nhưng dự án **mới**, chưa có người dùng thật | toàn quyền thêm/sửa/xóa, migration, deploy thẳng |
| `server-live` | server chính của dự án **đang chạy** có người dùng thật | vẫn test & tạo dữ liệu, nhưng: mọi dữ liệu test mang tiền tố **`ZQA_`** và được ghi vào `qa/TEST_DATA_MANIFEST.md`; không sửa/xóa dữ liệu thật; backup DB trước deploy; migration chỉ được thêm; không gửi SMS/push/email thật; **tự dọn sạch dữ liệu test khi xong** |

Truyền thẳng để khỏi hỏi: `/team server-live`.

## Bug tracker nằm ngay trong repo

Không cần Jira/Plane. Mọi thứ trong thư mục `qa/`:

```
qa/
  BUGS.md                    bảng tổng — 1 dòng/bug (ID, priority, type, status, assignee)
  bugs/BUG-001-<slug>.md     chi tiết: bước tái hiện, kết quả, gợi ý nguyên nhân file:line, nhật ký ai làm gì
  evidence/BUG-001/          screenshot đánh số, logcat, request/response
  evidence/screens/          ảnh review UI của MỌI màn mobile & web
  reviews/BUG-001.md         kết quả reviewer đọc diff
  BLOCKERS.md                QA đang kẹt gì → dev/devops gỡ
  STATE.md                   trạng thái vòng lặp — phiên bị ngắt, gõ /team là chạy tiếp
  TEST_DATA_MANIFEST.md      (server-live) mọi bản ghi test đã tạo, để dọn
  release/                   APK/AAB/web build + RELEASE_NOTES.md
  PROJECT_CONTEXT.md · TEST_PLAN.md · TEST_ACCOUNTS.md · TEST_CASES.md · UI_REVIEW.md · UX_REVIEW.md · FINAL_REPORT.md
```

Bug được ghi **ngay khi bắt được** (tái hiện 2 lần, có screenshot mới được tạo), không dồn cuối. Muốn đẩy thêm lên Plane: `/team plane`.

## 🏢 Văn phòng theo dõi

`/team` tự mở `http://localhost:7777/office/` — một văn phòng pixel-art: mỗi vai là một nhân vật đi lại, ngồi gõ, mang giấy đi giao việc/nộp báo cáo **theo đúng sự kiện thật** của Claude Code. Nhìn vài giây là biết ai đang làm gì (bong bóng ghi tool đang chạy: 🔨 Bash · 📄 Read · ✏️ Edit · 🔍 Grep · 📱 mobile · 🌐 playwright), ai đang kẹt (❗), vòng/bước nào (bảng trắng sau PM), bao nhiêu bug ở cột nào trên Kanban.

Dữ liệu: hook bắt mọi tool của phiên chính và từng sub agent (`PreToolUse/PostToolUse *`, `SubagentStart/Stop`…) ghi vào `qa/office/events.jsonl`; server nhỏ (python chuẩn) theo dõi `qa/STATE.md`, `BUGS.md`, `BLOCKERS.md`, `reviews/`, `release/`. Không gán bừa: sự kiện không xác định được vai hiện là nhân vật "Khách" hoặc tag "(suy đoán)". Chi tiết: [`office/FIELDS.md`](plugins/izi-team/office/FIELDS.md), [`office/ARCHITECTURE.md`](plugins/izi-team/office/ARCHITECTURE.md).

```
/team-office          bật cho dự án hiện tại (mỗi dự án một cổng 7777, 7778, …)
/team-office replay   tua lại cả phiên 10×/30×/60×
/team-office demo     xem thử với dữ liệu mẫu, không cần chạy /team
/team-office hub      một trang (cổng 7700) gom mọi dự án thành tab
/team-office list     liệt kê văn phòng đang chạy  ·  /team-office stop   tắt
```

Trên trang: click nhân vật → việc đang nhận, 20 tool gần nhất; hover thẻ Kanban → bug, click mở file bug; 🔊 âm thanh (tắt mặc định), 🔔 thông báo NEED_HUMAN/bug urgent, 🌓 sáng/tối, 📺 chế độ TV, 📷 chụp ảnh, ⏺/💾 xuất GIF 30 giây gần nhất (lưu vào `qa/office/exports/`).

## Tham số `/team`

| | |
|---|---|
| `/team` | toàn hệ thống |
| `/team mobile` · `/team web` | chỉ một thành phần |
| `/team "luồng đặt đơn và duyệt đơn"` | chỉ một phạm vi luồng (vẫn test xuyên hệ thống) |
| `/team local` · `server-new` · `server-live` | chọn môi trường, bỏ qua câu hỏi |
| `/team medium` | fix cả bug Medium (mặc định chỉ Urgent/High) |
| `/team plane` | đồng bộ bug lên Plane (cần MCP `plane`) |
| `/team no-release` | không build bản phát hành cuối |

Có thể ghép: `/team server-live medium no-release`.

## Vì sao nó không dừng giữa chừng

| Trước đây | Bây giờ |
|---|---|
| Kẹt OTP / tài khoản → quay sang hỏi bạn | QA ghi vào `qa/BLOCKERS.md`, test phần khác; điều phối giao `dev` vào server gỡ, rồi giao lại QA |
| Hỏi quyền mỗi lệnh | `/team-setup` ghi allowlist |
| Một phiên làm hết → đầy context → tóm tắt rồi nghỉ | việc nặng ở sub agent; điều phối chỉ đọc báo cáo ≤20 dòng |
| Claude "thấy xong rồi" và kết thúc lượt | Stop hook chặn khi `qa/STATE.md` chưa `STATUS: DONE` |
| Phiên bị ngắt | `/team` đọc `qa/STATE.md` và chạy tiếp |

**Nó chỉ dừng hỏi người thật khi:** chưa chọn được môi trường; repo không có thông tin server/DB/deploy; dịch vụ ngoài thật (thanh toán, SMS) không mock được và chặn luồng chính; một bug retest fail 3 lần; quá 8 vòng. Khi đó `qa/STATE.md` ghi `STATUS: NEED_HUMAN` kèm lý do.

## ⚠️ Nên biết trước khi bật

- Agent `dev` và `devops` **có quyền SSH/DB/deploy** theo đúng thông tin trong `.env`/docs của repo. Prompt có cấm chạm dữ liệu thật, nhưng hàng rào thật là của bạn: chỉ để thông tin dev/staging trong repo mà team chạy; với `server-live` hãy đảm bảo đã có backup độc lập.
- Mỗi vòng đầy đủ là 6–10 lượt sub agent. Để tiết kiệm, thêm `model: sonnet` vào frontmatter các file `agents/qa-*.md`; giữ `opus` cho `dev`, `ba`, `reviewer`.
- Luồng cần OTP thật: nên để backend dev có OTP cố định (vd `000000` khi `APP_ENV != production`) — `dev` sẽ tự tìm/bật nếu code hỗ trợ.

## Tuỳ biến

| Muốn đổi | Sửa ở |
|---|---|
| Checklist test (chức năng, UI, UX) | `plugins/izi-team/skills/qa-playbook/SKILL.md` |
| Quy định bug, tiền tố dữ liệu test, cách dọn | `plugins/izi-team/skills/qa-playbook/TRACKER.md` |
| Quy trình, số vòng, số bug mỗi lượt | `plugins/izi-team/skills/team/SKILL.md` |
| Hành vi từng vai, model | `plugins/izi-team/agents/*.md` |
| Giao diện văn phòng | `plugins/izi-team/office/src/` rồi chạy `office/build.sh` (xem `office/ARCHITECTURE.md`) |

Phát triển local không cần cài:
```bash
git clone https://github.com/lehongphuong/izi-team-plugin && cd izi-team-plugin
claude plugin validate .
claude --plugin-dir ./plugins/izi-team
```

## Cấu trúc repo

```
.claude-plugin/marketplace.json      ← để /plugin marketplace add
plugins/izi-team/
  .claude-plugin/plugin.json
  .mcp.json                          mobile-mcp + playwright
  skills/team/                       /team — điều phối
  skills/team-setup/                 /team-setup
  skills/team-office/                /team-office
  skills/qa-playbook/                checklist + TRACKER.md
  agents/                            ba · qa-mobile · qa-web · qa-e2e · dev · reviewer · devops · release
  hooks/hooks.json                   Stop (giữ vòng lặp) + mọi tool/SubagentStart/Stop (văn phòng)
  scripts/                           keep-going.sh · log-event.sh · office.sh
  office/                            src/ (mã nguồn) · index.html, hub.html (bản build) · server.py · fixtures/ · test/
```

## Đóng góp

Issue và PR đều hoan nghênh — đặc biệt là checklist test cho framework/ngành khác, và bản dịch tiếng Anh của playbook.

MIT © [IZI Software](https://izisoft.io) · Đà Nẵng, Việt Nam
