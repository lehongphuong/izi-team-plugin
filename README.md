# izi-team — Claude Code plugin: team ảo tự test · fix · deploy · retest

Một plugin cho Claude Code biến phiên làm việc thành một team đầy đủ vai:

```
/team
 └─ điều phối (PM) ── chỉ giao việc, đọc báo cáo ngắn, giữ vòng lặp
     ├─ ba          khám phá hệ thống, test plan, phân xử nghiệp vụ, báo cáo cuối
     ├─ qa-mobile   test app trên emulator (mobile-mcp): chức năng + UI + UX
     ├─ qa-web      test web admin trên trình duyệt (playwright): chức năng + phân quyền + UI
     ├─ qa-e2e      luồng chéo mobile ↔ web, xác nhận DB
     ├─ dev         fix bug theo nguyên nhân gốc; gỡ blocker cho QA (OTP, tài khoản, seed, mock)
     ├─ reviewer    đọc diff trước khi deploy: APPROVE / REQUEST_CHANGES
     ├─ devops      dựng môi trường, deploy server dev, rebuild app, smoke test
     └─ release     build APK/AAB/TestFlight/web + RELEASE_NOTES khi sạch bug
```

Bug, screenshot, log, review, bản build đều nằm trong thư mục **`qa/`** của repo — không cần Jira/Plane (Plane là tùy chọn).

## Cài

```bash
# 1. Thêm marketplace & cài plugin (trong Claude Code)
/plugin marketplace add lehongphuong/izi-team-plugin
/plugin install izi-team@izisoft

# 2. Mở Claude Code ở THƯ MỤC CHA chứa các repo của dự án (mobile + web + backend), rồi:
/team-setup      # ghi allowlist quyền, tạo qa/, kiểm tra adb/emulator/node
/team            # bắt đầu vòng lặp
```
MCP `mobile-mcp` và `playwright` đi kèm plugin (`.mcp.json`). Cần sẵn: Node ≥ 18, Android SDK (`adb`, 1 AVD) hoặc Xcode, và backend/web chạy được theo README của dự án.

## Chế độ môi trường (hỏi 1 lần khi bắt đầu, hoặc truyền thẳng)
| Chế độ | Khi nào | Quyền |
|---|---|---|
| `local` | backend/DB local hoặc staging riêng | toàn quyền |
| `server-new` | server chính nhưng dự án mới, chưa có user thật | toàn quyền |
| `server-live` | server chính của dự án đang chạy | chỉ tạo dữ liệu có tiền tố `ZQA_`, ghi `qa/TEST_DATA_MANIFEST.md`, không chạm dữ liệu thật, backup trước deploy, migration chỉ thêm, **tự dọn dữ liệu test khi xong** |

## Tham số
`/team` · `/team server-live` · `/team mobile` · `/team web` · `/team medium` (fix cả Medium) · `/team plane` (đồng bộ lên Plane) · `/team no-release` · `/team "luồng đặt đơn và duyệt đơn"`

## 🏢 Văn phòng theo dõi (`/team-office`)
Trang web hoạt hình tại `http://localhost:7777/office/` hiển thị từng vai đang làm gì (bong bóng việc, đồng hồ, số lượt), vòng/bước hiện tại, số bug và nhật ký — dữ liệu lấy từ hooks `SubagentStart/Stop` + `qa/STATE.md` + `qa/BUGS.md`, tự cập nhật mỗi 2 giây. `/team` tự bật khi bắt đầu; tắt bằng `/team-office stop`.

![office](docs/office.png)

## Thư mục qa/ sinh ra
```
qa/STATE.md        trạng thái vòng lặp (resume được)     qa/BUGS.md       bảng tổng bug
qa/bugs/BUG-001-*.md  chi tiết từng bug                    qa/evidence/BUG-001/  ảnh, log, request
qa/evidence/screens/{mobile,web}/  ảnh review UI mọi màn    qa/reviews/      kết quả review diff
qa/BLOCKERS.md     QA kẹt gì → dev/devops gỡ              qa/release/      APK/AAB/web + RELEASE_NOTES
qa/PROJECT_CONTEXT.md TEST_PLAN.md TEST_ACCOUNTS.md TEST_CASES.md ENV.md UI_REVIEW.md UX_REVIEW.md FINAL_REPORT.md
```
Xem quy định đầy đủ trong `skills/qa-playbook/TRACKER.md`.

## Vì sao nó không dừng giữa chừng
- **Kẹt ≠ dừng**: QA ghi `qa/BLOCKERS.md`, test phần khác; điều phối giao dev/devops gỡ, rồi giao lại QA.
- **Không hỏi quyền**: `/team-setup` ghi allowlist vào `.claude/settings.local.json`.
- **Stop hook**: `scripts/keep-going.sh` chặn kết thúc phiên khi `qa/STATE.md` chưa `STATUS: DONE`/`NEED_HUMAN` (trần 200 lần, chỉnh bằng `TEAM_MAX_CONTINUES`).
- **Context không phình**: việc nặng ở sub agent; điều phối chỉ giữ STATE + báo cáo ≤20 dòng.

## Khi nào nó hỏi người thật
Backend là production; repo không có thông tin server/DB/deploy; dịch vụ ngoài thật không mock được; 1 bug retest fail 3 lần; quá 8 vòng. Lúc đó `qa/STATE.md` ghi `STATUS: NEED_HUMAN` + lý do.

## Cảnh báo
Agent `dev` và `devops` có quyền SSH/DB/deploy theo thông tin trong repo. Hàng rào thật là `.env` của bạn: chỉ để thông tin dev/staging trong repo mà team chạy. Prompt có cấm chạm production nhưng không thay được phân quyền thật.

## Tuỳ chỉnh
- Model từng vai: thêm `model: sonnet` / `model: opus` vào frontmatter `agents/*.md` (gợi ý: qa-* sonnet, dev/ba/reviewer opus).
- Checklist test: `skills/qa-playbook/SKILL.md`. Quy định bug: `skills/qa-playbook/TRACKER.md`.
- Số vòng / số bug mỗi lượt: `skills/team/SKILL.md`.

## Phát triển local
```bash
git clone https://github.com/lehongphuong/izi-team-plugin && cd izi-team-plugin
claude plugin validate .
# dùng thử không cần cài:
claude --plugin-dir ./plugins/izi-team
```
MIT © IZI Software
