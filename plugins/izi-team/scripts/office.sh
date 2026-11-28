#!/usr/bin/env bash
# office.sh start|stop|status|list|lobby|demo [stop]|hub [stop]|replay
# Mỗi dự án (thư mục có qa/) được một cổng riêng, tự chọn từ 7777 trở lên nếu cổng bận.
# Server: office/server.py (python3 chuẩn) — phục vụ qa/, API đọc events theo offset, watcher ghi sự kiện fs:* để replay.
# Danh sách văn phòng đang chạy: ~/.izi-team/offices.tsv (dir \t port \t pid \t tên).
HERE="$(cd "$(dirname "$0")/.." && pwd)"
SERVER="$HERE/office/server.py"
REG_DIR="$HOME/.izi-team"; REG="$REG_DIR/offices.tsv"; mkdir -p "$REG_DIR"
PROJECT_DIR="$(pwd)"; PROJECT="$(basename "$PROJECT_DIR")"
PORT_FILE="qa/office/.port"

port_busy(){ (lsof -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1) || (command -v nc >/dev/null && nc -z 127.0.0.1 "$1" >/dev/null 2>&1); }
pick_port(){ local p=${1:-7777}; while port_busy "$p"; do p=$((p+1)); done; echo "$p"; }
SV=$(sed -n 's/^SERVER_VERSION = \([0-9]*\).*/\1/p' "$SERVER")
PV=$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' "$HERE/.claude-plugin/plugin.json" | head -1)
# server đang chạy đúng phiên bản server VÀ đúng phiên bản plugin? (cập nhật plugin → tự thay server cũ)
is_v2(){ local m; m=$(curl -s "http://127.0.0.1:$1/office/meta.json" 2>/dev/null); echo "$m" | grep -q "\"sv\": $SV" && echo "$m" | grep -q "\"pv\": \"$PV\""; }
clean_registry(){ # bỏ dòng có pid chết
  [ -f "$REG" ] || return 0
  local tmp="$REG.tmp" d p i n; : > "$tmp"
  while IFS=$'\t' read -r d p i n; do kill -0 "$i" 2>/dev/null && printf '%s\t%s\t%s\t%s\n' "$d" "$p" "$i" "$n" >> "$tmp"; done < "$REG"
  mv "$tmp" "$REG"
}
unregister(){ [ -f "$REG" ] && { grep -vF "$1"$'\t' "$REG" > "$REG.tmp"; mv "$REG.tmp" "$REG"; }; true; }
open_url(){ echo "$1"; [ "$(uname)" = Darwin ] && [ -z "${OFFICE_NO_OPEN:-}" ] && open "$1" 2>/dev/null; true; }

# start_office <thư mục dự án> <tên> <cổng gợi ý> [--demo file]
start_office(){
  local dir="$1" name="$2" base="$3"; shift 3
  local pf="$dir/qa/office/.port" pidf="$dir/qa/office/.server.pid" port pid
  mkdir -p "$dir/qa/office"; touch "$dir/qa/office/events.jsonl"
  cp -f "$HERE/office/index.html" "$dir/qa/office/index.html"   # bản dự phòng cho python -m http.server
  clean_registry
  if [ -f "$pf" ] && grep -qF "$dir"$'\t'"$(cat "$pf")"$'\t' "$REG" 2>/dev/null && is_v2 "$(cat "$pf")"; then
    port=$(cat "$pf")
  else
    # server cũ (v1 http.server / phiên bản server trước) hoặc chết → dừng & chạy lại
    [ -f "$pidf" ] && kill "$(cat "$pidf")" 2>/dev/null
    unregister "$dir"
    port=$(pick_port "$base")
    nohup python3 "$SERVER" --qa "$dir/qa" --port "$port" --project "$name" "$@" >/dev/null 2>&1 &
    pid=$!; echo "$port" > "$pf"; echo "$pid" > "$pidf"
    printf '%s\t%s\t%s\t%s\n' "$dir" "$port" "$pid" "$name" >> "$REG"
    for _ in 1 2 3 4 5 6 7 8 9 10; do is_v2 "$port" && break; sleep 0.3; done
  fi
  printf '{"project":"%s","dir":"%s","port":%s,"watcher":true}\n' "$name" "$dir" "$port" > "$dir/qa/office/meta.json"
  OFFICE_PORT=$port
}
stop_office(){
  local dir="$1"
  [ -f "$dir/qa/office/.server.pid" ] && kill "$(cat "$dir/qa/office/.server.pid")" 2>/dev/null
  rm -f "$dir/qa/office/.server.pid" "$dir/qa/office/.port" "$dir/qa/office/.watcher.pid"
  unregister "$dir"
}

case "${1:-start}" in
  start|replay)
    [ -d qa ] || mkdir -p qa
    start_office "$PROJECT_DIR" "$PROJECT" "${TEAM_OFFICE_PORT:-7777}"
    URL="http://localhost:$OFFICE_PORT/office/"; [ "$1" = replay ] && URL="$URL?replay=1"
    echo -n "🏢 Văn phòng [$PROJECT]: "; open_url "$URL" ;;
  stop)
    stop_office "$PROJECT_DIR"; echo "stopped [$PROJECT]" ;;
  status)
    [ -f "$PORT_FILE" ] && port_busy "$(cat "$PORT_FILE")" && echo "running: http://localhost:$(cat "$PORT_FILE")/office/" || echo "not running" ;;
  list)
    clean_registry; [ -s "$REG" ] || { echo "không có văn phòng nào đang chạy"; exit 0; }
    while IFS=$'\t' read -r dir port pid name; do echo "🏢 $name  →  http://localhost:$port/office/   ($dir)"; done < "$REG" ;;
  demo)
    DEMO="$REG_DIR/demo"
    if [ "${2:-}" = stop ]; then stop_office "$DEMO"; echo "stopped [demo]"; exit 0; fi
    stop_office "$DEMO"; rm -rf "$DEMO/qa"; mkdir -p "$DEMO"
    cp -R "$HERE/office/fixtures/qa" "$DEMO/qa"
    rm -f "$DEMO/qa/STATE.md" "$DEMO/qa/BUGS.md" "$DEMO/qa/BLOCKERS.md"   # demo phát lại từ đầu
    start_office "$DEMO" "demo" "${TEAM_DEMO_PORT:-7790}" --demo "$HERE/office/fixtures/sample-events.jsonl"
    echo -n "🎬 Văn phòng demo (dữ liệu mẫu, lặp vòng): "; open_url "http://localhost:$OFFICE_PORT/office/" ;;
  hub)
    HP="${TEAM_HUB_PORT:-7700}"; HPID="$REG_DIR/hub.pid"
    if [ "${2:-}" = stop ]; then [ -f "$HPID" ] && kill "$(cat "$HPID")" 2>/dev/null; rm -f "$HPID"; echo "stopped [hub]"; exit 0; fi
    clean_registry
    if ! { [ -f "$HPID" ] && kill -0 "$(cat "$HPID")" 2>/dev/null; }; then
      port_busy "$HP" && { echo "cổng $HP đang bận (đặt TEAM_HUB_PORT khác)"; exit 1; }
      nohup python3 "$SERVER" --hub --port "$HP" >/dev/null 2>&1 &
      echo $! > "$HPID"; sleep 0.8
    fi
    echo -n "🏙  Hub các văn phòng: "; open_url "http://localhost:$HP/" ;;
  lobby)
    clean_registry; LOBBY="$REG_DIR/lobby.html"
    {
      echo '<!DOCTYPE html><meta charset="utf-8"><title>IZI Team – Lobby</title><meta http-equiv="refresh" content="10">'
      echo '<style>body{background:#1b1f2a;color:#e8ecf4;font-family:ui-monospace,Menlo,monospace;padding:30px}a{color:#9ad1ff;text-decoration:none;font-size:18px}li{margin:14px 0;background:#232838;padding:14px 18px;border-radius:6px;list-style:none}small{color:#8d97ad;display:block;margin-top:4px}</style>'
      echo "<h1>🏢 IZI Team — các văn phòng đang chạy</h1><ul>"
      if [ -s "$REG" ]; then while IFS=$'\t' read -r dir port pid name; do echo "<li><a href=\"http://localhost:$port/office/\">$name → :$port</a><small>$dir</small></li>"; done < "$REG"; else echo "<li>không có văn phòng nào</li>"; fi
      echo "</ul><small>Tự làm mới mỗi 10s · tạo bởi office.sh lobby · xem tất cả trong một trang: office.sh hub</small>"
    } > "$LOBBY"
    echo -n "Lobby: "; open_url "file://$LOBBY" ;;
  *) echo "usage: office.sh start|stop|status|list|lobby|demo [stop]|hub [stop]|replay" ;;
esac
