// 撒錢（借家，魔法，停手類）：一把錢丟到敵人前排腳下，他們蹲下來撿 4 秒，不打也不走；撿完錢真的歸他。
// 撿到的錢先放在身上（頭上有一枚錢），8 秒後才真的歸他；在那之前打倒他，那一份就飛回來給你。所以丟完要馬上打，或馬上跑。
// 破法：只有前面 7 個會撿，人多的話後排照打；大隻的彎不下腰。（試過「分兩批走」：反而更慘，先到的那批全部蹲下被打光）
(function (root) {
  const DECK = typeof module !== 'undefined' ? require('./index.js') : root.DECK, { R, U, W, H, hyp } = DECK;
  const T = { cost: 80, sec: 4, keep: 8, air: 0.45, r: 82, most: 7, slack: 22 };
  const fat = k => U[k].heavy || U[k].hp >= 300; // 大隻的：大力士、大哥這種
  const can = u => u.k !== 'wrk' && !u.dead && !u.air && !u.hide && !u.fly && !u.held && !u.card && !u.raw && !fat(u.k) && !u.coin; // 會彎腰的
  const near = (L, x, y, r) => L.filter(u => hyp(u.x - x, u.y - y) < r);
  DECK.add({
    id: 'coins', name: '撒錢', type: 'spell', race: 'debt', cost: T.cost, radius: T.r, calm: true, ask: '點敵人腳下，把錢撒過去',
    line: '敵人蹲下撿 4 秒，打倒就拿回來', beat: '只有前面 7 個會撿：後排照打；大隻的彎不下腰',
    when: S => (S.P.fight() != null || S.danger ? 1.6 : S.army.length > 3 ? 0.7 : 0.3), want: S => 1.6 + (S.danger ? 1 : 0) + (S.P.out().length ? 0.6 : 0) + (S.kn > S.V ? 0.4 : 0),
    place(S, pt) { return near(S.foes.filter(can), pt.x, pt.y, T.r + T.slack).length ? null : S.foes.some(u => fat(u.k) && hyp(u.x - pt.x, u.y - pt.y) < T.r) ? '大隻的彎不下腰，丟小隻的' : '要丟在敵人的兵腳下'; },
    cast(S, x, y) { const { g, o } = S, Z = DECK.st(g, 'coins'); (Z.L = Z.L || []).push({ id: g.nid++, o, x, y, t0: g.t, t: g.t + T.air, end: g.t + T.air + T.sec }); return null; },
    step(g, dt, Z) {
      if (!Z.L || !Z.L.length) return; for (const q of Z.L) {
        if (!q.down) { if (g.t < q.t) continue; q.down = true; const mine = g.units.filter(u => u.o === q.o && u.k !== 'wrk' && !u.dead && hyp(u.x - q.x, u.y - q.y) < 330), E = near(g.units.filter(u => u.o !== q.o && can(u)), q.x, q.y, T.r + T.slack).map(u => [mine.length ? Math.min(...mine.map(m => hyp(m.x - u.x, m.y - u.y))) : hyp(u.x - q.x, u.y - q.y), u]).sort((a, b) => a[0] - b[0] || a[1].id - b[1].id).slice(0, T.most).map(z => z[1]); // 前排（離我們最近的）先撿
          if (!E.length) { give(g, q.o, T.cost, q.x, q.y); q.done = true; continue; } q.n = E.length; q.back = 0; q.ids = E.map(u => u.id); for (const u of E) { DECK.stun(g, u, T.sec); u.bow = q.end; u.coin = q.id; u.dodge = null; } g.p[q.o].stats.bribed = (g.p[q.o].stats.bribed || 0) + E.length; if (R.sees(g, 1 - q.o, q.x, q.y)) DECK.say(g, 1 - q.o, 'warn', `他撒錢，${E.length} 個兵蹲下去撿了`, q.x, q.y); R.fx(g, { k: 'ring', x: q.x, y: q.y, r: T.r, o: q.o, life: 0.4 }); continue; }
        const v = T.cost / q.n; q.ids = q.ids.filter(i => { const u = g.byId.get(i); if (!u || u.dead) { const at = (q.px && q.px[i]) || [q.x, q.y]; /* 剛蹲下那一步就倒了：還沒記過位置 */ q.back++; give(g, q.o, v, at[0], at[1]); (Z.fly = (Z.fly || []).filter(z => g.t - z.t < 1)).push({ x: at[0], y: at[1], t: g.t, o: q.o }); return false; } if (u.fly || u.held) u.bow = 0; if (g.t >= q.end + T.keep) { u.coin = 0; give(g, u.o, v, u.x, u.y); return false; } (q.px = q.px || {})[i] = [u.x, u.y]; return true; });
        if (!q.ids.length) q.done = true;
      } if (Z.L.some(q => q.done)) Z.L = Z.L.filter(q => !q.done);
    },
    aim: (g, a, e, s) => (e.coin && !a.b ? s - 30 - 30 * (1 - e.hp / e.max) : s), // 先打身上有錢的：打倒了錢會回來
    aim2(S) { // 電腦丟哪：前排擠在一起、正在打我們的那幾個；自己人要夠多才有人去打蹲著的，不然就是快被追上、要逃
      const { g, army } = S, E = S.foes.filter(can); if (E.length < 3) return null; const hot = army.filter(u => !u.card && E.some(e => hyp(e.x - u.x, e.y - u.y) < 150)); if (hot.length < 2) return null; let b = null, bs = 0;
      for (const e of E) { if (!hot.some(u => hyp(e.x - u.x, e.y - u.y) < 140)) continue; const L = near(E, e.x, e.y, T.r).slice(0, T.most), x = L.reduce((s, u) => s + u.x, 0) / L.length, y = L.reduce((s, u) => s + u.y, 0) / L.length, n = Math.min(T.most, near(E, x, y, T.r).length); if (n > bs) { bs = n; b = { x: Math.round(x), y: Math.round(y) }; } }
      if (!b || this.place(S, b)) return null; const run = hot.filter(u => u.ord.t === 'move').length > hot.length / 2, near2 = near(E, b.x, b.y, 230).length; if (run) return bs > 2 ? b : null; return bs >= (S.T - (S.p.pocket ? S.p.pocket.t : 0) > 40 ? 3 : 4) && hot.length >= 4 && bs >= near2 * 0.4 ? b : null;
    },
    icon(c, T2) { const { A } = T2; A.poly(c, '#241522', -34, -4, -46, 44, -20, 58, 20, 58, 46, 44, 34, -4, 14, -22, -14, -22); A.poly(c, '#c98a4a', -29, -2, -40, 41, -18, 52, 18, 52, 40, 41, 29, -2, 12, -17, -12, -17); A.box(c, -18, -30, 36, 13, '#241522', 6); A.box(c, -15, -27, 30, 7, '#ff6b6b', 3); for (const [x, y, r] of [[-46, -34, 14], [-14, -56, 15], [24, -50, 13], [50, -22, 14], [0, 20, 17]]) coin(c, T2, x, y, r); },
    ground(T2, g) { const Z = g.dk.by.coins; if (!Z) return; for (const q of Z.L || []) if (q.down && g.t < q.end && T2.see(q.x, q.y)) for (let i = 0; i < 16; i++) { const a = i * 2.39996, r = T.r * 0.92 * Math.sqrt((i + 0.5) / 16), [x, y] = T2.V(q.x + Math.cos(a) * r, q.y + Math.sin(a) * r), left = (q.end - g.t) / T.sec; if (i / 16 < left) coin(T2.c, T2, x, y, 5.4 * T2.us); } },
    top(T2, g) { const Z = g.dk.by.coins; if (!Z) return; const c = T2.c, us = T2.us; for (const q of Z.L || []) { const [x, y] = T2.V(q.x, q.y); if (!q.down && !T2.see(q.x, q.y)) continue; if (!q.down) { const v = 1 - (q.t - g.t) / T.air; T2.shade(x, y, T.r, v); for (let i = 0; i < 9; i++) { const a = i * 0.7 + v * 5, d = T.r * v * 0.8; coin(c, T2, x + Math.cos(a) * d, y - (1 - v) * 190 + Math.sin(a) * d * 0.7, 6 * us); } continue; }
        for (const i of q.ids || []) { const u = g.byId.get(i); if (!u) continue; if (!T2.see(u.x, u.y)) continue; const [a, b] = T2.V(u.x, u.y), k = T2.still || g.t > q.end ? 0 : Math.abs(Math.sin(T2.t * 6 + i)) * 5; coin(c, T2, a, b - (u.r + 13) * us - k, 5.2 * us); } const L = (q.ids || []).map(i => g.byId.get(i)).filter(Boolean); if (L.length && g.t < q.end) { const my = Math.min(...L.map(u => T2.V(u.x, u.y)[1])) - 40 * us, n = q.end - g.t; T2.ring(x, my, 16, n / T.sec, '#ffd23c', String(Math.ceil(n))); T2.plate(q.o ? '蹲著撿錢' : '在撿錢，快打', x, my - 37, 13, '#ffe08a'); } }
      for (const q of Z.fly || []) { const s = (g.t - q.t) / 0.9; if (s > 1 || !(q.o === 0 || T2.see(q.x, q.y))) continue; const [x, y] = T2.V(q.x, q.y); c.globalAlpha = 1 - s * s; coin(c, T2, x, y - s * 60, 8 * us); if (!q.o) T2.text('拿回來', x, y - s * 60 - 34 * us, 13, '#ffe08a', '#1e111e'); c.globalAlpha = 1; } },
  });
  function give(g, o, v, x, y) { const p = g.p[o]; p.gold += v; p.pops.push({ x, y, n: Math.round(v), t: g.t, pack: true }); } // 錢進誰的口袋，頭上跳 +N
  function coin(c, T2, x, y, r) { const { A } = T2; A.el(c, x, y, r * 1.22, r * 1.22, '#241522'); A.el(c, x, y, r, r, '#ffc21a'); A.el(c, x - r * 0.12, y - r * 0.14, r * 0.66, r * 0.66, '#ffe36b'); A.box(c, x - r * 0.16, y - r * 0.45, r * 0.3, r * 0.8, '#c98a00', 1); }
})(this);
