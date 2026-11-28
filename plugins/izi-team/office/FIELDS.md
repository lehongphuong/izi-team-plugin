# Trường dữ liệu hook & luật ghép danh tính

> Kiểm chứng trên phiên `/team` thật (dự án p142, 2026-11-28, ~40 sub agent): xem mục **Phát hiện từ dữ liệu thật**.
> Bảng trường bên dưới ghép từ tài liệu hooks chính thức + log thật.

## Phát hiện từ dữ liệu thật (quan trọng)

1. **Nhiều phiên Claude cùng một dự án ghi chung `events.jsonl`** (vd. một tab khác đang restyle UI bằng `general-purpose`).
   Bản đầu coi phiên gặp đầu tiên là "PM" → toàn bộ lệnh giao việc của `/team` thật bị coi là "Khách". → Nay phân loại theo phiên:
   phiên đã giao việc cho `izi-team:*` là phiên team; phiên khác bị bỏ qua.
2. **Dev chạy trong git worktree** (`meta.json`: `spawnedWithWorktree: true`, cwd = `<dự án>/.claude/worktrees/agent-<id>`) → hook tìm `qa/` theo cwd
   không thấy → mất cả SubagentStart/Stop/tool của dev. → Hook nay tìm theo `CLAUDE_PROJECT_DIR` rồi đi ngược lên thư mục cha.
3. **Cấu hình hook được nạp lúc mở phiên**: phiên mở trước khi cập nhật plugin vẫn dùng matcher cũ (`Agent`) dù script đã mới → không có sự kiện tool nào.
4. **`SubagentStop` không phải lúc nào cũng là kết thúc**: thấy `SubagentStop` rồi `SubagentStart` lại cùng `agent_id` trong cùng mili giây (agent nền dừng lượt rồi chạy tiếp).
   Chỉ `finished: true` trong `meta.json` của transcript mới là kết thúc hẳn.
5. **Nguồn chắc chắn nhất: transcript của Claude Code** — `~/.claude/projects/<đường-dẫn-dự-án đổi ký tự lạ thành ->/<session_id>/subagents/`:
   `agent-<id>.meta.json` = `{agentType, description, toolUseId (= tool_use_id của lệnh Agent), worktreePath, spawnedWithWorktree, finished?}`
   (`finished` vắng mặt khi đang chạy) và `agent-<id>.jsonl` (mỗi dòng có `timestamp`, `cwd`, `agentId`, `message.content[]` với `tool_use {id,name,input}` / `tool_result {tool_use_id,is_error}`).
   Transcript phiên chính: `<session_id>.jsonl` cùng cấu trúc. Server đọc các file này (`Transcripts` trong `server.py`) và ghi
   `tx:agent` (bắt đầu/kết thúc) + `PreToolUse/PostToolUse` (`source:"tx"`) — đúng cả khi hook hỏng/thiếu. Trang khử trùng hook ↔ transcript theo `tool_use_id`.
6. Đối chiếu với Agent map của Claude Code sau khi sửa: thời lượng từng lượt khớp tới giây (QA e2e vòng 1 34p42s ↔ 34m40s, Build mobile 4p14s ↔ 4m14s,
   Dev fix BUG-040 5p25s ↔ 5m25s, Review BUG-040 1p48s ↔ 1m48s…), tập agent đang chạy trên trang = tập `meta.json` chưa `finished`.

Chưa kiểm chứng (cần một phiên mở SAU khi cập nhật plugin): `PreToolUse` bên trong sub agent có `agent_id` hay không. Không ảnh hưởng nữa vì transcript đã có đủ.

## Trường đầu vào hook (stdin JSON)

| Sự kiện | Trường dùng | Đã thấy thật (p142, hook v1) | Theo tài liệu |
|---|---|---|---|
| chung | `session_id`, `transcript_path`, `cwd`, `hook_event_name` | `hook_event_name` | có |
| chung, **bên trong sub agent** | `agent_id`, `agent_type` | — (v1 không bắt tool trong sub agent) | "agent_id: ID của sub agent mà hook đang chạy trong đó"; "agent_type: có khi hook chạy trong sub agent" |
| `PreToolUse` | `tool_name`, `tool_input`, `tool_use_id` | `tool_input.subagent_type` = `"izi-team:qa-web"` (có tiền tố plugin), `description`, `prompt` | có |
| `PostToolUse` | `tool_response`, `tool_use_id`, `duration_ms` (tùy chọn) | Agent chạy nền: `tool_response.agentId` có giá trị, Post đến **cùng giây** với Pre | Agent nền: `status: "async_launched"`, `agentId`, `outputFile`…; đồng bộ: `status: "completed"`. Lời gọi lỗi: `tool_response` là **chuỗi** lỗi |
| `PostToolUseFailure` | như PostToolUse | — | đăng ký thử; `claude plugin validate` chấp nhận |
| `SubagentStart` | `agent_id`, `agent_type` | `agent_type = "izi-team:qa-mobile"`, `agent_id = "a0074698d3813dc6b"` (17 ký tự) | có |
| `SubagentStop` | `agent_id`, `agent_type`, `agent_transcript_path`, `last_assistant_message` | **bản ghi đầu chỉ có `agent_id`, `agent_type` rỗng** | có đủ 4 trường |
| `Stop` | `stop_hook_active`, `last_assistant_message` | — | có |
| `UserPromptSubmit` | `prompt` (không ghi) | — | có |
| `SessionStart` | `source` (startup/resume/clear/compact) | — | có |

Quan sát thật quan trọng (p142): thứ tự `PreToolUse Agent` → `PostToolUse Agent` (cùng giây, có `agentId`) → `SubagentStart` (cùng `agent_id`).
Đây chính là lỗi "xong ngay lập tức" của bản cũ, và cũng cho ta **đường ghép chắc chắn nhất**: `tool_response.agentId` của PostToolUse ↔ `agent_id` của SubagentStart/Stop.

## Sự kiện v2 ghi ra `qa/office/events.jsonl`

`v, ts (giây, 3 số lẻ), ev, sid, tp` luôn có; tùy sự kiện: `aid, atype, tuid, atp, src, tool, sub, desc, bg, prompt (≤400), summary (≤80), ok, err, dur, r_agentId, r_status, r_text, msg (≤600, báo cáo cuối của sub agent), raw`.
Sự kiện suy diễn từ file (server ghi, `source:"fs"`): `fs:change {file, text, init?}`, `fs:bugmeta {bugs}`, `fs:review {id, verdict}` (id là `BUG-xxx` hoặc `FEAT-xxx`), `fs:release`.
`fs:change` có cho `STATE.md`, `BUGS.md`, `BLOCKERS.md`, `FEATURES.md` (dự án mới — `/team-build`).

## Luật ghép (cài trong `src/events.js`, phía trang web)

1. `PreToolUse Agent` **không có `aid`** (= phiên chính) → phiếu giao việc `{tuid, role = subagent_type bỏ tiền tố "izi-team:", desc, prompt, bg}`.
2. `PostToolUse Agent` → tìm phiếu theo `tuid` (v1 không có `tuid`: phiếu mở gần nhất cùng vai). Có `r_agentId` → **lưu `aid → vai`** ngay.
   Nền (`r_status` chứa async/launch/queued/background, hoặc `bg:true`, hoặc đến < 2 s sau Pre kèm agentId) → phiếu chuyển `running`, **không** kết thúc.
   Đồng bộ (`completed`) → kết thúc như SubagentStop; SubagentStop đến sau đó bị bỏ qua (không báo cáo 2 lần).
3. `SubagentStart` → vai = `agent_type` (bỏ tiền tố); nếu `aid` đã biết từ bước 2 thì dùng luôn; ghép phiếu gần nhất chưa ghép cùng vai, không có `agent_type` → phiếu gần nhất chưa ghép trong 5 s.
4. Sự kiện tool khác: `aid` (→ bảng aid, hoặc `atype`) → không `aid` và phiên là phiên team → **PM**; phiên chưa phân loại mà chạm `qa/STATE|BUGS|BLOCKERS.md` → phiên team.
   Phiên khác → bỏ qua. Agent ngoài team do phiên team gọi (Explore, general-purpose…) → **guest** ("Khách").
5. `SubagentStop` → vai theo `aid`; không biết → theo `atype`; vẫn không: nếu đã có transcript → bỏ qua (aid lạ là của phiên khác), chưa có → vai có lượt mở lâu nhất, gắn `inferred:true`.
   Tool mới của agent sau `SubagentStop` → mở lại lượt đó. `tx:agent finished` → đóng hẳn.
5b. Một vai có thể chạy **nhiều lượt song song** (vd. 2 reviewer, 2 dev): `role.active[]`; vai chỉ về nghỉ khi mọi lượt đã xong.
5c. Có transcript mà phiếu giao việc không ghép được agent nào sau 3 phút → phiếu ma (log v1 thiếu tool_use_id), bỏ.
6. File `qa/`: bug mới → người tạo = `found_by` trong `bugs/BUG-xxx*.md` → vai QA vừa Edit `BUGS.md` (≤ 90 s) → theo `comp`. Đổi trạng thái bug → vai đã sửa `BUGS.md` trong 90 s; nhiều vai song song → vai đã sửa file của chính bug đó → vai theo quy trình nếu nằm trong số đó → còn mơ hồ thì ghi theo quy trình **kèm cờ suy đoán**.
   Nội dung có sẵn lúc server bắt đầu theo dõi (`init:true`) không sinh "bug mới".
7. `FEATURES.md` (bảng `| ID | Pri | Wave | Comp | Status | Title | Depends | Assignee |`, cột ghép theo tên header, bỏ `*`/backtick) → `fs.features`. Đổi `Status` → action `feat_status {id, from, to, by, title}`;
   `by` = vai vừa sửa `FEATURES.md`/file FEAT trong 90 s, không có thì theo quy trình (`in_progress|in_review|blocked` → dev, `approved` → reviewer, `merged` → devops, `dropped` → pm, `todo` → ba). Lần đầu có bảng (không phải `init`) → nhật ký "chia n tính năng".
8. Khóa STATE cho build: `GIAI ĐOẠN` (`phase`), `BASE`, `STACK`, `Đợt build` (`waveOf`, KHÔNG lẫn vào khóa `Đợt` của test vì khóa cần dấu `:` ngay sau), `BUILD_STRICT`; mục `## Đợt hiện tại` (đợt `B<n>` đầu tiên → `st.wave`) và `## Tính năng chờ`.
   `engine.building()` = `phase` chứa BUILD; không có `phase` → có tính năng mà chưa có bug. Khi building: Kanban đổi cột TODO/DEV/REVIEW/MERGED (thẻ tính năng, màu theo Pri), chip trên đầu `Đợt B<n>/<tổng>`, panel TÍNH NĂNG hiện.

## Cách kiểm chứng (làm khi có phiên `/team` thật)

```bash
touch qa/office/.raw            # hoặc export IZI_OFFICE_RAW=1 trước khi mở claude
# chạy /team ~5 phút, rồi:
rm qa/office/.raw
python3 - <<'PY'
import json, collections
keys = collections.defaultdict(set)
for l in open("qa/office/events.jsonl"):
    e = json.loads(l); r = e.get("raw")
    if r: keys[(e["ev"], "sub" if r.get("agent_id") else "main")] |= set(r)
for k, v in sorted(keys.items()): print(k, sorted(v))
PY
```
Cần xác nhận: (a) `PreToolUse` bên trong sub agent có `agent_id`; (b) `transcript_path` bên trong sub agent là của phiên chính hay `…/subagents/agent-<id>.jsonl`;
(c) `SubagentStop` có `agent_type`; (d) `PostToolUse Agent` nền có `status: async_launched`. Nếu (a) sai, luật 4 rơi về `tp`/`sid` — sửa bảng trên và `ownerOf()`.
