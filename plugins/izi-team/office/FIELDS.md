# Trường dữ liệu hook & luật ghép danh tính

> Trạng thái kiểm chứng: **chưa chạy được bước bắt buộc "chạy `/team` 5 phút với `IZI_OFFICE_RAW=1`"** trong phiên phát triển này
> (môi trường không cho chạy một phiên Claude Code phụ). Bảng dưới ghép từ (1) tài liệu hooks chính thức
> (code.claude.com/docs/en/hooks) và (2) log thật của dự án p142 ghi bằng hook v1 (chỉ có một phần trường).
> Cột "Đã thấy thật" ghi rõ nguồn. Việc cần làm khi có phiên thật: xem mục **Cách kiểm chứng** ở cuối và sửa bảng này.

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
Sự kiện suy diễn từ file (server ghi, `source:"fs"`): `fs:change {file, text, init?}`, `fs:bugmeta {bugs}`, `fs:review {id, verdict}`, `fs:release`.

## Luật ghép (cài trong `src/events.js`, phía trang web)

1. `PreToolUse Agent` **không có `aid`** (= phiên chính) → phiếu giao việc `{tuid, role = subagent_type bỏ tiền tố "izi-team:", desc, prompt, bg}`.
2. `PostToolUse Agent` → tìm phiếu theo `tuid` (v1 không có `tuid`: phiếu mở gần nhất cùng vai). Có `r_agentId` → **lưu `aid → vai`** ngay.
   Nền (`r_status` chứa async/launch/queued/background, hoặc `bg:true`, hoặc đến < 2 s sau Pre kèm agentId) → phiếu chuyển `running`, **không** kết thúc.
   Đồng bộ (`completed`) → kết thúc như SubagentStop; SubagentStop đến sau đó bị bỏ qua (không báo cáo 2 lần).
3. `SubagentStart` → vai = `agent_type` (bỏ tiền tố); nếu `aid` đã biết từ bước 2 thì dùng luôn; ghép phiếu gần nhất chưa ghép cùng vai, không có `agent_type` → phiếu gần nhất chưa ghép trong 5 s.
4. Sự kiện tool khác: `aid` (→ bảng aid, hoặc `atype`) → `tp` đã gắn với vai → `sid` đã gắn với vai → không `aid` và `sid` là phiên chính (hoặc chưa biết) → **PM** → còn lại → **guest** (nhân vật "Khách" mờ). Agent ngoài team (Explore, general-purpose…) cũng là guest.
5. `SubagentStop` → vai theo `aid`; không biết → theo `atype`; vẫn không → vai đang working lâu nhất có phiếu mở, gắn `inferred:true` (tag "(suy đoán)").
6. File `qa/`: bug mới → người tạo = `found_by` trong `bugs/BUG-xxx*.md` → vai QA vừa Edit `BUGS.md` (≤ 90 s) → theo `comp`. Đổi trạng thái bug → vai đã sửa `BUGS.md` trong 90 s; nhiều vai song song → vai đã sửa file của chính bug đó → vai theo quy trình nếu nằm trong số đó → còn mơ hồ thì ghi theo quy trình **kèm cờ suy đoán**.
   Nội dung có sẵn lúc server bắt đầu theo dõi (`init:true`) không sinh "bug mới".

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
