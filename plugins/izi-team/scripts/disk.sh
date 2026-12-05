#!/usr/bin/env bash
# disk.sh — dọn đĩa sau khi team làm xong: worktree, DerivedData, máy ảo izi-* bỏ quên, cache build.
# Mọi lệnh KHÔNG làm mất code: chỉ xoá worktree sạch (không thay đổi chưa commit) mà commit đã nằm trong
# nhánh base hoặc đã có trên remote; chỉ xoá máy ảo tên izi-* (team tạo, `device.sh up` tự tạo lại).
#
#   bash qa/bin/disk.sh status                  dung lượng trống + phần team chiếm (worktree, máy ảo, DerivedData)
#   bash qa/bin/disk.sh wt [--dry]              gỡ worktree đã xong của DỰ ÁN NÀY (.izi-wt/*, .claude/worktrees/*)
#   bash qa/bin/disk.sh derived [--dry]         xoá DerivedData của workspace không còn tồn tại (worktree đã gỡ)
#   bash qa/bin/disk.sh devices [ngày] [--dry]  xoá AVD/simulator izi-* đang tắt mà dự án đã DONE/mất, hoặc
#                                               không dùng ≥ ngày (mặc định IZI_DEVICE_IDLE_DAYS=7)
#   bash qa/bin/disk.sh caches [--dry]          cache build dùng chung (DerivedData, gradle build-cache/transforms,
#                                               simulator hỏng, npm) — tự tạo lại, build sau chậm hơn chút
#   bash qa/bin/disk.sh auto                    wt + derived; đĩa trống < IZI_DISK_MIN_GB (30) → thêm devices 2
#                                               ngày + caches. Hook Stop gọi khi STATUS: DONE; devops gọi sau deploy.
#   bash qa/bin/disk.sh free                    in số GB trống (capacity.sh, device.sh đọc)
#
# Biến: IZI_PROJECT_DIR, IZI_BASE (nhánh base, mặc định origin/develop → origin/main → origin/master),
# IZI_WT_MIN_AGE_MIN (worktree phải ngừng sửa ≥ N phút mới gỡ, mặc định 30 — tránh gỡ worktree agent đang dùng),
# IZI_WT_STALE_DAYS (worktree chưa merge nhưng đã push lên remote, ngừng ≥ N ngày thì gỡ, mặc định 3).

set -u
export GIT_OPTIONAL_LOCKS=0   # git status không ghi lại index → không làm "trẻ hoá" mốc sửa của worktree
DRY=0; ARGS=()
for a in "$@"; do [ "$a" = --dry ] && DRY=1 || ARGS+=("$a"); done
set -- "${ARGS[@]+"${ARGS[@]}"}"

run() { if [ $DRY = 1 ]; then echo "  (dry) $*"; else "$@"; fi; }
gb_free() { df -Pk "${1:-$HOME}" 2>/dev/null | awk 'NR==2{print int($4/1048576)}'; }
kb_of() { du -sk "$1" 2>/dev/null | awk '{print $1+0}'; }
human() { awk -v k="${1:-0}" 'BEGIN{ if (k>=1048576) printf "%.1f GB", k/1048576; else printf "%d MB", k/1024 }'; }
mtime() { stat -f %m "$1" 2>/dev/null || stat -c %Y "$1" 2>/dev/null || echo 0; }
NOW=$(date +%s)
FREED=0

proj_dir() {
  if [ -n "${IZI_PROJECT_DIR:-}" ]; then (cd "$IZI_PROJECT_DIR" 2>/dev/null && pwd -P) && return; fi
  local c; c=$(git rev-parse --path-format=absolute --git-common-dir 2>/dev/null) && [ -n "$c" ] && { (cd "$(dirname "$c")" && pwd -P); return; }
  pwd -P
}

# ---------- worktree ----------
base_ref() {
  local p=$1 r
  for r in ${IZI_BASE:-} origin/develop origin/main origin/master develop main master; do
    git -C "$p" rev-parse --verify -q "$r^{commit}" >/dev/null && { echo "$r"; return; }
  done
}

# 0 = mọi commit của worktree đã có ở base (merge thường, --no-ff, hoặc cherry-pick/squash cùng patch)
merged_into() { # wt base
  git -C "$1" merge-base --is-ancestor HEAD "$2" 2>/dev/null && return 0
  local left; left=$(git -C "$1" cherry "$2" HEAD 2>/dev/null | grep -c '^+')
  [ "${left:-1}" = 0 ]
}
on_remote() { [ -n "$(git -C "$1" branch -r --contains HEAD 2>/dev/null | head -1)" ]; }

wt_last_touch() { # mốc sửa gần nhất: index của worktree (git add/commit/checkout) hoặc HEAD
  local gd t1 t2; gd=$(git -C "$1" rev-parse --absolute-git-dir 2>/dev/null) || { mtime "$1"; return; }
  t1=$(mtime "$gd/index"); t2=$(mtime "$gd/HEAD"); [ "$t1" -gt "$t2" ] && echo "$t1" || echo "$t2"
}

wt() {
  local P base wt why n=0 kept=0 kb age last stale_s min_s br
  P=$(proj_dir)
  git -C "$P" rev-parse --git-dir >/dev/null 2>&1 || { echo "disk: $P không phải git repo — bỏ qua worktree"; return 0; }
  git -C "$P" fetch -q origin 2>/dev/null
  base=$(base_ref "$P")
  min_s=$(( ${IZI_WT_MIN_AGE_MIN:-30} * 60 )); stale_s=$(( ${IZI_WT_STALE_DAYS:-3} * 86400 ))
  git -C "$P" worktree prune 2>/dev/null
  while IFS= read -r wt; do
    case "$wt" in "$P/.izi-wt/"*|"$P/.claude/worktrees/"*) ;; *) continue;; esac
    [ -d "$wt" ] || continue
    last=$(wt_last_touch "$wt"); age=$(( NOW - last ))
    if [ "$age" -lt "$min_s" ]; then kept=$((kept+1)); continue; fi                       # agent có thể đang dùng
    if [ -n "$(git -C "$wt" status --porcelain --untracked-files=normal 2>/dev/null | head -1)" ]; then
      echo "  giữ ${wt#"$P/"} — còn thay đổi chưa commit"; kept=$((kept+1)); continue; fi
    why=""
    if [ -n "$base" ] && merged_into "$wt" "$base"; then why="đã vào $base"
    elif on_remote "$wt" && [ "$age" -ge "$stale_s" ]; then why="đã push, ngừng $(( age / 86400 )) ngày"
    fi
    [ -z "$why" ] && { kept=$((kept+1)); continue; }
    kb=$(kb_of "$wt"); br=$(git -C "$wt" symbolic-ref -q --short HEAD 2>/dev/null)
    echo "  gỡ ${wt#"$P/"} ($(human "$kb"), $why)"
    if [ $DRY = 0 ]; then
      git -C "$P" worktree remove --force "$wt" 2>/dev/null || { rm -rf "$wt"; git -C "$P" worktree prune; }
      # nhánh local đã merge thì xoá luôn (-d từ chối nếu chưa merge → an toàn)
      [ -n "$br" ] && case "$why" in "đã vào"*) git -C "$P" branch -d "$br" >/dev/null 2>&1;; esac
    fi
    FREED=$((FREED + kb)); n=$((n+1))
  done < <(git -C "$P" worktree list --porcelain 2>/dev/null | sed -n 's/^worktree //p')
  rmdir "$P/.izi-wt" "$P/.claude/worktrees" 2>/dev/null
  echo "WT: gỡ $n · giữ $kept${base:+ · base $base}"
}

# ---------- DerivedData ----------
DD="$HOME/Library/Developer/Xcode/DerivedData"
derived() {
  [ -d "$DD" ] || { echo "DERIVED: không có"; return 0; }
  local d ws n=0 kb
  for d in "$DD"/*/; do
    d=${d%/}; [ -f "$d/info.plist" ] || continue
    ws=$(/usr/libexec/PlistBuddy -c 'Print :WorkspacePath' "$d/info.plist" 2>/dev/null) || continue
    [ -n "$ws" ] && [ -e "$ws" ] && continue
    kb=$(kb_of "$d"); echo "  xoá DerivedData $(basename "$d") ($(human "$kb"); ${ws:-?} không còn)"
    run rm -rf "$d"; FREED=$((FREED + kb)); n=$((n+1))
  done
  echo "DERIVED: xoá $n"
}

# ---------- máy ảo izi-* ----------
REG="$HOME/.izi-team/devices"
AVD_HOME="${ANDROID_AVD_HOME:-$HOME/.android/avd}"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}"
ADB=$(command -v adb 2>/dev/null || echo "$SDK/platform-tools/adb")

owner_project() { # tên máy → thư mục dự án (theo sổ chủ máy do device.sh ghi), rỗng nếu không biết
  sed -n 's/^PROJECT=//p' "$REG/owners/$1" 2>/dev/null | tail -1
}
project_done() { grep -qE '^STATUS:[[:space:]]*DONE' "$1/qa/STATE.md" 2>/dev/null; }
running_avds() { local s; for s in $("$ADB" devices 2>/dev/null | awk 'NR>1 && $1 ~ /^emulator-/ {print $1}'); do
  "$ADB" -s "$s" emu avd name 2>/dev/null | head -1 | tr -d '\r'; done; }

device_why() { # tên last_used → lý do xoá hoặc rỗng
  local name=$1 last=$2 days=$3 p
  p=$(owner_project "$name")
  if [ -n "$p" ] && [ ! -d "$p" ]; then echo "dự án không còn"; return; fi
  if [ -n "$p" ] && project_done "$p" && [ $(( NOW - last )) -ge 3600 ]; then echo "dự án đã DONE"; return; fi
  [ $(( NOW - last )) -ge $(( days * 86400 )) ] && echo "không dùng $(( (NOW - last) / 86400 )) ngày"
}

devices() {
  local days=${1:-${IZI_DEVICE_IDLE_DAYS:-7}} f name last why kb run n=0 udid line
  case "$days" in ''|*[!0-9]*) days=7;; esac
  run=$(running_avds)
  for f in "$AVD_HOME"/izi-*.ini; do
    [ -f "$f" ] || continue; name=$(basename "$f" .ini)
    printf '%s\n' "$run" | grep -qx "$name" && continue
    last=$(mtime "$AVD_HOME/$name.avd/userdata-qemu.img"); [ "$last" = 0 ] && last=$(mtime "$AVD_HOME/$name.avd")
    why=$(device_why "$name" "$last" "$days"); [ -z "$why" ] && continue
    kb=$(kb_of "$AVD_HOME/$name.avd"); echo "  xoá AVD $name ($(human "$kb"), $why)"
    run rm -rf "$AVD_HOME/$name.avd" "$f"; FREED=$((FREED + kb)); n=$((n+1))
  done
  # AVD mồ côi: thư mục .avd không có .ini
  for f in "$AVD_HOME"/izi-*.avd; do
    [ -d "$f" ] && [ ! -f "${f%.avd}.ini" ] || continue
    kb=$(kb_of "$f"); echo "  xoá AVD mồ côi $(basename "$f") ($(human "$kb"))"; run rm -rf "$f"; FREED=$((FREED + kb)); n=$((n+1))
  done
  if command -v xcrun >/dev/null 2>&1; then
    while IFS= read -r line; do
      name=$(echo "$line" | sed -E 's/^ *//; s/ \([0-9A-F-]{36}\).*//'); udid=$(echo "$line" | sed -E 's/.*\(([0-9A-F-]{36})\).*/\1/')
      echo "$line" | grep -q '(Booted)' && continue
      local dir="$HOME/Library/Developer/CoreSimulator/Devices/$udid"
      last=$(mtime "$dir/device.plist"); local t2; t2=$(mtime "$dir/data"); [ "$t2" -gt "$last" ] && last=$t2
      why=$(device_why "$name" "$last" "$days"); [ -z "$why" ] && continue
      kb=$(kb_of "$dir"); echo "  xoá simulator $name ($(human "$kb"), $why)"
      run xcrun simctl delete "$udid"; FREED=$((FREED + kb)); n=$((n+1))
    done < <(xcrun simctl list devices 2>/dev/null | grep -E '^ +izi-' )
  fi
  echo "DEVICES: xoá $n (giữ máy đang bật và máy không phải izi-*)"
}

# ---------- cache dùng chung ----------
caches() {
  local d kb
  for d in "$DD" "$HOME/.gradle/caches/build-cache-1" "$HOME/.gradle/caches/transforms-3" "$HOME/.gradle/caches/transforms-4" \
           "$HOME/Library/Developer/CoreSimulator/Caches" "$HOME/Library/Caches/com.apple.dt.Xcode"; do
    [ -d "$d" ] || continue
    kb=$(kb_of "$d"); [ "$kb" -lt 1024 ] && continue
    echo "  xoá cache ${d/#$HOME/~} ($(human "$kb"))"; run rm -rf "$d"; FREED=$((FREED + kb))
  done
  local g; for g in "$HOME"/.gradle/caches/[0-9]*/transforms; do
    [ -d "$g" ] || continue; kb=$(kb_of "$g"); echo "  xoá cache ${g/#$HOME/~} ($(human "$kb"))"; run rm -rf "$g"; FREED=$((FREED + kb)); done
  command -v xcrun >/dev/null 2>&1 && run xcrun simctl delete unavailable 2>/dev/null
  command -v npm >/dev/null 2>&1 && [ $DRY = 0 ] && npm cache clean --force >/dev/null 2>&1
  echo "CACHES: xong"
}

status() {
  local P kb t=0 f; P=$(proj_dir)
  echo "Đĩa trống: $(gb_free) GB"
  kb=0; for f in "$P/.izi-wt" "$P/.claude/worktrees"; do [ -d "$f" ] && kb=$((kb + $(kb_of "$f"))); done
  echo "Worktree dự án này: $(human $kb)"
  kb=0; for f in "$AVD_HOME"/izi-*.avd; do [ -d "$f" ] && kb=$((kb + $(kb_of "$f"))); done; echo "AVD izi-*: $(human $kb)"
  [ -d "$DD" ] && echo "DerivedData: $(human "$(kb_of "$DD")")"
}

summary() { echo "DISK: giải phóng ~$(human $FREED)$([ $DRY = 1 ] && echo ' (dry)') · trống $(gb_free) GB"; }

cmd=${1:-status}; shift 2>/dev/null || true
case "$cmd" in
  status)  status;;
  free)    gb_free;;
  wt)      wt; summary;;
  derived) derived; summary;;
  devices) devices "${1:-}"; summary;;
  caches)  caches; summary;;
  auto)    wt; derived
           if [ "$(gb_free)" -lt "${IZI_DISK_MIN_GB:-30}" ]; then echo "disk: đĩa trống < ${IZI_DISK_MIN_GB:-30} GB → dọn thêm máy ảo + cache"; devices 2; caches; fi
           summary;;
  *) sed -n '2,20p' "$0"; exit 2;;
esac
