#!/usr/bin/env bash
# Khởi động Playwright MCP cho team ảo — trình duyệt KHÔNG chiếm màn hình người dùng.
#   bash playwright-mcp.sh <web|e2e>
# Chế độ (biến IZI_BROWSER, hoặc nội dung file qa/.browser-mode của dự án; mặc định headless):
#   headless — trình duyệt chạy ẩn, mở 1 lần cho cả phiên, không có cửa sổ nào hiện lên.
#   watch    — nối vào MỘT Chrome dùng chung của dự án (scripts/browser.sh, cổng riêng theo dự án) mở nền không giành focus;
#              mỗi server có context riêng (--isolated) → agent web và agent e2e không giành tab nhau.
#              Chrome giữ nguyên tới khi /team kết thúc (browser.sh stop).
#   headed   — kiểu cũ: mỗi server tự mở 1 cửa sổ Chrome (vẫn mở 1 lần/phiên, không bật-tắt liên tục).
# Không in gì ra stdout trước khi exec (stdout là kênh MCP).
NAME="${1:-web}"
HERE="$(cd "$(dirname "$0")" && pwd)"
PROJ="${CLAUDE_PROJECT_DIR:-$PWD}"
MODE="${IZI_BROWSER:-}"
if [ -z "$MODE" ] && [ -f "$PROJ/qa/.browser-mode" ]; then MODE="$(tr -d ' \r\n' < "$PROJ/qa/.browser-mode")"; fi
MODE="${MODE:-headless}"
VIEW="${IZI_BROWSER_VIEWPORT:-1440x900}"
PORT="${IZI_BROWSER_PORT:-$(IZI_PROJECT_DIR="$PROJ" bash "$HERE/browser.sh" port 2>/dev/null)}"
PORT="${PORT:-9222}"
OUT="$PROJ/qa/.playwright/$NAME"
mkdir -p "$OUT" 2>/dev/null || OUT="${TMPDIR:-/tmp}/izi-playwright-$NAME"

COMMON=(--isolated --viewport-size "$VIEW" --output-dir "$OUT")
case "$MODE" in
  watch)
    IZI_BROWSER_PORT="$PORT" bash "$HERE/browser.sh" start >/dev/null 2>&1
    exec npx -y @playwright/mcp@latest --cdp-endpoint "http://127.0.0.1:$PORT" "${COMMON[@]}" ;;
  headed)
    exec npx -y @playwright/mcp@latest "${COMMON[@]}" ;;
  *)
    exec npx -y @playwright/mcp@latest --headless "${COMMON[@]}" ;;
esac
