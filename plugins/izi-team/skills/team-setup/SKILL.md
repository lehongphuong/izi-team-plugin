---
name: team-setup
description: Chuẩn bị dự án để chạy /team không bị hỏi quyền — ghi .claude/settings.local.json với allowlist lệnh/MCP cần thiết, tạo cấu trúc qa/, kiểm tra MCP mobile-mcp/playwright và emulator/adb/node. Dùng một lần cho mỗi dự án trước khi gõ /team.
---

Làm lần lượt, không hỏi người dùng trừ khi file settings đã tồn tại và có nội dung khác (khi đó merge, không ghi đè):

1. Ghi `.claude/settings.local.json` trong thư mục hiện tại (tạo thư mục nếu cần) với nội dung:
```json
{
  "autoCompactWindow": 200000,
  "permissions": {
    "allow": [
      "Read", "Glob", "Grep", "Write", "Edit", "MultiEdit", "Agent", "WebFetch", "WebSearch",
      "Bash(git *)", "Bash(npm *)", "Bash(npx *)", "Bash(yarn *)", "Bash(pnpm *)",
      "Bash(flutter *)", "Bash(dart *)", "Bash(./gradlew *)", "Bash(xcodebuild *)", "Bash(xcrun *)",
      "Bash(adb *)", "Bash(emulator *)", "Bash(avdmanager *)", "Bash(sdkmanager --list*)", "Bash(docker *)", "Bash(docker-compose *)", "Bash(make *)", "Bash(pm2 *)",
      "Bash(curl *)", "Bash(ssh *)", "Bash(scp *)", "Bash(rsync *)",
      "Bash(psql *)", "Bash(mysql *)", "Bash(mongosh *)", "Bash(redis-cli *)",
      "Bash(php *)", "Bash(python *)", "Bash(python3 *)", "Bash(node *)", "Bash(go *)",
      "Bash(ls *)", "Bash(cat *)", "Bash(grep *)", "Bash(find *)", "Bash(tail *)", "Bash(head *)",
      "Bash(mkdir *)", "Bash(cp *)", "Bash(mv *)", "Bash(chmod *)", "Bash(sed *)", "Bash(jq *)", "Bash(zip *)", "Bash(unzip *)",
      "Bash(fvm *)", "Bash(pod *)", "Bash(fastlane *)", "Bash(bundle exec fastlane *)", "Bash(firebase *)", "Bash(flutterfire *)", "Bash(keytool *)", "Bash(gh repo view *)", "Bash(composer *)", "Bash(pip *)", "Bash(pip3 *)", "Bash(nest *)", "Bash(bash qa/auto/*)", "Bash(bash qa/bin/*)", "Bash(./scripts/*)", "Bash(bash scripts/*)",
      "Bash(git push *)", "Bash(git push origin *)", "Bash(git merge *)", "Bash(git worktree *)",
      "Bash(./scripts/deploy.sh *)", "Bash(bash scripts/deploy.sh *)", "Bash(./deploy.sh *)", "Bash(bash deploy.sh *)",
      "mcp__plugin_izi-team_mobile-mcp__*", "mcp__plugin_izi-team_playwright__*", "mcp__plugin_izi-team_e2e-playwright__*",
      "mcp__mobile-mcp__*", "mcp__playwright__*", "mcp__plane__*", "mcp__claude-in-chrome__*"
    ],
    "deny": [ "Bash(rm -rf /*)", "Bash(git push --force*)", "Bash(*DROP DATABASE*)" ]
  }
}
```
   `autoCompactWindow: 200000` — phiên điều phối `/team` tự nén ngữ cảnh ở ~200K token thay vì để phình tới gần 1M (đọc lại ngữ cảnh là khoản tốn nhất của phiên dài; trạng thái nằm trong `qa/STATE.md` nên nén không mất gì). Áp dụng cho mọi phiên Claude Code mở trong dự án này; muốn giá trị khác thì sửa số (tối thiểu 100000) hoặc gõ `/autocompact <số>` trong phiên. File đã có sẵn mà chưa có khóa này → thêm vào khi merge.
   Ghi xong đọc lại file (`jq -e '.autoCompactWindow' .claude/settings.local.json`): có khoá → in `autoCompactWindow: 200000 ✓`; thiếu (merge sót) → thêm lại rồi kiểm lần nữa.
   Rule hẹp cho push/merge/worktree/deploy: chế độ auto của Claude Code bỏ các rule rộng chạy được mã tuỳ ý (`Bash(*)`, `Bash(python*)`, đường dẫn/script có wildcard như `Bash(./scripts/*)`, lệnh run của package manager, `Agent`) nhưng giữ rule hẹp, nên các dòng `git push`/`git merge`/`git worktree`/`deploy.sh` vẫn có hiệu lực cả khi rule rộng như `Bash(git *)` bị bỏ. Nếu vẫn bị chặn push/deploy, `/team` sẽ hỏi quyền deploy một lần ở Bước 0.
   Luật `autoMode` (bộ phân loại của chế độ auto) chỉ được đọc từ `~/.claude/settings.json`, managed settings hoặc cờ `--settings`, KHÔNG đọc từ `.claude/settings*.json` của dự án → không tự ghi. In sẵn đoạn mẫu dưới để người dùng tự gộp vào khoá `autoMode` trong `~/.claude/settings.json` nếu muốn devops tự push nhánh deploy và chạy script deploy lên server dev/staging (điền host đọc được từ script deploy/`.env`, không rõ thì để nguyên `<…>`; mỗi mục là câu mô tả, không phải pattern; luôn giữ `"$defaults"` để không mất luật gốc). Deploy production vẫn bị chặn mặc định — `release` cần người dùng nói rõ. Thêm xong kiểm bằng `claude auto-mode config` (góp ý: `claude auto-mode critique`).
```json
{
  "autoMode": {
    "environment": [
      "$defaults",
      "CI/CD deploy targets: dev/staging servers of my projects (<dev-host>, <staging-host>), deployed by each project's own scripts/deploy.sh or deploy.sh. These are test environments, not production"
    ],
    "allow": [
      "$defaults",
      "Pushing a deploy branch (e.g. develop, staging, deploy/dev) to the working repo's own configured remote is allowed: those branches only deploy to dev/staging",
      "Running the project's own deploy script (./scripts/deploy.sh, ./deploy.sh) against dev/staging servers is allowed: they are test environments, not production"
    ]
  }
}
```
2. Tạo `qa/bugs`, `qa/evidence/screens/mobile`, `qa/evidence/screens/web`, `qa/reviews`, `qa/retest`, `qa/release`; `qa/BUGS.md` với header bảng theo TRACKER.md; `qa/BLOCKERS.md` rỗng có tiêu đề. Thêm vào `.gitignore` (mặc định): `qa/bin/` (chép lại từ plugin mỗi lần /team), `qa/office/` (log văn phòng), `qa/release/`, `qa/builds/` (APK/IPA build ra), `qa/.playwright/`, `qa/.ids/`, `qa/backups/`, `qa/cleanup/deleted-*`, `qa/.capacity`, `qa/.devices`, `qa/.browser-port`, `qa/runs/*/evidence.tar.gz` (ảnh bug đã đóng — chỉ giữ ở máy), `qa/runs/*/cleanup/deleted-*`, `qa/auto/web/test-results/`, `qa/evidence/` (ảnh chụp/bằng chứng — nặng, chỉ giữ ở máy), `test-results/`, `playwright-report/` (kết quả Playwright ở gốc repo), `.izi-wt/` (worktree tạm của dev/devops), `qa/.agents/`, `qa/.pm-sessions`, `qa/.devices-released`, `qa/.device-mode` (máy ảo: dấu đã tắt sau đợt / `headless` nếu muốn chạy ẩn), `qa/.pm-guard-off` (sổ của hook `pm-guard` — chặn điều phối tự build/sửa code/thao tác máy ảo khi `/team` chạy; tắt bằng `touch qa/.pm-guard-off`). `qa/bin/archive.sh` cũng tự thêm các dòng còn thiếu cho dự án đã setup bằng bản cũ. Giữ trong git: tài liệu ở gốc `qa/`, `qa/bugs/`, `qa/auto/`, `qa/design/` và `qa/runs/` (phần chữ). Repo đã lỡ commit ảnh → `git rm -r --cached qa/evidence` một lần. Repo đã lỡ commit `qa/bin/` hoặc `qa/office/` → `git rm -r --cached qa/bin qa/office` một lần.
   Tạo `qa/auto/` rỗng (QA sẽ điền ở vòng 1). Trình duyệt: mặc định chạy ẩn (không tạo file gì). Người dùng muốn nhìn trình duyệt trong lúc team test → ghi `watch` vào `qa/.browser-mode` (một Chrome dùng chung mở nền, mỗi agent một cửa sổ riêng, tắt khi /team xong) rồi khởi động lại phiên Claude Code.
3. Kiểm tra: `node -v`, `adb devices`, `emulator -list-avds` (hoặc `xcrun simctl list devices booted`), `bash "$CLAUDE_PLUGIN_ROOT/scripts/device.sh" plan` (tên AVD/simulator + cổng riêng của dự án này, ảnh hệ thống sẽ dùng) và `… device.sh list` (máy ảo đang bật + dự án nào giữ). Người dùng đã có AVD/simulator riêng cho dự án này và muốn dùng tiếp → `device.sh adopt android <avd>` / `adopt ios <udid>`; không thì `/team` tự tạo `izi-<dự án>-…` lần đầu (cần một system image Android đã cài, vài GB đĩa). `npx -y @playwright/mcp@latest --version`, Google Chrome đã cài (Playwright dùng channel chrome, không cần tải thêm trình duyệt). Thiếu gì in hướng dẫn cài 1 dòng.
   Kiểm MCP: trong `/mcp` phải thấy `plugin:izi-team:playwright` và `plugin:izi-team:e2e-playwright` ở trạng thái connected.
4. Nhắc: backend trong .env phải trỏ dev/staging; nếu muốn đồng bộ Plane thì `claude mcp add --scope user --transport http plane https://mcp.plane.so/http/mcp` rồi `claude mcp login plane`.
5. In: "Sẵn sàng. Gõ `/team` để test–fix dự án có sẵn (hoặc `/team mobile`, `/team web`, `/team quick`, `/team all`, `/team plane`, `/team no-release`, `/team watch`), hoặc `/team-build <yêu cầu>` để làm dự án mới từ yêu cầu (có base source thì team đọc base, chưa có thì hỏi stack rồi dựng khung)."
