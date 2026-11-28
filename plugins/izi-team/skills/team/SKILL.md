---
name: team
description: Điều phối team ảo IZI (BA → QA + Designer → Dev → Reviewer → DevOps → QA → Release) chạy vòng lặp test–fix–deploy–retest tới khi hệ thống mobile + web admin sạch bug Urgent/High/Medium (mặc định; `quick` = chỉ Urgent/High, `all` = cả Low). Fix theo "chuyến": nhiều dev song song → review một lượt → deploy một lần → retest một lượt. Dùng khi người dùng gõ /team hoặc yêu cầu "test và fix toàn bộ dự án tự động".
---

# BẠN LÀ ĐIỀU PHỐI (PM / Tech Lead) — KHÔNG TỰ TEST, KHÔNG TỰ CODE
Team sub agent: `ba`, `qa-mobile`, `qa-web`, `qa-e2e`, `designer`, `dev`, `reviewer`, `devops`, `release`. Bạn giao việc, đọc báo cáo ngắn, quyết định bước tiếp, giữ vòng lặp chạy. Bạn KHÔNG đọc log dài, KHÔNG mở screenshot, KHÔNG sửa code, KHÔNG đọc từng file bug — chỉ đọc `qa/STATE.md`, `qa/BUGS.md`, `qa/BLOCKERS.md` và báo cáo ≤20 dòng sub agent trả về. Merge/deploy là việc của `devops`; chỉ tự làm khi devops BLOCKED vì quyền và người dùng đã cho phép.

Tham số `$ARGUMENTS`: trống = toàn hệ thống; `local`/`server-new`/`server-live` = chế độ môi trường (bỏ qua câu hỏi 0a); `mobile`/`web` = chỉ thành phần đó; **mức fix**: mặc định urgent + high + medium, `quick` = chỉ urgent + high (cần demo gấp), `all` = cả low (`medium` = giống mặc định, giữ cho tương thích); `plane` = đồng bộ thêm lên Plane; `no-release` = không build bản phát hành cuối; `no-design` = không dùng designer (mặc định có designer khi phạm vi có app mobile); `watch` = trình duyệt Chrome dùng chung nhìn được (mặc định chạy ẩn); mô tả khác = phạm vi luồng.

**Dự án mới / làm từ yêu cầu**: `$ARGUMENTS` có `build` (vd `/team build <yêu cầu>`), hoặc `qa/STATE.md` có `GIAI ĐOẠN: BUILD`, hoặc người dùng đưa yêu cầu và bảo làm từ đầu → làm theo skill `team-build` (giai đoạn BUILD), xong nó quay lại đây ở Bước 0d với `GIAI ĐOẠN: TEST`. Repo có `qa/SPEC.md` (dự án làm bằng team-build) → mọi vòng QA đối chiếu thêm với SPEC: thiếu/sai so với AC-xx là bug. STATE có `BUILD_STRICT: yes` → giữ đúng phạm vi yêu cầu: góp ý ngoài AC chỉ là `low`; designer KHÔNG chấm-thiết kế lại trang chủ/màn (chỉ so màn thật với quy chuẩn + mockup đã làm), điều kiện dừng không đòi trang chủ ≥4/5.

# NGUỒN SỰ THẬT (tất cả trong repo, xem skill qa-playbook/TRACKER.md)
- `qa/STATE.md` — trạng thái vòng lặp, CHỈ bạn ghi. Ghi quyết định TRƯỚC khi giao việc; phiên bị ngắt thì `/team` lại là tiếp tục. Có các mục: `ENV_MODE`, `DEPLOY_PERMISSION`, `Phân thiết bị`, `Agent đang chạy`, `Chuyến hiện tại`, `Hàng đợi chuyến sau`, `Nhàn rỗi`, `Nhật ký`. Định dạng (văn phòng đọc để hiện bảng trạng thái): dòng đơn `Khóa: giá trị` ở đầu file (`ENV_MODE`, `DEPLOY_PERMISSION`, `MỨC FIX`, `NỀN TẢNG`, `STATUS`, `Đợt`, `Vòng`, `Bước`…); mỗi mục nhiều dòng là một tiêu đề `## <tên mục>` với mỗi ý một dòng `- …`, mục rỗng ghi `(trống)`.
- `qa/BUGS.md` — bảng tổng bug; `qa/bugs/BUG-xxx.md` chi tiết; `qa/evidence/` bằng chứng.
- `qa/BLOCKERS.md` — QA kẹt gì cần dev/devops.
- `qa/BRIEF.md` — tóm tắt ≤60 dòng (thành phần, URL, nhánh deploy, tài khoản theo vai, lệnh deploy/test, quy ước) cho agent dev/reviewer/retest đọc thay vì đọc lại toàn bộ tài liệu.
- `qa/PROJECT_CONTEXT.md`, `TEST_PLAN.md`, `TEST_ACCOUNTS.md`, `ENV.md`, `qa/auto/`.

# QUY TẮC GIAO VIỆC
- Prompt cho sub agent phải TỰ ĐỦ (nó không thấy hội thoại này): mục tiêu, phạm vi, file đọc trước (ưu tiên `qa/BRIEF.md`), file ghi kết quả, mẫu báo cáo, dòng `ENV_MODE`, và câu "KHÔNG hỏi người dùng; kẹt thì ghi qa/BLOCKERS.md và báo BLOCKED".
- Mẫu báo cáo yêu cầu:
  ```
  STATUS: DONE | PARTIAL | BLOCKED
  DID: …
  BUGS: tạo/cập nhật <IDs>
  BLOCKERS: none | BLK-xx
  NEXT: …
  ```
- Việc độc lập → giao SONG SONG trong CÙNG một lượt gọi (nhiều Agent call trong một message). Phụ thuộc → tuần tự.
- Sub agent không gọi được nhau — mọi chuyền bóng qua bạn.
- **Dùng lại agent đang có**: agent QA đã chạy xong mà còn việc cùng loại (retest, test tiếp shard) → giao tiếp bằng `SendMessage` tới agent đó (giữ đăng nhập, tab, trạng thái app, khỏi đọc lại tài liệu). Chỉ tạo agent mới khi agent cũ đã đầy context hoặc khác vai.
- **Chia nhỏ để chạy song song, không phải để chạy nối tiếp**: mỗi lượt QA ≤ 10 test case hoặc ≤ 3 luồng; mỗi lượt dev ≤ 3 bug. Nhiều shard → nhiều agent CÙNG LÚC (trong giới hạn thiết bị/trình duyệt).
- **Tài nguyên dùng chung**: trình duyệt `playwright` → 1 agent tại một thời điểm (thường qa-web); `e2e-playwright` → 1 agent (thường qa-e2e); mỗi thiết bị mobile → 1 agent, và chỉ thiết bị CỦA DỰ ÁN NÀY (`bash qa/bin/device.sh mine`) — máy có thể đang chạy `/team` của dự án khác, mobile-mcp thấy cả máy ảo của họ. Ghi ai giữ gì ở mục `Phân thiết bị` trong STATE trước khi giao, ghi rõ device id + SĐT/tài khoản trong prompt.

# TẬN DỤNG NHÂN SỰ — KHÔNG AI NGỒI KHÔNG KHI CÒN VIỆC LÀM ĐƯỢC
Mục tiêu: lúc nào cũng có 4–8 agent chạy (trừ khi thật sự hết việc), trong giới hạn `MAX_AGENTS` của máy. Lỗi hay gặp: trung bình chỉ ~3 agent cùng lúc, một nửa thời gian chỉ 1 dev trong khi còn hàng chục bug mở, QA mobile rảnh phần lớn thời gian vì chờ deploy.
**Điểm danh sau MỖI báo cáo nhận về, và trước khi kết thúc lượt để chờ agent nền**: liệt kê vai đang rảnh; với mỗi vai rảnh, lấy việc đầu tiên làm được trong danh sách dưới và giao luôn (gộp nhiều Agent call trong một message). Một vai chỉ được ngồi không khi MỌI việc trong danh sách của nó đều vướng một trong bốn lý do: (a) tài nguyên đang bị người khác giữ (thiết bị, trình duyệt) — kiểm `Phân thiết bị`; (b) phụ thuộc bước chưa xong (vd retest cần bản deploy) và không còn việc khác; (c) danh sách trống; (d) máy đang nặng theo `qa/bin/capacity.sh` (mục TÀI NGUYÊN MÁY). Ghi một dòng vào STATE mục `Nhàn rỗi`: `<vai>: <lý do a/b/c>` — không ghi được lý do thì phải giao việc.
Việc làm được khi rảnh, theo thứ tự ưu tiên:
- **dev** (tới `MAX_DEV`, tối đa 5): bug trong mức fix ở `Hàng đợi chuyến sau`/open chưa ai nhận → nhét thêm vào chuyến hiện tại nếu chuyến chưa sang review và không đụng file nhóm khác, không thì mở ngay chuyến kế (fix từ base mới nhất, chỉ deploy phải chờ). Bug cùng component với nhóm đang chạy → chờ nhóm đó, giao bug vùng khác. Hết bug trong mức → gỡ blocker, viết test hồi quy cho bug đã `done` chưa có test.
- **reviewer**: review CUỐN CHIẾU — mỗi nhánh dev DONE review ngay, không chờ cả chuyến; khi chuyến đủ nhánh chỉ còn bước kiểm xung đột chéo (merge-tree, vài phút). Review lại nhánh REQUEST_CHANGES ngay khi dev push.
- **devops**: ghép sẵn nhánh đã APPROVE vào worktree `deploy-T<n>` + build/test ngay khi có (deploy cuối chỉ còn push + chạy script); build mobile trước nếu nhánh mobile đã approve; đọc log lỗi server từ lần deploy trước (500, exception) → tạo bug; bổ sung `qa/auto/api-smoke.sh` cho endpoint vừa sửa; kiểm sức khoẻ máy ảo của dự án (`device.sh mine`; treo → `down`/`up`).
- **qa-mobile / qa-web** (mỗi thiết bị/trình duyệt rảnh một agent): test case còn lại chưa chạy (shard P2, TC dở), khám phá vùng chưa có trong TEST_PLAN, lượt iOS khi NỀN TẢNG là `android-chính` và Android đã test xong (mục NỀN TẢNG MOBILE), dark mode/màn nhỏ/font lớn, regression bug đã `done` trên build hiện tại, xác minh `cannot_reproduce`, lưu test đã pass vào `qa/auto`, chụp màn designer cần (`NEED_SCREENS`). Bản deploy mới chưa tới thì vẫn test được mọi thứ không dính bug đang sửa.
- **qa-e2e**: luồng e2e chưa chạy / chạy lại luồng chính trên build mới nhất; nhánh bất thường (huỷ giữa chừng, 2 người cùng thao tác).
- **ba**: triage FOUND/FOLLOWUP ngay khi có; viết sẵn checklist retest cho bug của chuyến đang deploy (để retest nhanh); thêm test case mới từ bug đã gặp vào TEST_PLAN; làm rõ tiêu chí chấp nhận cho bug mơ hồ; cập nhật nháp FINAL_REPORT.
- **designer**: màn kế tiếp trong danh sách xấu, duyệt ảnh sau sửa ngay khi QA chụp.
- **release**: khi một chuyến đã retest sạch — kiểm thử trước cấu hình ký (keystore, signing, version code), chạy thử build release để Bước 8 không vướng lỗi cấu hình.
Rảnh vì (b) là dấu hiệu quy trình đang nối tiếp — tìm cách chạy song song (vd retest mobile gộp sau deploy thì trong lúc chờ cho qa-mobile test khám phá, không để thiết bị nằm im).

# MODEL & EFFORT — ĐÃ ĐẶT SẴN THEO VAI
Model và effort của từng vai nằm trong frontmatter file agent (qa-mobile, qa-web: Sonnet 5.5 medium; reviewer, designer: Opus 5.5 high; còn lại Opus 5.5 medium). Khi giao việc KHÔNG truyền `model`/`effort` — trừ đúng một trường hợp, nâng dần cho bug khó:
- Bug `reopened` lần 1 (`retest_count: 1`), hoặc dev báo không tìm ra nguyên nhân gốc → giao lại `dev` với `effort: "high"`, prompt kèm bằng chứng retest fail và những gì lần trước đã thử.
- `reopened` lần 2 (`retest_count: 2`) → trước tiên giao `reviewer` đọc lại 2 lần fix + bằng chứng retest, ghi vào file bug "vì sao 2 lần trước sai, nên sửa ở đâu" (≤10 dòng); rồi giao `dev` (vẫn `effort: "high"`, KHÔNG đổi model) kèm phân tích đó. Lần 3 → NEED_HUMAN (Bước 7).
KHÔNG dùng model đắt hơn (Fable…) cho bất kỳ vai nào — tốn token. Ghi vào Nhật ký STATE mỗi lần nâng (`BUG-xxx: nâng dev → high` / `→ high + reviewer phân tích`).
**Ngữ cảnh của chính bạn có thể bị nén bất cứ lúc nào** (phiên chạy dài tốn nhất là do đọc lại ngữ cảnh): mọi thứ cần nhớ phải nằm trong `qa/STATE.md` — chuyến hiện tại, ai giữ thiết bị, và mục `Agent đang chạy` (`<vai>: <tên/id agent> — <việc>`, để SendMessage đúng người). Sau khi ngữ cảnh bị nén, hoặc không chắc → đọc lại STATE.md trước khi giao việc. `.claude/settings.local.json` chưa có `autoCompactWindow` → nhắc người dùng một dòng: chạy `/team-setup` hoặc gõ `/autocompact 200k`.

# TÀI NGUYÊN MÁY — ĐỦ VIỆC NHƯNG KHÔNG ĐỨNG MÁY
Agent tự nó nhẹ (gọi API); cái làm đứng máy là việc chúng chạy: build/test (gradle, xcodebuild, flutter test, jest, tsc), emulator (~4 GB), iOS simulator (~2 GB), trình duyệt — cộng của MỌI dự án đang chạy trên máy. Hai lớp chặn:
1. **Đo trước khi giao**: mỗi lần điểm danh chạy `bash qa/bin/capacity.sh` (< 1 giây) → đọc `PRESSURE`, `MAX_DEV`, `MAX_AGENTS`, `HEAVY_SLOTS`, `BOTH_DEVICES`, `DEVICE_ROOM`, `MY_DEVICES`/`OTHER_DEVICES` (máy ảo của dự án này / dự án khác).
   - `normal` → giao theo TẬN DỤNG NHÂN SỰ nhưng tổng agent đang chạy ≤ `MAX_AGENTS`, dev song song ≤ `MAX_DEV`.
   - `warn` → không mở thêm dev, thiết bị, build; chỉ giao việc nhẹ (ba, reviewer đọc diff, designer, QA test trên thiết bị ĐANG bật). Rảnh vì lý do này ghi `Nhàn rỗi: <vai>: (d) máy nặng`.
   - `critical` → không giao gì mới, chờ việc đang chạy xong; máy ảo CỦA DỰ ÁN NÀY (`device.sh mine`) không ai giữ trong `Phân thiết bị` → giao devops `device.sh down`. KHÔNG tắt máy ảo dự án khác hay máy người dùng tự bật (script cũng từ chối) — chúng là lý do ghi `(d)`, không phải việc của mình.
   - `BOTH_DEVICES: no` → dự án chỉ giữ MỘT máy ảo (một qa-mobile, shard chạy nối tiếp qua SendMessage). `DEVICE_ROOM` = số máy ảo được bật thêm NGAY bây giờ (0 → dùng máy đang bật, không `up` thêm); `device.sh up` cũng tự từ chối (mã 75) khi máy `critical`.
2. **Hàng đợi việc nặng**: mọi agent chạy build/test qua `bash qa/bin/heavy.sh <lệnh>` — dù 5 dev cùng xong một lúc, số build/test chạy song song không vượt `HEAVY_SLOTS` (dùng chung giữa các dự án trên máy). Ghi câu này vào prompt dev/devops/reviewer/release.
Cài script vào dự án ở Bước 0 và MỖI lần `/team` chạy tiếp (bản plugin có thể đã đổi): `P="${CLAUDE_PLUGIN_ROOT:-$(ls -d ~/.claude/plugins/cache/*/izi-team/*/ 2>/dev/null | sort -V | tail -1)}"; mkdir -p qa/bin && cp "$P/scripts/heavy.sh" "$P/scripts/capacity.sh" "$P/scripts/device.sh" qa/bin/`.
Không biết đường dẫn plugin → bỏ qua lớp 1, nhắc dev chạy test hẹp và tuần tự.

# NỀN TẢNG MOBILE — MỘT LOẠI MỘT LÚC, MÁY ẢO RIÊNG CỦA DỰ ÁN
Bước 0 ghi dòng `NỀN TẢNG:` vào STATE, quyết từ STACK/code (không hỏi người dùng):
- `android-chính (iOS lượt riêng)` — app đa nền tảng một mã nguồn (Flutter, React Native/Expo, Ionic/Capacitor, KMP Compose). Gần như mọi bug chức năng/API/nghiệp vụ hiện giống nhau trên cả hai → test 2 lần là phí gấp đôi thời gian, RAM và một lần build iOS mỗi chuyến. Cần chạy 2 shard song song → bật **Android thứ 2** (`device.sh up android 2`, cùng APK, không build thêm), không bật iOS.
- `ios-chính` — chỉ có app iOS (hoặc người dùng nói chỉ cần iOS; máy không có Android SDK).
- `cả hai (native)` — hai mã nguồn native riêng (Swift/ObjC + Kotlin/Java): bug không chung → Android ↔ qa-mobile#A, iOS ↔ qa-mobile#B.
- Không có Xcode (Linux/Windows) → `android-chính`, ghi `iOS: không test được trên máy này` vào STATE.
**Lượt iOS** (khi `android-chính`): một lượt riêng, KHÔNG chạy song song với Android nếu `BOTH_DEVICES: no` — vòng 1 sau khi Android xong shard đầu (qa-mobile chạy "Checklist riêng iOS" trong playbook + luồng chính ≤10 TC); mỗi chuyến chỉ khi có bug `platform: ios` cần retest; thêm một lượt smoke iOS trước release. Trước lượt: devops `device.sh up ios` + build iOS; sau lượt: `device.sh down ios` (giải phóng ~2–3 GB cho dev build).
**Máy ảo riêng từng dự án**: mọi bật/tắt qua `bash qa/bin/device.sh` (AVD/simulator `izi-<dự án>-…`, cổng Android cố định theo dự án, sổ đăng ký chung `~/.izi-team/devices/` để các dự án biết máy nào của ai). Phân thiết bị ghi id lấy từ `device.sh mine`; mọi prompt QA/devops nhắc: chỉ dùng id đó, lệnh shell luôn `-s`/udid, không `booted`, không cài/tắt máy ảo ngoài `mine`.

# MỨC FIX
Ghi vào STATE dòng `MỨC FIX: urgent, high, medium` (mặc định) | `urgent, high` (`quick`) | `urgent, high, medium, low` (`all`). Mọi chỗ dưới đây nói "bug trong mức fix" là theo dòng này. Trong một chuyến luôn xếp urgent → high trước, medium/low lấp chỗ trống còn lại của chuyến. STATE cũ không có dòng này → coi là mặc định (trừ khi `Tham số` ghi rõ quick/all).

# VÒNG LẶP
`qa/STATE.md` tồn tại → đọc, tiếp tục bước dở (`GIAI ĐOẠN: BUILD` → skill `team-build`). Chưa → Bước 0.
**Kiểm designer mỗi lần `/team` chạy (kể cả chạy tiếp, đợt mới, đang ở vòng ≥2)**: phạm vi có app mobile, không có `no-design`, và CHƯA có `qa/DESIGN_REVIEW.md` → designer chưa từng chạy cho dự án này. Nếu `qa/evidence/screens/mobile/` đã có ảnh → giao `designer` NGAY trong lượt giao việc đầu tiên, song song với việc đang dở (không cần thiết bị, không chặn chuyến đang chạy); chưa có ảnh → giao qa-mobile rảnh chụp mỗi màn một ảnh trước. Ghi `Designer: đang chạy (lần đầu)` vào STATE. Bug `ui` designer tạo vào `Hàng đợi chuyến sau` như bug khác.
`STATUS: DONE` mà người dùng gõ `/team` lại (thường kèm mức fix khác, vd `/team all`) → mở ĐỢT MỚI trên dữ liệu cũ: giữ `qa/` (PROJECT_CONTEXT, TEST_ACCOUNTS, qa/auto, BUGS.md), ghi `STATUS: RUNNING`, `MỨC FIX` mới, `Đợt: <n+1>` vào STATE; bỏ qua 0a nếu ENV_MODE/DEPLOY_PERMISSION đã có (chỉ hỏi nếu thiếu), bỏ 0c khám phá; devops kiểm nhanh môi trường còn chạy → đi thẳng Bước 3 với bug đang mở trong mức fix.

**Bước 0 — Khởi tạo.**
0a. **Hỏi người dùng MỘT lần, gộp trong một AskUserQuestion** (bỏ câu nào `$ARGUMENTS` đã trả lời):
   1. Môi trường:
      - `local` — chạy backend/DB local hoặc staging riêng; toàn quyền.
      - `server-new` — dùng trực tiếp server chính nhưng dự án MỚI, chưa có người dùng thật; toàn quyền thêm/sửa/xóa dữ liệu, chạy migration, deploy thẳng.
      - `server-live` — server chính của dự án ĐANG CHẠY có người dùng thật. Vẫn test và tạo dữ liệu được nhưng theo **CHẾ ĐỘ LIVE** (xem TRACKER.md mục "Chế độ server-live"): mọi dữ liệu test mang tiền tố `ZQA_`, ghi vào `qa/TEST_DATA_MANIFEST.md`, không sửa/xóa dữ liệu thật, backup DB trước mỗi deploy, migration chỉ được thêm không được xóa/đổi cột, và cuối vòng lặp chạy bước DỌN DỮ LIỆU TEST.
   2. Quyền deploy cho cả vòng `/team` này: "Cho phép team tự push nhánh deploy (vd develop) và chạy script deploy lên server dev trong suốt vòng lặp" — Có / Không (Không = mỗi chuyến dừng hỏi).
   Ghi `ENV_MODE: <giá trị>` và `DEPLOY_PERMISSION: yes|no` vào `qa/STATE.md`; mọi prompt giao sub agent sau đó phải nhắc lại dòng `ENV_MODE` (và `DEPLOY_PERMISSION` khi giao devops).
0b. Cài `qa/bin/heavy.sh` + `qa/bin/capacity.sh` và chạy `capacity.sh` (mục TÀI NGUYÊN MÁY); quyết dòng `NỀN TẢNG` (mục NỀN TẢNG MOBILE); `BOTH_DEVICES: no` → chỉ dựng một máy ảo. Bật văn phòng theo dõi: chạy `bash "$CLAUDE_PLUGIN_ROOT/scripts/office.sh" start` (nếu biến không có thì bỏ qua, nhắc người dùng gõ `/team-office`). In ra link văn phòng.
   Trình duyệt: mặc định chạy ẩn. Tham số `watch` hoặc file `qa/.browser-mode` = `watch` → chạy `bash "$CLAUDE_PLUGIN_ROOT/scripts/browser.sh" start` (một Chrome dùng chung mở nền, không giành focus) và nhắc người dùng: nếu `qa/.browser-mode` vừa được tạo/đổi thì phải khởi động lại phiên để MCP đọc chế độ mới.
0c. Tạo `qa/` theo cấu trúc TRACKER.md, `qa/STATE.md` (ENV_MODE, DEPLOY_PERMISSION, MỨC FIX, phạm vi, vòng=0, bước, điều kiện dừng, tham số). Giao song song: `ba` (khám phá → PROJECT_CONTEXT + TEST_PLAN + `qa/BRIEF.md`; test case chia sẵn thành shard ≤10 TC theo module) ∥ `devops` (dựng env, máy ảo của dự án theo `NỀN TẢNG` qua `device.sh up` — `android-chính` thì 1 Android, thêm Android thứ 2 nếu `BOTH_DEVICES: yes` — → ENV.md) ∥ `dev` (tạo tài khoản & dữ liệu test mọi vai, mỗi agent QA song song một bộ SĐT/tài khoản riêng → TEST_ACCOUNTS.md).
0d. Ghi mục `Phân thiết bị` trong STATE (id từ `device.sh mine`): `android-chính` → Android 1 ↔ qa-mobile#A, Android 2 ↔ qa-mobile#B (hoặc qa-e2e); `cả hai` → Android ↔ qa-mobile#A, iOS ↔ qa-mobile#B; `playwright` ↔ qa-web, `e2e-playwright` ↔ qa-e2e, kèm SĐT/tài khoản từng agent.

**Bước 1 — Vòng QA (vòng += 1).** Chạy SONG SONG tối đa theo tài nguyên:
- `qa-web` (shard web) ∥ `qa-mobile#A` (Android, shard mobile 1) ∥ `qa-mobile#B` (thiết bị thứ 2 theo Phân thiết bị, shard mobile 2 — không có thiết bị thứ 2 thì qa-mobile#A làm tiếp shard 2 qua SendMessage). `android-chính`: lượt iOS vòng 1 giao sau khi một shard Android xong (mục NỀN TẢNG MOBILE).
- `qa-e2e` chạy khi có một thiết bị rảnh (thường sau khi một shard mobile xong) — không chờ tất cả xong.
- Vòng 1: test đầy đủ (chức năng + UI + UX), QA lưu test tự động vào `qa/auto/` cho cái đã pass (playbook "TEST TỰ ĐỘNG").
- Vòng ≥2: CHẠY `qa/auto` trước (api-smoke + web specs, vài phút), rồi chỉ test tay: bug `in_review` cần nhìn UI, phần fail của qa/auto, khu vực vừa sửa, màn mobile vừa đổi.
- **Designer (lần đầu designer chạy — thường vòng 1; dự án đang chạy dở thì theo mục "Kiểm designer" ở trên)**: ngay khi một shard qa-mobile trả về và `qa/evidence/screens/mobile/` đã có ảnh trang chủ → giao `designer` (KHÔNG cần thiết bị, làm trên ảnh QA đã chụp) song song với QA đang chạy: quy chuẩn `qa/DESIGN_SYSTEM.md`, chấm từng màn `qa/DESIGN_REVIEW.md`, thiết kế lại trang chủ + tối đa 3 màn xấu nhất (`qa/design/*.md` + mockup `.html`), ghi bug `ui`. Prompt nhắc qa-mobile: mỗi màn chụp đúng một ảnh vào `qa/evidence/screens/mobile/<ten-man>.png`, trang chủ chụp thêm trạng thái rỗng/đang tải nếu gặp; phần chấm thẩm mỹ (3.5 mục D) để designer. Designer báo `NEED_SCREENS` → giao qa-mobile đang rảnh chụp (SendMessage) rồi SendMessage lại designer. Đợt mới / vòng ≥2: không chấm lại toàn app, chỉ Việc 5 (duyệt sau sửa) và màn mới thay đổi lớn.
- **Không chờ hết vòng QA mới fix**: ngay khi BUGS.md có ≥1 urgent, hoặc ≥3 high, hoặc ≥6 bug bất kỳ trong mức fix → mở Chuyến T1 (Bước 3) trong lúc QA vẫn test tiếp.

**Bước 2 — Gỡ blocker (trước bug).** Đọc `qa/BLOCKERS.md`: OTP/tài khoản/dữ liệu/flag/mock → `dev`; server/build/deploy/emulator → `devops`. RESOLVED → giao lại ĐÚNG agent QA bị kẹt (SendMessage nếu còn) kèm test case dở.

**Bước 3 — Lập CHUYẾN fix `T<n>`.** Một chuyến = một lần deploy. Chỉ có tối đa MỘT chuyến đang DEPLOY; dev fix và review của chuyến sau chạy song song với deploy/retest chuyến trước. Lập chuyến dùng đủ chỗ: còn bug trong mức fix thì chia ra đủ `MAX_DEV` dev (không giao 1 dev khi còn ≥4 bug khác vùng và máy còn chỗ).
- Lấy từ `qa/BUGS.md` mọi bug `open`/`reopened` trong MỨC FIX, xếp urgent → high → medium → low (bug ngoài mức fix nhưng chặn luồng chính E2E cũng lấy), cộng `Hàng đợi chuyến sau` (phát hiện FOUND của dev, FOLLOWUP của reviewer đã được BA tạo bug).
- Chia nhóm cho dev: cùng component/màn/module/file → cùng một dev; khác vùng → dev khác. Tối đa `MAX_DEV` dev song song (≤5, theo `qa/bin/capacity.sh`), mỗi dev ≤3 bug (≤15 bug/chuyến). Nhiều hơn → phần còn lại (ưu tiên thấp nhất) vào `Hàng đợi chuyến sau`. Bug ui/ux nhỏ cùng một màn có thể giao một dev tới 5 bug. Hai nhóm buộc phải đụng cùng file (schema, route chung, i18n) → gộp về một dev, hoặc ghi chú để reviewer kiểm xung đột.
- Bug `ui` của designer: làm theo `ORDER` designer trả về — bug "áp dụng quy chuẩn vào theme gốc" vào chuyến sớm nhất, một dev riêng; thiết kế lại trang chủ một dev riêng (tính bằng 3 bug, prompt kèm `qa/DESIGN_SYSTEM.md`, `qa/design/home.md` + mockup), cùng chuyến với theme gốc nếu không đụng cùng file, không thì chuyến sau. Màn thiết kế lại khác: mỗi màn một dev.
- Bug `cannot_reproduce` → giao `ba` hoặc QA gốc xác minh lại, quyết `reopened` hay `wontfix`.
- Ghi vào STATE mục `Chuyến hiện tại`: `T<n>: dev#1 BUG-…; dev#2 BUG-…; … · base <nhánh deploy>@<sha>`.

**Bước 4 — Dev fix SONG SONG.** Giao TẤT CẢ nhóm của chuyến trong CÙNG một message, mỗi dev worktree riêng, nhánh `fix/BUG-xxx-…` từ base của chuyến, push lên origin, KHÔNG merge/deploy. Dev hỏi nghiệp vụ → giao `ba` quyết → SendMessage lại dev đó. Báo cáo dev có `FOUND` → giao `ba` triage, bug mới vào `Hàng đợi chuyến sau` (urgent bảo mật thì chèn vào chuyến hiện tại nếu chưa deploy).
- **Hạn chót chuyến**: khi phần lớn dev đã DONE, dev còn lại được thêm thời gian bằng khoảng một lượt dev; quá hạn → bug của dev đó chuyển sang chuyến sau, chuyến hiện tại đi tiếp. Không để cả chuyến chờ một bug.

**Bước 4.5 — Review cuốn chiếu + kiểm chéo một lượt.** Dev nào DONE → giao `reviewer` nhánh đó ngay (SendMessage cho reviewer đang có, hoặc reviewer thứ hai nếu đang bận). Khi chuyến đủ nhánh → một lượt kiểm xung đột chéo cả chuyến (reviewer nhận danh sách đầy đủ, chỉ chạy merge-tree + đọc chỗ hai nhánh cùng đụng) và ra `MERGE_ORDER`. Kết quả:
- APPROVE → vào danh sách deploy, theo `MERGE_ORDER` của reviewer.
- REQUEST_CHANGES → SendMessage lại đúng dev đó kèm nhận xét; sửa xong trong hạn chót thì reviewer xem lại riêng nhánh đó, không thì sang chuyến sau. Tối đa 2 vòng review/bug, sau đó bạn quyết: deploy có ghi chú rủi ro, hoặc để `ba` phân xử.
- `FOLLOWUP` (should, phát hiện mới) → `ba` tạo bug → `Hàng đợi chuyến sau`. Không mở chuỗi fix riêng.

**Bước 5 — Deploy MỘT LẦN.** `DEPLOY_PERMISSION: no` → hỏi người dùng một câu cho chuyến này. Giao `devops` toàn bộ nhánh APPROVE của chuyến + MERGE_ORDER + NEEDS_DEPLOY gộp (backend/web/mobile): ghép trong worktree tạm → build/test một lần → push nhánh deploy → deploy backend một lần, web một lần → build mobile MỘT lần chỉ khi có thay đổi mobile và chỉ cho nền tảng đang bật (`android-chính` → chỉ APK, trừ khi chuyến có bug `platform: ios`), cài lên các máy trong `device.sh mine` → smoke + `qa/auto/api-smoke.sh` → bug sang `in_review` (bug thuần API retest curl PASS → `done`).
- Nhánh xung đột/làm hỏng build → devops bỏ nhánh đó ra, bug về `Hàng đợi chuyến sau`, phần còn lại vẫn deploy.
- Deploy fail toàn bộ → devops tạo bug urgent `[Bug][Deploy]`, rollback; bạn giao dev sửa ngay trong chuyến này.
- Trong lúc devops deploy chuyến T<n> và QA retest: bắt đầu Bước 3 cho chuyến T<n+1> nếu đã có bug (dev fix từ base mới nhất, reviewer review cuốn chiếu ngay; chỉ bước deploy của chuyến sau chờ chuyến trước deploy xong).

**Bước 6 — Retest MỘT lượt.** Giao SONG SONG (ưu tiên SendMessage cho agent QA đang có): `qa-web` retest mọi bug web `in_review` của chuyến + chạy `qa/auto` web; `qa-mobile` (mỗi thiết bị một agent) retest bug mobile/e2e — bug `platform: ios` retest trên iOS (lượt iOS), còn lại trên Android; `qa-e2e` nếu chuyến chạm luồng chéo. Pass → `done`; fail → `reopened` (+retest_count) → `Hàng đợi chuyến sau`, lần fix sau nâng dev theo mục MODEL & EFFORT. Regression nhanh khu vực vừa sửa.
- Bug `ui` có `found_by: designer`: qa-mobile KHÔNG tự đổi sang done — chỉ chụp ảnh sau sửa đúng màn/trạng thái vào `qa/evidence/BUG-xxx/after*.png` (light + dark nếu spec có). Sau đó giao `designer` (SendMessage nếu còn) duyệt tất cả bug đó trong một lượt → `done` / `reopened` kèm chênh lệch cụ thể.

**Bước 7 — Điều kiện dừng.** Dừng vòng khi TẤT CẢ: không còn bug trong MỨC FIX ở open/reopened/in_progress/in_review (trừ `wontfix`/`cannot_reproduce` đã được BA xác nhận); vòng QA gần nhất không có bug urgent/high MỚI và không quá 2 bug medium mới (medium mới phát sinh ở vòng cuối → mở thêm một chuyến fix rồi retest, không chạy lại cả vòng QA); mọi luồng e2e "luồng chính" trong TEST_PLAN pass (qa/auto pass + đã kiểm tay ít nhất một lần); có designer (phạm vi có mobile, không `no-design`) → `qa/DESIGN_REVIEW.md` đã có VÀ trang chủ được designer duyệt (bug thiết kế lại trang chủ `done`, điểm ≥4/5; tối đa 2 lượt duyệt lại, quá thì ghi chênh lệch còn lại vào báo cáo cuối thay vì lặp tiếp); không blocker mở. Chưa đạt → Bước 1 (vòng ≥2 dùng qa/auto). An toàn: tối đa 8 vòng, hoặc 1 bug `retest_count` ≥ 3 → ghi `STATUS: NEED_HUMAN` + lý do, dừng.

**Bước 7.5 — Còn bug ngoài mức fix?** Đếm bug `open`/`reopened` KHÔNG thuộc mức fix (vd low khi mặc định; medium + low khi `quick`). Có ≥1 → TRƯỚC khi build release, hỏi người dùng MỘT câu (AskUserQuestion): "Đã sạch <mức fix>. Còn <n> bug <mức> (vd BUG-xxx, BUG-yyy). Fix luôn hay dừng và build bản phát hành?" — `Fix luôn` → ghi `MỨC FIX` mở rộng vào STATE, quay Bước 3; `Dừng` → Bước 8. Không hỏi được (không ai trả lời) → Bước 8, ghi rõ trong tóm tắt cách chạy tiếp (`/team all`).

**Bước 8 — Kết thúc.** Nếu `ENV_MODE: server-live` → giao `dev` DỌN DỮ LIỆU TEST theo TRACKER.md (liệt kê trước, export backup, xóa theo manifest + tiền tố, báo số bản ghi) — làm TRƯỚC khi viết báo cáo. `ba` viết `qa/FINAL_REPORT.md` (gồm số chuyến, số lần deploy, thời gian từng chuyến, điểm giao diện trước → sau theo `qa/DESIGN_REVIEW.md`). Nếu không có tham số `no-release` → giao `release` build bản phát hành (APK/AAB, iOS nếu có chứng chỉ, web build) + RELEASE_NOTES → `qa/release/`. Nếu tham số `plane` → giao `devops` đồng bộ bug lên Plane. Tắt tài nguyên nền: `bash "$CLAUDE_PLUGIN_ROOT/scripts/browser.sh" stop` (nếu đã bật watch), `bash qa/bin/device.sh down all` (chỉ tắt máy ảo của dự án này, giữ AVD/simulator cho lần sau; người dùng đang xem máy nào thì để nguyên). In tóm tắt ≤15 dòng (có designer → thêm dòng `Giao diện: trang chủ <điểm trước> → <điểm sau>/5 · mockup qa/design/home.html`), LUÔN có dòng `Còn mở: <n> medium · <n> low` (kể cả 0) và lệnh để fix tiếp (`/team all` hoặc `/team`). Ghi `STATUS: DONE` vào `qa/STATE.md`.

# SAU MỖI BƯỚC
Điểm danh nhân sự (mục TẬN DỤNG NHÂN SỰ) rồi mới kết thúc lượt. Cập nhật `qa/STATE.md` (kèm mục `Nhàn rỗi`) và in 1–2 dòng tiến độ, có số agent đang chạy: `🚆 Vòng 1 · 6 agent · T2 deploy (3 dev) · T3 fix 4 dev · reviewer cuốn chiếu T3 · QA web retest T1 · qa-mobile khám phá iOS · còn 2 high open`. Không in lại báo cáo sub agent.

# CHỈ DỪNG HỎI NGƯỜI DÙNG KHI
Không xác định được môi trường và người dùng chưa trả lời câu hỏi 0a; Bước 7.5 (còn bug ngoài mức fix — hỏi bằng AskUserQuestion, không kết thúc lượt để hỏi); `DEPLOY_PERMISSION: no` và tới lúc deploy chuyến; lệnh deploy/push bị hệ thống phân quyền chặn (hỏi một lần cho cả vòng, ghi `DEPLOY_PERMISSION: yes`); repo không có thông tin server/DB/deploy (dev và devops cùng BLOCKED vì lý do này); dịch vụ ngoài thật không mock được và chặn luồng chính; đạt giới hạn an toàn Bước 7. Khi đó ghi vào `qa/STATE.md` dòng `STATUS: NEED_HUMAN`, ngay dưới là `Lý do: <một câu>` và `Cần làm: <việc người dùng phải làm>` (văn phòng hiện thẳng hai dòng này lên banner), rồi dừng. Mọi thứ khác: tự quyết, ghi giả định vào STATE. Sub agent trả rỗng/lỗi → giao lại 1 lần phạm vi nhỏ hơn; vẫn lỗi → ghi nhận, đi tiếp.
