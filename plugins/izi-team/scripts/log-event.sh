#!/usr/bin/env bash
# Ghi sự kiện hook (PreToolUse/PostToolUse của tool Agent, SubagentStart/Stop) vào qa/office/events.jsonl
# cho trang văn phòng (office/index.html). Không bao giờ chặn Claude: luôn exit 0.
[ -d qa ] || exit 0
mkdir -p qa/office
export HOOK_INPUT="$(cat)"
export HOOK_TS="$(date +%s)"
python3 - <<'PY' 2>/dev/null
import os, json
ts=int(os.environ.get("HOOK_TS","0"))
try: d=json.loads(os.environ.get("HOOK_INPUT") or "{}")
except Exception: d={}
ti=d.get("tool_input") or {}
tr=d.get("tool_response") or {}
out={"ts":ts,"event":d.get("hook_event_name",""),"tool":d.get("tool_name",""),
     "agent":ti.get("subagent_type") or d.get("agent_type") or "",
     "desc":(ti.get("description") or "")[:120],
     "prompt":(ti.get("prompt") or "")[:400],
     "agent_id":d.get("agent_id") or (tr.get("agentId") if isinstance(tr,dict) else "") or ""}
with open("qa/office/events.jsonl","a",encoding="utf-8") as f:
    f.write(json.dumps(out,ensure_ascii=False)+"\n")
PY
exit 0
