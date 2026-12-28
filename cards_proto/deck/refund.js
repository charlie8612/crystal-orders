// 退貨（搬家，魔法）：最近一分鐘搬回來的東西，錢退掉，東西從天上丟回去砸他。最多六件；剛扛走過房子的話，多送半座。
// 你要決定的：這些東西留著換錢，還是丟回去。東西落地後會變成他的包裹：打贏了可以再搬一次，打輸了他就撿回去。
// 影子會跟著人跑，最後一秒才定住。破法：散開站，一件就只砸到一個；沒在打的人，影子定住以後走開就沒事；正在打的人走不開。
(function (root) {
  const DECK = typeof module !== 'undefined' ? require('./index.js') : root.DECK, { R, U, B, DM, W, H, hyp, clamp } = DECK;
  const T = { keep: 60, min: 3, max: 6, wait: 3, lock: 1, gap: 0.2, r: 28, ring: 52, hurt: 74, half: 40, back: 0.6, flat: 0.7 };
  const st = g => { const Z = DECK.st(g, 'refund'); if (!Z.got) Object.assign(Z, { got: [[], []], car: [], n: [0, 0], L: [] }); return Z; };
  const last = (g, o) => st(g).got[o].filter(q => g.t - q.t < T.keep).slice(-T.max), sum = L => Math.round(L.reduce((s, q) => s + q.v, 0) / 5) * 5;
  const house = (g, o) => { const M = DECK.moveout, l = M ? M.st(g).got[o] : []; return l.filter(q => g.t - q.t < T.keep && !q.sent).pop(); }; // 一分鐘內扛回來的房子
  const kind = q => { const v = q.v / Math.max(1, q.n || 1); return q.o < 0 ? 'junk' : v >= 60 ? 'tube' : v >= 31 ? 'wheel' : 'hat'; };
  DECK.U.refund = { name: '退貨', cost: 0, supply: 0, hit: { gun: 1, fast: 1, art: 1, wrk: 1, bld: 0.4 }, good: [], sight: 0, r: 1, range: 0, spd: 0, like: 'gun', hp: 1 }; // 只給傷害計算用
  DECK.add({
    id: 'refund', name: '退貨', type: 'spell', race: 'haul', cost: 150, radius: 94,
    hint2: '一分鐘內搬回 3 件東西之後，先去打贏一場',
    line(S) { if (!S) return '剛搬回來的東西，丟回去砸他'; const L = last(S.g, S.o); return `剛賺的錢退掉，${L.length}${house(S.g, S.o) ? ' 件加半座' : ' 件東西'}砸他`; }, beat: '看到影子就散開，落地的東西撿回去',
    price: S => { const L = last(S.g, S.o); return L.length ? sum(L) : 150; }, // 賺多少就退多少
    when(S) { const n = last(S.g, S.o).length; return n < T.min ? 0 : (S.danger || S.P.fight() != null ? 1.5 : 0.6) + (n > 4 ? 0.3 : 0); },
    ok: S => last(S.g, S.o).length >= T.min,
    want(S) { const n = last(S.g, S.o).length; return n < T.min ? 0 : 1.1 + n * 0.2 + (S.danger ? 0.7 : 0) + (S.P.fight() != null ? 0.5 : 0) + (house(S.g, S.o) ? 0.4 : 0); },
    buy(S) { const { g, o } = S, L = last(g, o), h = house(g, o); if (L.length < T.min) return '最近搬回來的東西不夠'; const e = DECK.pay(g, o, sum(L)); if (e) return e; const Z = st(g); Z.got[o] = Z.got[o].filter(q => !L.includes(q)); if (h) h.sent = true; S.p.pocket = { id: 'refund', sz: S.sz, t: g.t, items: [...L.map(q => ({ k: kind(q), v: q.v })), ...(h ? [{ k: 'half', b: h.k, v: 0 }] : [])] }; return null; },
    place: (S, pt) => (pt.x < 10 || pt.y < 10 || pt.x > W - 10 || pt.y > H - 10 ? '丟到地圖外面了' : null),
    cast(S, x, y) {
      const { g, o } = S, Z = st(g), L = (S.p.pocket && S.p.pocket.items) || [0, 0, 0].map(() => ({ k: 'hat', v: 50 })), n = L.length, big = L.findIndex(q => q.k === 'half'), l = big > 0 ? [L[big], ...L.filter((_, i) => i !== big)] : L; // 半座房子掉在正中間
      const q = { o, x, y, t0: g.t, t: g.t + T.wait, end: g.t + T.wait + (n - 1) * T.gap, hit: 0, I: spots(g, o, x, y, n).map(([a, b, id], i) => ({ ...l[i], x: a, y: b, id, r: l[i].k === 'half' ? T.half : T.r, t: g.t + T.wait + i * T.gap })) }; Z.L.push(q); const s = g.p[o].stats; s.refunds = (s.refunds || 0) + 1; s.refN = (s.refN || 0) + n; return null;
    },
    step(g, dt, Z0) {
      if (!g.race) return; const Z = st(g); void Z0;
      for (const o of [0, 1]) if (g.p[o].race === 'haul') { const n = g.p[o].stats.hauls || 0; if (n !== Z.n[o]) { Z.n[o] = n; for (const q of Z.car) if (q.w === o && !g.packs.some(p => p.id === q.id)) Z.got[o].push({ v: q.v, n: q.n, o: q.o, t: g.t }); Z.got[o] = Z.got[o].slice(-12); } } // 記下剛搬到家的東西
      Z.car = []; for (const q of g.packs) if (q.by && !q.done) { const u = g.byId.get(q.by); if (u) Z.car.push({ id: q.id, w: u.o, v: q.v, n: q.n, o: q.o }); }
      if (!Z.L.length) return; for (const q of Z.L) {
        for (const z of q.I) if (!z.down && z.id && g.t < q.t - T.lock) { let u = g.byId.get(z.id); if (!u || u.dead || u.air || u.hide || u.held) { u = g.units.filter(e => e.o !== q.o && e.k !== 'wrk' && !e.dead && !e.air && !e.hide && hyp(e.x - z.x, e.y - z.y) < 70 && !q.I.some(p => p.id === e.id)).sort((a, b) => hyp(a.x - z.x, a.y - z.y) - hyp(b.x - z.x, b.y - z.y) || a.id - b.id)[0]; z.id = u ? u.id : 0; } if (u) { z.x = u.x; z.y = u.y; } } // 影子跟著人跑，最後一秒才定住
        if (g.tick % 3 === 0 && g.t < q.end) for (const u of g.units) { if (u.dead || u.dodge || u.fly || u.held || u.air || u.hide || u.task || u.lure || u.tour || DECK.busy(g, u)) continue; if (g.t < q.t - T.lock || !q.I.some(p => !p.down && hyp(u.x - p.x, u.y - p.y) < p.r + 6)) continue; let b = null, bd = 0; for (let k = 0; k < 24; k++) { const a = (k % 12) * 0.5236 + u.id, d = k < 12 ? 36 : 62, x = u.x + DM.cos(a) * d, y = u.y + DM.sin(a) * d, m = Math.min(12, ...q.I.map(p => (p.down ? 99 : hyp(x - p.x, y - p.y) - p.r))) - (k < 12 ? 0 : 5) - (g.block[R.cellOf(clamp(x, 1, W - 1), clamp(y, 1, H - 1))] ? 40 : 0); if (!b || m > bd) { bd = m; b = [x, y]; } } DECK.dodge(g, u, b[0], b[1], Math.max(0.4, q.end - g.t)); } // 沒在打的人，定住之後走開就好
        for (const z of q.I) if (!z.down && g.t >= z.t) land(g, q, z); }
      Z.L = Z.L.filter(q => g.t < q.end + 1.2);
    },
    aim2(S) { // 電腦丟哪：正在打、站著不動的人堆，而且我這邊有人擋著他（不然三秒後他已經走了）；自己人多的地方不丟
      const { g, o } = S, k = S.p.pocket, n = k && k.items ? k.items.length : 4, L = S.foes.filter(e => DECK.busy(g, e) && !e.mv && !(e.stun > g.t)); if (L.length < 2) return null; let best = null, bn = 0; const r = T.ring + T.r - 8;
      for (const e of L) for (const f of L) { if (f.id < e.id || hyp(e.x - f.x, e.y - f.y) > r * 1.8) continue; const x = (e.x + f.x) / 2, y = (e.y + f.y) / 2, In = L.filter(u => hyp(u.x - x, u.y - y) < r), a = In.length - S.army.filter(u => hyp(u.x - x, u.y - y) < r).length * 0.8; if (a > bn && !this.place(S, { x, y })) { const A = S.army.filter(u => hyp(u.x - x, u.y - y) < 280); if (DECK.sum(A) > DECK.sum(In) * 0.45 && DECK.sum(A) < DECK.sum(In) * 3) { bn = a; best = { x: Math.round(x), y: Math.round(y) }; } } }
      return bn >= (g.t - (k ? k.t : 0) > 35 ? 2 : n > 4 ? 4 : 3) ? best : null; },
    late(S) { const e = S.foes.filter(u => DECK.busy(S.g, u))[0] || S.foes[0]; return e ? { x: Math.round(e.x), y: Math.round(e.y) } : null; },
    icon(c, T2) { thing(c, T2, 'hat', 1, -26, 14, 2.3, -0.5); thing(c, T2, 'wheel', 1, 28, 20, 2.1, 0.3); thing(c, T2, 'tube', 1, 4, -24, 1.9, 0.5); for (const x of [-46, 0, 46]) T2.A.line(c, '#241522', 6, x, -62, x, -48); T2.A.el(c, 0, 52, 46, 9, '#241522aa'); },
    top(T2, g) {
      const Z = g.dk.by.refund; if (!Z || !Z.L) return; const c = T2.c, us = T2.us; for (const q of Z.L) { const [X, Y] = T2.V(q.x, q.y); for (const z of q.I) { const [x, y] = T2.V(z.x, z.y), left = z.t - g.t; if (left > 0) { dim(c, T2, x, y, z.r, 1 - Math.min(1, left / T.wait), q.t - g.t < T.lock); if (left < 0.5) { const h = left / 0.5; thing(c, T2, z.k, 1 - q.o, x, y - h * 430, us * 1.5, h * 7 + z.x, z.b); } } else if (left > -1.1 && T2.see(z.x, z.y)) { const s = -left / 1.1, hop = Math.abs(Math.cos(s * 7)) * (1 - s) * 26; c.save(); c.globalAlpha = Math.min(1, (1 - s) * 2.4); thing(c, T2, z.k, 1 - q.o, x + (z.x - q.x) * s * 0.25, y - hop, us * 1.5 * (1 - 0.35 * s), s * 2 + z.x, z.b); c.restore(); if (s < 0.4) for (let i = 0; i < 6; i++) { const a = i * 1.05, r = z.r * (0.4 + s * 1.4); T2.A.el(c, x + Math.cos(a) * r, y + 8 + Math.sin(a) * r * 0.6, 7 * (1 - s * 2), 5 * (1 - s * 2), '#e3cda9'); } } }
        if (g.t < q.t) { T2.text(String(Math.ceil(q.t - g.t)), X, Y + 10, 30, '#fff', '#1e111e'); if (g.t - q.t0 < 1.8) T2.plate(q.o ? '他把東西退回來了！' : '退貨！', X, Y + (T.ring + T.r + 8), 14 * us, '#ffd36b'); } else if (g.t > q.end && q.hit && T2.see(q.x, q.y)) T2.text(`砸到 ${q.hit} 個`, X, Y - (44 + (g.t - q.end) * 16) * us, 17 * us, '#fff3b0', '#1e111e'); }
    },
  });
  function spots(g, o, x, y, n, ring = T.ring + (n - 4) * 3) { // 每一件找人多的地方掉，彼此隔開一點；沒人的地方就圍一圈
    const E = g.units.filter(u => u.o !== o && u.k !== 'wrk' && !u.dead && !u.air && !u.hide && R.sees(g, o, u.x, u.y) && hyp(u.x - x, u.y - y) < ring + T.r), hit = E.map(() => 0), out = [], ringed = i => { const a = i * 6.283 / Math.max(1, n - 1) + 0.6; return i ? [x + DM.cos(a) * ring, y + DM.sin(a) * ring] : [x, y]; };
    for (let i = 0; i < n; i++) { let best = null, bs = 0; for (const e of E) { if (hyp(e.x - x, e.y - y) > ring + 6 || out.some(p => hyp(p[0] - e.x, p[1] - e.y) < T.r * 0.55)) continue; const s = E.reduce((a, u, j) => a + (hyp(u.x - e.x, u.y - e.y) < T.r ? 1 / (1 + hit[j] * 0.6) : 0), 0); if (s > bs) { bs = s; best = [e.x, e.y, e.id]; } } if (!best) best = [...Array(n).keys()].map(ringed).sort((a, b) => Math.min(99, ...out.map(p => hyp(p[0] - b[0], p[1] - b[1]))) - Math.min(99, ...out.map(p => hyp(p[0] - a[0], p[1] - a[1]))))[0]; out.push(best); E.forEach((u, j) => { if (hyp(u.x - best[0], u.y - best[1]) < T.r) hit[j]++; }); } return out;
  }
  function land(g, q, z) { // 一件落地：壓到誰都會痛，東西留在地上，變成他的包裹
    z.down = true; R.fx(g, { k: 'blast', x: z.x, y: z.y, r: 1, life: 0.1 }); const src = { b: false, o: q.o, k: 'refund', id: 0, x: z.x, y: z.y }, s = g.p[q.o].stats; for (const u of g.units) if (!u.dead && !u.air && !u.hide && !u.fly && hyp(u.x - z.x, u.y - z.y) < z.r) { if (u.o !== q.o) { if (!(u.refT > q.t0)) { q.hit++; s.refHit = (s.refHit || 0) + 1; } u.refT = g.t; } R.damage(g, u.o === q.o ? { ...src, o: 1 - q.o } : src, u, T.hurt * (z.k === 'half' ? 1.3 : 1) * (u.k === 'wrk' ? 0.6 : 1)); if (!u.dead && !U[u.k].heavy) DECK.stun(g, u, T.flat); }
    if (z.v > 0) { const p = R.freeNear(g, z.x, z.y); R.lay(g, 1 - q.o, Math.round(z.v * T.back), p.x, p.y); }
  }
  function dim(c, T2, x, y, r, v, lock) { // 影子：好幾塊會疊在一起，所以畫淡一點，下面的人才看得到；定住以後邊框變白
    c.save(); c.globalAlpha = 0.12 + 0.16 * v; T2.A.el(c, x, y, r * (0.5 + 0.5 * v), r * (0.5 + 0.5 * v) * 0.86, '#160a14'); c.globalAlpha = lock ? 1 : 0.75; c.strokeStyle = lock ? '#fff' : '#1e111e'; c.lineWidth = lock ? 3 : 2.2; c.setLineDash([7, 6]); c.beginPath(); c.ellipse(x, y, r, r * 0.86, 0, 0, 7); c.stroke(); c.setLineDash([]); c.restore();
  }
  function thing(c, T2, k, o, x, y, s, rot, b) { // 他的帽子、輪子、砲管、舊沙發、半座房子
    const { A } = T2, m = A.TEAM[o].m, dk = '#241522'; c.save(); c.translate(x, y); c.rotate(T2.still ? 0 : k === 'wheel' ? rot : Math.sin(rot) * 0.45); c.scale(s, s);
    if (k === 'hat') { A.el(c, 0, 5, 14, 5, dk); A.el(c, 0, 5, 12.4, 3.6, m); c.save(); c.beginPath(); c.rect(-20, -20, 40, 25); c.clip(); A.el(c, 0, 4, 10.6, 13, dk); A.el(c, 0, 4, 9, 11.4, m); A.el(c, -3, -1, 2.6, 4, '#ffffff88'); c.restore(); A.line(c, '#fff', 2.4, -8.6, 3, 8.6, 3); }
    else if (k === 'wheel') { A.el(c, 0, 0, 12.6, 12.6, dk); A.el(c, 0, 0, 10, 10, '#5a4a56'); A.el(c, 0, 0, 6.4, 6.4, m); for (let i = 0; i < 4; i++) { const a = i * 0.785; A.line(c, dk, 1.8, -Math.cos(a) * 6, -Math.sin(a) * 6, Math.cos(a) * 6, Math.sin(a) * 6); } A.el(c, 0, 0, 2.2, 2.2, '#fff'); }
    else if (k === 'tube') { A.box(c, -17, -6, 34, 12, dk, 4); A.box(c, -15.4, -4.4, 30.8, 8.8, '#8b8f9e', 3); A.box(c, 9, -7.4, 8, 14.8, dk, 3); A.box(c, 10.4, -6, 5.2, 12, m, 2); A.box(c, -15, -3.6, 22, 2.2, '#ffffff77', 1); }
    else if (k === 'junk') { A.box(c, -16, -9, 32, 18, dk, 6); A.box(c, -14.4, -7.4, 28.8, 9, '#c98a4a', 4); A.box(c, -14.4, 0, 28.8, 7.4, '#e0a860', 3); A.box(c, -16, -3, 6, 11, dk, 3); A.box(c, 10, -3, 6, 11, dk, 3); A.line(c, dk, 1.6, 0, 0, 0, 7); }
    else { const w = B[b] ? B[b].w * 20 : 40; c.save(); c.beginPath(); c.moveTo(-w, -w); c.lineTo(4, -w); c.lineTo(-3, -w * 0.3); c.lineTo(5, -w * 0.1); c.lineTo(-4, w * 0.15); c.lineTo(4, w * 0.35); c.lineTo(-2, w); c.lineTo(-w, w); c.clip(); c.scale(1.15, 1.15); A.bld(c, B[b] && !B[b].deck ? b : 'tur', o, w - 3, w - 3, { time: 0, ang: 2.6 }); c.restore(); A.line(c, dk, 2.6, 3, -w * 0.5, -3, -w * 0.3, 5, -w * 0.1, -4, w * 0.15, 4, w * 0.35, 0, w * 0.5); }
    c.restore();
  }
  DECK.refund = { last, st, house, T };
})(this);
