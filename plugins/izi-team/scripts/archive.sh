#!/usr/bin/env bash
# archive.sh — cất dữ liệu RIÊNG của một đợt /team vào qa/runs/<ngày>-dot<n>/, để qa/ chỉ còn tài liệu dùng lại.
# Chạy từ thư mục gốc dự án:
#   bash qa/bin/archive.sh            # cất đợt hiện tại (đợt = dòng `Đợt:` trong qa/STATE.md, mặc định 1)
#   bash qa/bin/archive.sh --dry-run  # chỉ in sẽ làm gì
#   FORCE=1 bash qa/bin/archive.sh    # cất lại dù STATE đã ghi ARCHIVED_DOT của đợt này
#
# GIỮ ở qa/ (đợt sau dùng lại): PROJECT_CONTEXT, BRIEF, ENV, TEST_ACCOUNTS, TEST_PLAN, TEST_CASES, DESIGN_SYSTEM,
#   DESIGN_REVIEW, design/, auto/, BUGS.md, bugs/, evidence/screens/, evidence của bug CÒN MỞ, FINAL_REPORT (bản mới nhất),
#   STORE.md, SPEC/FEATURES/features/ (dự án team-build), STATE.md (rút gọn Nhật ký).
# CẤT vào qa/runs/<id>/: bản chụp STATE.md + FINAL_REPORT.md + RELEASE_NOTES.md, STATE_LOG.md (chuyển hẳn), retest/ (và RETEST_*.md kiểu cũ),
#   reviews/, UI_REVIEW, UX_REVIEW, cleanup/, blocker đã xong ([x] hoặc mục `## BLK-xx … RESOLVED`), TEST_DATA_MANIFEST
#   (khi không còn dòng chưa dọn), evidence của bug đã đóng (done/wontfix/cannot_reproduce) + bằng chứng lẻ trong evidence/
#   (mọi thứ trừ screens/, store/, BUG-xxx) + qa/ui/ → nén thành evidence.tar.gz.
# XOÁ: qa/.ids/*, qa/.playwright/* (file tạm), bản build cũ trong qa/builds/ (mỗi loại apk/aab/ipa giữ bản mới nhất),
#   bản phát hành cũ trong qa/release/ (thư mục có apk/aab/ipa: giữ thư mục mới nhất; zip web: giữ bản mới nhất;
#   chứng chỉ/khoá .pem .jks .keystore .p12 .p8 .mobileprovision key.properties chép ra qa/release/ trước khi xoá).
# Ngoài qa/ chỉ đụng .gitignore (thêm dòng còn thiếu cho file tạm/lưu trữ nặng, không xoá dòng nào).
# In dòng cuối `ARCHIVE: qa/runs/<id> · …` (hoặc `ARCHIVE: skip — …`).
set -u
DRY=0; [ "${1:-}" = "--dry-run" ] && DRY=1
[ -d qa ] || { echo "ARCHIVE: skip — không thấy thư mục qa/ (chạy từ gốc dự án)"; exit 2; }
S=qa/STATE.md

key() { sed -n "s/^$1:[[:space:]]*//p" "$S" 2>/dev/null | head -1; }
DOT=$(key "Đợt" | tr -dc '0-9'); DOT=${DOT:-1}
if [ "$(key ARCHIVED_DOT | tr -dc '0-9')" = "$DOT" ] && [ "${FORCE:-}" != 1 ]; then
  echo "ARCHIVE: skip — đợt $DOT đã cất ở $(key LAST_RUN)"; exit 0
fi

ID="$(date +%Y-%m-%d)-dot$DOT"; D="qa/runs/$ID"; i=2
while [ -e "$D" ]; do D="qa/runs/$ID-$i"; i=$((i+1)); done
ID=${D#qa/runs/}
NOW=$(date '+%Y-%m-%d %H:%M')
moved=0; ev=0; kept_ev=0

run() { if [ $DRY = 1 ]; then echo "  · $*"; else "$@"; fi; }
mv_in() { # mv_in <nguồn> <thư mục đích trong D>
  [ -e "$1" ] || return 0
  run mkdir -p "$D/$2"; run mv "$1" "$D/$2/"; moved=$((moved+1))
}
nonempty_dir() { [ -d "$1" ] && [ -n "$(ls -A "$1" 2>/dev/null)" ]; }

[ $DRY = 1 ] && echo "ARCHIVE (dry-run) → $D"
run mkdir -p "$D"

# 1. Bản chụp (giữ bản gốc ở qa/); nhật ký cũ STATE_LOG.md (state-trim.sh tách ra) chuyển hẳn đi cùng STATE
for f in "$S" qa/FINAL_REPORT.md qa/release/RELEASE_NOTES.md; do [ -f "$f" ] && run cp "$f" "$D/"; done
LOGNOTE=""; [ -f qa/STATE_LOG.md ] && LOGNOTE=" + STATE_LOG.md"
mv_in qa/STATE_LOG.md .

# 2. Retest, review, báo cáo UI/UX, dọn dữ liệu
for f in qa/RETEST_*.md; do mv_in "$f" retest; done
if nonempty_dir qa/retest; then for f in qa/retest/*; do mv_in "$f" retest; done; fi
if nonempty_dir qa/reviews; then for f in qa/reviews/*; do mv_in "$f" reviews; done; fi
for f in qa/UI_REVIEW.md qa/UX_REVIEW.md; do mv_in "$f" .; done
mv_in qa/cleanup .

# 3. TEST_DATA_MANIFEST: chỉ cất khi mọi dòng dữ liệu đã `✔ đã dọn` (hoặc không phải server-live)
M=qa/TEST_DATA_MANIFEST.md
if [ -f "$M" ]; then
  left=$(grep '^|' "$M" | grep -v '^|[- |]*$' | sed 1d | grep -vc '✔')
  if [ "$(key ENV_MODE)" = "server-live" ] && [ "${left:-0}" -gt 0 ]; then
    echo "  ! giữ $M — còn $left bản ghi test chưa dọn"
  else mv_in "$M" .; fi
fi

# 4. BLOCKERS: đã xong → cất; còn mở giữ lại. Hai kiểu ghi: dòng `- [x] …`, hoặc cả mục `## BLK-xx … RESOLVED`
#    (mục có chữ chờ/còn/pending/TODO trong tiêu đề coi là còn mở một phần → giữ).
B=qa/BLOCKERS.md
BLK_AWK='/^#+ /{ sec = ($0 ~ /^## BLK-/ && $0 ~ /RESOLVED/ && $0 !~ /(chờ|còn|[Pp]ending|TODO)/) }
  { done_line = sec || ($0 ~ /^- \[[xX]\]/) }'
nblk=0; [ -f "$B" ] && nblk=$(awk "$BLK_AWK"' done_line && (/^- \[[xX]\]/ || /^## BLK-/) { n++ } END { print n+0 }' "$B")
if [ "$nblk" -gt 0 ]; then
  if [ $DRY = 1 ]; then echo "  · cất $nblk blocker đã xong từ $B"
  else
    awk -v out="$D/BLOCKERS.md" -v keep="$B.tmp" "$BLK_AWK"' { if (done_line) print > out; else print > keep }' "$B"
    [ -f "$B.tmp" ] && mv "$B.tmp" "$B" || : > "$B"
  fi
  moved=$((moved+1))
fi

# 5. Evidence của bug đã đóng → nén
for d in qa/evidence/BUG-*; do
  [ -d "$d" ] || continue
  b=$(basename "$d")
  bf=$(ls qa/bugs/"$b"-*.md qa/bugs/"$b".md 2>/dev/null | head -1)
  st=$([ -n "$bf" ] && sed -n 's/^status:[[:space:]]*//p' "$bf" | head -1 | awk '{print $1}')
  case "$st" in
    done|wontfix|cannot_reproduce)
      run mkdir -p "$D/evidence"; run mv "$d" "$D/evidence/"; ev=$((ev+1))
      [ $DRY = 0 ] && printf -- '- %s archive: bằng chứng chuyển vào %s/evidence.tar.gz (%s/)\n' "$NOW" "$D" "$b" >> "$bf" ;;
    *) kept_ev=$((kept_ev+1)) ;;
  esac
done
# 5b. Bằng chứng lẻ ngoài BUG-xxx (round2/, e2e-v3/, retest-<sha>/, T21-api-smoke.txt…) và qa/ui/ (before/after/compare)
#     → cùng nén. Giữ evidence/screens/ (designer dùng lại) và evidence/store/ (ảnh store).
extra=0
for p in qa/evidence/*; do
  [ -e "$p" ] || continue
  case "$(basename "$p")" in screens|store|BUG-*) continue ;; esac
  run mkdir -p "$D/evidence"; run mv "$p" "$D/evidence/"; extra=$((extra+1))
done
if nonempty_dir qa/ui; then run mkdir -p "$D/evidence"; run mv qa/ui "$D/evidence/ui"; extra=$((extra+1)); fi
moved=$((moved+extra))
if [ $((ev+extra)) -gt 0 ] && [ $DRY = 0 ]; then
  tar -czf "$D/evidence.tar.gz" -C "$D" evidence && rm -rf "$D/evidence"
fi

# 5c. qa/builds/: mỗi loại (apk/aab/ipa) giữ bản mới nhất, xoá bản cũ (build lại được từ git theo sha trong tên)
old_builds=0
if [ -d qa/builds ]; then
  for ext in apk aab ipa; do
    n=0
    for f in $(ls -t qa/builds/*."$ext" 2>/dev/null); do
      n=$((n+1)); [ $n -eq 1 ] && continue
      run rm -f "$f"; old_builds=$((old_builds+1))
    done
  done
fi

# 5d. qa/release/: giữ bản phát hành mới nhất (thư mục chứa apk/aab/ipa), xoá bản cũ; zip web giữ bản mới nhất.
#     Chứng chỉ/khoá trong thư mục cũ chép ra qa/release/ trước (không ghi đè file cùng tên).
old_rel=0
if [ -d qa/release ]; then
  n=0
  for d in $(ls -td qa/release/*/ 2>/dev/null); do
    d=${d%/}
    [ -n "$(find "$d" -maxdepth 1 \( -name '*.apk' -o -name '*.aab' -o -name '*.ipa' \) -print -quit 2>/dev/null)" ] || continue
    n=$((n+1)); [ $n -eq 1 ] && continue
    for k in $(find "$d" \( -name '*.pem' -o -name '*.jks' -o -name '*.keystore' -o -name '*.p12' -o -name '*.p8' -o -name '*.mobileprovision' -o -name 'key.properties' \) -type f 2>/dev/null); do
      run cp -n "$k" qa/release/
    done
    run rm -rf "$d"; old_rel=$((old_rel+1))
  done
  n=0
  for f in $(ls -t qa/release/*.zip 2>/dev/null); do
    n=$((n+1)); [ $n -eq 1 ] && continue
    run rm -f "$f"; old_rel=$((old_rel+1))
  done
fi

# 6. File tạm
run rm -rf qa/.ids qa/.playwright
run mkdir -p qa/.ids qa/retest qa/reviews

# 7. STATE: ghi ARCHIVED_DOT + LAST_RUN ở đầu file, rút gọn mục Nhật ký (bản đầy đủ đã nằm trong runs/)
if [ -f "$S" ] && [ $DRY = 0 ]; then
  awk -v dot="$DOT" -v run="$D" -v lognote="$LOGNOTE" '
    BEGIN { done_hdr = 0 }
    /^(ARCHIVED_DOT|LAST_RUN):/ { next }
    !done_hdr && /^## / { print "ARCHIVED_DOT: " dot; print "LAST_RUN: " run; print ""; done_hdr = 1 }
    /^## / { insec = ($0 ~ /^## Nhật ký/); print; if (insec) print "- đợt " dot ": nhật ký đầy đủ ở " run "/STATE.md" lognote; next }
    insec { next }
    { print }
    END { if (!done_hdr) { print "ARCHIVED_DOT: " dot; print "LAST_RUN: " run } }
  ' "$S" > "$S.tmp" && mv "$S.tmp" "$S"
fi

# 8. .gitignore của dự án: bổ sung dòng còn thiếu (dự án cài /team-setup bản cũ)
GI_LINES="qa/bin/ qa/office/ qa/.ids/ qa/.playwright/ qa/.capacity qa/.devices qa/.browser-port qa/.agents/ qa/.pm-sessions qa/.pm-guard-off qa/.devices-released qa/.disk-cleaned qa/.device-mode qa/release/ qa/builds/ qa/backups/ qa/cleanup/deleted-* qa/runs/*/evidence.tar.gz qa/runs/*/cleanup/deleted-* qa/auto/web/test-results/ qa/evidence/ test-results/ playwright-report/ .izi-wt/"
if git rev-parse --is-inside-work-tree >/dev/null 2>&1 && [ $DRY = 0 ]; then
  add=""; set -f   # không để shell bung dấu * thành tên file thật
  for l in $GI_LINES; do grep -qxF "$l" .gitignore 2>/dev/null || add="$add$l"$'\n'; done; set +f
  if [ -n "$add" ]; then
    { [ -s .gitignore ] && [ -n "$(tail -c1 .gitignore)" ] && echo; echo "# izi-team (qa/ tạm + lưu trữ nặng)"; printf '%s' "$add"; } >> .gitignore
    echo "  + .gitignore: $(printf '%s' "$add" | tr '\n' ' ')"
  fi
fi

[ $DRY = 0 ] && rm -f qa/.disk-cleaned   # đợt sau DONE thì hook dọn đĩa lại
size=$([ -d "$D" ] && du -sh "$D" 2>/dev/null | cut -f1)
echo "ARCHIVE: $D · $moved mục · evidence nén $ev bug + $extra mục lẻ (giữ $kept_ev bug còn mở) · xoá $old_builds bản build cũ + $old_rel bản phát hành cũ · ${size:-0}"
