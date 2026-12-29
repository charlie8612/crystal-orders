// 壓箱寶（養家，王牌）：付 480 買一個箱子，擺在家旁邊，也占住你一格手牌。每花 200 元它就大一號。那一格什麼時候按，箱子什麼時候打開。
// 打開：一隻大布熊跳出來，附近有敵人就直接跳到他們頭上。號數越大，熊越大隻。最早 1:30；15 號之後 45 秒自己打開；開完 90 秒才能再買。
// 破法：打箱子，每 150 滴血小一號，小到底就自己打開；或是在它還小的時候打過去，逼他早點開。
// 占住的那一格叫「釘住的牌」（q.pin）：pick.js 不會把它換掉，也不把它算成「有牌可以選」，另外兩格照常。
(function (root) {
  const DECK = typeof module !== 'undefined' ? require('./index.js') : root.DECK, { R, U, B, C, DM, hyp, clamp } = DECK;
  const T = { from: 90, per: 200, chip: 150, full: 15, wait: 45, again: 90, base: 4, hp: 0.19, hit: 0.1, r0: 12, r1: 1.05, reach: 20, area: 26, wind: 0.4, every: 1.3, fly: 34, jump: 330, land: 1.4 };
  const start = S => (S.g.dk.try[S.o] === 'chest' ? 15 : T.from), box = (g, o) => g.blds.find(b => b.k === 'chest' && b.o === o && !b.dead && !b.open), bear = (g, o) => g.units.find(u => u.k === 'chest' && u.o === o && !u.dead);
  const big = n => 1 + (n - T.base) * T.hp, worth = n => Math.max(3, Math.round(480 * big(n) / U.gun.cost)); // worth：現在開大約抵幾個槍兵（meas/m_chest.js 對過）
  const card = {
    id: 'chest', name: '壓箱寶', type: 'king', race: 'grow', cost: 480,
    line: S => (S && S.T < start(S) ? '1:30 之後才買得到' : '你越花錢它越大，隨時能開'), hint2: '開場 15 秒後', beat: '打箱子，它會越來越小；或趁它還小就打過去，逼他早點開',
    unit: { n: 1, name: '大布熊', hp: 860, spd: 46, range: 18, every: T.every, hit: { gun: 26, fast: 26, art: 30, wrk: 24, bld: 55 }, supply: 0, r: 16, sight: 210, like: 'gun', bold: true, heavy: true },
    bld: { name: '箱子', hp: 100, hit: null, range: 0, w: 2, h: 2, sight: 120, time: 1, like: 'bar' },
    init: () => ({ last: [-99, -99] }),
    ok: S => S.T >= start(S) && !box(S.g, S.o) && !bear(S.g, S.o) && S.g.t - DECK.st(S.g, 'chest').last[S.o] > T.again,
    when: S => (S.T < T.from || S.T > 480 ? 0 : S.danger ? 0.2 : 1.3), want: S => (S.danger ? 0.5 : 3.1) + (S.army.length > 7 ? 0.4 : S.army.length < 4 ? -1.2 : 0) - (S.kn > S.V * 1.4 ? 0.8 : 0),
    buy(S) {
      const { g, o } = S, h = g.p[o].home, dir = o ? -1 : 1, at = yard(g, o, h, dir); if (!at) return '家旁邊沒有空地放箱子'; const e = DECK.pay(g, o, 480); if (e) return e; const b = R.addB(g, o, 'chest', at[0], at[1], true); b.n = 1; b.sp = g.p[o].stats.spent; b.ch = 0; b.upT = g.t; g.p[o].stats.box = (g.p[o].stats.box || []).concat([{ 買: +g.t.toFixed(1) }]);
      DECK.say(g, o, 'good', `箱子放好了：每花 ${T.per} 元大一號`, b.x, b.y); return null;
    },
    step(g, dt, Z) {
      for (const b of g.blds) if (b.k === 'chest' && !b.dead) {
        if (b.open) { if (g.t - b.open > 1.1) R.scrap(g, b); continue; } if (b.n == null) { b.n = 1; b.sp = g.p[b.o].stats.spent; b.ch = 0; } const s = g.p[b.o].stats.spent;
        while (s - b.sp >= T.per) { b.sp += T.per; b.n++; b.upT = g.t; if (b.n === T.full) { b.due = g.t + T.wait; DECK.say(g, b.o, 'good', `箱子 ${T.full} 號了：${T.wait} 秒後會自己打開`, b.x, b.y); } else if (b.n === 8) DECK.say(g, b.o, 'good', '箱子長得跟家一樣高了', b.x, b.y); }
        if (b.due && g.t >= b.due) open(g, b);
      }
    },
    hurt(g, src, e, n) { // 打箱子：不扣血，直接變小；熊的力氣看號數
      if (e.b && e.k === 'chest') { e.hit = 0.12; e.hurtT = g.t; if (e.open) return 0; e.ch += n; while (e.ch >= T.chip && !e.open) { e.ch -= T.chip; e.dnT = g.t; if (e.n > 1) { e.n--; if (e.n % 2 === 0) DECK.say(g, e.o, 'warn', `他在打你的箱子，只剩 ${e.n} 號`, e.x, e.y); } else { DECK.say(g, e.o, 'warn', '箱子被打開了', e.x, e.y); open(g, e); } g.p[e.o].stats.chip = (g.p[e.o].stats.chip || 0) + 1; } return 0; }
      return src.k === 'chest' && src.lv ? n * Math.max(0.6, 1 + (src.lv - T.base) * T.hit) : n;
    },
    pin(g, P, X) { const b = box(g, P.o); return b ? pinned(g, P, X, b) : null; }, // 手牌裡占住的那一格
    mind(S, q, s) { // 電腦什麼時候開：家裡被打、正在打或正要打而且夠大了；不然就再放
      if (!q.pin || q.id !== 'c_open') return s; const b = box(S.g, S.o); if (!b) return -9; const D = S.danger, f = S.P.fight(); if (D && (D.v || 0) > S.V * (b.n > 4 ? 0.7 : 1.3)) return 6; if (b.n >= 13) return 6; if (b.n >= 7 && (f != null || (S.army.length > 9 && S.V > S.kn * 0.8))) return 4.6; return -9;
    },
    hot(S, l) {
      const { g, o, P } = S, u = bear(g, o), H = P.team('def').filter(z => !z.tour && !z.post && !z.air);
      if (u && !u.fly && !S.danger && !P.out().length && H.length > 3 && H.includes(u)) { const r = (S.V + 480 * big(u.lv || 4)) / Math.max(1, S.kn), v = r > 1.15 ? 4.5 : 3; l.push([v, DECK.able({ kind: 'hot', cost: () => 0, v, id: 'go', art: 'go', name: '跟大布熊出門', who: () => DECK.goes(P, DECK.K.pick.leave), line: '牠走最前面，連牠 \uE002 個一起', run: () => { const q = S.X.lanes().slice().sort((a, b) => a.risk - b.risk)[0]; P.stance = 'atk'; return P.march(q.way, q.to, DECK.K.pick.leave) ? null : '兵都不在家了'; } })]); }
      const b = box(g, 1 - o), L = P.out(); if (b && L.length > 2 && R.canSee(g, o, b) && L.some(z => hyp(z.x - b.x, z.y - b.y) < 480) && !(P.G.atk.once && P.G.atk.once.id === b.id)) { const v = b.n > 3 ? 4.2 : 3; l.push([v, DECK.able({ kind: 'hot', cost: () => 0, v, id: 'focus', art: 'go', name: '先打他的箱子', line: () => `現在 ${b.n} 號，越打越小`, who: () => DECK.goes(P), run: () => (b.dead || b.open ? '箱子已經開了' : P.raze(b)) })]); }
    },
    act(g, u, dt) {
      u.cd = 9; u.cdS = (u.cdS || 0) - dt; const w = u.swing; if (w) { w.t += dt; if (w.t >= T.wind && !w.hit) { w.hit = true; smash(g, u, w.x, w.y, u.r + T.area, 1, w.b); } if (w.t >= T.wind + 0.22) u.swing = null; return true; }
      if (u.cdS > 0) return false; let e = u.tgt && g.byId.get(u.tgt); if (!e || e.dead || e.hide || R.gap(u, e) > T.reach) { e = null; let b = T.reach; for (const z of g.units) if (z.o !== u.o && !z.dead && !z.hide && !z.air && !z.fly && !z.held) { const s = R.gap(u, z) + (z.k === 'wrk' ? 6 : 0); if (s < b) { b = s; e = z; } } } if (!e) return false;
      const a = DM.atan2(e.y - u.y, e.x - u.x), d = u.r + 14; u.ang = a; u.cdS = T.every; u.swing = { t: 0, x: u.x + DM.cos(a) * d, y: u.y + DM.sin(a) * d, b: e.b ? e.id : 0 }; return true;
    },
    land(g, u) { const s = u.lv || 1; smash(g, u, u.x, u.y, u.r + T.area + 22, T.land); R.fx(g, { k: 'ring', x: u.x, y: u.y, r: 60 + s * 5, o: u.o, life: 0.7 }); },
    icon(c, T2) { T2.big(c, 0, 34, 1.75, () => chest(c, T2, 0, { gap: 0.3 })); },
    unit2(T2, u) {
      const w = u.swing, k = u.r / 16; T2.body(u, 1.3 * k, c => plush(c, T2, { o: u.o, walk: u.mv ? u.walk : 0, swing: w ? w.t / T.wind : null, face: Math.cos(T2.VA(u.ang)) < 0 ? -1 : 1, air: !!u.fly }));
      if (w && w.hit) { const [a, b] = T2.V(w.x, w.y), q = (w.t - T.wind) / 0.22, r = u.r + T.area, c = T2.c; c.save(); c.globalAlpha = 1 - q; c.strokeStyle = '#ffe6b8'; c.lineWidth = 6 * (1 - q) + 1; c.beginPath(); c.ellipse(a, b, r * (0.6 + 0.4 * q), r * 0.7 * (0.6 + 0.4 * q), 0, 0, 7); c.stroke(); c.restore(); }
    },
    bld2(T2, b, ghost) { // 箱子真的跟著號數變大；上面一定有號數，兩邊都看得到
      const g = T2.g, n = b.n || 1, up = Math.max(0, 1 - (g.t - (b.upT ?? -9)) * 2.2), dn = Math.max(0, 1 - (g.t - (b.dnT ?? -9)) * 3), s = size(n) * (1 + up * 0.16 - dn * 0.1), op = b.open ? Math.min(1, (g.t - b.open) * 5) : 0; T2.house(b, c => { c.save(); c.translate(b.hit > 0 && !T2.still ? Math.sin(T2.t * 70) * 2 : 0, C * 0.8); c.scale(s, s); chest(c, T2, b.o, { gap: op || (0.08 + up * 0.3 + (n > 7 && !T2.still ? 0.08 * (1 + Math.sin(T2.t * 5)) : 0)), open: op }); c.restore(); }, 40 * s, ghost);
      if (ghost || b.open) return; const [x, y] = T2.V(b.x, b.y), h = 52 * s - C * 0.8 + 8, left = b.due ? Math.max(0, Math.ceil(b.due - g.t)) : 0; T2.plate(left ? `${n} 號・${left} 秒後打開` : `${n} 號`, x, y - h - 16, up > 0 ? 18 : 15, up > 0 ? '#c9f07a' : dn > 0 ? '#ffb0a0' : '#ffe9b0'); if (up > 0) T2.text('大一號', x + 26 * s, y - h * 0.5 - (1 - up) * 16, 15, '#c9f07a', '#1e111e'); else if (dn > 0) T2.text('小一號', x + 26 * s, y - h * 0.5 + (1 - dn) * 12, 15, '#ffb0a0', '#1e111e');
    },
  };
  DECK.add(card); const size = n => Math.min(2.6, 0.72 + n * 0.115);
  function yard(g, o, h, dir) { // 家旁邊的空地：偏向前面、不擋採礦的路
    const w = B.chest.w, cx = Math.round((h.x + dir * 40) / C - w / 2), cy = Math.round((h.y + dir * 118) / C - w / 2); let best = null, bs = 1e9; for (let i = -8; i <= 8; i++) for (let j = -9; j <= 9; j++) { const a = cx + i, b = cy + j, x = (a + w / 2) * C, y = (b + w / 2) * C, s = i * i + j * j + ((x - h.x) * dir < -30 ? 60 : 0) + (hyp(x - h.x, y - h.y) < 80 ? 40 : 0); if (s < bs && !R.canPlace(g, o, 'chest', a, b, true)) { bs = s; best = [a, b]; } } return best;
  }
  function pinned(g, P, X, b) { // 釘住的牌：一直在手上、不會長成別的、按了就開
    const S = () => { const s = DECK.ctx(g, P, X); s.c = card; return s; }; return { id: 'c_open', pin: true, kind: 'king', art: 'c_chest', name: '打開箱子', get sz() { return b.n >= 12 ? 3 : b.n >= 7 ? 2 : b.n >= 4 ? 1 : 0; }, get big() { return `${b.n} 號`; }, get upT() { return b.upT; }, set upT(v) { /* 照箱子的 */ }, line: () => (P.army().length < 5 ? '牠自己打不贏，先練幾個兵' : S().danger ? `跳到他頭上，抵 ${worth(b.n)} 個槍兵` : `現在開，抵 ${worth(b.n)} 個槍兵`), ok: () => !b.dead && !b.open, cost: () => 0, run() { open(g, b); return null; } };
  }
  function open(g, b) { // 蓋子打開，熊跳出來
    const o = b.o, h = g.p[o].home, dir = o ? -1 : 1, n = b.n, L = g.units.filter(e => e.o !== o && !e.dead && !e.air && !e.hide && !e.fly && hyp(e.x - b.x, e.y - b.y) < T.jump && R.sees(g, o, e.x, e.y)); let to = { x: h.x + dir * 100, y: (h.y * 2 + b.y) / 3 }, m = 0; for (const e of L) { const c = L.filter(z => hyp(z.x - e.x, z.y - e.y) < 60).length; if (c > m) { m = c; to = e; } }
    b.open = g.t; DECK.st(g, 'chest').last[o] = g.t; const u = R.spawn(g, o, 'chest', b.x, b.y); u.lv = n; u.r = Math.round(T.r0 + T.r1 * n); u.hp = u.max = Math.round(U.chest.hp * big(n)); u.sq = 'def'; u.ang = o ? Math.PI : 0; g.p[o].stats.made++; DECK.toss(g, u, to.x, to.y, { by: 'chest', dur: 0.75, h: 95 }); const l = g.p[o].stats.box; if (l) Object.assign(l[l.length - 1], { 開: +g.t.toFixed(1), 號: n });
    DECK.say(g, o, 'good', `打開了：${n} 號的大布熊`, b.x, b.y); if (R.sees(g, 1 - o, b.x, b.y)) DECK.say(g, 1 - o, 'alarm', `他打開箱子了：${n} 號`, b.x, b.y);
  }
  function smash(g, u, x, y, r, k, bid) { // 拍一下：前面一圈都痛，小隻的被拍飛
    if (bid) { const b = g.byId.get(bid); if (b && !b.dead) R.damage(g, u, b, k); } for (const e of g.units) if (e.o !== u.o && !e.dead && !e.hide && !e.air && !e.fly && hyp(e.x - x, e.y - y) < r + e.r * 0.5) { R.damage(g, u, e, k); if (!e.dead && e.k !== 'wrk' && !U[e.k].heavy) { const d = hyp(e.x - u.x, e.y - u.y) || 1; DECK.toss(g, e, e.x + (e.x - u.x) / d * T.fly, e.y + (e.y - u.y) / d * T.fly, { by: 'chest', from: 0, dur: 0.32, h: 16 }); } }
  }
  card.land = (l => (g, u, f) => { if (u.k === 'chest') l(g, u, f); })(card.land); // 被拍飛的人落地不算
  function chest(c, T2, o, q) { // 木箱子：原點在底部中間。蓋子縫裡會漏光，打開就整個翻上去
    const { A } = T2, dk = '#241522', m = A.TEAM[o].m, wd = '#b9793f', lt = '#d99a58', g0 = q.gap || 0, op = q.open || 0; if (g0) { c.save(); c.globalAlpha = 0.35 + 0.5 * Math.min(1, g0 * 1.5); A.poly(c, '#ffe98a', -17, -22, 17, -22, 17 + g0 * 16, -24 - g0 * 34, -17 - g0 * 16, -24 - g0 * 34); c.restore(); }
    A.box(c, -21, -24, 42, 26, dk, 4); A.box(c, -19, -22, 38, 22, wd, 3); for (const y of [-15, -8]) A.box(c, -19, y, 38, 1.6, '#8a5427', 0.5); for (const x of [-15, 9]) { A.box(c, x, -22, 6, 22, m, 1); A.el(c, x + 3, -18, 1.3, 1.3, '#fff8'); A.el(c, x + 3, -4, 1.3, 1.3, '#fff8'); }
    c.save(); c.translate(0, -23 - g0 * 5 - op * 9); if (op) c.scale(1, 1 - 0.45 * op); A.box(c, -22, -15, 44, 17, dk, 7); A.box(c, -20, -13, 40, 13, op ? '#8a5427' : lt, 6); for (const x of [-15, 9]) A.box(c, x, -13, 6, 13, m, 1); if (!op) A.box(c, -20, -13, 40, 3, '#f0bd80', 2); c.restore(); if (!op) { A.box(c, -5, -27 - g0 * 3, 10, 11, dk, 3); A.box(c, -3.6, -25.6 - g0 * 3, 7.2, 8.2, '#ffd23c', 2); A.el(c, 0, -22 - g0 * 3, 1.5, 1.8, dk); }
  }
  function plush(c, T2, q) { // 大布熊：圓肚子、縫線、一隻鈕扣眼睛、胸口一塊補丁
    const { A } = T2, dk = '#241522', fur = '#c98a4e', lt = '#e6b27c', m = A.TEAM[q.o].m, s = Math.sin((q.walk || 0) * 0.2) * 3, v = q.swing, up = q.air ? -1 : v == null ? 0 : v < 1 ? -v : 1; c.save(); c.scale(q.face || 1, 1); c.rotate(q.air ? 0 : s * 0.015);
    for (const x of [-7, 7]) { const y = 12 + (x < 0 ? s : -s); A.el(c, x, y, 7, 6, dk); A.el(c, x, y, 5.4, 4.5, fur); A.el(c, x + 1, y + 1, 3, 2.4, lt); }
    A.el(c, 0, 0, 16.5, 16, dk); A.el(c, 0, 0, 14.8, 14.3, fur); A.el(c, 0, 3, 9.6, 9.6, lt); A.line(c, '#8a5427', 1.2, 0, -5, 0, 12); for (const y of [-2, 2, 6, 10]) A.line(c, '#8a5427', 1.1, -2, y, 2, y); A.box(c, 4, -8, 8, 7, m, 1.5); c.strokeStyle = '#ffffffcc'; c.lineWidth = 1; c.setLineDash([2, 1.6]); c.strokeRect(5, -7, 6, 5); c.setLineDash([]);
    for (const f of [-1, 1]) { const ax = f * 14, ay = up < 0 ? -4 + up * 14 : up > 0 ? 4 : -1, bx = f * (up > 0 ? 9 : 17) + (up > 0 ? 9 : 0); A.line(c, dk, 11, f * 11, -5, bx, ay); A.line(c, fur, 8, f * 11, -5, bx, ay); A.el(c, bx, ay, 5.8, 5.8, dk); A.el(c, bx, ay, 4.4, 4.4, lt); void ax; }
    for (const x of [-9, 9]) { A.el(c, x, -25, 5.4, 5.4, dk); A.el(c, x, -25, 4, 4, fur); A.el(c, x, -24.4, 2.2, 2.2, lt); } A.el(c, 0, -17, 12.6, 11.4, dk); A.el(c, 0, -17, 11, 9.8, fur); A.el(c, 1.5, -13.6, 5.6, 4.4, lt); A.el(c, 1.5, -15.6, 2.2, 1.6, dk); A.line(c, dk, 1.2, 1.5, -14.4, 1.5, -12.4); A.line(c, dk, 1.2, -1, -11.4, 1.5, -12.4, 4, -11.4); A.el(c, -4.4, -18.6, 1.9, 2.2, dk); A.el(c, -5, -19.4, 0.7, 0.7, '#fff'); A.el(c, 6, -18.6, 2.8, 2.8, dk); A.el(c, 6, -18.6, 2, 2, '#f4f1ea'); A.line(c, dk, 0.9, 5, -19.6, 7, -17.6); A.line(c, dk, 0.9, 7, -19.6, 5, -17.6); c.restore();
  }
  void clamp;
})(this);
