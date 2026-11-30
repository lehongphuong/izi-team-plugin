#!/usr/bin/env bash
# izi-team unattended — PreToolUse (AskUserQuestion): phiên chạy không người thì không có ai bấm hộp hỏi.
# Bật bằng biến môi trường IZI_UNATTENDED=1 (cron, `claude -p`) hoặc IZI_COMPANY=1 (izi-company mở phiên).
# Khi bật: chặn AskUserQuestion và nói cho Claude biết phải làm gì thay. Không bật → im lặng. Luôn exit 0.
cat >/dev/null 2>&1
case "${IZI_UNATTENDED:-0}${IZI_COMPANY:-0}" in *1*) ;; *) exit 0 ;; esac
printf '%s' '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"Phiên chạy không người: không ai trả lời hộp hỏi. Làm theo thứ tự: (1) lấy câu trả lời ở mục Trả lời sẵn trong CLAUDE.md của dự án, hoặc trong tham số lệnh và file cấu hình đã có; (2) không có thì chọn phương án được khuyên, ghi giả định vào qa/STATE.md và đi tiếp; (3) chỉ khi việc bắt buộc phải do người thật làm (chi tiền, tạo tài khoản, cấp khoá, quyết định không rút lại được) thì ghi STATUS: NEED_HUMAN kèm Lý do và Cần làm vào qa/STATE.md rồi dừng. Không gọi lại AskUserQuestion."}}'
exit 0
