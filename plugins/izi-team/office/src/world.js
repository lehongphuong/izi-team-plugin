// world.js — lưới va chạm, A*, giữ chỗ ô để nhân vật không xuyên nhau.
(function (G) {
  const M = G.MAP;
  function World() { this.occ = new Map(); }   // "x,y" → id đang đứng/giữ chỗ
  World.prototype.key = (x, y) => x + ',' + y;
  World.prototype.free = function (x, y, id) { const o = this.occ.get(x + ',' + y); return !o || o === id; };
  World.prototype.claim = function (x, y, id) { this.occ.set(x + ',' + y, id); };
  World.prototype.release = function (x, y, id) { const k = x + ',' + y; if (this.occ.get(k) === id) this.occ.delete(k); };
  // A* 4 hướng. avoid: true → coi ô có người khác là vật cản (dùng khi bị chặn để tìm đường vòng)
  World.prototype.path = function (sx, sy, tx, ty, id, avoid) {
    if (sx === tx && sy === ty) return [];
    if (!M.walkable(tx, ty)) return null;
    const W = M.W, idx = (x, y) => y * W + x;
    const g = new Map(), came = new Map(), open = [[Math.abs(tx - sx) + Math.abs(ty - sy), 0, sx, sy]];
    g.set(idx(sx, sy), 0);
    const closed = new Set();
    let n = 0;
    while (open.length && n++ < 2000) {
      let bi = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
      const [, gc, x, y] = open.splice(bi, 1)[0];
      const k = idx(x, y);
      if (closed.has(k)) continue; closed.add(k);
      if (x === tx && y === ty) {
        const out = []; let c = k;
        while (c !== idx(sx, sy)) { out.push([c % W, (c / W) | 0]); c = came.get(c); }
        return out.reverse();
      }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (!M.walkable(nx, ny)) continue;
        // ghế làm việc của vai khác: tránh đi qua (trừ khi là đích)
        if (avoid && !(nx === tx && ny === ty) && !this.free(nx, ny, id)) continue;
        const nk = idx(nx, ny), ng = gc + 1 + (M.ROWS[ny][nx] === 'c' ? 2 : 0);
        if (!g.has(nk) || ng < g.get(nk)) { g.set(nk, ng); came.set(nk, k); open.push([ng + Math.abs(tx - nx) + Math.abs(ty - ny), ng, nx, ny]); }
      }
    }
    return null;
  };
  // ô trống gần nhất quanh (x,y) (kể cả chính nó) cho id
  World.prototype.nearFree = function (x, y, id) {
    for (let r = 0; r < 4; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.abs(dx) + Math.abs(dy) !== r) continue;
      const nx = x + dx, ny = y + dy;
      if (M.walkable(nx, ny) && M.ROWS[ny][nx] !== 'c' && this.free(nx, ny, id)) return [nx, ny];
    }
    return [x, y];
  };
  G.World = World;
})(typeof window !== 'undefined' ? (window.IZI = window.IZI || {}) : (globalThis.IZI = globalThis.IZI || {}));
