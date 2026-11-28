// gif.js — bộ mã hoá GIF89a thuần JS (bảng màu khối 6×6×6, LZW), không thư viện ngoài.
(function (G) {
  const PAL = new Uint8Array(256 * 3);
  for (let r = 0; r < 6; r++) for (let g = 0; g < 6; g++) for (let b = 0; b < 6; b++) { const i = (r * 36 + g * 6 + b) * 3; PAL[i] = r * 51; PAL[i + 1] = g * 51; PAL[i + 2] = b * 51; }
  const LUT = new Uint8Array(32768);   // màu 15 bit → chỉ số bảng màu
  for (let c = 0; c < 32768; c++) { const r = (c >> 10) & 31, g = (c >> 5) & 31, b = c & 31; LUT[c] = Math.round(r * 5 / 31) * 36 + Math.round(g * 5 / 31) * 6 + Math.round(b * 5 / 31); }
  // bảng màu thích ứng: 40 màu phổ biến nhất của ảnh mẫu (pixel art ít màu) + khối 6×6×6
  function makePalette(rgba) {
    const hist = new Uint32Array(32768);
    for (let j = 0; j < rgba.length; j += 4) hist[((rgba[j] >> 3) << 10) | ((rgba[j + 1] >> 3) << 5) | (rgba[j + 2] >> 3)]++;
    const top = [];
    for (let c = 0; c < 32768; c++) if (hist[c]) top.push(c);
    top.sort((a, b) => hist[b] - hist[a]);
    const pal = new Uint8Array(256 * 3); pal.set(PAL.subarray(0, 216 * 3));
    top.slice(0, 39).forEach((c, k) => { const i = (216 + k) * 3; pal[i] = ((c >> 10) & 31) * 8 + 4; pal[i + 1] = ((c >> 5) & 31) * 8 + 4; pal[i + 2] = (c & 31) * 8 + 4; });
    const n = 216 + Math.min(39, top.length), lut = new Uint8Array(32768);
    for (let c = 0; c < 32768; c++) {
      const r = ((c >> 10) & 31) * 8 + 4, g = ((c >> 5) & 31) * 8 + 4, b = (c & 31) * 8 + 4;
      let best = 0, bd = 1e9;
      for (let k = 0; k < n; k++) { const i = k * 3, dr = pal[i] - r, dg = pal[i + 1] - g, db = pal[i + 2] - b, d = dr * dr * 2 + dg * dg * 3 + db * db; if (d < bd) { bd = d; best = k; if (!d) break; } }
      lut[c] = best;
    }
    return { pal, lut };
  }
  function quantize(rgba, P) {
    const L = P ? P.lut : LUT, n = rgba.length >> 2, out = new Uint8Array(n);
    for (let i = 0, j = 0; i < n; i++, j += 4) out[i] = L[((rgba[j] >> 3) << 10) | ((rgba[j + 1] >> 3) << 5) | (rgba[j + 2] >> 3)];
    return out;
  }
  const TAB = new Int32Array(4096 * 256);
  let GEN = 0;
  function lzw(px, out) {
    let cur = 0, bits = 0, size = 9, next = 258;
    const buf = [];
    const write = (code) => { cur |= code << bits; bits += size; while (bits >= 8) { buf.push(cur & 255); cur >>>= 8; bits -= 8; } };
    GEN = (GEN + 1) & 0xfffff; if (!GEN) { TAB.fill(0); GEN = 1; }
    write(256);
    let prefix = px[0];
    for (let i = 1; i < px.length; i++) {
      const k = px[i], key = prefix * 256 + k, v = TAB[key];
      if ((v >>> 12) === GEN) { prefix = v & 4095; continue; }
      write(prefix);
      if (next < 4096) { TAB[key] = (GEN << 12) | next; next++; if (next > (1 << size) && size < 12) size++; }
      else { write(256); GEN = (GEN + 1) & 0xfffff; if (!GEN) { TAB.fill(0); GEN = 1; } size = 9; next = 258; }
      prefix = k;
    }
    write(prefix); write(257);
    if (bits > 0) buf.push(cur & 255);
    out.push(8);
    for (let i = 0; i < buf.length; i += 255) { const n = Math.min(255, buf.length - i); out.push(n); for (let j = 0; j < n; j++) out.push(buf[i + j]); }
    out.push(0);
  }
  // frames: [{idx: Uint8Array(w*h), delay: centisecond}]
  // Khung sau chỉ mã hoá hình chữ nhật bao vùng thay đổi; điểm không đổi = màu trong suốt 255 (disposal "giữ nguyên").
  const TR = 255;
  function encode(w, h, frames, P) {
    const pal = P ? P.pal : PAL;
    const out = [];
    const str = (s) => { for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i)); };
    const u16 = (v) => { out.push(v & 255, (v >> 8) & 255); };
    str('GIF89a'); u16(w); u16(h); out.push(0xf7, 0, 0);
    for (let i = 0; i < pal.length; i++) out.push(pal[i]);
    out.push(0x21, 0xff, 11); str('NETSCAPE2.0'); out.push(3, 1, 0, 0, 0);   // lặp vô hạn
    let prev = null;
    for (const f of frames) {
      let x0 = 0, y0 = 0, x1 = w - 1, y1 = h - 1, px = f.idx;
      if (prev) {
        x0 = w; y0 = h; x1 = -1; y1 = -1;
        for (let y = 0; y < h; y++) { const o = y * w; for (let x = 0; x < w; x++) if (f.idx[o + x] !== prev[o + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
        if (x1 < 0) { x0 = y0 = x1 = y1 = 0; }
        const cw = x1 - x0 + 1, ch = y1 - y0 + 1; px = new Uint8Array(cw * ch);
        for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const i = (y + y0) * w + x + x0; px[y * cw + x] = f.idx[i] === prev[i] ? TR : f.idx[i]; }
      }
      out.push(0x21, 0xf9, 4, prev ? 0x05 : 0x04); u16(f.delay || 10); out.push(TR, 0);
      out.push(0x2c); u16(x0); u16(y0); u16(x1 - x0 + 1); u16(y1 - y0 + 1); out.push(0);
      lzw(px, out);
      prev = f.idx;
    }
    out.push(0x3b);
    return new Uint8Array(out);
  }
  G.Gif = { quantize, encode, makePalette };
})(typeof window !== 'undefined' ? (window.IZI = window.IZI || {}) : (globalThis.IZI = globalThis.IZI || {}));
