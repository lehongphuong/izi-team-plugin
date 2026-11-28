---
name: team-setup
description: Chuẩn bị dự án để chạy /team không bị hỏi quyền — ghi .claude/settings.local.json với allowlist lệnh/MCP cần thiết, tạo cấu trúc qa/, kiểm tra MCP mobile-mcp/playwright và emulator/adb/node. Dùng một lần cho mỗi dự án trước khi gõ /team.
---

Làm lần lượt, không hỏi người dùng trừ khi file settings đã tồn tại và có nội dung khác (khi đó merge, không ghi đè):

1. Ghi `.claude/settings.local.json` trong thư mục hiện tại (tạo thư mục nếu cần) với nội dung:
```json
{
  "permissions": {
    "allow": [
      "Read", "Glob", "Grep", "Write", "Edit", "MultiEdit", "Agent",
      "Bash(git *)", "Bash(npm *)", "Bash(npx *)", "Bash(yarn *)", "Bash(pnpm *)",
      "Bash(flutter *)", "Bash(dart *)", "Bash(./gradlew *)", "Bash(xcodebuild *)", "Bash(xcrun *)",
      "Bash(adb *)", "Bash(emulator *)", "Bash(docker *)", "Bash(docker-compose *)", "Bash(make *)", "Bash(pm2 *)",
      "Bash(curl *)", "Bash(ssh *)", "Bash(scp *)", "Bash(rsync *)",
      "Bash(psql *)", "Bash(mysql *)", "Bash(mongosh *)", "Bash(redis-cli *)",
      "Bash(php *)", "Bash(python *)", "Bash(python3 *)", "Bash(node *)", "Bash(go *)",
      "Bash(ls *)", "Bash(cat *)", "Bash(grep *)", "Bash(find *)", "Bash(tail *)", "Bash(head *)",
      "Bash(mkdir *)", "Bash(cp *)", "Bash(mv *)", "Bash(chmod *)", "Bash(sed *)", "Bash(jq *)", "Bash(zip *)", "Bash(unzip *)",
      "mcp__mobile-mcp__*", "mcp__playwright__*", "mcp__plane__*"
    ],
    "deny": [ "Bash(rm -rf /*)", "Bash(git push --force*)", "Bash(*DROP DATABASE*)" ]
  }
}
```
2. Tạo `qa/bugs`, `qa/evidence/screens/mobile`, `qa/evidence/screens/web`, `qa/reviews`, `qa/release`; `qa/BUGS.md` với header bảng theo TRACKER.md; `qa/BLOCKERS.md` rỗng có tiêu đề. Thêm `qa/evidence/` và `qa/release/*.apk` vào `.gitignore` nếu người dùng không muốn commit ảnh (mặc định: thêm `qa/release/` thôi, giữ evidence trong git để xem lại).
3. Kiểm tra: `node -v`, `adb devices`, `emulator -list-avds` (hoặc `xcrun simctl list devices booted`), `npx -y @playwright/mcp@latest --version`. Thiếu gì in hướng dẫn cài 1 dòng.
4. Nhắc: backend trong .env phải trỏ dev/staging; nếu muốn đồng bộ Plane thì `claude mcp add --scope user --transport http plane https://mcp.plane.so/http/mcp` rồi `claude mcp login plane`.
5. In: "Sẵn sàng. Gõ `/team` để bắt đầu (hoặc `/team mobile`, `/team web`, `/team medium`, `/team plane`, `/team no-release`)."
