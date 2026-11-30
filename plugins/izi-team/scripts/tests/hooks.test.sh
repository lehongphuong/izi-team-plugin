#!/usr/bin/env bash
# Kiểm thử hook keep-going.sh (Stop) + pm-guard.sh (PreToolUse / UserPromptSubmit / SubagentStart / SubagentStop).
# Chạy: bash scripts/tests/hooks.test.sh   → in "PASS n/n", có ca hỏng thì exit 1.
# Mọi thứ chạy trong thư mục tạm (mktemp), không đụng dự án thật.

SRC=$(cd "$(dirname "$0")/.." && pwd)
T=$(mktemp -d 2>/dev/null || mktemp -d -t izihooks)
trap 'rm -rf "$T"' EXIT
T=$(cd "$T" && pwd -P)

mkdir -p "$T/scripts" "$T/scripts-notrim" "$T/home"
cp "$SRC/keep-going.sh" "$SRC/pm-guard.sh" "$T/scripts/"
cp "$SRC/keep-going.sh" "$SRC/pm-guard.sh" "$T/scripts-notrim/"
# stub state-trim.sh (Task B tạo bản thật): ghi lại thư mục chạy, cố tình in rác ra stdout/stderr
cat > "$T/scripts/state-trim.sh" <<EOF
#!/usr/bin/env bash
pwd -P > "$T/trim-called"
echo "STATE_TRIM: rác stdout"
echo "rác stderr" >&2
EOF

P="$T/proj"
KG="$T/scripts/keep-going.sh"
PG="$T/scripts/pm-guard.sh"
export HOME="$T/home"
unset CLAUDE_PROJECT_DIR IZI_PM_GUARD TEAM_MAX_CONTINUES

PASS=0; TOTAL=0; FAILED=0
ok()   { TOTAL=$((TOTAL+1)); PASS=$((PASS+1)); }
bad()  { TOTAL=$((TOTAL+1)); FAILED=$((FAILED+1)); echo "FAIL: $1"; [ -n "$2" ] && printf '   got: %s\n' "$2"; }
check() { local name=$1; shift; if "$@"; then ok; else bad "$name"; fi; }

# J k=v ... → JSON; khoá "ti.x" vào tool_input
J() {
  python3 -I -S - "$@" <<'PY'
import json, sys
d, ti = {}, {}
for a in sys.argv[1:]:
    k, _, v = a.partition("=")
    if k.startswith("ti."): ti[k[3:]] = v
    else: d[k] = v
if ti: d["tool_input"] = ti
sys.stdout.write(json.dumps(d, ensure_ascii=False))
PY
}
stop_j() { J hook_event_name=Stop "session_id=$1" "cwd=$P"; }
pre_j()  { local s=$1 t=$2; shift 2; J hook_event_name=PreToolUse "session_id=$s" "cwd=$P" "tool_name=$t" "$@"; }
bash_j() { pre_j "$1" Bash "ti.command=$2"; }
ups_j()  { J hook_event_name=UserPromptSubmit "session_id=$1" "cwd=$P" "prompt=$2"; }
sa_j()   { J "hook_event_name=$1" "session_id=$2" "cwd=$P" "agent_id=$3" "agent_type=${4:-izi-team:dev}"; }

# run SCRIPT JSON → $OUT, $RC (chạy ở gốc dự án, CLAUDE_PROJECT_DIR = gốc)
run() { OUT=$(cd "$P" && printf '%s' "$2" | CLAUDE_PROJECT_DIR="$P" bash "$1" 2>"$T/stderr"); RC=$?; }

is_block() {
  printf '%s' "$OUT" | python3 -I -S -c '
import json, sys
d = json.load(sys.stdin)
assert d["decision"] == "block"
sub = sys.argv[1]
assert sub in d["reason"], d["reason"]' "${1:-}" 2>/dev/null
}
is_deny() {
  printf '%s' "$OUT" | python3 -I -S -c '
import json, sys
h = json.load(sys.stdin)["hookSpecificOutput"]
assert h["hookEventName"] == "PreToolUse" and h["permissionDecision"] == "deny"
r = h["permissionDecisionReason"]
assert r.endswith("(tắt: touch qa/.pm-guard-off)") and sys.argv[1] in r, r' "${1:-}" 2>/dev/null
}

kg_block() { run "$KG" "$2"; if [ "$RC" = 0 ] && is_block "${3:-}"; then ok; else bad "$1" "rc=$RC out=$OUT"; fi; }
kg_allow() { run "$KG" "$2"; if [ "$RC" = 0 ] && [ -z "$OUT" ]; then ok; else bad "$1" "rc=$RC out=$OUT"; fi; }
deny()     { run "$PG" "$2"; if [ "$RC" = 0 ] && is_deny "$3"; then ok; else bad "$1" "rc=$RC out=$OUT"; fi; }
pass()     { run "$PG" "$2"; if [ "$RC" = 0 ] && [ -z "$OUT" ]; then ok; else bad "$1" "rc=$RC out=$OUT"; fi; }

reset() {
  rm -rf "$P"; mkdir -p "$P/qa"
  printf '# STATE\nSTATUS: %s\nGIAI ĐOẠN: TEST\n\n## Nhật ký\n- bắt đầu\n' "${1:-RUNNING}" > "$P/qa/STATE.md"
  rm -f "$T/trim-called"
}
pm_session() { printf '%s\n' "${@:-pm}" > "$P/qa/.pm-sessions"; }
registered() { grep -qxF -- "$1" "$P/qa/.pm-sessions" 2>/dev/null; }
not_registered() { ! registered "$1"; }
age_file() { python3 -I -S -c 'import os, sys, time; t = time.time() - float(sys.argv[2]) * 3600; os.utime(sys.argv[1], (t, t))' "$1" "$2"; }
big_state() { python3 -I -S -c 'import sys; open(sys.argv[1], "a").write(("- dòng nhật ký dài cho đủ cỡ STATE " * 4 + "\n") * 200)' "$P/qa/STATE.md"; }
trim_called_in_root() { [ -f "$T/trim-called" ] && [ "$(cat "$T/trim-called")" = "$(cd "$P" && pwd -P)" ]; }
no_trim() { [ ! -f "$T/trim-called" ]; }
file_absent() { [ ! -e "$1" ]; }
file_present() { [ -e "$1" ]; }
counter_is() { [ "$(cat "$P/qa/.team-continues" 2>/dev/null)" = "$1" ]; }

NEWREASON="không còn agent nền nào chạy"

# ───────────────────────── keep-going.sh ─────────────────────────
reset; rm -f "$P/qa/STATE.md"
kg_allow "KG không có STATE → cho dừng" "$(stop_j pm)"

reset DONE; echo 5 > "$P/qa/.team-continues"
kg_allow "KG STATUS: DONE → cho dừng" "$(stop_j pm)"
check "KG DONE xoá bộ đếm" file_absent "$P/qa/.team-continues"
reset NEED_HUMAN
kg_allow "KG STATUS: NEED_HUMAN → cho dừng" "$(stop_j pm)"

reset
kg_block "KG RUNNING, chưa có sổ phiên, không agent → block (như cũ) với reason mới" "$(stop_j pm)" "$NEWREASON"

reset; pm_session pm
kg_allow "KG phiên phụ (không trong .pm-sessions) → cho dừng" "$(stop_j other)"
kg_block "KG phiên điều phối, không agent nền → block" "$(stop_j pm)" "$NEWREASON"

# agent nền: ghi bằng chính pm-guard (SubagentStart/Stop)
reset; pm_session pm
run "$PG" "$(sa_j SubagentStart pm agent-1 izi-team:dev)"
check "PG SubagentStart tạo qa/.agents/agent-1" file_present "$P/qa/.agents/agent-1"
check "PG SubagentStart không in gì" test -z "$OUT"
check "PG file agent ghi agent_type" grep -qs '^agent_type=izi-team:dev$' "$P/qa/.agents/agent-1"
check "PG file agent ghi session_id" grep -qs '^session_id=pm$' "$P/qa/.agents/agent-1"
kg_allow "KG phiên điều phối + agent nền đang chạy → cho dừng" "$(stop_j pm)"
check "KG cho dừng vì agent nền không tăng bộ đếm" file_absent "$P/qa/.team-continues"
run "$PG" "$(sa_j SubagentStop pm agent-1)"
check "PG SubagentStop xoá file agent" file_absent "$P/qa/.agents/agent-1"
kg_block "KG agent nền xong hết → block" "$(stop_j pm)" "$NEWREASON"

reset; pm_session pm; mkdir -p "$P/qa/.agents"
printf 'agent_type=izi-team:qa-web\nsession_id=pm\nstarted=1\n' > "$P/qa/.agents/old"
age_file "$P/qa/.agents/old" 4
kg_block "KG chỉ có agent cũ >3h → block" "$(stop_j pm)" "$NEWREASON"
check "KG xoá file agent cũ >3h" file_absent "$P/qa/.agents/old"
printf 'agent_type=izi-team:dev\nsession_id=pm\n' > "$P/qa/.agents/recent"
age_file "$P/qa/.agents/recent" 2
kg_allow "KG agent sửa 2h trước (<3h) → cho dừng" "$(stop_j pm)"

reset; pm_session pm; mkdir -p "$P/qa/.agents"
printf 'agent_type=izi-team:dev\nsession_id=dead-pm\n' > "$P/qa/.agents/x"
kg_block "KG agent sống nhưng của phiên khác → block" "$(stop_j pm)" "$NEWREASON"
printf 'agent_type=izi-team:dev\n' > "$P/qa/.agents/y"
kg_allow "KG file agent không ghi session → tính là đang chạy" "$(stop_j pm)"

reset; pm_session pm; mkdir -p "$P/qa/.agents"; printf 'session_id=pm\n' > "$P/qa/.agents/z"
kg_block "KG JSON hỏng + RUNNING → block như cũ" '{not json'
kg_block "KG stdin rỗng + RUNNING → block như cũ" ''

reset; pm_session pm
export TEAM_MAX_CONTINUES=2
mkdir -p "$P/qa/.agents"; printf 'session_id=pm\n' > "$P/qa/.agents/a"
kg_allow "KG đếm: lượt cho dừng" "$(stop_j pm)"
check "KG đếm: cho dừng không tăng" file_absent "$P/qa/.team-continues"
kg_allow "KG đếm: phiên phụ" "$(stop_j other)"
check "KG đếm: phiên phụ không tăng" file_absent "$P/qa/.team-continues"
rm -rf "$P/qa/.agents"
kg_block "KG đếm: block lần 1" "$(stop_j pm)" "$NEWREASON"
check "KG đếm = 1" counter_is 1
kg_block "KG đếm: block lần 2" "$(stop_j pm)" "$NEWREASON"
check "KG đếm = 2" counter_is 2
kg_block "KG vượt MAX_CONTINUES → yêu cầu NEED_HUMAN" "$(stop_j pm)" "Đã tiếp tục 3 lần"
check "KG đếm = 3" counter_is 3
unset TEAM_MAX_CONTINUES

# STATE > 16KB → gọi state-trim.sh ở gốc dự án, không lọt rác ra stdout
reset; pm_session pm
kg_block "KG STATE nhỏ → block" "$(stop_j pm)"
check "KG STATE nhỏ → không gọi trim" no_trim
big_state
kg_block "KG STATE >16KB → block, đầu ra vẫn là 1 JSON" "$(stop_j pm)" "$NEWREASON"
check "KG STATE >16KB → gọi state-trim.sh ở gốc dự án" trim_called_in_root
rm -f "$T/trim-called"
kg_allow "KG STATE >16KB + phiên phụ → cho dừng" "$(stop_j other)"
check "KG STATE >16KB + phiên phụ → vẫn gọi trim" trim_called_in_root
rm -f "$T/trim-called"; mkdir -p "$P/qa/.agents"; printf 'session_id=pm\n' > "$P/qa/.agents/a"
kg_allow "KG STATE >16KB + agent nền → cho dừng" "$(stop_j pm)"
check "KG STATE >16KB + agent nền → vẫn gọi trim" trim_called_in_root
reset DONE; big_state
kg_allow "KG STATE >16KB + DONE → cho dừng" "$(stop_j pm)"
check "KG STATE >16KB + DONE → vẫn gọi trim" trim_called_in_root
reset; big_state
OUT=$(cd "$P" && stop_j pm | CLAUDE_PROJECT_DIR="$P" bash "$T/scripts-notrim/keep-going.sh" 2>&1); RC=$?
if [ "$RC" = 0 ] && is_block "$NEWREASON"; then ok; else bad "KG STATE >16KB, chưa có state-trim.sh → block bình thường" "rc=$RC out=$OUT"; fi

# tìm qa/ khi hook chạy trong thư mục con / worktree của sub agent, không có CLAUDE_PROJECT_DIR
reset; mkdir -p "$P/.claude/worktrees/agent-x/lib"
OUT=$(cd "$P/.claude/worktrees/agent-x/lib" && J hook_event_name=Stop session_id=pm "cwd=$P/.claude/worktrees/agent-x/lib" | bash "$KG" 2>/dev/null); RC=$?
if [ "$RC" = 0 ] && is_block "$NEWREASON"; then ok; else bad "KG đi ngược lên tìm qa/STATE.md" "rc=$RC out=$OUT"; fi

# ───────────────────── pm-guard.sh: sổ phiên (UserPromptSubmit) ─────────────────────
rm -rf "$P"; mkdir -p "$P"
run "$PG" "$(ups_j u1 '/team')"
check "UPS '/team' ghi sổ dù chưa có qa/ và STATE" registered u1
check "UPS không in gì ra stdout" test -z "$OUT"
check "UPS không tạo qa/.agents" file_absent "$P/qa/.agents"
run "$PG" "$(ups_j u1 '/team')"
check "UPS ghi lại không nhân bản" test "$(grep -cs '^u1$' "$P/qa/.pm-sessions")" = 1
run "$PG" "$(ups_j u2 '/izi-team:team mobile')";  check "UPS '/izi-team:team mobile'" registered u2
run "$PG" "$(ups_j u3 '/team-build x')";          check "UPS '/team-build x'" registered u3
run "$PG" "$(ups_j u4 '<command-name>/izi-team:team</command-name>')"; check "UPS '<command-name>/izi-team:team</command-name>'" registered u4
run "$PG" "$(ups_j u5 $'<command-message>izi-team:team-build</command-message>\n<command-name>/izi-team:team-build</command-name>\n<command-args>app bán hàng</command-args>')"
check "UPS '<command-name>/izi-team:team-build</command-name>'" registered u5
run "$PG" "$(ups_j u6 'chạy giúp /team quick nhé')"; check "UPS '/team quick' giữa câu" registered u6
run "$PG" "$(ups_j u7 '/izi-team:team-build')";   check "UPS '/izi-team:team-build'" registered u7
run "$PG" "$(ups_j n1 '/teams')";                 check "UPS '/teams' không ghi" not_registered n1
run "$PG" "$(ups_j n2 'team')";                   check "UPS 'team' không ghi" not_registered n2
run "$PG" "$(ups_j n3 '/team-office')";           check "UPS '/team-office' không ghi" not_registered n3
run "$PG" "$(ups_j n4 '<command-name>/izi-team:team-office</command-name>')"; check "UPS '<command-name>/izi-team:team-office</command-name>' không ghi" not_registered n4
run "$PG" "$(ups_j n5 '/team-setup')";            check "UPS '/team-setup' không ghi" not_registered n5
run "$PG" "$(ups_j n6 'xem docs/team/README')";    check "UPS 'docs/team/' không ghi" not_registered n6

# ───────────────────── pm-guard.sh: SubagentStart khi chưa có qa/ ─────────────────────
rm -rf "$P"; mkdir -p "$P"
run "$PG" "$(sa_j SubagentStart pm agent-9)"
check "SubagentStart khi chưa có qa/ → không tạo qa/" file_absent "$P/qa"
reset
run "$PG" "$(sa_j SubagentStart pm '../../evil')"
check "SubagentStart agent_id lạ → không ghi ra ngoài qa/.agents" file_absent "$P/evil"
check "SubagentStart agent_id lạ → vẫn ghi trong qa/.agents" test -n "$(ls "$P/qa/.agents" 2>/dev/null)"

# ───────────────────── pm-guard.sh: sổ phiên qua PreToolUse ghi STATE ─────────────────────
reset; rm -f "$P/qa/STATE.md"
pass "PreToolUse Write qa/STATE.md (chưa có STATE) → không chặn" "$(pre_j w1 Write "ti.file_path=$P/qa/STATE.md" 'ti.content=STATUS: RUNNING')"
check "PreToolUse Write qa/STATE.md ở phiên chính → ghi sổ" registered w1
run "$PG" "$(pre_j w2 Write "ti.file_path=$P/qa/STATE.md" agent_id=sub-1 agent_type=izi-team:ba)"
check "PreToolUse Write qa/STATE.md từ sub agent → không ghi sổ" not_registered w2
reset
run "$PG" "$(bash_j w3 $'cat >> qa/STATE.md <<\'EOF\'\n- vòng 1 xong\nEOF')"
check "PreToolUse Bash 'cat >> qa/STATE.md <<EOF' → ghi sổ" registered w3
run "$PG" "$(bash_j w4 'cat qa/STATE.md')"
check "PreToolUse Bash 'cat qa/STATE.md' → không ghi sổ" not_registered w4
run "$PG" "$(pre_j w5 Edit 'ti.file_path=qa/STATE.md')"
check "PreToolUse Edit 'qa/STATE.md' (đường dẫn tương đối) → ghi sổ" registered w5
run "$PG" "$(bash_j w6 "sed -i '' 's/RUNNING/DONE/' qa/STATE.md")"
check "PreToolUse Bash 'sed -i … qa/STATE.md' → ghi sổ" registered w6
run "$PG" "$(pre_j w7 Read "ti.file_path=$P/qa/STATE.md")"
check "PreToolUse Read qa/STATE.md → không ghi sổ" not_registered w7

# ───────────────────── pm-guard.sh: luật chặn ─────────────────────
reset; pm_session pm
# R1 chờ bằng vòng lặp
deny "R1 sleep 30"                 "$(bash_j pm 'sleep 30')" "Không chờ bằng vòng lặp"
deny "R1 until … do sleep"         "$(bash_j pm 'until [ -f qa/retest/done ]; do sleep 5; done')" "Không chờ bằng vòng lặp"
deny "R1 while true"               "$(bash_j pm 'while true; do ls qa/reviews; done')" "Không chờ bằng vòng lặp"
deny "R1 while … sleep"            "$(bash_j pm $'while [ ! -f x ]\ndo\n  sleep 10\ndone')" "Không chờ bằng vòng lặp"
deny "R1 watch"                    "$(bash_j pm 'watch -n 5 cat qa/BUGS.md')" "Không chờ bằng vòng lặp"
deny "R1 tail -f"                  "$(bash_j pm 'tail -f qa/office/events.jsonl')" "Không chờ bằng vòng lặp"
deny "R1 tail -n 5 -F"             "$(bash_j pm 'tail -n 5 -F log.txt')" "Không chờ bằng vòng lặp"
deny "R1 stat -f %m"               "$(bash_j pm 'stat -f %m qa/BUGS.md')" "Không chờ bằng vòng lặp"
deny "R1 stat -c '%Y'"             "$(bash_j pm "stat -c '%Y' qa/BUGS.md")" "Không chờ bằng vòng lặp"
deny "R1 md5"                      "$(bash_j pm 'md5 -q qa/BUGS.md')" "Không chờ bằng vòng lặp"
deny "R1 perl until trong chuỗi"   "$(bash_j pm "perl -e 'sleep 1 until -e \"qa/x\"'")" "Không chờ bằng vòng lặp"
deny "R1 bash -c \"sleep 5\""      "$(bash_j pm 'bash -c "sleep 5; ls"')" "Không chờ bằng vòng lặp"
pass "R1 cho qua: git status"      "$(bash_j pm 'git status --short')"
pass "R1 cho qua: cat qa/STATE.md" "$(bash_j pm 'cat qa/STATE.md')"
pass "R1 cho qua: commit message có until/while true" "$(bash_j pm 'git commit -m "chờ until xong, while true thì thôi"')"
pass "R1 cho qua: while read … || true" "$(bash_j pm 'ls qa/bugs | while read f; do echo $f; done || true')"
pass "R1 cho qua: bash qa/bin/capacity.sh" "$(bash_j pm 'bash qa/bin/capacity.sh')"
pass "R1 cho qua: grep trạng thái BUGS"  "$(bash_j pm "grep -E '\\| (open|reopened) \\|' qa/BUGS.md")"
# R2 thao tác tay
deny "R2 claude-in-chrome"     "$(pre_j pm mcp__claude-in-chrome__navigate ti.url=https://play.google.com/console)" "không thao tác trình duyệt"
deny "R2 mobile-mcp"           "$(pre_j pm mcp__mobile-mcp__mobile_take_screenshot ti.device=emulator-5554)" "không thao tác trình duyệt"
deny "R2 plugin mobile-mcp"    "$(pre_j pm mcp__plugin_izi-team_mobile-mcp__mobile_list_apps)" "không thao tác trình duyệt"
deny "R2 plugin playwright"    "$(pre_j pm mcp__plugin_izi-team_playwright__browser_click ti.ref=e1)" "không thao tác trình duyệt"
deny "R2 plugin e2e-playwright" "$(pre_j pm mcp__plugin_izi-team_e2e-playwright__browser_navigate ti.url=http://localhost)" "không thao tác trình duyệt"
deny "R2 playwright"           "$(pre_j pm mcp__playwright__browser_snapshot)" "không thao tác trình duyệt"
pass "R2 cho qua: mcp__plane"  "$(pre_j pm mcp__plane__list_states ti.project_id=1)"
pass "R2 cho qua: Monitor"     "$(pre_j pm Monitor 'ti.command=until [ -f x ]; do sleep 5; done')"
pass "R2 cho qua: Agent"       "$(pre_j pm Agent ti.subagent_type=izi-team:release 'ti.prompt=Nộp CH Play, chạy flutter build appbundle')"
# R3 build
deny "R3 flutter build apk"    "$(bash_j pm 'cd app && flutter build apk --release')" "Build/test là việc của devops/dev"
deny "R3 fvm flutter test"     "$(bash_j pm 'fvm flutter test')" "Build/test"
deny "R3 gradlew"              "$(bash_j pm 'cd android && ./gradlew assembleRelease')" "Build/test"
deny "R3 xcodebuild"           "$(bash_j pm 'xcodebuild -workspace Runner.xcworkspace -scheme Runner')" "Build/test"
deny "R3 fastlane"             "$(bash_j pm 'cd ios && fastlane beta')" "Build/test"
deny "R3 pod install"          "$(bash_j pm 'cd ios && pod install')" "Build/test"
deny "R3 npm run build"        "$(bash_j pm 'npm run build')" "Build/test"
deny "R3 pnpm build"           "$(bash_j pm 'pnpm build')" "Build/test"
deny "R3 yarn build"           "$(bash_j pm 'yarn build')" "Build/test"
deny "R3 turbo run build"      "$(bash_j pm 'npx turbo run build')" "Build/test"
deny "R3 qa/bin/heavy.sh"      "$(bash_j pm 'bash qa/bin/heavy.sh flutter analyze')" "Build/test"
pass "R3 cho qua: git push"    "$(bash_j pm 'git push origin main')"
pass "R3 cho qua: git merge"   "$(bash_j pm 'git merge --no-ff fix/BUG-012')"
pass "R3 cho qua: script deploy" "$(bash_j pm './scripts/deploy.sh dev')"
pass "R3 cho qua: device.sh mine" "$(bash_j pm 'bash qa/bin/device.sh mine')"
pass "R3 cho qua: archive.sh"  "$(bash_j pm 'bash qa/bin/archive.sh')"
pass "R3 cho qua: ghi nhật ký có chữ 'flutter build' qua heredoc" "$(bash_j pm $'cat >> qa/STATE.md <<\'EOF\'\n- devops: flutter build apk OK, npm run build OK\nEOF')"
pass "R3 cho qua: echo có chữ 'flutter build'" "$(bash_j pm 'echo "- devops: flutter build xong" >> qa/STATE.md')"
# R4 sửa code
deny "R4 Write lib/main.dart"  "$(pre_j pm Write "ti.file_path=$P/lib/main.dart" ti.content=x)" "không sửa code"
deny "R4 Edit đường dẫn tương đối src/app.ts" "$(pre_j pm Edit ti.file_path=src/app.ts)" "không sửa code"
deny "R4 MultiEdit"            "$(pre_j pm MultiEdit "ti.file_path=$P/backend/api.py")" "không sửa code"
deny "R4 NotebookEdit"         "$(pre_j pm NotebookEdit "ti.notebook_path=$P/nb.ipynb")" "không sửa code"
deny "R4 Write trong worktree" "$(pre_j pm Write "ti.file_path=$P/.claude/worktrees/agent-1/lib/x.dart")" "không sửa code"
deny "R4 Write qa/../lib"      "$(pre_j pm Write "ti.file_path=$P/qa/../lib/x.dart")" "không sửa code"
pass "R4 cho qua: Write qa/BUGS.md" "$(pre_j pm Write "ti.file_path=$P/qa/BUGS.md" ti.content=x)"
pass "R4 cho qua: Edit qa/STATE.md (tương đối)" "$(pre_j pm Edit ti.file_path=qa/STATE.md)"
pass "R4 cho qua: Write qa/bugs/BUG-001.md" "$(pre_j pm Write "ti.file_path=$P/qa/bugs/BUG-001.md")"
pass "R4 cho qua: .claude/settings.local.json" "$(pre_j pm Edit "ti.file_path=$P/.claude/settings.local.json")"
pass "R4 cho qua: ~/.claude/…" "$(pre_j pm Write "ti.file_path=$HOME/.claude/plans/x.md")"
pass "R4 cho qua: Read code"    "$(pre_j pm Read "ti.file_path=$P/lib/main.dart")"

# phạm vi áp luật
FLUTTER_BUILD=$(bash_j pm 'flutter build apk')
pass "Phạm vi: sub agent build → không chặn" "$(pre_j pm Bash 'ti.command=flutter build apk' agent_id=dev-1 agent_type=izi-team:dev)"
pass "Phạm vi: sub agent dùng mobile-mcp → không chặn" "$(pre_j pm mcp__mobile-mcp__mobile_take_screenshot agent_id=qa-1 agent_type=izi-team:qa-mobile)"
pass "Phạm vi: phiên phụ → không chặn" "$(bash_j other 'flutter build apk')"
touch "$P/qa/.pm-guard-off"
pass "Phạm vi: có qa/.pm-guard-off → không chặn" "$FLUTTER_BUILD"
rm -f "$P/qa/.pm-guard-off"
OUT=$(cd "$P" && printf '%s' "$FLUTTER_BUILD" | CLAUDE_PROJECT_DIR="$P" IZI_PM_GUARD=0 bash "$PG"); RC=$?
if [ "$RC" = 0 ] && [ -z "$OUT" ]; then ok; else bad "Phạm vi: IZI_PM_GUARD=0 → không chặn" "rc=$RC out=$OUT"; fi
deny "Phạm vi: bật lại → chặn" "$FLUTTER_BUILD" "Build/test"
rm -f "$P/qa/.pm-sessions"
pass "Phạm vi: chưa có sổ phiên → không chặn" "$FLUTTER_BUILD"
reset DONE; pm_session pm
pass "Phạm vi: STATUS: DONE → không chặn" "$FLUTTER_BUILD"
reset; pm_session pm; rm -f "$P/qa/STATE.md"
pass "Phạm vi: không có STATE → không chặn" "$FLUTTER_BUILD"
reset; pm_session pm
pass "Phạm vi: JSON hỏng → không chặn, exit 0" '{"hook_event_name":"PreToolUse", broken'
pass "Phạm vi: stdin rỗng → exit 0" ''
OUT=$(cd "$T" && printf '%s' "$FLUTTER_BUILD" | bash "$PG"); RC=$?
if [ "$RC" = 0 ] && is_deny "Build/test"; then ok; else bad "Phạm vi: không có CLAUDE_PROJECT_DIR → tìm qa/ theo cwd trong JSON" "rc=$RC out=$OUT"; fi

# --- unattended: chặn hộp hỏi khi chạy không người ---
UA="$SRC/unattended.sh"
OUT=$(printf '{}' | env -u IZI_COMPANY -u IZI_UNATTENDED bash "$UA"); [ -z "$OUT" ] && ok || bad "unattended tắt → im lặng" "$OUT"
OUT=$(printf '{}' | IZI_COMPANY=1 bash "$UA"); case "$OUT" in *'"permissionDecision":"deny"'*qa/STATE.md*) ok ;; *) bad "IZI_COMPANY=1 → chặn AskUserQuestion, trỏ qa/STATE.md" "$OUT" ;; esac
OUT=$(printf '{}' | IZI_UNATTENDED=1 bash "$UA" | python3 -c 'import json,sys; json.load(sys.stdin); print("ok")' 2>&1); [ "$OUT" = ok ] && ok || bad "IZI_UNATTENDED=1 → JSON hợp lệ" "$OUT"

echo
if [ "$FAILED" = 0 ]; then echo "PASS $PASS/$TOTAL"; exit 0; fi
echo "FAIL $FAILED/$TOTAL (PASS $PASS/$TOTAL)"; exit 1
