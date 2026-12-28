// 大力士（搬家，兵）：每 4 秒把最靠近的敵人舉過頭頂，丟進自己人堆裡；落地的人暈一下，大家一起打他。
// 一個人就是一張牌。不怕痛、不後退，但手短：射手邊退邊打就拿他沒辦法。
(function (root) {
  const DECK = typeof module !== 'undefined' ? require('./index.js') : root.DECK, { R, U, W, H, hyp } = DECK;
  const T = { every: 4, first: 0.6, reach: 24, run: 120, lift: 0.75, fly: 0.65, high: 42, far: 200, back: 95, again: 12, stun: 1.6, hurt: 16, heavy: 1, call: 150 };
  DECK.add({
    id: 'strongman', name: '大力士', type: 'unit', race: 'haul', cost: 200, sz: [1, 1, 1, 2],
    line: '抓起敵人，丟進你的人堆', beat: '射手站遠一點打他',
    unit: { n: 1, hp: 345, spd: 44, range: 13, every: 0.9, hit: { gun: 10, fast: 10, art: 10, wrk: 9, bld: 10 }, supply: 6, r: 12, sight: 200, like: 'gun', bold: true },
    when: S => (S.T < 30 ? 0.4 : S.army.length < 3 ? 0.7 : 1.2), // 有自己人在旁邊才丟得進人堆
    want: S => 2.3 + (S.army.length > 4 ? 0.6 : 0) + (S.danger ? 0.5 : 0) - ((S.P.known.art || 0) > S.kn * 0.5 ? 0.5 : 0),
    act(g, u, dt, d) {
      u.cdT = (u.cdT ?? T.first) - dt; const q = u.grab;
      if (q) { // 舉著人：站定，舉到頭上，然後丟
        const e = g.byId.get(q.id); u.mv = false; u.tgt = null; if (!e || e.dead || e.held !== u.id) { u.grab = null; return true; }
        q.t += dt; const v = Math.min(1, q.t / T.lift); e.x += (u.x - e.x) * Math.min(1, dt * 9); e.y += (u.y - e.y) * Math.min(1, dt * 9); e.z = T.high * v; if (q.t < T.lift) return true;
        const p = where(g, u); u.grab = null; u.throwT = g.t; u.ang = DECK.DM.atan2(p.y - u.y, p.x - u.x); DECK.toss(g, e, p.x, p.y, { by: 'strongman', from: u.id, dur: T.fly, h: 46 }); return true;
      }
      if (u.cdT > 0) return false;
      let e = null, b = T.run; for (const z of g.units) if (z.o !== u.o && z.k !== 'wrk' && !z.dead && !z.hide && !z.air && !z.fly && !z.held && !(g.t - (z.tossT ?? -99) < T.again)) { const s = R.gap(u, z); if (s < b && R.sees(g, u.o, z.x, z.y)) { b = s; e = z; } }
      u.rush = false; if (!e) return false; if (b > T.reach) { u.rush = true; u.tgt = e.id; R.moveTo(g, u, e.x, e.y, dt); return true; } /* 手癢了：衝過去抓 */ u.cdT = T.every; e.tossT = g.t; u.ang = DECK.DM.atan2(e.y - u.y, e.x - u.x);
      if (U[e.k].heavy) { DECK.stun(g, e, T.heavy); R.fx(g, { k: 'ring', x: e.x, y: e.y, r: 30, o: u.o, life: 0.4 }); u.pushT = g.t; return true; } // 太重：只推倒一下
      e.held = u.id; e.dodge = null; e.wp = null; e.tgt = null; e.x0 = e.x; u.grab = { id: e.id, t: 0 }; return true;
    },
    pace: (g, u) => (u.rush ? 2.2 : 1), // 平常跟槍兵一樣快，不然他會自己先到、後面沒有人堆可以丟；看到人才衝
    land(g, u, f) { // 落地：痛一下、暈一下，旁邊的自己人都轉過來打他
      const a = g.byId.get(f.from), o = 1 - u.o; DECK.stun(g, u, T.stun); R.fx(g, { k: 'ring', x: u.x, y: u.y, r: 26, o, life: 0.35 }); R.damage(g, { b: false, o, k: 'strongman', id: f.from, x: u.x, y: u.y, ...(a ? { sq: a.sq } : {}) }, u, T.hurt / 10); g.p[o].stats.tossed = (g.p[o].stats.tossed || 0) + 1;
      if (!u.dead) for (const m of DECK.men(g, o, u.x, u.y, T.call)) if (!m.grab) { m.tgt = u.id; m.acq = 0.6; }
    },
    icon(c, T2) { T2.big(c, 0, 26, 1.35, () => man(c, T2, { o: 0, up: 1, walk: 0 })); c.save(); c.translate(0, -40); c.rotate(0.12); c.scale(3, 3); T2.A.unit(c, 'gun', 1, {}); c.restore(); },
    unit2(T2, u) { T2.body(u, 1.12, c => { const v = u.grab ? Math.min(1, u.grab.t / T.lift * 1.6) : Math.max(0, 1 - (T2.g.t - (u.throwT ?? -9)) * 3); man(c, T2, { o: u.o, up: v, walk: u.mv ? u.walk : 0, shot: u.shot > 0, face: Math.cos(T2.VA(u.ang)) < 0 ? -1 : 1, push: T2.g.t - (u.pushT ?? -9) < 0.4 }); }); },
  });
  function where(g, u) { // 丟到哪：後面自己人最多的地方；沒有自己人就往自己家的方向丟
    const L = DECK.men(g, u.o, u.x, u.y, T.far).filter(m => m !== u), h = g.p[u.o].home; let x, y;
    if (L.length) { let b = null, bn = -1; for (const m of L) { const n = L.reduce((s, z) => s + (hyp(z.x - m.x, z.y - m.y) < 60 ? 1 : 0), 0) - hyp(m.x - u.x, m.y - u.y) / 400; if (n > bn) { bn = n; b = m; } } x = b.x; y = b.y; } else { x = h.x; y = h.y; }
    const d = hyp(x - u.x, y - u.y) || 1, k = L.length ? (d < 45 ? 60 / d : 1) : T.back / d; return { x: u.x + (x - u.x) * k, y: u.y + (y - u.y) * k };
  }
  function man(c, T2, q) { // 光頭、大鬍子、背心、兩隻粗手臂。up：手舉多高
    const { A } = T2, m = A.TEAM[q.o].m, sk = '#f0b184', dk = '#241522', s = Math.sin(q.walk * 0.35) * 3.2, f = q.face || 1, up = q.up || 0, py = q.shot || q.push ? 5 : 0; c.save(); c.scale(f, 1);
    A.box(c, -8, 6 + s, 7, 12 - s, dk, 3); A.box(c, 1, 6 - s, 7, 12 + s, dk, 3); A.box(c, -6.6, 7 + s, 4.4, 9 - s, '#5a4a6a', 2); A.box(c, 2.4, 7 - s, 4.4, 9 + s, '#5a4a6a', 2); // 腿
    for (const a of [-1, 1]) { const x0 = a * 11, y0 = -8, x1 = a * (15 - up * 3) + (a > 0 ? py : 0), y1 = 3 - up * 27 - (a > 0 ? py : 0); A.line(c, dk, 9, x0, y0, x1, y1); A.line(c, sk, 6, x0, y0, x1, y1); A.el(c, x1, y1, 5, 5, dk); A.el(c, x1, y1, 3.8, 3.8, sk); } // 手
    A.box(c, -13, -14, 26, 23, dk, 8); A.box(c, -11.4, -12.4, 22.8, 19.8, m, 7); A.box(c, -4.5, -12.4, 9, 9, sk, 4); A.box(c, -11.4, 3, 22.8, 4, '#ffd84a', 1); // 身體、腰帶
    A.el(c, 0, -20, 9, 9, dk); A.el(c, 0, -20, 7.6, 7.6, sk); A.box(c, -6.4, -18.5, 12.8, 6, '#7a4226', 3); A.box(c, -2.6, -18, 5.2, 1.8, dk, 1); A.el(c, -2.8, -21.6, 1.2, 1.4, dk); A.el(c, 2.8, -21.6, 1.2, 1.4, dk); c.restore(); // 頭、鬍子、眼睛
  }
})(this);
