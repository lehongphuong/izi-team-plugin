// map.js — bản đồ văn phòng 30×17 ô, mỗi ô 16 px (logic 480×272).
// Ký hiệu:
//   W tường   . sàn   d cửa ra vào (đi được)   D bàn làm việc   T khay giấy (trên bàn)
//   c ghế làm việc (đi được, là chỗ ngồi)       B bảng trắng PM  K kệ tài liệu
//   S tủ server  M máy cà phê  F tủ lạnh  O bàn tròn pantry  h ghế pantry (đi được)  P cây cảnh  X thùng hàng
// Kanban + đồng hồ treo trên tường (hàng 0–1), vẽ riêng.
(function (G) {
  const ROWS = [
    'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWW', // 0
    'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWW', // 1
    '..............................', // 2
    '.DDD.DDD.DDD.DDDDDD.DDDTDDD...', // 3  QA: mobile 1-3, web 5-7, e2e 9-11, phụ: mobile#2 13-15, web#2 16-18 | dev 20-22, khay 23, reviewer 24-26
    '..c...c...c...c..c...c...c....', // 4  ghế
    '..............................', // 5
    '............BBBBBB............', // 6  bảng trắng sau lưng PM
    '..............c...............', // 7  ghế PM (quay mặt ra phòng)
    '.............DDDD.............', // 8  bàn PM
    '...................DDDDDDDDDD.', // 9  bàn dài DEV 2: dev#2..#5 + reviewer#2 (chỉ có người khi chạy song song)
    'KK.DDD..............c.c.c.c.c.', // 10 kệ tài liệu + bàn BA | ghế DEV 2
    'KK..c...DDD.DDD...............', // 11 bàn designer (studio) | bàn demo-data
    '.........c...c................', // 12 ghế designer | ghế demo-data
    'MM..FP...............DDD.SSS..', // 13 pantry (máy cà phê, tủ lạnh, cây) | bàn devops + tủ server
    '.hOh..DDD.DDD.........c..SSS..', // 14 bàn tròn 2 ghế | bàn store-review | bàn release | ghế devops
    'P......c...c.....X............', // 15 ghế store-review, ghế release, thùng hàng cạnh cửa
    'WWWWWWWWWWWWWWddWWWWWWWWWWWWWW', // 16 cửa ra
  ];
  const W = 30, H = 17, TILE = 16;
  const WALK = new Set(['.', 'c', 'h', 'd']);
  function walkable(x, y) {
    if (x < 0 || y < 0 || x >= W || y >= H) return false;
    return WALK.has(ROWS[y][x]);
  }
  // Mỗi vai: ghế (seat), hướng khi ngồi, chỗ đứng cạnh bàn (visit), vị trí màn hình trên bàn.
  const ROLES = {
    'pm':        { seat: [14, 7],  face: 'down', visit: [14, 9],  visitFace: 'up',   desk: [13, 8, 4], name: 'PM' },
    'ba':        { seat: [4, 11],  face: 'up',   visit: [5, 11],  visitFace: 'left', desk: [3, 10, 3], name: 'BA' },
    'qa-mobile': { seat: [2, 4],   face: 'up',   visit: [3, 4],   visitFace: 'left', desk: [1, 3, 3], name: 'QA Mobile' },
    'qa-web':    { seat: [6, 4],   face: 'up',   visit: [7, 4],   visitFace: 'left', desk: [5, 3, 3], name: 'QA Web' },
    'qa-e2e':    { seat: [10, 4],  face: 'up',   visit: [11, 4],  visitFace: 'left', desk: [9, 3, 3], name: 'QA E2E' },
    'dev':       { seat: [21, 4],  face: 'up',   visit: [22, 4],  visitFace: 'left', desk: [20, 3, 3], name: 'Dev' },
    'reviewer':  { seat: [25, 4],  face: 'up',   visit: [26, 4],  visitFace: 'left', desk: [24, 3, 3], name: 'Reviewer' },
    'devops':    { seat: [22, 14], face: 'up',   visit: [23, 14], visitFace: 'left', desk: [21, 13, 3], name: 'DevOps' },
    'release':   { seat: [11, 15], face: 'up',   visit: [12, 15], visitFace: 'left', desk: [10, 14, 3], name: 'Release' },
    'qa-mobile#2': { seat: [14, 4], face: 'up', visit: [15, 4], visitFace: 'left', desk: [13, 3, 3], name: 'QA Mobile 2' },
    'qa-web#2':    { seat: [17, 4], face: 'up', visit: [18, 4], visitFace: 'left', desk: [16, 3, 3], name: 'QA Web 2' },
    'dev#2':       { seat: [20, 10], face: 'up', visit: [21, 11], visitFace: 'up', desk: [19, 9, 3], name: 'Dev 2' },
    'dev#3':       { seat: [22, 10], face: 'up', visit: [23, 11], visitFace: 'up', desk: [21, 9, 3], name: 'Dev 3' },
    'dev#4':       { seat: [24, 10], face: 'up', visit: [25, 11], visitFace: 'up', desk: [23, 9, 3], name: 'Dev 4' },
    'dev#5':       { seat: [26, 10], face: 'up', visit: [27, 11], visitFace: 'up', desk: [25, 9, 3], name: 'Dev 5' },
    'reviewer#2':  { seat: [28, 10], face: 'up', visit: [29, 11], visitFace: 'up', desk: [27, 9, 3], name: 'Reviewer 2' },
    'designer':    { seat: [9, 12], face: 'up', visit: [10, 12], visitFace: 'left', desk: [8, 11, 3], name: 'Designer' },
    'demo-data':   { seat: [13, 12], face: 'up', visit: [14, 12], visitFace: 'left', desk: [12, 11, 3], name: 'Demo Data' },
    'store-review': { seat: [7, 15], face: 'up', visit: [8, 15], visitFace: 'left', desk: [6, 14, 3], name: 'Store Review' },
    'guest':     { seat: [17, 12], face: 'down', visit: [18, 12], visitFace: 'left', desk: null, name: 'Khách' },
  };
  const SPOTS = {
    pmFront: [[14, 9], [15, 9], [13, 9], [16, 9]],         // chỗ đứng nộp báo cáo trước bàn PM
    devHelp: [[20, 5], [21, 5], [22, 5], [19, 4]],          // đứng chờ dev gỡ blocker
    devopsHelp: [[21, 14], [21, 15], [23, 15], [20, 14]],   // đứng chờ devops
    server: [24, 13],                                       // quỳ cắm dây cạnh tủ server
    coffee: [2, 13],                                        // trước máy cà phê (quay trái)
    chat: [[1, 14], [3, 14]],                               // 2 ghế pantry
    clock: [[25, 2], [24, 2]],                              // đứng nhìn đồng hồ
    door: [[14, 15], [15, 15]], exit: [[14, 16], [15, 16]],
    humanSign: [15, 15],                                    // PM cầm biển "Cần người" ở cửa
  };
  const KANBAN = { x: 7 * TILE, y: 2, w: 14 * TILE, h: 29 };   // khung px trên tường
  const CLOCK = { x: 26 * TILE + 8, y: 15, r: 9 };
  const WINDOWS = [{ x: 2 * TILE, y: 4, w: 3 * TILE, h: 22 }, { x: 22 * TILE, y: 4, w: 3 * TILE, h: 22 }];
  // khu vực (thảm/sàn riêng + nhãn) — chỉ trang trí, không ảnh hưởng va chạm
  const ZONES = [
    { x: 0, y: 2, w: 19, h: 4, kind: 'carpet', c: '#5f7fa8', c2: '#56759c', label: 'QA LAB', lx: 0.3, ly: 5.4 },
    { x: 19, y: 2, w: 9, h: 4, kind: 'carpet', c: '#4f8a66', c2: '#477d5c', label: 'DEV', lx: 19.3, ly: 5.4 },
    { x: 11, y: 7, w: 8, h: 3, kind: 'rug', c: '#8a3b3b', c2: '#c9a24a', label: '', lx: 0, ly: 0 },
    { x: 18, y: 9, w: 12, h: 2, kind: 'carpet', c: '#4f8a66', c2: '#477d5c', label: 'DEV 2', lx: 18.2, ly: 9.3 },
    { x: 7, y: 10, w: 9, h: 3, kind: 'carpet', c: '#a8577a', c2: '#9a4d6f', label: 'STUDIO', lx: 7.2, ly: 10.2 },
    { x: 0, y: 9, w: 7, h: 4, kind: 'carpet', c: '#8a6a4a', c2: '#7d5f42', label: 'LIBRARY', lx: 2.3, ly: 9.3 },
    { x: 19, y: 12, w: 11, h: 4, kind: 'metal', c: '#7d8796', c2: '#6f7988', label: 'OPS', lx: 19.3, ly: 12.2 },
    { x: 0, y: 13, w: 6, h: 3, kind: 'tiles', c: '#e9dcc4', c2: '#d8c7a8', label: 'PANTRY', lx: 1.4, ly: 15.5 },
    { x: 6, y: 13, w: 9, h: 3, kind: 'carpet', c: '#a08a4a', c2: '#937e42', label: 'SHIP', lx: 12.6, ly: 15.4 },
  ];
  // vùng sáng đèn trần (tâm, bán kính theo ô)
  const LAMPS = [[3, 3.5, 5], [6, 3.5, 4], [10, 3.5, 5], [21, 3.5, 5], [25, 3.5, 5], [14.5, 8, 5], [3, 11, 4.5], [9.5, 11.5, 4], [13.5, 11.5, 3.5], [21, 9.5, 4], [26, 9.5, 4], [15.5, 3.5, 4], [2.5, 14, 4], [12, 14.5, 4], [7.5, 14.5, 3.5], [23, 14, 5]];
  const TRAYS = { dev: [23, 3], reviewer: [23, 3], devops: [23, 13] };
  G.MAP = { ROWS, W, H, TILE, walkable, ROLES, SPOTS, KANBAN, CLOCK, TRAYS, WINDOWS, ZONES, LAMPS };
})(typeof window !== 'undefined' ? (window.IZI = window.IZI || {}) : (globalThis.IZI = globalThis.IZI || {}));
