// map.js — bản đồ văn phòng 30×17 ô, mỗi ô 16 px (logic 480×272).
// Ký hiệu:
//   W tường   . sàn   d cửa ra vào (đi được)   D bàn làm việc   T khay giấy (trên bàn)
//   c ghế làm việc (đi được, là chỗ ngồi)       B bảng trắng PM  K kệ tài liệu
//   S tủ server  M máy cà phê  O bàn tròn pantry  h ghế pantry (đi được)  P cây cảnh  X thùng hàng
// Kanban + đồng hồ treo trên tường (hàng 0–1), vẽ riêng.
(function (G) {
  const ROWS = [
    'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWW', // 0
    'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWW', // 1
    '..............................', // 2
    '.DDD.DDD.DDD........DDDTDDD...', // 3  QA: mobile 1-3, web 5-7, e2e 9-11 | dev 20-22, khay 23, reviewer 24-26
    '..c...c...c..........c...c....', // 4  ghế
    '..............................', // 5
    '............BBBBBB............', // 6  bảng trắng sau lưng PM
    '..............c...............', // 7  ghế PM (quay mặt ra phòng)
    '.............DDDD.............', // 8  bàn PM
    '..............................', // 9
    'KK.DDD........................', // 10 kệ tài liệu + bàn BA
    'KK..c.........................', // 11
    '..............................', // 12
    'MM...P...............DDD.SSS..', // 13 pantry | bàn devops + tủ server
    '.hOh......DDD.........c..SSS..', // 14 bàn tròn 2 ghế | bàn release | ghế devops
    'P..........c.....X............', // 15 ghế release, thùng hàng cạnh cửa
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
  const CLOCK = { x: 25 * TILE + 8, y: 15, r: 9 };
  const TRAYS = { dev: [23, 3], reviewer: [23, 3], devops: [23, 13] };
  G.MAP = { ROWS, W, H, TILE, walkable, ROLES, SPOTS, KANBAN, CLOCK, TRAYS };
})(typeof window !== 'undefined' ? (window.IZI = window.IZI || {}) : (globalThis.IZI = globalThis.IZI || {}));
