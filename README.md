<div align="center">

# 🏢 izi-team

**Một team phần mềm ảo chạy trong Claude Code — làm dự án từ yêu cầu, tự test, tự fix, tự deploy, tự test lại, đến khi app sạch bug.**

*A virtual software team for Claude Code: BA → QA + Designer → Dev → Reviewer → DevOps → Release, looping until your mobile app + web admin are bug-free.*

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
          ├─ 🎨 designer    chấm giao diện app từng màn, chốt màu chủ đạo + bắt sửa màn đơn điệu, thiết kế lại trang chủ (spec + mockup), duyệt lại sau khi sửa
          ├─ 🧺 demo-data   tìm dữ liệu thật ngoài đời đúng ngành, nạp bộ dữ liệu demo ít mà đúng và đẹp (để test, chụp ảnh store, cho reviewer xem)
          ├─ 👨‍💻 dev         fix theo nguyên nhân gốc; gỡ kẹt cho QA: tạo tài khoản, lấy OTP, seed, mock
          ├─ 🧐 reviewer    đọc diff trước khi deploy: APPROVE / REQUEST_CHANGES
          ├─ 🧑‍🔧 devops      dựng môi trường, deploy server dev, rebuild app, smoke test
          ├─ 🏪 store-review soát app theo luật App Store + Google Play trước khi nộp, soạn listing · ghi chú reviewer · ảnh chụp store
          └─ 🚀 release     sạch bug → web admin deploy production, app nộp CH Play + App Store (+ RELEASE_NOTES)
```

Mỗi vai là một sub agent với context riêng. Điều phối chỉ giữ trạng thái trong `qa/STATE.md` nên không bao giờ "đầy đầu".

## 🎨 Designer — vì sao app phải đẹp chứ không chỉ hết bug

QA bắt được lỗi vỡ layout nhưng không làm app đẹp lên. Designer làm phần đó, cho app mobile:

1. **Quy chuẩn** `qa/DESIGN_SYSTEM.md` — chốt **màu chủ đạo** (lấy từ logo/icon; primary đang là màu mặc định của framework như xanh Flutter #2196F3 hay tím Material #6750A4 thì đổi sang màu hợp ngành) và **bảng màu đầy đủ**: accent, 4–6 màu phụ cho danh mục, gradient thương hiệu, nền ngả màu, chip trạng thái có màu; thang chữ ≤6 bậc, lưới khoảng cách 4/8, bo góc, nút/ô nhập/card… dựa trên theme có sẵn trong code, kèm file theme gốc phải sửa để áp dụng toàn app một lần.
2. **Chấm từng màn** `qa/DESIGN_REVIEW.md` (1–5 điểm, "khách nhìn lần đầu nghĩ gì", nhãn màu `đơn điệu | ổn | nổi bật`), chọn 3 màn xấu nhất. Màn đơn điệu (trắng-xám, icon xám, màu chỉ ở một nút) **bắt buộc thành bug** kèm hex/token cụ thể — trang chủ phải có ≥3 vùng màu và điểm nhấn màu lớn trước khi cuộn.
3. **Thiết kế lại trang chủ** (bắt buộc) + tối đa 3 màn xấu nhất: spec `qa/design/home.md` đủ chi tiết từng section (khoảng cách, màu, chữ, trạng thái rỗng/đang tải) và **mockup `qa/design/home.html`** (khung 390×844, mở bằng trình duyệt để xem đích đến).
4. Ghi thành bug `ui` với giá trị cụ thể (không có "làm đẹp hơn") → dev sửa theo chuyến như bug khác, ưu tiên theme gốc → trang chủ.
   - App nhìn nhạt/đơn điệu cả loạt (primary mặc định, nhiều màn xám) → designer chốt bảng màu rồi ghi **một** bug `[Toàn app] Làm mới hệ màu`. PM giao ngay cho một dev chạy quy trình `COLOR_REFRESH.md`: kiểm kê màu → token `AppColors` + theme → áp quy tắc "màu ở đâu" lên mọi màn (giữ nguyên bố cục) → rà 0 màu hardcode. Sau deploy qa-mobile chụp lại mọi màn, designer mới chấm chi tiết từng màn — tránh sửa lẻ từng màn rồi lại đổi theme.
5. **Duyệt lại** từ ảnh QA chụp sau khi sửa: đạt mới `done`. Vòng lặp chỉ dừng khi trang chủ được duyệt ≥4/5.

Designer làm việc trên ảnh QA đã chụp nên không tranh máy ảo với QA. Ảnh phải chụp khi đã có dữ liệu demo (màn rỗng không chấm được). Báo cáo cuối có điểm giao diện trước → sau.

## 🧺 Demo-data — dữ liệu ít mà đúng và đẹp

App rỗng hoặc đầy `ZQA_test 01` thì test không thấy lỗi hiển thị, ảnh chụp store xấu, reviewer Apple không có gì để xem. `demo-data` làm việc này:
- Đọc schema + màn hình để biết cần gì, rồi **tìm dữ liệu thật ngoài đời** đúng ngành (WebSearch/WebFetch vài trang công khai: tên món/sản phẩm phổ biến, giá thị trường, khu vực) — viết lại mô tả, không chép, không thương hiệu của bên khác.
- **Vừa đủ**: mỗi danh sách 6–10 mục, 4–8 danh mục, tài khoản demo có đơn ở mọi trạng thái, thống kê 14–30 ngày — tổng 30–80 bản ghi.
- Ảnh chỉ từ Unsplash/Pexels/Pixabay (ghi nguồn), đúng tỉ lệ khung, ≤300KB, upload qua chính app.
- Nạp qua API → web admin → seed, kèm `qa/demo/load.sh` nạp lại được (reset DB, môi trường mới, production cho reviewer). Không mang tiền tố `ZQA_` nhưng được theo dõi bằng id (`DEMO keep`), bước dọn dữ liệu test không xoá. `server-live`: chỉ dữ liệu riêng của tài khoản demo.

## 🏪 Store-review — soát luật CH Play + App Store trước khi nộp

Trước khi release nộp store, `store-review` đọc bản mới nhất của App Review Guidelines và chính sách Google Play (WebFetch), rồi soát cả code lẫn app chạy thật:
- **Apple**: 2.1 (app đầy đủ, tài khoản demo, ghi chú reviewer), 2.3 metadata, 3.1.1 mua trong app, 4.2 tối thiểu chức năng, 4.8 Sign in with Apple, 5.1.1 xoá tài khoản trong app + chuỗi quyền, ATT, privacy manifest, 1.2 UGC (báo cáo + chặn)…
- **Google Play**: targetSdk, xoá tài khoản (trong app + link web), Data safety, quyền nhạy cảm + prominent disclosure, Play Billing, App access, quy tắc 12 tester × 14 ngày cho tài khoản cá nhân mới…
- Lỗi chắc bị từ chối → bug `high` vào chuyến fix; việc chỉ làm được trên console → danh sách cho bạn.
- Soạn bộ store `qa/release/store/`: `listing.md` (tên, mô tả ngắn/dài đúng giới hạn ký tự), `APP_REVIEW_NOTES.md`, `PRIVACY_ANSWERS.md` (Data safety + App Privacy), `screenshots/` chụp với dữ liệu demo.
- Kết luận ở `qa/STORE_REVIEW.md`: `ĐẠT` / `CHƯA ĐẠT` / `ĐẠT, CÒN VIỆC NGƯỜI DÙNG`. Release chỉ nộp khi đạt.

## Vòng lặp

```
Bước 0   hỏi 1 lần: môi trường + quyền deploy  →  ba ∥ devops ∥ dev chuẩn bị (emulator/simulator chạy nền)
         → demo-data nạp dữ liệu demo đẹp ngay khi có môi trường + tài khoản admin
Bước 1   qa-web ∥ qa-mobile#Android ∥ qa-mobile#iOS  →  qa-e2e khi có thiết bị rảnh
         (ghi bug + bằng chứng vào qa/ NGAY; cái đã pass lưu thành test tự động qa/auto/)
         designer chấm UI trên ảnh QA vừa chụp (không giành máy ảo) → màu chủ đạo, màn đơn điệu, thiết kế lại trang chủ → bug ui
         store-review soát tĩnh luật store sau vòng 1 → bug [Store] vào chuyến sớm
Bước 2   QA kẹt gì? → dev (OTP, tài khoản, data) / devops (server) gỡ → giao lại QA tiếp
Bước 3   lập CHUYẾN fix T1: gom bug urgent/high/medium (mặc định), chia nhóm không đụng file nhau
Bước 4   tối đa 5 dev fix SONG SONG, mỗi dev một worktree → nhánh fix/BUG-xxx
Bước 4.5 reviewer duyệt cả chuyến một lượt (kiểm luôn xung đột giữa các nhánh)
Bước 5   devops ghép tất cả → deploy MỘT lần → build app MỘT lần (nếu có đổi mobile) → in_review
Bước 6   QA retest MỘT lượt song song → done / reopened (vào chuyến sau); bug ui của designer: QA chụp ảnh sau sửa, designer duyệt
         ↳ trong lúc chuyến T1 deploy/retest, chuyến T2 đã bắt đầu fix
Bước 7   còn bug trong mức fix hoặc có bug mới? → quay lại (tối đa 8 vòng); store-review soát đủ trên build cuối
Bước 7.5 còn bug ngoài mức fix (vd low)? → hỏi bạn: fix luôn hay dừng build bản phát hành
Bước 8   server-live: dev DỌN DỮ LIỆU TEST → ba viết FINAL_REPORT → hỏi bạn phạm vi phát hành
         → demo-data nạp tài khoản demo trên production → release deploy web + nộp store (dùng bộ store của store-review)
```

## 🏗 Làm dự án mới từ yêu cầu — `/team-build`

Không chỉ test dự án có sẵn: đưa yêu cầu, team làm từ đầu rồi tự chuyển sang vòng test–fix ở trên.

```
/team-build "App đặt lịch spa: khách đặt lịch trên app, admin duyệt trên web, nhắc lịch qua thông báo"
/team-build docs/yeu-cau.pdf          (hoặc .md / .docx / thư mục docs/)
```

- **Có base source** (khung dự án công ty, đã có cấu trúc, đăng nhập, theme…) → BA đọc base ra `qa/BASE_CONTEXT.md` (stack, quy ước, file mẫu), mọi dev làm đúng quy ước đó, **không hỏi stack**.
- **Chưa có gì** → hỏi một lần: cần những thành phần nào, stack mobile / backend + DB / web admin (có lựa chọn khuyên dùng) → dev dựng khung bằng công cụ chính thức.
- **Làm đúng và đủ yêu cầu, không thêm** — để không kéo dài thời gian: mỗi tính năng/AC phải trỏ về một dòng trong yêu cầu; thứ "nên có" mà yêu cầu không nói (quên mật khẩu, dark mode, đa ngôn ngữ, push, xuất file, thống kê…) chỉ được liệt kê ở mục *Gợi ý ngoài yêu cầu* trong báo cáo cuối để bạn chọn làm đợt sau. Reviewer chặn code làm thừa ngoài AC; giai đoạn test chỉ coi thiếu/sai AC, crash, lỗi dữ liệu, bảo mật là bug cần fix; designer không thiết kế lại màn. Vượt số đợt BA ước + 2 → dừng hỏi bạn.

```
B0  nhận yêu cầu → kiểm base → (chưa có base) hỏi stack 1 lần
B1  ba: SPEC.md (vai, user story, AC-xx, thực thể, API, màn, E2E) + chia gói FEAT-xxx  ∥  devops: git, DB docker, emulator
B2  chỉ hỏi khi BA có câu hỏi mở làm đổi data model/luồng chính (hoặc yêu cầu có mục ghi tùy chọn) — bỏ qua bằng `auto`
B3  dev: FEAT-000 nền móng (khung, MỌI migration, auth nếu yêu cầu có, route trống, theme, seed)  ∥  designer: quy chuẩn + ≤4 mockup
B4  từng ĐỢT: tới 5 dev làm song song mỗi người một tính năng (worktree riêng) → reviewer duyệt theo AC → devops ghép một lần
    ↳ đợt nào ghép xong thì QA test luôn tính năng đó, không chờ hết
B5  ba viết TEST_PLAN từ AC của SPEC → sang vòng test–fix của /team tới khi sạch bug → release
```

Nền móng gom hết file dùng chung (schema, route, menu, i18n, theme) để các dev sau làm song song không đụng nhau. Theo dõi tính năng ở `qa/FEATURES.md` (bảng tổng) và `qa/features/FEAT-xxx.md` (chi tiết + nhật ký). Phiên ngắt giữa chừng: gõ `/team-build` hoặc `/team` là chạy tiếp. Ghép thêm được tham số của `/team`: `/team-build auto quick no-release "…"` (`mvp` = bỏ cả các mục yêu cầu tự ghi là tùy chọn).

## Cài đặt (5 phút)

**Yêu cầu:** [Claude Code](https://code.claude.com) · Node ≥ 18 · Android Studio (có `adb` + 1 máy ảo) hoặc Xcode · dự án của bạn chạy được theo README của nó.

**1. Cài plugin** — gõ trong Claude Code:
```
/plugin marketplace add lehongphuong/izi-team-plugin
/plugin install izi-team@izisoft
```
Plugin mang theo sẵn MCP: `mobile-mcp` (điều khiển emulator) và hai trình duyệt `playwright` (cho qa-web) + `e2e-playwright` (cho qa-e2e). Không cần cài thêm, chỉ cần có Google Chrome.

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

Truyền thẳng để khỏi hỏi: `/team server-live`. Cùng lúc đó `/team` hỏi luôn **quyền deploy cho cả vòng** (push nhánh deploy + chạy script deploy) để không phải dừng giữa chừng xin quyền.

## Không chiếm máy của bạn

Team chạy trong lúc bạn vẫn làm việc bình thường:

| | Mặc định | Muốn nhìn thấy |
|---|---|---|
| Trình duyệt | **chạy ẩn** (headless), mở 1 lần cho cả phiên, không cửa sổ nào bật lên | ghi `watch` vào `qa/.browser-mode` (hoặc `/team watch`): **một** Chrome dùng chung mở nền không giành focus, mỗi agent một cửa sổ/tab riêng, chỉ tắt khi `/team` xong |
| Android emulator | máy ảo riêng của dự án, `-no-window` | `IZI_DEVICE_WINDOW=1 bash qa/bin/device.sh up android` |
| iOS simulator | boot không mở Simulator.app | `open -a Simulator` |

Đổi `qa/.browser-mode` xong cần khởi động lại phiên Claude Code (MCP đọc chế độ lúc khởi động). Tắt Chrome dùng chung bằng tay: `bash <plugin>/scripts/browser.sh stop`.

### Nhiều dự án chạy `/team` cùng một máy

Mỗi dự án có **máy ảo riêng**, không giành và không tắt nhầm máy ảo của nhau:

- `qa/bin/device.sh up android|ios` tạo (lần đầu) và bật AVD/simulator tên `izi-<dự án>-<hash>`. Cổng Android cố định theo dự án, nên serial `emulator-<cổng>` giữ nguyên qua các phiên. Sổ đăng ký chung `~/.izi-team/devices/` ghi máy nào thuộc dự án nào.
- Agent chỉ dùng thiết bị trong `device.sh mine` và luôn chỉ định thiết bị (`adb -s`, `flutter -d`, `simctl … <udid>`, không bao giờ `booted`). Tắt máy của dự án khác thì script từ chối.
- Máy ảo bạn tự bật (không qua `device.sh`) được coi là "bật tay": team không đụng tới. Muốn team dùng AVD có sẵn cho dự án này: `bash qa/bin/device.sh adopt android <avd>`.
- Chrome dùng chung (chế độ `watch`) cũng chạy riêng từng dự án: mỗi dự án một cổng, ghi ở `qa/.browser-port`.
- Xem nhanh: `device.sh list` (mọi máy ảo đang bật và dự án đang giữ), `device.sh down all` (tắt máy của dự án này), `device.sh delete all` (xoá hẳn để lấy lại đĩa).

### Một nền tảng một lúc

App đa nền tảng một mã nguồn (Flutter, React Native/Expo…) gần như luôn hỏng giống nhau trên Android và iOS. Vì vậy `/team` test **Android làm chính**. Cần chạy song song thì bật thêm một Android thứ 2 (cùng APK, không phải build thêm). **iOS chạy thành một lượt riêng**:

- vòng 1: checklist riêng iOS (safe area/tai thỏ, bàn phím, vuốt quay lại, hộp xin quyền, date picker, deep link…) + luồng chính;
- mỗi chuyến: retest bug có `platform: ios`;
- trước release: một lượt smoke iOS.

Xong lượt thì tắt iOS để nhường RAM cho build. App native tách riêng (Swift + Kotlin) thì test đủ cả hai song song. Lựa chọn này ghi ở dòng `NỀN TẢNG` trong `qa/STATE.md`, và văn phòng hiển thị dòng này.

## Vì sao nhanh

- **Fix theo chuyến:** nhiều dev song song → review một lượt → **deploy một lần** → retest một lượt. Bug fail retest hoặc lỗi phát hiện thêm đi chuyến sau, không mở chuỗi fix–deploy riêng.
- **QA song song theo shard:** BA chia test case thành shard ≤10 TC; hai máy ảo Android (hoặc Android + iOS với app native) chạy hai agent cùng lúc.
- **Test tự động từ vòng 2:** cái QA đã kiểm tay ở vòng 1 được lưu thành `qa/auto/api-smoke.sh` + Playwright spec headless; vòng sau chạy trong vài phút, chỉ bấm tay phần mới/phần fail.
- **Ít ảnh, nhiều chữ:** QA đọc màn hình bằng cây phần tử (mobile) / snapshot (web); chỉ chụp ảnh để review UI và làm bằng chứng.
- **Bug thuần API** được devops retest bằng curl ngay sau deploy → `done` luôn, không chờ QA.
- **Không ai ngồi không:** sau mỗi báo cáo, điều phối điểm danh vai đang rảnh và giao việc làm được ngay (QA test khám phá/iOS/dark mode trong lúc chờ deploy, reviewer duyệt từng nhánh ngay khi dev xong, devops ghép sẵn + build trước, BA viết sẵn checklist retest, chia đủ dev khi còn bug). Chỉ được rảnh khi tài nguyên đang bị giữ, việc phụ thuộc bước chưa xong, hết việc, hoặc máy đang nặng — lý do ghi ở mục `Nhàn rỗi` trong `qa/STATE.md`.
- **Không đứng máy:** trước khi giao, điều phối đo máy bằng `qa/bin/capacity.sh` (CPU, RAM trống, tải, máy ảo của dự án này/dự án khác) → số dev/agent tối đa theo cấu hình; máy nặng thì chỉ giao việc nhẹ, quá tải thì dừng giao. Mọi build/test (gradle, xcodebuild, flutter test, jest, tsc) chạy qua hàng đợi `qa/bin/heavy.sh` — 5 dev xong cùng lúc cũng chỉ chạy tối đa 1–4 build song song tùy máy (dùng chung giữa các dự án). Máy < 16 GB RAM chỉ bật một máy ảo một lúc. Khi quá tải, team chỉ tắt máy ảo của chính dự án.
- **Điều phối gọn (0.6.0):** hook `pm-guard` chặn cứng điều phối tự làm tay (Chrome/máy ảo, build, sửa code, vòng lặp chờ file) — việc đó giao sub agent; tắt khi cần bằng `touch qa/.pm-guard-off`. Ngữ cảnh điều phối tự nén ở 200K (`autoCompactWindow`). `qa/STATE.md` giữ ≤16KB: nhật ký cũ tự chuyển sang `qa/STATE_LOG.md`.
- **Chuyến to, model vừa sức:** mở chuyến khi ≥1 urgent / ≥3 high / ≥10 bug, mỗi dev tới 5 bug cùng vùng; bug UI/UX/low và nhánh chỉ sửa giao diện chạy Sonnet, bug logic/bảo mật/migration giữ Opus.
- **Dùng lại agent:** retest được giao tiếp cho agent QA đang có (giữ đăng nhập, tab, app), agent đọc `qa/BRIEF.md` ngắn thay vì đọc lại toàn bộ tài liệu.

## Bug tracker nằm ngay trong repo

Không cần Jira/Plane. Mọi thứ trong thư mục `qa/`:

```
qa/
  BUGS.md                    bảng tổng — 1 dòng/bug (ID, priority, type, status, assignee)
  bugs/BUG-001-<slug>.md     chi tiết: bước tái hiện, kết quả, gợi ý nguyên nhân file:line, nhật ký ai làm gì
  evidence/BUG-001/          screenshot đánh số, logcat, request/response
  evidence/screens/          ảnh review UI của MỌI màn mobile & web
  reviews/BUG-001.md         kết quả reviewer đọc diff
  retest/T3.md               checklist retest của chuyến T3 + kết quả PASS/FAIL
  runs/2026-11-29-dot1/      lưu trữ đợt đã xong: STATE + FINAL_REPORT + retest/reviews cũ + evidence.tar.gz
  BLOCKERS.md                QA đang kẹt gì → dev/devops gỡ
  FEEDBACK_INTAKE.md         phản hồi người dùng (FB-xxx của izi-marketing) đã nhận → BUG-xxx / gợi ý / bỏ qua
  STATE.md                   trạng thái vòng lặp, chuyến fix, phân thiết bị — phiên bị ngắt, gõ /team là chạy tiếp
  BRIEF.md                   tóm tắt ngắn cho agent dev/reviewer/retest
  auto/                      test tự động chạy lại mỗi vòng (api-smoke.sh, web/*.spec.ts)
  TEST_DATA_MANIFEST.md      (server-live) mọi bản ghi test đã tạo, để dọn
  release/                   AAB/IPA/web build + RELEASE_NOTES.md + store/ (listing, ghi chú reviewer, trả lời quyền riêng tư, ảnh chụp)
  STORE_REVIEW.md            kết luận soát luật App Store + Google Play, việc bạn cần làm trên console
  DEMO_DATA.md · demo/       dữ liệu demo đã nạp (id, nguồn, giấy phép ảnh) + load.sh nạp lại
  STORE.md                   package/bundle id, track, URL production, đường dẫn khoá (không chứa bí mật)
  PROJECT_CONTEXT.md · TEST_PLAN.md · TEST_ACCOUNTS.md · TEST_CASES.md · UI_REVIEW.md · UX_REVIEW.md · FINAL_REPORT.md
```

Bug được ghi **ngay khi bắt được** (tái hiện 2 lần, có screenshot mới được tạo), không dồn cuối. Muốn đẩy thêm lên Plane: `/team plane`.

**Xong một đợt, `qa/` tự gọn lại.** Cuối `/team` (và đầu mỗi đợt mới), `qa/bin/archive.sh` cất mọi thứ chỉ thuộc về đợt đó (retest, review, blocker đã gỡ, UI/UX review, bản chụp STATE/FINAL_REPORT) vào `qa/runs/<ngày>-dot<n>/`, nén bằng chứng của bug đã đóng thành `evidence.tar.gz` (chỉ giữ ở máy, không commit). Gốc `qa/` chỉ còn tài liệu đợt sau dùng lại — PROJECT_CONTEXT, TEST_PLAN, TEST_ACCOUNTS, ENV, DESIGN_SYSTEM, `bugs/`, `auto/` — nên lần `/team` sau đọc ít hơn và không nhầm việc cũ thành việc dở. File tạm (`qa/bin/`, `qa/office/`, `.ids`, `.playwright`) nằm trong `.gitignore`; script tự bổ sung dòng còn thiếu cho dự án đã cài bằng bản cũ. Cất tay bất cứ lúc nào: `bash qa/bin/archive.sh --dry-run` để xem trước.

## 🏢 Văn phòng theo dõi

`/team` tự mở `http://localhost:7777/office/` — một văn phòng pixel-art: mỗi vai là một nhân vật đi lại, ngồi gõ, mang giấy đi giao việc/nộp báo cáo **theo đúng sự kiện thật** của Claude Code. Nhìn vài giây là biết ai đang làm gì (bong bóng ghi tool đang chạy: 🔨 Bash · 📄 Read · ✏️ Edit · 🔍 Grep · 📱 mobile · 🌐 playwright), ai đang kẹt (❗), vòng/bước nào (bảng trắng sau PM), bao nhiêu bug ở cột nào trên Kanban. Với dự án mới (`/team-build`), Kanban chuyển thành bảng tính năng TODO → DEV → REVIEW → MERGED, chip trên đầu ghi `🏗 Đợt B2/3`, panel bên phải có thêm mục **TÍNH NĂNG** (đã ghép/tổng, thanh tiến độ, các FEAT đang mở).

Panel phải là **bảng trạng thái**: mức fix (mức ngoài phạm vi bị gạch), chuyến hiện tại, hàng đợi chuyến sau, agent đang chạy, ai giữ thiết bị, ai đang nhàn rỗi và vì sao; **tài nguyên máy** từ `qa/.capacity` (tải, RAM, việc nặng đang chạy/slot, số dev tối đa); bug theo 4 mức + số **còn trong mức fix** (về 0 mới dừng) + thanh trạng thái (mở lại · mới · đang fix · chờ retest) + 8 bug cần chú ý nhất (click mở file, ↻ = số lần retest fail); blocker kèm thời gian kẹt. Khi `NEED_HUMAN`, banner hiện thẳng lý do và việc cần làm.

**Chạy song song hiện đủ người:** chuyến fix 4 dev là 4 nhân vật Dev riêng (Dev 1 ngồi bàn DEV, Dev 2–5 vào cửa ngồi bàn dài DEV 2, nộp báo cáo xong thì ra về), mỗi người có nhãn bug đang làm (`#012 #015`) và bong bóng tool của chính mình. Tương tự QA Mobile 2 (iOS chạy cùng Android), QA Web 2, Reviewer 2. Header có chip `🚂 Chuyến T2 · 4 dev` (đọc mục "Chuyến hiện tại" trong `qa/STATE.md`); "Đang làm việc" đếm theo từng agent. Quá 5 dev thì lượt dư dồn vào Dev 1 (bấm vào để xem danh sách) và hiện giấy chờ trên khay.

**Phiên bản** hiện ngay cạnh tên dự án trên header (vd `v0.3.2`). Rê chuột vào để xem chi tiết. Có cảnh báo vàng khi lệch:
- `⚠ team v0.3.1`: đã cập nhật plugin nhưng phiên Claude Code đang chạy `/team` vẫn dùng bản cũ → khởi động lại phiên.
- `⟳ F5`: tab văn phòng đang mở là bản cũ → tải lại trang.

Cập nhật plugin xong, `/team-office` (hoặc `/team`) tự thay server văn phòng cũ bằng bản mới.

Dữ liệu: hook bắt mọi tool của phiên chính và từng sub agent (`PreToolUse/PostToolUse *`, `SubagentStart/Stop`…) ghi vào `qa/office/events.jsonl`; server nhỏ (python chuẩn) theo dõi `qa/STATE.md`, `BUGS.md`, `BLOCKERS.md`, `reviews/`, `release/`. Không gán bừa: sự kiện không xác định được vai hiện là nhân vật "Khách" hoặc tag "(suy đoán)". Chi tiết: [`office/FIELDS.md`](plugins/izi-team/office/FIELDS.md), [`office/ARCHITECTURE.md`](plugins/izi-team/office/ARCHITECTURE.md).

```
/team-office          bật cho dự án hiện tại (mỗi dự án một cổng 7777, 7778, …)
/team-office replay   tua lại cả phiên 10×/30×/60×
/team-office demo     xem thử với dữ liệu mẫu, không cần chạy /team
/team-office hub      một trang (cổng 7700) gom mọi dự án thành tab
/team-office list     liệt kê văn phòng đang chạy  ·  /team-office stop   tắt
```

Trên trang: click nhân vật → việc đang nhận, 20 tool gần nhất; hover thẻ Kanban → bug, click mở file bug; 🔊 âm thanh (tắt mặc định), 🔔 thông báo NEED_HUMAN/bug urgent, 🌓 sáng/tối, 📺 chế độ TV, 📷 chụp ảnh, ⏺/💾 xuất GIF 30 giây gần nhất (lưu vào `qa/office/exports/`).

## Nối với izi-scout và izi-marketing

izi-team chạy độc lập, nhưng khi trong dự án có file của hai plugin anh em thì tự dùng:

| File | Từ đâu | izi-team làm gì |
|---|---|---|
| `handoff/REQUIREMENTS.md` (hoặc `scout/handoff/IDEA-xxx/`) | [izi-scout](https://github.com/lehongphuong/izi-scout-plugin) | đầu vào của `/team-build` |
| `MARKETING_BRIEF.md` mục Store listing, `mkt/aso/listing-*.md`, `mkt/aso/KEYWORDS.md` | izi-scout, [izi-marketing](https://github.com/lehongphuong/izi-marketing-plugin) | `store-review` lấy làm bản gốc cho `qa/release/store/listing.md`, chỉ soát luật và sửa chỗ vi phạm |
| `mkt/PRODUCT_FEEDBACK.md` | izi-marketing | `ba` triage: lỗi → bug, yêu cầu tính năng → *Gợi ý ngoài yêu cầu*; kết quả ở `qa/FEEDBACK_INTAKE.md` |

Chiều ngược lại, izi-marketing đọc `qa/SPEC.md`, `qa/FEATURES.md`, ảnh `qa/evidence/screens/`, `qa/release/RELEASE_NOTES.md` và `qa/FEEDBACK_INTAKE.md`. izi-team không ghi vào `mkt/` hay `scout/`.

## Tham số `/team`

| | |
|---|---|
| `/team` | toàn hệ thống |
| `/team mobile` · `/team web` | chỉ một thành phần |
| `/team "luồng đặt đơn và duyệt đơn"` | chỉ một phạm vi luồng (vẫn test xuyên hệ thống) |
| `/team local` · `server-new` · `server-live` | chọn môi trường, bỏ qua câu hỏi |
| `/team` (mặc định) | fix Urgent + High + **Medium** |
| `/team quick` | chỉ fix Urgent + High (cần bản demo gấp) |
| `/team all` | fix tất cả, kể cả Low |
| `/team plane` | đồng bộ bug lên Plane (cần MCP `plane`) |
| `/team no-release` | không phát hành (không deploy production, không nộp store) |
| `/team feedback` | chỉ xử lý phản hồi người dùng thật trong `mkt/PRODUCT_FEEDBACK.md` (izi-marketing): lỗi → bug, yêu cầu tính năng → gợi ý trong báo cáo |
| `/team no-design` | không dùng designer (mặc định có designer khi dự án có app mobile) |
| `/team build "…"` · `/team-build "…"` | làm dự án mới từ yêu cầu rồi test–fix (xem mục 🏗) |

Có thể ghép: `/team server-live all no-release`.

**Phát hành.** Khi sạch bug, `/team` hỏi bạn một câu về phạm vi phát hành:
- web admin: deploy production, staging, hay không deploy;
- Android: track `internal` / `closed` / `production`, hoặc chỉ build;
- iOS: TestFlight, gửi xét duyệt, hoặc chỉ build.

Không ai trả lời thì mặc định: không deploy web, Android lên internal, iOS lên TestFlight. `store-review` soát trước theo luật App Store + Google Play và soạn bộ store (listing, ghi chú reviewer, ảnh chụp); release chỉ nộp khi `qa/STORE_REVIEW.md` đạt, và viết "Có gì mới".

Bạn cần chuẩn bị một lần:
- **App Store Connect API key:** đặt file `AuthKey_<ID>.p8` ở `~/.appstoreconnect/private_keys/`. Trong phiên Claude, Xcode không đọc được tài khoản Apple đã đăng nhập, nên phải dùng key.
- **Service account JSON của Google Play.**
- **Upload keystore.**

Đường dẫn các khoá ghi trong `qa/STORE.md`.

**Keystore Android được commit vào git** (quy định IZI): `upload-keystore.jks` và `key.properties` nằm trong repo để không bao giờ mất. Điều kiện là repo phải private; repo public thì team dừng lại và hỏi. App chưa có keystore thì release tự tạo.

**Firebase.** App cần Firebase (push, đăng nhập SĐT/Google, Crashlytics) mà chưa có cấu hình thì devops tự tạo project bằng `firebase` CLI, hoặc mở Chrome của bạn (Claude in Chrome) trên Firebase console. Sau đó devops thêm app Android/iOS, tải file cấu hình, tích hợp vào code và build thử. Đã có cấu hình sẵn thì team hỏi bạn trước khi dùng hay sửa. Gói trả phí Blaze thì bạn tự bật. Lần ký iOS đầu, macOS hỏi mật khẩu keychain cho `codesign`: chọn **Always Allow**. Đã chạy xong mà muốn fix thêm mức thấp hơn: gõ lại `/team all` — team mở đợt mới trên dữ liệu cũ, không khám phá/test lại từ đầu.

## Vì sao nó không dừng giữa chừng

| Trước đây | Bây giờ |
|---|---|
| Kẹt OTP / tài khoản → quay sang hỏi bạn | QA ghi vào `qa/BLOCKERS.md`, test phần khác; điều phối giao `dev` vào server gỡ, rồi giao lại QA |
| Hỏi quyền mỗi lệnh | `/team-setup` ghi allowlist |
| Một phiên làm hết → đầy context → tóm tắt rồi nghỉ | việc nặng ở sub agent; điều phối chỉ đọc báo cáo ≤20 dòng |
| Claude "thấy xong rồi" và kết thúc lượt | Stop hook chặn khi `qa/STATE.md` chưa `STATUS: DONE` và không còn agent nền nào chạy (còn agent chạy thì cho nghỉ, agent xong tự đánh thức) |
| Phiên bị ngắt | `/team` đọc `qa/STATE.md` và chạy tiếp |

**Nó chỉ dừng hỏi người thật khi:** chưa chọn được môi trường; repo không có thông tin server/DB/deploy; dịch vụ ngoài thật (thanh toán, SMS) không mock được và chặn luồng chính; một bug retest fail 3 lần; quá 8 vòng. Khi đó `qa/STATE.md` ghi `STATUS: NEED_HUMAN` kèm lý do.

### Chạy không người

Đặt `IZI_UNATTENDED=1` (cron, `claude -p`) hoặc để [izi-company](https://github.com/lehongphuong/izi-company-plugin) mở phiên (`IZI_COMPANY=1`): hook `unattended.sh` chặn mọi hộp hỏi, và điều phối lấy câu trả lời từ tham số lệnh, rồi mục `## Trả lời sẵn` trong `CLAUDE.md` của dự án, rồi phương án được khuyên (ghi giả định vào `qa/STATE.md`). Việc chỉ người thật làm được thì ghi `STATUS: NEED_HUMAN` kèm `Lý do` và `Cần làm` rồi dừng. Ví dụ: `IZI_UNATTENDED=1 claude -p "/team-build auto handoff/REQUIREMENTS.md"`.

**Dưới công ty (0.7.0):** mỗi `NEED_HUMAN` ghi thêm `Loại: QUYẾT | TAY`, `Phương án`, `Khuyên`, `Dự phòng`. `QUYẾT` (chọn cách làm) do CEO của izi-company trả lời ngay trong lượt — văn phòng hiện "CEO sẽ quyết" thay cho "CẦN NGƯỜI"; team đọc lại mục `## Quyết định của CEO (izi-company)` trong `CLAUDE.md` rồi chạy tiếp. Khi `CLAUDE.md` có `## Quyền tự làm (izi-company)`, `release`/`devops` tự tạo app record App Store Connect, app Google Play, service account, APNs key qua Chrome đã đăng nhập trước khi báo thiếu; URL production và cách deploy lấy từ `handoff/INFRA.md`.

## ⚠️ Nên biết trước khi bật

- Agent `dev` và `devops` **có quyền SSH/DB/deploy** theo đúng thông tin trong `.env`/docs của repo. Prompt có cấm chạm dữ liệu thật, nhưng hàng rào thật là của bạn: chỉ để thông tin dev/staging trong repo mà team chạy; với `server-live` hãy đảm bảo đã có backup độc lập.
- **Model và effort đã đặt sẵn theo vai** (frontmatter `agents/*.md`), không phụ thuộc `/model` của phiên chính:

  | Vai | Model · effort | Giới hạn ngữ cảnh |
  |---|---|---|
  | qa-mobile, qa-web, qa-e2e | Sonnet 5.5 · medium | 150K |
  | designer | Opus 5.5 · high | 150K |
  | reviewer | Opus 5.5 · high | – |
  | store-review | Opus 5.5 · medium | 150K |
  | demo-data | Sonnet 5.5 · medium | 150K |
  | devops, release | Sonnet 5.5 · medium (devops kẹt 2 lần → PM giao lại bằng Opus) | – |
  | ba, dev | Opus 5.5 · medium (bug `ui` theo spec designer → PM giao dev bằng Sonnet) | – |
  | PM (phiên chính) | theo `/model` của bạn — khuyên Opus 5.5 medium | 200K (`/team-setup` ghi `autoCompactWindow`) |

  Đo trên một dự án thật: 55% chi phí là đọc lại ngữ cảnh, PM và ba vai QA chiếm 2/3 — nên giới hạn ngữ cảnh tiết kiệm ngang với đổi model. Bug bị mở lại được nâng dần: lần 1 dev chạy effort high, lần 2 reviewer phân tích vì sao 2 lần fix trước sai rồi dev (vẫn effort high) sửa theo đó, lần 3 dừng hỏi người — không dùng model đắt hơn cho đỡ tốn token. Muốn đổi: sửa `model:` / `effort:` / `autoCompactWindow:` trong file agent.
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
  .mcp.json                          mobile-mcp + playwright + e2e-playwright (qua scripts/playwright-mcp.sh)
  skills/team/                       /team — điều phối
  skills/team-build/                 /team-build — làm dự án mới từ yêu cầu
  skills/team-setup/                 /team-setup
  skills/team-office/                /team-office
  skills/qa-playbook/                checklist + TRACKER.md
  agents/                            ba · qa-mobile · qa-web · qa-e2e · designer · demo-data · dev · reviewer · devops · store-review · release
  hooks/hooks.json                   Stop (giữ vòng lặp) + pm-guard (chặn điều phối làm tay) + mọi tool/SubagentStart/Stop (văn phòng)
  scripts/                           keep-going.sh · pm-guard.sh · state-trim.sh · log-event.sh · office.sh · browser.sh · playwright-mcp.sh · capacity.sh · heavy.sh · device.sh · archive.sh · tests/
  office/                            src/ (mã nguồn) · index.html, hub.html (bản build) · server.py · fixtures/ · test/
```

## Đóng góp

Issue và PR đều hoan nghênh — đặc biệt là checklist test cho framework/ngành khác, và bản dịch tiếng Anh của playbook.

MIT © [IZI Software](https://izisoft.io) · Đà Nẵng, Việt Nam
