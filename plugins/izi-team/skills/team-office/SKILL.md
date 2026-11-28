---
name: team-office
description: Mở "văn phòng" pixel-art theo dõi team ảo izi-team — nhân vật PM, BA, QA, Designer, Dev, Reviewer, DevOps, Release đi lại/làm việc theo đúng sự kiện thật của Claude Code (tool đang dùng, giao việc, nộp báo cáo, blocker, bug lên Kanban, deploy), kèm vòng/bước và số bug. Dùng khi người dùng muốn xem team đang chạy tới đâu, xem lại phiên (replay), xem demo, hoặc gõ /team-office.
---

Chạy `bash "$CLAUDE_PLUGIN_ROOT/scripts/office.sh" <lệnh>` trong thư mục dự án (nơi có `qa/`). Mặc định `<lệnh>` là `start`.
Nếu `$CLAUDE_PLUGIN_ROOT` trống, tìm script bằng `find ~/.claude/plugins -name office.sh -path '*izi-team*'` và chạy file đó.

| Tham số | Việc |
|---|---|
| (trống) / `start` | bật văn phòng cho dự án hiện tại (cổng riêng từ 7777), in link |
| `stop` / `status` | tắt / kiểm tra |
| `replay` | mở trang ở chế độ tua lại toàn bộ `qa/office/events.jsonl` (10×/30×/60×, thanh kéo thời gian) |
| `demo` | văn phòng với dữ liệu mẫu (không cần Claude Code, cổng 7790, lặp vòng); `demo stop` để tắt |
| `hub` | một trang (cổng 7700) gom mọi dự án đang có văn phòng thành tab, badge số bug urgent, chấm đỏ khi NEED_HUMAN; `hub stop` |
| `list` / `lobby` | liệt kê các văn phòng / trang link tổng hợp |

In đúng link script trả về và 1 dòng: "Trang đọc sự kiện hook + qa/STATE.md, BUGS.md, BLOCKERS.md theo thời gian thực; click nhân vật để xem chi tiết, 💾 xuất GIF 30 giây gần nhất; tắt: `/team-office stop`."
Ghi log raw để gỡ lỗi luật ghép: `touch qa/office/.raw` (xóa file để tắt).
