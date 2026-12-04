// Chạy: node office/test/engine.test.js — kiểm tra luật ghép danh tính & máy trạng thái trên fixtures.
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const ctx = { globalThis: {}, console };
ctx.globalThis = ctx; vm.createContext(ctx);
for (const f of ['map.js', 'events.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, 'src', f), 'utf8'), ctx);
const { Engine, normRole } = ctx.IZI.Events;
let fails = 0, passes = 0;
const ok = (c, msg) => { if (c) passes++; else { fails++; console.log('FAIL', msg); } };
const load = (f) => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(JSON.parse);
const evs = load(path.join(ROOT, 'fixtures', 'sample-events.jsonl'));

// 1. mọi sự kiện tool có aid quy về đúng vai của atype; PM chỉ nhận sự kiện không aid
{
  const actions = [];
  const eng = new Engine({ onAction: a => actions.push(a) });
  let wrong = 0, early = 0;
  const stopSeen = new Set();
  for (const e of evs) {
    const before = e.aid ? eng.aidRole.get(e.aid) : null;
    eng.ingest(e); eng.tick(e.ts);
    if ((e.ev === 'PreToolUse' || e.ev === 'PostToolUse') && e.aid) {
      const owner = eng.aidRole.get(e.aid);
      if (ctx.IZI.Events.base(owner) !== normRole(e.atype)) wrong++;
    }
    if (e.ev === 'SubagentStop') stopSeen.add(e.aid);
    // "xong" trước SubagentStop: sau PostToolUse Agent (nền) vai không được ở reporting
    if (e.ev === 'PostToolUse' && e.tool === 'Agent') {
      const role = normRole(e.sub);
      if (eng.roles[role].state === 'reporting' && !stopSeen.has(e.r_agentId)) early++;
    }
  }
  ok(wrong === 0, 'gán sai vai: ' + wrong);
  ok(early === 0, 'xong trước SubagentStop: ' + early);
  ok(eng.unknownCount === 0, 'sự kiện không rõ chủ: ' + eng.unknownCount);
  const count = (t) => actions.filter(a => a.type === t).length;
  ok(count('bug_created') === 5, 'bug_created = ' + count('bug_created'));
  ok(count('blocker_created') === 1 && count('blocker_resolved') === 1, 'blocker tạo/gỡ');
  ok(actions.find(a => a.type === 'blocker_resolved').resolver === 'dev', 'resolver = dev');
  ok(actions.filter(a => a.type === 'bug_created').every(a => a.by && /^(qa-|designer)/.test(a.by)), 'bug_created có người tạo QA');
  ok(count('review') === 4, 'review = ' + count('review'));
  ok(count('done') === 1 && count('released') === 1, 'done/released');
  ok(actions.some(a => a.type === 'bug_status' && a.to === 'reopened'), 'có reopened');
  ok(count('deploy') > 0 && count('deployFail') === 1, 'deploy/deployFail: ' + count('deploy') + '/' + count('deployFail'));
  ok(count('report') === evs.filter(e => e.ev === 'SubagentStop').length, 'mỗi SubagentStop đúng 1 report');
  ok(!eng.log.some(l => l.inferred), 'không có dòng suy đoán trên dữ liệu đủ trường: ' + eng.log.filter(l => l.inferred).map(l => l.text).join('; '));
  const st = eng.log.filter(l => l.icon === '🔁').map(l => l.role + ':' + l.text);
  ok(st.includes('qa-mobile:BUG-002: in_review → done') && st.includes('qa-web:BUG-001: in_review → reopened') && st.includes('qa-e2e:BUG-004: in_review → done') && !st.some(s => /done → in_review|reopened → in_review/.test(s)) && st.includes('devops:BUG-004: in_progress → in_review'), 'đổi trạng thái gán đúng người sửa: ' + st.join(' | '));
  // 2. hết sự kiện + 6 s → mọi vai về idle; STATUS DONE → PM done
  eng.tick(evs[evs.length - 1].ts + 7);
  ok(ctx.IZI.Events.TEAM.filter(id => id !== 'pm').every(id => /idle|sleeping/.test(eng.roles[id].state)), 'tất cả idle: ' + ctx.IZI.Events.TEAM.map(id => id + '=' + eng.roles[id].state).join(','));
  ok(eng.roles.pm.state === 'done', 'PM done: ' + eng.roles.pm.state);
  eng.tick(evs[evs.length - 1].ts + 400);
  ok(eng.roles.dev.state === 'sleeping', 'idle > 5 phút → sleeping');
}
// 3. cắt giữa chừng (đang chạy, chưa DONE) → tất cả agent tắt → PM waiting
{
  const eng = new Engine();
  const cut = evs.findIndex(e => e.ev === 'fs:change' && e.file === 'STATE.md' && /Bước: 5/.test(e.text));
  for (const e of evs.slice(0, cut + 1)) eng.ingest(e);
  eng.tick(evs[cut].ts + 40);
  ok(eng.roles.pm.state === 'waiting', 'PM waiting khi không ai làm: ' + eng.roles.pm.state);
}
// 4. trạng thái thinking khi > 30 s không có tool
{
  const eng = new Engine();
  const base = { v: 2, sid: 'S', tp: 'x' };
  eng.ingest({ ...base, ts: 100, ev: 'PreToolUse', tool: 'Agent', tuid: 'T1', sub: 'izi-team:dev', desc: 'fix', bg: true });
  ok(eng.roles.dev.state === 'assigned', 'assigned sau giao việc');
  eng.ingest({ ...base, ts: 100.2, ev: 'PostToolUse', tool: 'Agent', tuid: 'T1', sub: 'izi-team:dev', r_status: 'async_launched', r_agentId: 'A1', ok: true });
  ok(eng.roles.dev.state === 'assigned', 'PostToolUse nền không kết thúc');
  eng.ingest({ ...base, ts: 101, ev: 'SubagentStart', aid: 'A1', atype: 'izi-team:dev' });
  eng.ingest({ ...base, ts: 105, ev: 'PreToolUse', aid: 'A1', tool: 'Bash', summary: 'ls' });
  ok(eng.roles.dev.state === 'working', 'working sau tool đầu');
  eng.tick(140);
  ok(eng.view('dev').state === 'thinking', 'thinking sau 30 s');
  // tool không có aid nhưng phiên khác → guest (không gán PM)
  eng.ingest({ v: 2, sid: 'S', ts: 141, ev: 'UserPromptSubmit' });
  eng.ingest({ v: 2, sid: 'OTHER', tp: 'y', ts: 142, ev: 'PreToolUse', tool: 'Bash', summary: 'pwd' });
  ok(eng.roles.guest.toolHistory.length === 0 && eng.roles.pm.toolHistory.length === 0 && eng.ignored === 1, 'phiên lạ (chưa phân loại) → bỏ qua, không gán PM/khách');
  // SubagentStop không aid → vai working lâu nhất có phiếu mở, inferred
  eng.ingest({ v: 2, sid: 'S', ts: 150, ev: 'SubagentStop' });
  ok(eng.roles.dev.state === 'reporting' && eng.roles.dev.inferred, 'Stop không aid → suy đoán dev');
  // lỗi tool
  eng.ingest({ ...base, ts: 151, ev: 'PostToolUseFailure', aid: 'A1', tool: 'Bash', ok: false });
  ok(eng.view('dev').error, 'cờ lỗi 10 s');
}
// 5. chạy đồng bộ: Post Agent đến sau → kết thúc
{
  const eng = new Engine();
  const b = { v: 2, sid: 'S', tp: 'x' };
  eng.ingest({ ...b, ts: 10, ev: 'PreToolUse', tool: 'Agent', tuid: 'T', sub: 'izi-team:ba', desc: 'x', bg: false });
  eng.ingest({ ...b, ts: 11, ev: 'SubagentStart', aid: 'B', atype: 'izi-team:ba' });
  for (let i = 0; i < 5; i++) eng.ingest({ ...b, ts: 12 + i, ev: 'PreToolUse', aid: 'B', tool: 'Read', summary: 'f' });
  eng.ingest({ ...b, ts: 60, ev: 'PostToolUse', tool: 'Agent', tuid: 'T', sub: 'izi-team:ba', r_status: 'completed', ok: true });
  ok(eng.roles.ba.state === 'reporting', 'Agent đồng bộ: Post → reporting');
  eng.ingest({ ...b, ts: 60.1, ev: 'SubagentStop', aid: 'B', atype: 'izi-team:ba' });
  ok(eng.log.filter(l => l.icon === '📝' && l.role === 'ba').length === 1, 'không báo cáo 2 lần');
}
// 7. dữ liệu thật p142: một phiên Claude khác (restyle bằng general-purpose) giao việc TRƯỚC phiên /team
{
  const eng = new Engine();
  const X = (o) => eng.ingest(Object.assign({ v: 2 }, o));
  X({ ts: 1, ev: 'PreToolUse', sid: 'OTHER', tool: 'Agent', tuid: 'o1', sub: 'general-purpose', desc: 'Restyle screens' });
  X({ ts: 1.1, ev: 'PostToolUse', sid: 'OTHER', tool: 'Agent', tuid: 'o1', sub: 'general-purpose', r_status: 'async_launched', r_agentId: 'G1' });
  X({ ts: 1.2, ev: 'SubagentStart', sid: 'OTHER', aid: 'G1', atype: 'general-purpose' });
  X({ ts: 2, ev: 'SubagentStop', sid: 'OTHER2', aid: 'Z9' });                         // phiên thứ 3, không atype
  X({ ts: 3, ev: 'PreToolUse', sid: 'TEAM', tool: 'Agent', tuid: 't1', sub: 'izi-team:reviewer', desc: 'Review BUG-040' });
  X({ ts: 3.1, ev: 'PostToolUse', sid: 'TEAM', tool: 'Agent', tuid: 't1', sub: 'izi-team:reviewer', r_status: 'async_launched', r_agentId: 'R1' });
  X({ ts: 4, ev: 'PreToolUse', sid: 'TEAM', tool: 'Agent', tuid: 't2', sub: 'izi-team:reviewer', desc: 'Review BUG-013/015' });
  X({ ts: 4.1, ev: 'PostToolUse', sid: 'TEAM', tool: 'Agent', tuid: 't2', sub: 'izi-team:reviewer', r_status: 'async_launched', r_agentId: 'R2' });
  // dev chạy trong worktree: hook mất Start/Stop, transcript vẫn có
  X({ ts: 5, ev: 'PreToolUse', sid: 'TEAM', tool: 'Agent', tuid: 't3', sub: 'izi-team:dev', desc: 'Dev fix BUG-040' });
  X({ ts: 5.1, ev: 'PostToolUse', sid: 'TEAM', tool: 'Agent', tuid: 't3', sub: 'izi-team:dev', r_status: 'async_launched', r_agentId: 'D1' });
  X({ ts: 5.2, ev: 'tx:agent', source: 'tx', sid: 'TEAM', aid: 'D1', atype: 'izi-team:dev', tuid: 't3', desc: 'Dev fix BUG-040', finished: false });
  X({ ts: 6, ev: 'PreToolUse', source: 'tx', sid: 'TEAM', aid: 'D1', atype: 'izi-team:dev', tool: 'Bash', tuid: 'x1', summary: 'git fetch' });
  X({ ts: 6, ev: 'PreToolUse', sid: 'TEAM', aid: 'D1', atype: 'izi-team:dev', tool: 'Bash', tuid: 'x1', summary: 'git fetch' });   // bản trùng từ hook
  eng.tick(7);
  ok(eng.roles.guest.active.length === 0 && eng.log.every(l => !/Restyle/.test(l.text)), 'phiên khác không hiện thành khách/PM');
  ok(eng.roles.reviewer.active.length === 1 && eng.roles['reviewer#2'].active.length === 1 && eng.view('reviewer').state === 'assigned' && eng.view('reviewer#2').state === 'assigned' && eng.runningOf('reviewer') === 2, '2 reviewer song song → 2 nhân vật');
  ok(eng.roles.dev.state === 'working' && eng.roles.dev.toolCounts.Bash === 1 && eng.roles.dev.task.desc === 'Dev fix BUG-040', 'dev từ transcript, khử trùng hook');
  X({ ts: 8, ev: 'SubagentStop', sid: 'TEAM', aid: 'R1', atype: 'izi-team:reviewer' });
  eng.tick(20);
  ok(/idle|reporting/.test(eng.view('reviewer').state) && eng.view('reviewer#2').state === 'assigned' && eng.roles['reviewer#2'].task.desc === 'Review BUG-013/015', 'reviewer xong 1 lượt, nhân vật phụ còn lượt kia');
  X({ ts: 21, ev: 'tx:agent', source: 'tx', sid: 'TEAM', aid: 'D1', atype: 'izi-team:dev', tuid: 't3', finished: true });
  eng.tick(30);
  ok(eng.roles.dev.state === 'idle', 'dev xong theo transcript');
  ok(!eng.log.some(l => l.inferred), 'không suy đoán');
}
// 8. chuyến fix 4 dev song song (hook + transcript), dev thứ 6 dồn vào nhân vật chính; xong → nhân vật phụ về idle
{
  const eng = new Engine();
  const X = (o) => eng.ingest(Object.assign({ v: 2, sid: 'TEAM' }, o));
  const n = 6;
  for (let i = 1; i <= n; i++) {
    X({ ts: 10 + i * 0.1, ev: 'PreToolUse', tool: 'Agent', tuid: 'd' + i, sub: 'izi-team:dev', desc: 'T2 dev' + i + ' BUG-0' + i, bg: true });
    X({ ts: 10.05 + i * 0.1, ev: 'PostToolUse', tool: 'Agent', tuid: 'd' + i, sub: 'izi-team:dev', r_status: 'async_launched', r_agentId: 'A' + i });
  }
  // transcript đến không theo thứ tự, tool của từng agent
  for (const i of [3, 1, 6, 2, 5, 4]) X({ ts: 12, ev: 'tx:agent', source: 'tx', aid: 'A' + i, atype: 'izi-team:dev', tuid: 'd' + i, desc: 'T2 dev' + i + ' BUG-0' + i, finished: false });
  for (let i = 1; i <= n; i++) X({ ts: 13 + i, ev: 'PreToolUse', aid: 'A' + i, atype: 'izi-team:dev', tool: 'Edit', tuid: 'e' + i, summary: 'sửa BUG-0' + i });
  eng.tick(20);
  const ids = ['dev', 'dev#2', 'dev#3', 'dev#4', 'dev#5'];
  ok(ids.every(id => eng.view(id).state === 'working'), '5 nhân vật dev cùng làm: ' + ids.map(id => id + '=' + eng.view(id).state).join(','));
  ok(eng.roles.dev.active.length === 2 && ids.slice(1).every(id => eng.roles[id].active.length === 1), 'lượt thứ 6 dồn vào nhân vật chính');
  ok(eng.roles['dev#3'].task.desc === 'T2 dev3 BUG-03' && eng.roles['dev#3'].currentSummary === 'sửa BUG-03', 'mỗi nhân vật đúng phiếu + đúng tool của mình');
  ok(eng.runningOf('dev') === 6, 'runningOf dev = ' + eng.runningOf('dev'));
  for (let i = 1; i <= n; i++) X({ ts: 40 + i, ev: 'tx:agent', source: 'tx', aid: 'A' + i, atype: 'izi-team:dev', tuid: 'd' + i, finished: true, msg: 'STATUS: DONE' });
  eng.tick(60);
  ok(ids.every(id => eng.view(id).state === 'idle') && eng.runningOf('dev') === 0, 'cả chuyến xong → idle');
  ok(eng.log.filter(l => l.icon === '📝').length === n, 'đủ 6 báo cáo');
  // chuyến sau: lượt mới vào nhân vật chính trước
  X({ ts: 70, ev: 'PreToolUse', tool: 'Agent', tuid: 'd9', sub: 'izi-team:dev', desc: 'T3 dev1' });
  ok(eng.roles.dev.active.length === 1 && eng.roles['dev#2'].active.length === 0, 'chuyến sau dùng lại nhân vật chính');
  ok(ctx.IZI.Events.parseState('## Chuyến hiện tại\nT2: dev#1 BUG-1\n## Hàng đợi chuyến sau\nT3: x').train === 'T2', 'đọc chuyến hiện tại');
}
// 6. parser blocker 2 dạng
{
  const m = ctx.IZI.Events.parseBlockers('- [ ] BLK-02 | 10:00 | qa-web | cần tài khoản admin | chặn: WB-T01\n## BLK-01 — Build Android lỗi — RESOLVED\n- 12:30 devops: fail\n');
  ok(m.get('BLK-02').by === 'qa-web' && !m.get('BLK-02').resolved, 'blocker dạng bảng');
  ok(m.get('BLK-01').resolved && m.get('BLK-01').by === 'devops', 'blocker dạng tiêu đề');
}
// 7. bảng trạng thái: khóa in đậm, mức fix, các mục (tiêu đề / nhãn), NEED_HUMAN
{
  const P = ctx.IZI.Events.parseState;
  const s = P('# STATE\n**ENV_MODE**: local\nDEPLOY_PERMISSION: no\nMỨC FIX: urgent, high\nSTATUS: RUNNING\n**Vòng**: 3\nBước: 4 — dev fix\nĐợt: 2\n\n' +
    '## Chuyến hiện tại\nT4 — dev#1 BUG-010, dev#2 BUG-011\n\n- base abc123\n## Hàng đợi chuyến sau\n- BUG-012\n- BUG-013\n## Phân thiết bị\n(trống)\n' +
    'Nhàn rỗi:\n- reviewer: (b) chờ dev\n- qa-web: (a) trình duyệt\n\nAgent đang chạy: dev#1: a1 — BUG-010\nNhật ký:\n- Nhàn rỗi: x\n');
  ok(s.kv.env === 'local' && s.kv.deploy === 'no' && s.kv.batch === '2' && s.round === '3', 'khóa in đậm + đợt: ' + JSON.stringify(s.kv));
  ok(s.level.join() === 'urgent,high', 'mức fix: ' + s.level);
  ok(s.sections.train.length === 2 && /T4/.test(s.sections.train[0]), 'mục chuyến (tiêu đề, qua dòng trống): ' + JSON.stringify(s.sections.train));
  ok(s.sections.queue.length === 2 && s.sections.devices[0] === '(trống)', 'mục hàng đợi/thiết bị');
  ok(s.sections.idle.length === 2 && s.sections.idle[1].startsWith('qa-web'), 'mục nhàn rỗi dạng nhãn dừng ở dòng trống: ' + JSON.stringify(s.sections.idle));
  ok(s.sections.agents.length === 1 && /a1/.test(s.sections.agents[0]), 'mục agent dạng nhãn 1 dòng dừng ở nhãn kế: ' + JSON.stringify(s.sections.agents));
  ok(P('Tham số: quick').level.join() === 'urgent,high' && P('Tham số: all').level.length === 4 && P('Vòng: 1').level.join() === 'urgent,high,medium', 'mức fix mặc định theo tham số');
  ok(P('STATUS: NEED_HUMAN — thiếu quyền deploy\nCần làm: chạy /team và trả lời câu hỏi deploy').human.reason === 'thiếu quyền deploy' &&
     P('STATUS: NEED_HUMAN\nCần làm: cấp SSH').human.todo === 'cấp SSH', 'lý do NEED_HUMAN cùng dòng + cần làm');
  ok(P('STATUS: NEED_HUMAN\nLý do: BUG-009 retest fail 3 lần').human.reason === 'BUG-009 retest fail 3 lần', 'lý do NEED_HUMAN dòng riêng');
  // izi-company: khối Loại/Phương án/Khuyên/Dự phòng
  {
    const q = P('STATUS: NEED_HUMAN\nLý do: còn 3 bug medium ngoài mức fix\nCần làm: chọn mở rộng mức fix hay phát hành\nLoại: QUYẾT\nPhương án: a) mở rộng · b) phát hành, ghi tồn\nKhuyên: b — không chặn ngày ra mắt\n\n## Nhật ký\n- x').human;
    ok(q.kind === 'QUYẾT' && q.advice === 'b — không chặn ngày ra mắt' && q.reason === 'còn 3 bug medium ngoài mức fix' && q.todo === 'chọn mở rộng mức fix hay phát hành', 'NEED_HUMAN Loại QUYẾT + Khuyên: ' + JSON.stringify(q));
    const h = P('**STATUS**: NEED_HUMAN\n**Lý do**: thiếu Paid Apps Agreement\n**Loại**: TAY\nDự phòng: c').human;
    ok(h.kind === 'TAY' && h.advice === '', 'NEED_HUMAN Loại TAY in đậm: ' + JSON.stringify(h));
    const o = P('STATUS: NEED_HUMAN\nLý do: thiếu SSH').human;
    ok(o.kind === '' && o.advice === '', 'NEED_HUMAN cũ không có Loại');
    ok(P('STATUS: NEED_HUMAN\nLoại: QUYẾT\nKhuyên: a').human.reason === '', 'dòng Loại không bị lấy làm lý do');
    ok(P('STATUS: NEED_HUMAN\nLoại: quyet').human.kind === 'QUYẾT', 'Loại không dấu/chữ thường');
    ok(P('STATUS: NEED_HUMAN\nLúc: 2026-12-04 09:30\nthiếu SSH server production\nLoại: TAY').human.reason === 'thiếu SSH server production', 'dòng Lúc không bị lấy làm lý do');
    const at = P('STATUS: NEED_HUMAN\nLý do: chọn host\nCần làm: chọn a/b\nLúc: 2026-12-04 09:30\nLoại: QUYẾT\nKhuyên: a').human;
    ok(at.reason === 'chọn host' && at.todo === 'chọn a/b' && at.kind === 'QUYẾT', 'khối có Lúc: ' + JSON.stringify(at));
  }
  // đếm bug theo mức fix
  const eng = new Engine({});
  eng.ingest({ v: 2, ts: 1, ev: 'fs:change', source: 'fs', file: 'STATE.md', text: 'MỨC FIX: urgent, high\nVòng: 1', init: true });
  eng.ingest({ v: 2, ts: 1, ev: 'fs:bugmeta', source: 'fs', bugs: { 'BUG-003': { retest_count: '2', file: 'BUG-003-x.md' } } });
  eng.ingest({ v: 2, ts: 1, ev: 'fs:change', source: 'fs', file: 'BUGS.md', init: true, text: '| ID | Pri | Type | Comp | Status | Title | Assignee |\n|---|---|---|---|---|---|---|\n' +
    '| BUG-001 | high | bug | web | in_review | a | dev |\n| BUG-002 | medium | ux | web | open | b | - |\n| BUG-003 | urgent | bug | mobile | reopened | c | dev |\n| BUG-004 | low | ui | web | done | d | - |\n| BUG-005 | high | bug | web | wontfix | e | - |' });
  const c = eng.bugCounts();
  ok(c.inLevel === 2 && c.outLevel === 1 && c.medium === 1 && c.done === 1 && c.wontfix === 1 && c.st.in_review === 1 && c.st.reopened === 1, 'đếm theo mức fix: ' + JSON.stringify(c));
  const ob = eng.openBugs();
  ok(ob.map(b => b.id).join() === 'BUG-003,BUG-001,BUG-002' && ob[0].retest === 2 && ob[0].file === 'BUG-003-x.md' && !ob[2].inLevel, 'danh sách bug mở xếp đúng: ' + ob.map(b => b.id));
  // tuổi blocker: có sẵn lúc mở → since = lúc đọc, sinceKnown false; blocker mới → true
  eng.ingest({ v: 2, ts: 10, ev: 'fs:change', source: 'fs', file: 'BLOCKERS.md', init: true, text: '- [ ] BLK-01 | 09:00 | qa-web | cần admin | x' });
  eng.ingest({ v: 2, ts: 50, ev: 'fs:change', source: 'fs', file: 'BLOCKERS.md', text: '- [ ] BLK-01 | 09:00 | qa-web | cần admin | x\n- [ ] BLK-02 | 09:05 | qa-mobile | cần OTP | y' });
  const b1 = eng.fs.blockers.get('BLK-01'), b2 = eng.fs.blockers.get('BLK-02');
  ok(b1.since === 10 && !b1.sinceKnown && b2.since === 50 && b2.sinceKnown, 'tuổi blocker');
}
// 6. giai đoạn build (team-build): khóa STATE, đợt B<n>, FEATURES.md, Kanban tính năng
{
  const E = ctx.IZI.Events;
  const st = E.parseState('STATUS: RUNNING\n**GIAI ĐOẠN:** BUILD\nBASE: mới\nSTACK: Flutter · React · NestJS · PostgreSQL\nĐợt build: 2/4\nĐợt: 1\n\n## Đợt hiện tại\nB2: dev#1 FEAT-001; dev#2 FEAT-003 · base develop@abc\n\n## Tính năng chờ\n- FEAT-004 (chờ FEAT-001)\n\n## Chuyến hiện tại\nT1: BUG-001\n');
  ok(st.kv.phase === 'BUILD' && st.kv.base === 'mới' && /NestJS/.test(st.kv.stack) && st.kv.waveOf === '2/4', 'khóa build: ' + JSON.stringify(st.kv));
  ok(st.kv.batch === '1', '"Đợt build" không bị khóa "Đợt" bắt nhầm: ' + st.kv.batch);
  ok(st.wave === 'B2' && st.train === 'T1', 'đợt B2 + chuyến T1: ' + st.wave + ' ' + st.train);
  ok(st.sections.wave.length === 1 && st.sections.featq[0].startsWith('FEAT-004'), 'mục đợt hiện tại / tính năng chờ');
  ok(E.parseWave('Đợt build: 3/5') === 'B3' && E.parseWave('Vòng: 1') === '', 'đợt từ dòng Đợt build');
  const HDR = '| ID | Pri | Wave | Comp | Status | Title | Depends | Assignee |\n|---|---|---|---|---|---|---|---|\n';
  const F1 = HDR + '| FEAT-000 | must | B0 | all | merged | Nền móng | - | dev |\n| **FEAT-001** | must | B1 | backend,mobile | `in_progress` | Đặt đơn | FEAT-000 | dev#1 |\n' +
    '| FEAT-002 | must | B1 | web | todo | Duyệt đơn | FEAT-000 | - |\n| FEAT-003 | optional | B2 | mobile | dropped | Chia sẻ | - | - |';
  const pf = E.parseFeatures(F1);
  ok(pf.size === 4 && pf.get('FEAT-001').status === 'in_progress' && pf.get('FEAT-001').wave === 'B1' && pf.get('FEAT-002').title === 'Duyệt đơn', 'đọc FEATURES.md');
  const acts = [], eng = new Engine({ onAction: a => acts.push(a) });
  eng.ingest({ v: 2, ts: 1, ev: 'fs:change', source: 'fs', file: 'STATE.md', init: true, text: 'GIAI ĐOẠN: BUILD\nĐợt build: 1/2' });
  eng.ingest({ v: 2, ts: 1, ev: 'fs:change', source: 'fs', file: 'FEATURES.md', init: true, text: F1 });
  ok(eng.building() && acts.filter(a => a.type === 'feat_status').length === 0, 'nội dung có sẵn không sinh sự kiện');
  eng.ingest({ v: 2, ts: 5, ev: 'fs:change', source: 'fs', file: 'FEATURES.md', text: F1.replace('`in_progress`', 'merged').replace('| todo |', '| in_progress |') });
  const fa = acts.filter(a => a.type === 'feat_status');
  ok(fa.length === 2 && fa.some(a => a.id === 'FEAT-001' && a.to === 'merged' && a.by === 'devops') && fa.some(a => a.id === 'FEAT-002' && a.to === 'in_progress'), 'đổi trạng thái tính năng: ' + JSON.stringify(fa));
  const c = eng.featCounts();
  ok(c.total === 3 && c.dropped === 1 && c.st.merged === 2 && c.st.in_progress === 1 && c.waveTotal === 1, 'đếm tính năng: ' + JSON.stringify(c));
  ok(eng.openFeatures().map(x => x.id).join() === 'FEAT-002', 'tính năng chưa ghép');
  ok(eng.log.some(l => /FEAT-001: in_progress → merged/.test(l.text)), 'nhật ký ghi tính năng đã ghép');
  eng.ingest({ v: 2, ts: 9, ev: 'fs:change', source: 'fs', file: 'STATE.md', text: 'GIAI ĐOẠN: TEST\nVòng: 1' });
  ok(!eng.building(), 'sang TEST thì hết chế độ build');
  const e2 = new Engine({});
  e2.ingest({ v: 2, ts: 1, ev: 'fs:change', source: 'fs', file: 'FEATURES.md', init: true, text: F1 });
  ok(e2.building(), 'chưa ghi giai đoạn: có FEATURES.md, chưa có bug → coi là build');
}
console.log((fails ? '❌' : '✅') + ' ' + passes + ' pass, ' + fails + ' fail');
process.exit(fails ? 1 : 0);
