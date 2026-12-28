// 請大哥（借家，王牌）：一個很大隻的，從家裡走出來，一棒掃倒一排人，還會把人打飛。最早 1:30，場上一次只有一個。
// 脾氣：你欠的錢超過 25 秒沒還清，他就坐在原地雙手抱胸；還清了才站起來。頭上圓圈＝還有幾秒要坐下，兩邊都看得到。
// 破法：打他的工人，讓他還不出錢。家裡被打的時候，債先不催（跟借家的規則一樣）。
(function (root) {
  const DECK = typeof module !== 'undefined' ? require('./index.js') : root.DECK, { R, U, B, DM, hyp } = DECK;
  const T = { from: 90, limit: 25, wind: 0.42, every: 1.35, reach: 22, area: 46, fly: 38, rise: 0.8 };
  const owe = (g, o) => (g.dk.by.bigbro && g.dk.by.bigbro.t ? g.dk.by.bigbro.t[o] : 0); // 已經欠了幾秒
  const from = S => (S.g.dk.try[S.o] === 'bigbro' ? 15 : T.from); // 試玩時不用等到 1:30
  DECK.add({
    id: 'bigbro', name: '請大哥', type: 'king', race: 'debt', cost: 600,
    line: S => (S && S.T < from(S) ? '1:30 之後才請得動' : '一棒掃一排；欠太久不還就罷工'), hint2: '開場 15 秒後', beat: '打他的工人，讓他還不出錢，大哥就坐著不動',
    unit: { n: 1, name: '大哥', hp: 1500, spd: 48, range: 18, every: T.every, hit: { gun: 30, fast: 30, art: 36, wrk: 30, bld: 62 }, supply: 8, r: 17, sight: 220, like: 'gun', bold: true, heavy: true },
    init: () => ({ t: [0, 0] }),
    ok: S => S.T >= from(S) && R.popMax(S.g, S.o) - R.pop(S.g, S.o) >= 8,
    when: S => (S.T < T.from ? 0 : 1.3), want: S => 3.8 + (S.V > 250 ? 0.3 : 0) - (R.income(S.g, S.o) < 9 ? 1.2 : 0),
    buy(S) { const { g, o } = S, e = DECK.pay(g, o, 600); if (e) return e; const h = g.p[o].home, dir = o ? -1 : 1, q = R.freeNear(g, h.x + dir * 60, h.y + 66), u = R.spawn(g, o, 'bigbro', q.x, q.y); u.sq = 'def'; u.ang = o ? Math.PI : 0; g.p[o].stats.made++; R.fx(g, { k: 'ring', x: u.x, y: u.y, r: 60, o, life: 0.8 }); DECK.say(g, o, 'good', `大哥來了。${T.limit} 秒內把錢還清，不然他就坐下`, u.x, u.y); if (R.sees(g, 1 - o, u.x, u.y)) DECK.say(g, 1 - o, 'alarm', '他請大哥來了', u.x, u.y); return null; },
    mind(S, q, s) { // 大哥在場：別再借一大筆，還不完他會坐下
      if (S.p.race !== 'debt' || !S.g.units.some(u => u.k === 'bigbro' && u.o === S.o && !u.dead)) return s; const c = q.cost(), left = c - S.p.gold; if (c <= 0 || left <= 0) return s; return owe(S.g, S.o) + left / Math.max(3, R.income(S.g, S.o)) > T.limit - 3 ? s - 2.2 : s; },
    step(g, dt, Z) { for (const p of g.p) { if (R.owed(p) > 0.5) { if (!(p.iceT > g.t)) Z.t[p.o] += dt; } else Z.t[p.o] = 0; } },
    act(g, u, dt) {
      const no = owe(g, u.o) > T.limit; u.cd = 9; u.cdS = (u.cdS || 0) - dt; // cd 9：不用平常那套開火，自己揮
      if (no) { if (!u.sit) { u.sit = g.t; u.swing = null; if (R.sees(g, 1 - u.o, u.x, u.y)) DECK.say(g, 1 - u.o, 'good', '他欠太久沒還，大哥罷工了，快打', u.x, u.y); DECK.say(g, u.o, 'warn', '大哥坐下了：先把錢還清', u.x, u.y); g.p[u.o].stats.sat = (g.p[u.o].stats.sat || 0) + 1; } u.tgt = null; return true; }
      if (u.sit) { u.sit = 0; u.up = g.t + T.rise; } if (u.up > g.t) return true;
      if (u.swing) { const w = u.swing; w.t += dt; if (w.t >= T.wind && !w.hit) { w.hit = true; smash(g, u, w); } if (w.t >= T.wind + 0.25) u.swing = null; return true; }
      if (u.cdS > 0) return false; let e = u.tgt && g.byId.get(u.tgt); if (!e || e.dead || e.hide || R.gap(u, e) > T.reach) { e = null; let b = T.reach; for (const z of g.units) if (z.o !== u.o && !z.dead && !z.hide && !z.air && !z.fly && !z.held) { const s = R.gap(u, z) + (z.k === 'wrk' ? 6 : 0); if (s < b) { b = s; e = z; } } } if (!e) return false;
      const a = DM.atan2(e.y - u.y, e.x - u.x), d = u.r + 20; u.ang = a; u.cdS = T.every; u.swing = { t: 0, a, x: u.x + DM.cos(a) * d, y: u.y + DM.sin(a) * d, b: e.b ? e.id : 0 }; return true;
    },
    icon(c, T2) { T2.big(c, 0, 18, 1.55, () => bro(c, T2, { o: 0, swing: 0.2 })); },
    unit2(T2, u) {
      const g = T2.g, w = u.swing, [x, y] = T2.V(u.x, u.y), us = T2.us; T2.body(u, 1.72, c => bro(c, T2, { o: u.o, sit: !!u.sit, up: u.up > g.t ? (u.up - g.t) / T.rise : 0, walk: u.mv ? u.walk : 0, swing: w ? w.t / T.wind : null, face: Math.cos(T2.VA(u.ang)) < 0 ? -1 : 1, t: T2.still ? 0 : T2.t }));
      if (w && w.hit) { const [a, b] = T2.V(w.x, w.y), q = (w.t - T.wind) / 0.25; T2.c.save(); T2.c.globalAlpha = 1 - q; T2.c.strokeStyle = '#fff3c4'; T2.c.lineWidth = 6 * (1 - q) + 1; T2.c.beginPath(); T2.c.ellipse(a, b, T.area * (0.6 + 0.5 * q), T.area * 0.7 * (0.6 + 0.5 * q), 0, 0, 7); T2.c.stroke(); T2.c.restore(); }
    },
    top(T2, g) { for (const u of g.units) if (u.k === 'bigbro' && !u.dead && T2.see(u.x, u.y)) { const n = owe(g, u.o), [x, y] = T2.V(u.x, u.y), us = T2.us, h = 88 * us, p = g.p[u.o]; if (u.sit) T2.plate(`罷工：先還 ${Math.ceil(R.owed(p))}`, x, y - h - 16 * us, 14 * us, u.o ? '#9ff0c0' : '#ffb0a0'); else if (n > 0) T2.ring(x, y - h - 4 * us, 10 * us, 1 - n / T.limit, n > T.limit - 8 ? '#ff6a5a' : '#ffd36b', String(Math.max(0, Math.ceil(T.limit - n)))); } }, // 圓圈倒數：還有幾秒要坐下
  });
  function smash(g, u, w) { // 掃一下：前面一圈的人都痛，小隻的被打飛
    if (w.b) { const b = g.byId.get(w.b); if (b && !b.dead) R.damage(g, u, b, 1); } for (const e of g.units) if (e.o !== u.o && !e.dead && !e.hide && !e.air && !e.fly && hyp(e.x - w.x, e.y - w.y) < T.area + e.r * 0.5) { R.damage(g, u, e, 1); if (!e.dead && e.k !== 'wrk' && !U[e.k].heavy) { const d = hyp(e.x - u.x, e.y - u.y) || 1; DECK.toss(g, e, e.x + (e.x - u.x) / d * T.fly, e.y + (e.y - u.y) / d * T.fly, { by: 'bigbro', dur: 0.32, h: 16 }); } }
  }
  function bro(c, T2, q) { // 墨鏡、金鍊子、白西裝外套、一根大棒子。坐著：盤腿、雙手抱胸、別過頭
    const { A } = T2, m = A.TEAM[q.o].m, dk = '#241522', sk = '#e8a77c', f = q.face || 1, s = Math.sin((q.walk || 0) * 0.22) * 3, sit = q.sit || q.up > 0.5; c.save(); c.scale(f, 1);
    if (sit) { c.translate(0, 7); A.box(c, -15, 5, 30, 8, dk, 4); A.box(c, -13.4, 6.2, 12, 5, '#4a3f58', 2.5); A.box(c, 1.4, 6.2, 12, 5, '#4a3f58', 2.5); A.el(c, -14, 9, 4, 3, dk); A.el(c, 14, 9, 4, 3, dk); A.line(c, dk, 7, 20, 12, 31, 4); A.line(c, '#b9793f', 4.4, 20, 12, 31, 4); } // 腿盤起來、棒子放地上
    else { A.box(c, -9, 6 + s, 8, 13 - s, dk, 3); A.box(c, 1, 6 - s, 8, 13 + s, dk, 3); A.box(c, -7.4, 7 + s, 5, 9 - s, '#4a3f58', 2); A.box(c, 2.6, 7 - s, 5, 9 + s, '#4a3f58', 2); }
    const v = q.swing; if (!sit) { const a = v == null ? -1.15 : v < 1 ? -1.15 - 1.3 * Math.min(1, v * 1.4) : 0.75; c.save(); c.translate(11, -9); c.rotate(a); A.line(c, dk, 9.4, 3, 0, 17, 0); A.line(c, '#f4f1ea', 6.4, 3, 0, 14, 0); A.line(c, dk, 5.6, 15, 0, 24, 0); A.line(c, dk, 10.4, 25, 0, 42, 0); A.line(c, '#d99a58', 7.4, 25, 0, 42, 0); A.line(c, '#b9793f', 3, 16, 0, 25, 0); A.line(c, '#f0bd80', 2, 27, -1.6, 41, -1.6); A.el(c, 16, 0, 4.6, 4.6, dk); A.el(c, 16, 0, 3.4, 3.4, sk); c.restore(); A.line(c, dk, 9.4, -12, -8, -17, 3); A.line(c, '#f4f1ea', 6.4, -12, -8, -16.4, 1); A.el(c, -17, 5, 4.4, 4.4, dk); A.el(c, -17, 5, 3.2, 3.2, sk); }
    A.box(c, -15, -15, 30, 24, dk, 8); A.box(c, -13.4, -13.4, 26.8, 20.8, '#f4f1ea', 7); A.poly(c, m, -6, -13.4, 6, -13.4, 3.4, 7, -3.4, 7); A.line(c, '#ffd23c', 2, -5.4, -10, -2, -4, 2, -4, 5.4, -10); A.el(c, 0, -3, 2.2, 2.2, '#ffd23c'); A.line(c, '#cfc8bb', 1.6, -7, -13, -4, 7); A.line(c, '#cfc8bb', 1.6, 7, -13, 4, 7);
    if (sit) { A.line(c, dk, 9.6, -13, -7, 6, -1); A.line(c, '#f4f1ea', 6.8, -13, -7, 5, -1.4); A.line(c, dk, 9.6, 13, -7, -6, 0.6); A.line(c, '#fffdf6', 6.8, 13, -7, -5, 0.2); A.el(c, 8, -1.6, 4, 4, dk); A.el(c, 8, -1.6, 2.9, 2.9, sk); A.el(c, -8, 1, 4, 4, dk); A.el(c, -8, 1, 2.9, 2.9, sk); } // 雙手抱胸
    c.save(); c.translate(sit ? -1.5 : 0, -22); if (sit) c.rotate(-0.16); A.el(c, 0, 0, 9.4, 9.6, dk); A.el(c, 0, 0.4, 8, 8, sk); A.box(c, -8.4, -9.4, 16.8, 6, dk, 4); A.el(c, 3, -8.4, 7, 3.6, dk); A.box(c, -7.4, -2.6, 6.6, 4.4, '#120b12', 2); A.box(c, 0.8, -2.6, 6.6, 4.4, '#120b12', 2); A.line(c, '#120b12', 1.6, -1, -1.4, 1, -1.4); A.line(c, '#ffffffaa', 1, -6, -1.6, -4.4, -1.6); A.line(c, dk, 1.7, sit ? -3 : -2.6, sit ? 5.6 : 4.6, 0, sit ? 4.4 : 5, sit ? 3 : 2.8, sit ? 5.6 : 4.4); c.restore();
    if (sit && q.t && Math.sin(q.t * 3) > 0.2) { A.el(c, 13, -27, 2.6, 2.2, '#fff'); A.el(c, 16.4, -30, 1.8, 1.6, '#fff'); } c.restore(); // 哼一口氣
  }
})(this);
