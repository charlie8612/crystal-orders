// 養家：沒選的會留在家門口長大。數字在 cards.js 的 K.race.raise。
//   每張會長的牌多幾個欄位：pot 會長、sz 現在第幾步（0 起算）、top 最大是第幾步、bloom 已經最大（下次選別張就謝）、cut 被繩子剪過、still 這一手不長也不謝
//   p.shelf＝三格的樣子 [{ id, art, name, sz, top, pot, bloom, cut }]，跟 sim.js 的 p.rack（家門口三個位置）一一對應；對手一直看得到
//   哪幾張長：選的那張緊鄰的（選中間，左右都長；選左邊或右邊，只有中間長）。所以「長大的放在哪一格、下一手選哪一格」每一手都要想。
//   為什麼不是「另外兩張都長」：那樣三格輪流收就每張都免費變大，永遠拿最快謝的就贏（meas/fork.js、meas/t9.js）
//   長的時機：付了錢（0 元不算）、離上次長大滿 6 秒。順序：對手的繩子揭曉 → 長 → 謝 → 補新的
(function (root) {
  const node = typeof module !== 'undefined', K = node ? require('./cards.js') : root.CARDS, R = node ? require('../rts_proto/sim.js') : root.RTS, D = R.D, U = D.units, B = D.blds;
  const init = api => { api.way.raise = (T, { g, P, X, o, p, plus }) => {
    const Z = K.race.raise, beat = Z.beat; let k = null, beatT = -99, first = true, seenStomp = 0, freshI = -1, freshT = -99; const man = q => !!q && !!U[q.id] && q.id !== 'wrk'; p.trod = 0;
    const topOf = q => (q.aid || q.few || q.kind === 'sos' || q.deck || q.open ? -1 : Z.grass.includes(q.id) ? 2 : Z.tree.includes(q.id) ? 3 : -1), tab = (id, s) => Z[id][s];
    // 把一張普通的牌變成第 s 步的樣子。q.base 留著原本那張
    const shape = (q0, s) => {
      const q = q0.base || q0, top = topOf(q), z = { ...q, base: q, pot: true, sz: s, top, bloom: s === top }, n = q.n9 || 1, more = q.more9 || 0;
      if (man(q)) { const m = n * (tab(q.id, s) + more), least = n * (tab(q.id, 0) + more), weak = q.id === 'art' && s === 0, fit = () => Math.min(m, Math.floor(P.room() / U[q.id].supply)); const now = () => { const f = fit(); return f >= least ? f : m; }; Object.assign(z, { now, num: now(), name: `${U[q.id].name} ×${now()}`, ok: () => P.room() >= U[q.id].supply * least, run: () => { P.stance = k.now3(); const bar = P.count('bar'), e = P.play(q.id, 1, null, { list: [...(bar ? [] : [['build', 'bar', 1]]), ['units', q.id, fit()]], bins: n, pay: q.cost(), name: `${U[q.id].name} ×${fit()}` }); if (!e && weak) P.plans[P.plans.length - 1].gift = { hp: Z.artHp0, v: 0.87 }; return e; } }); if (weak) z.line = () => `還小，血少 ${Math.round(100 - Z.artHp0 * 100)}%`; }
      else if (q.id === 'wrk') { const m = n + tab('wrk', s), now = () => Math.max(1, Math.min(m, Math.max(n, P.seats()))); Object.assign(z, { now, num: now(), name: `工兵 ×${now()}`, run: () => { const c = now(); return k.doing('wrk', { list: [['wrk', 'wrk', c]], pay: n * U.wrk.cost, name: `工兵 ×${c}` }); } }); }
      else if (q.id === 'inc') { const v = tab('inc', s); Object.assign(z, { num: Math.round(v * 100), name: `採集 +${Math.round(v * 100)}%`, run: () => { const e = R.upgrade(g, o, 'inc'); if (!e) p.incAdd = (p.incAdd || 0) + v - D.ups.inc.gain; return e; } }); }
      else if (q.id === 'wall') { const m = Z.wall.n[s] + more; Object.assign(z, { num: m, name: `碉堡 ×${m}`, line: () => (s === 0 ? `矮的，血少 ${Math.round(100 - Z.wall.hp[0] * 100)}%` : s === 1 ? '平常的高度' : `高的，血多 ${Math.round(Z.wall.hp[s] * 100 - 100)}%，打得遠一點`), run: at => { P.stance = 'def'; return P.play('wall', 1, at && at.x != null ? { x: at.x, y: at.y } : null, { list: [['build', 'tur', m]], big: s, pay: q.cost(), name: `碉堡 ×${m}` }); } }); }
      return z;
    };
    // 畫牌用的數字：X.bars(i)＝選第 i 張的話，三格各會怎樣（不會變的是 null、會謝的是 { gone: true, now }、會長的是 { now, next }）。n 幾個、hp 一個多少血、range 射程；升級採集只有 pct
    const bar = q => { const s = q.sz, u = U[q.id], w = B.tur; return q.id === 'inc' ? { pct: q.num } : q.id === 'wrk' ? { n: q.num } : q.id === 'wall' ? { n: q.num, hp: Math.round(w.hp * Z.wall.hp[s]), range: Math.round(w.range * Z.wall.far[s]) } : { n: q.num, hp: Math.round(u.hp * (q.id === 'art' && s === 0 ? Z.artHp0 : 1)), range: u.range, spd: u.spd }; };
    X.bars = i => { const L = X.trio || [], q0 = L[i]; if (!q0 || !(q0.cost() > 0) || (Z.small && !q0.pot)) return [null, null, null]; return [0, 1, 2].map(j => { const z = L[j]; return !z || !z.pot || z.still || Math.abs(i - j) !== 1 ? null : z.bloom ? { gone: true, now: bar(z) } : { now: bar(z), next: bar(shape(z, z.sz + 1)) }; }); };
    X.sizeOf = q => (q && q.pot ? q.sz : -1); X.left9 = q => (q && q.pot ? q.top - q.sz + 1 : 0); /* 再放幾手會謝 */ X.sayPot = q => (!q || !q.pot ? '' : q.bloom ? '最大了，旁邊再選一次就謝' : `旁邊再選 ${q.top - q.sz + 1} 次會謝`); X.nextPot = q => (q && q.pot && !q.bloom ? shape(q, q.sz + 1) : null);
    const pot = q => (q && !q.pot && topOf(q) >= 0 ? shape(q, 0) : q), set = (q, s) => { const cut = q.cut; Object.assign(q, shape(q, s)); q.cut = cut; q.upT = g.t; };
    T.laid = L => { for (let i = 0; i < L.length; i++) L[i] = L[i] === X.want ? L[i] : pot(L[i]); };
    const mirror = () => { const T3 = X.trio && !(X.first && !X.open) ? X.trio : X.plots || []; if (X.trio && !(X.first && !X.open)) X.plots = X.trio; p.shelf = [0, 1, 2].map(i => { const q = T3[i]; return q ? { id: q.id, art: q.art, name: q.name, sz: q.pot ? q.sz : -1, top: q.pot ? q.top : 0, pot: !!q.pot, bloom: !!q.bloom, cut: !!q.cut } : null; }); };
    T.gap = () => 0; T.lock = q => { if (!q || !q.pot || q.sz < 1 || !X.trio) return false; const l = X.trio.filter(z => z && z.pot && z.sz > 0); return l.length < 3 || q !== l.slice().sort((a, b) => a.sz - b.sz)[0]; }; /* 救急、存錢的時候：長大的不會被換掉（三張都長大了，才動最小的那張） */ T.ready = z => { k = z; };
    T.tap = i => { if (i >= 10) return 'none'; if (i === freshI && g.t - freshT < 0.4 && X.trio && !X.aim && !(X.first && !X.open)) return 'none'; return undefined; }; // 剛收掉的那一格馬上補了新的：連點兩下不會買到新的那張
    // 補一張：急補工人先、剛研究好的先、手上一定留一張兵、不會長的最多一張
    T.mix = (used, z, hand) => {
      const l = hand.filter(Boolean), aid = z.E.find(e => e[1] && e[1].aid && !k.stale(e[1])); if (aid && !used.has('wrk')) return { q: aid[1] }; if (!l.some(man)) { const F = z.F.filter(e => man(e[1])), q = k.choose1(F, used) || k.kinds().map(c => k.squad(c, k.now3()) || k.quick2(c)).find(q => q && !used.has(q.id) && !k.stale(q)); if (q && l.length > 0) return { q }; } const v = { ...z }; if (l.some(q => topOf(q.base || q) < 0 && !q.aid && !q.few && q.kind !== 'sos')) for (const c of ['E', 'F', 'A', 'C', 'rest']) if (v[c]) v[c] = v[c].filter(e => e[1] && (topOf(e[1]) >= 0 || e[1].aid)); return { z: v };
    };
    T.deal = C => {
      const cy = C.saving, T3 = [null, null, null]; for (const { q, i } of C.keptAt) if (i < 3 && !T3[i]) T3[i] = q; if (cy) { const i = C.spot >= 0 && !T3[C.spot] ? C.spot : T3.indexOf(null); if (i >= 0) T3[i] = cy; }
      if (first && !T3.some(Boolean)) { const w = k.eco().find(e => e[1].id === 'wrk'), l = [k.wall(), w && w[1], k.squad('gun', 'def', { n: 1 })]; if (l.every(Boolean)) l.forEach((q, i) => { T3[i] = q; }); } first = false;
      const n0 = T3.filter(Boolean).length; for (let i = 0; i < 3; i++) if (!T3[i]) { const have = T3.filter(Boolean); let q = (n0 === 2 && !have.some(z => topOf(z.base || z) < 0) && C.just()) || null; if (q && have.some(z => z.id === q.id)) q = null; q = q || C.one(have); if (!q) continue; T3[i] = q; if (n0 && X.did && g.t - X.did.t < 0.2) { freshI = i; freshT = g.t; } }
      const out = T3.map(pot); return out;
    };
    // 沒選的怎麼辦
    T.rest = (C, l) => {
      if (C.page) return l; const q0 = C.picked, paid = !!q0 && T.paid === q0, size = q => (q.pot ? q.sz : -1); if (q0 && !paid) return l; // 做不到的那張拿掉，其他不動
      if (!q0) { const s = l.filter(q => !q.still).sort((a, b) => size(a) - size(b) || X.trio.indexOf(b) - X.trio.indexOf(a))[0]; plus('swap'); for (const q of l) q.still = false; return l.filter(q => q !== s); } // 時間到：不長，只換最小的
      const all = C.keep ? [...l, C.keep] : l; if (!T.real || T.apart(q0) || (Z.small && !q0.pot) || g.t - beatT < beat - 1e-6) { plus('noGrow'); for (const q of all) q.still = false; return l; } beatT = g.t; X.growT = g.t; const out = [];
      const at0 = X.trio.indexOf(q0), far = q => Math.abs(X.trio.indexOf(q) - at0) !== 1; for (const q of all) { if (q.pot && far(q)) { out.push(q); continue; } /* 只有緊鄰的會長、會謝：選中間，左右都長；選旁邊，只有中間長 */ if (q.still) { q.still = false; out.push(q); continue; } if (!q.pot) { if (q === C.keep) out.push(q); continue; } /* 不會長的：放一手就換新 */ if (q.bloom) { plus('wither'); (X.withered = X.withered || []).push({ t: g.t, name: q.name, i: X.trio.indexOf(q) }); if (q === C.keep) { X.carry = null; X.msg = `${q.name}謝掉了`; } continue; } set(q, q.sz + 1); plus('grow'); out.push(q); } return out.filter(q => q !== C.keep);
    };
    T.chosen = (C, run) => { const q = C.picked, L = (X.trio || []).filter(z => z && z.pot), big = Math.max(-1, ...L.map(z => z.sz / z.top)), e = run(); if (e) return e; plus('pick'); if (q.pot) { plus('potPick'); plus('sz' + q.sz + (q.top === 3 ? 't' : 's')); } if (L.length > 1 && new Set(L.map(z => z.sz)).size > 1) { plus('diff'); if (q.pot && q.sz / q.top === big) plus('diffBig'); } if (L.some(z => z.bloom)) { plus('hasBloom'); if (q.bloom) plus('gotBloom'); } if ((X.trio || []).every(z => z.cost() >= q.cost())) { plus('cheap'); if (q.pot) plus('cheapPot'); } return null; };
    T.bulk = (old, c) => { const s = old && old.pot ? Math.min(old.sz, topOf(c)) : 0; Object.assign(c, shape(c, Math.max(0, s))); if (old && old.cut) c.cut = true; };
    const trodden = () => (p.rack || []).some(r => r.on > 0); T.names = l => { if (trodden()) for (const e of l) if (e[1].id === 'save' && /^去救/.test(e[1].name)) e[1].name = '去護苗'; };
    T.step = () => {
      if (X.trio && !(X.first && !X.open)) for (let i = 0; i < X.trio.length; i++) { const q = X.trio[i]; if (q && !q.pot && topOf(q) >= 0) { const z = pot(q); if (X.want === q) X.want = z; X.trio[i] = z; } }
      if (p.stompQ && p.stompQ.length) { for (const i of p.stompQ) { const L = X.trio && !(X.first && !X.open) ? X.trio : X.plots || [], q = L[i]; if (q && q.pot && q.sz > 0) { set(q, q.sz - 1); plus('stomped'); X.stompT = { i, t: g.t }; } } p.stompQ = []; }
      for (const q of X.trio || []) if (q && q.pot && q.now) { const v = q.now(); if (v !== q.num) { q.num = v; q.name = q.name.replace(/×\d+$/, `×${v}`); } }
      mirror();
    };
  }; };
  if (node) module.exports = init; else init(root.TRIO);
})(this);
