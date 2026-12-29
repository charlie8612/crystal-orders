// 臨時工（借家，兵）：六個人從你最前面的人身邊冒出來，馬上能打，15 秒就下班。頭上有圓圈倒數，兩邊都看得到。
// 破法是退開等他們下班，所以副官看到倒數、又打不過，會自己先退（玩家和電腦同一套，寫在 step）。
(function (root) {
  const DECK = typeof module !== 'undefined' ? require('./index.js') : root.DECK, { R, U, DM, hyp } = DECK;
  const T = { sec: 15, back: 185, near: 185, lose: 0.8, hold: 330 };
  const front = (g, o) => { // 最前面的人：離看得到的敵人最近的那個；看不到敵人就是走最遠的那個
    const L = g.units.filter(u => u.o === o && u.k !== 'wrk' && u.k !== 'temps' && !u.dead && !u.air && !u.hide && !u.fly && !u.held), h = g.p[1 - o].home; if (!L.length) return null; let b = null, bs = 1e9; const E = g.units.filter(e => e.o !== o && e.k !== 'wrk' && !e.dead && !e.hide && R.sees(g, o, e.x, e.y));
    for (const u of L) { const s = E.length ? Math.min(...E.map(e => hyp(e.x - u.x, e.y - u.y))) : 2000 + hyp(h.x - u.x, h.y - u.y); if (s < bs) { bs = s; b = u; } } return { u: b, d: E.length ? bs : 1e9, e: E.length ? E.reduce((m, e) => (hyp(e.x - b.x, e.y - b.y) < hyp(m.x - b.x, m.y - b.y) ? e : m)) : null };
  };
  DECK.add({
    id: 'temps', name: '臨時工', type: 'unit', race: 'debt', cost: 120, sz: [5, 6, 7, 9],
    line: S => { const f = S && front(S.g, S.o); return S && !S.danger && !(f && f.d < 330) ? '附近沒敵人，現在叫會白費' : '馬上從前線冒出來，打 15 秒下班'; }, beat: '看頭上的倒數，退開等他們下班',
    unit: { n: 6, cost: 26, hp: 30, spd: 60, range: 62, every: 0.8, hit: { gun: 3.8, fast: 6, art: 5, wrk: 5, bld: 5 }, supply: 0, r: 7, sight: 170, like: 'gun', bold: true },
    ok: () => true, when: S => { const f = front(S.g, S.o); return f && f.d < 260 ? 2 : S.danger ? 1.2 : S.P.out().length ? 0.6 : 0.12; }, // 快打起來的時候才容易發到
    want: S => { const f = front(S.g, S.o), r = S.P.fight(); return f && f.d < 210 ? (r != null && r > 2.2 ? 1.6 : 3.9) : S.danger ? 1.2 : 0.2; },
    buy(S) {
      const { g, o } = S, e = DECK.pay(g, o, 120); if (e) return '錢還不夠，現在叫不到人'; /* 不能存錢等：存夠的時候仗早打完了 */ const f = front(g, o), h = g.p[o].home, dir = o ? -1 : 1, a = f ? f.u : { x: h.x + dir * 90, y: h.y, ord: { t: 'idle' }, sq: 'def' }, n = S.v || 6, out9 = !!f && (a.sq === 'atk' || S.P.bases().every(b => hyp(b.x - a.x, b.y - a.y) > 430)) /* 從前線冒出來的就是主力，不算守家：以前跟著騷擾隊來的一秒後掉回「守家」，人在他家門口，進也沒得按、退也沒得按（22 秒） */, to = f && f.e && f.d < 420 ? f.e : null, L = [];
      for (let i = 0; i < n; i++) { const w = i * 1.047 + 0.5, q = R.freeNear(g, a.x + DM.cos(w) * 32, a.y + DM.sin(w) * 32), u = R.spawn(g, o, 'temps', q.x, q.y); u.until = g.t + T.sec; u.sq = out9 ? 'atk' : 'def'; u.on = out9; u.old = true; u.ang = to ? DM.atan2(to.y - u.y, to.x - u.x) : a.ang || 0; u.ord = to ? { t: 'amove', x: to.x, y: to.y, gx: to.x, gy: to.y } : a.ord.t === 'idle' ? { t: 'idle', x: q.x, y: q.y } : { ...a.ord, grp: null }; L.push(u); }
      if (out9 && !S.P.out().length) { const t = to || g.p[1 - o].home, k = L.map(u => u.ord); S.P.march(null, { x: t.x, y: t.y }, 0, true, 'push'); L.forEach((u, i) => { u.on = true; if (to) u.ord = k[i]; }); } /* 外面本來沒有主力（只有騷擾隊）：他們自己就是主力，不然副官會收回家 */
      R.fx(g, { k: 'ring', x: a.x, y: a.y, r: 46, o, life: 0.5 }); g.p[o].stats.made += n; DECK.st(g, 'temps').pop = { x: a.x, y: a.y, t: g.t, o }; return null;
    },
    act(g, u) { if (g.t < u.until) return false; const Z = DECK.st(g, 'temps'); (Z.bye = (Z.bye || []).filter(q => g.t - q.t < 1.2)).push({ x: u.x, y: u.y, t: g.t, o: u.o }); DECK.leave(g, u); return true; }, // 下班：自己走掉，不算被打倒
    step(g, dt, Z) { // 對面的副官：看到倒數、旁邊的人又打不過，就先退開；在自己家或碉堡旁邊不退
      if (g.tick % 15) return; for (const o of [0, 1]) { const L = g.units.filter(u => u.k === 'temps' && u.o === o && !u.dead); if (!L.length) continue; const left = L[0].until - g.t; if (left < 2.5) continue; const x = L.reduce((s, u) => s + u.x, 0) / L.length, y = L.reduce((s, u) => s + u.y, 0) / L.length, E = DECK.men(g, 1 - o, x, y, T.near).filter(u => u.k !== 'temps' && !u.fly && !u.held && !U[u.k].heavy); if (!E.length) continue;
        if (g.blds.some(b => b.o !== o && b.up && !b.dead && (b.k === 'tur' || DECK.B[b.k].base) && hyp(b.x - x, b.y - y) < T.hold)) continue; if (DECK.sum(DECK.men(g, 1 - o, x, y, T.near + 60)) > DECK.sum(DECK.men(g, o, x, y, T.near)) * T.lose) continue;
        for (const u of E) { const d = hyp(u.x - x, u.y - y) || 1, h = g.p[u.o].home, k = hyp(h.x - u.x, h.y - u.y) || 1; DECK.dodge(g, u, u.x + ((u.x - x) / d * 0.7 + (h.x - u.x) / k * 0.6) * T.back, u.y + ((u.y - y) / d * 0.7 + (h.y - u.y) / k * 0.6) * T.back, Math.min(left, 1.8)); } Z.fled = (Z.fled || 0) + 1; }
    },
    icon(c, T2) { for (const [x, y, s] of [[-30, 2, 1], [30, 2, 1], [0, 20, 1.25]]) T2.big(c, x, y, s, () => guy(c, T2, 0, 0, 0)); T2.ring(0, -44, 17, 0.7, '#ffd36b', '15'); },
    unit2(T2, u) {
      T2.body(u, 0.8, c => guy(c, T2, u.o, u.mv ? u.walk : 0, u.shot, Math.cos(T2.VA(u.ang)) < 0 ? -1 : 1)); const v = (u.until - T2.g.t) / T.sec, [x, y] = T2.V(u.x, u.y); T2.ring(x, y - 33 * T2.us, 5.2 * T2.us, v, v < 0.25 ? '#ff6a5a' : '#ffd36b'); // 每個人頭上一個圓圈倒數
    },
    top(T2, g) { const Z = g.dk.by.temps; if (!Z) return; const c = T2.c, us = T2.us; // 冒出來：煙；下班：安全帽往上丟
      for (const q of Z.bye || []) { const t = (g.t - q.t) / 1.1; if (t > 1 || !T2.see(q.x, q.y)) continue; const [x, y] = T2.V(q.x, q.y); c.globalAlpha = 1 - t * t; hat(c, T2, x, y - (14 + 40 * t - 26 * t * t) * us, us * 1.3); c.globalAlpha = 1; } const b = Z.bye && Z.bye[0]; if (b && g.t - b.t < 1.1 && T2.see(b.x, b.y)) { const [x, y] = T2.V(b.x, b.y); T2.plate('下班了', x, y - 54 * us, 13 * us, '#ffd36b'); }
      const left = [0, 1].map(o => g.units.filter(u => u.k === 'temps' && u.o === o && !u.dead && T2.see(u.x, u.y))); for (const L of left) if (L.length) { const x = L.reduce((s, u) => s + T2.V(u.x, u.y)[0], 0) / L.length, y = Math.min(...L.map(u => T2.V(u.x, u.y)[1])); T2.plate(`${Math.ceil(L[0].until - g.t)} 秒下班`, x, y - 60 * us, 12 * us, L[0].o ? '#ffb0a0' : '#ffd36b'); }
    },
  });
  function hat(c, T2, x, y, s) { const { A } = T2; c.save(); c.translate(x, y); c.scale(s, s); A.el(c, 0, 0, 8.4, 6.2, '#241522'); A.el(c, 0, -0.4, 7, 5, '#ffd23c'); A.box(c, -9, 1, 18, 3, '#241522', 1.5); A.box(c, -8, 1.4, 16, 1.8, '#ffb400', 1); c.restore(); }
  function guy(c, T2, o, walk, shot, f = 1) { // 黃安全帽、反光背心、手上一把扳手
    const { A } = T2, m = A.TEAM[o].m, dk = '#241522', s = Math.sin(walk * 0.4) * 2.6; c.save(); c.scale(f, 1); A.box(c, -6, 5 + s, 5, 9 - s, dk, 2); A.box(c, 1, 5 - s, 5, 9 + s, dk, 2);
    const w = shot > 0 ? -7 : 0; A.line(c, dk, 5.6, 7, -3, 12, 1 + w); A.line(c, '#f0b184', 3.4, 7, -3, 12, 1 + w); A.line(c, dk, 4.4, 12, 1 + w, 15, -8 + w); A.line(c, '#cfd8e6', 2.4, 12, 1 + w, 15, -8 + w); A.el(c, 15, -9 + w, 3, 3, dk); A.el(c, 15, -9 + w, 1.8, 1.8, '#cfd8e6');
    A.box(c, -8.4, -8, 16.8, 15, dk, 5); A.box(c, -7, -6.6, 14, 12.2, m, 4); A.box(c, -7, -1.4, 14, 2.6, '#e8ff5a', 0); A.el(c, 0, -13, 7, 7, dk); A.el(c, 0, -12.6, 5.6, 5.6, '#f0b184'); A.el(c, -2, -12, 1, 1.2, dk); A.el(c, 2.4, -12, 1, 1.2, dk); hat(c, T2, 0, -16.6, 0.92); c.restore();
  }
})(this);
