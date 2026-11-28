#!/usr/bin/env bash
# office.sh start|stop|status — phục vụ trang văn phòng tại http://localhost:7777/office/
PORT=${TEAM_OFFICE_PORT:-7777}
HERE="$(cd "$(dirname "$0")/.." && pwd)"
case "${1:-start}" in
  start)
    mkdir -p qa/office
    cp -f "$HERE/office/index.html" qa/office/index.html
    touch qa/office/events.jsonl
    if ! (lsof -i :"$PORT" >/dev/null 2>&1); then
      nohup python3 -m http.server "$PORT" --bind 127.0.0.1 --directory qa >/dev/null 2>&1 &
      echo $! > qa/office/.server.pid
      sleep 1
    fi
    URL="http://localhost:$PORT/office/"
    echo "🏢 Văn phòng izi-team: $URL"
    [ "$(uname)" = Darwin ] && open "$URL" 2>/dev/null || true
    ;;
  stop)  [ -f qa/office/.server.pid ] && kill "$(cat qa/office/.server.pid)" 2>/dev/null; rm -f qa/office/.server.pid; echo stopped ;;
  status) lsof -i :"$PORT" >/dev/null 2>&1 && echo "running on $PORT" || echo "not running" ;;
esac
