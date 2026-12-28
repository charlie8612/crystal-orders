// 老塔（養家，建築）：蓋好時很矮；沒人打它，每 20 秒自己長高一層，越高打越遠、越硬。被打就停下來，5 秒沒人理才繼續長。
// 破法是早點一直戳它：派幾個人去打，它就一直是矮的。最高 7 層，看得到兩條路。
(function (root) {
  const DECK = typeof module !== 'undefined' ? require('./index.js') : root.DECK, { R, B, C } = DECK;
  const T = { every: 20, calm: 5, top: 7, far: 0.22, hp: 80, hit: 0.13, start: [1, 1, 2, 3] };
  const N = b => b.lv || 1; // 現在幾層
  DECK.add({
    id: 'oldtower', name: '老塔', type: 'build', race: 'grow', cost: 240, sz: T.start,
    line: '自己會長高，越高打越遠', beat: '趁矮的時候一直打，被打就不長',
    bld: { hp: 360, hit: { gun: 9, fast: 9, art: 9, wrk: 9, bld: 0 }, range: 148, every: 0.55, time: 10, w: 2, h: 2, sight: 170, trace: 1.4 },
    when: S => (S.T < 20 || S.T > 420 ? 0.3 : S.danger ? 0.5 : S.g.blds.filter(b => b.o === S.o && b.k === 'oldtower' && !b.dead).length > 2 ? 0 : 1.2), // 要時間長大：早一點、平靜的時候才發
    want: S => { const n = S.g.blds.filter(b => b.o === S.o && b.k === 'oldtower' && !b.dead).length; return (S.danger ? 1.2 : 2.7) - n * 0.6 + (S.T < 240 ? 0.4 : 0) - (S.army.length < 4 ? 0.6 : 0); },
    ok: S => S.g.blds.filter(b => b.o === S.o && b.k === 'oldtower' && !b.dead).length < 4,
    pins(S) { return S.X.pins('wall', 'oldtower').map(z => ({ ...z, more: '放越久越高', what: z.name === '中路路口' ? '長高了看得到兩條路' : z.what })); },
    step(g) {
      if (g.tick % 3) return; for (const b of g.blds) if (b.k === 'oldtower' && b.up && !b.dead) {
        if (b.lv == null) { b.lv = b.big != null ? T.start[b.big] : 1; b.gT = 0; b.max += T.hp * (b.lv - 1); b.hp += T.hp * (b.lv - 1); fit(b); } b.sulk = g.t - (b.hurtT ?? -99) < T.calm; if (b.lv >= T.top || b.sulk) continue; b.gT += 0.1;
        if (b.gT >= T.every) { b.gT = 0; b.lv++; b.max += T.hp; b.hp += T.hp; b.upT = g.t; fit(b); if (b.lv === T.top) DECK.say(g, b.o, 'good', '老塔長到最高了，看得到兩條路', b.x, b.y); }
      }
    },
    hurt: (g, src, e, n) => (src.k === 'oldtower' && src.lv > 1 ? n * (1 + T.hit * (src.lv - 1)) : n), // 越高打越痛
    icon(c, T2) { T2.big(c, 0, 34, 1.05, () => tower(c, T2, 0, 5, {})); },
    bld2(T2, b, ghost) {
      const lv = N(b), g = T2.g, pop = Math.max(0, 1 - (g.t - (b.upT ?? -9)) * 2.5); if (b.up && !ghost && pop > 0) { const [x, y] = T2.V(b.x, b.y), r = B.oldtower.range * (b.far || 1), c = T2.c; c.save(); c.globalAlpha = 0.8 * pop; c.strokeStyle = b.o ? '#ff8a7a' : '#8fc2ff'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); c.restore(); } // 長高那一下閃一圈：現在打得到這麼遠
      T2.house(b, c => tower(c, T2, b.o, lv, { pop, ang: T2.VA(b.ang || 0), shot: b.shot, sulk: b.sulk && lv < T.top, grow: b.up && lv < T.top && !b.sulk ? (b.gT || 0) / T.every : 0, t: T2.t, hit: b.hit }), 40 + lv * 14, ghost);
      if (b.up && !ghost) { const [x, y] = T2.V(b.x, b.y), h = 22 + lv * 13; if (b.sulk && lv < T.top) T2.text('被打，長不高', x, y - h - 26, 12, '#ffb0a0', '#1e111e'); else if (pop > 0) T2.text('長高了', x, y - h - 26 - (1 - pop) * 12, 15, '#c9f07a', '#1e111e'); }
    },
  });
  function fit(b) { b.far = 1 + T.far * (b.lv - 1); b.eye = B.oldtower.sight * (1 + T.far * 0.9 * (b.lv - 1)); } // 射程、看得多遠
  function tower(c, T2, o, lv, q) { // 一層一層疊上去的老石塔：每一層小一點、歪一點，頂上一顆會轉的砲、下面長青苔
    const { A } = T2, dk = '#241522', m = A.TEAM[o].m, st = ['#a8988c', '#b6a598']; A.box(c, -19, -2, 38, 21, dk, 5); A.box(c, -17, 0, 34, 17, '#8a7a72', 4); A.box(c, -17, 11, 34, 6, '#6f8f4a', 3); let y = 0;
    for (let i = 0; i < lv; i++) { const w = 30 - i * 1.7, h = 15, last = i === lv - 1, s = last && q.pop ? 1 - q.pop * 0.7 : 1, dx = (i % 2 ? 1 : -1) * Math.min(1.6, i * 0.5); y -= (h - 2) * s; A.box(c, -w / 2 - 2 + dx, y - 3, w + 4, h * s + 4, dk, 4); A.box(c, -w / 2 + dx, y - 1, w, h * s, st[i % 2], 3); A.box(c, -w / 2 + dx, y - 1, w, 3.4 * s, '#d6c7b8', 2); if (s > 0.8) { A.box(c, -3 + dx, y + 4, 6, 7, i % 2 ? '#5b4b52' : '#ffe08a', 2); if (i % 3 === 1) A.el(c, w / 2 - 4 + dx, y + 10, 5, 3, '#7ea653'); } }
    const g0 = q.grow || 0; if (g0) { A.box(c, -11, y - 6 - g0 * 6, 22, g0 * 6 + 2, '#c9b8a8', 3); } // 正在冒出下一層
    y -= 4 + g0 * 6; A.box(c, -17, y - 5, 34, 9, dk, 3); A.box(c, -15.4, y - 3.6, 30.8, 6, m, 2); for (const x of [-15, -4, 7]) A.box(c, x, y - 9, 8, 6, dk, 2), A.box(c, x + 1.2, y - 8, 5.6, 5, m, 1);
    c.save(); c.translate(0, y - 11); c.rotate(q.ang || (o ? Math.PI : -0.7)); const k = q.shot > 0 ? -3 : 0; A.box(c, 2 + k, -4, 18, 8, dk, 3); A.box(c, 3 + k, -2.6, 15.6, 5.2, '#cfd8e6', 2); c.restore(); A.el(c, 0, y - 11, 8, 8, dk); A.el(c, 0, y - 11, 6.4, 6.4, m); A.el(c, -1.6, y - 13, 2.4, 2.4, '#ffffff99');
    if (q.sulk) for (const s of [-1, 1]) A.line(c, dk, 2.6, s * 6, 8, s * 1.5, 10.5); else { A.el(c, -4.5, 8, 1.8, 2.2, dk); A.el(c, 4.5, 8, 1.8, 2.2, dk); } A.line(c, dk, 2, -3, q.sulk ? 15 : 13, 0, q.sulk ? 13.4 : 14.8, 3, q.sulk ? 15 : 13); // 底下有一張臉：被打就皺眉
    if (q.hit > 0) { c.globalAlpha = 0.35; A.box(c, -17, y - 4, 34, 20 - y, '#fff', 5); c.globalAlpha = 1; }
  }
})(this);
