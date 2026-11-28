#!/usr/bin/env bash
# heavy.sh <lệnh…> — chạy một việc NẶNG (build, test suite, tsc, analyze, pod install, docker build) qua hàng đợi
# chung của cả máy, để nhiều agent (kể cả ở dự án khác) không cùng lúc build làm đứng máy.
#   bash qa/bin/heavy.sh fvm flutter test
#   bash qa/bin/heavy.sh npx jest src/orders
# Số chỗ = HEAVY_SLOTS trong qa/.capacity (capacity.sh) hoặc IZI_HEAVY_SLOTS, mặc định 2.
# Chờ tối đa IZI_HEAVY_WAIT giây (mặc định 240) — quá thì thoát mã 75 kèm danh sách việc đang giữ chỗ:
# agent làm việc nhẹ khác (đọc code, viết Nhật ký) rồi chạy lại, KHÔNG chạy lệnh thẳng để lách hàng đợi.
# Mã thoát = mã thoát của lệnh.
[ $# -eq 0 ] && { echo "dùng: heavy.sh <lệnh…>"; exit 2; }
SLOTS=${IZI_HEAVY_SLOTS:-$(sed -n 's/^HEAVY_SLOTS=//p' qa/.capacity 2>/dev/null)}
SLOTS=${SLOTS:-2}
WAIT=${IZI_HEAVY_WAIT:-240}
DIR="${TMPDIR:-/tmp}/izi-heavy-$(id -u)"
mkdir -p "$DIR"

free_pct() {
  if [ "$(uname)" = Darwin ]; then memory_pressure -Q 2>/dev/null | awk -F': ' '/free percentage/{gsub(/%/,"",$2); print $2+0}'
  else awk '/MemTotal/{t=$2} /MemAvailable/{a=$2} END{print int(a*100/t)}' /proc/meminfo; fi
}
holders() { for d in "$DIR"/slot-*; do [ -f "$d/cmd" ] && printf '  • %s (%ss)\n' "$(cut -c1-80 "$d/cmd")" $(( $(date +%s) - $(cat "$d/since" 2>/dev/null || date +%s) )); done; }

start=$(date +%s); slot=""; said=0
while :; do
  fp=$(free_pct); fp=${fp:-50}
  for i in $(seq 1 "$SLOTS"); do
    d="$DIR/slot-$i"
    # khoá mồ côi (agent bị huỷ giữa chừng) → dọn
    if [ -d "$d" ]; then p=$(cat "$d/pid" 2>/dev/null); if [ -z "$p" ] || ! kill -0 "$p" 2>/dev/null; then rm -rf "$d"; fi; fi
    # RAM trống < 12% → chỉ cho chạy một việc nặng (chỗ 1)
    [ "$fp" -lt 12 ] && [ "$i" -gt 1 ] && continue
    if mkdir "$d" 2>/dev/null; then
      echo $$ > "$d/pid"; echo "$*" > "$d/cmd"; date +%s > "$d/since"; slot=$d; break 2
    fi
  done
  now=$(date +%s)
  if [ $(( now - start )) -ge "$WAIT" ]; then
    echo "IZI_BUSY: chờ ${WAIT}s chưa tới lượt — máy đang chạy $SLOTS việc nặng (RAM trống ${fp}%):"
    holders
    echo "→ làm việc nhẹ khác rồi chạy lại đúng lệnh này; KHÔNG chạy lệnh thẳng."
    exit 75
  fi
  if [ $(( now - said )) -ge 30 ]; then said=$now; echo "⏳ đợi chỗ chạy việc nặng ($SLOTS chỗ đang bận, RAM trống ${fp}%)…"; fi
  sleep 3
done
trap 'rm -rf "$slot"' EXIT
trap 'rm -rf "$slot"; exit 130' INT TERM
[ $(( $(date +%s) - start )) -gt 5 ] && echo "▶ tới lượt sau $(( $(date +%s) - start ))s: $*"
"$@"
