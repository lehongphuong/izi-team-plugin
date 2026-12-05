#!/usr/bin/env bash
# capacity.sh [thư mục qa] — đo tài nguyên máy (CPU, RAM, tải, emulator, việc nặng đang chạy) và đề xuất
# bao nhiêu việc nặng / agent được chạy cùng lúc. In ra màn hình và ghi <qa>/.capacity (KEY=VALUE) cho
# điều phối và heavy.sh đọc. Chạy < 1 giây, gọi thoải mái mỗi lần điểm danh.
QA=${1:-qa}
OS=$(uname)

if [ "$OS" = Darwin ]; then
  CORES=$(sysctl -n hw.ncpu)
  RAM_GB=$(( $(sysctl -n hw.memsize) / 1073741824 ))
  FREE_PCT=$(memory_pressure -Q 2>/dev/null | awk -F': ' '/free percentage/{gsub(/%/,"",$2); print $2+0}')
  LOAD=$(sysctl -n vm.loadavg | awk '{print $3}')   # tải 5 phút
  SWAP_MB=$(sysctl -n vm.swapusage 2>/dev/null | awk '{for(i=1;i<=NF;i++) if($i=="used"){v=$(i+2); sub(/M/,"",v); print int(v)}}')
  # % CPU đang dùng thật (tổng %cpu mọi tiến trình / số nhân) — load average của macOS tính cả luồng chờ đĩa nên hay cao ảo
  CPU_BUSY=$(ps -A -o %cpu= 2>/dev/null | awk -v c="$(sysctl -n hw.ncpu)" '{s+=$1} END{v=int(s/c); print (v>100?100:v)}')
else
  CORES=$(nproc 2>/dev/null || echo 4)
  RAM_GB=$(awk '/MemTotal/{print int($2/1048576)}' /proc/meminfo)
  AVAIL_KB=$(awk '/MemAvailable/{print $2}' /proc/meminfo)
  FREE_PCT=$(awk -v a="$AVAIL_KB" '/MemTotal/{print int(a*100/$2)}' /proc/meminfo)
  LOAD=$(cut -d' ' -f2 /proc/loadavg)
  SWAP_MB=$(awk '/SwapTotal/{t=$2} /SwapFree/{f=$2} END{print int((t-f)/1024)}' /proc/meminfo)
  # % CPU dùng trong 0,5 giây (đọc /proc/stat hai lần)
  a=$(awk '/^cpu /{print $2+$3+$4+$6+$7+$8, $5}' /proc/stat); sleep 0.5; b=$(awk '/^cpu /{print $2+$3+$4+$6+$7+$8, $5}' /proc/stat)
  CPU_BUSY=$(echo "$a $b" | awk '{u=$3-$1; i=$4-$2; print (u+i>0)? int(u*100/(u+i)) : 0}')
fi
FREE_PCT=${FREE_PCT:-50}; SWAP_MB=${SWAP_MB:-0}; CPU_BUSY=${CPU_BUSY:-0}; RAM_GB=${RAM_GB:-8}; CORES=${CORES:-4}
AVAIL_GB=$(( RAM_GB * FREE_PCT / 100 ))

EMULATORS=$(pgrep -f 'qemu-system|emulator64-' 2>/dev/null | wc -l | tr -d ' ')
SIMULATORS=$(xcrun simctl list devices booted 2>/dev/null | grep -c Booted || true)
# máy ảo của dự án này / của dự án khác / không đăng ký (người dùng bật tay) — theo sổ đăng ký của device.sh
MY_DEVICES=0; OTHER_DEVICES=0; UNOWNED_DEVICES=0
DEV_SH="$(dirname "$0")/device.sh"
[ -f "$DEV_SH" ] && eval "$(bash "$DEV_SH" count 2>/dev/null | grep -E '^(MY|OTHER|UNOWNED)_DEVICES=[0-9]+$')"
# việc nặng đang chạy (build/test/compile) — của team hay của người dùng đều tính
HEAVY_RUNNING=$(ps -axo command 2>/dev/null | grep -E 'GradleDaemon|gradlew|xcodebuild|flutter_tools.snapshot (build|test|analyze)|dart .*(test|analyze)|jest|vitest|tsc( |$)|next build|vite build|webpack|docker build|pod install' | grep -v grep | wc -l | tr -d ' ')
HEAVY_QUEUED=$(ls -d "${TMPDIR:-/tmp}/izi-heavy-$(id -u)"/slot-* 2>/dev/null | wc -l | tr -d ' ')

# mức áp lực: critical → không giao gì mới; warn → chỉ việc nhẹ; normal → giao theo năng lực
LOAD_INT=$(printf '%.0f' "$LOAD" 2>/dev/null || echo 0)
# CPU tính theo % dùng thật; load average chỉ tính khi CPU cũng gần kín (tránh "quá tải" ảo do chờ đĩa)
PRESSURE=normal; WHY=""
add_why() { WHY="${WHY:+$WHY, }$1"; }
[ "$FREE_PCT" -lt 30 ] && { PRESSURE=warn; add_why "RAM trống ${FREE_PCT}%"; }
[ "$CPU_BUSY" -ge 85 ] && { PRESSURE=warn; add_why "CPU ${CPU_BUSY}%"; }
if [ "$FREE_PCT" -lt 15 ]; then PRESSURE=critical; WHY="RAM trống ${FREE_PCT}%"; fi
if [ "$SWAP_MB" -gt $(( RAM_GB * 1024 / 4 )) ]; then PRESSURE=critical; add_why "swap ${SWAP_MB} MB"; fi
if [ "$CPU_BUSY" -ge 95 ] && [ "$LOAD_INT" -gt $(( CORES * 2 )) ]; then PRESSURE=critical; add_why "CPU ${CPU_BUSY}% + tải $LOAD"; fi
# đĩa: < IZI_DISK_MIN_GB (30) → warn + tự dọn (worktree/DerivedData của dự án này); < 10 GB → critical
DISK_FREE_GB=$(df -Pk "$HOME" 2>/dev/null | awk 'NR==2{print int($4/1048576)}'); DISK_FREE_GB=${DISK_FREE_GB:-999}
DISK_SH="$(dirname "$0")/disk.sh"
if [ "$DISK_FREE_GB" -lt "${IZI_DISK_MIN_GB:-30}" ] && [ -f "$DISK_SH" ] && [ ! -e "${TMPDIR:-/tmp}/izi-disk-auto-$(id -u)" ] ; then
  : > "${TMPDIR:-/tmp}/izi-disk-auto-$(id -u)"   # chạy nền, tối đa một lần mỗi lúc
  ( nohup bash "$DISK_SH" auto </dev/null >"${TMPDIR:-/tmp}/izi-disk-auto.log" 2>&1; rm -f "${TMPDIR:-/tmp}/izi-disk-auto-$(id -u)" ) >/dev/null 2>&1 &
fi
if [ "$DISK_FREE_GB" -lt 10 ]; then PRESSURE=critical; add_why "đĩa trống ${DISK_FREE_GB} GB"
elif [ "$DISK_FREE_GB" -lt "${IZI_DISK_MIN_GB:-30}" ]; then [ "$PRESSURE" = normal ] && PRESSURE=warn; add_why "đĩa trống ${DISK_FREE_GB} GB (đang tự dọn)"; fi

# một việc nặng ~3 GB RAM + ~4 nhân; giữ 4 GB cho người dùng và emulator đang chạy
by_mem=$(( (RAM_GB - 4 - EMULATORS * 4 - SIMULATORS * 2) / 3 ))
by_cpu=$(( CORES / 4 ))
HEAVY_SLOTS=$(( by_mem < by_cpu ? by_mem : by_cpu ))
[ "$HEAVY_SLOTS" -gt 4 ] && HEAVY_SLOTS=4
[ "$HEAVY_SLOTS" -lt 1 ] && HEAVY_SLOTS=1

# số dev song song (dev nặng nhất vì chạy test/build); QA mỗi thiết bị một agent nên tính theo thiết bị
MAX_DEV=$(( HEAVY_SLOTS + 2 )); [ "$MAX_DEV" -gt 5 ] && MAX_DEV=5
MAX_AGENTS=$(( RAM_GB / 4 )); [ "$MAX_AGENTS" -gt 8 ] && MAX_AGENTS=8; [ "$MAX_AGENTS" -lt 3 ] && MAX_AGENTS=3
# dự án này được bật thêm bao nhiêu máy ảo (tối đa 2/dự án): mỗi cái ~4 GB, sau khi bật vẫn còn ≥25% RAM trống.
# Đã tính cả máy ảo của dự án khác đang chạy (chúng đã ăn vào RAM trống).
room=$(( (AVAIL_GB - RAM_GB / 4) / 4 )); [ "$room" -lt 0 ] && room=0
DEVICE_ROOM=$(( 2 - MY_DEVICES )); [ "$DEVICE_ROOM" -gt "$room" ] && DEVICE_ROOM=$room; [ "$DEVICE_ROOM" -lt 0 ] && DEVICE_ROOM=0
# BOTH_DEVICES = dự án được giữ 2 máy ảo cùng lúc (2 Android, hoặc Android + iOS khi NỀN TẢNG là cả hai)
BOTH_DEVICES=no; [ "$RAM_GB" -ge 16 ] && [ $(( MY_DEVICES + DEVICE_ROOM )) -ge 2 ] && BOTH_DEVICES=yes
case $PRESSURE in
  warn) MAX_AGENTS=$(( MAX_AGENTS / 2 )); DEVICE_ROOM=0; MAX_DEV=$(( MAX_DEV > 2 ? 2 : MAX_DEV ));
        ADVICE="máy đang nặng: chỉ giao việc nhẹ (ba, reviewer, designer, đọc log); không mở dev/thiết bị/build mới";;
  critical) MAX_AGENTS=0; MAX_DEV=0; DEVICE_ROOM=0;
        ADVICE="máy quá tải: KHÔNG giao việc mới, chờ việc đang chạy xong; tắt máy ảo CỦA DỰ ÁN NÀY không ai giữ (device.sh down), không đụng máy ảo dự án khác";;
  *) ADVICE="bình thường: giao theo mục TẬN DỤNG NHÂN SỰ";;
esac

OUT="CORES=$CORES
RAM_GB=$RAM_GB
FREE_PCT=$FREE_PCT
AVAIL_GB=$AVAIL_GB
LOAD=$LOAD
CPU_BUSY=$CPU_BUSY
SWAP_MB=$SWAP_MB
EMULATORS=$EMULATORS
SIMULATORS=$SIMULATORS
MY_DEVICES=$MY_DEVICES
OTHER_DEVICES=$OTHER_DEVICES
UNOWNED_DEVICES=$UNOWNED_DEVICES
DEVICE_ROOM=$DEVICE_ROOM
HEAVY_RUNNING=$HEAVY_RUNNING
HEAVY_QUEUED=$HEAVY_QUEUED
DISK_FREE_GB=$DISK_FREE_GB
PRESSURE=$PRESSURE
PRESSURE_WHY=\"$WHY\"
HEAVY_SLOTS=$HEAVY_SLOTS
MAX_DEV=$MAX_DEV
MAX_AGENTS=$MAX_AGENTS
BOTH_DEVICES=$BOTH_DEVICES
ADVICE=\"$ADVICE\""
[ -d "$QA" ] && printf '%s\n' "$OUT" > "$QA/.capacity"
echo "🖥  $CORES nhân · RAM $RAM_GB GB (trống ${FREE_PCT}% ≈ ${AVAIL_GB} GB) · CPU ${CPU_BUSY}% · tải $LOAD · swap ${SWAP_MB} MB · emulator $EMULATORS · simulator $SIMULATORS (dự án này $MY_DEVICES · dự án khác $OTHER_DEVICES · bật tay $UNOWNED_DEVICES) · việc nặng đang chạy $HEAVY_RUNNING · đĩa trống ${DISK_FREE_GB} GB"
echo "→ PRESSURE=$PRESSURE${WHY:+ ($WHY)} · HEAVY_SLOTS=$HEAVY_SLOTS · MAX_DEV=$MAX_DEV · MAX_AGENTS=$MAX_AGENTS · BOTH_DEVICES=$BOTH_DEVICES · DEVICE_ROOM=$DEVICE_ROOM"
echo "→ $ADVICE"
