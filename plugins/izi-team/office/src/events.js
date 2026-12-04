// events.js — đọc sự kiện v2, ghép danh tính, máy trạng thái mỗi vai, suy diễn sự kiện từ file qa/.
// Không phụ thuộc DOM: chạy được trong trình duyệt và trong node (test).
// Luật ghép: xem office/FIELDS.md.
(function (G) {
  const TEAM = ['pm', 'ba', 'qa-mobile', 'qa-web', 'qa-e2e', 'designer', 'dev', 'reviewer', 'devops', 'release', 'store-review', 'demo-data'];
  // nhân vật phụ cho lượt chạy song song cùng vai (chuyến fix nhiều dev, 2 qa-mobile Android ∥ iOS, 2 reviewer…)
  const SLOTS = { 'dev': ['dev#2', 'dev#3', 'dev#4', 'dev#5'], 'qa-mobile': ['qa-mobile#2'], 'qa-web': ['qa-web#2'], 'reviewer': ['reviewer#2'] };
  const EXTRA = [].concat.apply([], Object.keys(SLOTS).map(k => SLOTS[k]));
  const ALL = TEAM.concat(EXTRA, ['guest']);
  const base = (id) => String(id || '').split('#')[0];
  const T = { THINK: 30, REPORT: 6, SLEEP: 300, DISPATCH: 3, READ: 3, ERR: 10, PM_WORK: 30, MATCH_WIN: 5, BG_FAST: 2 };

  // "izi-team:qa-web" → "qa-web"; vai lạ → null
  function normRole(s) {
    if (!s) return null;
    s = String(s).toLowerCase().trim();
    const i = s.lastIndexOf(':'); if (i >= 0) s = s.slice(i + 1);
    return TEAM.indexOf(s) > 0 ? s : null;      // 'pm' không phải sub agent
  }
  function toolIcon(tool, summary) {
    tool = tool || '';
    if (tool === 'Bash') return '🔨';
    if (tool === 'Read') return '📄';
    if (/^(Write|Edit|MultiEdit|NotebookEdit)$/.test(tool)) return '✏️';
    if (/^(Grep|Glob)$/.test(tool)) return '🔍';
    if (/mobile-mcp/.test(tool)) return '📱';
    if (/playwright/.test(tool)) return '🌐';
    if (/^(Agent|Task)$/.test(tool)) return '📋';
    if (/^(WebFetch|WebSearch)$/.test(tool)) return '🌍';
    if (/^Todo/.test(tool)) return '🗒️';
    return '🔧';
  }
  function shortTool(tool) {
    if (!tool) return '';
    // mcp__x__mobile_take_screenshot / mcp__plugin_izi-team_playwright__browser_click → phần sau dấu __ CUỐI
    if (!/^mcp__/.test(tool)) return tool;
    return tool.split('__').pop().replace(/^(mobile_|browser_)/, '');
  }

  // ---------- parser file qa/ ----------
  function parseState(t) {
    const g = (re) => { const m = t.match(re); return m ? m[1].trim() : ''; };
    const stepLine = g(/^\s*\**B[ưu][ớo]c\**\s*[:=]\s*(.+)$/mi);
    const stepNum = (stepLine.match(/^(\d+(?:\.\d+)?)/) || [])[1] || '';
    const kv = {};
    for (const [k, re] of KV) { const m = t.match(new RegExp('^\\s*\\**\\s*(?:' + re + ')\\s*\\**\\s*[:=]\\s*\\**\\s*(.+?)\\s*\\**\\s*$', 'mi')); if (m) kv[k] = m[1].trim().slice(0, 140); }
    const sections = {};
    for (const [k, re] of SECTIONS) { const s = section(t, re); if (s) sections[k] = s; }
    const status = g(/^\s*\**\s*STATUS\s*\**\s*:\s*\**\s*([A-Z_]+)/m);
    return {
      env: g(/ENV_MODE\**\s*:\s*\**\s*([\w-]+)/),
      status,
      round: g(/^\s*\**V[òo]ng\**\s*[:=]\s*(\d+)/mi),
      step: stepNum, stepText: stepLine.slice(0, 90),
      train: parseTrain(t),
      wave: parseWave(t),
      level: parseLevel(t),
      kv, sections,
      human: status === 'NEED_HUMAN' ? needHuman(t) : null,
      lines: t.split('\n').filter(l => /^\**\s*(ENV_MODE|STATUS|Phạm vi|Tham số|Vòng|Bước)\s*\**\s*:/i.test(l.trim())).slice(0, 8),
    };
  }
  // dòng "khóa: giá trị" ở đầu STATE.md (chấp nhận in đậm **Khóa**:)
  const KV = [['env', 'ENV_MODE'], ['deploy', 'DEPLOY_PERMISSION'], ['level', 'M[ỨứUu]C\\s*FIX'], ['batch', 'Đ[ợo]t'], ['scope', 'Ph[ạa]m vi'],
    ['params', 'Tham s[ốo]'], ['designer', 'Designer'], ['stop', 'Đi[ềe]u ki[ệe]n d[ừu]ng'],
    // giai đoạn build (skill team-build): "Đợt build" không bị khóa "Đợt" bắt nhầm vì sau "Đợt" phải là dấu ':'
    ['phase', 'GIAI\\s*Đo[ạa]n'], ['base', 'BASE'], ['stack', 'STACK'], ['waveOf', 'Đ[ợo]t\\s*build'], ['strict', 'BUILD_STRICT'],
    ['platform', 'N[ỀềEe]N\\s*T[ẢảAa]NG'], ['release', 'PH[ÁáAa]T\\s*H[ÀàAa]NH']];
  // các mục nhiều dòng PM ghi trong STATE.md (team/SKILL.md › qa/STATE.md)
  const SECTIONS = [['train', 'Chuy[ếe]n hi[ệe]n t[ạa]i'], ['queue', 'H[àa]ng đ[ợo]i chuy[ếe]n sau'], ['agents', 'Agent đang ch[ạa]y'],
    ['devices', 'Ph[âa]n thi[ếe]t b[ịi]'], ['idle', 'Nh[àa]n r[ỗo]i'],
    ['wave', 'Đ[ợo]t hi[ệe]n t[ạa]i'], ['featq', 'T[íi]nh n[ăa]ng ch[ờo]']];
  const ANY_LABEL = new RegExp('^\\**\\s*(?:' + KV.concat(SECTIONS).map(x => x[1]).concat(['STATUS', 'V[òo]ng', 'B[ưu][ớo]c', 'Nh[ậa]t k[ýy]']).join('|') + ')\\s*\\**\\s*[:=]', 'i');
  // Mục dạng tiêu đề "## Tên" → tới tiêu đề kế tiếp; dạng nhãn "Tên: …" → tới dòng trống hoặc nhãn khác. → mảng dòng (≤12) | null
  function section(t, re) {
    const L = t.split('\n'), head = new RegExp('^\\s*(#{1,4}\\s*)?\\**\\s*(?:' + re + ')\\s*\\**\\s*[:：]?\\s*\\**\\s*(.*)$', 'i');
    for (let i = 0; i < L.length; i++) {
      const m = L[i].match(head); if (!m) continue;
      const isHead = !!m[1], out = [];
      const first = m[2].replace(/^[—–-]\s*/, '').trim(); if (first) out.push(first);
      for (let j = i + 1; j < L.length && out.length < 12; j++) {
        const l = L[j];
        if (/^\s*#/.test(l)) break;
        if (!l.trim()) { if (!isHead && out.length) break; continue; }
        if (!isHead && /^\S/.test(l) && !/^([-*+]|\d+[.)])\s/.test(l) && ANY_LABEL.test(l)) break;
        out.push(l.trim().replace(/^[-*+]\s+/, ''));
      }
      return out;
    }
    return null;
  }
  const PRIS = ['urgent', 'high', 'medium', 'low'];
  // MỨC FIX → danh sách mức; STATE cũ không có dòng này → theo Tham số (quick/all) hoặc mặc định urgent+high+medium
  function parseLevel(t) {
    let s = (t.match(/^\s*\**\s*M[ỨứUu]C\s*FIX\s*\**\s*[:=]\s*(.+)$/mi) || [])[1] || '';
    if (!s) { const p = (t.match(/^\s*\**\s*Tham s[ốo]\s*\**\s*:\s*(.+)$/mi) || [])[1] || ''; s = /\ball\b/i.test(p) ? 'urgent high medium low' : /\bquick\b/i.test(p) ? 'urgent high' : 'urgent high medium'; }
    const lv = PRIS.filter(p => new RegExp('\\b' + p + '\\b', 'i').test(s));
    return lv.length ? lv : ['urgent', 'high', 'medium'];
  }
  // STATUS: NEED_HUMAN — lý do: phần sau trên cùng dòng, dòng "Lý do:", hoặc dòng không trống kế tiếp; "Cần làm:" nếu có
  // Dưới izi-company thêm khối "Loại: QUYẾT|TAY", "Khuyên: …" (SPEC công ty §2) → kind 'QUYẾT' | 'TAY' | '', advice
  const HUMAN_LABEL = /^[-*]?\s*\**\s*(?:L[ýy] do|Reason|(?:Vi[ệe]c\s+)?C[ầa]n l[àa]m|Lo[ạa]i|Ph[ưu][ơo]ng [áa]n|Khuy[êe]n|D[ựu] ph[òo]ng)\s*\**\s*[:：]/i;
  const HUMAN_AT = /^[-*]?\s*\**\s*L[úu]c\s*\**\s*[:：]/i;   // "Lúc: <giờ ghi NEED_HUMAN>" (SPEC công ty §12.2) — bỏ qua khi tìm lý do
  function humanField(t, L, i, re) {
    const lr = new RegExp('^\\s*[-*]?\\s*\\**\\s*(?:' + re + ')\\s*\\**\\s*[:：]\\s*(.+)$', 'i');
    if (i >= 0) for (let j = i + 1; j < L.length && j <= i + 12; j++) { if (/^\s*#/.test(L[j])) break; const m = L[j].match(lr); if (m) return m[1].trim(); }
    const m = t.match(new RegExp(lr.source, 'mi')); return m ? m[1].trim() : '';
  }
  function needHuman(t) {
    const L = t.split('\n'), i = L.findIndex(l => /^\s*\**\s*STATUS\s*\**\s*:\s*\**\s*NEED_HUMAN/.test(l));
    const same = i >= 0 ? L[i].replace(/^.*NEED_HUMAN\**/, '').replace(/^[\s—–:\-(]+/, '').replace(/\)\s*$/, '').trim() : '';
    const lab = t.match(/^\s*[-*]?\s*\**\s*(?:L[ýy] do|Reason)\s*\**\s*[:：—–-]\s*(.+)$/mi);
    const todo = t.match(/^\s*[-*]?\s*\**\s*(?:Vi[ệe]c\s+)?C[ầa]n l[àa]m\s*\**\s*[:：]\s*(.+)$/mi);
    let reason = same || (lab ? lab[1].trim() : '');
    if (!reason && i >= 0) for (let j = i + 1; j < L.length; j++) { const l = L[j].trim(); if (!l || HUMAN_AT.test(l)) continue; if (/^#/.test(l) || ANY_LABEL.test(l) || HUMAN_LABEL.test(l)) break; reason = l.replace(/^[-*+]\s+/, ''); break; }
    const k = humanField(t, L, i, 'Lo[ạa]i').replace(/[*`]/g, '').trim();
    const kind = /^QUY[ẾếEe]T/i.test(k) ? 'QUYẾT' : /^TAY\b/i.test(k) ? 'TAY' : '';
    const advice = humanField(t, L, i, 'Khuy[êe]n').replace(/\*\*/g, '').slice(0, 200);
    return { reason: reason.slice(0, 240), todo: todo ? todo[1].trim().slice(0, 200) : '', kind, advice };
  }
  // "Chuyến hiện tại" → T<n> đầu tiên trong mục đó (cắt ở mục kế tiếp, không lấy nhầm "Hàng đợi chuyến sau")
  function parseTrain(t) {
    const i = t.search(/Chuy[ếe]n hi[ệe]n t[ạa]i/i); if (i < 0) return '';
    let sec = t.slice(i, i + 600); const j = sec.slice(10).search(/\n\s*(#|\*\*|H[àa]ng đợi|Nh[ậa]t k[ýy]|Ph[âa]n thi)/i); if (j >= 0) sec = sec.slice(0, j + 10);
    return (sec.match(/\bT(\d+)\b/) || [''])[0];
  }
  // đợt build: B<n> đầu tiên trong mục "Đợt hiện tại"; không có → số trong dòng "Đợt build: n/tổng"
  function parseWave(t) {
    const i = t.search(/Đ[ợo]t hi[ệe]n t[ạa]i/i);
    if (i >= 0) { let sec = t.slice(i, i + 600); const j = sec.slice(10).search(/\n\s*(#|\*\*)/); if (j >= 0) sec = sec.slice(0, j + 10); const m = sec.match(/\bB(\d+)\b/); if (m) return m[0]; }
    const m = t.match(/^\s*\**\s*Đ[ợo]t\s*build\s*\**\s*[:=]\s*\**\s*B?(\d+)/mi);
    return m ? 'B' + m[1] : '';
  }
  // qa/FEATURES.md: | ID | Pri | Wave | Comp | Status | Title | Depends | Assignee | (đọc theo tên cột nếu có dòng tiêu đề)
  function parseFeatures(t) {
    const out = new Map();
    let cols = null;
    for (const line of t.split('\n')) {
      if (!/^\s*\|/.test(line)) continue;
      const cells = line.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      if (/^ID$/i.test(cells[0])) { cols = cells.map(c => c.toLowerCase()); continue; }
      const idm = cells[0].replace(/\*/g, '').match(/^FEAT-\d+/i); if (!idm) continue;
      const c = cols || ['id', 'pri', 'wave', 'comp', 'status', 'title', 'depends', 'assignee'];
      const get = (...names) => { for (const n of names) { const i = c.indexOf(n); if (i >= 0) return cells[i] || ''; } return ''; };
      const id = idm[0].toUpperCase(), st = get('status').toLowerCase().replace(/[`*]/g, '').trim();
      out.set(id, { id, pri: get('pri', 'priority').toLowerCase(), wave: get('wave').toUpperCase(), comp: get('comp', 'components', 'component').toLowerCase(),
        status: FEAT_ST.indexOf(st) >= 0 ? st : (st || 'todo'), title: get('title'), depends: get('depends'), assignee: get('assignee') });
    }
    return out;
  }
  const FEAT_ST = ['todo', 'in_progress', 'in_review', 'approved', 'merged', 'blocked', 'dropped'];
  function parseBugs(t) {
    const out = new Map();
    let cols = null;
    for (const line of t.split('\n')) {
      if (!/^\s*\|/.test(line)) continue;
      const cells = line.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      if (/^ID$/i.test(cells[0])) { cols = cells.map(c => c.toLowerCase()); continue; }
      if (!/^BUG-\d+/i.test(cells[0])) continue;
      const c = cols || ['id', 'pri', 'type', 'comp', 'status', 'title', 'assignee'];
      const get = (...names) => { for (const n of names) { const i = c.indexOf(n); if (i >= 0) return cells[i] || ''; } return ''; };
      const id = cells[0].toUpperCase();
      out.set(id, { id, pri: get('pri', 'priority').toLowerCase(), type: get('type').toLowerCase(), comp: get('comp', 'component').toLowerCase(),
        status: get('status').toLowerCase(), title: get('title'), assignee: get('assignee') });
    }
    return out;
  }
  // Hỗ trợ 2 dạng: "- [ ] BLK-01 | giờ | qa-mobile | cần gì | chặn: …" / "- [x] BLK-01 | RESOLVED | …"
  // và dạng tiêu đề "## BLK-01 — tiêu đề — RESOLVED" + các dòng "- … devops: …"
  function parseBlockers(t) {
    const out = new Map();
    const lines = t.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      let m = l.match(/^\s*[-*]\s*\[( |x|X)\]\s*(BLK-\d+)\s*\|?(.*)$/);
      if (m) {
        const parts = m[3].split('|').map(s => s.trim());
        const done = m[1].toLowerCase() === 'x' || /RESOLVED/i.test(m[3]);
        const prev = out.get(m[2]) || {};
        const by = parts.map(normRole).find(Boolean) || prev.by || null;
        out.set(m[2], { id: m[2], by, text: (done ? prev.text : parts.slice(2).join(' | ')) || parts.join(' | '), resolved: done, raw: m[3] });
        continue;
      }
      m = l.match(/^\s*#{2,4}\s*(BLK-\d+)\s*[—–:-]*\s*(.*)$/);
      if (m) {
        let body = '', j = i + 1;
        for (; j < lines.length && !/^\s*#{1,4}\s/.test(lines[j]); j++) body += lines[j] + '\n';
        const who = (body.match(/\b(store-review|demo-data|qa-mobile|qa-web|qa-e2e|designer|ba|dev|devops|reviewer|release)\s*:/) || [])[1] || null;
        out.set(m[1], { id: m[1], by: who, text: m[2].replace(/[—–-]\s*RESOLVED\s*$/i, '').trim(), resolved: /RESOLVED/i.test(m[2]) || /^\s*-\s*RESOLVED/mi.test(body), raw: body });
      }
    }
    return out;
  }
  function blockerHelper(b) { return /server|deploy|build|emulator|simulator|docker|pm2|ssh|gradle|xcode/i.test(b.text + ' ' + (b.raw || '')) ? 'devops' : 'dev'; }
  function compRole(comp) { return { mobile: 'qa-mobile', web: 'qa-web', e2e: 'qa-e2e', admin: 'qa-web', 'web-admin': 'qa-web' }[comp] || null; }

  // ---------- Engine ----------
  function Engine(opts) {
    opts = opts || {};
    this.onAction = opts.onAction || function () {};
    this.reset();
  }
  Engine.prototype.reset = function () {
    this.roles = {};
    for (const id of ALL) this.roles[id] = {
      id, state: 'idle', idleSince: 0, task: null, active: [], currentTool: '', currentSummary: '', toolTs: 0, lastToolTs: 0,
      toolHistory: [], toolCounts: {}, runs: 0, lastError: 0, inferred: false, stopTs: 0, startTs: 0, bugsCreated: 0, bugsFixed: 0, blocked: [], report: '',
    };
    this.tickets = [];
    this.aidRole = new Map();          // agent_id → vai | IGNORE
    this.sess = new Map();             // session_id → 'team' | 'other'
    this.seen = new Map();             // khử trùng hook ↔ transcript theo tool_use_id
    this.now = 0; this.t0 = 0;
    this.pm = { lastDispatch: 0, lastRead: 0, lastTool: 0 };
    this.fs = { state: null, bugs: new Map(), blockers: new Map(), features: new Map(), bugmeta: {}, reviews: {}, released: false, haveState: false, haveBugs: false, haveBlk: false, haveFeat: false };
    this.stepTimes = {}; this.log = []; this.server = { deployTs: 0, failTs: 0 };
    this.lastEditor = { role: null, ts: 0 }; this.editors = {};
    this.count = 0; this.unknownCount = 0; this.ignored = 0; this.otherSessions = new Set();
  };
  const IGNORE = '#ignore';
  Engine.prototype.addLog = function (ts, role, icon, text, extra) {
    this.log.push(Object.assign({ ts, role, icon, text }, extra || {}));
    if (this.log.length > 300) this.log.splice(0, this.log.length - 300);
  };
  Engine.prototype.act = function (type, data) { this.onAction(Object.assign({}, data || {}, { type, ts: this.now })); };

  // chuẩn hóa sự kiện v1 (bản cũ) → v2
  function upgrade(e) {
    if (e.v === 2 || !e.event) return e;
    return { v: 1, ts: e.ts, ev: e.event, tool: e.tool, sub: e.agent, atype: e.event && e.event.indexOf('Subagent') === 0 ? e.agent : '', desc: e.desc, prompt: e.prompt,
      aid: e.event && e.event.indexOf('Subagent') === 0 ? e.agent_id : '', r_agentId: e.event === 'PostToolUse' ? e.agent_id : '', sid: '', tp: '' };
  }
  // phiên: '' (log v1, chỉ ghi việc của team) coi là team; phiên đã giao việc cho izi-team:* là team;
  // phiên chỉ giao việc cho agent ngoài team (vd. general-purpose ở một tab Claude khác) là 'other' → bỏ qua.
  Engine.prototype.kind = function (sid) { return !sid ? 'team' : (this.sess.get(sid) || ''); };
  Engine.prototype.markTeam = function (sid) { if (sid && this.sess.get(sid) !== 'team') { this.sess.set(sid, 'team'); this.otherSessions.delete(sid); } };
  Engine.prototype.markOther = function (sid) { if (sid && !this.sess.get(sid)) { this.sess.set(sid, 'other'); this.otherSessions.add(sid); } };

  // phiên bản plugin mà phiên team (hoặc phiên gần nhất) đang chạy — lấy từ trường pv của hook
  Engine.prototype.teamVersion = function () {
    const m = this.pvBySid || {}; let best = null, bestTeam = null;
    for (const sid in m) {
      const x = m[sid];
      if (!best || x.ts > best.ts) best = x;
      if (this.kind(sid) === 'team' && (!bestTeam || x.ts > bestTeam.ts)) bestTeam = x;
    }
    return (bestTeam || best || {}).pv || '';
  };

  Engine.prototype.ingest = function (e) {
    if (!e || typeof e.ts !== 'number') return;
    e = upgrade(e);
    if (!this.t0) this.t0 = e.ts;
    if (e.ts > this.now) this.now = e.ts;
    this.count++;
    const ev = e.ev || '';
    if (ev.indexOf('fs:') === 0) return this.ingestFs(e);
    if (ev === 'tx:agent') return this.onTxAgent(e);
    if (e.pv) { this.pvBySid = this.pvBySid || {}; this.pvBySid[e.sid || ''] = { pv: e.pv, ts: e.ts }; }
    if (ev === 'SessionStart' || ev === 'UserPromptSubmit') { if (ev === 'UserPromptSubmit' && this.kind(e.sid) === 'team') this.addLog(e.ts, 'pm', '💬', 'Người dùng gửi yêu cầu'); return; }
    if (ev === 'Stop') return;
    if (ev === 'SubagentStart') return this.onSubStart(e);
    if (ev === 'SubagentStop') return this.onSubStop(e);
    if (ev === 'PreToolUse' || ev === 'PostToolUse' || ev === 'PostToolUseFailure') {
      // cùng một lời gọi tool có thể đến từ hook và từ transcript → chỉ xử lý một lần
      if (e.tuid) { const k = (ev === 'PreToolUse' ? 'P' : 'R') + e.tuid; if (this.seen.has(k)) return; this.seen.set(k, e.ts); if (this.seen.size > 6000) { let n = 0; for (const key of this.seen.keys()) { this.seen.delete(key); if (++n > 2000) break; } } }
      const isAgent = e.tool === 'Agent' || e.tool === 'Task';
      if (isAgent && !e.aid) return ev === 'PreToolUse' ? this.onDispatch(e) : this.onAgentPost(e);
      const owner = this.ownerOf(e);
      if (!owner) { this.ignored++; return; }
      return this.onTool(owner, e);
    }
  };

  // Ai sở hữu một sự kiện tool? aid → vai (đã ghép) / agent_type; không aid → PM nếu là phiên team; còn lại null (bỏ qua)
  Engine.prototype.ownerOf = function (e) {
    if (e.aid) {
      if (this.aidRole.has(e.aid)) { const r = this.aidRole.get(e.aid); return r === IGNORE ? null : r; }
      const r = normRole(e.atype);
      if (r) { this.markTeam(e.sid); const t = this.matchTicket(e.aid, r, e.ts); const rr = t ? t.role : this.slotFor(r); this.aidRole.set(e.aid, rr); return rr; }
      if (this.kind(e.sid) === 'team') { this.aidRole.set(e.aid, 'guest'); return 'guest'; }
      this.unknownCount++;
      return null;
    }
    const k = this.kind(e.sid);
    if (k === 'team') return 'pm';
    // phiên chưa phân loại: chạm file điều phối của /team → là phiên team
    if (!k && /qa\/(STATE|BUGS|BLOCKERS)\.md|izi-team:team/.test((e.summary || '') + ' ' + (e.touch || []).join(' '))) { this.markTeam(e.sid); return 'pm'; }
    return null;
  };
  Engine.prototype.matchTicket = function (aid, role, ts) {
    let best = null;
    for (const t of this.tickets) {
      if (t.aid || t.status === 'closed') continue;
      if (role ? base(t.role) === base(role) : Math.abs(ts - t.ts) <= T.MATCH_WIN) if (!best || t.ts > best.ts) best = t;
    }
    if (best) { best.aid = aid; if (best.status === 'open') best.status = 'matched'; }
    return best;
  };
  // chỗ ngồi cho lượt mới của vai: nhân vật chính nếu rảnh, không thì nhân vật phụ đầu tiên đang rảnh; hết chỗ → dồn vào nhân vật chính
  Engine.prototype.slotFor = function (role) {
    if (!this.roles[role] || !this.roles[role].active.length) return role;
    const sl = SLOTS[role] || [];
    for (const s of sl) if (!this.roles[s].active.length && this.roles[s].state !== 'reporting') return s;
    for (const s of sl) if (!this.roles[s].active.length) return s;
    return role;
  };
  // số lượt đang chạy theo vai gốc (gộp nhân vật phụ)
  Engine.prototype.runningOf = function (role) {
    let n = this.roles[role] ? this.roles[role].active.length : 0;
    for (const s of SLOTS[role] || []) n += this.roles[s].active.length;
    return n;
  };
  Engine.prototype.onDispatch = function (e) {
    let role = normRole(e.sub);
    if (role) this.markTeam(e.sid);
    else if (this.kind(e.sid) === 'team') role = 'guest';
    else { this.markOther(e.sid); this.ignored++; return; }
    if (e.tuid && this.ticketBy(e.tuid)) return;
    role = this.slotFor(role);
    const t = { tuid: e.tuid || ('t' + this.count), role, sub: e.sub || '', desc: e.desc || e.summary || '', prompt: e.prompt || '', ts: e.ts, bg: !!e.bg, status: 'open', aid: '' };
    this.addTicket(t);
    this.pm.lastDispatch = e.ts;
    const r = this.roles[role];
    const busy = r.active.length > 0;
    this.assign(r, t, e.ts);
    this.addLog(e.ts, 'pm', '📋', 'Giao việc → ' + (role === 'guest' ? (e.sub || 'agent khác') : role.replace('#', ' ')) + ': ' + t.desc + (t.bg ? ' (nền)' : ''));
    this.act('dispatch', { role, ticket: t, busy });
  };
  Engine.prototype.addTicket = function (t) { this.tickets.push(t); if (this.tickets.length > 300) this.tickets.splice(0, this.tickets.length - 300); };
  // một vai có thể chạy nhiều lượt song song (vd. 2 reviewer) → r.active
  Engine.prototype.assign = function (r, t, ts) {
    if (r.active.indexOf(t) >= 0) return;
    const fresh = r.active.length === 0;
    r.active.push(t); r.task = t; r.runs++;
    if (fresh || r.state === 'reporting' || r.state === 'idle' || r.state === 'sleeping') {
      r.state = 'assigned'; r.startTs = t.ts || ts; r.inferred = false; r.report = '';
      r.currentTool = ''; r.currentSummary = ''; r.toolTs = 0;
    }
  };
  Engine.prototype.ticketBy = function (tuid) { for (let i = this.tickets.length - 1; i >= 0; i--) if (this.tickets[i].tuid === tuid) return this.tickets[i]; return null; };
  Engine.prototype.onAgentPost = function (e) {
    let t = (e.tuid && this.ticketBy(e.tuid)) || null;
    if (!t && !e.sid) { const rl = normRole(e.sub) || 'guest'; for (let i = this.tickets.length - 1; i >= 0; i--) { const x = this.tickets[i]; if (base(x.role) === rl && x.status !== 'closed') { t = x; break; } } }   // v1 không có tool_use_id
    if (!t) { if (e.r_agentId && this.kind(e.sid) !== 'team') this.aidRole.set(e.r_agentId, IGNORE); return; }
    const aid = e.r_agentId || '';
    if (aid) { this.aidRole.set(aid, t.role); if (!t.aid) t.aid = aid; }
    const fast = (e.ts - t.ts) < T.BG_FAST;
    const bg = /async|launch|queued|background|running/i.test((e.r_status || '') + ' ' + (e.r_text || '')) || t.bg || (fast && aid && e.r_status !== 'completed');
    if (bg) { if (t.status !== 'closed') t.status = 'running'; return; }
    // chạy đồng bộ: Post đến khi agent đã xong → kết thúc (SubagentStop đến sau bị bỏ qua)
    if (t.status !== 'closed') this.finish(this.roles[t.role], t, e.ts, false, '');
  };
  Engine.prototype.onSubStart = function (e) {
    let role = e.aid && this.aidRole.get(e.aid);
    if (role === IGNORE) return;
    if (!role) {
      role = normRole(e.atype);
      if (role) this.markTeam(e.sid);
      else if (this.kind(e.sid) === 'team') role = 'guest';
      else { if (e.aid) this.aidRole.set(e.aid, IGNORE); this.ignored++; return; }
    }
    let t = this.tickets.find(x => x.aid === e.aid) || this.matchTicket(e.aid, role, e.ts);
    if (t) role = t.role; else if (role === base(role)) role = this.slotFor(role);
    if (e.aid) this.aidRole.set(e.aid, role);
    const r = this.roles[role];
    if (!t) { t = { tuid: '', role, desc: e.desc || '(phiếu giao việc chưa ghi nhận)', prompt: '', ts: e.ts, status: 'running', aid: e.aid }; this.addTicket(t); }
    // SubagentStop rồi SubagentStart lại cùng agent_id (agent dừng một lượt rồi chạy tiếp) → mở lại lượt đó
    const resumed = t.status === 'closed';
    if (resumed) { t.status = 'running'; t.end = 0; }
    this.assign(r, t, e.ts);
    if (resumed) r.state = 'working';
    this.addLog(e.ts, role, '▶', (resumed ? 'chạy tiếp: ' : 'bắt đầu: ') + t.desc);
  };
  Engine.prototype.onSubStop = function (e) {
    let role = e.aid && this.aidRole.get(e.aid);
    if (role === IGNORE) return;
    let inferred = false;
    if (!role) role = normRole(e.atype);
    if (!role) {
      // có transcript thì mọi agent của team đều đã biết aid → aid lạ là của phiên/agent khác
      if (this.kind(e.sid) !== 'team' || this.txSeen) { this.ignored++; return; }
      // phiên team, không biết aid: vai có lượt mở lâu nhất
      let best = null;
      for (const id of TEAM.concat(EXTRA)) { const r = this.roles[id]; if (id !== 'pm' && r.active.length) if (!best || r.active[0].ts < best.active[0].ts) best = r; }
      if (!best) return;
      role = best.id; inferred = true;
    }
    const r = this.roles[role];
    const t = (e.aid && this.tickets.find(x => x.aid === e.aid)) || (inferred ? r.active[0] : null);
    if (t && t.status === 'closed') return;
    this.finish(r, t, e.ts, inferred, e.msg || '');
  };
  // sự kiện từ transcript sub agent (server đọc ~/.claude/projects/…/subagents/agent-*.meta.json): nguồn chắc chắn nhất
  Engine.prototype.onTxAgent = function (e) {
    let role = normRole(e.atype);
    if (role) this.markTeam(e.sid);
    else if (this.kind(e.sid) === 'team') role = 'guest';
    else { this.aidRole.set(e.aid, IGNORE); return; }
    let t = this.tickets.find(x => x.aid === e.aid) || (e.tuid && this.ticketBy(e.tuid)) || null;
    // phiếu chưa có aid (log v1 / hook thiếu tool_use_id): cùng vai + cùng mô tả, hoặc giao trong vòng 10 s
    if (!t) for (let i = this.tickets.length - 1; i >= 0; i--) { const x = this.tickets[i]; if (!x.aid && x.status !== 'closed' && base(x.role) === role && ((e.desc && x.desc === e.desc) || Math.abs(x.ts - e.ts) < 10)) { t = x; t.aid = e.aid; break; } }
    if (t) role = t.role;
    else { const known = this.aidRole.get(e.aid); role = known && known !== IGNORE && base(known) === role ? known : (e.finished ? role : this.slotFor(role)); }
    this.aidRole.set(e.aid, role);
    this.txSeen = true;
    if (!e.finished) {
      if (!t) { t = { tuid: e.tuid || '', role, sub: e.atype, desc: e.desc || '', prompt: '', ts: e.ts, bg: true, status: 'running', aid: e.aid }; this.addTicket(t); this.addLog(e.ts, role, '▶', 'bắt đầu: ' + t.desc); }
      t.aid = e.aid; if (!t.desc && e.desc) t.desc = e.desc;
      if (t.status === 'closed' && !t.end) t.status = 'running';
      if (t.status !== 'closed') { if (t.status === 'open') t.status = 'running'; this.assign(this.roles[role], t, e.ts); }
    } else {
      if (!t) return;                               // lượt cũ đã xong từ trước khi theo dõi: không phát lại báo cáo
      t.txFinished = true;
      if (t.status === 'closed') return;
      this.finish(this.roles[role], t, e.ts, false, e.msg || '');
    }
  };
  Engine.prototype.finish = function (r, t, ts, inferred, msg) {
    if (t) { t.status = 'closed'; t.end = ts; }
    const i = t ? r.active.indexOf(t) : 0;
    if (i >= 0 && r.active.length) r.active.splice(i, 1);
    r.stopTs = ts; r.report = msg || r.report;
    this.pm.lastRead = ts;
    const dur = t && t.ts ? ts - t.ts : (r.startTs ? ts - r.startTs : 0);
    const st = ((msg || '').match(/STATUS:\s*(\w+)/) || [])[1] || '';
    if (r.active.length) { r.task = r.active[r.active.length - 1]; }       // còn lượt khác đang chạy → vẫn làm việc
    else { r.state = 'reporting'; r.inferred = inferred; }
    this.addLog(ts, r.id, '📝', 'nộp báo cáo' + (t && t.desc ? ' «' + t.desc + '»' : '') + (st ? ' (' + st + ')' : '') + ' sau ' + fmtDur(dur), { inferred });
    this.act('report', { role: r.id, inferred, status: st });
  };
  Engine.prototype.onTool = function (role, e) {
    const r = this.roles[role];
    const pre = e.ev === 'PreToolUse';
    if (role === 'pm') this.pm.lastTool = e.ts;
    else {
      // SubagentStop của hook không phải lúc nào cũng là kết thúc (agent nền dừng lượt rồi chạy tiếp):
      // còn tool mới của chính agent đó → mở lại lượt; chỉ transcript (meta finished) mới đóng hẳn
      const own = e.aid ? this.tickets.find(x => x.aid === e.aid) : null;
      if (own && own.status === 'closed' && !own.txFinished && e.ts > (own.end || 0)) { own.status = 'running'; own.end = 0; this.assign(r, own, e.ts); }
      else if (own && own.status === 'closed') return this.trackTool(r, e, pre);   // sự kiện trễ của lượt đã xong hẳn
      if (r.state === 'reporting' && !r.active.length) return this.trackTool(r, e, pre);
      if (!r.active.length) {
        const t = { tuid: '', role, desc: '(phiếu giao việc chưa ghi nhận)', prompt: '', ts: e.ts, status: 'running', aid: e.aid || '' };
        this.addTicket(t); this.assign(r, t, e.ts); r.inferred = true;
      }
      if (r.state !== 'working') { r.state = 'working'; this.act('firstTool', { role }); }
    }
    this.trackTool(r, e, pre);
    if (role === 'devops' && pre && /deploy|build|docker|pm2|ssh|rsync|scp|systemctl|nginx/i.test(e.summary || '')) { this.server.deployTs = e.ts; this.act('deploy', { role }); }
  };
  Engine.prototype.trackTool = function (r, e, pre) {
    if (pre) {
      r.currentTool = e.tool || ''; r.currentSummary = e.summary || ''; r.toolTs = e.ts;
      r.toolCounts[e.tool] = (r.toolCounts[e.tool] || 0) + 1;
      r.toolHistory.push({ ts: e.ts, tool: e.tool, summary: e.summary || '', ok: null, tuid: e.tuid });
      if (r.toolHistory.length > 50) r.toolHistory.shift();
      // ai vừa sửa BUGS.md / file bug (kể cả qua Bash sed): dùng để biết ai đổi trạng thái bug
      const touched = (e.touch || []).join(' ') + ' ' + (/^(Write|Edit|MultiEdit|Bash)$/.test(e.tool) ? (e.summary || '') : '');
      if (/BUGS\.md|FEATURES\.md|(?:BUG|FEAT)-\d+/.test(touched) && (!/^(Read|Grep|Glob)$/.test(e.tool))) {
        this.lastEditor = { role: r.id, ts: e.ts };
        const ed = this.editors[r.id] || (this.editors[r.id] = { ts: 0, bugs: {} });
        ed.ts = e.ts; const ids = touched.match(/(?:BUG|FEAT)-\d+/g) || []; for (const id of ids) ed.bugs[id] = e.ts;
      }
    } else {
      for (let i = r.toolHistory.length - 1; i >= 0; i--) { const h = r.toolHistory[i]; if (h.ok === null && (!e.tuid || h.tuid === e.tuid)) { h.ok = e.ok !== false; h.end = e.ts; break; } }
      if (e.ok === false) {
        r.lastError = e.ts;
        this.addLog(e.ts, r.id, '❌', 'lỗi ' + shortTool(e.tool) + (e.summary ? ': ' + e.summary : ''));
        if (r.id === 'devops' && e.ts - this.server.deployTs < 120) { this.server.failTs = e.ts; this.act('deployFail', { role: 'devops' }); }
      }
    }
    r.lastToolTs = Math.max(r.lastToolTs, e.ts);
  };

  // ---------- sự kiện suy diễn từ file (ev "fs:*", source fs) ----------
  Engine.prototype.ingestFs = function (e) {
    const fs = this.fs;
    if (e.ev === 'fs:change') {
      const f = e.file || '', text = e.text || '';
      if (/STATE\.md$/.test(f)) {
        const s = parseState(text), p = fs.state;
        fs.state = s;
        if (!p || p.step !== s.step || p.round !== s.round) {
          const key = (s.round || '0') + ':' + (s.step || '');
          if (!this.stepTimes[key]) this.stepTimes[key] = e.ts;
          this.stepTimes['step' + (s.step || '').split('.')[0]] = e.ts;
          if (p) { this.addLog(e.ts, 'pm', '🗂', 'Vòng ' + (s.round || '?') + ' · Bước ' + (s.stepText || s.step), { source: 'fs' }); this.act('step_changed', { round: s.round, step: s.step, text: s.stepText }); }
        }
        if ((!p || p.status !== s.status) && /DONE|NEED_HUMAN/.test(s.status)) {
          this.addLog(e.ts, 'pm', s.status === 'DONE' ? '🎉' : '🆘', 'STATUS: ' + s.status, { source: 'fs' });
          if (p) this.act(s.status === 'DONE' ? 'done' : 'need_human', {});
        }
        fs.haveState = true;
      } else if (/BUGS\.md$/.test(f)) {
        const nb = parseBugs(text), first = !fs.haveBugs && !!e.init;
        for (const [id, b] of nb) {
          const o = fs.bugs.get(id);
          if (!o) {
            if (first) continue;
            const meta = fs.bugmeta[id] || {};
            let by = normRole(meta.found_by);
            if (!by && this.lastEditor.role && e.ts - this.lastEditor.ts < 90 && /^qa-/.test(this.lastEditor.role)) by = this.lastEditor.role;
            if (!by) by = compRole(b.comp);
            b.by = by;
            if (by && this.roles[by]) this.roles[by].bugsCreated++;
            this.addLog(e.ts, by || 'pm', '🐞', 'bug mới ' + id + ' [' + b.pri + '] ' + b.title.slice(0, 70), { source: 'fs' });
            this.act('bug_created', { id, pri: b.pri, btype: b.type, comp: b.comp, by, title: b.title });
          } else if (o.status !== b.status) {
            b.by = o.by;
            if (b.status === 'done' && this.roles.dev) this.roles.dev.bugsFixed++;
            // ai đổi trạng thái: vai vừa sửa BUGS.md/file bug (sự kiện tool thật); không có → đoán theo quy trình, gắn cờ suy đoán
            const ed = this.whoEdited(id, e.ts, statusActor(b.status, o.by));
            const actor = ed || statusActor(b.status, o.by);
            this.addLog(e.ts, actor, '🔁', id + ': ' + o.status + ' → ' + b.status, { source: 'fs', inferred: !ed });
            this.act('bug_status', { id, from: o.status, to: b.status, by: o.by || compRole(b.comp), pri: b.pri });
          } else b.by = o.by;
        }
        if (first) for (const [id, b] of nb) b.by = normRole((fs.bugmeta[id] || {}).found_by) || compRole(b.comp);
        fs.bugs = nb; fs.haveBugs = true;
      } else if (/FEATURES\.md$/.test(f)) {
        const nf = parseFeatures(text), first = !fs.haveFeat && !!e.init;
        for (const [id, x] of nf) {
          const o = fs.features.get(id);
          if (!o) { if (!first && fs.haveFeat) this.addLog(e.ts, 'ba', '🧩', 'tính năng mới ' + id + ' ' + x.title.slice(0, 70), { source: 'fs' }); continue; }
          if (o.status === x.status) continue;
          const exp = FEAT_ACTOR[x.status] || 'pm', ed = this.whoEdited(id, e.ts, exp), actor = ed || exp;
          this.addLog(e.ts, actor, x.status === 'merged' ? '🧩' : '🔁', id + ': ' + o.status + ' → ' + x.status + (x.status === 'merged' && x.wave ? ' (' + x.wave + ')' : ''), { source: 'fs', inferred: !ed });
          this.act('feat_status', { id, from: o.status, to: x.status, by: actor, title: x.title });
        }
        if (!fs.haveFeat && nf.size && !first) this.addLog(e.ts, 'ba', '🧩', 'chia ' + nf.size + ' tính năng (qa/FEATURES.md)', { source: 'fs' });
        fs.features = nf; fs.haveFeat = true;
      } else if (/BLOCKERS\.md$/.test(f)) {
        const nb = parseBlockers(text), first = !fs.haveBlk && !!e.init;
        for (const [id, b] of nb) {
          const o = fs.blockers.get(id);
          b.since = (o && o.since) || e.ts; b.sinceKnown = !!(o ? o.sinceKnown : !first);   // có sẵn lúc mở văn phòng → tuổi là "≥"
          if (!o && !b.resolved && !first) { this.addLog(e.ts, b.by || 'pm', '❗', id + ' kẹt: ' + b.text.slice(0, 80), { source: 'fs' }); this.act('blocker_created', { id, by: b.by, text: b.text, helper: blockerHelper(b) }); }
          if (o && !o.resolved && b.resolved) {
            const res = /devops/i.test(b.raw) ? 'devops' : (/\bdev\b/i.test(b.raw) ? 'dev' : blockerHelper(o));
            b.resolver = res;
            this.addLog(e.ts, res, '🔑', id + ' đã gỡ cho ' + (o.by || '?'), { source: 'fs' });
            this.act('blocker_resolved', { id, by: o.by, resolver: res });
          }
        }
        fs.blockers = nb; fs.haveBlk = true;
        for (const id of ALL) this.roles[id].blocked = [];
        for (const [, b] of nb) if (!b.resolved && b.by && this.roles[b.by]) this.roles[b.by].blocked.push(b.id);
      }
    } else if (e.ev === 'fs:bugmeta') {
      Object.assign(fs.bugmeta, e.bugs || {});
    } else if (e.ev === 'fs:review') {
      const o = fs.reviews[e.id];
      fs.reviews[e.id] = e.verdict;
      if (o !== e.verdict && e.verdict) { this.addLog(e.ts, 'reviewer', e.verdict === 'APPROVE' ? '👍' : '🟥', e.id + ': ' + e.verdict, { source: 'fs' }); this.act('review', { id: e.id, verdict: e.verdict }); }
    } else if (e.ev === 'fs:release') {
      if (!fs.released) { fs.released = true; this.addLog(e.ts, 'release', '📦', 'RELEASE_NOTES.md đã có', { source: 'fs' }); this.act('released', {}); }
    }
  };
  // vai đã sửa BUGS.md trong 90 s gần nhất: 1 vai → chắc chắn; nhiều vai song song → vai đã sửa file của chính bug đó,
  // rồi vai theo quy trình (expected) nếu nằm trong số đó; vẫn mơ hồ → null (hiển thị suy đoán)
  Engine.prototype.whoEdited = function (id, ts, expected) {
    const c = Object.keys(this.editors).filter(r => ts - this.editors[r].ts < 90);
    if (c.length === 1) return c[0];
    const byFile = c.filter(r => this.editors[r].bugs[id] && ts - this.editors[r].bugs[id] < 300);
    if (byFile.length === 1) return byFile[0];
    if (expected) {
      const m = c.filter(r => base(r) === expected); if (m.length === 1) return m[0];
      // nhiều dev song song: chọn người có phiếu giao việc nhắc tới bug này
      const byTask = m.filter(r => this.roles[r].active.concat(this.roles[r].task || []).some(t => (t.desc + ' ' + (t.prompt || '')).indexOf(id) >= 0));
      if (byTask.length === 1) return byTask[0]; if (m.length) return expected;
    }
    return null;
  };
  const FEAT_ACTOR = { in_progress: 'dev', in_review: 'dev', approved: 'reviewer', merged: 'devops', blocked: 'dev', dropped: 'pm', todo: 'ba' };
  function statusActor(s, finder) { return { in_progress: 'dev', in_review: 'devops', done: finder, reopened: finder, cannot_reproduce: 'dev', wontfix: 'ba' }[s] || finder || 'pm'; }

  // ---------- chuyển trạng thái theo thời gian ----------
  Engine.prototype.tick = function (now) {
    this.now = Math.max(this.now, now);
    now = this.now;
    let anyBusy = false;
    for (const id of ALL) {
      if (id === 'pm') continue;
      const r = this.roles[id];
      if (r.state === 'reporting' && now - r.stopTs >= T.REPORT && !r.active.length) {
        r.state = 'idle'; r.idleSince = now; r.task = null; r.currentTool = ''; r.currentSummary = '';
      }
      if (r.state === 'idle' && r.idleSince && now - r.idleSince > T.SLEEP) r.state = 'sleeping';
      if (r.state === 'idle' && !r.idleSince) r.idleSince = now;
      if (this.txSeen && r.active.length) {
        for (const x of r.active.slice()) if (!x.aid && now - x.ts > 180) { x.status = 'closed'; x.end = now; r.active.splice(r.active.indexOf(x), 1); if (!r.active.length) { r.state = 'idle'; r.idleSince = now; r.task = null; } else r.task = r.active[r.active.length - 1]; }
      }
      if (r.active.length) anyBusy = true;
    }
    const pm = this.roles.pm, st = this.fs.state;
    let s = 'idle';
    if (st && st.status === 'DONE') s = 'done';
    else if (st && st.status === 'NEED_HUMAN') s = 'need_human';
    if (now - this.pm.lastDispatch < T.DISPATCH) s = 'dispatching';
    else if (now - this.pm.lastRead < T.READ) s = 'reading';
    else if (now - this.pm.lastTool < T.PM_WORK && s === 'idle') s = 'working';
    else if (s === 'idle' && !anyBusy && st && st.status !== 'DONE') s = 'waiting';
    pm.state = s;
  };
  // trạng thái hiển thị (gồm trạng thái con)
  Engine.prototype.view = function (id) {
    const r = this.roles[id], now = this.now;
    let s = r.state;
    if (s === 'working' && now - r.lastToolTs > T.THINK) s = 'thinking';
    if (s === 'reporting' && r.active.length) s = 'working';
    return { state: s, blocked: r.blocked.length > 0, error: now - r.lastError < T.ERR, inferred: r.inferred };
  };
  Engine.prototype.serverLight = function () {
    const now = this.now;
    if (now - this.server.failTs < T.ERR) return 'red';
    for (const [, b] of this.fs.blockers) if (!b.resolved && blockerHelper(b) === 'devops' && /server|deploy/i.test(b.text)) return 'red';
    const d = this.roles.devops;
    if ((d.state === 'working' || d.state === 'thinking') && now - this.server.deployTs < 30) return 'yellow';
    return 'green';
  };
  // Đếm bug: mở theo từng mức, theo trạng thái, và "còn trong mức fix" = điều kiện dừng Bước 7
  // (open/reopened/in_progress/in_review thuộc MỨC FIX).
  const ACTIVE = { open: 1, reopened: 1, in_progress: 1, in_review: 1 };
  Engine.prototype.fixLevel = function () { return (this.fs.state && this.fs.state.level) || ['urgent', 'high', 'medium']; };
  Engine.prototype.bugCounts = function () {
    const lv = this.fixLevel();
    const c = { urgent: 0, high: 0, medium: 0, low: 0, open: 0, done: 0, wontfix: 0, total: 0, inLevel: 0, outLevel: 0, level: lv,
      st: { open: 0, reopened: 0, in_progress: 0, in_review: 0, cannot_reproduce: 0 } };
    for (const [, b] of this.fs.bugs) {
      c.total++;
      if (b.status === 'done') { c.done++; continue; }
      if (b.status === 'wontfix') { c.wontfix++; continue; }
      c.open++;
      const p = PRIS.indexOf(b.pri) >= 0 ? b.pri : 'low'; c[p]++;
      if (b.status in c.st) c.st[b.status]++; else c.st.open++;
      if (ACTIVE[b.status] || !(b.status in c.st)) { if (lv.indexOf(p) >= 0) c.inLevel++; else c.outLevel++; }
    }
    return c;
  };
  // bug chưa đóng, xếp: trong mức fix → mức → trạng thái (reopened trước) → id
  Engine.prototype.openBugs = function () {
    const lv = this.fixLevel(), SO = { reopened: 0, open: 1, in_progress: 2, in_review: 3, cannot_reproduce: 4 }, meta = this.fs.bugmeta;
    const out = [];
    for (const [id, b] of this.fs.bugs) {
      if (b.status === 'done' || b.status === 'wontfix') continue;
      const m = meta[id] || {};
      out.push({ id, pri: b.pri, status: b.status, title: b.title || m.title || '', assignee: (b.assignee && b.assignee !== '-' ? b.assignee : '') || m.assignee || '',
        retest: parseInt(m.retest_count, 10) || 0, inLevel: lv.indexOf(b.pri) >= 0, file: m.file || '' });
    }
    const pi = (p) => { const i = PRIS.indexOf(p); return i < 0 ? 9 : i; };
    return out.sort((a, b) => (b.inLevel - a.inLevel) || (pi(a.pri) - pi(b.pri)) || ((SO[a.status] ?? 5) - (SO[b.status] ?? 5)) || (a.id < b.id ? -1 : 1));
  };
  // đang build: STATE có GIAI ĐOẠN: BUILD, hoặc chưa ghi giai đoạn mà đã có FEATURES.md và chưa có bug nào
  Engine.prototype.building = function () {
    const kv = (this.fs.state && this.fs.state.kv) || {};
    if (kv.phase) return /BUILD/i.test(kv.phase);
    return this.fs.features.size > 0 && this.fs.bugs.size === 0;
  };
  // đếm tính năng: dropped không tính vào tổng
  Engine.prototype.featCounts = function () {
    const c = { total: 0, dropped: 0, st: { todo: 0, in_progress: 0, in_review: 0, approved: 0, merged: 0, blocked: 0 }, waves: new Set() };
    for (const [, x] of this.fs.features) {
      if (x.status === 'dropped') { c.dropped++; continue; }
      c.total++; c.st[x.status in c.st ? x.status : 'todo']++;
      if (/^B[1-9]\d*$/.test(x.wave)) c.waves.add(x.wave); // B0 = nền móng, không tính như STATE 'Đợt build: n/total'
    }
    c.waveTotal = c.waves.size; delete c.waves;
    return c;
  };
  // tính năng chưa ghép, xếp: blocked → đang làm → chờ review → đã duyệt → todo; rồi theo đợt, id
  Engine.prototype.openFeatures = function () {
    const SO = { blocked: 0, in_progress: 1, in_review: 2, approved: 3, todo: 4 }, out = [];
    for (const [, x] of this.fs.features) if (x.status !== 'merged' && x.status !== 'dropped') out.push(x);
    const wn = (w) => parseInt((w || '').replace(/\D/g, ''), 10) || 99;
    return out.sort((a, b) => ((SO[a.status] ?? 5) - (SO[b.status] ?? 5)) || (wn(a.wave) - wn(b.wave)) || (a.id < b.id ? -1 : 1));
  };
  function fmtDur(s) { s = Math.max(0, Math.round(s)); const m = Math.floor(s / 60); return (m ? m + 'p' : '') + (s % 60) + 's'; }

  G.Events = { Engine, normRole, toolIcon, shortTool, parseState, parseLevel, parseBugs, parseBlockers, parseFeatures, parseWave, FEAT_ST, compRole, fmtDur, TEAM, ALL, EXTRA, SLOTS, base, T };
})(typeof window !== 'undefined' ? (window.IZI = window.IZI || {}) : (globalThis.IZI = globalThis.IZI || {}));
