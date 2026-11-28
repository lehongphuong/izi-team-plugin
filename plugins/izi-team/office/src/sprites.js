// sprites.js — nhân vật 16×24 từ một template pixel chung + bảng màu/phụ kiện theo vai; đồ đạc vẽ bằng code.
(function (G) {
  const SW = 16, SH = 24;
  // Ký hiệu template: . trong suốt · k viền · h tóc · s da · e mắt · m miệng · c áo · C bóng áo/tay áo · w cổ áo · p quần · b giày
  const HEAD_FRONT = [
    '................', '................',
    '....kkkkkkkk....', '...khhhhhhhhk...', '...khhhhhhhhk...', '...khsssssshk...',
    '...ksessssesk...', '...kssssssssk...', '....kssmmssk....', '.....kssssk.....',
  ];
  const HEAD_BACK = [
    '................', '................',
    '....kkkkkkkk....', '...khhhhhhhhk...', '...khhhhhhhhk...', '...khhhhhhhhk...',
    '...khhhhhhhhk...', '...khhhhhhhhk...', '....khhhhhhk....', '.....kssssk.....',
  ];
  const HEAD_SIDE = [
    '................', '................',
    '.....kkkkkk.....', '....khhhhhhk....', '...khhhhhhhhk...', '...khhhhsssk....',
    '...khhhssesk....', '...khhsssssk....', '....khsssmk.....', '.....kssk.......',
  ];
  const BODY_FRONT = ['....kcwwwwck....', '...kcccccccck...', '..kCcccccccccCk.', '..kCcccccccccCk.', '..kCcccccccccCk.', '..kscccccccccsk.'];
  const BODY_BACK = ['....kcccccck....', '...kcccccccck...', '..kCcccccccccCk.', '..kCcccccccccCk.', '..kCcccccccccCk.', '..kscccccccccsk.'];
  const BODY_SIDE = ['....kcccck......', '....kcccccck....', '....kcCCccck....', '....kcCCccck....', '....kcCCccck....', '....kcssccck....'];
  // chân: 7 hàng (16–22), hàng 23 trống
  function legsFront(liftL, liftR) {
    const rows = [];
    for (let y = 16; y <= 22; y++) {
      const row = '................'.split('');
      const put = (x0, lift) => {
        const end = 22 - lift;            // hàng viền dưới cùng
        if (y > end) return;
        const ch = y === end ? 'k' : (y === end - 1 ? 'b' : 'p');
        row[x0] = 'k'; row[x0 + 4] = 'k';
        for (let x = x0 + 1; x < x0 + 4; x++) row[x] = ch;
      };
      if (y <= 17) { for (let x = 3; x <= 12; x++) row[x] = (x === 3 || x === 12) ? 'k' : 'p'; }
      else { put(3, liftL); put(8, liftR); }
      rows.push(row.join(''));
    }
    rows.push('................');
    return rows;
  }
  function legsSide(f) {
    // f: 0 đứng, 1 bước trước, 2 đứng, 3 bước sau
    const R = [];
    for (let y = 16; y <= 22; y++) {
      const row = '................'.split('');
      if (y <= 17 || f === 0 || f === 2) {
        for (let x = 4; x <= 11; x++) row[x] = (x === 4 || x === 11) ? 'k' : (y >= 21 ? (y === 22 ? 'k' : 'b') : 'p');
      } else {
        const a = f === 1 ? 2 : 6, b = f === 1 ? 7 : 3;   // 2 chân tách nhau
        for (const x0 of [a, b]) { row[x0] = 'k'; row[x0 + 4] = 'k'; for (let x = x0 + 1; x < x0 + 4; x++) row[x] = y === 22 ? 'k' : (y === 21 ? 'b' : 'p'); }
      }
      R.push(row.join(''));
    }
    R.push('................');
    return R;
  }
  // dir: down|up|left|right ; frame 0..3 ; pose: stand|walk|sit|type|sleep|hold|kneel|clap|cheer
  function template(dir, frame, pose) {
    let head, body, legs;
    const side = dir === 'left' || dir === 'right';
    if (dir === 'down') { head = HEAD_FRONT; body = BODY_FRONT; }
    else if (dir === 'up') { head = HEAD_BACK; body = BODY_BACK; }
    else { head = HEAD_SIDE; body = BODY_SIDE; }
    if (pose === 'walk') legs = side ? legsSide(frame) : legsFront(frame === 1 ? 1 : 0, frame === 3 ? 1 : 0);
    else legs = side ? legsSide(0) : legsFront(0, 0);
    let rows = head.concat(body, legs);
    if (pose === 'sit' || pose === 'type' || pose === 'sleep') {
      rows = rows.map((r, y) => (y >= 18 ? '................' : r));      // chân khuất sau ghế/bàn
      if (pose === 'type' && frame % 2 === 1) rows = liftHands(rows);
      if (pose === 'sleep') rows = ['................', '................', '................'].concat(rows.slice(0, 21));
    }
    if (pose === 'clap' && frame % 2 === 1 && dir === 'down') rows = clapHands(rows);
    if (pose === 'kneel') rows = ['................', '................', '................', '................'].concat(rows.slice(0, 18), ['...kpppppppppk..', '..kbbbkkkkkbbbk.']);
    return mirror(rows, dir === 'left');
  }
  function liftHands(rows) { const r = rows.slice(); r[14] = r[15]; r[15] = r[13]; return r; }
  function clapHands(rows) { const r = rows.slice(); r[13] = '...kCcsssscCk...'; return r; }
  function mirror(rows, m) { return m ? rows.map(r => r.split('').reverse().join('')) : rows; }

  const SKIN = ['#f1c27d', '#e0ac69', '#c68642', '#f5d0a9', '#d9a066'];
  const PAL = {
    'pm':        { c: '#24407a', C: '#182d58', w: '#e9edf5', p: '#2b2d3a', h: '#2b1d14', s: SKIN[0], b: '#141414' },
    'ba':        { c: '#8a5a2b', C: '#6a431e', w: '#e8d7bd', p: '#3b3a48', h: '#4a2f1b', s: SKIN[3], b: '#2a1a10' },
    'qa-mobile': { c: '#1fb5a8', C: '#168a80', w: '#d8fff9', p: '#2f3b52', h: '#151515', s: SKIN[1], b: '#202020' },
    'qa-web':    { c: '#7d4bc2', C: '#5d3696', w: '#e6d9ff', p: '#2d2d3d', h: '#6b3e1f', s: SKIN[4], b: '#202020' },
    'qa-e2e':    { c: '#8a8f99', C: '#6a6f79', w: '#e5e7ea', p: '#33384a', h: '#9a6a2a', s: SKIN[2], b: '#202020' },
    'dev':       { c: '#3c9a3c', C: '#2c752c', w: '#3c9a3c', p: '#2a3548', h: '#1d1d1d', s: SKIN[0], b: '#e8e8e8' },
    'reviewer':  { c: '#7a1f2b', C: '#5a1520', w: '#f0e0e0', p: '#2a2a2a', h: '#cfcfcf', s: SKIN[3], b: '#151515' },
    'devops':    { c: '#e07b24', C: '#b35e14', w: '#ffd9b0', p: '#3a4a6a', h: '#3a2410', s: SKIN[2], b: '#3a2a10' },
    'release':   { c: '#e8c547', C: '#bd9e2e', w: '#fff4c2', p: '#3a3a52', h: '#b8461f', s: SKIN[1], b: '#202020' },
    'guest':     { c: '#9aa3b5', C: '#7c8598', w: '#dfe3ea', p: '#5a6274', h: '#6a6a6a', s: '#d9d0c4', b: '#444' },
  };
  const OUT = '#141018';
  const cache = new Map();
  function hex(c) { const n = parseInt(c.slice(1), 16); return c.length === 4 ? [((n >> 8) & 15) * 17, ((n >> 4) & 15) * 17, (n & 15) * 17] : [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function sprite(role, dir, frame, pose) {
    const key = role + '|' + dir + '|' + frame + '|' + pose;
    let cv = cache.get(key);
    if (cv) return cv;
    const rows = template(dir, frame, pose);
    const pal = PAL[role] || PAL.guest;
    cv = document.createElement('canvas'); cv.width = SW; cv.height = SH;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(SW, SH);
    const map = { k: OUT, h: pal.h, s: pal.s, e: '#1a1020', m: '#a0524a', c: pal.c, C: pal.C, w: pal.w, p: pal.p, b: pal.b };
    for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) {
      const ch = rows[y][x]; if (ch === '.' || !map[ch]) continue;
      const [r, g, b] = hex(map[ch]); const i = (y * SW + x) * 4;
      img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = role === 'guest' ? 150 : 255;
    }
    ctx.putImageData(img, 0, 0);
    accessory(ctx, role, dir, pose);
    cache.set(key, cv);
    return cv;
  }
  // phụ kiện theo vai (vẽ đè lên template)
  function accessory(ctx, role, dir, pose) {
    const P = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(dir === 'left' ? SW - x - w : x, y, w, h); };
    const off = pose === 'sleep' ? 3 : (pose === 'kneel' ? 4 : 0);
    const front = dir === 'down', side = dir === 'left' || dir === 'right', back = dir === 'up';
    const y = (v) => v + off;
    if (role === 'ba' && front) { P(4, y(6), 3, 1, '#222'); P(9, y(6), 3, 1, '#222'); P(7, y(6), 2, 1, '#222'); }
    if (role === 'ba' && side) { P(8, y(6), 4, 1, '#222'); }
    if (role === 'reviewer' && front) { P(4, y(5), 3, 3, '#222'); P(9, y(5), 3, 3, '#222'); P(5, y(6), 1, 1, '#cde'); P(10, y(6), 1, 1, '#cde'); }
    if (role === 'reviewer' && side) { P(9, y(5), 3, 3, '#222'); P(10, y(6), 1, 1, '#cde'); }
    if (role === 'dev') { // tai nghe
      if (front || back) { P(3, y(2), 10, 1, '#222'); P(2, y(5), 2, 3, '#d33'); P(12, y(5), 2, 3, '#d33'); }
      else { P(5, y(2), 6, 1, '#222'); P(6, y(5), 3, 3, '#d33'); }
    }
    if (role === 'devops') { // mũ cứng
      const c = '#ffd21f', d = '#c9a10e';
      if (side) { P(3, y(1), 10, 3, c); P(3, y(4), 11, 1, d); } else { P(3, y(1), 10, 3, c); P(2, y(4), 12, 1, d); P(7, y(1), 2, 3, '#fff27a'); }
    }
    if (role === 'pm' && front) { P(7, y(10), 2, 4, '#c22'); } // cà vạt
    if (pose === 'stand' || pose === 'walk' || pose === 'clap') {
      if (role === 'qa-mobile' && !back) { P(side ? 10 : 12, y(13), 3, 5, '#111'); P(side ? 11 : 13, y(14), 1, 3, '#5ff'); } // điện thoại
      if (role === 'qa-e2e' && !back) { P(side ? 11 : 12, y(12), 3, 3, '#c90'); P(side ? 12 : 13, y(13), 1, 1, '#bdf'); P(side ? 12 : 13, y(15), 1, 3, '#642'); } // kính lúp
      if (role === 'pm' && !back) { P(side ? 10 : 11, y(12), 4, 6, '#a06a2a'); P(side ? 11 : 12, y(13), 2, 4, '#fff'); } // bảng kẹp
      if (role === 'release' && front) { P(4, y(12), 8, 6, '#b5793a'); P(4, y(14), 8, 1, '#8a5a2a'); } // hộp
    }
  }

  // ---------- đồ đạc ----------
  function R(ctx, x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); }
  function drawBackground(ctx, M, theme) {
    const T = M.TILE, dark = theme === 'dark';
    const floorA = dark ? '#3a3448' : '#c9a77c', floorB = dark ? '#342f42' : '#bf9c70';
    for (let y = 0; y < M.H; y++) for (let x = 0; x < M.W; x++) {
      const ch = M.ROWS[y][x];
      if (ch === 'W') {
        R(ctx, x * T, y * T, T, T, dark ? '#4b5372' : '#9fb3c8');
        if (y === 1 || y === 16) R(ctx, x * T, y * T + (y === 1 ? 13 : 0), T, 3, dark ? '#2d3247' : '#6f8399');
        continue;
      }
      R(ctx, x * T, y * T, T, T, (x + y) % 2 ? floorA : floorB);
      R(ctx, x * T, y * T + 15, T, 1, 'rgba(0,0,0,.06)');
    }
    // thảm pantry
    R(ctx, 0, 13 * T + 4, 5 * T, 3 * T - 4, dark ? '#3e5a4a' : '#8fbf9a');
    for (let i = 0; i < 5 * T; i += 4) R(ctx, i, 13 * T + 4, 2, 1, dark ? '#4e6e5a' : '#a5d1af');
    // cửa
    R(ctx, 14 * T, 16 * T, 2 * T, T, dark ? '#5a3c24' : '#8b5a2b'); R(ctx, 14 * T + 15, 16 * T + 2, 2, 12, '#3a2414'); R(ctx, 14 * T + 4, 16 * T + 7, 2, 2, '#e5c04a'); R(ctx, 15 * T + 10, 16 * T + 7, 2, 2, '#e5c04a');
    // cửa sổ trên tường
    for (const wx of [2, 23]) { R(ctx, wx * T, 4, 3 * T, 22, '#5a6a80'); R(ctx, wx * T + 2, 6, 3 * T - 4, 18, dark ? '#1c2a4a' : '#bfe3ff'); R(ctx, wx * T + 23, 6, 2, 18, '#5a6a80'); }
    for (let y = 0; y < M.H; y++) for (let x = 0; x < M.W; x++) {
      const ch = M.ROWS[y][x], px = x * T, py = y * T;
      if (ch === 'D' || ch === 'T') { R(ctx, px, py + 2, T, 11, dark ? '#7a5234' : '#9c6b42'); R(ctx, px, py + 2, T, 2, dark ? '#946546' : '#b9845a'); R(ctx, px, py + 13, T, 3, dark ? '#4d3220' : '#6f4a2f'); }
      if (ch === 'T') { R(ctx, px + 3, py + 4, 10, 6, '#555'); R(ctx, px + 4, py + 5, 8, 4, '#777'); }
      if (ch === 'c') { R(ctx, px + 3, py + 6, 10, 7, '#2a2a33'); R(ctx, px + 4, py + 7, 8, 5, '#3d3d4a'); R(ctx, px + 7, py + 13, 2, 2, '#222'); R(ctx, px + 4, py + 15, 8, 1, '#222'); }
      if (ch === 'h') { R(ctx, px + 3, py + 5, 10, 8, '#8b5a2b'); R(ctx, px + 4, py + 6, 8, 5, '#c58b4c'); }
      if (ch === 'O') { R(ctx, px + 1, py + 3, 14, 9, '#e8e1d0'); R(ctx, px + 2, py + 4, 12, 7, '#f7f2e6'); R(ctx, px + 7, py + 12, 2, 4, '#777'); }
      if (ch === 'B') { R(ctx, px, py, T, 14, '#e9eef2'); R(ctx, px, py, T, 1, '#888'); R(ctx, px, py + 13, T, 2, '#888'); }
      if (ch === 'K') { R(ctx, px, py - 6, T, T + 6, '#6b4428'); for (let s = 0; s < 3; s++) { const sy = py - 4 + s * 7; for (let b = 0; b < 4; b++) R(ctx, px + 2 + b * 3, sy, 2, 5, ['#c33', '#36c', '#3a3', '#cc3', '#939'][(x + y + s + b) % 5]); } }
      if (ch === 'S') { R(ctx, px, py - 10, T, T + 10, '#2b2f3a'); R(ctx, px + 1, py - 9, T - 2, T + 8, '#3a3f4d'); for (let s = 0; s < 4; s++) R(ctx, px + 2, py - 7 + s * 5, T - 4, 3, '#22252e'); }
      if (ch === 'M') { R(ctx, px + 2, py - 4, 12, 18, '#555b66'); R(ctx, px + 4, py - 2, 8, 5, '#222'); R(ctx, px + 6, py + 6, 4, 4, '#ddd'); R(ctx, px + 2, py + 12, 12, 2, '#333'); }
      if (ch === 'P') { R(ctx, px + 4, py + 9, 8, 7, '#b5653a'); R(ctx, px + 2, py - 2, 12, 12, '#3f8f4a'); R(ctx, px + 5, py - 6, 6, 6, '#57b062'); R(ctx, px + 3, py + 1, 3, 3, '#2d6e37'); }
      if (ch === 'X') { R(ctx, px + 1, py + 3, 14, 12, '#b5793a'); R(ctx, px + 1, py + 8, 14, 2, '#8a5a2a'); R(ctx, px + 7, py + 3, 2, 12, '#8a5a2a'); }
    }
    // khung kanban
    const K = M.KANBAN;
    R(ctx, K.x - 2, K.y - 1, K.w + 4, K.h + 3, '#6b4a2a'); R(ctx, K.x, K.y, K.w, K.h, '#f1ead6');
    const cw = K.w / 4, cols = ['#e86a6a', '#f0a040', '#5aa0e0', '#5ac07a'];
    for (let i = 0; i < 4; i++) { R(ctx, K.x + i * cw + 1, K.y + 1, cw - 2, 4, cols[i]); if (i) R(ctx, K.x + i * cw, K.y, 1, K.h, '#cbbf9f'); }
    // khung đồng hồ
    const C = M.CLOCK;
    ctx.fillStyle = '#333'; ctx.beginPath(); ctx.arc(C.x, C.y, C.r + 1, 0, 7); ctx.fill();
    ctx.fillStyle = '#fafafa'; ctx.beginPath(); ctx.arc(C.x, C.y, C.r, 0, 7); ctx.fill();
  }
  // màn hình trên bàn (gọi mỗi khung)
  function drawMonitor(ctx, px, py, on, t, kind) {
    const glow = on ? (Math.sin(t * 6) > 0.7 ? '#bfe8ff' : '#8fd0ff') : '#2a3140';
    const wide = kind === 'wide', dual = kind === 'dual';
    if (dual) { for (const dx of [-7, 7]) { R(ctx, px + dx - 6, py - 9, 12, 9, '#1a1d24'); R(ctx, px + dx - 5, py - 8, 10, 6, glow); } R(ctx, px - 1, py, 2, 2, '#1a1d24'); }
    else { const w = wide ? 18 : 13; R(ctx, px - w / 2, py - 10, w, 10, '#1a1d24'); R(ctx, px - w / 2 + 1, py - 9, w - 2, 7, glow); R(ctx, px - 1, py, 3, 2, '#1a1d24'); }
    if (on) { for (let i = 0; i < 3; i++) if (Math.sin(t * 9 + i * 2) > 0) R(ctx, px - 4 + i * 3, py - 7 + i * 2, 2, 1, '#2a4a6a'); }
  }
  function drawClock(ctx, C, date) {
    const h = date.getHours() % 12, m = date.getMinutes(), s = date.getSeconds();
    const hand = (ang, len, c, w) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(C.x, C.y); ctx.lineTo(C.x + Math.sin(ang) * len, C.y - Math.cos(ang) * len); ctx.stroke(); };
    ctx.fillStyle = '#fafafa'; ctx.beginPath(); ctx.arc(C.x, C.y, C.r - 0.5, 0, 7); ctx.fill();
    for (let i = 0; i < 12; i += 3) R(ctx, Math.round(C.x + Math.sin(i / 6 * Math.PI) * (C.r - 2)) - 0.5, Math.round(C.y - Math.cos(i / 6 * Math.PI) * (C.r - 2)) - 0.5, 1, 1, '#555');
    hand((h + m / 60) / 12 * 2 * Math.PI, C.r * 0.5, '#222', 1.5); hand(m / 60 * 2 * Math.PI, C.r * 0.8, '#222', 1); hand(s / 60 * 2 * Math.PI, C.r * 0.85, '#d22', 0.5);
  }
  function drawServerLights(ctx, px, py, light, t) {
    const blink = Math.sin(t * 10) > 0;
    const cols = { green: ['#3ddc84', '#3ddc84', '#3ddc84'], yellow: [blink ? '#ffd21f' : '#6a5a10', '#3ddc84', blink ? '#6a5a10' : '#ffd21f'], red: ['#ff4040', blink ? '#ff4040' : '#601010', '#ff4040'] }[light];
    for (let rack = 0; rack < 3; rack++) for (let i = 0; i < 3; i++) R(ctx, px + rack * 16 + 4 + i * 3, py - 8 + (rack % 2) * 5, 2, 2, cols[i]);
  }
  G.Sprites = { sprite, drawBackground, drawMonitor, drawClock, drawServerLights, SW, SH, PAL, R, template };
})(typeof window !== 'undefined' ? (window.IZI = window.IZI || {}) : (globalThis.IZI = globalThis.IZI || {}));
