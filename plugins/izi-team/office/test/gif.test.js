// Kiểm tra bộ mã hoá GIF: giải mã lại (decoder LZW tối giản) và so khớp chỉ số điểm ảnh.
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { console }; ctx.globalThis = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'gif.js'), 'utf8'), ctx);
function decode(bytes) {
  let p = 13 + 768; const frames = [];
  while (bytes[p] !== 0x3b) {
    if (bytes[p] === 0x21) { p += 2; while (bytes[p]) p += bytes[p] + 1; p++; continue; }
    const fx = bytes[p + 1] | bytes[p + 2] << 8, fy = bytes[p + 3] | bytes[p + 4] << 8;
    const w = bytes[p + 5] | bytes[p + 6] << 8, h = bytes[p + 7] | bytes[p + 8] << 8; p += 10;
    const min = bytes[p++]; const data = [];
    while (bytes[p]) { for (let i = 1; i <= bytes[p]; i++) data.push(bytes[p + i]); p += bytes[p] + 1; } p++;
    let pos = 0, size = min + 1, dict = [], out = [], prev = null;
    const read = () => { let c = 0; for (let i = 0; i < size; i++, pos++) c |= ((data[pos >> 3] >> (pos & 7)) & 1) << i; return c; };
    const reset = () => { dict = []; for (let i = 0; i < 256; i++) dict[i] = [i]; dict[256] = dict[257] = null; size = 9; };
    reset();
    for (;;) {
      const c = read();
      if (c === 256) { reset(); prev = null; continue; }
      if (c === 257) break;
      let e = c < dict.length ? dict[c] : prev.concat(prev[0]);
      out.push(...e);
      if (prev) { dict.push(prev.concat(e[0])); if (dict.length >= (1 << size) && size < 12) size++; }
      prev = e;
    }
    frames.push({ fx, fy, w, h, idx: out });
  }
  return frames;
}
let bad = 0;
for (const [w, h, kind] of [[40, 30, 'rand'], [480, 272, 'flat'], [200, 150, 'rand'], [960, 544, 'pixel']]) {
  const idx = new Uint8Array(w * h);
  for (let i = 0; i < idx.length; i++) idx[i] = kind === 'rand' ? (Math.random() * 216) | 0 : kind === 'flat' ? 17 : ((i % w) >> 4 + ((i / w) | 0) >> 4) % 40;
  const idx2 = idx.slice(); for (let i = 0; i < 50; i++) idx2[(Math.random() * idx2.length) | 0] = (Math.random() * 200) | 0;
  const g = ctx.IZI.Gif.encode(w, h, [{ idx, delay: 20 }, { idx: idx2, delay: 20 }]);
  const d = decode(g);
  // dựng lại khung 2 từ khung 1 + vùng con (255 = trong suốt)
  const full = d[0].idx.slice(), f2 = d[1];
  for (let y = 0; y < f2.h; y++) for (let x = 0; x < f2.w; x++) { const v = f2.idx[y * f2.w + x]; if (v !== 255) full[(y + f2.fy) * w + x + f2.fx] = v; }
  const ok = d.length === 2 && d[0].idx.every((v, i) => v === idx[i]) && full.every((v, i) => v === idx2[i]);
  if (!ok) bad++;
  console.log(kind, w + 'x' + h, ok ? 'OK' : 'SAI', g.length + ' byte');
}
process.exit(bad ? 1 : 0);
