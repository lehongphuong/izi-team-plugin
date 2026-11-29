// render.js — vẽ canvas (nền tĩnh dựng sẵn 1 lần, đồ động, nhân vật, hiệu ứng) + hiệu ứng (fx) + Kanban.
(function (G) {
  const M = G.MAP, S = G.Sprites, TILE = M.TILE, LW = M.W * TILE, LH = M.H * TILE;
  const PRI = { urgent: '#e33b3b', high: '#f08a24', medium: '#e9c932', low: '#9aa0a8' };
  const COL = { open: 0, reopened: 0, in_progress: 1, cannot_reproduce: 1, in_review: 2, done: 3, wontfix: 3 };
  // giai đoạn build: Kanban đổi sang tính năng FEAT (qa/FEATURES.md)
  const FCOL = { todo: 0, blocked: 0, in_progress: 1, in_review: 2, approved: 2, merged: 3 };
  const FCLR = { must: '#2f6fd6', optional: '#9aa0a8', should: '#7aa7e8', could: '#9aa0a8', blocked: '#e33b3b' };
  const FNAMES = ['TODO', 'DEV', 'REVIEW', 'MERGED'], FHEAD = ['#9aa0a8', '#f0a040', '#8a5cd6', '#5ac07a'];
  const MONITOR = { 'qa-web': 'wide', 'qa-e2e': 'dual', 'designer': 'wide', 'store-review': 'dual' };

  function Renderer(canvas, engine, director) {
    this.cv = canvas; this.ctx = canvas.getContext('2d');
    canvas.width = LW; canvas.height = LH;
    this.engine = engine; this.director = director;
    this.parts = []; this.cards = new Map(); this.flying = new Set(); this.theme = 'light';
    this.flashT = {}; this.onWhiteboard = null; this.buildBg();
  }
  Renderer.prototype.buildBg = function () {
    this.bg = document.createElement('canvas'); this.bg.width = LW; this.bg.height = LH;
    S.drawBackground(this.bg.getContext('2d'), M, this.theme);
  };
  Renderer.prototype.setTheme = function (t) { this.theme = t; this.buildBg(); };

  // ---------- fx (Director gọi) ----------
  Renderer.prototype.fx = function () {
    const self = this;
    return {
      paper(from, to, color, icon) { self.parts.push({ k: 'paper', x0: from.x, y0: from.y - 10, x1: to.x, y1: to.y - 10, t: 0, d: 0.6, c: color, icon }); },
      bugFly(id, from, pri) {
        self.flying.add(id);
        const K = M.KANBAN;
        self.parts.push({ k: 'bug', id, x0: from.x, y0: from.y - 12, x1: K.x + 6, y1: K.y + 8, t: 0, d: 1.1, c: PRI[pri] || PRI.low, done: () => { self.flying.delete(id); const c = self.cards.get(id); if (c) { c.x = c.tx; c.y = c.ty; c.pop = 0.4; } } });
        G.Audio && G.Audio.play('tach');
      },
      kanbanMove(id, from, to) { const c = self.cards.get(id); if (c && to === 'reopened') c.shake = 0.8; if (to === 'done') G.Audio && G.Audio.play('ting'); },
      confetti(p) { for (let i = 0; i < 40; i++) self.parts.push({ k: 'conf', x: p.x, y: p.y - 16, vx: (Math.random() - 0.5) * 90, vy: -Math.random() * 90 - 20, t: 0, d: 1 + Math.random() * 0.4, c: ['#e33', '#3c3', '#36f', '#fc3', '#f6f'][i % 5] }); },
      sparkle(p) { for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; self.parts.push({ k: 'conf', x: p.x, y: p.y - 20, vx: Math.cos(a) * 40, vy: Math.sin(a) * 40, t: 0, d: 0.5, c: '#ffe680', nograv: true }); } },
      flash(what) { self.flashT[what] = 1; },
      whiteboard(ac) { self.flashT.board = 1; self.onWhiteboard && self.onWhiteboard(ac); },
    };
  };
  // vị trí thẻ trong cột Kanban
  Renderer.prototype.layout = function () {
    const K = M.KANBAN, cw = K.w / 4, per = Math.floor((cw - 3) / 6), out = new Map();
    const cols = [[], [], [], []], eng = this.engine;
    this.featMode = eng.building() && eng.fs.features.size > 0;
    if (this.featMode) { for (const [id, x] of eng.fs.features) if (x.status !== 'dropped') cols[FCOL[x.status] !== undefined ? FCOL[x.status] : 0].push(id); }
    else for (const [id, b] of eng.fs.bugs) cols[COL[b.status] !== undefined ? COL[b.status] : 0].push(id);
    this.overflow = [0, 0, 0, 0];
    cols.forEach((ids, ci) => {
      ids.sort();
      ids.forEach((id, i) => {
        const row = Math.floor(i / per); if (row > 3) { this.overflow[ci]++; return; }
        out.set(id, { x: K.x + ci * cw + 2 + (i % per) * 6, y: K.y + 9 + row * 5, col: ci });
      });
    });
    return out;
  };
  Renderer.prototype.updateCards = function (dt) {
    const L = this.layout(), bugs = this.engine.fs.bugs, feats = this.engine.fs.features;
    for (const [id, p] of L) {
      let c = this.cards.get(id);
      if (!c) { c = { x: p.x, y: p.y, shake: 0, pop: 0 }; this.cards.set(id, c); }
      if (this.featMode) { const x = feats.get(id); c.clr = x.status === 'blocked' ? FCLR.blocked : (FCLR[x.pri] || FCLR.must); }
      else c.clr = PRI[bugs.get(id).pri] || PRI.low;
      c.tx = p.x; c.ty = p.y; c.col = p.col;
      c.x += (c.tx - c.x) * Math.min(1, dt * 6); c.y += (c.ty - c.y) * Math.min(1, dt * 6);
      c.shake = Math.max(0, c.shake - dt); c.pop = Math.max(0, c.pop - dt);
    }
    for (const id of this.cards.keys()) if (!L.has(id)) this.cards.delete(id);
  };

  // loại nội dung màn hình theo tool đang dùng
  function screenMode(eng, id, on, a) {
    const r = eng.roles[id], v = eng.view(id);
    if (!on) return a.atHome() && (v.state === 'idle' || v.state === 'reporting') ? 'idle' : 'off';
    const tool = eng.now - r.toolTs < 25 ? r.currentTool : '';
    if (tool === 'Bash') return 'term';
    if (/playwright/.test(tool)) return 'web';
    if (/mobile-mcp/.test(tool)) return 'mobile';
    if (/^(Read|Write|Edit|MultiEdit|Grep|Glob|NotebookEdit)$/.test(tool)) return 'code';
    return 'think';
  }
  Renderer.prototype.draw = function (dt, t) {
    const ctx = this.ctx, eng = this.engine, D = this.director;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.bg, 0, 0);
    const date = G.app && G.app.mode === 'replay' ? new Date(eng.now * 1000) : new Date();
    const sky = S.drawWindows(ctx, M, t, date);
    S.drawSunbeams(ctx, M, sky);
    // màn hình các bàn
    const glows = [];
    for (const id of G.Events.TEAM.concat(G.Events.EXTRA)) {
      const R = M.ROLES[id]; if (!R.desk) continue;
      const v = eng.view(id), a = D.actors[id];
      const on = (v.state === 'working' || v.state === 'thinking' || v.state === 'assigned') && a.atHome();
      const cx = (R.desk[0] + R.desk[2] / 2) * TILE, top = R.desk[1] * TILE;
      if (id === 'pm') {
        const pmOn = v.state === 'working' || v.state === 'dispatching' || v.state === 'reading';
        S.R(ctx, cx - 9, top + 4, 14, 7, '#2b2f3a'); S.R(ctx, cx - 8, top + 5, 12, 5, pmOn ? '#9fd8ff' : '#3a4152'); S.R(ctx, cx - 10, top + 11, 16, 1, '#8a8f9a');
        S.R(ctx, cx + 9, top + 4, 7, 8, '#fff'); S.R(ctx, cx + 10, top + 5, 5, 1, '#99a'); S.R(ctx, cx + 10, top + 7, 4, 1, '#99a');
        S.R(ctx, cx - 18, top + 5, 4, 5, '#f4f4f4'); S.R(ctx, cx - 17, top + 6, 2, 1, '#6b3b1b');
        if (pmOn) glows.push([cx - 2, top + 8, 14]);
        continue;
      }
      const mode = a.hidden ? 'off' : screenMode(eng, id, on, a);
      S.drawMonitor(ctx, cx, top + 11, mode, t + id.length, MONITOR[G.Events.base(id)]);
      if (on) glows.push([cx, top + 6, 16]);
      if (G.Events.base(id) === 'qa-mobile') {
        const r = eng.roles[id], lit = on && /mobile-mcp/.test(r.currentTool) && eng.now - r.toolTs < 4;
        S.R(ctx, cx + 12, top + 3, 5, 8, '#111'); S.R(ctx, cx + 13, top + 4, 3, 6, lit ? (Math.sin(t * 12) > 0 ? '#fff' : '#7ff') : '#233');
      }
      if (v.error) S.R(ctx, cx - 1, top - 12, 3, 3, '#f33');
    }
    // khay giấy dev/reviewer: số lượt song song đang chờ
    const pend = Math.max(0, eng.roles.dev.active.length - 1) + Math.max(0, eng.roles.reviewer.active.length - 1);
    for (let i = 0; i < Math.min(4, pend); i++) S.R(ctx, M.TRAYS.dev[0] * TILE + 4, M.TRAYS.dev[1] * TILE + 4 - i * 2, 8, 2, i % 2 ? '#eee' : '#fff');
    // tủ server
    const light = eng.serverLight();
    S.drawServerLights(ctx, 25 * TILE, 13 * TILE + 13, light, t);
    if (light !== 'green') glows.push([25 * TILE + 24, 13 * TILE, 28, light === 'red' ? 'rgba(255,60,60,.35)' : 'rgba(255,210,30,.3)']);
    if (this.flashT.server > 0) { ctx.fillStyle = 'rgba(80,255,140,' + (this.flashT.server * 0.5) + ')'; ctx.fillRect(25 * TILE, 12 * TILE + 4, 48, 34); this.flashT.server -= dt; }
    // hơi cà phê
    this.steamT = (this.steamT || 0) - dt;
    if (this.steamT <= 0) { this.steamT = 0.35; this.parts.push({ k: 'steam', x: 7 + Math.random() * 3, y: 13 * TILE - 16, t: 0, d: 1.6 }); }
    const bx = 12 * TILE, by = 6 * TILE;
    if (this.flashT.board > 0) { const f = this.flashT.board; S.R(ctx, bx, by - 2, 96, 15 * f, '#fffbe0'); this.flashT.board -= dt * 1.5; }
    S.drawClock(ctx, M.CLOCK, date);
    // Kanban
    this.updateCards(dt);
    if (this.featMode) { const K = M.KANBAN, cw = K.w / 4; for (let i = 0; i < 4; i++) { S.R(ctx, K.x + i * cw + 2, K.y + 1, cw - 4, 6, FHEAD[i]); S.text(ctx, FNAMES[i], K.x + i * cw + cw / 2 - FNAMES[i].length * 2, K.y + 2, '#fff'); } }
    for (const [id, c] of this.cards) {
      if (this.flying.has(id)) continue;
      const sx = c.shake > 0 ? Math.round(Math.sin(c.shake * 60) * 1.5) : 0, g = c.pop > 0 ? 1 : 0;
      S.R(ctx, Math.round(c.x + sx) - g + 1, Math.round(c.y) - g + 1, 5 + g * 2, 4 + g * 2, 'rgba(0,0,0,.25)');
      S.R(ctx, Math.round(c.x + sx) - g, Math.round(c.y) - g, 5 + g * 2, 4 + g * 2, c.clr || PRI.low);
      S.R(ctx, Math.round(c.x + sx) + 2, Math.round(c.y) - g, 1, 1, '#fff');
      if (this.hoverCard === id) { ctx.strokeStyle = '#000'; ctx.lineWidth = 1; ctx.strokeRect(Math.round(c.x) - 0.5, Math.round(c.y) - 0.5, 6, 5); }
    }
    // nhân vật + lưng ghế (sắp theo y để che đúng chiều sâu)
    const list = G.Events.ALL.map(id => D.actors[id]).filter(a => !a.hidden).map(a => ({ y: a.fy, a }));
    for (const [cx, cy] of CHAIRS_UP) list.push({ y: cy + 0.6, chair: [cx, cy] });
    list.sort((p, q) => p.y - q.y);
    for (const it of list) { if (it.a) this.drawActor(ctx, it.a, t); else S.chairBack(ctx, it.chair[0] * TILE, it.chair[1] * TILE); }
    // hạt
    this.parts = this.parts.filter(p => {
      p.t += dt;
      if (p.k === 'steam') { const k = p.t / p.d; ctx.fillStyle = 'rgba(255,255,255,' + (0.45 * (1 - k)) + ')'; ctx.fillRect(Math.round(p.x + Math.sin(p.t * 4) * 1.5), Math.round(p.y - p.t * 9), 2, 2); return p.t < p.d; }
      if (p.k === 'conf') {
        p.x += p.vx * dt; p.y += p.vy * dt; if (!p.nograv) p.vy += 160 * dt;
        S.R(ctx, Math.round(p.x), Math.round(p.y), 2, 2, p.c); return p.t < p.d;
      }
      if (p.k === 'bug') { const cd = this.cards.get(p.id); if (cd) { p.x1 = cd.tx; p.y1 = cd.ty; } }
      const k = Math.min(1, p.t / p.d), x = p.x0 + (p.x1 - p.x0) * k, y = p.y0 + (p.y1 - p.y0) * k - Math.sin(k * Math.PI) * (p.k === 'bug' ? 40 : 14);
      if (p.k === 'bug') { S.R(ctx, Math.round(x) - 3, Math.round(y) - 3, 7, 6, p.c); S.R(ctx, Math.round(x) - 3, Math.round(y) - 3, 7, 1, 'rgba(255,255,255,.5)'); }
      else { S.R(ctx, Math.round(x) - 2, Math.round(y) - 3, 5, 6, p.c); S.R(ctx, Math.round(x) - 1, Math.round(y) - 1, 3, 1, '#999'); }
      if (k >= 1) { p.done && p.done(); return false; }
      return true;
    });
    // ánh sáng: tối theo giờ thật + giao diện, đèn trần, màn hình hắt sáng
    const night = Math.round(sky.night * 20) / 20, key = night + '|' + this.theme;
    if (this.lightKey !== key) { this.lightKey = key; this.lightCv = S.lighting(M, night, this.theme === 'dark'); }
    ctx.drawImage(this.lightCv, 0, 0);
    if (night > 0.2 || this.theme === 'dark') {
      ctx.globalCompositeOperation = 'lighter';
      for (const [gx, gy, r, c] of glows) S.glow(ctx, gx, gy, r, c || 'rgba(120,190,255,.22)');
      ctx.globalCompositeOperation = 'source-over';
    }
    const st = eng.fs.state;
    if (st && st.status === 'NEED_HUMAN') { ctx.fillStyle = 'rgba(255,200,0,' + (0.10 + 0.05 * Math.sin(t * 3)) + ')'; ctx.fillRect(0, 0, LW, LH); }
  };
  const CHAIRS_UP = [];
  for (const id in M.ROLES) { const R = M.ROLES[id]; if (R.face === 'up' && M.ROWS[R.seat[1]][R.seat[0]] === 'c') CHAIRS_UP.push(R.seat); }
  Renderer.prototype.drawActor = function (ctx, a, t) {
    let pose = a.pose, frame = a.frame;
    if (pose === 'walk') { /* frame từ step */ } else if (pose === 'type' || pose === 'clap') frame = a.frame % 2; else frame = 0;
    const seated = (pose === 'sit' || pose === 'type' || pose === 'sleep') && a.atHome();
    if (!seated && (pose === 'sit' || pose === 'type')) pose = 'stand';
    const dy = seated ? (a.dir === 'up' ? -1 : 3) : 0;
    const blink = (a.dir === 'down' || a.dir === 'left' || a.dir === 'right') && pose !== 'sleep' && ((t + a.id.length * 0.7) % 4.2) < 0.13;
    const img = S.sprite(a.id, a.dir, frame, pose, blink);
    const x = Math.round(a.fx * TILE), y = Math.round(a.fy * TILE - 8 + dy);
    // bóng đổ
    if (!seated) { ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(x + 4, Math.round(a.fy * TILE) + 14, 8, 2); ctx.fillRect(x + 3, Math.round(a.fy * TILE) + 14.5, 10, 1); }
    ctx.drawImage(img, x, y);
    a.screen = { x: x + 8, y };
    // đồ cầm tay
    const c = a.carry; if (!c) return;
    const hx = x + (a.dir === 'left' ? 0 : 11), hy = y + 13;
    if (c === 'paper' || c === 'paper-red' || c === 'paper-green') { S.R(ctx, hx, hy - 1, 5, 6, c === 'paper' ? '#fff' : c === 'paper-red' ? '#e44' : '#4c4'); S.R(ctx, hx + 1, hy + 1, 3, 1, '#999'); }
    else if (c === 'coffee') { S.R(ctx, hx, hy, 4, 4, '#f4f4f4'); S.R(ctx, hx + 1, hy + 1, 2, 1, '#6b3b1b'); }
    else if (c === 'key') { S.R(ctx, hx, hy, 3, 3, '#ffd21f'); S.R(ctx, hx + 3, hy + 1, 3, 1, '#ffd21f'); }
    else if (c === 'box') { S.R(ctx, x + 3, y + 11, 10, 8, '#b5793a'); S.R(ctx, x + 3, y + 14, 10, 1, '#8a5a2a'); }
    else if (c === 'sign') { S.R(ctx, x - 2, y - 12, 20, 10, '#fff'); S.R(ctx, x - 1, y - 11, 18, 8, '#e33'); S.R(ctx, x + 7, y - 2, 2, 6, '#7a5a2a'); }
  };
  // tìm đối tượng dưới chuột (tọa độ logic)
  Renderer.prototype.cardAt = function (lx, ly) { for (const [id, c] of this.cards) if (lx >= c.x - 1 && lx <= c.x + 6 && ly >= c.y - 1 && ly <= c.y + 5) return id; return null; };
  Renderer.prototype.actorAt = function (lx, ly) {
    const D = this.director;
    for (const id of G.Events.ALL) { const a = D.actors[id]; if (a.hidden || !a.screen) continue; if (Math.abs(lx - a.screen.x) <= 7 && ly >= a.screen.y + 1 && ly <= a.screen.y + 23) return id; }
    return null;
  };
  G.Render = { Renderer, LW, LH, PRI, COL };
})(typeof window !== 'undefined' ? (window.IZI = window.IZI || {}) : (globalThis.IZI = globalThis.IZI || {}));
