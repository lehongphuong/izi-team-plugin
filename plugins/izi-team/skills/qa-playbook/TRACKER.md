# BUG TRACKER LOCAL — quy định thư mục `qa/`

Toàn bộ bug, bằng chứng, trạng thái nằm trong repo, không cần công cụ ngoài. Mọi agent đọc/ghi theo đúng quy định này.

```
qa/
  STATE.md                 # trạng thái vòng lặp, chuyến fix, phân thiết bị (chỉ điều phối ghi, ≤16KB — xem mục STATE)
  STATE_LOG.md             # nhật ký cũ state-trim.sh tách khỏi STATE (chỉ ba đọc khi viết FINAL_REPORT)
  BRIEF.md                 # tóm tắt ≤60 dòng cho agent dev/retest (BA viết sau Bước 0, điều phối cập nhật)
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
  retest/    T3.md          # checklist retest của chuyến T3 (ba viết sẵn) + kết quả PASS/FAIL QA ghi vào
  runs/      2026-11-29-dot1/   # lưu trữ một đợt đã xong (archive.sh) — xem mục LƯU TRỮ SAU MỖI ĐỢT
  auto/      api-smoke.sh  web/*.spec.ts   # test tự động chạy lại mỗi vòng (playbook "TEST TỰ ĐỘNG")
  .browser-mode            # headless (mặc định) | watch | headed — chế độ trình duyệt của QA
  .browser-port            # cổng Chrome dùng chung của dự án (chế độ watch, browser.sh ghi — không commit)
  .devices                 # máy ảo riêng của dự án: ANDROID_AVD/SERIAL/PORT, IOS_NAME/UDID (device.sh ghi — không commit)
  bin/                     # heavy.sh · capacity.sh · device.sh · archive.sh · state-trim.sh (chép từ plugin mỗi lần /team chạy — không commit)
  .playwright/             # file tạm của Playwright MCP (không commit)
  release/   RELEASE_NOTES.md  app-release.aab  web-<ver>.zip  REJECTION.md (lý do store từ chối, nếu có)
    store/   listing.md  APP_REVIEW_NOTES.md  PRIVACY_ANSWERS.md  screenshots/{android,ios}/NN-<man>.png  CAPTIONS.md  (store-review soạn; release thêm "có gì mới")
  STORE_REVIEW.md          # store-review: KẾT LUẬN ĐẠT/CHƯA ĐẠT theo luật App Store + Google Play, việc người dùng làm trên console
  DEMO_DATA.md             # demo-data: STATUS READY/PARTIAL, đã nạp gì (id), nguồn tham khảo + giấy phép ảnh
  demo/      demo-data.json  load.sh  images/   # bộ dữ liệu demo + script nạp lại idempotent (load.sh <base_url> [token])
  STORE.md   thông tin phát hành: package/bundle id, track, URL production, đường dẫn khoá (không chứa bí mật)
  TEST_DATA_MANIFEST.md    # server-live: mọi bản ghi test đã tạo (bảng, id, tạo lúc) để dọn
  office/                  # events.jsonl + index.html của văn phòng theo dõi (không commit)
  PROJECT_CONTEXT.md  TEST_PLAN.md  TEST_ACCOUNTS.md  TEST_CASES.md  ENV.md
  UI_REVIEW.md  UX_REVIEW.md  FINAL_REPORT.md
  DESIGN_SYSTEM.md         # designer: quy chuẩn màu/chữ/khoảng cách/thành phần + file theme gốc
  DESIGN_REVIEW.md         # designer: điểm từng màn trước → sau
  design/    home.md  home.html  <man>.md  <man>.html   # spec + mockup HTML 390×844 màn thiết kế lại
             COLOR_AUDIT.md  COLOR_REFRESH_LOG.md          # dev: kiểm kê màu + nhật ký làm mới hệ màu (COLOR_REFRESH.md)
  # chỉ khi làm dự án mới (/team-build):
  REQUIREMENTS.md          # yêu cầu gốc của người dùng, nguyên văn
  SPEC.md                  # BA: vai, user story, AC-xx, thực thể, API, màn, E2E, giả định
  BASE_CONTEXT.md          # stack + quy ước + file mẫu của base (dev mọi FEAT làm theo)
  FEATURES.md              # BẢNG TỔNG tính năng — 1 dòng / FEAT
  features/  FEAT-000-nen-mong.md  FEAT-001-dang-nhap.md ...
  reviews/   FEAT-001.md
```

**Gốc `qa/` chỉ chứa các file có tên ở trên.** Việc/kết quả theo chuyến, theo vòng → thư mục con (`retest/T<n>.md`, `reviews/`, `evidence/`); không agent nào tạo file mới ở gốc (`RETEST_T21.md`, `NOTES_xxx.md`…). Cần loại file mới thì hỏi điều phối.

## `qa/STATE.md` — giữ nhỏ (≤16KB)
- **Nhật ký ≤40 dòng**, mỗi dòng một sự kiện ≤200 ký tự (ai · làm gì · kết quả). Chi tiết (danh sách bug, lý do, lệnh đã chạy) để trong file bug / `qa/retest/` / `qa/reviews/`, Nhật ký chỉ trỏ tới.
- Nhật ký cũ do `state-trim.sh` chuyển sang cuối `qa/STATE_LOG.md` (hook tự chạy khi STATE > 16KB; tay: `bash qa/bin/state-trim.sh`). Đầu mục Nhật ký còn dòng `- (nhật ký cũ: qa/STATE_LOG.md — tổng <k> dòng)`; dòng > 300 ký tự bị cắt còn 200 + `…`, bản đầy đủ ở STATE_LOG. Script in `STATE_WARN` → mục khác quá dài, điều phối tự rút gọn mục đó.
- Sub agent chỉ đọc phần đầu: `sed -n '1,/^## Nhật ký/p' qa/STATE.md`. Không đọc `qa/STATE_LOG.md`, trừ ba khi viết FINAL_REPORT.
- Khi dừng chờ người: dòng `STATUS` ở đầu file kèm khối dưới (văn phòng và izi-company đọc). Năm dòng cuối (`Lúc`…`Dự phòng`) chỉ ghi khi `NEED_HUMAN` và chạy dưới công ty (`IZI_COMPANY=1`); hết `NEED_HUMAN` thì xoá cả khối. `Lúc` là giờ ghi NEED_HUMAN; team chỉ coi câu hỏi đã được trả lời khi `## Quyết định của CEO (izi-company)` trong `CLAUDE.md` có dòng `- <YYYY-MM-DD HH:MM> …` mới hơn hoặc bằng `Lúc`.
```
STATUS: NEED_HUMAN
Lý do: <một câu>
Cần làm: <việc>
Lúc: <YYYY-MM-DD HH:MM>
Loại: QUYẾT | TAY
Phương án: a) <…> · b) <…> · c) <…>        (bắt buộc khi QUYẾT; khuyến khích khi TAY)
Khuyên: <chữ cái> — <một câu vì sao>
Dự phòng: <chữ cái tự làm được nếu phương án khuyên cần tay người>   (bắt buộc khi TAY)
```

## LƯU TRỮ SAU MỖI ĐỢT (`bash qa/bin/archive.sh`)
Điều phối chạy ở cuối Bước 8 và đầu mỗi đợt mới (chạy lại trong cùng đợt thì tự bỏ qua). Mục tiêu: đợt sau chỉ đọc tài liệu còn dùng, không vấp `STATE`/retest/review cũ.
| Nhóm | File | Xử lý |
|---|---|---|
| Tài liệu dùng lại | PROJECT_CONTEXT, BRIEF, ENV, TEST_ACCOUNTS, TEST_PLAN, TEST_CASES, DESIGN_SYSTEM, DESIGN_REVIEW, design/, auto/, BUGS.md, bugs/, evidence/screens/, STORE, STORE_REVIEW, DEMO_DATA, demo/, release/store/, SPEC/FEATURES/features/ | giữ ở `qa/`, commit |
| Riêng của đợt | retest/, reviews/, UI_REVIEW, UX_REVIEW, cleanup/, blocker `- [x]`, TEST_DATA_MANIFEST (đã dọn hết) | chuyển vào `qa/runs/<ngày>-dot<n>/` |
| Bản chụp | STATE.md, FINAL_REPORT.md, release/RELEASE_NOTES.md | chép vào `runs/…`; STATE ở gốc rút gọn mục Nhật ký, thêm `ARCHIVED_DOT` + `LAST_RUN`; STATE_LOG.md chuyển hẳn vào `runs/…` |
| Bằng chứng bug đã đóng | evidence/BUG-xxx của bug done/wontfix/cannot_reproduce | nén `runs/…/evidence.tar.gz` (gitignore — chỉ ở máy), ghi một dòng Nhật ký vào file bug; bug đang mở giữ nguyên |
| File tạm | .ids/, .playwright/ | xoá |
Cần xem lại bằng chứng của bug đã đóng: `tar xzf qa/runs/<id>/evidence.tar.gz -C /tmp`. Bug đóng bị mở lại ở đợt sau → QA chụp bằng chứng mới vào `evidence/BUG-xxx/` như thường.

## Cấp ID
`BUG-<3 chữ số>` tăng dần. Issue UI/UX cũng dùng BUG-xxx, phân biệt bằng `type`. Nhiều agent QA chạy song song nên phải giữ chỗ ID bằng `mkdir` (nguyên tử — hai agent không lấy trùng số):
```bash
mkdir -p qa/.ids; n=$( (ls qa/bugs; ls qa/.ids) 2>/dev/null | grep -o 'BUG-[0-9]*' | tr -dc '0-9\n' | sort -n | tail -1 ); n=$((10#${n:-0}+1))
while ! mkdir "qa/.ids/BUG-$(printf %03d $n)" 2>/dev/null; do n=$((n+1)); done; printf 'BUG-%03d\n' $n
```
In ra ID nào thì dùng đúng ID đó, tạo file bug ngay.

## File bug `qa/bugs/BUG-xxx-<slug>.md`
```markdown
---
id: BUG-001
title: "[Bug][Mobile][Đăng ký] Bấm Gửi OTP 2 lần tạo 2 request"
type: bug | ui | ux            # bug = chức năng, ui = giao diện, ux = luồng/nghiệp vụ
component: mobile | web | api | e2e
platform: both | android | ios  # chỉ bug mobile/e2e; mặc định both — chỉ ghi android/ios khi chắc lỗi đặc thù nền tảng
screen: Đăng ký
priority: urgent | high | medium | low
status: open | in_progress | in_review | done | reopened | wontfix | cannot_reproduce
found_by: qa-mobile             # qa-mobile | qa-web | qa-e2e | designer | dev | reviewer | devops | store-review | demo-data
found_at: 2026-11-28 11:40
build: <branch@sha đang test>
assignee: -                    # dev ghi tên mình khi nhận
fix_branch: -                  # dev ghi
train: -                       # chuyến fix T<n> (dev ghi khi nhận)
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
- **Vòng đời**: open → (dev nhận) in_progress → (devops deploy cả chuyến) in_review → (QA retest pass) done | (fail) reopened (+1 retest_count, vào chuyến sau). Bug thuần API devops retest bằng curl PASS ngay sau deploy → done luôn. Dev không tái hiện được → cannot_reproduce + ghi rõ đã thử gì → điều phối giao BA/QA xác minh lại. BA quyết không sửa → wontfix + lý do.
- Mỗi bước đổi trạng thái ghi 1 dòng vào **Nhật ký** (ai, lúc nào, làm gì).

## TÍNH NĂNG — dự án mới (`/team-build`)
`FEAT-<3 chữ số>`, BA cấp lúc chia gói việc (một agent cấp nên không cần mkdir); FEAT thêm giữa chừng cấp số kế tiếp trong FEATURES.md. `FEAT-000` luôn là nền móng.
```markdown
---
id: FEAT-003
title: "Quản lý đơn hàng (admin duyệt / huỷ)"
source: "REQ §3.2"              # chỗ trong qa/REQUIREMENTS.md — không có nguồn thì không làm
priority: must | optional       # optional chỉ khi chính yêu cầu ghi tùy chọn/làm sau
status: todo | in_progress | in_review | approved | merged | blocked | dropped
depends: [FEAT-000, FEAT-002]
wave: B2                       # BA đề xuất, điều phối có thể đổi
components: [backend, web]
assignee: -
branch: -
merged_at: -                   # sha devops ghép
---
## Mục tiêu
Một câu: vai nào làm được gì sau tính năng này.
## Tiêu chí chấp nhận (trích SPEC — đúng mức yêu cầu nói, không thêm)
- AC-12 Admin lọc đơn theo trạng thái, phân trang 20/trang
- AC-13 Duyệt đơn `pending` → `confirmed`, app khách nhận thông báo
## API
- GET /admin/orders?status=&page= (admin) · PATCH /admin/orders/:id/confirm (admin)
## Màn / trang
- web: /orders (danh sách), /orders/:id (chi tiết) — mẫu qa/design/admin-list.html
## File / thư mục sẽ đụng
- backend/src/orders/** (mới) · web-admin/src/pages/orders/** (mới) · dùng chung: web-admin/src/router.tsx (đã có route trống từ FEAT-000)
## Dữ liệu seed
- 30 đơn đủ trạng thái cho 2 khách ZQA_
## Nhật ký
- dev: AC-12 PASS (curl …), AC-13 PASS (test orders.service.spec)
- reviewer: APPROVE · devops: merged B2 <sha>
```
`qa/FEATURES.md`:
```markdown
| ID | Pri | Wave | Comp | Status | Title | Depends | Assignee |
|---|---|---|---|---|---|---|---|
| FEAT-000 | must | B0 | all | merged | Nền móng | - | dev |
| FEAT-001 | must | B1 | backend,mobile | in_progress | Đặt đơn | FEAT-000 | dev#1 |
```
Ai đổi `status` trong file FEAT thì cập nhật dòng ở FEATURES.md ngay. Vòng đời: todo → in_progress (dev) → in_review (dev DONE) → approved (reviewer) → merged (devops ghép đợt); REQUEST_CHANGES → in_progress; bị bỏ khỏi đợt vì xung đột → in_review kèm lý do; ngoài phạm vi người dùng chốt → dropped. Văn phòng (`/team-office`) đọc bảng này để vẽ bảng tính năng — giữ đúng thứ tự cột.

## Đồng bộ Plane (tùy chọn)
Chỉ khi điều phối được gọi với tham số `plane` và MCP `plane` có cấu hình: devops/ba tạo work item tương ứng trên Plane ở cuối mỗi vòng (title, priority, mô tả = nội dung file bug, link tới đường dẫn file). ID Plane ghi thêm vào frontmatter `plane_id:`. Nguồn sự thật vẫn là `qa/bugs/`.

## Chế độ môi trường (`ENV_MODE` trong qa/STATE.md)
| | local | server-new | server-live |
|---|---|---|---|
| Là gì | backend/DB local hoặc staging riêng | server chính, dự án mới chưa có user thật | server chính, dự án đang chạy có user thật |
| Tạo/sửa/xóa dữ liệu | tự do | tự do | CHỈ dữ liệu có tiền tố `ZQA_`; không chạm dữ liệu thật |
| Migration | tự do | tự do | chỉ thêm bảng/cột/index; không xóa/đổi kiểu/đổi tên; không chạy script cập nhật dữ liệu hàng loạt |
| Deploy | tự do | tự do | backup DB trước (dump ra `qa/backups/<giờ>.sql.gz`, không commit); deploy xong smoke test; lỗi → rollback ngay |
| Tài khoản test | theo quy ước chung | theo quy ước chung | theo quy ước chung + ghi manifest |
| Thanh toán/SMS/push thật | mock | mock hoặc sandbox | BẮT BUỘC mock/sandbox; không gửi SMS/push/email tới số/địa chỉ thật ngoài danh sách QA |
| Cuối vòng lặp | — | — | DỌN DỮ LIỆU TEST |

### Quy ước tiền tố dữ liệu test (áp dụng mọi chế độ, bắt buộc ở server-live)
- Tên hiển thị / tiêu đề / tên shop / tên sản phẩm / ghi chú đơn: bắt đầu bằng `ZQA_` (vd `ZQA_Shop Trà Sữa`, `ZQA_Đơn test 01`). Chọn `Z` để đứng cuối khi sắp xếp, ít lẫn vào mắt khách.
- Email `qa+<role>+<yyyymmdd>@izisoft.io`; SĐT `0900000001`–`0900000099`; mật khẩu `Qa@123456`.
- Bản ghi không có trường tên (giao dịch, log) → gắn vào tài khoản/đơn ZQA_ hoặc ghi `ZQA_` trong trường note/description nếu có.
- Không dùng địa chỉ, SĐT, email, tên của người thật.

### Dữ liệu demo (ngoại lệ tiền tố — chỉ agent `demo-data`)
Dữ liệu để app nhìn như thật khi test, chụp ảnh store và cho reviewer xem: ít (30–80 bản ghi), đúng nghiệp vụ, đẹp.
- KHÔNG mang tiền tố `ZQA_`. Chỉ `demo-data` được tạo loại này; agent khác tạo dữ liệu vẫn theo quy ước tiền tố ở trên.
- Tên người hư cấu nhưng tự nhiên (tên Việt), SĐT dải `0900000001`–`0900000099`, email `@example.com`, địa chỉ là địa danh công khai/khu vực chung, không số nhà của người thật. Không logo/thương hiệu của bên khác trong banner, ảnh sản phẩm.
- Ảnh chỉ từ Unsplash/Pexels/Pixabay, tải về `qa/demo/images/` (≤300KB, đúng tỉ lệ khung), upload qua chính app; ghi nguồn + tác giả trong `qa/DEMO_DATA.md`.
- Theo dõi bằng id: mỗi bản ghi một dòng trong `qa/DEMO_DATA.md` và trong `qa/TEST_DATA_MANIFEST.md` với Mô tả bắt đầu `DEMO keep`.
- `local`/`server-new`: nạp dữ liệu demo cho mọi màn. `server-live` (kể cả production cho reviewer): CHỈ dữ liệu riêng của tài khoản demo (đơn, giỏ, yêu thích, hồ sơ của tài khoản đó); không tạo sản phẩm/bài viết công khai mà khách thật nhìn thấy, không sửa dữ liệu thật.
- `qa/demo/load.sh` idempotent (tìm theo tên/mã trước khi tạo), nạp lại được sau khi reset DB hoặc lên môi trường mới.

### `qa/TEST_DATA_MANIFEST.md` (server-live bắt buộc; chế độ khác khuyến khích)
Mỗi bản ghi test được tạo → 1 dòng ngay lúc tạo (ai tạo cũng phải ghi: QA tạo qua UI thì ghi theo id thấy được trên UI/API; dev tạo qua DB thì ghi id DB):
```
| Bảng/Thực thể | ID | Mô tả | Tạo bởi | Lúc | Phụ thuộc |
| users | 1842 | ZQA_ khách 01 (qa+customer+20261128@…) | dev | 11:40 | - |
| orders | 9931 | ZQA_Đơn test 01 | qa-mobile | 12:02 | users:1842 |
```

### DỌN DỮ LIỆU TEST (dev làm ở Bước 8, hoặc khi điều phối yêu cầu)
1. **Liệt kê trước, chưa xóa**: gom (a) mọi id trong manifest, (b) mọi bản ghi có tiền tố `ZQA_` hoặc email `qa+…@izisoft.io` hoặc SĐT dải `09000000xx` trong các bảng chính. Xuất danh sách ra `qa/cleanup/plan-<giờ>.md` kèm số lượng theo bảng.
2. **Soát an toàn**: bản ghi nào KHÔNG có tiền tố và KHÔNG trong manifest → không xóa, dù có vẻ là test. Dòng manifest `DEMO keep` → KHÔNG xóa (dữ liệu demo giữ cho khách/reviewer) — trừ khi điều phối ghi rõ dọn cả demo. Bản ghi thật tham chiếu tới bản ghi test (hiếm) → ghi lại, không xóa, báo điều phối.
3. **Backup** các dòng sắp xóa ra `qa/cleanup/deleted-<giờ>.json` (không commit).
4. **Xóa theo thứ tự phụ thuộc** (con trước cha: giao dịch → đơn → sản phẩm → shop → user), ưu tiên API xóa của hệ thống nếu có để đi qua đúng nghiệp vụ; không có thì SQL trong transaction. Dọn cả file upload (ảnh ZQA_) và cache/search index nếu có.
5. **Xác minh**: đếm lại = 0; thống kê/doanh thu admin không còn số liệu test. Ghi kết quả vào `qa/cleanup/report-<giờ>.md` và đánh dấu từng dòng manifest `✔ đã dọn`.
Tùy chọn giữ lại tài khoản demo cho khách: điều phối ghi rõ id nào giữ, dev bỏ qua các id đó và ghi chú (bản ghi `DEMO keep` luôn được giữ).

**Trước khi chụp ảnh store** (`local`/`server-new`): dev xoá hoặc ẩn bản ghi `ZQA_` hiện ở các màn sẽ chụp theo các bước trên, bỏ qua `DEMO keep`.
