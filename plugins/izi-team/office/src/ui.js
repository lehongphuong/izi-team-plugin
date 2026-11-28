// ui.js — lớp DOM: tên/bong bóng trên đầu nhân vật, header, panel phải, thanh bước, panel chi tiết, tooltip Kanban.
(function (G) {
  const E = G.Events, M = G.MAP;
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const STATE_VI = { idle: 'rảnh', assigned: 'nhận việc', working: 'đang làm', thinking: 'suy nghĩ', reporting: 'nộp báo cáo', sleeping: 'ngủ gật',
    dispatching: 'giao việc', reading: 'đọc báo cáo', waiting: 'chờ team', done: 'hoàn tất', need_human: 'cần người' };
  const STEPS = ['Khởi tạo', 'Vòng QA', 'Gỡ kẹt', 'Chọn bug', 'Dev fix · review', 'Deploy', 'Retest', 'Kiểm tra dừng', 'Kết thúc'];
  const ROLE_NAME = (id) => M.ROLES[id] ? M.ROLES[id].name : id;
  const fmtT = (ts) => new Date(ts * 1000).toLocaleTimeString('vi-VN', { hour12: false });

  function UI(app) {
    this.app = app; this.els = {}; this.filter = ''; this.logSig = ''; this.sel = null; this.lastPanel = 0;
    const ov = $('#overlay');
    for (const id of E.ALL) {
      const d = document.createElement('div'); d.className = 'au'; d.dataset.role = id;
      d.innerHTML = '<div class="emote"></div><div class="bubble"><span class="ic"></span><span class="tx"></span><i class="spin"></i></div><div class="tag"><b></b><span class="inf">(suy đoán)</span><small class="bg"></small></div><div class="bar"><i></i><span></span></div>';
      d.querySelector('.tag b').textContent = ROLE_NAME(id);
      ov.appendChild(d);
      this.els[id] = { name: d.querySelector('.tag b'), sub: d.querySelector('.tag .bg'), root: d, emote: d.querySelector('.emote'), bubble: d.querySelector('.bubble'), ic: d.querySelector('.ic'), tx: d.querySelector('.tx'), bar: d.querySelector('.bar i'), barT: d.querySelector('.bar span'), inf: d.querySelector('.inf'), cache: {} };
    }
    const sel = $('#logFilter');
    sel.innerHTML = '<option value="">Tất cả vai</option>' + E.ALL.filter(id => E.EXTRA.indexOf(id) < 0).map(id => '<option value="' + id + '">' + ROLE_NAME(id) + '</option>').join('');
    sel.onchange = () => { this.filter = sel.value; this.logSig = ''; };
    $('#steps').innerHTML = STEPS.map((s, i) => '<div class="st" data-i="' + i + '"><b>' + i + '</b><span>' + s + '</span></div>').join('');
    $('#detail .x').onclick = () => { this.sel = null; $('#detail').classList.remove('open'); };
  }
  function set(el, cache, key, val, prop) { if (cache[key] !== val) { cache[key] = val; if (prop === 'html') el.innerHTML = val; else if (prop) el.style[prop] = val; else el.textContent = val; } }

  UI.prototype.frame = function (scale) {
    const eng = this.app.engine, D = this.app.director, now = eng.now, wall = performance.now() / 1000;
    for (const id of E.ALL) {
      const a = D.actors[id], el = this.els[id], c = el.cache, r = eng.roles[id], v = eng.view(id);
      if (a.hidden || !a.screen) { set(el.root, c, 'disp', 'none', 'display'); continue; }
      set(el.root, c, 'disp', '', 'display');
      el.root.style.transform = 'translate(' + Math.round(a.screen.x * scale) + 'px,' + Math.round(a.screen.y * scale) + 'px)';
      const st = id === 'pm' ? r.state : v.state;
      el.root.className = 'au s-' + st + (c.sub ? ' two' : '') + (a.atHome() ? ' home' : '') + (v.blocked ? ' blocked' : '') + (v.error ? ' err' : '') + (this.sel === id ? ' sel' : '');
      set(el.inf, c, 'inf', v.inferred ? '' : 'none', 'display');
      // nhiều lượt song song cùng vai → nhãn kèm bug đang làm: "Dev 2 · BUG-012,015"
      const b0 = E.base(id), multi = E.SLOTS[b0] && eng.runningOf(b0) > 1;
      const bugs = multi && r.task ? (String(r.task.desc + ' ' + (r.task.prompt || '').slice(0, 300)).match(/BUG-\d+/g) || []) : [];
      const uniq = bugs.filter((x, i) => bugs.indexOf(x) === i);
      const nm = ROLE_NAME(id) + (multi && id === b0 ? ' 1' : ''), sb = uniq.slice(0, 3).map(x => x.replace('BUG-', '#')).join(' ') + (uniq.length > 3 ? '…' : '');
      set(el.name, c, 'name', nm); set(el.sub, c, 'sub', sb); set(el.sub, c, 'subd', sb ? '' : 'none', 'display');
      el.label = nm + (sb ? ' ' + sb : '');
      // bong bóng: tool hiện tại (ẩn sau 4 s nếu không có sự kiện mới)
      let ic = '', tx = '', spin = false;
      const last = r.toolHistory[r.toolHistory.length - 1];
      const pending = last && last.ok === null;
      if (v.error) { ic = '❌'; tx = 'lỗi ' + E.shortTool(r.currentTool); }
      else if (st === 'reporting') { ic = '📝'; tx = 'báo cáo' + (r.report ? ': ' + (r.report.match(/STATUS:\s*\w+/) || [''])[0] : ''); }
      else if (id === 'pm' && st === 'dispatching') { ic = '📋'; const t = eng.tickets[eng.tickets.length - 1]; tx = t ? 'giao ' + t.role + ': ' + t.desc : 'giao việc'; }
      else if (id === 'pm' && st === 'reading') { ic = '📝'; tx = 'đọc báo cáo'; }
      else if (r.toolTs && (now - r.toolTs < 4 || (pending && r.currentTool === 'Bash')) && (st === 'working' || id === 'pm' || id === 'guest')) {
        ic = E.toolIcon(r.currentTool); tx = r.currentSummary || E.shortTool(r.currentTool);
        spin = pending && r.currentTool === 'Bash' && now - r.toolTs > 20;
      } else if (st === 'thinking') { ic = '🧠'; tx = 'suy nghĩ…'; }
      else if (st === 'assigned') { ic = '📋'; tx = r.task ? r.task.desc : 'nhận việc'; }
      set(el.ic, c, 'ic', ic); set(el.tx, c, 'tx', tx);
      set(el.bubble, c, 'bub', ic ? '' : 'none', 'display');
      el.bubble.classList.toggle('spinning', spin);
      // biểu cảm trên đầu
      let em = '';
      if (a.emote && a.emote.until > wall) em = a.emote.icon;
      else if (v.blocked) em = '❗';
      else if (st === 'sleeping') em = 'z z';
      else if (st === 'thinking') em = '…';
      set(el.emote, c, 'em', em);
      // thanh thời gian mảnh khi đang làm
      const busy = (st === 'working' || st === 'thinking' || st === 'assigned') && r.startTs;
      if (busy) { const sec = now - r.startTs; set(el.bar, c, 'bw', Math.min(100, sec / 600 * 100).toFixed(1) + '%', 'width'); set(el.barT, c, 'bt', E.fmtDur(sec)); }
      set(el.root.querySelector('.bar'), c, 'bd', busy ? '' : 'none', 'display');
    }
  };

  // phiên bản: trang (lúc build) · server văn phòng (meta.pv) · plugin của phiên Claude Code (hook pv)
  UI.prototype.version = function () {
    const page = '__IZI_PV__', office = (this.app.meta || {}).pv || '', team = this.app.engine.teamVersion ? this.app.engine.teamVersion() : '';
    const base = office || (page.indexOf('IZI_PV') < 0 ? page : '');
    let txt = base ? 'v' + base : '', tip = base ? 'Văn phòng chạy plugin izi-team v' + base : '', warn = false;
    if (team && base && team !== base) {
      txt += ' · ⚠ team v' + team; warn = true;
      tip += '\nPhiên Claude Code đang chạy /team dùng v' + team + ' — cập nhật plugin xong phải khởi động lại phiên Claude Code để team dùng bản mới.';
    } else if (team) tip += '\nTeam đang chạy cùng bản v' + team;
    if (office && page.indexOf('IZI_PV') < 0 && page !== office) {
      txt += ' · ⟳ F5'; warn = true; tip += '\nTrang đang mở là bản v' + page + ' — tải lại trang (F5).';
    }
    const el = $('#ver'); if (!el) return;
    if (el.textContent !== txt) el.textContent = txt;
    if (el.title !== tip) el.title = tip;
    el.classList.toggle('warn', warn);
  };

  // phần cập nhật chậm (4 lần/giây)
  UI.prototype.panels = function () {
    const app = this.app, eng = app.engine, st = eng.fs.state || {};
    $('#env').textContent = st.env || '?';
    this.version();
    $('#round').textContent = st.round || '0';
    $('#step').textContent = st.step || '–';
    $('#stepText').textContent = st.stepText || '';
    let active = 0; for (const id of E.TEAM.concat(E.EXTRA)) { const s = eng.view(id).state; if (id !== 'pm' && (s === 'working' || s === 'thinking' || s === 'assigned')) active++; }
    $('#active').textContent = active;
    // chuyến fix hiện tại + số dev song song
    const nd = eng.runningOf('dev'), tr = st.train || '';
    const trTxt = (tr || nd > 1) ? '🚂 ' + (tr ? 'Chuyến ' + tr : 'Chuyến') + (nd ? ' · ' + nd + ' dev' : '') : '';
    const te = $('#train'); if (te && te.textContent !== trTxt) { te.textContent = trTxt; te.style.display = trTxt ? '' : 'none'; }
    $('#clock').textContent = app.mode === 'replay' ? fmtT(eng.now) : new Date().toLocaleTimeString('vi-VN', { hour12: false });
    // whiteboard
    const wb = 'Vòng ' + (st.round || '0') + ' · Bước ' + (st.step || '–');
    const wbe = $('#wb'); if (wbe.dataset.v !== wb) { wbe.dataset.v = wb; wbe.textContent = wb; }
    document.body.classList.toggle('need-human', st.status === 'NEED_HUMAN');
    document.body.classList.toggle('done', st.status === 'DONE');
    // STATE rút gọn
    const lines = (st.lines || []).join('\n') || 'chưa có qa/STATE.md';
    const sb = $('#stateBox'); if (sb.textContent !== lines) sb.textContent = lines;
    // bug
    const c = eng.bugCounts();
    const bh = '<div class="bc u"><b>' + c.urgent + '</b><span>urgent mở</span></div><div class="bc h"><b>' + c.high + '</b><span>high mở</span></div><div class="bc"><b>' + c.open + '</b><span>tổng mở</span></div><div class="bc d"><b>' + c.done + '</b><span>xong</span></div>';
    const be = $('#bugs'); if (be.dataset.v !== bh) { be.dataset.v = bh; be.innerHTML = bh; }
    // blocker mở
    const open = []; for (const [, b] of eng.fs.blockers) if (!b.resolved) open.push(b);
    const blh = open.length ? open.map(b => '<div class="blk"><b>' + esc(b.id) + '</b> <i>' + esc(b.by || '?') + '</i> ' + esc(b.text.slice(0, 90)) + '</div>').join('') : '<div class="muted">không có blocker mở</div>';
    const bl = $('#blockers'); if (bl.dataset.v !== blh) { bl.dataset.v = blh; bl.innerHTML = blh; }
    // nhật ký
    const L = eng.log, sig = L.length + ':' + (L.length ? L[L.length - 1].ts : 0) + ':' + this.filter;
    if (sig !== this.logSig) {
      this.logSig = sig;
      const rows = [], S = L.slice().sort((a, b) => a.ts - b.ts);   // sự kiện nạp bù có thể đến trễ → sắp theo thời gian
      for (let i = S.length - 1; i >= 0 && rows.length < 100; i--) {
        const l = S[i]; if (this.filter && E.base(l.role) !== this.filter) continue;
        rows.push('<div class="lg' + (l.source === 'fs' ? ' fs' : '') + '"><span class="t">' + fmtT(l.ts) + '</span><b class="r-' + E.base(l.role) + '">' + esc(ROLE_NAME(l.role)) + '</b> ' + l.icon + ' ' + esc(l.text) + (l.inferred ? ' <em>(suy đoán)</em>' : '') + '</div>');
      }
      $('#log').innerHTML = rows.join('') || '<div class="muted">chưa có sự kiện</div>';
    }
    // thanh bước
    const cur = String(st.step || '').split('.')[0];
    document.querySelectorAll('#steps .st').forEach(el => {
      const i = el.dataset.i, t = eng.stepTimes['step' + i];
      el.classList.toggle('on', i === cur); el.classList.toggle('past', !!t && i !== cur);
      el.title = 'Bước ' + i + ' · ' + STEPS[i] + (t ? '\nvào lúc ' + fmtT(t) : '\nchưa tới');
    });
    if (this.sel) this.detail(this.sel);
  };
  UI.prototype.detail = function (id) {
    this.sel = id;
    const eng = this.app.engine, r = eng.roles[id], v = eng.view(id), p = $('#detail');
    p.classList.add('open');
    const t = r.task;
    const hist = r.toolHistory.slice(-20).reverse().map(h => '<div class="th"><span class="t">' + fmtT(h.ts) + '</span> ' + E.toolIcon(h.tool) + ' <b>' + esc(E.shortTool(h.tool)) + '</b> ' + esc(h.summary) + (h.ok === false ? ' ❌' : h.ok === null ? ' ⏳' : '') + (h.end ? ' <i>' + E.fmtDur(h.end - h.ts) + '</i>' : '') + '</div>').join('');
    const counts = Object.entries(r.toolCounts).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => esc(E.shortTool(k)) + ' ×' + n).join(' · ');
    const extra = /^qa-|^designer/.test(id) ? '<div>Bug đã tạo: <b>' + r.bugsCreated + '</b></div>' : id === 'dev' ? '<div>Bug đã fix (done): <b>' + r.bugsFixed + '</b></div>' : '';
    const html = '<h3>' + esc(ROLE_NAME(id)) + ' <small>' + esc(STATE_VI[v.state] || v.state) + (v.blocked ? ' · ❗ kẹt ' + esc(r.blocked.join(', ')) : '') + (v.inferred ? ' · (suy đoán)' : '') + '</small></h3>' +
      (t ? '<div class="task"><b>' + esc(t.desc) + '</b>' + (t.prompt ? '<pre>' + esc(t.prompt.slice(0, 400)) + '</pre>' : '') + '<div>Bắt đầu: ' + (r.startTs ? fmtT(r.startTs) + ' (' + E.fmtDur(eng.now - r.startTs) + ' trước)' : '–') + '</div></div>' : '<div class="muted">Không có việc đang nhận</div>') +
      '<div>Tool hiện tại: <b>' + esc(r.currentTool ? E.toolIcon(r.currentTool) + ' ' + E.shortTool(r.currentTool) + ' — ' + r.currentSummary : '–') + '</b></div>' +
      '<div>Số lượt trong phiên: <b>' + r.runs + '</b></div>' + (r.active.length > 1 ? '<div class="task"><b>Đang chạy song song ' + r.active.length + ' lượt:</b>' + r.active.map(x => '<div>• ' + esc(x.desc) + ' <i>(' + E.fmtDur(eng.now - x.ts) + ')</i></div>').join('') + '</div>' : '') + extra +
      (counts ? '<div class="muted">' + counts + '</div>' : '') +
      (r.report ? '<h4>Báo cáo gần nhất</h4><pre>' + esc(r.report) + '</pre>' : '') +
      '<h4>20 tool gần nhất</h4>' + (hist || '<div class="muted">chưa có</div>');
    const body = p.querySelector('.body'); if (body.dataset.v !== html) { body.dataset.v = html; body.innerHTML = html; }
  };
  UI.prototype.tooltip = function (id, x, y) {
    const tip = $('#tip');
    if (!id) { tip.style.display = 'none'; return; }
    const eng = this.app.engine, b = eng.fs.bugs.get(id), m = eng.fs.bugmeta[id] || {};
    if (!b) { tip.style.display = 'none'; return; }
    tip.innerHTML = '<b>' + esc(id) + '</b> <span class="pri p-' + esc(b.pri) + '">' + esc(b.pri) + '</span> · ' + esc(b.status) + '<br>' + esc(b.title || m.title || '') + '<br><i>assignee: ' + esc(b.assignee || m.assignee || '-') + ' · tìm bởi: ' + esc(b.by || m.found_by || '?') + '</i>';
    tip.style.display = 'block'; tip.style.left = (x + 14) + 'px'; tip.style.top = (y + 10) + 'px';
  };
  UI.prototype.whiteboardFlip = function () { const w = $('#wb'); w.classList.remove('flip'); void w.offsetWidth; w.classList.add('flip'); };
  UI.prototype.banner = function (text, cls) { const b = $('#banner'); b.textContent = text || ''; b.className = text ? 'show ' + (cls || '') : ''; };
  G.UI = { UI, esc, STATE_VI, ROLE_NAME };
})(typeof window !== 'undefined' ? (window.IZI = window.IZI || {}) : (globalThis.IZI = globalThis.IZI || {}));
