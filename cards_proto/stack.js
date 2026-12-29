// 疊家（第三版，待辦 94，使用者定的）：連著選同一種，一次拿得比一次多，選的當下就全部拿到。數字在 cards.js 的 K.race.stack。
//   規則只有四條：
//   1. 槍兵、衝車、砲車、工兵、升級採集、碉堡會疊。第 1 次跟平常一樣多，沒有先虧。
//   2. 選了一張會疊的，下一手同一格一定還是同一種。接著選它：價錢一樣，第 2、3 次照 mult 的倍數變多（現在 1.3、1.6 倍）。
//   3. 下面三張裡花錢選了別種，就從第 1 次重新算。已經拿到的都是你的，不會少。
//      不會打斷的：開礦、戰術（放在下排當一張牌也一樣，T.apart）、上排的命令、免費的牌、時間到沒選。
//   4. 選滿三次之後看 after：'rest' 那種先不出現，要先選一張別的；'again' 從第 1 次再來；'stay' 一直是最高倍。
//   每張會疊的牌多兩個欄位：lay 選了會是第幾次（0 起算）、on9 接在現在那疊上面
(function (root) {
  const node = typeof module !== 'undefined', K = node ? require('./cards.js') : root.CARDS, R = node ? require('../rts_proto/sim.js') : root.RTS, D = R.D, U = D.units;
  const init = api => { api.way.stack = (T, { g, P, X, o, p, plus }) => {
    const Z = K.race.stack, TOP = Z.mult.length - 1, x9 = (n, s) => Math.round(n * Z.mult[s] + 1e-6), one = { gun: 4, fast: 3, art: 2 }, man = q => !!q && !!U[q.id] && q.id !== 'wrk'; let k = null, pile = null, first = true, mine = false; p.pile = null; // pile = { id, n 連著選了幾次, i 在第幾格, q 手上那張（選滿了、現在做不到就沒有） }
    const can = q => !!q && !q.aid && !q.open && !q.deck && !q.few && q.kind !== 'sos' && Z.kinds.includes(q.id);
    const shape = (q0, s) => { // 把一張普通的牌變成第 s＋1 次的樣子。q.base 留著原本那張
      const q = q0.base || q0, n = q.n9 || 1, more = q.more9 || 0, z = { ...q, base: q, lay: s, on9: false };
      if (man(q)) { const least = n * (one[q.id] + more), m = x9(least, s), fit = () => Math.min(m, Math.floor(P.room() / U[q.id].supply)), now = () => Math.max(least, fit()); Object.assign(z, { now, num: now(), name: `${U[q.id].name} ×${now()}`, ok: () => P.room() >= U[q.id].supply * least, run: () => { P.stance = k.now3(); return P.play(q.id, 1, null, { list: [...(P.count('bar') ? [] : [['build', 'bar', 1]]), ['units', q.id, fit()]], bins: n, pay: q.cost(), name: `${U[q.id].name} ×${fit()}` }); } }); }
      else if (q.id === 'wrk') { const m = x9(n, s), now = () => Math.max(1, Math.min(m, Math.max(n, P.seats()))); Object.assign(z, { now, num: now(), name: `工兵 ×${now()}`, run: () => { const c = now(); return k.doing('wrk', { list: [['wrk', 'wrk', c]], pay: q.cost(), name: `工兵 ×${c}` }); } }); }
      else if (q.id === 'inc') { const v = D.ups.inc.gain * Z.mult[s]; Object.assign(z, { num: Math.round(v * 100), name: `採集 +${Math.round(v * 100)}%`, run: () => { const e = R.upgrade(g, o, 'inc'); if (!e) p.incAdd = (p.incAdd || 0) + v - D.ups.inc.gain; return e; } }); }
      else { const m = x9(2 + more, s); Object.assign(z, { num: m, name: `碉堡 ×${m}`, run: at => { P.stance = 'def'; return P.play('wall', 1, at && at.x != null ? { x: at.x, y: at.y } : null, { list: [['build', 'tur', m]], pay: q.cost(), name: `碉堡 ×${m}` }); } }); }
      return z;
    };
    const cardInc = () => (R.upCost(g, o, 'inc') == null ? null : { id: 'inc', kind: 'eco', art: 'inc', name: D.ups.inc.name, line: '每個工兵都挖得比較多', ok: () => R.upCost(g, o, 'inc') != null, cost: () => R.upCost(g, o, 'inc') ?? 0, run: () => R.upgrade(g, o, 'inc') });
    const plain = id => { mine = true; const q = plain0(id); mine = false; return q; }, plain0 = id => (id === 'inc' ? cardInc() : id === 'wall' ? k.wall() : id === 'wrk' ? (k.eco().find(e => e[1].id === 'wrk' && !e[1].aid) || [])[1] : k.squad(id, k.now3())) || null;
    const nameOf = id => (U[id] ? U[id].name : id === 'inc' ? '升級採集' : '碉堡'), fresh1 = q => shape(q, 0).num, full = () => !!pile && pile.n > TOP && Z.after === 'rest', lay9 = () => (pile.n <= TOP ? pile.n : Z.after === 'stay' ? TOP : pile.n % (TOP + 1));
    X.pile = () => pile; X.falls = q => !!pile && !!q && q !== pile.q && q.cost() > 0 && !T.apart(q); // 選了就要從第 1 次重新算
    // 給畫面用。X.bars(q)：接著選的那張 { id, n 已經選幾次, base 第 1 次給多少, now 這次給多少, x 這次幾倍, next 再下一次給多少（沒有下一次是 0） }；第 1 次的牌 { id, n: 0, base, now, next }；選了會重算的多一個 lose: 正在疊的那種；不會疊的是 null
    X.bars = q => { if (!q || !(q.lay >= 0)) return null; const s = q.lay, up = s < TOP ? shape(q, s + 1).num : 0; return { id: q.id, n: s, x: Z.mult[s], base: fresh1(q), now: q.num, next: up > q.num ? up : 0, ...(X.falls(q) ? { lose: pile.id } : {}) }; };
    X.full9 = () => (full() ? pile.id : ''); // 選滿、正在休息的那種
    const lay1 = q => (q && q.on9 && !(pile && pile.q === q) ? shape(q, 0) /* 正在存錢買下一次，中途卻換了一種：那張變回普通的 */ : q && !(q.lay >= 0) && can(q) ? shape(q, 0) : q);
    const next = () => { if (!pile || full()) return null; const b = plain(pile.id); if (!b || k.stale(b)) return null; const s = lay9(), q = shape(b, s); if (s && q.num <= fresh1(q)) return null; /* 坐不下、人口不夠，多不出來 */ q.on9 = true; pile.q = q; return q; }; // 那種的下一次；做不到就是 null
    T.may = id => mine || !(pile && pile.id === id) || (id === 'gun' && X.sos && k.purse() < U.fast.cost); /* 正在疊的那種只會在那一格；家裡出事、窮到只買得起槍兵：還是給得出一兩個 */ T.ban = s => (pile ? new Set([...s, pile.id]) : s); T.sift = z => { for (const c in z) z[c] = z[c].filter(e => e[1] && T.may(e[1].id)); return z; };
    T.ready = z => { k = z; }; T.lock = q => !!pile && q === pile.q && !k.stale(q); T.laid = L => { for (let i = 0; i < L.length; i++) L[i] = L[i] === X.want ? L[i] : lay1(L[i]); };
    T.deal = C => {
      const cy = C.saving; let q = null; if (pile) { q = pile.q && (pile.q === cy || C.kept.includes(pile.q)) ? pile.q : null; if (!q) { pile.q = null; q = next(); if (!q && !full()) pile = null; } } // 做不下去的（人口滿、升到頂、礦區坐滿）：不算疊，那種照平常再來
      let out; if (first && !cy && !pile) { const w = k.eco().find(e => e[1].id === 'wrk'), l = [w && w[1], k.squad('gun', 'def', { n: 1 }), k.squad('fast', 'def', { n: 1 })]; out = l.every(Boolean) ? l : C.base(); } else out = C.base(); first = false;
      if (q && !out.includes(q)) out[out.length - 1] = q; if (q && pile.i >= 0 && pile.i < out.length) { const j = out.indexOf(q); if (cy && cy !== q && out[pile.i] === cy) pile.i = j; else [out[pile.i], out[j]] = [out[j], out[pile.i]]; } // 那種一直在同一格
      return out.map(z => (z === cy ? z : lay1(z)));
    };
    T.rest = C => (pile && pile.q && pile.q !== C.keep ? [pile.q] : []);
    T.chosen = (C, run) => {
      const q = C.picked, c = q.cost(), was = pile, L = (X.trio || []).filter(Boolean), at = L.indexOf(q), num = q.num, e = run(); if (e) return e; plus('pick'); if (was && was.q && L.includes(was.q)) { plus('pend'); if (q === was.q) plus('went'); }
      if (c <= 0 || T.apart(q)) return null; const i = at >= 0 ? at : 0; if (was && q === was.q) { plus('lay' + Math.min(TOP, was.n)); was.n++; was.i = i; was.q = null; X.got = p.got = { t: g.t, id: was.id, n: was.n, num, more: num - fresh1(q) }; if (full()) { plus('full'); X.full = { n0: (X.full ? X.full.n0 : 0) + 1, t: g.t, name: nameOf(was.id), id: was.id }; } else if (!next()) pile = null; return null; }
      if (was) { plus('drop' + was.n); if (!full()) X.lost = { t: g.t, name: nameOf(was.id), n: was.n }; } pile = null; if (can(q) && q.lay === 0) { plus('lay0'); pile = { id: q.id, n: 1, i, q: null }; if (!next()) pile = null; } return null;
    };
    { const Q = K.race.rich; T.grow = () => { if (!pile || !pile.q || pile.q === X.want || !man(pile.q) || (pile.q.n9 || 1) > 1 || k.purse() < Q.at || g.t - X.dealT < Q.wait) return; const n = Math.min(Q.most, Math.floor(k.purse() * Q.use / Math.max(1, k.price(pile.id, 'def', 1)))); if (n < 2) return; mine = true; const b = k.plain(pile.id, k.now3(), { n }); mine = false; if (!b || k.stale(b)) return; const q = shape(b, pile.q.lay), i = X.trio.indexOf(pile.q); q.on9 = true; if (P.room() < U[q.id].supply * x9(n * one[q.id], q.lay)) return; X.trio[i] = pile.q = q; }; } // 錢很多：那張也換成一次好幾隊
    T.bulk = (old, c) => { Object.assign(c, shape(c, old && old.lay >= 0 ? old.lay : 0)); if (pile && old === pile.q) { c.on9 = true; pile.q = c; } }; // 錢多的時候換成一次好幾隊：第幾次不變
    T.step = () => {
      const T3 = X.trio && !(X.first && !X.open) && !X.trio.some(q => q && q.open) ? X.trio : null;
      if (T3) { for (let i = 0; i < T3.length; i++) { const z = lay1(T3[i]); if (z !== T3[i]) { if (X.want === T3[i]) X.want = z; T3[i] = z; } } if (pile && pile.q && !T3.includes(pile.q)) { pile.q = null; for (let i = 0; i < T3.length; i++) T3[i] = lay1(T3[i]); } else if (pile && pile.q) { pile.i = T3.indexOf(pile.q); if (g.tick % 15 === 0 && !T.finger()) T.grow(); /* 手指按著的時候不長 */ } for (const q of T3) if (q && q.lay >= 0 && q.now) { const v = q.now(); if (v !== q.num) { q.num = v; q.name = q.name.replace(/×\d+$/, `×${v}`); } } }
      p.pile = pile ? { id: pile.id, art: pile.id === 'wall' ? 'tur' : pile.id, name: nameOf(pile.id), n: Z.after === 'again' && pile.n > TOP ? (pile.n - 1) % (TOP + 1) + 1 : Math.min(TOP + 1, pile.n), top: TOP + 1, full: full(), next: pile.q ? pile.q.name : '', more: !!pile.q } : null; // 對手看得到：連著選哪一種、幾次了、下一次會拿到多少、是不是選滿了
    };
  }; };
  if (node) module.exports = init; else init(root.TRIO);
})(this);
