// sprites.js — nhân vật 16×24 từ một template pixel chung + bảng màu/phụ kiện theo vai; đồ đạc, ánh sáng, cửa sổ vẽ bằng code.
(function (G) {
  const SW = 16, SH = 24;
  // Ký hiệu template: . trong suốt · k viền · h tóc · H tóc sáng · s da · S da tối · e mắt · m miệng · c áo · C bóng áo/tay áo · w cổ áo · p quần · b giày
  const HEAD_FRONT = [
    '................', '................',
    '....kkkkkkkk....', '...khHHhhhhhk...', '...khhhhhhhhk...', '...khsssssshk...',
    '...ksessssesk...', '...kSssssssSk...', '....kssmmssk....', '.....kSSSSk.....',
  ];
  const HEAD_BACK = [
    '................', '................',
    '....kkkkkkkk....', '...khHHhhhhhk...', '...khHhhhhhhk...', '...khhhhhhhhk...',
    '...khhhhhhhhk...', '...khhhhhhhhk...', '....khhhhhhk....', '.....kSSSSk.....',
  ];
  const HEAD_SIDE = [
    '................', '................',
    '.....kkkkkk.....', '....khHHhhhk....', '...khhhhhhhhk...', '...khhhhsssk....',
    '...khhhssesk....', '...khhSssssk....', '....khsssmk.....', '.....kSSk.......',
  ];
  const BODY_FRONT = ['....kcwwwwck....', '...kcccccccck...', '..kCccccccccCCk.'.replace('ccccccccc', 'cccccccc'), '..kCccccccccCCk.'.replace('ccccccccc', 'cccccccc'), '..kCccccccccCCk.'.replace('ccccccccc', 'cccccccc'), '..kscccccccccsk.'];
  const BODY_BACK = ['....kcccccck....', '...kcccccccck...', '..kCcccccccccCk.', '..kCcccccccccCk.', '..kCCcccccccCCk.', '..kscccccccccsk.'];
  const BODY_SIDE = ['....kcccck......', '....kcccccck....', '....kcCCccCk....', '....kcCCccCk....', '....kcCCccCk....', '....kcssccCk....'];
  function legsFront(liftL, liftR) {
    const rows = [];
    for (let y = 16; y <= 22; y++) {
      const row = '................'.split('');
      const put = (x0, lift) => {
        const end = 22 - lift;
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
    const R = [];
    for (let y = 16; y <= 22; y++) {
      const row = '................'.split('');
      if (y <= 17 || f === 0 || f === 2) {
        for (let x = 4; x <= 11; x++) row[x] = (x === 4 || x === 11) ? 'k' : (y >= 21 ? (y === 22 ? 'k' : 'b') : 'p');
      } else {
        const a = f === 1 ? 2 : 6, b = f === 1 ? 7 : 3;
        for (const x0 of [a, b]) { row[x0] = 'k'; row[x0 + 4] = 'k'; for (let x = x0 + 1; x < x0 + 4; x++) row[x] = y === 22 ? 'k' : (y === 21 ? 'b' : 'p'); }
      }
      R.push(row.join(''));
    }
    R.push('................');
    return R;
  }
  function template(dir, frame, pose, blink) {
    let head, body, legs;
    const side = dir === 'left' || dir === 'right';
    if (dir === 'down') { head = HEAD_FRONT; body = BODY_FRONT; }
    else if (dir === 'up') { head = HEAD_BACK; body = BODY_BACK; }
    else { head = HEAD_SIDE; body = BODY_SIDE; }
    if (blink) head = head.map(r => r.replace(/e/g, 'S'));
    if (pose === 'walk') legs = side ? legsSide(frame) : legsFront(frame === 1 ? 1 : 0, frame === 3 ? 1 : 0);
    else legs = side ? legsSide(0) : legsFront(0, 0);
    let rows = head.concat(body, legs);
    if (pose === 'walk' && (frame === 1 || frame === 3)) rows = ['................'].concat(rows.slice(0, 23));   // nhún khi bước
    if (pose === 'sit' || pose === 'type' || pose === 'sleep') {
      rows = rows.map((r, y) => (y >= 18 ? '................' : r));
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
    'pm':        { c: '#2a4a8a', C: '#1b3166', w: '#eef2f8', p: '#2b2d3a', h: '#2b1d14', s: SKIN[0], b: '#141414' },
    'ba':        { c: '#9a6532', C: '#764a22', w: '#efe0c6', p: '#3b3a48', h: '#4a2f1b', s: SKIN[3], b: '#2a1a10' },
    'qa-mobile': { c: '#22bfb1', C: '#178f85', w: '#dcfffa', p: '#2f3b52', h: '#151515', s: SKIN[1], b: '#202020' },
    'qa-web':    { c: '#8a55d1', C: '#653ca3', w: '#ebe0ff', p: '#2d2d3d', h: '#6b3e1f', s: SKIN[4], b: '#202020' },
    'qa-e2e':    { c: '#8f96a3', C: '#6c7380', w: '#e8eaee', p: '#33384a', h: '#9a6a2a', s: SKIN[2], b: '#202020' },
    'designer':  { c: '#e0457b', C: '#b2305e', w: '#ffe1ec', p: '#2f2b3d', h: '#2a1a2e', s: SKIN[3], b: '#1a1a1a' },
    'dev':       { c: '#3fa34a', C: '#2c7a35', w: '#3fa34a', p: '#2a3548', h: '#1d1d1d', s: SKIN[0], b: '#ececec' },
    'reviewer':  { c: '#8a2232', C: '#621724', w: '#f3e3e3', p: '#2a2a2a', h: '#d0d0d0', s: SKIN[3], b: '#151515' },
    'devops':    { c: '#e8832a', C: '#b65f15', w: '#ffdcb6', p: '#3a4a6a', h: '#3a2410', s: SKIN[2], b: '#3a2a10' },
    'release':   { c: '#efcb4a', C: '#c3a030', w: '#fff6c8', p: '#3a3a52', h: '#b8461f', s: SKIN[1], b: '#202020' },
    'store-review': { c: '#2f7fd1', C: '#1f5fa3', w: '#dcecff', p: '#2b3448', h: '#2a1d14', s: SKIN[4], b: '#181818' },
    'demo-data': { c: '#9bc53d', C: '#76992a', w: '#f0ffd6', p: '#3a3a4a', h: '#7a4a22', s: SKIN[0], b: '#202020' },
    'guest':     { c: '#9aa3b5', C: '#7c8598', w: '#dfe3ea', p: '#5a6274', h: '#6a6a6a', s: '#d9d0c4', b: '#444' },
  };
  // nhân vật phụ (dev#2, qa-mobile#2…): cùng đồng phục vai, khác tóc/da để nhìn ra là người khác
  const HAIR = ['#5a3a1a', '#151515', '#8a4b22', '#c9a15a', '#3a2a4a', '#6b6b6b'];
  function palOf(role) {
    if (PAL[role]) return PAL[role];
    const [b, n] = String(role).split('#'), p = PAL[b] || PAL.guest, k = +n || 1;
    return Object.assign({}, p, { h: HAIR[(k + b.length) % HAIR.length], s: SKIN[(SKIN.indexOf(p.s) + k) % SKIN.length] });
  }
  const OUT = '#2a1f2e';
  const cache = new Map();
  function hex(c) { const n = parseInt(c.slice(1), 16); return c.length === 4 ? [((n >> 8) & 15) * 17, ((n >> 4) & 15) * 17, (n & 15) * 17] : [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function shade(c, f) { const [r, g, b] = hex(c); const k = (v) => Math.max(0, Math.min(255, Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)))); return 'rgb(' + k(r) + ',' + k(g) + ',' + k(b) + ')'; }
  function sprite(role, dir, frame, pose, blink) {
    const key = role + '|' + dir + '|' + frame + '|' + pose + '|' + (blink ? 1 : 0);
    let cv = cache.get(key);
    if (cv) return cv;
    const rows = template(dir, frame, pose, blink);
    const pal = palOf(role);
    cv = document.createElement('canvas'); cv.width = SW; cv.height = SH;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(SW, SH);
    const map = { k: OUT, h: pal.h, H: shade(pal.h, 0.35), s: pal.s, S: shade(pal.s, -0.18), e: '#1a1020', m: '#a0524a', c: pal.c, C: pal.C, w: pal.w, p: pal.p, b: pal.b };
    const rgb = {}; for (const k in map) rgb[k] = /^rgb/.test(map[k]) ? map[k].match(/\d+/g).map(Number) : hex(map[k]);
    for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) {
      const ch = rows[y][x]; if (ch === '.' || !rgb[ch]) continue;
      const [r, g, b] = rgb[ch]; const i = (y * SW + x) * 4;
      img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = role === 'guest' ? 150 : 255;
    }
    ctx.putImageData(img, 0, 0);
    accessory(ctx, String(role).split('#')[0], dir, pose);
    cache.set(key, cv);
    return cv;
  }
  function accessory(ctx, role, dir, pose) {
    const P = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(dir === 'left' ? SW - x - w : x, y, w, h); };
    const off = pose === 'sleep' ? 3 : (pose === 'kneel' ? 4 : 0);
    const front = dir === 'down', side = dir === 'left' || dir === 'right', back = dir === 'up';
    const y = (v) => v + off;
    if (role === 'ba' && front) { P(4, y(6), 3, 1, '#222'); P(9, y(6), 3, 1, '#222'); P(7, y(6), 2, 1, '#222'); }
    if (role === 'ba' && side) { P(8, y(6), 4, 1, '#222'); }
    if (role === 'reviewer' && front) { P(4, y(5), 3, 3, '#222'); P(9, y(5), 3, 3, '#222'); P(5, y(6), 1, 1, '#cde'); P(10, y(6), 1, 1, '#cde'); }
    if (role === 'reviewer' && side) { P(9, y(5), 3, 3, '#222'); P(10, y(6), 1, 1, '#cde'); }
    if (role === 'dev') {
      if (front || back) { P(3, y(2), 10, 1, '#222'); P(2, y(5), 2, 3, '#e04040'); P(12, y(5), 2, 3, '#e04040'); }
      else { P(5, y(2), 6, 1, '#222'); P(6, y(5), 3, 3, '#e04040'); }
    }
    if (role === 'devops') {
      const c = '#ffd21f', d = '#c9a10e';
      if (side) { P(3, y(1), 10, 3, c); P(3, y(4), 11, 1, d); } else { P(3, y(1), 10, 3, c); P(2, y(4), 12, 1, d); P(7, y(1), 2, 3, '#fff27a'); }
    }
    if (role === 'pm' && front) { P(7, y(10), 2, 4, '#d02a2a'); }
    if (role === 'designer') { P(side ? 4 : 3, y(0), side ? 8 : 10, 2, '#2b2b3a'); P(side ? 10 : 11, y(0), 2, 1, '#2b2b3a'); } // mũ nồi
    if (role === 'release' && !back) { P(side ? 5 : 4, y(1), side ? 7 : 8, 2, '#d23b3b'); P(side ? 11 : 11, y(3), 3, 1, '#d23b3b'); } // mũ lưỡi trai
    if (pose === 'stand' || pose === 'walk' || pose === 'clap') {
      if (role === 'designer' && !back) { P(side ? 10 : 11, y(13), 5, 4, '#f3e2c0'); P(side ? 11 : 12, y(14), 1, 1, '#e33'); P(side ? 13 : 14, y(14), 1, 1, '#36f'); P(side ? 12 : 13, y(15), 1, 1, '#3c3'); } // bảng màu
      if (role === 'qa-mobile' && !back) { P(side ? 10 : 12, y(13), 3, 5, '#111'); P(side ? 11 : 13, y(14), 1, 3, '#5ff'); }
      if (role === 'qa-e2e' && !back) { P(side ? 11 : 12, y(12), 3, 3, '#c90'); P(side ? 12 : 13, y(13), 1, 1, '#bdf'); P(side ? 12 : 13, y(15), 1, 3, '#642'); }
      if (role === 'store-review' && !back) { P(side ? 10 : 11, y(12), 4, 6, '#f4f4f4'); P(side ? 11 : 12, y(13), 2, 1, '#2f7fd1'); P(side ? 11 : 12, y(15), 2, 1, '#3c3'); P(side ? 11 : 12, y(16), 2, 1, '#3c3'); } // bảng kiểm
      if (role === 'demo-data' && !back) { P(side ? 10 : 11, y(13), 5, 4, '#c98a3a'); P(side ? 11 : 12, y(12), 1, 1, '#e33'); P(side ? 13 : 14, y(12), 1, 1, '#fc3'); } // giỏ dữ liệu
      if (role === 'pm' && !back) { P(side ? 10 : 11, y(12), 4, 6, '#a06a2a'); P(side ? 11 : 12, y(13), 2, 4, '#fff'); }
    }
  }

  // ---------- tiện ích vẽ ----------
  function R(ctx, x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); }
  function hash(x, y) { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
  // font pixel 3×5 cho nhãn khu vực / Kanban
  const FONT = {
    A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100',
    G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111',
    M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100', Q: '010101101110011', R: '110101110101101',
    S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101',
    Y: '101101010010010', Z: '111001010100111', ' ': '000000000000000',
  };
  function text(ctx, s, x, y, c) {
    ctx.fillStyle = c;
    for (const ch of s.toUpperCase()) { const g = FONT[ch] || FONT[' ']; for (let i = 0; i < 15; i++) if (g[i] === '1') ctx.fillRect(x + (i % 3), y + ((i / 3) | 0), 1, 1); x += 4; }
  }

  // ---------- nền tĩnh ----------
  function drawBackground(ctx, M, theme) {
    const T = M.TILE, dark = theme === 'dark', W = M.W * T, H = M.H * T;
    // sàn gỗ: ván ngang 4 px, mối nối so le, vân gỗ
    const woodA = dark ? [74, 58, 52] : [196, 154, 108], woodB = dark ? [66, 51, 46] : [184, 142, 98];
    for (let y = 2 * T; y < 16 * T; y += 4) {
      const row = y / 4, seam = (row * 7) % 16;
      for (let x = 0; x < W + 16; x += 16) {
        const v = hash(x + seam, row), base = v > 0.5 ? woodA : woodB, j = (v - 0.5) * 14;
        R(ctx, x - seam, y, 16, 4, 'rgb(' + (base[0] + j | 0) + ',' + (base[1] + j | 0) + ',' + (base[2] + j | 0) + ')');
        R(ctx, x - seam, y, 1, 4, 'rgba(0,0,0,.18)');
        if (v > 0.7) R(ctx, x - seam + 4 + (v * 8 | 0), y + 1, 3, 1, 'rgba(0,0,0,.08)');
      }
      R(ctx, 0, y + 3, W, 1, 'rgba(0,0,0,.10)');
    }
    // khu vực: thảm / gạch / sàn kim loại
    for (const Z of M.ZONES) {
      const x = Z.x * T, y = Z.y * T, w = Z.w * T, h = Z.h * T;
      const c = dark ? shade(Z.c, -0.45) : Z.c, c2 = dark ? shade(Z.c2, -0.45) : Z.c2;
      if (Z.kind === 'carpet') {
        R(ctx, x + 2, y + 2, w - 4, h - 4, c);
        for (let yy = y + 4; yy < y + h - 4; yy += 4) for (let xx = x + 4 + ((yy / 4) % 2) * 2; xx < x + w - 4; xx += 4) R(ctx, xx, yy, 1, 1, c2);
        ctx.strokeStyle = shade(Z.c, dark ? -0.6 : -0.25); ctx.lineWidth = 1; ctx.strokeRect(x + 2.5, y + 2.5, w - 5, h - 5);
      } else if (Z.kind === 'rug') {
        R(ctx, x + 2, y + 2, w - 4, h - 4, c); ctx.strokeStyle = c2; ctx.strokeRect(x + 4.5, y + 4.5, w - 9, h - 9);
        for (let xx = x + 8; xx < x + w - 8; xx += 6) R(ctx, xx, y + 8, 2, 2, c2), R(ctx, xx + 3, y + h - 10, 2, 2, c2);
        for (let xx = x + 2; xx < x + w - 2; xx += 2) R(ctx, xx, y + 1, 1, 1, c2), R(ctx, xx, y + h - 2, 1, 1, c2);
      } else if (Z.kind === 'metal') {
        for (let yy = y; yy < y + h; yy += 8) for (let xx = x; xx < x + w; xx += 8) { R(ctx, xx, yy, 8, 8, (xx / 8 + yy / 8) % 2 ? c : c2); R(ctx, xx, yy, 8, 1, 'rgba(255,255,255,.12)'); R(ctx, xx + 1, yy + 1, 1, 1, 'rgba(0,0,0,.25)'); R(ctx, xx + 6, yy + 6, 1, 1, 'rgba(0,0,0,.25)'); }
      } else if (Z.kind === 'tiles') {
        for (let yy = y; yy < y + h; yy += 8) for (let xx = x; xx < x + w; xx += 8) { R(ctx, xx, yy, 8, 8, (xx / 8 + yy / 8) % 2 ? c : c2); R(ctx, xx, yy, 8, 1, 'rgba(0,0,0,.06)'); }
      }
      if (Z.label) text(ctx, Z.label, Z.lx * T, Z.ly * T, dark ? 'rgba(255,255,255,.22)' : 'rgba(255,255,255,.55)');
    }
    // tường trên: giấy dán tường sọc + ốp gỗ + chỉ chân tường
    const wall = dark ? '#3c4566' : '#a9bcd3', wall2 = dark ? '#36405f' : '#9fb3cb', pan = dark ? '#4d3a2c' : '#8a6040', pan2 = dark ? '#5c4534' : '#9d6f4a';
    for (let x = 0; x < W; x += 6) R(ctx, x, 0, 6, 22, (x / 6) % 2 ? wall : wall2);
    R(ctx, 0, 0, W, 2, dark ? '#262c42' : '#e8eef6');
    R(ctx, 0, 22, W, 8, pan); for (let x = 0; x < W; x += 12) R(ctx, x, 23, 11, 6, pan2);
    R(ctx, 0, 22, W, 1, dark ? '#6b5240' : '#b98a5e'); R(ctx, 0, 30, W, 2, dark ? '#20232f' : '#5a3d28');
    // bóng tường đổ xuống sàn
    const g = ctx.createLinearGradient(0, 32, 0, 40); g.addColorStop(0, 'rgba(0,0,0,.28)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 32, W, 8);
    // tường dưới + cửa
    R(ctx, 0, 16 * T, W, T, dark ? '#2a3048' : '#7d90a8'); R(ctx, 0, 16 * T, W, 3, dark ? '#4a5372' : '#c4d2e2');
    R(ctx, 14 * T - 2, 16 * T, 2 * T + 4, T, dark ? '#3b2a1c' : '#5a3d24');
    R(ctx, 14 * T, 16 * T + 2, 2 * T, T - 2, dark ? '#6a4a2e' : '#a8743f'); R(ctx, 15 * T - 1, 16 * T + 2, 2, T - 2, '#3a2414');
    for (const dx of [6, 22]) R(ctx, 14 * T + dx, 16 * T + 4, 4, 8, 'rgba(0,0,0,.15)');
    R(ctx, 14 * T + 11, 16 * T + 8, 2, 2, '#e5c04a'); R(ctx, 15 * T + 3, 16 * T + 8, 2, 2, '#e5c04a');
    R(ctx, 14 * T + 2, 15 * T + 10, 2 * T - 4, 5, dark ? '#3b4a3b' : '#5d7a5d'); // thảm chùi chân
    // khung cửa sổ (kính vẽ động)
    for (const w of M.WINDOWS) { R(ctx, w.x - 2, w.y - 2, w.w + 4, w.h + 4, dark ? '#d8dde8' : '#f4f6fa'); R(ctx, w.x - 2, w.y + w.h + 1, w.w + 4, 2, '#9aa4b4'); }
    // poster
    R(ctx, 28 * T - 4, 5, 22, 17, '#2b2f3a'); R(ctx, 28 * T - 3, 6, 20, 15, '#f3efe3');
    for (let i = 0; i < 4; i++) R(ctx, 28 * T + i * 4, 18 - (i * 3 + 2), 3, i * 3 + 2, ['#e86a6a', '#f0a040', '#5aa0e0', '#5ac07a'][i]);
    R(ctx, 6 * T, 7, 12, 15, '#2b2f3a'); R(ctx, 6 * T + 1, 8, 10, 13, '#ffd34d'); text(ctx, 'QA', 6 * T + 3, 11, '#2b2f3a');
    // bóng đồ đạc rồi đồ đạc
    const shadowRuns = [];
    for (let y = 0; y < M.H; y++) for (let x = 0; x < M.W; x++) {
      const ch = M.ROWS[y][x];
      if ('DTBKSMFOPX'.indexOf(ch) >= 0) shadowRuns.push([x, y]);
    }
    ctx.fillStyle = 'rgba(0,0,0,.16)';
    for (const [x, y] of shadowRuns) ctx.fillRect(x * T + 2, y * T + 4, T, T - 1);
    // bàn làm việc: gộp các ô D/T liền nhau thành một bàn
    for (let y = 0; y < M.H; y++) {
      let x = 0;
      while (x < M.W) {
        if ('DT'.indexOf(M.ROWS[y][x]) < 0) { x++; continue; }
        let x2 = x; while (x2 + 1 < M.W && 'DT'.indexOf(M.ROWS[y][x2 + 1]) >= 0) x2++;
        desk(ctx, x * T, y * T, (x2 - x + 1) * T, dark, y === 8);
        for (let k = x; k <= x2; k++) if (M.ROWS[y][k] === 'T') tray(ctx, k * T, y * T);
        x = x2 + 1;
      }
    }
    for (let y = 0; y < M.H; y++) for (let x = 0; x < M.W; x++) {
      const ch = M.ROWS[y][x], px = x * T, py = y * T;
      if (ch === 'c') chairSeat(ctx, px, py, M.ROWS[y - 1] && M.ROWS[y - 1][x] === 'D', dark);
      if (ch === 'h') { R(ctx, px + 4, py + 5, 8, 7, '#7a4e26'); R(ctx, px + 5, py + 5, 6, 5, '#c68a4c'); R(ctx, px + 5, py + 12, 1, 3, '#4a2e16'); R(ctx, px + 10, py + 12, 1, 3, '#4a2e16'); }
      if (ch === 'O') { R(ctx, px + 1, py + 3, 14, 9, '#d8d0bf'); R(ctx, px + 2, py + 3, 12, 7, '#f6f1e6'); R(ctx, px + 7, py + 12, 2, 4, '#777'); R(ctx, px + 4, py + 5, 3, 3, '#fff'); R(ctx, px + 5, py + 6, 1, 1, '#6b3b1b'); R(ctx, px + 9, py + 6, 3, 2, '#e8c06a'); }
      if (ch === 'B' && M.ROWS[y][x - 1] !== 'B') whiteboard(ctx, px, py);
      if (ch === 'K' && M.ROWS[y][x - 1] !== 'K' && (M.ROWS[y - 1] || '')[x] !== 'K') bookshelf(ctx, px, py);
      if (ch === 'S' && M.ROWS[y][x - 1] !== 'S' && (M.ROWS[y - 1] || '')[x] !== 'S') servers(ctx, px, py);
      if (ch === 'M' && M.ROWS[y][x - 1] !== 'M') coffeeBar(ctx, px, py);
      if (ch === 'F') fridge(ctx, px, py);
      if (ch === 'P') plant(ctx, px, py, x + y);
      if (ch === 'X') crates(ctx, px, py);
    }
    // Kanban: bảng bần, khung gỗ, tiêu đề cột
    const K = M.KANBAN;
    R(ctx, K.x - 3, K.y - 2, K.w + 6, K.h + 5, '#5a3a1e'); R(ctx, K.x - 2, K.y - 1, K.w + 4, K.h + 3, '#8a5a2e');
    R(ctx, K.x, K.y, K.w, K.h, '#c9a477');
    for (let i = 0; i < 160; i++) R(ctx, K.x + (hash(i, 3) * K.w | 0), K.y + (hash(i, 7) * K.h | 0), 1, 1, '#b48d5f');
    const cw = K.w / 4, cols = ['#e86a6a', '#f0a040', '#5aa0e0', '#5ac07a'], names = ['OPEN', 'FIX', 'TEST', 'DONE'];
    for (let i = 0; i < 4; i++) { R(ctx, K.x + i * cw + 2, K.y + 1, cw - 4, 6, cols[i]); text(ctx, names[i], K.x + i * cw + cw / 2 - names[i].length * 2, K.y + 2, '#fff'); if (i) R(ctx, K.x + i * cw, K.y + 1, 1, K.h - 2, 'rgba(90,58,30,.45)'); }
    // đồng hồ
    const C = M.CLOCK;
    ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.arc(C.x + 1, C.y + 2, C.r + 1, 0, 7); ctx.fill();
    ctx.fillStyle = '#3a3a44'; ctx.beginPath(); ctx.arc(C.x, C.y, C.r + 1.5, 0, 7); ctx.fill();
  }
  function desk(ctx, x, y, w, dark, pm) {
    const top = dark ? '#8a6040' : '#b98654', top2 = dark ? '#9c6e4a' : '#cf9c66', front = dark ? '#5c3e28' : '#7c5233', edge = dark ? '#3d2818' : '#5a3a22';
    R(ctx, x, y + 2, w, 10, top); R(ctx, x, y + 2, w, 1, top2); R(ctx, x, y + 11, w, 1, edge);
    for (let i = 0; i < w; i += 7) R(ctx, x + i + 2, y + 5 + (i % 3), 3, 1, 'rgba(0,0,0,.06)');
    R(ctx, x, y + 12, w, 4, front); R(ctx, x + 1, y + 12, 2, 4, edge); R(ctx, x + w - 3, y + 12, 2, 4, edge);
    for (let i = 8; i < w - 8; i += 16) R(ctx, x + i, y + 13, 4, 1, '#d8c08a');
    if (pm) { R(ctx, x + 2, y + 12, w - 4, 1, '#c9a24a'); }
  }
  function tray(ctx, x, y) { R(ctx, x + 2, y + 3, 12, 7, '#3d3f48'); R(ctx, x + 3, y + 4, 10, 5, '#5a5d68'); R(ctx, x + 4, y + 4, 8, 2, '#f4f4f4'); }
  function chairSeat(ctx, x, y, below, dark) {
    R(ctx, x + 7, y + 12, 2, 2, '#222'); R(ctx, x + 3, y + 14, 10, 1, '#222'); R(ctx, x + 3, y + 13, 1, 2, '#222'); R(ctx, x + 12, y + 13, 1, 2, '#222');
    R(ctx, x + 3, y + 6, 10, 6, dark ? '#2b2d3a' : '#30333f'); R(ctx, x + 4, y + 7, 8, 4, dark ? '#3c4052' : '#474b5c');
    if (!below) { R(ctx, x + 3, y - 1, 10, 7, '#262833'); R(ctx, x + 4, y, 8, 5, '#3c4052'); }   // ghế PM: lưng phía sau
  }
  // lưng ghế phía trước người ngồi (vẽ sau nhân vật quay lưng)
  function chairBack(ctx, x, y) { R(ctx, x + 2, y + 9, 12, 6, '#22242e'); R(ctx, x + 3, y + 10, 10, 4, '#3c4052'); R(ctx, x + 3, y + 10, 10, 1, '#5a5f74'); }
  function whiteboard(ctx, x, y) {
    R(ctx, x - 1, y - 3, 6 * 16 + 2, 18, '#9aa3b0'); R(ctx, x, y - 2, 6 * 16, 15, '#f7f9fb');
    R(ctx, x + 4, y + 12, 6 * 16 - 8, 2, '#7d8592'); R(ctx, x + 10, y + 12, 4, 1, '#d33'); R(ctx, x + 16, y + 12, 4, 1, '#36c');
    R(ctx, x + 2, y - 1, 2, 2, '#e33'); R(ctx, x + 92, y - 1, 2, 2, '#3a3');
  }
  function bookshelf(ctx, x, y) {
    R(ctx, x, y - 8, 32, 40, '#5a381c'); R(ctx, x + 1, y - 7, 30, 38, '#7a4e28');
    for (let s = 0; s < 4; s++) {
      const sy = y - 5 + s * 9;
      R(ctx, x + 1, sy + 7, 30, 2, '#4a2e16');
      let bx = x + 2;
      while (bx < x + 29) { const h = 5 + (hash(bx, s) * 3 | 0), w = 2 + (hash(s, bx) * 2 | 0); R(ctx, bx, sy + 7 - h, w, h, ['#c33', '#36c', '#3a3', '#cc3', '#939', '#e80', '#2aa'][(bx + s * 3) % 7]); R(ctx, bx, sy + 7 - h, w, 1, 'rgba(255,255,255,.25)'); bx += w + (hash(bx, 9) > 0.8 ? 2 : 0); }
    }
    R(ctx, x + 22, y - 12, 5, 4, '#e5c04a'); R(ctx, x + 23, y - 9, 3, 2, '#b5902a'); // cúp
  }
  function servers(ctx, x, y) {
    for (let i = 0; i < 3; i++) {
      const rx = x + i * 16;
      R(ctx, rx, y - 12, 15, 44, '#1c1f27'); R(ctx, rx + 1, y - 11, 13, 42, '#2c313d');
      for (let s = 0; s < 7; s++) { R(ctx, rx + 2, y - 9 + s * 6, 11, 4, '#1f232c'); R(ctx, rx + 3, y - 8 + s * 6, 5, 1, '#3a404f'); }
    }
    R(ctx, x - 2, y + 30, 50, 2, '#11131a'); for (let i = 0; i < 4; i++) R(ctx, x + 4 + i * 11, y + 31, 1, 3, ['#36f', '#f33', '#ff3', '#3f3'][i]);
  }
  function coffeeBar(ctx, x, y) {
    R(ctx, x, y - 2, 32, 18, '#6b4a2c'); R(ctx, x, y - 2, 32, 3, '#e8e0d0'); R(ctx, x + 1, y + 2, 30, 13, '#80583a');
    R(ctx, x + 2, y - 14, 13, 13, '#3a3f4a'); R(ctx, x + 3, y - 13, 11, 4, '#1a1d24'); R(ctx, x + 5, y - 7, 6, 4, '#222'); R(ctx, x + 7, y - 4, 2, 2, '#f4f4f4');
    R(ctx, x + 18, y - 6, 4, 4, '#f4f4f4'); R(ctx, x + 23, y - 6, 4, 4, '#e86a6a'); R(ctx, x + 18, y - 8, 9, 1, '#ddd');
  }
  function fridge(ctx, x, y) { R(ctx, x + 1, y - 14, 14, 30, '#cfd6de'); R(ctx, x + 2, y - 13, 12, 28, '#e9eef3'); R(ctx, x + 2, y - 3, 12, 1, '#b8c0ca'); R(ctx, x + 12, y - 10, 1, 5, '#8a94a0'); R(ctx, x + 12, y, 1, 6, '#8a94a0'); R(ctx, x + 4, y - 11, 3, 3, '#f0a040'); }
  function plant(ctx, x, y, s) {
    R(ctx, x + 4, y + 9, 8, 7, '#b5653a'); R(ctx, x + 4, y + 9, 8, 2, '#d07a48');
    const leaves = [[2, -2, 5, 6], [8, -5, 5, 7], [5, -9, 6, 7], [1, 3, 5, 5], [10, 1, 5, 5]];
    for (const [lx, ly, w, h] of leaves) { R(ctx, x + lx, y + ly, w, h, '#3f8f4a'); R(ctx, x + lx + 1, y + ly, w - 2, 2, '#62b46c'); }
  }
  function crates(ctx, x, y) {
    R(ctx, x + 1, y + 3, 14, 12, '#b5793a'); R(ctx, x + 1, y + 3, 14, 1, '#d39553'); R(ctx, x + 1, y + 8, 14, 2, '#c9a16a'); R(ctx, x + 7, y + 3, 2, 12, '#8a5a2a');
    R(ctx, x + 3, y - 4, 10, 8, '#c08544'); R(ctx, x + 3, y - 4, 10, 1, '#dca262'); R(ctx, x + 7, y - 4, 2, 8, '#8a5a2a');
  }

  // ---------- lớp động ----------
  function skyAt(hour) {
    if (hour >= 7 && hour < 17) return { top: '#5aa8ee', bot: '#bfe3ff', night: 0, sun: true };
    if (hour >= 17 && hour < 19) return { top: '#f08a4b', bot: '#ffd59e', night: 0.35, sun: false };
    if (hour >= 5 && hour < 7) return { top: '#8a7ac8', bot: '#ffc9a3', night: 0.35, sun: false };
    return { top: '#0c1430', bot: '#23335e', night: 0.8, sun: false };
  }
  function drawWindows(ctx, M, t, date) {
    const h = date.getHours() + date.getMinutes() / 60, sky = skyAt(h);
    for (const w of M.WINDOWS) {
      const g = ctx.createLinearGradient(0, w.y, 0, w.y + w.h); g.addColorStop(0, sky.top); g.addColorStop(1, sky.bot);
      ctx.fillStyle = g; ctx.fillRect(w.x, w.y, w.w, w.h);
      ctx.save(); ctx.beginPath(); ctx.rect(w.x, w.y, w.w, w.h); ctx.clip();
      if (sky.night > 0.5) { for (let i = 0; i < 9; i++) if (Math.sin(t * 2 + i * 7) > -0.3) R(ctx, w.x + (hash(i, w.x) * w.w | 0), w.y + (hash(w.x, i) * w.h * 0.7 | 0), 1, 1, '#fff'); R(ctx, w.x + w.w - 12, w.y + 3, 5, 5, '#f4f1c8'); R(ctx, w.x + w.w - 11, w.y + 3, 3, 1, '#fff'); }
      else for (let i = 0; i < 3; i++) { const cx = ((t * (3 + i) + i * 60 + w.x) % (w.w + 40)) + w.x - 20, cy = w.y + 4 + i * 5; ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillRect(cx | 0, cy, 12, 3); ctx.fillRect((cx | 0) + 3, cy - 2, 6, 2); }
      R(ctx, w.x + w.w / 2 - 1, w.y, 2, w.h, '#e7ecf3'); R(ctx, w.x, w.y + 9, w.w, 2, '#e7ecf3');
      R(ctx, w.x + 3, w.y + 2, 2, 6, 'rgba(255,255,255,.35)');
      ctx.restore();
    }
    return sky;
  }
  // tia nắng xuyên cửa sổ xuống sàn (ban ngày)
  function drawSunbeams(ctx, M, sky) {
    if (!sky.sun) return;
    ctx.fillStyle = 'rgba(255,245,200,.09)';
    for (const w of M.WINDOWS) { ctx.beginPath(); ctx.moveTo(w.x, 32); ctx.lineTo(w.x + w.w, 32); ctx.lineTo(w.x + w.w + 40, 110); ctx.lineTo(w.x + 40, 110); ctx.closePath(); ctx.fill(); }
  }
  // màn hình: nội dung theo loại việc đang làm
  function drawMonitor(ctx, px, py, mode, t, kind) {
    const dual = kind === 'dual', wide = kind === 'wide';
    const screens = dual ? [[px - 13, 12], [px + 1, 12]] : [[px - (wide ? 10 : 7), wide ? 20 : 14]];
    for (const [sx, w] of screens) {
      R(ctx, sx, py - 11, w, 10, '#15171d'); R(ctx, sx + w / 2 - 1, py - 1, 2, 2, '#15171d'); R(ctx, sx + w / 2 - 3, py + 1, 6, 1, '#15171d');
      screen(ctx, sx + 1, py - 10, w - 2, 8, mode, t + sx * 0.37);
    }
    // bàn phím + chuột
    R(ctx, px - 6, py + 3, 12, 3, '#d9dce3'); for (let i = 0; i < 5; i++) R(ctx, px - 5 + i * 2, py + 4, 1, 1, '#9aa0ab');
    R(ctx, px + 8, py + 4, 2, 2, '#d9dce3');
  }
  function screen(ctx, x, y, w, h, mode, t) {
    if (mode === 'off') { R(ctx, x, y, w, h, '#232733'); R(ctx, x + 1, y + 1, 2, 1, 'rgba(255,255,255,.12)'); return; }
    if (mode === 'idle') { R(ctx, x, y, w, h, '#101523'); const p = (t * 6) % (w * 2), dx = p < w ? p : 2 * w - p; R(ctx, x + Math.min(w - 2, dx | 0), y + 3 + (Math.sin(t) * 2 | 0), 2, 2, '#5aa0e0'); return; }
    const scroll = (t * 3) | 0;
    if (mode === 'term') { R(ctx, x, y, w, h, '#0b0f14'); for (let i = 0; i < 4; i++) R(ctx, x + 1, y + 1 + i * 2, 2 + (hash(i + scroll, 3) * (w - 4) | 0), 1, i === 3 ? (Math.sin(t * 8) > 0 ? '#7CFC8a' : '#0b0f14') : '#4ad66d'); return; }
    if (mode === 'code') { R(ctx, x, y, w, h, '#1e1e2e'); const cs = ['#c792ea', '#82aaff', '#f78c6c', '#c3e88d']; for (let i = 0; i < 4; i++) { const ind = (hash(i + scroll, 5) * 3 | 0) * 2; R(ctx, x + 1 + ind, y + 1 + i * 2, 2 + (hash(scroll, i) * (w - 5 - ind) | 0), 1, cs[(i + scroll) % 4]); } return; }
    if (mode === 'web') { R(ctx, x, y, w, h, '#f4f6fa'); R(ctx, x, y, w, 2, '#c9ced8'); R(ctx, x + 1, y, 3, 1, '#e86a6a'); R(ctx, x + 2, y + 3, w - 4, 2, '#5aa0e0'); R(ctx, x + 2, y + 6, (w - 4) * (0.4 + 0.3 * Math.sin(t)) | 0, 1, '#9aa0ab'); return; }
    if (mode === 'mobile') { R(ctx, x, y, w, h, '#1a2230'); R(ctx, x + w / 2 - 2, y, 4, h, '#e8f6ff'); R(ctx, x + w / 2 - 2, y + 1, 4, 1, '#22bfb1'); R(ctx, x + w / 2 - 1, y + 3 + (scroll % 3), 2, 1, '#8a55d1'); return; }
    if (mode === 'think') { R(ctx, x, y, w, h, '#1e1e2e'); if (Math.sin(t * 5) > 0) R(ctx, x + 2, y + 2, 1, 3, '#e0e0e0'); return; }
    R(ctx, x, y, w, h, '#2a4a6a');
  }
  function drawClock(ctx, C, date) {
    const h = date.getHours() % 12, m = date.getMinutes(), s = date.getSeconds();
    const hand = (ang, len, c, w) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(C.x, C.y); ctx.lineTo(C.x + Math.sin(ang) * len, C.y - Math.cos(ang) * len); ctx.stroke(); };
    ctx.fillStyle = '#fbfaf5'; ctx.beginPath(); ctx.arc(C.x, C.y, C.r, 0, 7); ctx.fill();
    for (let i = 0; i < 12; i += 3) R(ctx, Math.round(C.x + Math.sin(i / 6 * Math.PI) * (C.r - 2)) - 0.5, Math.round(C.y - Math.cos(i / 6 * Math.PI) * (C.r - 2)) - 0.5, 1, 1, '#555');
    hand((h + m / 60) / 12 * 2 * Math.PI, C.r * 0.5, '#222', 1.5); hand(m / 60 * 2 * Math.PI, C.r * 0.8, '#222', 1); hand(s / 60 * 2 * Math.PI, C.r * 0.85, '#d22', 0.5);
    R(ctx, C.x - 0.5, C.y - 0.5, 1, 1, '#d22');
  }
  function drawServerLights(ctx, px, py, light, t) {
    for (let rack = 0; rack < 3; rack++) for (let s = 0; s < 7; s++) for (let i = 0; i < 2; i++) {
      const on = Math.sin(t * (6 + rack + s) + i * 2 + s) > -0.2;
      let c = on ? '#3ddc84' : '#1d4a30';
      if (light === 'yellow' && (s + rack) % 2 === 0) c = Math.sin(t * 10 + s) > 0 ? '#ffd21f' : '#5a4a10';
      if (light === 'red' && s < 3) c = Math.sin(t * 12) > 0 ? '#ff4040' : '#601010';
      R(ctx, px + rack * 16 + 10 + i * 2, py - 22 + s * 6, 1, 1, c);
    }
  }
  // lớp ánh sáng: tối theo giờ/giao diện + vùng sáng đèn trần
  function lighting(M, night, dark) {
    const T = M.TILE, W = M.W * T, H = M.H * T, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    const base = Math.min(0.62, night * 0.55 + (dark ? 0.18 : 0));
    c.fillStyle = 'rgba(8,12,34,' + base + ')'; c.fillRect(0, 0, W, H);
    c.globalCompositeOperation = 'destination-out';
    for (const [x, y, r] of M.LAMPS) {
      const g = c.createRadialGradient(x * T, y * T, 0, x * T, y * T, r * T);
      g.addColorStop(0, 'rgba(0,0,0,' + (0.85) + ')'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect(0, 0, W, H);
    }
    c.globalCompositeOperation = 'source-over';
    // viền tối nhẹ
    const v = c.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, W * 0.62); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.22)');
    c.fillStyle = v; c.fillRect(0, 0, W, H);
    return cv;
  }
  function glow(ctx, x, y, r, color) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  G.Sprites = { sprite, drawBackground, drawMonitor, drawClock, drawServerLights, drawWindows, drawSunbeams, chairBack, lighting, glow, skyAt, text, SW, SH, PAL, R, template };
})(typeof window !== 'undefined' ? (window.IZI = window.IZI || {}) : (globalThis.IZI = globalThis.IZI || {}));
