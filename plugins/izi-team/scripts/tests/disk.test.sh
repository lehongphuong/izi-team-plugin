#!/usr/bin/env bash
# Test disk.sh wt: chỉ gỡ worktree sạch + (đã vào base | đã push và cũ); giữ worktree bẩn, chưa push, vừa sửa.
# Chạy: bash scripts/tests/disk.test.sh
set -u
HERE=$(cd "$(dirname "$0")/.." && pwd)
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
PASS=0; FAIL=0
ok() { if eval "$2"; then PASS=$((PASS+1)); else FAIL=$((FAIL+1)); echo "FAIL: $1"; fi; }
export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@t GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@t
g() { git -C "$@" >/dev/null 2>&1; }
git init -q --bare "$T/origin.git"
git init -q -b develop "$T/p"; P=$(cd "$T/p" && pwd -P)
echo a > "$P/a"; g "$P" add a; g "$P" commit -m init; g "$P" remote add origin "$T/origin.git"; g "$P" push -u origin develop
mk() { g "$P" worktree add "$P/.izi-wt/$1" -b "$1" origin/develop; echo "$1" > "$P/.izi-wt/$1/$1"; g "$P/.izi-wt/$1" add .; g "$P/.izi-wt/$1" commit -m "$1"; }
mk merged; g "$P/.izi-wt/merged" push origin merged
g "$P" merge --no-ff merged -m m; g "$P" push origin develop
mk dirty; g "$P" merge --no-ff dirty -m m2; g "$P" push origin develop; echo x >> "$P/.izi-wt/dirty/a"
mk local                                          # chưa push, chưa merge → giữ
mk pushed; g "$P/.izi-wt/pushed" push origin pushed   # đã push nhưng mới → giữ (chưa đủ ngày)
mk fresh;  g "$P" merge --no-ff fresh -m m3; g "$P" push origin develop
old() { local gd; gd=$(git -C "$P/.izi-wt/$1" rev-parse --absolute-git-dir); touch -t 202001010000 "$gd/index" "$gd/HEAD"; }
for w in merged dirty local pushed; do old $w; done
OUT=$(cd "$P" && IZI_WT_STALE_DAYS=100000 bash "$HERE/disk.sh" wt 2>&1)
ok "gỡ worktree đã merge" '[ ! -d "$P/.izi-wt/merged" ]'
ok "xoá nhánh local đã merge" '! git -C "$P" rev-parse -q --verify refs/heads/merged >/dev/null'
ok "giữ worktree bẩn" '[ -d "$P/.izi-wt/dirty" ]'
ok "giữ worktree chưa push" '[ -d "$P/.izi-wt/local" ]'
ok "giữ worktree đã push nhưng chưa đủ ngày" '[ -d "$P/.izi-wt/pushed" ]'
ok "giữ worktree vừa sửa" '[ -d "$P/.izi-wt/fresh" ]'
OUT2=$(cd "$P" && IZI_WT_STALE_DAYS=0 bash "$HERE/disk.sh" wt 2>&1)
ok "gỡ worktree đã push và cũ" '[ ! -d "$P/.izi-wt/pushed" ]'
ok "nhánh đã push chưa merge vẫn còn" 'git -C "$P" rev-parse -q --verify refs/heads/pushed >/dev/null'
ok "vẫn giữ worktree chưa push" '[ -d "$P/.izi-wt/local" ]'
ok "in dòng WT" 'printf "%s" "$OUT" | grep -q "^WT: gỡ 1"'
echo "disk.test: $PASS pass, $FAIL fail"; [ $FAIL = 0 ]
