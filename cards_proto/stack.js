// 疊家（撿家的備案，第二版）：同一種牌連著選，就疊在家門口；換別種牌的那一刻，疊的一次全部給你。數字在 cards.js 的 K.race.stack。
//   規則只有四條：
//   1. 工兵、升級採集、槍兵、衝車、砲車、碉堡會疊。每一次買到的比平常少一點（七成五），少的那些疊在門口。
//   2. 選了一張會疊的，下一手同一格一定還是同一種。再選它就多疊一層，最高三層；疊滿了，那種就不再出現，要換別種。
//   3. 花錢選了別種（蓋兵營、研究、特別牌、救急的小隊都算），疊的就一次全給：第一層沒有、第二層半份、第三層一份。兵不用等兵營，馬上從門口站出來。
//   4. 免費的牌、戰術那一頁、開礦那顆按鈕不算：不會多一層，也不會收。
//   所以每一手都在想：再疊一層，還是現在就收？疊著的時候手上兵比較少，對手又看得到你疊了什麼（p.pile）。
//   為什麼改成這樣：第一版是「越疊越多、換別種就倒」，量出來接著疊永遠最好，等於沒得選（meas/fork.js）。
//   每張會疊的牌多兩個欄位：lay 選了會是第幾層（0 起算）、on9 接在現在那疊上面
(function (root) {
  const node = typeof module !== 'undefined', K = node ? require('./cards.js') : root.CARDS, R = node ? require('../rts_proto/sim.js') : root.RTS, D = R.D, U = D.units;
  const init = api => { api.way.stack = (T, { g, P, X, o, p, plus }) => {
    const Z = K.race.stack, UP = Z.up, TOP = Z.gift.length - 1, man = q => !!q && !!U[q.id] && q.id !== 'wrk'; let k = null, pile = null, first = true, mine = false; p.pile = null; // pile = { id, n 疊了幾層, i 在第幾格, sum 每次買幾隊加起來, q 手上那張（疊滿了就沒有） }
    const can = q => !!q && !q.aid && !q.open && !q.deck && !q.few && q.kind !== 'sos' && Z.kinds.includes(q.id), many = n => Math.max(1, Math.round(n * UP + 1e-6));
    const shape = (q0, s) => { // 把一張普通的牌變成第 s 層的樣子。q.base 留著原本那張
      const q = q0.base || q0, n = q.n9 || 1, more = q.more9 || 0, z = { ...q, base: q, lay: s, on9: false };
      if (man(q)) { const one = { gun: 4, fast: 3, art: 2 }[q.id], m = n * (many(one) + more), least = m, fit = () => Math.min(m, Math.floor(P.room() / U[q.id].supply)); Object.assign(z, { num: m, name: `${U[q.id].name} ×${m}`, ok: () => P.room() >= U[q.id].supply * least, run: () => { P.stance = k.now3(); return P.play(q.id, 1, null, { list: [...(P.count('bar') ? [] : [['build', 'bar', 1]]), ['units', q.id, fit()]], bins: n, pay: q.cost(), name: z.name }); } }); }
      else if (q.id === 'wrk') { const m = many(n); Object.assign(z, { num: m, name: `工兵 ×${m}`, run: () => { const c = Math.max(1, Math.min(m, Math.max(n, P.seats()))); return k.doing('wrk', { list: [['wrk', 'wrk', c]], pay: q.cost(), name: `工兵 ×${c}` }); } }); }
      else if (q.id === 'inc') { const v = D.ups.inc.gain * UP; Object.assign(z, { num: Math.round(v * 100), name: `採集 +${Math.round(v * 100)}%`, run: () => { const e = R.upgrade(g, o, 'inc'); if (!e) p.incAdd = (p.incAdd || 0) + v - D.ups.inc.gain; return e; } }); }
      else { const m = many(2) + more; Object.assign(z, { num: m, name: `碉堡 ×${m}`, run: at => { P.stance = 'def'; return P.play('wall', 1, at && at.x != null ? { x: at.x, y: at.y } : null, { list: [['build', 'tur', m]], pay: q.cost(), name: `碉堡 ×${m}` }); } }); }
      return z;
    };
    const cardInc = () => (R.upCost(g, o, 'inc') == null ? null : { id: 'inc', kind: 'eco', art: 'inc', name: D.ups.inc.name, line: '每個工兵都挖得比較多', ok: () => R.upCost(g, o, 'inc') != null, cost: () => R.upCost(g, o, 'inc') ?? 0, run: () => R.upgrade(g, o, 'inc') });
    const plain = id => { mine = true; const q = plain0(id); mine = false; return q; }, plain0 = id => (id === 'inc' ? cardInc() : id === 'wall' ? k.wall() : id === 'wrk' ? (k.eco().find(e => e[1].id === 'wrk' && !e[1].aid) || [])[1] : k.squad(id, k.now3())) || null;
    const nameOf = id => (U[id] ? U[id].name : id === 'inc' ? '升級採集' : '碉堡'); X.pile = () => pile; X.to9 = () => (P.threat() || P.door() ? 'def' : k.now3()); /* 收回來的兵會編進哪一隊（只給畫面看） */ X.falls = q => !!pile && !!q && q !== pile.q && q.cost() > 0 && !q.open; // 選了會收
    const lay1 = q => (q && q.on9 && !(pile && pile.q === q) ? shape(q, 0) /* 正在存錢買那疊的下一層，中途卻換了一種：那張變回普通的 */ : q && !(q.lay >= 0) && can(q) ? shape(q, 0) : q);
    // 疊了 n 層，換牌的時候一次給多少（一次買好幾隊的，疊的也跟著多）
    const heap = (z, n = z.n) => { const f = Z.gift[Math.min(TOP + 1, n) - 1] || 0, k = z.sum / z.n; return z.id === 'inc' ? Math.round(D.ups.inc.gain * f * 100) / 100 : Math.round(({ gun: 4, fast: 3, art: 2, wrk: 1, wall: 2 })[z.id] * k * f + 1e-6); }, nm = (id, m) => (!m ? '' : id === 'inc' ? `採集 +${Math.round(m * 100)}%` : `${nameOf(id)} ×${m}`), heapName = (z, n) => nm(z.id, heap(z, n)); const fits = (z, q) => (U[z.id] ? Math.max(0, Math.floor((P.room() - (q && U[q.id] && q.num ? U[q.id].supply * q.num : 0)) / U[z.id].supply)) : 99), real = q => (pile ? Math.min(heap(pile), fits(pile, q)) : 0); X.gets = q => (pile ? nm(pile.id, real(q)) : ''); /* 選了 q，現在真的收得到多少（人口快滿就少一點） */
    // 從這一張開始疊，現在做得到幾層：工兵看礦區還坐得下幾個、兵看人口、升級看還有幾級、碉堡看座數，連之後一次收的也要放得下。不到兩層就不叫會疊
    const deep = X.deep = q => { if (!q || !can(q)) return 0; const n9 = q.n9 || 1; for (let n = TOP + 1; n > 1; n--) { const all = (q.num || 1) * n + heap({ id: q.id, n, sum: n * n9 }); if (q.id === 'inc' ? D.ups.inc.cost[p.lv.inc + n - 1] != null : q.id === 'wall' ? P.count('tur') + (q.num || 2) * (n - 1) < K.maxTur + 4 : q.id === 'wrk' ? all <= P.seats() : U[q.id].supply * all <= P.room()) return n; } return 1; }; X.heap = n => (pile ? heapName(pile, n) : ''); X.bars = q => (pile && q && q.on9 ? { id: pile.id, n: pile.n, buy: q.num, now: heap(pile), next: heap(pile, pile.n + 1) } : pile && X.falls(q) ? { id: pile.id, n: pile.n, get: real(q) } : null); /* 畫牌用的數字：接著疊那張＝已經疊幾層、這次買到幾個、現在換牌收幾個、再疊一層之後收幾個；別張＝選了馬上收幾個 */ X.heapOf = q => { const n = Math.max(1, deep(q)); return heapName({ id: q.id, n, sum: n * (q.n9 || 1) }); };
    const cash = z => { const n = Math.min(heap(z), fits(z)); plus('cash'); plus('cash' + z.n); if (P.threat()) plus('cashNear'); if (!n) return; const th = P.threat() || P.door(), hs = P.bases(), b = (th && P.hitBase()) || hs[0]; if (!b) return; X.cashed = p.burst = { t: g.t, id: z.id, art: z.id === 'wall' ? 'tur' : z.id, name: nm(z.id, n), kind: nameOf(z.id), n, lay: z.n };
      if (z.id === 'inc') { p.incAdd = (p.incAdd || 0) + n; return; }
      if (z.id === 'wall') { for (let j = 0; j < n; j++) { const c = P.wallSpot(j); if (c) R.addB(g, o, 'tur', c[0], c[1], true); } return; }
      if (z.id === 'wrk') { const m = Math.min(n, Math.floor(P.room() / U.wrk.supply)); for (let i = 0; i < m; i++) { const q = R.freeNear(g, b.x + (o ? -1 : 1) * (b.w * R.C / 2 + 14), b.y + (i - m / 2) * 14); R.spawn(g, o, 'wrk', q.x, q.y); p.stats.made++; } return; }
      const m = Math.min(n, Math.floor(P.room() / U[z.id].supply)); if (m < 1) return; const st = th ? 'def' : k.now3(); X.came = R.arrive(g, b, { mix: [[z.id, m]], tag: st, pid: null, to: th ? R.freeNear(g, b.x + (o ? -60 : 60), b.y) : P.rally9(st) }, o ? -1 : 1).map(u => u.id); }; // 早就站在門口了：不用兵營、馬上有
    const next = () => { if (!pile) return null; const b = plain(pile.id); if (!b || k.stale(b)) return null; const q = shape(b, Math.min(TOP, pile.n)); q.on9 = true; pile.q = q; return q; }; // 那疊的下一層；做不到就是 null
    T.may = id => mine || !(pile && pile.id === id) || (id === 'gun' && X.sos && k.purse() < U.fast.cost); /* 正在疊的那種只會在那一格；家裡出事、窮到只買得起槍兵：還是給得出一兩個 */ T.ban = s => (pile ? new Set([...s, pile.id]) : s); T.sift = z => { for (const c in z) z[c] = z[c].filter(e => e[1] && T.may(e[1].id)); return z; };
    T.ready = z => { k = z; }; T.lock = q => !!pile && q === pile.q && !k.stale(q); T.laid = L => { for (let i = 0; i < L.length; i++) L[i] = L[i] === X.want ? L[i] : lay1(L[i]); };
    T.deal = C => {
      const cy = C.saving; let q = null; if (pile) { q = pile.q && (pile.q === cy || C.kept.includes(pile.q)) ? pile.q : null; if (!q) pile.q = null; } // 做不下去的（人口滿、升到頂）：疊著的還在，換牌照樣收

      let out; if (first && !cy && !pile) { const w = k.eco().find(e => e[1].id === 'wrk'), l = [w && w[1], k.squad('gun', 'def', { n: 1 }), k.squad('fast', 'def', { n: 1 })]; out = l.every(Boolean) ? l : C.base(); } else out = C.base(); first = false;
      if (q && !out.includes(q)) out[out.length - 1] = q; if (q && pile.i >= 0 && pile.i < out.length) { const j = out.indexOf(q); if (cy && cy !== q && out[pile.i] === cy) pile.i = j; else [out[pile.i], out[j]] = [out[j], out[pile.i]]; } // 那疊一直在同一格
      return out.map(z => (z === cy ? z : lay1(z)));
    };
    T.rest = C => (pile && pile.q && pile.q !== C.keep ? [pile.q] : []);
    T.chosen = (C, run) => {
      const q = C.picked, c = q.cost(), was = pile, dp = deep(q), L = (X.trio || []).filter(Boolean), at = L.indexOf(q), e = run(); if (e) return e; plus('pick'); if (was && was.q && L.includes(was.q)) { plus('pend'); if (q === was.q) plus('went'); }
      if (c <= 0) return null; const i = at >= 0 ? at : 0, n9 = q.n9 || 1; if (was && q === was.q) { plus('lay' + Math.min(TOP, was.n)); was.n = Math.min(TOP + 1, was.n + 1); was.sum += n9; was.i = i; if (was.n > TOP) { plus('full'); X.full = { n0: (X.full ? X.full.n0 : 0) + 1, t: g.t, name: nameOf(was.id), id: was.id }; was.q = null; } else if (!next()) was.q = null; return null; }
      pile = null; if (was) cash(was); if (dp > 1) { plus('lay0'); pile = { id: q.id, n: 1, i, sum: n9, q: null }; if (!next()) pile = null; } /* 接不下去的不算一疊 */ return null;
    };
    { const Q = K.race.rich; T.grow = () => { if (!pile || !pile.q || pile.q === X.want || !man(pile.q) || (pile.q.n9 || 1) > 1 || k.purse() < Q.at || g.t - X.dealT < Q.wait) return; const n = Math.min(Q.most, Math.floor(k.purse() * Q.use / Math.max(1, k.price(pile.id, 'def', 1)))); if (n < 2) return; mine = true; const b = k.plain(pile.id, k.now3(), { n }); mine = false; if (!b || k.stale(b)) return; const q = shape(b, pile.q.lay), i = X.trio.indexOf(pile.q); q.on9 = true; if (P.room() < U[q.id].supply * q.num) return; X.trio[i] = pile.q = q; }; } // 錢很多：那張也換成一次好幾隊
    T.bulk = (old, c) => { Object.assign(c, shape(c, old && old.lay >= 0 ? old.lay : 0)); if (pile && old === pile.q) { c.on9 = true; pile.q = c; } }; // 錢多的時候換成一次好幾隊：層數不變
    T.step = () => {
      const T3 = X.trio && !(X.first && !X.open) && !X.trio.some(q => q && q.open) ? X.trio : null;
      if (T3) { for (let i = 0; i < T3.length; i++) { const z = lay1(T3[i]); if (z !== T3[i]) { if (X.want === T3[i]) X.want = z; T3[i] = z; } } if (pile && pile.q && !T3.includes(pile.q)) { pile.q = null; for (let i = 0; i < T3.length; i++) T3[i] = lay1(T3[i]); } else if (pile && pile.q) { pile.i = T3.indexOf(pile.q); if (g.tick % 15 === 0 && !T.finger()) T.grow(); /* 手指按著的時候不長 */ } }
      p.pile = pile ? { id: pile.id, art: pile.id === 'wall' ? 'tur' : pile.id, name: nameOf(pile.id), n: Math.min(TOP + 1, pile.n), top: TOP + 1, heap: nm(pile.id, real()), num: real(), more: !!pile.q } : null; // 對手看得到：疊了什麼、幾層、一換牌會多來多少
    };
  }; };
  if (node) module.exports = init; else init(root.TRIO);
})(this);
