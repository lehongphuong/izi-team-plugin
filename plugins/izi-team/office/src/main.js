// main.js — nạp dữ liệu (live / replay), vòng lặp mô phỏng 60 Hz tách khỏi render, nút điều khiển.
(function (G) {
  const $ = (s) => document.querySelector(s);
  const STEP = 1 / 60;
  const app = { mode: 'live', meta: {}, speed: 1, visible: true, conn: { ok: 0, fail: 0 }, notify: false };
  G.app = app;
  try { app.notify = localStorage.getItem('izi-office-notify') === '1' && 'Notification' in window && Notification.permission === 'granted'; } catch (e) {}

  function build() {
    const eng = new G.Events.Engine({ onAction: (ac) => onAction(ac) });
    const R = new G.Render.Renderer($('#cv'), eng, null);
    const D = new G.Behaviors.Director(eng, R.fx());
    R.director = D; R.onWhiteboard = () => app.ui && app.ui.whiteboardFlip();
    if (app.renderer) R.setTheme(app.renderer.theme);
    app.engine = eng; app.director = D; app.renderer = R;
    D.speed = app.speed;
  }
  function onAction(ac) {
    app.director.onAction(ac);
    if (!app.director.animate || app.mode !== 'live') return;
    if (ac.type === 'need_human') { G.Audio.play('alarm'); notify('🆘 Cần người', 'Team dừng lại: STATUS NEED_HUMAN trong qa/STATE.md'); }
    if (ac.type === 'done') { G.Audio.play('ting'); notify('🎉 Vòng lặp hoàn tất', 'STATUS: DONE'); }
    if (ac.type === 'bug_created' && ac.pri === 'urgent') notify('🐞 Bug urgent mới ' + ac.id, ac.title || '');
  }
  function notify(title, body) {
    if (!app.notify || !('Notification' in window) || Notification.permission !== 'granted') return;
    try { new Notification((app.meta.project ? '[' + app.meta.project + '] ' : '') + title, { body }); } catch (e) {}
  }

  // ---------- đọc sự kiện ----------
  const feed = { api: null, off: 0, file: 'events.jsonl', lines: 0, fsText: {} };
  function parseLines(txt) {
    const out = [];
    for (const l of txt.split('\n')) { if (!l) continue; try { out.push(JSON.parse(l)); } catch (e) {} }
    return out;
  }
  async function fetchApi(file, off) {
    const r = await fetch('api/events?file=' + encodeURIComponent(file) + '&off=' + off + '&_=' + Date.now(), { cache: 'no-store' });
    if (!r.ok || !r.headers.get('X-Next-Offset')) throw new Error('no api');
    return { text: await r.text(), next: +r.headers.get('X-Next-Offset'), size: +r.headers.get('X-Size'), prev: r.headers.get('X-Prev-File') || '' };
  }
  async function readAll() {
    // file xoay gần nhất + file hiện tại
    let evs = [];
    try {
      const cur = await fetchApi('events.jsonl', 0);
      feed.api = true;
      if (cur.prev) { try { let o = 0, part; do { part = await fetchApi(cur.prev, o); evs = evs.concat(parseLines(part.text)); o = part.next; } while (part.next < part.size); } catch (e) {} }
      evs = evs.concat(parseLines(cur.text)); feed.off = cur.next;
      while (feed.off < cur.size) { const more = await fetchApi('events.jsonl', feed.off); evs = evs.concat(parseLines(more.text)); if (more.next === feed.off) break; feed.off = more.next; }
      feed.prev = cur.prev;
    } catch (e) {
      feed.api = false;
      const r = await fetch('events.jsonl?_=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error('events');
      const t = await r.text(); evs = parseLines(t); feed.lines = t.split('\n').filter(Boolean).length;
    }
    evs.sort((a, b) => a.ts - b.ts);
    return evs;
  }
  async function pollNew() {
    let evs = [];
    if (feed.api) {
      const r = await fetchApi('events.jsonl', feed.off);
      if (r.size < feed.off) {   // file vừa xoay: đọc nốt phần đuôi file cũ rồi đọc file mới từ đầu
        if (r.prev) { try { const old = await fetchApi(r.prev, feed.off); evs = evs.concat(parseLines(old.text)); } catch (e) {} }
        feed.off = 0; const n = await fetchApi('events.jsonl', 0); evs = evs.concat(parseLines(n.text)); feed.off = n.next;
      } else { evs = parseLines(r.text); feed.off = r.next; }
    } else {
      const r = await fetch('events.jsonl?_=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error('events');
      const all = (await r.text()).split('\n').filter(Boolean);
      if (all.length < feed.lines) feed.lines = 0;
      evs = parseLines(all.slice(feed.lines).join('\n')); feed.lines = all.length;
    }
    return evs.sort((a, b) => a.ts - b.ts);
  }
  // server không có watcher (vd. python -m http.server): tự đọc file qa/ và tạo sự kiện fs:change tại chỗ
  async function pollFiles() {
    for (const f of ['STATE.md', 'BUGS.md', 'BLOCKERS.md']) {
      try {
        const r = await fetch('../' + f + '?_=' + Date.now(), { cache: 'no-store' }); if (!r.ok) continue;
        const t = await r.text();
        if (feed.fsText[f] !== t) { const init = !(f in feed.fsText); feed.fsText[f] = t; app.engine.ingest({ v: 2, ts: Date.now() / 1000, ev: 'fs:change', source: 'fs', file: f, text: t, init }); }
      } catch (e) {}
    }
  }

  // qa/.capacity (KEY=VALUE do scripts/capacity.sh ghi mỗi lần PM điểm danh) — chỉ live, không nằm trong luồng sự kiện
  let capAt = 0;
  async function pollCapacity() {
    if (Date.now() - capAt < 5000) return; capAt = Date.now();
    try {
      const r = await fetch('../.capacity?_=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) { app.cap = null; return; }
      const cp = {};
      for (const l of (await r.text()).split('\n')) { const m = l.match(/^([A-Z_]+)=(.*)$/); if (m) cp[m[1]] = m[2].replace(/^"|"$/g, ''); }
      const lm = Date.parse(r.headers.get('Last-Modified') || ''); cp.mtime = isNaN(lm) ? 0 : lm / 1000;
      app.cap = cp;
    } catch (e) {}
  }

  async function loadMeta() {
    try { const m = await (await fetch('meta.json?_=' + Date.now(), { cache: 'no-store' })).json(); app.meta = m || {}; } catch (e) { app.meta = app.meta || {}; }
    if (app.meta.project) { $('#proj').textContent = app.meta.project; document.title = app.meta.project + ' · IZI Team Office'; }
  }
  async function startLive() {
    app.mode = 'live'; build();
    $('#replaybar').classList.remove('open');
    await loadMeta();
    $('#mode').textContent = app.meta.mode === 'demo' ? 'DEMO' : 'LIVE';
    try {
      const evs = await readAll();
      app.director.animate = false;
      for (const e of evs) app.engine.ingest(e);
      app.engine.tick(Date.now() / 1000);
      app.director.animate = true; app.director.settle();
      app.conn.ok = Date.now();
    } catch (e) { app.conn.fail = Date.now(); }
    if (!app.meta.watcher) await pollFiles();
  }
  let polling = false;
  async function liveTick() {
    if (app.mode !== 'live' || polling) return;
    polling = true;
    try {
      if (!app.conn.ok) { await startLive(); polling = false; return; }
      const evs = await pollNew();
      for (const e of evs) app.engine.ingest(e);
      if (!app.meta.watcher) await pollFiles();
      await pollCapacity();
      if (Date.now() - app.conn.ok > 10000) { /* vừa nối lại */ }
      app.conn.ok = Date.now();
    } catch (e) { /* giữ trạng thái, thử lại lần sau */ }
    polling = false;
    const lost = Date.now() - app.conn.ok > 10000;
    document.body.classList.toggle('lost', lost);
  }

  // ---------- replay ----------
  const rp = { evs: [], i: 0, t0: 0, t1: 0, vt: 0, speed: 10, playing: true };
  async function startReplay() {
    app.mode = 'replay';
    $('#replaybar').classList.add('open'); $('#mode').textContent = 'REPLAY';
    loadMeta();
    let evs = [];
    try { evs = await readAll(); } catch (e) {}
    rp.evs = evs; rp.t0 = evs.length ? evs[0].ts : Date.now() / 1000; rp.t1 = evs.length ? evs[evs.length - 1].ts : rp.t0;
    $('#rpRange').max = Math.max(1, Math.ceil(rp.t1 - rp.t0));
    const q = new URLSearchParams(location.search);
    if (q.get('speed')) { rp.speed = +q.get('speed'); $('#rpSpeed').value = q.get('speed'); }
    seek(+(q.get('from') || 0));
  }
  function seek(sec) {
    build(); app.director.animate = false;
    rp.vt = rp.t0 + sec; rp.i = 0; rp.playing = true;
    while (rp.i < rp.evs.length && rp.evs[rp.i].ts <= rp.vt) app.engine.ingest(rp.evs[rp.i++]);
    app.engine.tick(rp.vt); app.director.animate = true; app.director.settle();
    app.director.speed = Math.min(4, Math.max(1, rp.speed / 10)) * app.speed;
  }
  function replayStep(dt) {
    if (!rp.playing) return;
    rp.vt += dt * rp.speed;
    while (rp.i < rp.evs.length && rp.evs[rp.i].ts <= rp.vt) app.engine.ingest(rp.evs[rp.i++]);
    if (rp.vt > rp.t1 + 10) rp.playing = false;
  }

  // ---------- vòng lặp ----------
  let acc = 0, last = performance.now(), slow = 0, keyT = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    if (!app.visible) { last = now; return; }
    let dt = Math.min(0.25, (now - last) / 1000); last = now;
    acc += dt;
    let n = 0;
    while (acc >= STEP && n++ < 8) {
      if (app.mode === 'replay') replayStep(STEP);
      app.engine.tick(app.mode === 'replay' ? rp.vt : Date.now() / 1000);
      app.director.update(STEP);
      acc -= STEP;
    }
    if (n >= 8) acc = 0;
    const t = now / 1000;
    app.renderer.draw(dt, t);
    app.ui.frame(app.scale || 1);
    slow += dt; if (slow > 0.25) { slow = 0; app.ui.panels(); updateReplayBar(); }
    // tiếng gõ phím nhẹ khi có người đang làm
    keyT -= dt;
    if (G.Audio.on && keyT <= 0) { keyT = 0.12 + Math.random() * 0.35; for (const id of G.Events.TEAM) if (app.engine.view(id).state === 'working' && app.director.actors[id].pose === 'type') { G.Audio.play('key'); break; } }
    if (rec.on) rec.tick(dt);
  }
  function updateReplayBar() {
    if (app.mode !== 'replay') return;
    const r = $('#rpRange'); if (document.activeElement !== r) r.value = Math.floor(rp.vt - rp.t0);
    $('#rpTime').textContent = new Date(rp.vt * 1000).toLocaleTimeString('vi-VN', { hour12: false }) + ' / ' + new Date(rp.t1 * 1000).toLocaleTimeString('vi-VN', { hour12: false });
    $('#rpPlay').textContent = rp.playing ? '⏸' : '▶';
  }

  // ---------- co giãn 16:9 (letterbox) ----------
  function fit() {
    const st = $('#stage'), W = st.clientWidth, H = st.clientHeight, LW = G.Render.LW, LH = G.Render.LH;
    let s = Math.min(W / LW, H / LH); if (s >= 2) s = Math.floor(s * 2) / 2;   // ưu tiên tỉ lệ nguyên/nửa cho nét
    const cw = Math.floor(LW * s), ch = Math.floor(LH * s);
    for (const el of [$('#cv'), $('#overlay')]) { el.style.width = cw + 'px'; el.style.height = ch + 'px'; el.style.left = ((W - cw) / 2 | 0) + 'px'; el.style.top = ((H - ch) / 2 | 0) + 'px'; }
    app.scale = s; $('#overlay').style.setProperty('--s', s);
    const wb = $('#wb'); wb.style.left = (12 * 16 * s) + 'px'; wb.style.top = ((6 * 16 - 2) * s) + 'px'; wb.style.width = (96 * s) + 'px'; wb.style.height = (13 * s) + 'px'; wb.style.fontSize = Math.max(8, 5.2 * s) + 'px';
  }

  // ---------- ảnh/GIF: khung = canvas phóng 2× + tên vai + bong bóng (chữ DOM không nằm trong canvas) ----------
  function compose(s, c) {
    const src = $('#cv'); c = c || document.createElement('canvas'); c.width = src.width * s; c.height = src.height * s;
    const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(src, 0, 0, c.width, c.height);
    x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    x.font = 'bold ' + Math.round(5.2 * s) + 'px ui-monospace,Menlo,monospace'; x.fillStyle = '#1d3b8a';
    x.fillText($('#wb').textContent, (12 * 16 + 48) * s, (6 * 16 + 9.5) * s);
    for (const id of G.Events.ALL) {
      const a = app.director.actors[id], el = app.ui.els[id]; if (a.hidden || !a.screen) continue;
      const tx = Math.round(a.screen.x * s), ty = Math.round(a.screen.y * s) - 3;
      const pill = (txt, y, bg, fg, font) => { x.font = font; const w = Math.ceil(x.measureText(txt).width) + 8; x.fillStyle = bg; x.fillRect(tx - w / 2, y - 11, w, 14); x.fillStyle = fg; x.fillText(txt, tx, y); };
      pill(el.label || G.UI.ROLE_NAME(id), id === 'pm' && a.atHome() ? ty + 36 * s + 12 : ty, 'rgba(16,19,28,.8)', '#fff', 'bold 10px ui-monospace,Menlo,monospace');
      if (el.bubble.style.display !== 'none' && el.tx.textContent) pill((el.ic.textContent + ' ' + el.tx.textContent).slice(0, 40), ty - 20, '#fff', '#111', '10px -apple-system,Segoe UI,sans-serif');
      if (el.emote.textContent) pill(el.emote.textContent, ty - 38, 'rgba(0,0,0,0)', el.emote.textContent === '❗' ? '#ff3030' : '#fff', 'bold 13px ui-monospace,Menlo,monospace');
    }
    return c;
  }
  async function saveFile(blob, name) {
    // lưu vào qa/office/exports/ qua server; server cũ không có API → tải xuống trình duyệt
    try {
      const r = await fetch('api/export?name=' + encodeURIComponent(name), { method: 'POST', body: blob });
      if (r.ok) { const j = await r.json(); app.ui.banner('Đã lưu ' + j.path, 'info'); setTimeout(() => app.ui.banner(''), 6000); return; }
    } catch (e) {}
    download(URL.createObjectURL(blob), name);
  }
  const rec = {
    on: false, frames: [], acc: 0, FPS: 5, SEC: 30, S: 2, cv: null,
    start() { this.on = true; this.frames = []; this.acc = 0; this.pal = null; },
    tick(dt) {
      this.acc += dt; if (this.acc < 1 / this.FPS) return; this.acc = 0;
      const c = compose(this.S, this.cv || (this.cv = document.createElement('canvas')));
      const img = c.getContext('2d').getImageData(0, 0, c.width, c.height);
      if (!this.pal || this.pal.w !== c.width) { this.pal = G.Gif.makePalette(img.data); this.pal.w = c.width; this.frames = []; }
      this.frames.push({ idx: G.Gif.quantize(img.data, this.pal), delay: Math.round(100 / this.FPS), w: c.width, h: c.height });
      while (this.frames.length > this.FPS * this.SEC) this.frames.shift();
    },
    save() {
      if (!this.frames.length) return;
      const f = this.frames.filter(x => x.w === this.frames[this.frames.length - 1].w && x.h === this.frames[this.frames.length - 1].h);
      app.ui.banner('Đang mã hoá GIF ' + f.length + ' khung…', 'info');
      setTimeout(() => { const g = G.Gif.encode(f[0].w, f[0].h, f, this.pal); saveFile(new Blob([g], { type: 'image/gif' }), 'izi-office-' + stamp() + '.gif'); }, 30);
    },
  };
  const stamp = () => new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
  function download(url, name) { const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
  function alert2(msg) { app.ui.banner(msg, 'info'); setTimeout(() => app.ui.banner(''), 4000); }
  function snapshot() { compose(3).toBlob(b => saveFile(b, 'izi-office-' + stamp() + '.png'), 'image/png'); }

  // ---------- khởi động ----------
  function init() {
    build();
    app.ui = new G.UI.UI(app);
    let theme = 'light';
    try { theme = localStorage.getItem('izi-office-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); } catch (e) {}
    const setTheme = (t) => { document.documentElement.dataset.theme = t; app.renderer.setTheme(t); try { localStorage.setItem('izi-office-theme', t); } catch (e) {} };
    setTheme(theme);
    const btn = (id, fn) => { $(id).onclick = fn; };
    const sync = () => { $('#bSound').textContent = G.Audio.on ? '🔊' : '🔇'; $('#bSpeed').textContent = app.speed + '×'; $('#bNotify').classList.toggle('on', app.notify); $('#bRec').classList.toggle('on', rec.on); };
    btn('#bSound', () => { G.Audio.toggle(); sync(); });
    btn('#bSpeed', () => { app.speed = app.speed === 1 ? 2 : 1; app.director.speed = app.speed; sync(); });
    btn('#bTheme', () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));
    btn('#bBig', () => { document.body.classList.toggle('big'); setTimeout(fit, 30); });
    btn('#bPanel', () => { document.body.classList.toggle('nopanel'); setTimeout(fit, 30); });
    btn('#bReplay', () => (app.mode === 'replay' ? startLive() : startReplay()));
    btn('#bShot', snapshot);
    btn('#bRec', () => { if (!rec.on) { rec.start(); alert2('Đang ghi nền (giữ 30 giây gần nhất) — bấm 💾 để xuất GIF'); } else { rec.on = false; rec.frames = []; } sync(); });
    btn('#bSave', () => { if (!rec.on) { rec.start(); alert2('Bắt đầu ghi nền; bấm 💾 lần nữa để xuất GIF (tối đa 30 giây gần nhất)'); sync(); return; } rec.save(); });
    btn('#bNotify', async () => {
      if (!('Notification' in window)) return alert2('Trình duyệt không hỗ trợ thông báo');
      if (!app.notify && Notification.permission !== 'granted') await Notification.requestPermission();
      app.notify = !app.notify && Notification.permission === 'granted';
      try { localStorage.setItem('izi-office-notify', app.notify ? '1' : '0'); } catch (e) {}
      sync();
    });
    btn('#rpPlay', () => { rp.playing = !rp.playing; if (rp.playing && rp.vt > rp.t1) seek(0); });
    btn('#rpExit', () => startLive());
    $('#rpSpeed').onchange = (e) => { rp.speed = +e.target.value; app.director.speed = Math.min(4, Math.max(1, rp.speed / 10)) * app.speed; };
    $('#rpRange').onchange = (e) => seek(+e.target.value);
    sync();
    // chuột trên canvas: hover thẻ Kanban, click nhân vật/thẻ
    const toLogic = (ev) => { const r = $('#cv').getBoundingClientRect(); return [(ev.clientX - r.left) / app.scale, (ev.clientY - r.top) / app.scale]; };
    $('#overlay').addEventListener('mousemove', (ev) => {
      const [lx, ly] = toLogic(ev), id = app.renderer.cardAt(lx, ly);
      app.renderer.hoverCard = id; app.ui.tooltip(id, ev.clientX, ev.clientY);
      $('#overlay').style.cursor = id || app.renderer.actorAt(lx, ly) ? 'pointer' : '';
    });
    $('#overlay').addEventListener('mouseleave', () => { app.renderer.hoverCard = null; app.ui.tooltip(null); });
    $('#overlay').addEventListener('click', (ev) => {
      const [lx, ly] = toLogic(ev);
      const card = app.renderer.cardAt(lx, ly);
      if (card && /^FEAT-/.test(card)) { window.open('../FEATURES.md', '_blank'); return; }
      if (card) { const m = app.engine.fs.bugmeta[card]; window.open(m && m.file ? '../bugs/' + encodeURIComponent(m.file) : '../BUGS.md', '_blank'); return; }
      const who = app.renderer.actorAt(lx, ly) || (ev.target.closest('.au') && ev.target.closest('.au').dataset.role);
      if (who) app.ui.detail(who);
    });
    window.addEventListener('resize', fit); fit();
    // hub nhúng qua iframe: tạm dừng vẽ khi tab ẩn
    window.addEventListener('message', (e) => { if (e.data && e.data.izi === 'visible') { app.visible = !!e.data.v; if (app.visible) setTimeout(fit, 10); } });
    document.addEventListener('visibilitychange', () => { app.visible = !document.hidden; });
    const q = new URLSearchParams(location.search);
    if (q.get('rec') === '1') { rec.start(); sync(); }
    app.rec = rec;
    if (q.get('big') === '1') document.body.classList.add('big');
    (q.get('replay') === '1' ? startReplay() : startLive()).then(fit);
    setInterval(liveTick, 1000);
    requestAnimationFrame(loop);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(window.IZI = window.IZI || {});
