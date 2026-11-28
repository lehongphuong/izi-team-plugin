#!/usr/bin/env bash
# browser.sh start|stop|status|port — MỘT Chrome dùng chung cho cả team ảo CỦA MỘT DỰ ÁN (chế độ watch).
# Mở nền, không đưa lên trước, không giành bàn phím/chuột. Agent mở tab/context riêng trong Chrome này,
# xong việc chỉ đóng tab của mình; Chrome chỉ tắt khi /team kết thúc (Bước 8) hoặc người dùng gõ stop.
# Mỗi dự án một cổng riêng (9230–9399, cố định theo đường dẫn dự án) → dự án A xong gọi stop không tắt
# Chrome của dự án B. Hồ sơ trình duyệt riêng ở ~/.izi-team/browser-<cổng> (không đụng Chrome cá nhân).
# Biến: IZI_BROWSER_PORT (ép cổng), IZI_PROJECT_DIR (gốc dự án; mặc định gốc git / thư mục hiện tại).
proj_dir() {
  if [ -n "${IZI_PROJECT_DIR:-}" ]; then (cd "$IZI_PROJECT_DIR" 2>/dev/null && pwd -P) && return; fi
  local c; c=$(git rev-parse --path-format=absolute --git-common-dir 2>/dev/null) && [ -n "$c" ] && { (cd "$(dirname "$c")" && pwd -P); return; }
  pwd -P
}
PORT="${IZI_BROWSER_PORT:-$(( 9230 + $(printf '%s' "$(proj_dir)" | cksum | awk '{print $1}') % 170 ))}"
PROFILE="$HOME/.izi-team/browser-$PORT"
SIZE="${IZI_BROWSER_VIEWPORT:-1440x900}"; SIZE="${SIZE/x/,}"

up(){ curl -s -m 1 "http://127.0.0.1:$PORT/json/version" >/dev/null 2>&1; }

find_chrome(){
  for c in "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
           "/Applications/Chromium.app/Contents/MacOS/Chromium" \
           "$(command -v google-chrome 2>/dev/null)" "$(command -v google-chrome-stable 2>/dev/null)" \
           "$(command -v chromium 2>/dev/null)" "$(command -v chromium-browser 2>/dev/null)"; do
    [ -n "$c" ] && [ -x "$c" ] && { echo "$c"; return 0; }
  done
  return 1
}

case "${1:-status}" in
  start)
    QD="$(proj_dir)/qa"; [ -d "$QD" ] && echo "$PORT" > "$QD/.browser-port"   # script của agent đọc cổng ở đây
    if up; then echo "browser: đã chạy sẵn ở cổng $PORT"; exit 0; fi
    mkdir -p "$PROFILE"
    ARGS=(--remote-debugging-port="$PORT" --user-data-dir="$PROFILE" --no-first-run --no-default-browser-check
          --disable-features=Translate --window-size="$SIZE" about:blank)
    if [ "$(uname)" = Darwin ] && [ -d "/Applications/Google Chrome.app" ]; then
      open -g -na "Google Chrome" --args "${ARGS[@]}"        # -g: mở nền, không lấy focus
    else
      C="$(find_chrome)" || { echo "browser: không tìm thấy Chrome/Chromium"; exit 1; }
      nohup "$C" "${ARGS[@]}" >/dev/null 2>&1 &
    fi
    for _ in $(seq 1 30); do up && { echo "browser: sẵn sàng http://127.0.0.1:$PORT (hồ sơ $PROFILE)"; exit 0; }; sleep 0.3; done
    echo "browser: Chrome không mở được cổng $PORT"; exit 1 ;;
  stop)
    pkill -f -- "--remote-debugging-port=$PORT" 2>/dev/null && echo "browser: đã tắt" || echo "browser: không chạy" ;;
  status)
    up && echo "browser: running http://127.0.0.1:$PORT" || echo "browser: not running" ;;
  port) echo "$PORT" ;;
  *) echo "dùng: browser.sh start|stop|status|port"; exit 2 ;;
esac
