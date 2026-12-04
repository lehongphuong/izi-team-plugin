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
  // gán innerHTML chỉ khi đổi (panel vẽ lại 4 lần/giây)
  function put(sel, html) { const el = $(sel); if (el && el.dataset.v !== html) { el.dataset.v = html; el.innerHTML = html; } }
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
      const bugs = multi && r.task ? (String(r.task.desc + ' ' + (r.task.prompt || '').slice(0, 300)).match(/(?:BUG|FEAT)-\d+/g) || []) : [];
      const uniq = bugs.filter((x, i) => bugs.indexOf(x) === i);
      const nm = ROLE_NAME(id) + (multi && id === b0 ? ' 1' : ''), sb = uniq.slice(0, 3).map(x => x.replace('BUG-', '#').replace('FEAT-', 'F')).join(' ') + (uniq.length > 3 ? '…' : '');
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
    const nd = eng.runningOf('dev'), tr = st.train || '', kv0 = st.kv || {};
    let trTxt = (tr || nd > 1) ? '🚂 ' + (tr ? 'Chuyến ' + tr : 'Chuyến') + (nd ? ' · ' + nd + ' dev' : '') : '';
    if (eng.building()) {   // giai đoạn build: đợt B<n>/tổng thay cho chuyến fix
      const tot = (String(kv0.waveOf || '').match(/\/\s*(\d+)/) || [])[1] || '';
      trTxt = '🏗 Đợt ' + (st.wave || '–') + (tot ? '/' + tot : '') + (nd ? ' · ' + nd + ' dev' : '');
    }
    const te = $('#train'); if (te && te.textContent !== trTxt) { te.textContent = trTxt; te.style.display = trTxt ? '' : 'none'; }
    $('#clock').textContent = app.mode === 'replay' ? fmtT(eng.now) : new Date().toLocaleTimeString('vi-VN', { hour12: false });
    // whiteboard
    const wb = 'Vòng ' + (st.round || '0') + ' · Bước ' + (st.step || '–');
    const wbe = $('#wb'); if (wbe.dataset.v !== wb) { wbe.dataset.v = wb; wbe.textContent = wb; }
    document.body.classList.toggle('need-human', st.status === 'NEED_HUMAN');
    const ceo = !!(st.human && st.human.kind === 'QUYẾT');   // izi-company: câu hỏi chọn cách làm → CEO trả lời, không cần người
    document.body.classList.toggle('ceo-decides', ceo);
    put('#humanHead', ceo ? '🧭 CEO sẽ quyết — team chờ quyết định (STATUS: NEED_HUMAN · Loại: QUYẾT).' : '🆘 CẦN NGƯỜI — team đã dừng (STATUS: NEED_HUMAN).');
    document.body.classList.toggle('done', st.status === 'DONE');
    // NEED_HUMAN: hiện thẳng lý do + việc cần làm
    const hw = st.human ? (esc(st.human.reason || 'Xem lý do trong qa/STATE.md') + (st.human.todo ? ' · <b>Cần làm:</b> ' + esc(st.human.todo) : '') + (st.human.advice ? ' · <b>Khuyên:</b> ' + esc(st.human.advice) : '')) : 'Xem lý do trong qa/STATE.md';
    put('#humanWhy', hw);
    this.stateBox(st);
    this.capacity();
    this.bugs(eng);
    this.features(eng);
    // blocker mở (kèm thời gian kẹt; kẹt > 30 phút tô đậm)
    const open = []; for (const [, b] of eng.fs.blockers) if (!b.resolved) open.push(b);
    const blh = open.length ? open.map(b => { const age = b.since ? eng.now - b.since : 0;
      return '<div class="blk' + (age > 1800 ? ' old' : '') + '"><b>' + esc(b.id) + '</b> <i>' + esc(b.by || '?') + '</i>' + (age > 0 ? ' <span class="age" title="' + (b.sinceKnown ? 'mở lúc ' + fmtT(b.since) : 'đã có trước khi mở văn phòng') + '">⏱ ' + (b.sinceKnown ? '' : '≥') + E.fmtDur(age) + '</span>' : '') + ' ' + esc(b.text.slice(0, 90)) + '</div>'; }).join('') : '<div class="muted">không có blocker mở</div>';
    put('#blockers', blh);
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
  // ---------- khung TRẠNG THÁI: dòng khóa-giá trị + các mục nhiều dòng (thu gọn được) ----------
  const LV_ALL = ['urgent', 'high', 'medium', 'low'];
  const SEC_NAME = { wave: '🏗 Đợt build hiện tại', featq: '🧩 Tính năng chờ', train: '🚂 Chuyến hiện tại', queue: '⏭ Hàng đợi chuyến sau', agents: '🏃 Agent đang chạy', devices: '📱 Phân thiết bị', idle: '💤 Nhàn rỗi' };
  const SEC_OPEN = { wave: true, train: true, idle: true };
  const isEmpty = (ls) => !ls.length || (ls.length === 1 && /^\(?\s*(tr[ốo]ng|kh[ôo]ng c[óo]|none|-|–)\s*\)?\.?$/i.test(ls[0]));
  UI.prototype.stateBox = function (st) {
    const kv = st.kv || {}, row = (k, v, cls) => v ? '<div class="kv' + (cls ? ' ' + cls : '') + '"><span>' + k + '</span><b>' + v + '</b></div>' : '';
    let h = '';
    if (!st.status && !st.round && !kv.env) h = '<div class="muted">chưa có qa/STATE.md</div>';
    else {
      const lv = st.level || [];
      const stCls = st.status === 'NEED_HUMAN' ? 'bad' : st.status === 'DONE' ? 'ok' : '';
      h += row('Trạng thái', esc(st.status || 'RUNNING'), stCls);
      if (kv.phase) h += row('Giai đoạn', esc(kv.phase), /BUILD/i.test(kv.phase) ? 'warn' : '');
      if (kv.waveOf || st.wave) h += row('Đợt build', esc((st.wave || '') + (kv.waveOf ? ' · ' + kv.waveOf : '')));
      h += row('Base', esc(kv.base || '')); h += row('Stack', esc(kv.stack || ''));
      h += row('Vòng/Bước', esc((st.round || '0') + ' · ' + (st.stepText || st.step || '–')));
      h += row('Mức fix', LV_ALL.map(p => '<i class="lv p-' + p + (lv.indexOf(p) < 0 ? ' off' : '') + '" title="' + p + (lv.indexOf(p) < 0 ? ' — ngoài mức fix' : ' — trong mức fix') + '">' + p + '</i>').join(''));
      h += row('Môi trường', esc(kv.env || st.env || ''));
      if (kv.deploy) h += row('Deploy', esc(kv.deploy), /^no/i.test(kv.deploy) ? 'warn' : '');
      h += row('Đợt', esc(kv.batch || '')); h += row('Phạm vi', esc(kv.scope || '')); h += row('Tham số', esc(kv.params || ''));
      if (kv.platform) h += row('Nền tảng', esc(kv.platform));
      if (kv.release) h += row('Phát hành', esc(kv.release));
      h += row('Designer', esc(kv.designer || ''));
    }
    put('#stateBox', h);
    // mục nhiều dòng: giữ trạng thái mở/đóng của người dùng qua các lần vẽ lại
    const box = $('#stateSecs'); if (!box) return;
    box.querySelectorAll('details').forEach(d => { this.secOpen = this.secOpen || {}; this.secOpen[d.dataset.k] = d.open; });
    const so = this.secOpen || {}, S = st.sections || {};
    let sh = '';
    for (const k of Object.keys(SEC_NAME)) {
      const ls = S[k]; if (!ls) continue;
      const empty = isEmpty(ls), n = empty ? 0 : ls.length;
      const open = k in so ? so[k] : (SEC_OPEN[k] && !empty);
      const badge = k === 'idle' && n ? ' <em class="warn">' + n + '</em>' : k === 'queue' ? ' <em>' + ((ls.join(' ').match(/BUG-\d+/g) || []).filter((x, i, a) => a.indexOf(x) === i).length || n) + '</em>' : k === 'featq' ? ' <em>' + (ls.filter(l => /FEAT-\d+/.test(l)).length || n) + '</em>' : n ? ' <em>' + n + '</em>' : '';
      sh += '<details data-k="' + k + '"' + (open ? ' open' : '') + '><summary>' + SEC_NAME[k] + badge + '</summary>' +
        (empty ? '<div class="muted">(trống)</div>' : ls.map(l => '<div class="sl">' + esc(l.slice(0, 160)).replace(/\b((?:BUG|FEAT)-\d+)\b/g, '<b>$1</b>') + '</div>').join('')) + '</details>';
    }
    if (box.dataset.v !== sh) { box.dataset.v = sh; box.innerHTML = sh; }
  };
  // ---------- TÀI NGUYÊN MÁY (qa/.capacity do capacity.sh ghi) ----------
  UI.prototype.capacity = function () {
    const cp = this.app.cap, wrap = $('#capWrap');
    if (!wrap) return;
    const show = this.app.mode === 'live' && cp && cp.PRESSURE;
    wrap.style.display = show ? '' : 'none';
    if (!show) return;
    const age = cp.mtime ? Date.now() / 1000 - cp.mtime : 0, stale = age > 600;
    put('#capAge', cp.mtime ? (stale ? '⚠ ' : '') + 'đo ' + E.fmtDur(age) + ' trước' : '');
    const P = { ok: ['ok', '🟢 bình thường'], normal: ['ok', '🟢 bình thường'], warn: ['warn', '🟡 máy nặng'], critical: ['bad', '🔴 quá tải'] }[cp.PRESSURE] || ['', cp.PRESSURE];
    const run = +cp.HEAVY_RUNNING || 0, slots = +cp.HEAVY_SLOTS || 1, q = +cp.HEAVY_QUEUED || 0;
    const pct = Math.min(100, run / slots * 100);
    const h = '<div class="cap ' + P[0] + (stale ? ' stale' : '') + '"><b>' + P[1] + (cp.PRESSURE_WHY && P[0] !== 'ok' ? ' — ' + esc(cp.PRESSURE_WHY) : '') + '</b><span>' + (cp.CPU_BUSY != null ? 'CPU ' + esc(cp.CPU_BUSY) + '% · ' : '') + 'RAM trống ' + esc(cp.FREE_PCT) + '% (≈' + esc(cp.AVAIL_GB) + '/' + esc(cp.RAM_GB) + ' GB) · tải ' + esc(cp.LOAD) + (+cp.SWAP_MB > 512 ? ' · swap ' + esc(cp.SWAP_MB) + ' MB' : '') + '</span></div>' +
      '<div class="meter" title="việc nặng (build/test) đang chạy / số slot cho phép"><i style="width:' + pct.toFixed(0) + '%"></i><span>việc nặng ' + run + '/' + slots + (q ? ' · ' + q + ' chờ' : '') + '</span></div>' +
      '<div class="muted">tối đa ' + esc(cp.MAX_DEV) + ' dev · ' + esc(cp.MAX_AGENTS) + ' agent · emulator ' + esc(cp.EMULATORS) + ' · simulator ' + esc(cp.SIMULATORS) + '</div>' +
      (cp.MY_DEVICES != null ? '<div class="muted" title="máy ảo theo sổ đăng ký device.sh — chỉ máy của dự án này được tắt/bật">máy ảo: dự án này ' + esc(cp.MY_DEVICES) + ' · dự án khác ' + esc(cp.OTHER_DEVICES || 0) + ' · bật tay ' + esc(cp.UNOWNED_DEVICES || 0) + (cp.DEVICE_ROOM != null ? ' · bật thêm được ' + esc(cp.DEVICE_ROOM) : '') + '</div>' : '') +
      (cp.ADVICE && P[0] !== 'ok' ? '<div class="adv">' + esc(cp.ADVICE) + '</div>' : '');
    put('#cap', h);
  };
  // ---------- BUG: mức × trạng thái + danh sách bug mở ----------
  const ST_VI = { reopened: 'mở lại', open: 'mới', in_progress: 'đang fix', in_review: 'chờ retest', cannot_reproduce: 'không tái hiện' };
  UI.prototype.bugs = function (eng) {
    const c = eng.bugCounts(), lv = c.level;
    const tile = (p) => '<div class="bc ' + p[0] + (lv.indexOf(p) < 0 ? ' off' : '') + '" title="' + p + ' chưa đóng' + (lv.indexOf(p) < 0 ? ' — NGOÀI mức fix, team không fix' : '') + '"><b>' + c[p] + '</b><span>' + p + '</span></div>';
    put('#bugs', LV_ALL.map(tile).join(''));
    const segs = ['reopened', 'open', 'in_progress', 'in_review', 'cannot_reproduce'], tot = segs.reduce((s, k) => s + c.st[k], 0);
    const bar = tot ? '<div class="sbar">' + segs.filter(k => c.st[k]).map(k => '<i class="s-' + k + '" style="flex:' + c.st[k] + '" title="' + ST_VI[k] + ': ' + c.st[k] + '"></i>').join('') + '</div>' +
      '<div class="slg">' + segs.filter(k => c.st[k]).map(k => '<span><i class="s-' + k + '"></i>' + ST_VI[k] + ' ' + c.st[k] + '</span>').join('') + '</div>' : '';
    const sum = '<div class="lvsum"><span class="big' + (c.inLevel ? '' : ' ok') + '" title="open/reopened/đang fix/chờ retest thuộc mức fix — về 0 mới dừng vòng lặp">' + c.inLevel + '</span> còn trong mức fix' +
      ' <span class="muted">· ngoài mức ' + c.outLevel + ' · xong ' + c.done + '/' + c.total + (c.wontfix ? ' · wontfix ' + c.wontfix : '') + '</span></div>';
    put('#bugStat', sum + bar);
    const L = eng.openBugs().slice(0, 8);
    const more = c.open - L.length;
    put('#bugList', L.map(b => '<a class="br' + (b.inLevel ? '' : ' off') + (b.retest >= 2 ? ' hot' : '') + '" href="../' + (b.file ? 'bugs/' + encodeURIComponent(b.file) : 'BUGS.md') + '" target="_blank" title="' + esc(b.title) + '">' +
      '<i class="pri p-' + esc(b.pri) + '"></i><b>' + esc(b.id.replace('BUG-', '#')) + '</b><span class="t">' + esc(b.title.replace(/^(\[[^\]]*\])+\s*/, '') || '–') + '</span>' +
      '<span class="s s-' + esc(b.status) + '">' + esc(ST_VI[b.status] || b.status) + '</span>' + (b.retest ? '<span class="rt" title="số lần retest fail">↻' + b.retest + '</span>' : '') +
      (b.assignee ? '<span class="as">' + esc(b.assignee) + '</span>' : '') + '</a>').join('') + (more > 0 ? '<div class="muted">+' + more + ' bug khác — mở qa/BUGS.md</div>' : ''));
  };
  // ---------- TÍNH NĂNG (qa/FEATURES.md, dự án làm bằng /team-build) ----------
  const FST = ['in_progress', 'in_review', 'approved', 'todo', 'blocked'];
  const FST_VI = { todo: 'chờ làm', in_progress: 'đang làm', in_review: 'chờ review', approved: 'đã duyệt', merged: 'đã ghép', blocked: 'kẹt', dropped: 'bỏ' };
  UI.prototype.features = function (eng) {
    const wrap = $('#featWrap'); if (!wrap) return;
    const show = eng.fs.features.size > 0;
    wrap.style.display = show ? '' : 'none'; if (!show) return;
    const c = eng.featCounts(), pct = c.total ? c.st.merged / c.total * 100 : 0;
    const segs = ['merged'].concat(FST).filter(k => c.st[k]);
    let h = '<div class="lvsum"><span class="big ok">' + c.st.merged + '/' + c.total + '</span> tính năng đã ghép' +
      ' <span class="muted">· ' + (c.waveTotal ? c.waveTotal + ' đợt' : '') + (c.dropped ? ' · bỏ ' + c.dropped : '') + '</span></div>' +
      '<div class="meter" title="đã ghép / tổng (không tính bỏ)"><i style="width:' + pct.toFixed(0) + '%"></i><span>' + pct.toFixed(0) + '%</span></div>';
    if (segs.length > 1) h += '<div class="slg">' + segs.map(k => '<span><i class="f-' + k + '"></i>' + FST_VI[k] + ' ' + c.st[k] + '</span>').join('') + '</div>';
    put('#featStat', h);
    const L = eng.openFeatures(), top = L.slice(0, 8), more = L.length - top.length;
    put('#featList', top.map(x => '<a class="br' + (x.status === 'blocked' ? ' hot' : '') + (x.status === 'todo' ? ' off' : '') + '" href="../FEATURES.md" target="_blank" title="' + esc(x.title + (x.depends && x.depends !== '-' ? ' · chờ ' + x.depends : '')) + '">' +
      '<b>' + esc(x.id.replace('FEAT-', 'F')) + '</b><span class="t">' + esc(x.title || '–') + '</span>' + (x.wave ? '<span class="as">' + esc(x.wave) + '</span>' : '') +
      '<span class="s f-' + esc(x.status) + '">' + esc(FST_VI[x.status] || x.status) + '</span>' + (x.assignee && x.assignee !== '-' ? '<span class="as">' + esc(x.assignee) + '</span>' : '') + '</a>').join('') +
      (more > 0 ? '<div class="muted">+' + more + ' tính năng khác — mở qa/FEATURES.md</div>' : (L.length ? '' : '<div class="muted">đã ghép hết tính năng</div>')));
  };
  UI.prototype.detail = function (id) {
    this.sel = id;
    const eng = this.app.engine, r = eng.roles[id], v = eng.view(id), p = $('#detail');
    p.classList.add('open');
    const t = r.task;
    const hist = r.toolHistory.slice(-20).reverse().map(h => '<div class="th"><span class="t">' + fmtT(h.ts) + '</span> ' + E.toolIcon(h.tool) + ' <b>' + esc(E.shortTool(h.tool)) + '</b> ' + esc(h.summary) + (h.ok === false ? ' ❌' : h.ok === null ? ' ⏳' : '') + (h.end ? ' <i>' + E.fmtDur(h.end - h.ts) + '</i>' : '') + '</div>').join('');
    const counts = Object.entries(r.toolCounts).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => esc(E.shortTool(k)) + ' ×' + n).join(' · ');
    const extra = /^qa-|^designer|^store-review|^demo-data/.test(id) ? '<div>Bug đã tạo: <b>' + r.bugsCreated + '</b></div>' : id === 'dev' ? '<div>Bug đã fix (done): <b>' + r.bugsFixed + '</b></div>' : '';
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
    const eng = this.app.engine, b = eng.fs.bugs.get(id), m = eng.fs.bugmeta[id] || {}, f = eng.fs.features.get(id);
    if (f) {
      tip.innerHTML = '<b>' + esc(id) + '</b> <span class="pri">' + esc(f.pri || '') + '</span> · ' + esc(FST_VI[f.status] || f.status) + (f.wave ? ' · ' + esc(f.wave) : '') + '<br>' + esc(f.title || '') +
        '<br><i>' + esc(f.comp || '') + ' · dev: ' + esc(f.assignee || '-') + (f.depends && f.depends !== '-' ? ' · cần ' + esc(f.depends) : '') + '</i>';
      tip.style.display = 'block'; tip.style.left = (x + 14) + 'px'; tip.style.top = (y + 10) + 'px'; return;
    }
    if (!b) { tip.style.display = 'none'; return; }
    tip.innerHTML = '<b>' + esc(id) + '</b> <span class="pri p-' + esc(b.pri) + '">' + esc(b.pri) + '</span> · ' + esc(b.status) + '<br>' + esc(b.title || m.title || '') + '<br><i>assignee: ' + esc(b.assignee || m.assignee || '-') + ' · tìm bởi: ' + esc(b.by || m.found_by || '?') + '</i>';
    tip.style.display = 'block'; tip.style.left = (x + 14) + 'px'; tip.style.top = (y + 10) + 'px';
  };
  UI.prototype.whiteboardFlip = function () { const w = $('#wb'); w.classList.remove('flip'); void w.offsetWidth; w.classList.add('flip'); };
  UI.prototype.banner = function (text, cls) { const b = $('#banner'); b.textContent = text || ''; b.className = text ? 'show ' + (cls || '') : ''; };
  G.UI = { UI, esc, STATE_VI, ROLE_NAME };
})(typeof window !== 'undefined' ? (window.IZI = window.IZI || {}) : (globalThis.IZI = globalThis.IZI || {}));
