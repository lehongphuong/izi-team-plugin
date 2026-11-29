#!/usr/bin/env bash
# Test device.sh (cửa sổ mặc định, reap) + keep-going.sh (tắt máy ảo khi DONE) bằng adb/emulator giả.
# Chạy: bash scripts/tests/device.test.sh
set -u
HERE=$(cd "$(dirname "$0")/.." && pwd)
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
PASS=0; FAIL=0
ok() { if eval "$2"; then PASS=$((PASS+1)); else FAIL=$((FAIL+1)); echo "FAIL: $1"; fi; }

# ---- adb / emulator giả: trạng thái ở $T/emu/<serial> (nội dung = tên AVD) ----
mkdir -p "$T/bin" "$T/emu" "$T/home" "$T/avd"
cat > "$T/bin/adb" <<'EOF'
#!/usr/bin/env bash
E="$FAKE_EMU"
if [ "$1" = devices ]; then echo "List of devices attached"; for f in "$E"/*; do [ -f "$f" ] && echo "$(basename "$f")	device"; done; exit 0; fi
if [ "$1" = -s ]; then s=$2; shift 2
  case "$*" in
    "emu avd name") cat "$E/$s" 2>/dev/null; echo OK;;
    "emu kill") rm -f "$E/$s"; echo "$s" >> "$E/../killed";;
    "shell getprop sys.boot_completed") [ -f "$E/$s" ] && echo 1;;
  esac
fi
exit 0
EOF
cat > "$T/bin/emulator" <<'EOF'
#!/usr/bin/env bash
[ "$1" = -list-avds ] && exit 0
echo "$*" > "$FAKE_EMU/../emu-args"
avd=""; port=""
while [ $# -gt 0 ]; do case "$1" in -avd) avd=$2; shift;; -port) port=$2; shift;; esac; shift; done
echo "$avd" > "$FAKE_EMU/emulator-$port"
sleep 30
EOF
chmod +x "$T/bin/adb" "$T/bin/emulator"
export PATH="$T/bin:$PATH" HOME="$T/home" FAKE_EMU="$T/emu" ANDROID_AVD_HOME="$T/avd" ANDROID_HOME="$T/nosdk" IZI_FORCE=1
REG="$HOME/.izi-team/devices"; mkdir -p "$REG"
DEV="$HERE/device.sh"

# dự án giả: tên, STATUS, AVD, serial
mkproj() { # dir status avd serial
  mkdir -p "$1/qa"; printf 'STATUS: %s\n' "$2" > "$1/qa/STATE.md"
  printf 'ANDROID_AVD=%s\nANDROID_SERIAL=%s\nANDROID_PORT=%s\n' "$3" "$4" "${4#emulator-}" > "$1/qa/.devices"
  echo "$3" > "$T/emu/$4"
  printf 'ID=%s\nPLATFORM=android\nNAME=%s\nPROJECT=%s\nSINCE=x\n' "$4" "$3" "$1" > "$REG/$4.env"
}

# 1. reap: DONE → tắt; RUNNING mới hoạt động → giữ; RUNNING ngừng lâu → tắt; dự án hiện tại → giữ; không đăng ký → giữ
P=$(cd "$T" && pwd -P)
mkproj "$P/done"  DONE    izi-done-1  emulator-5700
mkproj "$P/live"  RUNNING izi-live-1  emulator-5702
mkproj "$P/stale" RUNNING izi-stale-1 emulator-5704
mkproj "$P/me"    DONE    izi-me-1    emulator-5706
touch -t 202001010000 "$P/stale/qa/STATE.md" "$P/stale/qa/.devices"
echo "Pixel_tay" > "$T/emu/emulator-5708"   # người dùng tự bật, không đăng ký
OUT=$(cd "$P/me" && IZI_PROJECT_DIR="$P/me" bash "$DEV" reap 2>&1)
ok "reap: tắt máy dự án DONE"            '[ ! -f "$T/emu/emulator-5700" ]'
ok "reap: giữ máy dự án đang chạy"       '[ -f "$T/emu/emulator-5702" ]'
ok "reap: tắt máy dự án ngừng lâu"       '[ ! -f "$T/emu/emulator-5704" ]'
ok "reap: không đụng dự án hiện tại"     '[ -f "$T/emu/emulator-5706" ]'
ok "reap: không đụng máy không đăng ký"  '[ -f "$T/emu/emulator-5708" ]'
ok "reap: in REAP: 2 dự án"              'echo "$OUT" | grep -q "REAP: 2 dự án"'
ok "reap: ghi dấu .devices-released"     '[ -f "$P/done/qa/.devices-released" ] && [ -f "$P/stale/qa/.devices-released" ]'
ok "reap: xoá đăng ký máy đã tắt"        '[ ! -f "$REG/emulator-5700.env" ] && [ -f "$REG/emulator-5702.env" ]'
ok "reap giờ=0: tắt cả dự án đang chạy"  '(cd "$P/me" && IZI_PROJECT_DIR="$P/me" bash "$DEV" reap 0 >/dev/null 2>&1); [ ! -f "$T/emu/emulator-5702" ] && [ -f "$T/emu/emulator-5706" ]'

# 2. up android: mặc định hiện cửa sổ (không -no-window); headless trong qa/.device-mode → -no-window
W="$P/win"; mkdir -p "$W/qa"; : > "$W/qa/.devices-released"
printf 'ANDROID_AVD=izi-win-1\nANDROID_PORT=5720\n' > "$W/qa/.devices"; : > "$T/avd/izi-win-1.ini"
(cd "$W" && IZI_PROJECT_DIR="$W" bash "$DEV" up android >/dev/null 2>&1)
ok "up: mặc định hiện cửa sổ"            '! grep -q -- "-no-window" "$T/emu-args"'
ok "up: xoá dấu .devices-released"       '[ ! -e "$W/qa/.devices-released" ]'
(cd "$W" && IZI_PROJECT_DIR="$W" bash "$DEV" down all >/dev/null 2>&1)
echo headless > "$W/qa/.device-mode"
(cd "$W" && IZI_PROJECT_DIR="$W" bash "$DEV" up android >/dev/null 2>&1)
ok "up: .device-mode headless → -no-window" 'grep -q -- "-no-window" "$T/emu-args"'
(cd "$W" && IZI_PROJECT_DIR="$W" bash "$DEV" down all >/dev/null 2>&1)
rm -f "$W/qa/.device-mode"
(cd "$W" && IZI_DEVICE_WINDOW=0 IZI_PROJECT_DIR="$W" bash "$DEV" up android >/dev/null 2>&1)
ok "up: IZI_DEVICE_WINDOW=0 → -no-window" 'grep -q -- "-no-window" "$T/emu-args"'
(cd "$W" && IZI_PROJECT_DIR="$W" bash "$DEV" down all >/dev/null 2>&1)

# 3. keep-going.sh: STATUS: DONE → tắt máy ảo dự án một lần; NEED_HUMAN → không tắt
K="$T/kg"; mkdir -p "$K"; cp "$HERE/keep-going.sh" "$K/"
cat > "$K/device.sh" <<'EOF'
#!/usr/bin/env bash
echo "$IZI_PROJECT_DIR $*" >> "$FAKE_EMU/../kg-calls"
EOF
H="$P/hook"; mkdir -p "$H/qa"; printf 'STATUS: DONE\n' > "$H/qa/STATE.md"; : > "$H/qa/.devices"
run_kg() { echo '{"session_id":"s1","cwd":"'"$H"'"}' | CLAUDE_PROJECT_DIR="$H" bash "$K/keep-going.sh"; }
O1=$(run_kg); sleep 1
ok "hook DONE: không block"              '[ -z "$O1" ]'
ok "hook DONE: gọi device.sh down all"   'grep -qx "$H down all" "$T/kg-calls"'
run_kg >/dev/null; sleep 1
ok "hook DONE lần 2: không gọi lại"      '[ "$(grep -c "down all" "$T/kg-calls")" = 1 ]'
rm -f "$H/qa/.devices-released" "$T/kg-calls"; printf 'STATUS: NEED_HUMAN\n' > "$H/qa/STATE.md"
run_kg >/dev/null; sleep 1
ok "hook NEED_HUMAN: không tắt máy"      '[ ! -f "$T/kg-calls" ]'
rm -f "$H/qa/.devices"; printf 'STATUS: DONE\n' > "$H/qa/STATE.md"
run_kg >/dev/null; sleep 1
ok "hook DONE không có qa/.devices: bỏ qua" '[ ! -f "$T/kg-calls" ]'

pkill -f "$T/bin/emulator" 2>/dev/null
echo "PASS $PASS/$((PASS+FAIL))"
[ $FAIL = 0 ]
