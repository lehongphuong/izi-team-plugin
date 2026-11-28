#!/usr/bin/env bash
# office.sh start|stop|status|list|lobby
# Mỗi dự án (thư mục có qa/) được một cổng riêng, tự chọn từ 7777 trở lên nếu cổng bận.
# Danh sách mọi văn phòng đang chạy lưu ở ~/.izi-team/offices.tsv ; `office.sh lobby` mở trang tổng hợp.
HERE="$(cd "$(dirname "$0")/.." && pwd)"
REG_DIR="$HOME/.izi-team"; REG="$REG_DIR/offices.tsv"; mkdir -p "$REG_DIR"
PROJECT_DIR="$(pwd)"; PROJECT="$(basename "$PROJECT_DIR")"
PORT_FILE="qa/office/.port"

port_busy(){ (lsof -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1) || (command -v nc >/dev/null && nc -z 127.0.0.1 "$1" >/dev/null 2>&1); }
pick_port(){ local p=${TEAM_OFFICE_PORT:-7777}; while port_busy "$p"; do p=$((p+1)); done; echo "$p"; }
clean_registry(){ # bỏ dòng có pid chết
  [ -f "$REG" ] || return 0
  local tmp="$REG.tmp"; : > "$tmp"
  while IFS=$'\t' read -r dir port pid name; do kill -0 "$pid" 2>/dev/null && printf '%s\t%s\t%s\t%s\n' "$dir" "$port" "$pid" "$name" >> "$tmp"; done < "$REG"
  mv "$tmp" "$REG"
}

case "${1:-start}" in
  start)
    mkdir -p qa/office; touch qa/office/events.jsonl
    cp -f "$HERE/office/index.html" qa/office/index.html
    clean_registry
    # đã chạy cho dự án này?
    if [ -f "$PORT_FILE" ] && grep -qF "$PROJECT_DIR"$'\t'"$(cat "$PORT_FILE")" "$REG" 2>/dev/null; then
      PORT=$(cat "$PORT_FILE")
    else
      PORT=$(pick_port)
      nohup python3 -m http.server "$PORT" --bind 127.0.0.1 --directory qa >/dev/null 2>&1 &
      PID=$!; echo "$PORT" > "$PORT_FILE"; echo "$PID" > qa/office/.server.pid
      printf '%s\t%s\t%s\t%s\n' "$PROJECT_DIR" "$PORT" "$PID" "$PROJECT" >> "$REG"
      sleep 1
    fi
    printf '{"project":"%s","dir":"%s","port":%s}\n' "$PROJECT" "$PROJECT_DIR" "$PORT" > qa/office/meta.json
    URL="http://localhost:$PORT/office/"
    echo "🏢 Văn phòng [$PROJECT]: $URL"
    [ "$(uname)" = Darwin ] && open "$URL" 2>/dev/null || true
    ;;
  stop)
    [ -f qa/office/.server.pid ] && kill "$(cat qa/office/.server.pid)" 2>/dev/null
    rm -f qa/office/.server.pid "$PORT_FILE"
    [ -f "$REG" ] && { grep -vF "$PROJECT_DIR"$'\t' "$REG" > "$REG.tmp"; mv "$REG.tmp" "$REG"; }
    echo "stopped [$PROJECT]" ;;
  status)
    [ -f "$PORT_FILE" ] && port_busy "$(cat "$PORT_FILE")" && echo "running: http://localhost:$(cat "$PORT_FILE")/office/" || echo "not running" ;;
  list)
    clean_registry; [ -s "$REG" ] || { echo "không có văn phòng nào đang chạy"; exit 0; }
    while IFS=$'\t' read -r dir port pid name; do echo "🏢 $name  →  http://localhost:$port/office/   ($dir)"; done < "$REG" ;;
  lobby)
    clean_registry; LOBBY="$REG_DIR/lobby.html"
    {
      echo '<!DOCTYPE html><meta charset="utf-8"><title>IZI Team – Lobby</title><meta http-equiv="refresh" content="10">'
      echo '<style>body{background:#1b1f2a;color:#e8ecf4;font-family:ui-monospace,Menlo,monospace;padding:30px}a{color:#9ad1ff;text-decoration:none;font-size:18px}li{margin:14px 0;background:#232838;padding:14px 18px;border-radius:6px;list-style:none}small{color:#8d97ad;display:block;margin-top:4px}</style>'
      echo "<h1>🏢 IZI Team — các văn phòng đang chạy</h1><ul>"
      if [ -s "$REG" ]; then while IFS=$'\t' read -r dir port pid name; do echo "<li><a href=\"http://localhost:$port/office/\">$name → :$port</a><small>$dir</small></li>"; done < "$REG"; else echo "<li>không có văn phòng nào</li>"; fi
      echo "</ul><small>Tự làm mới mỗi 10s · tạo bởi office.sh lobby</small>"
    } > "$LOBBY"
    echo "Lobby: file://$LOBBY"; [ "$(uname)" = Darwin ] && open "$LOBBY" 2>/dev/null || true ;;
  *) echo "usage: office.sh start|stop|status|list|lobby" ;;
esac
