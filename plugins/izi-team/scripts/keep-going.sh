#!/usr/bin/env bash
# Stop hook: không cho phiên điều phối dừng khi vòng lặp /team chưa xong.
# Claude Code gọi script này mỗi khi Claude định kết thúc lượt. Nếu in ra
# {"decision":"block","reason":"..."} thì Claude phải tiếp tục làm theo reason.

STATE="qa/STATE.md"
COUNTER="qa/.team-continues"
MAX_CONTINUES=${TEAM_MAX_CONTINUES:-200}

# Không có vòng lặp /team đang chạy -> cho dừng bình thường
[ -f "$STATE" ] || exit 0

# Đã xong hoặc cần người thật -> cho dừng
if grep -qE '^STATUS:\s*(DONE|NEED_HUMAN)' "$STATE"; then
  rm -f "$COUNTER"
  exit 0
fi

# Chống chạy vô hạn
n=0; [ -f "$COUNTER" ] && n=$(cat "$COUNTER")
n=$((n+1)); echo "$n" > "$COUNTER"
if [ "$n" -gt "$MAX_CONTINUES" ]; then
  echo "{\"decision\":\"block\",\"reason\":\"Đã tiếp tục $n lần. Ghi STATUS: NEED_HUMAN vào qa/STATE.md kèm lý do, in tóm tắt tiến độ, rồi dừng.\"}"
  exit 0
fi

cat <<EOF
{"decision":"block","reason":"Vòng lặp /team chưa kết thúc (qa/STATE.md chưa có STATUS: DONE). Đọc lại qa/STATE.md, xác định bước đang dở và tiếp tục giao việc cho sub agent theo quy trình trong skill team (plugin izi-team) — nếu STATE có GIAI ĐOẠN: BUILD thì theo skill team-build. Nếu thật sự đạt điều kiện dừng hoặc rơi vào trường hợp phải hỏi người dùng, ghi STATUS: DONE hoặc STATUS: NEED_HUMAN (kèm lý do) vào qa/STATE.md rồi mới dừng."}
EOF
