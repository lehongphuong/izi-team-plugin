# BUG TRACKER LOCAL — quy định thư mục `qa/`

Toàn bộ bug, bằng chứng, trạng thái nằm trong repo, không cần công cụ ngoài. Mọi agent đọc/ghi theo đúng quy định này.

```
qa/
  STATE.md                 # trạng thái vòng lặp (chỉ điều phối ghi)
  BLOCKERS.md              # QA kẹt gì, dev/devops gỡ
  BUGS.md                  # BẢNG TỔNG — 1 dòng / bug, cập nhật mỗi khi đổi trạng thái
  bugs/
    BUG-001-otp-gui-2-lan.md
    BUG-002-admin-duyet-don-app-khong-nhan.md
  evidence/
    BUG-001/  01-form.png  02-sau-khi-bam.png  logcat.txt  request.json
    BUG-002/  ...
    screens/  mobile/<ten-man>.png   web/<ten-trang>.png     # ảnh review UI toàn bộ màn
  reviews/   BUG-001.md     # kết quả reviewer đọc diff
  release/   RELEASE_NOTES.md  app-release.apk  web-build.zip
  PROJECT_CONTEXT.md  TEST_PLAN.md  TEST_ACCOUNTS.md  TEST_CASES.md  ENV.md
  UI_REVIEW.md  UX_REVIEW.md  FINAL_REPORT.md
```

## Cấp ID
`BUG-<3 chữ số>` tăng dần. Lấy số kế tiếp = số lớn nhất trong `qa/bugs/` + 1 (dùng `ls qa/bugs | sort | tail -1`). Issue UI/UX cũng dùng BUG-xxx, phân biệt bằng `type`.

## File bug `qa/bugs/BUG-xxx-<slug>.md`
```markdown
---
id: BUG-001
title: "[Bug][Mobile][Đăng ký] Bấm Gửi OTP 2 lần tạo 2 request"
type: bug | ui | ux            # bug = chức năng, ui = giao diện, ux = luồng/nghiệp vụ
component: mobile | web | api | e2e
screen: Đăng ký
priority: urgent | high | medium | low
status: open | in_progress | in_review | done | reopened | wontfix | cannot_reproduce
found_by: qa-mobile
found_at: 2026-11-28 11:40
build: <branch@sha đang test>
assignee: -                    # dev ghi tên mình khi nhận
fix_branch: -                  # dev ghi
deployed_build: -              # devops ghi
retest_count: 0
---

## Môi trường
Mobile: Pixel 7 API 34 · Web: Chrome 1440×900 · Backend: staging (https://…)

## Tài khoản dùng
khách: qa+customer+20261128@izisoft.io

## Các bước tái hiện
1. [Mobile] …
2. [Web] …

## Kết quả thực tế
…

## Kết quả mong đợi  (type ux/ui: "Đề xuất TO-BE")
…

## Bằng chứng
- evidence/BUG-001/01-form.png — form trước khi bấm
- evidence/BUG-001/02-sau-khi-bam.png — 2 toast hiện ra
- evidence/BUG-001/logcat.txt (dòng 120–140)
- evidence/BUG-001/request.json — 2 POST /otp cách nhau 180ms

## Gợi ý nguyên nhân
lib/screens/register.dart:88 — nút không disable sau lần bấm đầu

## Nhật ký
- 2026-11-28 11:40 qa-mobile: tạo
- 2026-11-28 12:05 dev: nhận, nguyên nhân …, fix ở fix/BUG-001-otp-double-tap (sha)
- 2026-11-28 12:20 reviewer: APPROVE
- 2026-11-28 12:30 devops: deployed mobile build sha → in_review
- 2026-11-28 12:45 qa-mobile: retest PASS → done
```

## `qa/BUGS.md` — bảng tổng
```markdown
| ID | Pri | Type | Comp | Status | Title | Assignee |
|---|---|---|---|---|---|---|
| BUG-001 | urgent | bug | mobile | done | [Bug][Mobile][Đăng ký] Bấm Gửi OTP 2 lần… | dev |
```
Ai đổi `status` trong file bug thì PHẢI cập nhật dòng tương ứng ở BUGS.md ngay. Điều phối chỉ đọc BUGS.md (nhẹ), không đọc từng file bug.

## Quy tắc chung
- **Tái hiện 2 lần rồi ghi ngay**, không gom cuối. Ghi xong in ra chat `✅ BUG-xxx [pri][comp] title`.
- **Chống trùng**: trước khi tạo, `grep -i` từ khóa màn hình/triệu chứng trong `qa/BUGS.md`; trùng → thêm vào Nhật ký của bug cũ + bằng chứng mới, không tạo mới. Lỗi lặp nhiều màn (padding không đều toàn app) → 1 bug kèm danh sách màn.
- **Bằng chứng bắt buộc** cho mỗi bug: ≥1 screenshot (mobile/web) đặt trong `qa/evidence/BUG-xxx/`, tên file có số thứ tự + mô tả ngắn; crash kèm log; lỗi API kèm request/response. Không có bằng chứng = không được tạo bug.
- **Ảnh review UI toàn bộ màn** lưu `qa/evidence/screens/<mobile|web>/<ten-man>.png` để reviewer/BA/người dùng xem lại sau.
- **Priority**: crash / mất-sai dữ liệu / lỗ hổng phân quyền / luồng chéo đứt → urgent; luồng chính không hoàn thành / vỡ layout che nội dung → high; sai nhưng có cách khác / lệch design / không nhất quán → medium; cosmetic, chính tả, tinh chỉnh thẩm mỹ → low.
- **Vòng đời**: open → (dev nhận) in_progress → (devops deploy) in_review → (QA retest pass) done | (fail) reopened (+1 retest_count, về hàng đợi dev). Dev không tái hiện được → cannot_reproduce + ghi rõ đã thử gì → điều phối giao BA/QA xác minh lại. BA quyết không sửa → wontfix + lý do.
- Mỗi bước đổi trạng thái ghi 1 dòng vào **Nhật ký** (ai, lúc nào, làm gì).

## Đồng bộ Plane (tùy chọn)
Chỉ khi điều phối được gọi với tham số `plane` và MCP `plane` có cấu hình: devops/ba tạo work item tương ứng trên Plane ở cuối mỗi vòng (title, priority, mô tả = nội dung file bug, link tới đường dẫn file). ID Plane ghi thêm vào frontmatter `plane_id:`. Nguồn sự thật vẫn là `qa/bugs/`.
