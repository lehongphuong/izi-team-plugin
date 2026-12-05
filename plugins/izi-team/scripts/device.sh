#!/usr/bin/env bash
# device.sh — máy ảo RIÊNG cho từng dự án, có sổ đăng ký chung cả máy để nhiều dự án chạy /team cùng lúc
# không giành, không tắt nhầm máy ảo của nhau.
#
#   bash qa/bin/device.sh up android [n]   bật (tạo nếu chưa có) Android emulator thứ n của dự án (mặc định 1)
#   bash qa/bin/device.sh up ios [n]       bật (tạo nếu chưa có) iOS simulator thứ n của dự án
#   bash qa/bin/device.sh down <android|ios|all> [n]   tắt máy ảo CỦA DỰ ÁN NÀY (giữ AVD/simulator để lần sau bật nhanh)
#   bash qa/bin/device.sh delete <android|ios> [n]     tắt + xoá hẳn AVD/simulator của dự án (lấy lại dung lượng đĩa)
#   bash qa/bin/device.sh adopt android <avd> [n]      dùng AVD có sẵn làm máy của dự án (vd p142_Pixel_API_36)
#   bash qa/bin/device.sh adopt ios <udid|tên> [n]     dùng simulator có sẵn làm máy của dự án
#   bash qa/bin/device.sh mine             máy ảo của dự án này: id, nền tảng, trạng thái
#   bash qa/bin/device.sh list             mọi máy ảo đang bật trên máy + dự án đang giữ (không đăng ký = KHÔNG được đụng)
#   bash qa/bin/device.sh env              dòng export ANDROID_SERIAL / IZI_IOS_UDID cho agent dán vào shell
#   bash qa/bin/device.sh plan             in tên/cổng/image sẽ dùng, không làm gì (để kiểm tra)
#   bash qa/bin/device.sh count            MY_DEVICES / OTHER_DEVICES / UNOWNED_DEVICES (capacity.sh đọc)
#   bash qa/bin/device.sh gc               dọn đăng ký của máy ảo đã tắt hoặc dự án đã mất
#   bash qa/bin/device.sh reap [giờ]       tắt máy ảo bị BỎ QUÊN của dự án KHÁC: dự án đã STATUS: DONE, hoặc không
#                                          hoạt động ≥ giờ (mặc định 3; IZI_REAP_HOURS). Không đụng dự án hiện tại,
#                                          máy ảo không đăng ký, dự án còn agent chạy.
#
# Tên máy: izi-<tên thư mục>-<hash 4 ký tự của đường dẫn> (n≥2 thêm -n). Cổng Android cố định theo dự án
# (5554–5680, chẵn) → serial emulator-<cổng> giữ nguyên qua nhiều phiên. Lưu cấu hình dự án ở qa/.devices
# (KEY=VALUE, không commit). Sổ đăng ký chung: ~/.izi-team/devices/<id>.env.
# Cửa sổ: mặc định HIỆN cửa sổ emulator / Simulator.app để người dùng xem và tự tắt được (tên cửa sổ = tên AVD
# izi-<dự án>-…). Chạy ẩn: IZI_DEVICE_WINDOW=0 hoặc ghi `headless` vào qa/.device-mode.
# Biến: IZI_PROJECT_DIR (gốc dự án), IZI_DEVICE_WINDOW (1 hiện / 0 ẩn), IZI_ANDROID_IMAGE
# (vd "system-images;android-36;google_apis;arm64-v8a"), IZI_ANDROID_DEVICE (mặc định pixel_7),
# IZI_IOS_MODEL (mặc định "iPhone 17"), IZI_FORCE=1 (bật dù máy đang quá tải).
# Mã thoát: 0 ok · 1 lỗi · 2 sai cú pháp · 3 máy ảo đang thuộc dự án khác · 75 máy quá tải (thử lại sau).

set -u
REG="$HOME/.izi-team/devices"
mkdir -p "$REG"

# ---------- dự án ----------
proj_dir() {
  if [ -n "${IZI_PROJECT_DIR:-}" ]; then (cd "$IZI_PROJECT_DIR" 2>/dev/null && pwd -P) && return; fi
  local c
  # worktree của dev (.izi-wt/…) vẫn tính là dự án gốc
  c=$(git rev-parse --path-format=absolute --git-common-dir 2>/dev/null) && [ -n "$c" ] && { (cd "$(dirname "$c")" && pwd -P); return; }
  pwd -P
}
PROJ=$(proj_dir)
QA="$PROJ/qa"; CONF="$QA/.devices"
SLUG=$(basename "$PROJ" | tr '[:upper:]' '[:lower:]' | tr -cs 'a-z0-9' '-' | sed 's/^-*//; s/-*$//' | cut -c1-20)
SLUG=${SLUG:-app}
HNUM=$(printf '%s' "$PROJ" | cksum | awk '{print $1}')
H4=$(printf '%04x' $(( HNUM % 65536 )))
BASE="izi-$SLUG-$H4"

conf_get() { [ -f "$CONF" ] && sed -n "s/^$1=//p" "$CONF" | tail -1; }
conf_set() {
  mkdir -p "$QA"; touch "$CONF"
  grep -v "^$1=" "$CONF" > "$CONF.tmp" 2>/dev/null; printf '%s=%s\n' "$1" "$2" >> "$CONF.tmp"; mv "$CONF.tmp" "$CONF"
}
conf_del() { [ -f "$CONF" ] && { grep -v "^$1=" "$CONF" > "$CONF.tmp"; mv "$CONF.tmp" "$CONF"; }; }
key() { [ "${2:-1}" = 1 ] && echo "$1" || echo "$1$2"; }   # key ANDROID 2 → ANDROID2
show_window() { # 0 = chạy ẩn
  case "${IZI_DEVICE_WINDOW:-}" in 0|no|false) return 1;; 1|yes|true) return 0;; esac
  grep -qi headless "$QA/.device-mode" 2>/dev/null && return 1
  return 0
}

# ---------- sổ đăng ký chung ----------
reg_file() { echo "$REG/$(printf '%s' "$1" | tr -c 'A-Za-z0-9._-' '_').env"; }
reg_get() { [ -f "$(reg_file "$1")" ] && sed -n "s/^$2=//p" "$(reg_file "$1")"; }
reg_put() { # id platform name
  printf 'ID=%s\nPLATFORM=%s\nNAME=%s\nPROJECT=%s\nSINCE=%s\n' "$1" "$2" "$3" "$PROJ" "$(date '+%Y-%m-%d %H:%M')" > "$(reg_file "$1")"
  owner_put "$3"
}
owner_put() { # sổ chủ máy (giữ cả khi máy tắt) — disk.sh dùng để biết máy izi-* thuộc dự án nào, dự án DONE chưa
  mkdir -p "$REG/owners" && printf 'PROJECT=%s\nLAST=%s\n' "$PROJ" "$(date '+%Y-%m-%d %H:%M')" > "$REG/owners/$1"
}
disk_guard() { # trước khi TẠO máy ảo mới (~6 GB): đĩa thấp → dọn máy ảo izi-* bỏ quên; vẫn < 10 GB → từ chối
  local ds="$(dirname "$0")/disk.sh" free
  [ -f "$ds" ] || return 0
  free=$(bash "$ds" free 2>/dev/null); case "$free" in ''|*[!0-9]*) return 0;; esac
  if [ "$free" -lt "${IZI_DISK_MIN_GB:-30}" ]; then
    echo "device: đĩa trống ${free} GB — dọn máy ảo/worktree bỏ quên trước khi tạo máy mới"
    IZI_PROJECT_DIR="$PROJ" bash "$ds" devices 2 2>&1 | sed 's/^/  /'
    IZI_PROJECT_DIR="$PROJ" bash "$ds" wt 2>&1 | sed 's/^/  /'
    free=$(bash "$ds" free 2>/dev/null)
  fi
  [ "${free:-99}" -ge 10 ] && return 0
  echo "IZI_DISK: đĩa chỉ còn ${free} GB — không tạo máy ảo mới (chạy: bash qa/bin/disk.sh caches, hoặc adopt máy có sẵn)"; return 1
}
reg_del() { rm -f "$(reg_file "$1")"; }
owner_of() { reg_get "$1" PROJECT; }

lock() {
  local i=0
  while ! mkdir "$REG/.lock" 2>/dev/null; do
    # khoá mồ côi > 10 phút → dọn
    if [ $i -gt 0 ] && [ -n "$(find "$REG/.lock" -maxdepth 0 -mmin +10 2>/dev/null)" ]; then rmdir "$REG/.lock" 2>/dev/null; fi
    i=$((i+1)); [ $i -gt 600 ] && { echo "device: chờ khoá sổ đăng ký quá lâu"; exit 1; }
    sleep 0.5
  done
  trap 'rmdir "$REG/.lock" 2>/dev/null' EXIT
}
unlock() { rmdir "$REG/.lock" 2>/dev/null; trap - EXIT; }

# ---------- Android ----------
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}"
[ -d "$SDK" ] || SDK="$HOME/Android/Sdk"
ADB=$(command -v adb 2>/dev/null || echo "$SDK/platform-tools/adb")
EMU=$(command -v emulator 2>/dev/null || echo "$SDK/emulator/emulator")
[ -x "$SDK/emulator/emulator" ] && EMU="$SDK/emulator/emulator"   # bản trong tools/ cũ không chạy được AVD mới
AVDM=$(command -v avdmanager 2>/dev/null || ls "$SDK"/cmdline-tools/*/bin/avdmanager 2>/dev/null | sort | tail -1)
[ "${IZI_AVDMANAGER:-}" = none ] && AVDM=""   # ép tạo AVD bằng cách chép cấu hình (không cần Java)
AVD_HOME="${ANDROID_AVD_HOME:-$HOME/.android/avd}"

android_running() { "$ADB" devices 2>/dev/null | awk 'NR>1 && $1 ~ /^emulator-/ {print $1}'; }
android_avd_of() { "$ADB" -s "$1" emu avd name 2>/dev/null | head -1 | tr -d '\r'; }
android_serial_of_avd() { local s; for s in $(android_running); do [ "$(android_avd_of "$s")" = "$1" ] && { echo "$s"; return 0; }; done; return 1; }
android_alive() { android_running | grep -qx "$1"; }
avd_exists() { [ -f "$AVD_HOME/$1.ini" ] || "$EMU" -list-avds 2>/dev/null | grep -qx "$1"; }
port_busy() { lsof -nP -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1 || android_running | grep -qx "emulator-$1"; }

android_port() { # n → cổng chẵn 5554–5680 cố định theo dự án, né cổng đang bận
  local n=${1:-1} p want
  want=$(conf_get "$(key ANDROID "$n")_PORT")
  if [ -z "$want" ]; then want=$(( 5554 + 2 * ( (HNUM + (n - 1) * 7) % 64 ) )); fi
  p=$want
  local tries=0
  while port_busy "$p" || port_busy $((p + 1)); do
    p=$(( p + 2 )); [ $p -gt 5680 ] && p=5554
    tries=$((tries+1)); [ $tries -gt 64 ] && { echo ""; return; }
  done
  echo "$p"
}

android_image() {
  [ -n "${IZI_ANDROID_IMAGE:-}" ] && { echo "$IZI_ANDROID_IMAGE"; return; }
  # 1) image của một AVD có sẵn (chắc chắn đã tải về)
  local ini sys best="" api barch
  barch=arm64-v8a; [ "$(uname -m)" = x86_64 ] && barch=x86_64
  for ini in "$AVD_HOME"/*.avd/config.ini; do
    [ -f "$ini" ] || continue
    sys=$(sed -n 's/^image\.sysdir\.1[ ]*=[ ]*//p' "$ini" | tr -d '\r' | sed 's#/*$##')
    case "$sys" in system-images/*/*/"$barch") ;; *) continue;; esac
    api=$(echo "$sys" | sed -n 's#system-images/android-\([0-9]*\).*#\1#p')
    [ -n "$api" ] && [ -d "$SDK/$sys" ] && best="$best$api $sys"$'\n'
  done
  # 2) image đã tải trong SDK
  for sys in "$SDK"/system-images/android-*/*/"$barch"; do
    [ -d "$sys" ] || continue
    sys=${sys#"$SDK/"}; api=$(echo "$sys" | sed -n 's#system-images/android-\([0-9]*\).*#\1#p')
    [ -n "$api" ] && best="$best$api $sys"$'\n'
  done
  # ưu tiên API cao nhất, google_apis hơn playstore (root được, adb nhanh hơn)
  sys=$(printf '%s' "$best" | awk 'NF' | awk '{s=$2; pr=(s ~ /google_apis\//)?2:(s ~ /playstore/)?1:0; print $1*10+pr, s}' | sort -n | tail -1 | cut -d' ' -f2)
  [ -n "$sys" ] && echo "$sys" | tr '/' ';'
}

android_clone() { # name img — tạo AVD không cần Java: chép config.ini của một AVD cùng image (không chép dữ liệu)
  local name=$1 img=$2 sys ini src="" api
  sys=$(echo "$img" | tr ';' '/')
  for ini in "$AVD_HOME"/*.avd/config.ini; do
    [ -f "$ini" ] || continue
    sed -n 's/^image\.sysdir\.1[ ]*=[ ]*//p' "$ini" | tr -d '\r' | sed 's#/*$##' | grep -qx "$sys" && { src=$ini; break; }
  done
  [ -z "$src" ] && return 1
  api=$(echo "$sys" | sed -n 's#system-images/android-\([0-9]*\).*#\1#p')
  mkdir -p "$AVD_HOME/$name.avd" || return 1
  grep -vE '^(AvdId|avd\.ini\.displayname|avd\.id|avd\.name)[ ]*=' "$src" > "$AVD_HOME/$name.avd/config.ini"
  printf 'AvdId=%s\navd.ini.displayname=%s\n' "$name" "$name" >> "$AVD_HOME/$name.avd/config.ini"
  printf 'avd.ini.encoding=UTF-8\npath=%s\npath.rel=avd/%s.avd\ntarget=android-%s\n' "$AVD_HOME/$name.avd" "$name" "$api" > "$AVD_HOME/$name.ini"
  echo "device: tạo AVD $name bằng cách chép cấu hình $(basename "$(dirname "$src")") (không cần Java)"
}

android_create() { # name → 0 nếu tạo được
  local name=$1 img dev=${IZI_ANDROID_DEVICE:-pixel_7}
  img=$(android_image)
  [ -z "$img" ] && { echo "device: không tìm thấy system image Android nào đã tải (cài: sdkmanager \"system-images;android-36;google_apis;arm64-v8a\")"; return 1; }
  echo "device: tạo AVD $name từ $img ($dev)…"
  if [ -z "${JAVA_HOME:-}" ] && ! java -version >/dev/null 2>&1; then   # avdmanager cần Java — mượn JBR của Android Studio
    local j; for j in "/Applications/Android Studio.app/Contents/jbr/Contents/Home" "$HOME/Applications/Android Studio.app/Contents/jbr/Contents/Home" "$HOME/android-studio/jbr" /opt/android-studio/jbr; do
      [ -x "$j/bin/java" ] && { export JAVA_HOME="$j"; break; }; done
  fi
  if [ -n "$AVDM" ] && { echo no | "$AVDM" create avd -n "$name" -k "$img" -d "$dev" >/dev/null 2>&1 || echo no | "$AVDM" create avd -n "$name" -k "$img" >/dev/null 2>&1; }; then :
  elif ! android_clone "$name" "$img"; then echo "device: không tạo được AVD (avdmanager lỗi, không có AVD mẫu cùng image để chép)"; return 1
  fi
  local cfg="$AVD_HOME/$name.avd/config.ini"
  if [ -f "$cfg" ]; then
    grep -v '^hw.keyboard=' "$cfg" > "$cfg.tmp"; echo 'hw.keyboard=yes' >> "$cfg.tmp"; mv "$cfg.tmp" "$cfg"
  fi
  return 0
}

capacity_guard() {
  [ "${IZI_FORCE:-0}" = 1 ] && return 0
  # đo lại NGAY (qa/.capacity có thể đã cũ từ lúc máy đang nặng)
  local cap="$(dirname "$0")/capacity.sh" p why
  [ -f "$cap" ] && [ -d "$QA" ] && bash "$cap" "$QA" >/dev/null 2>&1
  p=$(sed -n 's/^PRESSURE=//p' "$QA/.capacity" 2>/dev/null)
  why=$(sed -n 's/^PRESSURE_WHY=//p' "$QA/.capacity" 2>/dev/null | tr -d '"')
  if [ "$p" = critical ]; then echo "IZI_BUSY: máy đang quá tải (${why:-PRESSURE=critical}) — không bật thêm máy ảo; thử lại sau (IZI_FORCE=1 để bỏ qua)"; exit 75; fi
}

android_up() {
  local n=${1:-1} K name serial own port log mode="" pid
  K=$(key ANDROID "$n")
  name=$(conf_get "${K}_AVD"); [ -z "$name" ] && name=$([ "$n" = 1 ] && echo "$BASE" || echo "$BASE-$n")
  lock
  # đang chạy rồi?
  if serial=$(android_serial_of_avd "$name"); then
    own=$(owner_of "$serial")
    if [ -n "$own" ] && [ "$own" != "$PROJ" ]; then unlock; echo "device: AVD $name ($serial) đang thuộc dự án $own — không dùng chung. Bỏ ${K}_AVD trong qa/.devices để tạo máy riêng."; exit 3; fi
    reg_put "$serial" android "$name"; conf_set "${K}_AVD" "$name"; conf_set "${K}_SERIAL" "$serial"; conf_set "${K}_PORT" "${serial#emulator-}"
    unlock; echo "device: android#$n $serial ($name) đã chạy sẵn"; android_wait "$serial" && echo "ANDROID_SERIAL=$serial"; return
  fi
  capacity_guard
  if ! avd_exists "$name"; then
    disk_guard || { unlock; exit 1; }
    if ! android_create "$name"; then
      # không tạo được AVD riêng → chạy AVD có sẵn ở chế độ read-only (nhiều bản song song, không lưu dữ liệu)
      name=$("$EMU" -list-avds 2>/dev/null | grep -v '^izi-' | head -1)
      [ -z "$name" ] && { unlock; echo "device: không có AVD nào để chạy"; exit 1; }
      mode="-read-only"; echo "device: dùng tạm AVD $name ở chế độ -read-only (dữ liệu app mất khi tắt)"
    fi
  fi
  port=$(android_port "$n"); [ -z "$port" ] && { unlock; echo "device: hết cổng emulator trống (5554–5680)"; exit 1; }
  serial="emulator-$port"
  log="${TMPDIR:-/tmp}/izi-devices-$(id -u)"; mkdir -p "$log"; log="$log/$name.log"
  local win=""; show_window || win="-no-window"
  rm -f "$QA/.devices-released"
  # shellcheck disable=SC2086
  nohup "$EMU" -avd "$name" -port "$port" $win -no-audio -no-boot-anim $mode >"$log" 2>&1 &
  pid=$!
  reg_put "$serial" android "$name"
  [ -z "$mode" ] && conf_set "${K}_AVD" "$name"
  conf_set "${K}_SERIAL" "$serial"; conf_set "${K}_PORT" "$port"
  unlock
  echo "device: bật android#$n $name ở $serial (log $log)…"
  if ! android_wait "$serial" "$pid"; then
    tail -5 "$log" 2>/dev/null | sed 's/^/  │ /'
    reg_del "$serial"; exit 1
  fi
  echo "ANDROID_SERIAL=$serial"
}

android_wait() { # serial [pid] — chờ boot xong, tối đa 300s
  local s=$1 pid=${2:-} t=0
  while [ $t -lt 300 ]; do
    [ "$("$ADB" -s "$s" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && { echo "device: $s sẵn sàng (${t}s)"; return 0; }
    if [ -n "$pid" ] && ! kill -0 "$pid" 2>/dev/null; then echo "device: emulator $s thoát giữa chừng"; return 1; fi
    sleep 3; t=$((t+3))
  done
  echo "device: $s chưa boot xong sau 300s"; return 1
}

android_down() {
  local n=${1:-1} K serial own
  K=$(key ANDROID "$n"); serial=$(conf_get "${K}_SERIAL")
  [ -z "$serial" ] && { echo "device: dự án chưa có android#$n"; return 0; }
  own=$(owner_of "$serial")
  if [ -n "$own" ] && [ "$own" != "$PROJ" ]; then echo "device: $serial thuộc dự án $own — KHÔNG tắt"; return 3; fi
  if android_alive "$serial"; then
    # chỉ tắt nếu đúng là AVD của dự án (cổng có thể đã bị dự án khác dùng lại)
    local a; a=$(android_avd_of "$serial"); local want; want=$(conf_get "${K}_AVD")
    if [ -n "$want" ] && [ -n "$a" ] && [ "$a" != "$want" ]; then echo "device: $serial đang chạy AVD $a, không phải của dự án — KHÔNG tắt"; reg_del "$serial"; return 3; fi
    "$ADB" -s "$serial" emu kill >/dev/null 2>&1
    local t=0; while android_alive "$serial" && [ $t -lt 40 ]; do sleep 1; t=$((t+1)); done   # chờ tắt hẳn
    echo "device: đã tắt android#$n $serial"
  else echo "device: android#$n $serial vốn đã tắt"; fi
  reg_del "$serial"
}

# ---------- iOS ----------
have_simctl() { command -v xcrun >/dev/null 2>&1 && xcrun simctl help >/dev/null 2>&1; }
ios_line() { xcrun simctl list devices 2>/dev/null | grep -F -- "$1" | grep -v unavailable | head -1; }
ios_udid_by_name() { xcrun simctl list devices 2>/dev/null | grep -v unavailable | grep -F -- "    $1 (" | head -1 | sed -E 's/.*\(([0-9A-F-]{36})\).*/\1/'; }
ios_alive() { ios_line "$1" | grep -q '(Booted)'; }
ios_runtime() { xcrun simctl list runtimes 2>/dev/null | grep '^iOS' | grep -v unavailable | tail -1 | sed 's/.* - //'; }
ios_type() {
  local m=${IZI_IOS_MODEL:-iPhone 17} t
  t=$(xcrun simctl list devicetypes 2>/dev/null | grep -F -- "$m (" | head -1 | sed -E 's/.*\((com\.apple[^)]*)\).*/\1/')
  [ -z "$t" ] && t=$(xcrun simctl list devicetypes 2>/dev/null | grep -E '^iPhone [0-9]+ \(' | tail -1 | sed -E 's/.*\((com\.apple[^)]*)\).*/\1/')
  echo "$t"
}

ios_up() {
  local n=${1:-1} K name udid own rt ty t=0
  have_simctl || { echo "device: không có xcrun simctl (cần macOS + Xcode)"; exit 1; }
  K=$(key IOS "$n")
  name=$(conf_get "${K}_NAME"); [ -z "$name" ] && name=$([ "$n" = 1 ] && echo "$BASE" || echo "$BASE-$n")
  lock
  udid=$(conf_get "${K}_UDID")
  [ -n "$udid" ] && [ -z "$(ios_line "$udid")" ] && udid=""
  [ -z "$udid" ] && udid=$(ios_udid_by_name "$name")
  if [ -n "$udid" ]; then
    own=$(owner_of "$udid")
    if [ -n "$own" ] && [ "$own" != "$PROJ" ]; then unlock; echo "device: simulator $name ($udid) đang thuộc dự án $own — không dùng chung."; exit 3; fi
  fi
  if [ -n "$udid" ] && ios_alive "$udid"; then
    reg_put "$udid" ios "$name"; conf_set "${K}_NAME" "$name"; conf_set "${K}_UDID" "$udid"; unlock
    echo "device: ios#$n $udid ($name) đã chạy sẵn"; echo "IZI_IOS_UDID=$udid"; return
  fi
  capacity_guard
  if [ -z "$udid" ]; then
    disk_guard || { unlock; exit 1; }
    rt=$(ios_runtime); ty=$(ios_type)
    [ -z "$rt" ] || [ -z "$ty" ] && { unlock; echo "device: không tìm thấy iOS runtime/device type (Xcode → Settings → Components)"; exit 1; }
    udid=$(xcrun simctl create "$name" "$ty" "$rt" 2>&1) || { unlock; echo "device: simctl create lỗi: $udid"; exit 1; }
    echo "device: tạo simulator $name ($ty, $rt)"
  fi
  xcrun simctl boot "$udid" >/dev/null 2>&1
  rm -f "$QA/.devices-released"
  # hiện cửa sổ Simulator (-g: không giành focus); chạy ẩn thì không mở Simulator.app
  show_window && open -g -a Simulator --args -CurrentDeviceUDID "$udid" >/dev/null 2>&1
  reg_put "$udid" ios "$name"; conf_set "${K}_NAME" "$name"; conf_set "${K}_UDID" "$udid"
  unlock
  echo "device: bật ios#$n $name ($udid)…"
  ( xcrun simctl bootstatus "$udid" >/dev/null 2>&1 ) & local bp=$!
  while kill -0 $bp 2>/dev/null && [ $t -lt 240 ]; do sleep 2; t=$((t+2)); done
  if kill -0 $bp 2>/dev/null; then kill $bp 2>/dev/null; echo "device: $udid chưa boot xong sau 240s"; reg_del "$udid"; exit 1; fi
  ios_alive "$udid" || { echo "device: $udid không boot được"; reg_del "$udid"; exit 1; }
  echo "device: $udid sẵn sàng (${t}s)"; echo "IZI_IOS_UDID=$udid"
}

ios_down() {
  local n=${1:-1} K udid own
  K=$(key IOS "$n"); udid=$(conf_get "${K}_UDID")
  [ -z "$udid" ] && { echo "device: dự án chưa có ios#$n"; return 0; }
  own=$(owner_of "$udid")
  if [ -n "$own" ] && [ "$own" != "$PROJ" ]; then echo "device: $udid thuộc dự án $own — KHÔNG tắt"; return 3; fi
  if ios_alive "$udid"; then xcrun simctl shutdown "$udid" >/dev/null 2>&1; echo "device: đã tắt ios#$n $udid"; else echo "device: ios#$n $udid vốn đã tắt"; fi
  reg_del "$udid"
}

# ---------- chung ----------
alive() { case "$1" in emulator-*) android_alive "$1";; *) ios_alive "$1";; esac; }

gc() {
  local f id p
  for f in "$REG"/*.env; do
    [ -f "$f" ] || continue
    id=$(sed -n 's/^ID=//p' "$f"); p=$(sed -n 's/^PROJECT=//p' "$f")
    if [ ! -d "$p" ] || ! alive "$id"; then rm -f "$f"; fi
  done
}

mtime() { stat -f %m "$1" 2>/dev/null || stat -c %Y "$1" 2>/dev/null || echo 0; }

reap() { # [giờ] — tắt máy ảo bị bỏ quên của dự án khác
  local hrs=${1:-${IZI_REAP_HOURS:-3}} now p st last t f n=0 why
  case "$hrs" in ''|*[!0-9]*) hrs=3;; esac
  gc; now=$(date +%s)
  for p in $(sed -n 's/^PROJECT=//p' "$REG"/*.env 2>/dev/null | sort -u); do
    [ "$p" = "$PROJ" ] && continue
    [ -d "$p" ] || continue
    st=$(sed -n 's/^STATUS:[[:space:]]*//p' "$p/qa/STATE.md" 2>/dev/null | head -1 | awk '{print $1}')
    last=0
    for f in "$p/qa/STATE.md" "$p/qa/.devices" "$p/qa/.pm-sessions" "$p/qa/.agents"/*; do
      [ -e "$f" ] || continue; t=$(mtime "$f"); [ "$t" -gt "$last" ] && last=$t
    done
    why=""
    if [ "$st" = DONE ]; then why="đợt đã xong (STATUS: DONE)"
    elif [ $(( now - last )) -ge $(( hrs * 3600 )) ]; then why="không hoạt động $(( (now - last) / 3600 )) giờ"
    fi
    [ -z "$why" ] && continue
    echo "device: reap $p — $why"
    IZI_PROJECT_DIR="$p" bash "$0" down all 2>&1 | sed 's/^/  /'
    : > "$p/qa/.devices-released" 2>/dev/null; n=$((n+1))
  done
  echo "REAP: $n dự án"
}

slots() { # platform → danh sách n đã cấu hình
  local P; P=$(echo "$1" | tr '[:lower:]' '[:upper:]')
  [ -f "$CONF" ] || return 0
  sed -nE "s/^${P}([0-9]*)_(AVD|SERIAL|UDID|NAME)=.*/\1/p" "$CONF" | sed 's/^$/1/' | sort -un
}

mine() {
  local n id st any=0
  for n in $(slots android); do id=$(conf_get "$(key ANDROID "$n")_SERIAL"); st=tắt; android_alive "$id" && st=đang-chạy
    echo "android#$n $id $(conf_get "$(key ANDROID "$n")_AVD") $st"; any=1; done
  for n in $(slots ios); do id=$(conf_get "$(key IOS "$n")_UDID"); st=tắt; have_simctl && ios_alive "$id" && st=đang-chạy
    echo "ios#$n $id $(conf_get "$(key IOS "$n")_NAME") $st"; any=1; done
  [ $any = 0 ] && echo "(dự án chưa có máy ảo — bash qa/bin/device.sh up android)"
  return 0
}

list_all() {
  gc
  local s own line u
  echo "Máy ảo đang bật trên máy này:"
  for s in $(android_running); do
    own=$(owner_of "$s"); echo "  android $s $(android_avd_of "$s") — ${own:-KHÔNG ĐĂNG KÝ (người dùng/dự án khác bật tay — không đụng)}$([ "$own" = "$PROJ" ] && echo ' (dự án này)')"
  done
  if have_simctl; then
    xcrun simctl list devices 2>/dev/null | grep '(Booted)' | while read -r line; do
      u=$(echo "$line" | sed -E 's/.*\(([0-9A-F-]{36})\).*/\1/'); own=$(owner_of "$u")
      echo "  ios $u $(echo "$line" | sed -E 's/ \([0-9A-F-]{36}\).*//') — ${own:-KHÔNG ĐĂNG KÝ (không đụng)}$([ "$own" = "$PROJ" ] && echo ' (dự án này)')"
    done
  fi
}

count() {
  gc
  local my=0 other=0 unowned=0 s own u
  for s in $(android_running); do own=$(owner_of "$s")
    if [ "$own" = "$PROJ" ]; then my=$((my+1)); elif [ -n "$own" ]; then other=$((other+1)); else unowned=$((unowned+1)); fi; done
  if have_simctl; then
    for u in $(xcrun simctl list devices 2>/dev/null | grep '(Booted)' | sed -E 's/.*\(([0-9A-F-]{36})\).*/\1/'); do own=$(owner_of "$u")
      if [ "$own" = "$PROJ" ]; then my=$((my+1)); elif [ -n "$own" ]; then other=$((other+1)); else unowned=$((unowned+1)); fi; done
  fi
  echo "MY_DEVICES=$my"; echo "OTHER_DEVICES=$other"; echo "UNOWNED_DEVICES=$unowned"
}

envline() {
  local s u
  s=$(conf_get ANDROID_SERIAL); u=$(conf_get IOS_UDID)
  [ -n "$s" ] && echo "export ANDROID_SERIAL=$s   # adb/gradle/flutter chỉ đụng máy này"
  [ -n "$u" ] && echo "export IZI_IOS_UDID=$u     # xcrun simctl … \$IZI_IOS_UDID (KHÔNG dùng 'booted')"
  [ -z "$s$u" ] && echo "# dự án chưa có máy ảo — bash qa/bin/device.sh up android"
  return 0
}

plan() {
  echo "Dự án:     $PROJ"
  echo "Tên máy:   $BASE (máy thứ 2: $BASE-2)"
  echo "Android:   AVD $(conf_get ANDROID_AVD | grep . || echo "$BASE") → cổng $(android_port 1) · image $(android_image || echo '?') · avdmanager ${AVDM:-không có}"
  if have_simctl; then echo "iOS:       $(conf_get IOS_NAME | grep . || echo "$BASE") → $(ios_type) · $(ios_runtime)"; else echo "iOS:       không có xcrun simctl"; fi
  echo "Cấu hình:  $CONF"; echo "Sổ chung:  $REG"
}

adopt() { # platform id [n]
  local plat=$1 id=$2 n=${3:-1} own
  case "$plat" in
    android)
      avd_exists "$id" || { echo "device: không có AVD $id"; exit 1; }
      local s; if s=$(android_serial_of_avd "$id"); then own=$(owner_of "$s"); [ -n "$own" ] && [ "$own" != "$PROJ" ] && { echo "device: $id đang thuộc $own"; exit 3; }; fi
      conf_set "$(key ANDROID "$n")_AVD" "$id"; conf_del "$(key ANDROID "$n")_SERIAL"; conf_del "$(key ANDROID "$n")_PORT"
      echo "device: android#$n của dự án = AVD $id (bật bằng: device.sh up android $n)";;
    ios)
      local u; u=$(echo "$id" | grep -Eo '[0-9A-F-]{36}' || ios_udid_by_name "$id")
      [ -z "$u" ] && { echo "device: không thấy simulator $id"; exit 1; }
      own=$(owner_of "$u"); [ -n "$own" ] && [ "$own" != "$PROJ" ] && { echo "device: $u đang thuộc $own"; exit 3; }
      conf_set "$(key IOS "$n")_UDID" "$u"; conf_set "$(key IOS "$n")_NAME" "$(ios_line "$u" | sed -E 's/^ *//; s/ \([0-9A-F-]{36}\).*//')"
      echo "device: ios#$n của dự án = $u";;
    *) exit 2;;
  esac
}

del() { # platform [n]
  local plat=$1 n=${2:-1} name u
  case "$plat" in
    android) android_down "$n"; name=$(conf_get "$(key ANDROID "$n")_AVD")
      case "$name" in izi-*) { [ -n "$AVDM" ] && "$AVDM" delete avd -n "$name" >/dev/null 2>&1; } || rm -rf "$AVD_HOME/$name.avd" "$AVD_HOME/$name.ini"; echo "device: đã xoá AVD $name";;
        *) echo "device: $name không do team tạo — chỉ bỏ liên kết, không xoá";; esac
      for k in AVD SERIAL PORT; do conf_del "$(key ANDROID "$n")_$k"; done;;
    ios) ios_down "$n"; u=$(conf_get "$(key IOS "$n")_UDID"); name=$(conf_get "$(key IOS "$n")_NAME")
      case "$name" in izi-*) xcrun simctl delete "$u" >/dev/null 2>&1 && echo "device: đã xoá simulator $name";;
        *) echo "device: $name không do team tạo — chỉ bỏ liên kết, không xoá";; esac
      for k in UDID NAME; do conf_del "$(key IOS "$n")_$k"; done;;
    *) exit 2;;
  esac
}

cmd=${1:-mine}; shift 2>/dev/null || true
case "$cmd" in
  up)     case "${1:-}" in android) android_up "${2:-1}";; ios) ios_up "${2:-1}";; *) echo "dùng: device.sh up android|ios [n]"; exit 2;; esac;;
  down)   case "${1:-all}" in
            android) if [ -n "${2:-}" ]; then android_down "$2"; else for n in $(slots android); do android_down "$n"; done; fi;;
            ios) if [ -n "${2:-}" ]; then ios_down "$2"; else for n in $(slots ios); do ios_down "$n"; done; fi;;
            all) for n in $(slots android); do android_down "$n"; done; if have_simctl; then for n in $(slots ios); do ios_down "$n"; done; fi;;
            *) exit 2;; esac;;
  delete) [ -n "${1:-}" ] || { echo "dùng: device.sh delete android|ios [n]"; exit 2; }; del "$1" "${2:-1}";;
  adopt)  [ -n "${2:-}" ] || { echo "dùng: device.sh adopt android <avd> | ios <udid|tên> [n]"; exit 2; }; adopt "$1" "$2" "${3:-1}";;
  mine)   mine;;
  list)   list_all;;
  env)    envline;;
  plan)   plan;;
  count)  count;;
  gc)     gc; echo "device: đã dọn sổ đăng ký";;
  reap)   reap "${1:-}";;
  *) sed -n '2,20p' "$0"; exit 2;;
esac
