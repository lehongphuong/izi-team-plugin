# Kiến trúc văn phòng (office v2)

```
Claude Code ──hook──▶ scripts/log-event.sh ──append──▶ qa/office/events.jsonl ◀──append── server.py (watcher 2 s: fs:*)
                      (bash ~5 ms, python chạy nền)                 │                     ▲ đọc qa/STATE|BUGS|BLOCKERS|FEATURES.md,
                                                                    │ GET api/events?off=N │ bugs/*.md, reviews/, release/
                                                                    ▼
                         trang (index.html) = events.js ─action─▶ behaviors.js ─▶ render.js (canvas 480×272)
                                              │ (máy trạng thái)                   ui.js (DOM: tên, bong bóng, panel)
```

- **Một luồng sự kiện duy nhất**: hook ghi sự kiện Claude Code; server ghi nội dung file `qa/` khi đổi (`fs:change`). Trang suy diễn mọi thứ
  (bug mới, đổi trạng thái, blocker, bước, tính năng/đợt build) từ luồng này → live và replay dùng chung mã, replay chỉ là đọc lại file từ đầu.
- **Hook** không bao giờ chặn: không in stdout, luôn `exit 0`, python tách nền. Ghép danh tính làm ở trang (`events.js`) để sửa luật không cần đổi hook.
- **Server** (`server.py`, stdlib): phục vụ `qa/`, `index.html` mới nhất của plugin, API đọc theo offset, POST `api/export` lưu ảnh/GIF vào `qa/office/exports/`,
  chế độ `--hub` (map `/p/<slug>/` → `qa/` từng dự án theo `~/.izi-team/offices.tsv`) và `--demo` (phát lại fixtures).
- **Mô phỏng** 60 Hz cố định, tách khỏi render (`main.js`). Nền tĩnh vẽ một lần vào canvas phụ; sprite nhân vật tạo từ template pixel và cache.

## Mã nguồn (`office/src/`, nối bằng `office/build.sh` → `index.html`)

| File | Vai trò |
|---|---|
| `map.js` | bản đồ ký tự 30×17, ghế/chỗ đứng từng vai, vị trí Kanban/đồng hồ |
| `events.js` | Engine: ghép danh tính, máy trạng thái vai, parser STATE/BUGS/BLOCKERS/FEATURES (`parseFeatures`, `parseWave`), phát *action* |
| `world.js` | A*, giữ chỗ ô (không xuyên nhau) |
| `sprites.js` | template pixel 16×24 + bảng màu/phụ kiện theo vai; đồ đạc |
| `behaviors.js` | Actor + script (chuỗi bước) + Director ánh xạ action → hoạt ảnh, ưu tiên blocked > report > dispatch > work > idle |
| `render.js` | vẽ canvas, hiệu ứng (giấy bay, thẻ bug, confetti), Kanban (bug: OPEN/FIX/TEST/DONE; dự án mới — `featMode`: TODO/DEV/REVIEW/MERGED) |
| `ui.js`, `main.js`, `audio.js`, `gif.js` | DOM, nạp dữ liệu/replay/vòng lặp, âm thanh WebAudio, mã hoá GIF |

## Lượt song song cùng vai (nhân vật phụ)

`events.js` có `SLOTS` (`dev` → `dev#2..#5`, `qa-mobile#2`, `qa-web#2`, `reviewer#2`). Mỗi nhân vật phụ là một "vai" đầy đủ trong `engine.roles` (máy trạng thái, tool, báo cáo riêng). Lượt mới của vai được `slotFor()` đặt vào nhân vật chính nếu rảnh, không thì nhân vật phụ rảnh đầu tiên, hết chỗ thì dồn vào nhân vật chính. Phiếu giao việc (`ticket.role`) và `aidRole` lưu id nhân vật (`dev#3`), nên tool/báo cáo của agent nào về đúng người đó; so khớp vai dùng `base()` (`dev#3` → `dev`). `runningOf(role)` = tổng lượt đang chạy của vai. Nhân vật phụ ẩn khi rảnh: có lượt → đi từ cửa vào ghế (`Director.presence`), nộp báo cáo xong → ra cửa rồi ẩn. Ghế phụ trong `map.js` (`qa-*#2` ở QA LAB, `dev#2..5` + `reviewer#2` ở bàn dài DEV 2).

## Thêm một hành vi mới

1. Trong `events.js`, tại chỗ phát hiện sự kiện, gọi `this.act('ten_moi', {role, ...})` (và `this.addLog(...)` nếu muốn hiện ở nhật ký).
2. Trong `behaviors.js` → `Director.prototype.onAction`, thêm `case 'ten_moi':` dựng script bằng `run(actor, [ {go:[x,y]}, {face:'up'}, {wait:1, pose:'stand'}, {fn: (me) => fx.paper(...)}, {go: actor.home, face: actor.homeFace} ], 'ten', P.help)`.
   Chỉ cho nhân vật đi tới chỗ người khác khi có sự kiện thật; script nên ≤ 8 s.
3. Cần đồ vật/hiệu ứng mới: thêm vào `render.js` (`fx()` hoặc `draw`). Chạy `office/build.sh`, `node office/test/engine.test.js`, rồi `office.sh demo` để xem.
