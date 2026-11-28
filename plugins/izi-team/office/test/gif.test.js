// Kiểm tra bộ mã hoá GIF: giải mã lại (decoder LZW tối giản) và so khớp chỉ số điểm ảnh.
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { console }; ctx.globalThis = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'gif.js'), 'utf8'), ctx);
function decode(bytes) {
  let p = 13 + 768; const frames = [];
  while (bytes[p] !== 0x3b) {
    if (bytes[p] === 0x21) { p += 2; while (bytes[p]) p += bytes[p] + 1; p++; continue; }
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
    frames.push({ w, h, idx: out });
  }
  return frames;
}
let bad = 0;
for (const [w, h, kind] of [[40, 30, 'rand'], [480, 272, 'flat'], [200, 150, 'rand'], [960, 544, 'pixel']]) {
  const idx = new Uint8Array(w * h);
  for (let i = 0; i < idx.length; i++) idx[i] = kind === 'rand' ? (Math.random() * 216) | 0 : kind === 'flat' ? 17 : ((i % w) >> 4 + ((i / w) | 0) >> 4) % 40;
  const g = ctx.IZI.Gif.encode(w, h, [{ idx, delay: 20 }, { idx, delay: 20 }]);
  const d = decode(g);
  const ok = d.length === 2 && d.every(f => f.idx.length === idx.length && f.idx.every((v, i) => v === idx[i]));
  if (!ok) bad++;
  console.log(kind, w + 'x' + h, ok ? 'OK' : 'SAI', g.length + ' byte');
}
process.exit(bad ? 1 : 0);
