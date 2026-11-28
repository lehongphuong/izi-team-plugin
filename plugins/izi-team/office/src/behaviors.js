// behaviors.js — nhân vật (Actor) + kịch bản hành vi (script) + Director ánh xạ sự kiện → hoạt ảnh.
// Nguyên tắc: nhân vật chỉ đi tới chỗ người khác khi có sự kiện thật tương ứng.
// Ưu tiên: blocked(5) > reporting(4) > assigned/dispatch(3) > working(2) > idle/leisure(1).
(function (G) {
  const M = G.MAP, TILE = M.TILE;
  const SPEED = 6;            // ô/giây
  const MAX_SCRIPT = 8;       // giây; quá thì tăng tốc để không trễ thực tế
  const P = { leisure: 1, work: 2, deploy: 2.5, dispatch: 3, help: 3, report: 4, blocked: 5, alarm: 5, party: 5 };

  function Actor(id, world) {
    const R = M.ROLES[id];
    this.id = id; this.world = world; this.home = R.seat; this.homeFace = R.face;
    this.tx = R.seat[0]; this.ty = R.seat[1]; this.fx = this.tx; this.fy = this.ty;
    this.dir = R.face; this.pose = 'sit'; this.frame = 0; this.animT = 0;
    this.path = []; this.dest = null; this.waitT = 0; this.stuckT = 0; this.ghost = false;
    this.script = null; this.emote = null; this.carry = null; this.carryUntil = 0;
    this.nextLeisure = 20 + Math.random() * 20; this.alpha = 1; this.hidden = false;
    world.claim(this.tx, this.ty, id);
  }
  Actor.prototype.atHome = function () { return this.tx === this.home[0] && this.ty === this.home[1] && !this.path.length; };
  Actor.prototype.moving = function () { return this.path.length > 0 || this.fx !== this.tx || this.fy !== this.ty; };
  Actor.prototype.goTo = function (x, y) {
    if (this.dest && this.dest[0] === x && this.dest[1] === y && (this.path.length || (this.tx === x && this.ty === y))) return;
    this.dest = [x, y];
    const p = this.world.path(this.tx, this.ty, x, y, this.id, false);
    this.path = p || []; this.waitT = 0;
  };
  Actor.prototype.say = function (icon, dur) { this.emote = { icon, until: performance.now() / 1000 + (dur || 1.5) }; };
  Actor.prototype.px = function () { return { x: this.fx * TILE + 8, y: this.fy * TILE + 8 }; };

  Actor.prototype.step = function (dt, speedMul) {
    // di chuyển từng ô; giữ chỗ ô kế tiếp trước khi bước
    if (this.fx === this.tx && this.fy === this.ty && this.path.length) {
      const [nx, ny] = this.path[0];
      if (this.world.free(nx, ny, this.id) || this.ghost) {
        this.world.claim(nx, ny, this.id);
        this.prevT = [this.tx, this.ty];
        this.tx = nx; this.ty = ny; this.path.shift(); this.waitT = 0; this.stuckT = 0;
        this.dir = nx > this.prevT[0] ? 'right' : nx < this.prevT[0] ? 'left' : ny > this.prevT[1] ? 'down' : 'up';
      } else {
        this.waitT += dt; this.stuckT += dt;
        if (this.waitT > 0.3) {          // chờ 0.3 s rồi tìm đường vòng
          this.waitT = 0;
          let d = this.dest;
          // đích (không phải ghế của mình) đã có người đứng → chọn ô trống gần đó
          if (d && this.path.length === 1 && M.ROWS[d[1]][d[0]] !== 'c') { d = this.world.nearFree(d[0], d[1], this.id); this.dest = d; }
          const p = d && this.world.path(this.tx, this.ty, d[0], d[1], this.id, true);
          if (p && p.length) this.path = p;
          else if (this.stuckT > 1.5) {    // né sang 1 ô trống bên cạnh
            const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [this.tx + a, this.ty + b]).filter(([a, b]) => M.walkable(a, b) && this.world.free(a, b, this.id));
            if (opts.length) { const o = opts[(Math.random() * opts.length) | 0]; this.path = [o].concat(this.world.path(o[0], o[1], d[0], d[1], this.id, false) || []); }
          }
          if (this.stuckT > 5) this.ghost = true; // chống kẹt vĩnh viễn (hiếm)
        }
      }
    }
    const sp = SPEED * speedMul * dt;
    if (this.fx !== this.tx || this.fy !== this.ty) {
      const dx = this.tx - this.fx, dy = this.ty - this.fy, dist = Math.abs(dx) + Math.abs(dy);
      if (dist <= sp) {
        this.fx = this.tx; this.fy = this.ty;
        if (this.prevT) { this.world.release(this.prevT[0], this.prevT[1], this.id); this.prevT = null; }
        if (!this.path.length) this.ghost = false;
      } else { this.fx += Math.sign(dx) * Math.min(sp, Math.abs(dx)); this.fy += Math.sign(dy) * Math.min(sp, Math.abs(dy)); }
      this.animT += dt * speedMul; this.frame = ((this.animT * 8) | 0) % 4; this.pose = 'walk';
    }
  };

  // ---------- script ----------
  // bước: {go:[x,y]|fn, face}, {face}, {wait}, {pose,t}, {fn}, {carry}, {until:fn,max}, {sit}
  function run(a, steps, name, prio) {
    if (a.script && a.script.prio > prio) return false;
    a.script = { name, prio, steps, i: 0, t: 0, total: 0, data: {} };
    return true;
  }
  Actor.prototype.runScript = function (dt, speedMul, director) {
    const s = this.script; if (!s) return;
    s.total += dt;
    const mul = s.total > MAX_SCRIPT ? 2.5 : 1;
    while (s.i < s.steps.length) {
      const st = s.steps[s.i];
      if (st.go) {
        let t = typeof st.go === 'function' ? st.go() : st.go;
        if (!t) { s.i++; continue; }
        if (!s.goTarget) { s.goTarget = (M.ROWS[t[1]][t[0]] === 'c' || st.exact) ? t : this.world.nearFree(t[0], t[1], this.id); this.goTo(s.goTarget[0], s.goTarget[1]); }
        if (this.moving()) return mul;
        s.goTarget = null; this.dest = null;
        if (st.face) this.dir = st.face;
        s.i++; s.t = 0; continue;
      }
      if (st.face && !st.go) { this.dir = typeof st.face === 'function' ? st.face() : st.face; s.i++; continue; }
      if (st.carry !== undefined) { this.carry = st.carry; s.i++; continue; }
      if (st.fn) { st.fn(this, director); s.i++; continue; }
      if (st.wait !== undefined) { s.t += dt * mul; this.pose = st.pose || (this.atHome() ? 'sit' : 'stand'); if (st.frameAnim) this.frame = ((s.t * 4) | 0) % 2; if (s.t < st.wait) return mul; s.i++; s.t = 0; continue; }
      if (st.until) { s.t += dt; this.pose = st.pose || 'stand'; if (!st.until() && s.t < (st.max || 60)) return mul; s.i++; s.t = 0; continue; }
      s.i++;
    }
    this.script = null; this.dest = null;
    return mul;
  };

  // ---------- Director ----------
  function Director(engine, fx) {
    this.engine = engine; this.fx = fx; this.world = new G.World();
    this.actors = {};
    for (const id of G.Events.ALL) this.actors[id] = new Actor(id, this.world);
    this.actors.guest.hidden = true;
    for (const id of G.Events.EXTRA) { this.actors[id].hidden = true; this.actors[id].present = false; }
    this.animate = true; this.speed = 1;
  }
  Director.prototype.seatOf = function (id) { return M.ROLES[id].seat; };
  Director.prototype.visitOf = function (id) { return M.ROLES[id].visit; };
  Director.prototype.posOf = function (id) { const a = this.actors[id]; return [a.tx, a.ty]; };

  // nhận action từ engine
  Director.prototype.onAction = function (ac) {
    if (!this.animate) return;
    const A = this.actors, fx = this.fx, self = this;
    switch (ac.type) {
      case 'dispatch': {
        const pm = A.pm, target = ac.role;
        if (target === 'guest') A.guest.hidden = false;
        if (pm.script && pm.script.name === 'dispatch' && !pm.script.data.returning) { pm.script.data.queue.push({ role: target, busy: ac.busy }); return; }
        const data = { queue: [{ role: target, busy: ac.busy }], returning: false };
        const steps = [{ carry: 'paper' }, { fn: function visit(a) {
          const job = data.queue.shift();
          if (!job) return;
          const spot = job.busy && M.TRAYS[job.role] ? [M.TRAYS[job.role][0], M.TRAYS[job.role][1] + 1] : self.visitOf(job.role);
          const sc = a.script;
          sc.steps.splice(sc.i + 1, 0,
            { go: spot },
            { face: () => faceTo(a, job.busy && M.TRAYS[job.role] ? M.TRAYS[job.role] : self.posOf(job.role)) },
            { fn: () => {
              const to = job.busy && M.TRAYS[job.role] ? tileCenter(M.TRAYS[job.role]) : A[job.role].px();
              fx.paper(a.px(), to, '#fff');
              if (!job.busy) A[job.role].say('👌', 1.2);
            } },
            { wait: 0.4, pose: 'stand' },
            { fn: visit });
        } }];
        steps.push({ fn: () => { data.returning = true; } }, { carry: null }, { go: M.ROLES.pm.seat, face: 'down' });
        if (run(pm, steps, 'dispatch', P.dispatch)) pm.script.data = data;
        else fx.paper(pm.px(), A[target].px(), '#fff');   // PM đang bận việc ưu tiên cao hơn: chỉ bay giấy
        break;
      }
      case 'report': {
        const a = A[ac.role]; if (!a || ac.role === 'pm') break;
        run(a, [{ carry: 'paper' }, { go: () => this.world.nearFree(14, 9, a.id) }, { face: 'up' },
          { fn: (me) => { fx.paper(me.px(), A.pm.px(), '#fff'); me.carry = null; A.pm.say('📝', 2.2); } },
          { wait: 2, pose: 'stand' }, extra(a.id) ? { go: M.SPOTS.door[1] } : { go: a.home, face: a.homeFace }], 'report', P.report);
        break;
      }
      case 'blocker_created': {
        const a = ac.by && A[ac.by]; if (!a) break;
        const spots = ac.helper === 'devops' ? M.SPOTS.devopsHelp : M.SPOTS.devHelp;
        const eng = this.engine;
        run(a, [{ go: () => spots.find(s => this.world.free(s[0], s[1], a.id)) || spots[0] },
          { face: () => faceTo(a, M.ROLES[ac.helper].seat) },
          { until: () => !eng.roles[a.id].blocked.includes(ac.id), max: 60, pose: 'stand' },
          { go: a.home, face: a.homeFace }], 'blocked', P.blocked);
        break;
      }
      case 'blocker_resolved': {
        const h = A[ac.resolver], who = ac.by && A[ac.by]; if (!h || !who) break;
        run(h, [{ carry: 'key' }, { go: () => this.world.nearFree(who.tx, who.ty, h.id) }, { face: () => faceTo(h, [who.tx, who.ty]) },
          { fn: (me) => { fx.paper(me.px(), who.px(), '#ffd21f', '🔑'); me.carry = null; fx.sparkle(who.px()); who.say('🙏', 1.2); } },
          { wait: 0.5, pose: 'stand' }, { go: h.home, face: h.homeFace }], 'help', P.help);
        break;
      }
      case 'bug_created': fx.bugFly(ac.id, ac.by ? A[ac.by].px() : { x: 240, y: 120 }, ac.pri); break;
      case 'bug_status': {
        fx.kanbanMove(ac.id, ac.from, ac.to);
        if (ac.to === 'in_progress') A.dev.say('🤔', 1);
        if (ac.to === 'done') fx.confetti((ac.by && A[ac.by] ? A[ac.by] : A['qa-web']).px());
        if (ac.to === 'in_review') fx.flash('server');
        break;
      }
      case 'feat_status': {
        if (ac.to === 'in_progress') A.dev.say('🛠', 1.2);
        if (ac.to === 'approved') A.reviewer.say('👍', 1.4);
        if (ac.to === 'merged') { fx.flash('server'); fx.sparkle(A.devops.px()); G.Audio && G.Audio.play('ting'); }
        if (ac.to === 'blocked') A.dev.say('❗', 1.6);
        break;
      }
      case 'review': {
        const r = A.reviewer;
        if (ac.verdict === 'REQUEST_CHANGES') {
          run(r, [{ carry: 'paper-red' }, { go: this.visitOf('dev') }, { face: 'left' },
            { fn: (me) => { fx.paper(me.px(), A.dev.px(), '#e44'); me.carry = null; A.dev.say('😓', 1); } },
            { wait: 0.6, pose: 'stand' }, { go: r.home, face: r.homeFace }], 'help', P.help);
        } else { r.say('👍', 1.6); fx.paper(r.px(), tileCenter(M.TRAYS.devops), '#4c4'); }
        break;
      }
      case 'deploy': {
        const d = A.devops; if (d.lastDeployAnim && performance.now() / 1000 - d.lastDeployAnim < 25) break;
        d.lastDeployAnim = performance.now() / 1000;
        run(d, [{ go: M.SPOTS.server, face: 'right' }, { wait: 4, pose: 'kneel' }, { go: d.home, face: d.homeFace }], 'deploy', P.deploy);
        break;
      }
      case 'deployFail': A.devops.say('❌', 2); break;
      case 'step_changed': fx.whiteboard(ac); break;
      case 'done': case 'released': {
        for (const id of G.Events.TEAM.concat(G.Events.EXTRA)) if (id !== 'release' && !A[id].hidden) run(A[id], [{ wait: 3, pose: 'clap', frameAnim: true }], 'party', P.party);
        const rl = A.release;
        run(rl, [{ carry: 'box' }, { go: M.SPOTS.door[0], face: 'down' }, { go: M.SPOTS.exit[0], exact: true }, { fn: (me) => { me.carry = null; fx.confetti(me.px()); } },
          { wait: 1, pose: 'stand' }, { go: rl.home, face: rl.homeFace }], 'party', P.party);
        fx.confetti({ x: 240, y: 100 });
        break;
      }
      case 'need_human': {
        const pm = A.pm, eng = this.engine;
        run(pm, [{ go: M.SPOTS.humanSign, face: 'down' }, { carry: 'sign' }, { until: () => !(eng.fs.state && eng.fs.state.status === 'NEED_HUMAN'), max: 3600 }, { carry: null }, { go: pm.home, face: 'down' }], 'alarm', P.alarm);
        break;
      }
    }
  };
  function extra(id) { return id.indexOf('#') > 0; }
  function faceTo(a, t) { const dx = t[0] - a.tx, dy = t[1] - a.ty; return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'); }
  function tileCenter(t) { return { x: t[0] * TILE + 8, y: t[1] * TILE + 8 }; }

  // hành vi nền theo trạng thái + nghỉ ngơi ngẫu nhiên
  Director.prototype.update = function (dt) {
    const eng = this.engine, A = this.actors, mul = this.speed;
    for (const id of G.Events.ALL) {
      const a = A[id], v = eng.view(id), r = eng.roles[id];
      if (id === 'guest') { a.hidden = !(r.state === 'working' || r.state === 'assigned' || r.state === 'reporting' || r.lastToolTs > eng.now - 60); if (a.hidden) continue; }
      if (a.present !== undefined && !this.presence(a, r)) continue;
      // trạng thái cao hơn hủy kịch bản nghỉ ngơi
      const busy = v.state === 'working' || v.state === 'thinking' || v.state === 'assigned';
      if (a.script && a.script.prio === P.leisure && (busy || v.blocked)) { a.script = null; a.dest = null; }
      let m = 1;
      if (a.script) m = a.runScript(dt, mul, this) || 1;
      else this.base(a, v, r, dt);
      a.step(dt, mul * m);
      if (!a.moving() && a.pose === 'walk') a.pose = 'stand';
      if (a.carry === 'coffee' && performance.now() / 1000 > a.carryUntil) a.carry = null;
    }
  };
  // nhân vật phụ: có lượt chạy → đi từ cửa vào ngồi bàn phụ; hết lượt (đã nộp báo cáo) → ra cửa rồi ẩn. Trả false khi đang ẩn.
  Director.prototype.presence = function (a, r) {
    const need = r.active.length > 0;
    if (need && !a.present) {
      a.present = true; a.hidden = false; a.script = null; a.carry = null;
      if (this.animate) { const e = M.SPOTS.exit[1]; this.place(a, e[0], e[1]); a.dir = 'up'; run(a, [{ go: M.SPOTS.door[1] }, { go: a.home, face: a.homeFace }], 'enter', P.work); }
      else this.place(a, a.home[0], a.home[1]);
    } else if (!need && a.present && !a.script) {
      if (!this.animate) { this.hide(a); return false; }
      const self = this;
      run(a, [{ go: M.SPOTS.door[1] }, { go: M.SPOTS.exit[1], exact: true }, { fn: (me) => self.hide(me) }], 'leave', P.leisure);
    }
    return a.present;
  };
  Director.prototype.place = function (a, x, y) {
    this.world.release(a.tx, a.ty, a.id); a.path = []; a.dest = null;
    a.tx = x; a.ty = y; a.fx = x; a.fy = y; this.world.claim(x, y, a.id);
  };
  Director.prototype.hide = function (a) { a.present = false; a.hidden = true; a.script = null; a.carry = null; this.place(a, a.home[0], a.home[1]); a.dir = a.homeFace; };
  Director.prototype.base = function (a, v, r, dt) {
    const eng = this.engine;
    if (!a.atHome()) { a.goTo(a.home[0], a.home[1]); return; }
    a.dest = null;
    if (a.id === 'pm') {
      a.dir = 'down';
      a.pose = v.state === 'working' || v.state === 'dispatching' ? 'type' : 'sit';
      a.animT += dt; a.frame = ((a.animT * 4) | 0) % 2;
      return;
    }
    a.dir = a.homeFace;
    if (v.state === 'working' || v.state === 'assigned' || v.state === 'thinking') {
      a.pose = v.state === 'working' ? 'type' : 'sit';
      a.animT += dt; a.frame = ((a.animT * 5) | 0) % 2;
      a.nextLeisure = 20 + Math.random() * 25;
      return;
    }
    if (v.state === 'sleeping') { a.pose = 'sleep'; return; }
    a.pose = 'sit';
    if (v.blocked || v.state === 'reporting') return;
    // idle > 20 s → nghỉ ngơi ngẫu nhiên
    const idleFor = r.idleSince ? eng.now - r.idleSince : 0;
    a.nextLeisure -= dt;
    if (idleFor > 20 && a.nextLeisure <= 0 && this.animate) { a.nextLeisure = 25 + Math.random() * 40; this.leisure(a); }
  };
  Director.prototype.leisure = function (a) {
    const A = this.actors, eng = this.engine;
    const pick = Math.random();
    if (pick < 0.35) {
      run(a, [{ go: M.SPOTS.coffee, face: 'left' }, { wait: 2, pose: 'stand' }, { fn: (me) => { me.carry = 'coffee'; me.carryUntil = performance.now() / 1000 + 25; } }, { go: a.home, face: a.homeFace }], 'coffee', P.leisure);
    } else if (pick < 0.6) {
      const mate = G.Events.TEAM.map(id => A[id]).find(b => b !== a && !b.script && b.atHome() && eng.view(b.id).state === 'idle' && !eng.view(b.id).blocked);
      if (!mate || a.id === 'pm' || mate.id === 'pm') return this.stretch(a);
      const talk = [];
      for (let i = 0; i < 4; i++) talk.push({ fn: (me) => (i % 2 ? mate : me).say('💬', 1) }, { wait: 1.1, pose: 'sit' });
      run(a, [{ go: M.SPOTS.chat[0], face: 'right' }].concat(talk, [{ go: a.home, face: a.homeFace }]), 'chat', P.leisure);
      run(mate, [{ go: M.SPOTS.chat[1], face: 'left' }, { wait: 9, pose: 'sit' }, { go: mate.home, face: mate.homeFace }], 'chat', P.leisure);
    } else if (pick < 0.8) this.stretch(a);
    else run(a, [{ go: M.SPOTS.clock[0], face: 'up' }, { wait: 1.5, pose: 'stand' }, { go: a.home, face: a.homeFace }], 'clock', P.leisure);
  };
  Director.prototype.stretch = function (a) { run(a, [{ wait: 1.5, pose: 'clap' }], 'stretch', P.leisure); };
  // dừng mọi kịch bản (khi tua replay)
  Director.prototype.settle = function () {
    for (const id of G.Events.ALL) {
      const a = this.actors[id];
      a.script = null; a.path = []; a.dest = null; a.carry = null;
      this.world.release(a.tx, a.ty, id);
      a.tx = a.home[0]; a.ty = a.home[1]; a.fx = a.tx; a.fy = a.ty; a.dir = a.homeFace;
      this.world.claim(a.tx, a.ty, id);
      if (a.present !== undefined) { a.present = this.engine.roles[id].active.length > 0; a.hidden = !a.present; }
    }
  };
  G.Behaviors = { Actor, Director, P };
})(typeof window !== 'undefined' ? (window.IZI = window.IZI || {}) : (globalThis.IZI = globalThis.IZI || {}));
