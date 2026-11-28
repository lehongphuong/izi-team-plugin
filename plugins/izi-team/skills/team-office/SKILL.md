---
name: team-office
description: Mở "văn phòng" theo dõi team ảo izi-team — trang web hoạt hình hiển thị từng vai (PM, BA, QA, Dev, Reviewer, DevOps, Release) đang làm gì, vòng/bước hiện tại và số bug. Dùng khi người dùng muốn xem team đang chạy tới đâu, hoặc gõ /team-office.
---

Chạy `bash "$CLAUDE_PLUGIN_ROOT/scripts/office.sh" start` trong thư mục dự án (nơi có thư mục `qa/`). In đúng link trang trả về và 1 dòng: "Trang tự cập nhật mỗi 2 giây từ qa/office/events.jsonl, qa/STATE.md và qa/BUGS.md; để tắt: `office.sh stop`."
Nếu biến `$CLAUDE_PLUGIN_ROOT` trống, tìm file `scripts/office.sh` trong thư mục cache plugin (`~/.claude/plugins/`) bằng `find ~/.claude/plugins -name office.sh -path '*izi-team*'` và chạy file đó.
Tham số `stop` / `status` / `list` / `lobby` → chuyển thẳng cho script. `list` liệt kê mọi dự án đang có văn phòng (mỗi dự án một cổng, tự chọn từ 7777 trở lên); `lobby` mở một trang tổng hợp link tới tất cả.
