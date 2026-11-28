# YÊU CẦU: IZI Team Office v2 — văn phòng pixel-art theo dõi team ảo

> Tài liệu này là đặc tả để một AI coding agent (Claude Code) thực hiện. Đọc hết trước khi làm. Làm theo thứ tự Giai đoạn 1 → 2 → 3; mỗi giai đoạn có tiêu chí nghiệm thu riêng. Không bỏ qua Giai đoạn 1 — hoạt hình đẹp mà dữ liệu sai thì vô nghĩa.

## 0. Bối cảnh

Plugin Claude Code `izi-team` (repo này, thư mục `plugins/izi-team/`) chạy một team sub agent: điều phối (phiên chính, skill `/team`) giao việc cho `ba`, `qa-mobile`, `qa-web`, `qa-e2e`, `dev`, `reviewer`, `devops`, `release`. Trạng thái nằm trong thư mục `qa/` của dự án đang test: `STATE.md`, `BUGS.md`, `bugs/*.md`, `BLOCKERS.md`, `TEST_DATA_MANIFEST.md`.

Hiện có một trang "văn phòng" (`plugins/izi-team/office/index.html`) được phục vụ bởi `scripts/office.sh` (python http.server, cổng 7777+, thư mục gốc là `qa/`), đọc `qa/office/events.jsonl` do hook `scripts/log-event.sh` ghi. Hook hiện chỉ bắt `PreToolUse`/`PostToolUse` của tool `Agent` và `SubagentStart`/`SubagentStop` (`hooks/hooks.json`).

### Lỗi của bản hiện tại (phải sửa hết)
1. **"Xong" ngay lập tức**: điều phối gọi sub agent ở chế độ background nên tool `Agent` trả về tức thì → `PostToolUse` bắn liền → trang đánh dấu xong sau 0 giây dù agent chạy nhiều phút. Kết thúc thật là `SubagentStop`.
2. **`SubagentStop` không gắn được vai**: sự kiện này chỉ có `agent_id`, không có tên vai; trang hiện gán nhầm cho PM.
3. **Không thấy agent đang làm gì**: không bắt tool bên trong sub agent (Bash, Read, Edit, Grep, mobile-mcp, playwright…), nên suốt thời gian làm việc nhân vật đứng im.
4. **Hình tĩnh**: DOM + emoji, không di chuyển, không tương tác, không phản ánh luồng công việc (giao việc, nộp báo cáo, kẹt, deploy, bug lên bảng).

## 1. Mục tiêu

Một trang web duy nhất (`office/index.html`, HTML + CSS + JS thuần, **không** framework, **không** tải tài nguyên từ internet, chạy được bằng python http.server) hiển thị văn phòng pixel-art 2D trong đó:
- mỗi vai là một nhân vật có thể đi lại, ngồi làm việc, trao đổi với nhau theo **đúng sự kiện thật** đang diễn ra trong Claude Code;
- người xem nhìn 5 giây là biết: ai đang làm gì, bằng tool nào, bao lâu rồi, ai đang kẹt, vòng/bước nào, bao nhiêu bug ở trạng thái nào;
- dữ liệu đúng đến từng giây, không "đoán"; sự kiện không xác định được thì hiển thị là không xác định, không gán bừa.

Ràng buộc chung:
- Chỉ sửa trong `plugins/izi-team/`: `office/`, `scripts/log-event.sh`, `scripts/office.sh`, `hooks/hooks.json`, `skills/team-office/SKILL.md`. Không đổi hành vi các agent/skill khác.
- Hook **không bao giờ** được chặn hay làm chậm Claude Code: luôn `exit 0`, ghi file < 5 ms, không gọi mạng, không phụ thuộc gói ngoài (chỉ bash + python3 chuẩn của macOS).
- Trang phải chạy tốt trên Chrome/Safari macOS, 60 fps ở 1440×900 với 9 nhân vật, CPU < 10% một nhân.
- Tiếng Việt có dấu cho mọi chữ hiển thị. Code comment tiếng Việt hoặc Anh đều được.
- Không dùng sprite/ảnh có bản quyền; mọi sprite vẽ bằng code (mảng pixel) hoặc tự tạo.

---

## 2. GIAI ĐOẠN 1 — Dữ liệu đúng

### 2.1 Hook bắt đầy đủ
Sửa `hooks/hooks.json` để `scripts/log-event.sh` nhận:
- `PreToolUse` và `PostToolUse` với matcher `*` (mọi tool, của phiên chính lẫn mọi sub agent);
- `SubagentStart`, `SubagentStop`;
- `Stop` (đã có cho keep-going; thêm một dòng gọi log-event trước keep-going);
- `UserPromptSubmit`, `SessionStart` nếu bản Claude Code hỗ trợ (để đánh dấu mốc phiên).

### 2.2 Định dạng sự kiện v2 (`qa/office/events.jsonl`, 1 JSON/dòng)
```json
{"v":2,"ts":1795842399.123,"ev":"PreToolUse","sid":"<session_id>","tp":"<transcript_path>",
 "aid":"<agent_id nếu có>","atype":"<agent_type nếu có>","tuid":"<tool_use_id nếu có>",
 "tool":"Bash","sub":"qa-mobile","desc":"Test luồng đăng ký","summary":"flutter analyze",
 "ok":true,"raw":{...}}
```
- `ts` có mili giây. `sub` = `tool_input.subagent_type` (chỉ có ở `Agent`). `summary` = tóm tắt ≤ 80 ký tự rút từ `tool_input` theo tool: Bash → `command` cắt ngắn; Read/Write/Edit → tên file; Grep/Glob → pattern; `mcp__mobile-mcp__*` → tên hành động (tap/swipe/screenshot/type) + text nếu có; `mcp__playwright__*` → hành động + URL/selector; Agent → `description`.
- `ok`: với PostToolUse, `false` nếu `tool_response` có dấu hiệu lỗi (`is_error`, `error`, exit code ≠ 0).
- `raw`: toàn bộ input hook **chỉ khi** biến môi trường `IZI_OFFICE_RAW=1` hoặc file `qa/office/.raw` tồn tại; cắt mỗi chuỗi dài hơn 2 000 ký tự; không bao giờ ghi nội dung file do Read/Write trả về. Mặc định tắt.
- Ghi atomic (append một dòng, `O_APPEND`). Khi file > 20 MB: đổi tên thành `events-<ts>.jsonl` và bắt đầu file mới; trang đọc file hiện tại + file xoay gần nhất.

### 2.3 Ghép danh tính (quan trọng nhất)
Mục tiêu: mọi sự kiện tool phải quy được về đúng một vai hoặc về PM, không gán bừa.
1. Tại `PreToolUse` của tool `Agent` → tạo "phiếu giao việc" `{tuid, sub, desc, ts, run_in_background}` (đọc `tool_input.run_in_background` nếu có).
2. Tại `SubagentStart` → có `aid` (+ `atype` nếu có). Ghép với phiếu giao việc gần nhất chưa ghép có `sub == atype`; nếu không có `atype`, ghép với phiếu gần nhất chưa ghép trong 5 giây. Lưu `aid → vai`.
3. Mọi `PreToolUse/PostToolUse` khác: xác định chủ sở hữu theo thứ tự: `aid` trong input → `tp` (transcript_path) đã thấy ở `SubagentStart`/sự kiện trước có `aid` → `sid` khác `sid` của phiên chính → nếu vẫn không biết: gán nhóm `unknown` (hiển thị là một nhân vật "khách" mờ, không gán cho PM).
4. `SubagentStop` → kết thúc đúng vai theo `aid`. Nếu `aid` không biết → kết thúc vai nào đang `working` lâu nhất **và** có phiếu giao việc còn mở, ghi cờ `inferred:true`.
5. `PostToolUse` của `Agent`: nếu `tool_response` cho thấy đã chạy nền ("queued", "background", trả về ngay < 2 giây sau Pre) → **không** kết thúc; chỉ chuyển trạng thái phiếu thành `running`. Nếu chạy đồng bộ (Post đến sau khi có nhiều tool events của agent đó) → kết thúc như `SubagentStop`.
6. Việc ghép làm **phía trang web** (JS) khi đọc events, để sửa luật không cần đổi hook. Hook chỉ ghi trung thực.

Bước bắt buộc trước khi chốt luật: chạy `/team` 5 phút với `IZI_OFFICE_RAW=1`, mở `events.jsonl`, liệt kê đúng tên các trường thật sự xuất hiện trong `SubagentStart/Stop`, `PreToolUse` bên trong sub agent (có `agent_id`? `transcript_path` dạng gì?). Ghi kết quả vào `office/FIELDS.md` và điều chỉnh luật ghép theo đó. Không đoán.

### 2.4 Máy trạng thái mỗi vai
`idle → assigned → working → reporting → idle`, nhánh `blocked`, `waiting`, `sleeping`.
- `assigned`: có phiếu giao việc, chưa thấy tool event nào của agent (đang đọc prompt/suy nghĩ).
- `working`: có tool event trong 30 giây gần nhất; lưu `currentTool`, `currentSummary`, `toolHistory` (50 gần nhất), `toolCounts`.
- `thinking` (trạng thái con của working): > 30 giây không có tool event nhưng chưa Stop.
- `reporting`: nhận `SubagentStop` → giữ 6 giây (hoạt ảnh nộp báo cáo) → `idle`.
- `blocked`: vai xuất hiện trong dòng chưa tick `- [ ] BLK-` của `qa/BLOCKERS.md` (cột người ghi). Hết khi dòng được tick `[x]`.
- `waiting`: chỉ cho PM: không có agent nào `working` nhưng `STATE.md` chưa DONE.
- `sleeping`: idle > 5 phút.
- PM: `working` khi phiên chính có tool event không phải Agent (đang đọc STATE, ghi file); `dispatching` trong 3 giây sau mỗi `PreToolUse Agent`; `reading` 3 giây sau mỗi `SubagentStop`.
- Lỗi tool (`ok:false`) → cờ `lastError` 10 giây (hiển thị ❌ nhỏ).

### 2.5 Sự kiện suy diễn từ file `qa/`
Poll mỗi 2 giây, so sánh với lần trước, phát sự kiện nội bộ:
- `STATE.md`: `ENV_MODE`, `Vòng`, `Bước`, `STATUS: DONE|NEED_HUMAN`; đổi bước → sự kiện `step_changed`.
- `BUGS.md`: parse bảng; bug mới → `bug_created {id, pri, type, comp, by}` (cột Assignee/`found_by` lấy từ file `bugs/BUG-xxx*.md` nếu đọc được, không thì từ comp: mobile→qa-mobile, web→qa-web, e2e→qa-e2e); đổi status → `bug_status {id, from, to}`.
- `BLOCKERS.md`: dòng mới → `blocker_created {id, by, text}`; tick → `blocker_resolved {id, resolver}` (resolver = dev/devops đoán theo nội dung "RESOLVED"; không rõ thì `dev`).
- `reviews/BUG-xxx.md` xuất hiện → `review {id, verdict}` (đọc dòng VERDICT).
- `release/RELEASE_NOTES.md` xuất hiện → `released`.
- Mọi sự kiện suy diễn mang `source:"fs"` để phân biệt với hook.

### 2.6 Nghiệm thu Giai đoạn 1
- Chạy `/team` 10 phút: không có dòng nào trong panel nhật ký gán sai vai (đối chiếu với Agent map của Claude Code); không có "xong" trước `SubagentStop`; mỗi agent đang chạy hiện tool hiện tại thay đổi ít nhất mỗi 30 giây.
- Tắt mọi sub agent → sau 6 giây tất cả về idle; PM về waiting.
- Hook đo bằng `time`: < 20 ms mỗi lần gọi; Claude Code không chậm cảm nhận được.
- `office/FIELDS.md` liệt kê trường thật và luật ghép cuối cùng.
- Có `office/fixtures/sample-events.jsonl` (≥ 300 dòng, thật, đã ẩn thông tin nhạy cảm) và `office/fixtures/qa/` (STATE/BUGS/BLOCKERS mẫu) để chạy trang không cần Claude Code: `office.sh demo`.

---

## 3. GIAI ĐOẠN 2 — Văn phòng pixel-art có sự sống

### 3.1 Kiến trúc trang
- Một `<canvas>` chính (tỉ lệ pixel 1:3, vẽ ở độ phân giải logic 480×270 rồi phóng nét, `image-rendering: pixelated`), một lớp DOM phủ lên cho chữ/panel (chữ không vẽ trong canvas để sắc nét và chọn được).
- Vòng lặp `requestAnimationFrame`; mô phỏng tách khỏi render (fixed step 60 Hz).
- Module: `events.js` (đọc/ghép/máy trạng thái của GĐ1), `world.js` (bản đồ, pathfinding), `sprites.js` (nhân vật, đồ vật), `behaviors.js` (kịch bản hành vi), `ui.js` (panel, kanban, log). Có thể gộp vào một file HTML khi build, nhưng mã nguồn tách module trong `office/src/` và có script `office/build.sh` nối lại thành `index.html` (không dùng bundler ngoài).

### 3.2 Bản đồ (tilemap 30×17 ô, mỗi ô 16 px)
Vị trí cố định, có file `office/src/map.js` mô tả bằng ký tự. Bắt buộc có:
- **Bàn PM** ở giữa, có bảng trắng phía sau ghi vòng/bước.
- **Khu QA** (góc trái): 3 bàn `qa-mobile` (có điện thoại trên bàn, màn hình điện thoại sáng khi đang chụp màn hình), `qa-web` (màn hình rộng), `qa-e2e` (2 màn hình).
- **Khu Dev** (góc phải): bàn `dev` và `reviewer` cạnh nhau, giữa có khay giấy.
- **Khu hạ tầng** (dưới phải): bàn `devops` cạnh **tủ server** 3 đèn (xanh = healthy, vàng nhấp nháy = đang deploy, đỏ = smoke test fail/blocker server).
- **Bàn `release`** cạnh **cửa ra** và **thùng hàng** 📦.
- **Bàn `ba`** cạnh **kệ tài liệu**.
- **Bảng Kanban** trên tường trên cùng: 4 cột `open` · `fixing` · `retest` · `done`, mỗi bug là một thẻ nhỏ màu theo priority (urgent đỏ, high cam, medium vàng, low xám), hiện ID khi hover.
- **Pantry** (góc dưới trái): máy cà phê, bàn tròn 2 ghế, cây cảnh.
- **Cửa ra vào** bên dưới; đồng hồ treo tường chạy theo giờ thật.
- Vật cản (bàn, tủ, cây) có lớp collision; lối đi rộng ≥ 1 ô. Pathfinding A* trên lưới; nhân vật không xuyên nhau (tránh nhau bằng chờ 0.3 giây hoặc né một ô).

### 3.3 Nhân vật
- Sprite 16×24 px, 4 hướng × 4 khung đi bộ + 2 khung ngồi gõ + 1 khung ngủ + 1 khung cầm giấy, vẽ bằng mảng pixel trong `sprites.js` từ một **template chung** + bảng màu/phụ kiện theo vai:
  - PM: áo vest xanh đậm, cầm bảng kẹp. BA: áo nâu, kính. QA mobile: áo xanh ngọc, cầm điện thoại. QA web: áo tím. QA e2e: áo xám, kính lúp. Dev: hoodie xanh lá, tai nghe. Reviewer: áo đỏ đô, kính tròn. DevOps: áo cam, mũ cứng. Release: áo vàng, cầm hộp.
- Mỗi nhân vật có **tên tag** phía trên (DOM), **thanh thời gian** mảnh khi working, **bong bóng** (DOM) hiện icon tool + summary, tự ẩn sau 4 giây nếu không có sự kiện mới. Icon tool: 🔨 Bash · 📄 Read · ✏️ Write/Edit · 🔍 Grep/Glob · 📱 mobile-mcp · 🌐 playwright · 🧠 thinking · 📝 báo cáo · ❗ blocked · ❌ lỗi.
- Hoạt ảnh ngồi làm: tay gõ, màn hình bàn phát sáng nhấp nháy nhẹ; thinking: dấu "…" trên đầu; sleeping: "z z" bay lên; blocked: dấu ❗ nảy.

### 3.4 Kịch bản hành vi (behaviors) — ánh xạ sự kiện → hoạt ảnh
Mỗi hành vi là một chuỗi bước có thể bị ngắt bởi sự kiện mới quan trọng hơn (ưu tiên: blocked > reporting > assigned > working > idle). Thời lượng tối đa mỗi chuỗi 8 giây để không trễ so với thực tế; nếu sự kiện đến dồn dập thì gộp (ví dụ 3 phiếu giao việc trong 1 giây → PM đi một vòng qua 3 bàn).
| Sự kiện | Hoạt ảnh |
|---|---|
| `PreToolUse Agent` (giao việc) | PM cầm giấy đi tới bàn vai đó, đưa giấy (giấy bay từ tay PM sang tay agent), agent gật, PM quay về. Nếu agent đang ngồi làm việc khác (song song) → PM đặt giấy lên khay, không ngắt agent |
| Agent có tool event đầu tiên | agent ngồi xuống, màn hình sáng |
| Tool event liên tiếp | bong bóng đổi icon/summary; Bash lâu > 20 giây → hiện vòng xoay nhỏ |
| `SubagentStop` | agent đứng dậy, đi tới bàn PM, đưa giấy báo cáo; PM "đọc" 2 giây (bong bóng 📝) rồi agent về bàn → idle |
| `blocker_created` | agent đó đi tới bàn `dev` (hoặc `devops` nếu text có "server/deploy/build/emulator"), ❗ trên đầu, đứng đợi ở cạnh bàn cho đến `blocker_resolved` (nếu > 60 giây thì về bàn mình nhưng vẫn giữ ❗) |
| `blocker_resolved` | dev/devops đi tới bàn vai bị kẹt đưa 🔑, ❗ biến mất với hiệu ứng nhỏ |
| `bug_created` | tờ giấy dính màu priority bay theo đường cong từ bàn QA lên cột `open` của Kanban; âm "tách" nếu bật tiếng |
| `bug_status in_progress` | thẻ trượt sang `fixing`; dev gãi đầu 1 giây rồi gõ |
| `review REQUEST_CHANGES` | reviewer cầm giấy đỏ đi sang bàn dev đưa, dev cúi đầu 1 giây |
| `review APPROVE` | reviewer giơ ngón cái, giấy xanh bay sang khay devops |
| devops working với summary chứa deploy/build/docker/pm2/ssh | devops đi tới tủ server, đèn vàng nhấp nháy, quỳ "cắm dây"; khi tool `ok:false` → đèn đỏ 10 giây |
| `bug_status in_review` | thẻ sang `retest`, đèn tủ server xanh |
| `bug_status done` | thẻ sang `done` + confetti 1 giây tại bàn QA tương ứng |
| `bug_status reopened` | thẻ bay ngược về `open` với rung nhẹ |
| `step_changed` | bảng trắng sau PM lật trang, hiện "Vòng N · Bước X" |
| `STATUS: DONE` | tất cả đứng dậy vỗ tay 3 giây, release mang hộp ra cửa, pháo giấy |
| `STATUS: NEED_HUMAN` | đèn trần chuyển vàng, PM đứng ở cửa cầm biển "Cần người", banner đỏ trên cùng |
| idle > 20 giây | ngẫu nhiên: đi pantry rót cà phê (cầm ☕ về bàn), đứng nói chuyện với một vai idle khác ở pantry (bong bóng "…" luân phiên), vươn vai, nhìn đồng hồ |
| idle > 5 phút | ngủ gật tại bàn |

Nguyên tắc: hoạt ảnh **không được nói sai sự thật** — nhân vật chỉ đi tới bàn người khác khi có sự kiện tương ứng; khi không chắc (`inferred:true`) hiển thị tag mờ "(suy đoán)".

### 3.5 Lớp UI (DOM)
- **Header**: tên dự án, ENV_MODE, Vòng/Bước, số đang làm việc, đồng hồ, nút: tiếng (tắt mặc định), tốc độ hoạt ảnh (1×/2×), chế độ replay, chuyển dự án (GĐ3).
- **Panel phải** (có thể thu gọn): bảng STATE rút gọn (chỉ các dòng quan trọng), 4 ô đếm bug, danh sách blocker mở, nhật ký 100 dòng gần nhất có lọc theo vai.
- **Thanh dưới**: tiến độ vòng lặp dạng 9 bước (0 → 8) với bước hiện tại sáng; hover hiện thời điểm vào từng bước.
- **Click nhân vật** → panel chi tiết: trạng thái, việc đang nhận (desc + 400 ký tự đầu prompt), bắt đầu lúc, tool hiện tại, 20 tool gần nhất với thời gian, số lượt trong phiên, số bug đã tạo/đã fix (tùy vai).
- **Hover thẻ Kanban** → ID, tiêu đề, priority, assignee; click → mở `../bugs/BUG-xxx-*.md` tab mới (link tới file qua http.server).
- Toàn bộ chữ có dấu tiếng Việt; font pixel cho tiêu đề (tự vẽ hoặc font hệ thống monospace), font hệ thống cho nội dung.

### 3.6 Replay
- Nút Replay: tua lại toàn bộ `events.jsonl` từ đầu với tốc độ 10×/30×/60×, thanh kéo thời gian; dùng để xem lại phiên đã chạy hoặc để demo. Trạng thái file `qa/` trong replay lấy từ các sự kiện `source:"fs"` đã ghi lại (nên GĐ1 phải ghi cả sự kiện suy diễn vào `events.jsonl` với `ev:"fs:*"` để replay được).

### 3.7 Nghiệm thu Giai đoạn 2
- Chạy với `office.sh demo` (dữ liệu mẫu) và với phiên thật: mọi hành vi trong bảng 3.4 xuất hiện đúng lúc, không có nhân vật xuyên tường/xuyên nhau, không kẹt pathfinding (test 30 phút không có nhân vật đứng im với trạng thái "moving").
- 60 fps ổn định; mở 1 giờ không rò rỉ bộ nhớ (heap không tăng tuyến tính; giới hạn mảng sự kiện/log).
- Người chưa biết dự án nhìn 10 giây trả lời được 4 câu: ai đang làm gì, ai kẹt, vòng/bước nào, còn bao nhiêu bug nặng.
- Quay một GIF 20 giây có PM giao việc → QA làm → bug bay lên bảng → dev fix → devops deploy → retest done, để đưa vào README.

---

## 4. GIAI ĐOẠN 3 — Hoàn thiện & nhiều dự án

- **Nhiều dự án một trang**: `office.sh` ghi registry `~/.izi-team/offices.tsv` (đã có). Thêm chế độ `office.sh hub` chạy một server duy nhất (cổng 7700) phục vụ `hub.html` liệt kê dự án dạng tab; mỗi tab nhúng văn phòng của dự án đó qua `<iframe>` tới cổng riêng, hoặc tốt hơn: hub server đọc trực tiếp `qa/` của từng dự án (map `/p/<slug>/` → thư mục) để một trang vẽ nhiều văn phòng không cần iframe. Tab hiện badge số bug urgent và chấm đỏ khi NEED_HUMAN.
- **Thông báo**: tùy chọn Web Notification khi `NEED_HUMAN`, khi vòng kết thúc, khi bug urgent mới (xin quyền lần đầu, tắt mặc định).
- **Giao diện**: sáng/tối, tự co giãn theo cửa sổ (giữ tỉ lệ 16:9, letterbox), chế độ "màn hình lớn" ẩn panel để chiếu lên TV văn phòng.
- **Xuất**: nút "Xuất GIF 30 giây gần nhất" (ghi canvas bằng MediaRecorder → webm; GIF nếu làm được bằng mã thuần, không thư viện ngoài), nút "Chụp ảnh".
- **Âm thanh**: tiếng gõ phím nhẹ khi working, "tách" khi bug mới, "ting" khi done, báo động nhẹ khi NEED_HUMAN; tất cả tổng hợp bằng WebAudio (không file âm thanh), mặc định tắt, nhớ lựa chọn trong localStorage.
- **Độ bền**: trang tự kết nối lại khi server restart; hiển thị "mất kết nối" sau 10 giây không đọc được file; xử lý file events bị xoay (2.2).
- **Tài liệu**: cập nhật `skills/team-office/SKILL.md` (lệnh `demo`, `hub`, `replay`), README có GIF, `office/FIELDS.md`, `office/ARCHITECTURE.md` ngắn (≤ 1 trang) mô tả luồng dữ liệu và cách thêm hành vi mới.

### Nghiệm thu Giai đoạn 3
- 3 dự án chạy `/team` cùng lúc → hub hiện 3 tab, chuyển tab < 100 ms, mỗi tab đúng dữ liệu dự án đó.
- Tắt server một dự án → tab đó báo mất kết nối, các tab khác không ảnh hưởng; bật lại tự nối.
- `claude plugin validate .` pass; cài lại plugin từ GitHub và chạy `/team-office` trên máy sạch hoạt động không cần bước thủ công.

---

## 5. Bàn giao
- Mã nguồn trong `plugins/izi-team/office/src/`, bản build `office/index.html`, `office/hub.html`, fixtures và script demo.
- Cập nhật `hooks/hooks.json`, `scripts/log-event.sh`, `scripts/office.sh`, `skills/team-office/SKILL.md`.
- `office/FIELDS.md`, `office/ARCHITECTURE.md`, GIF demo trong `docs/`.
- Mỗi giai đoạn một commit riêng (hoặc PR riêng), message tiếng Việt mô tả rõ; không commit `qa/` của dự án thật hay bất kỳ thông tin server/tài khoản nào vào fixtures.
- Trước khi báo xong mỗi giai đoạn: tự chạy đủ tiêu chí nghiệm thu của giai đoạn đó và ghi kết quả (pass/fail từng dòng) vào mô tả commit/PR.
