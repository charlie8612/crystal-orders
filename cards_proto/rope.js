// 撿家：看中對手的一張牌就丟繩子，他這一手沒買走就被你拉過來。數字在 cards.js 的 K.race.rope。
//   X.trio[2] 是「對手的牌」的代表：roped 能丟、hung 已經掛著（再點＝剪斷）、hole 蓋著或在等。左邊、中間是自己的
//   X.rope = p.rope = { src 對手那張（本尊）, id, name, pay, n 幾個, t0, at 第幾格 }；對手那張牌會多 tied = true，兩邊都看得到
//   揭曉在對手的「一手結束」（trio.js 的 over）：他付錢買走、或餵掉而且付了 → 繩子斷、錢全退；不然我拿到
(function (root) {
  const node = typeof module !== 'undefined', K = node ? require('./cards.js') : root.CARDS, R = node ? require('../rts_proto/sim.js') : root.RTS, D = R.D, U = D.units, B = D.blds;
  const init = api => { api.way.rope = (T, { g, P, X, o, p, foe, plus, both }) => {
    const Z = K.race.rope, his = () => both[foe], man = q => !!q && !!U[q.id] && q.id !== 'wrk'; let k = null, face = null, veil = null, waitN = -1, own3 = null, first = true; X.rope = p.rope = null;
    const page = () => { const H = his(); return !H || !H.trio || (H.first && !H.open); };
    // 拉到的是「普通的一份」：養家的大小不算。n 個、多少錢（工人兵都照人頭，加收入照我自己這一級）
    const share = q => { const b = q.base || q; if (man(b)) { const n = (b.n9 || 1) * k.N[b.id]; return { n, pay: n * U[b.id].cost, say: `${U[b.id].name} ×${n}` }; } if (b.id === 'wrk') { const n = b.n9 || 1; return { n, pay: n * U.wrk.cost, say: `工兵 ×${n}` }; } if (b.id === 'inc') return { n: 1, pay: R.upCost(g, o, 'inc') ?? 0, say: D.ups.inc.name }; return { n: 2, pay: 2 * B.tur.cost, say: '碉堡 ×2' }; };
    // 為什麼拉不動。null＝拉得動
    const lid = q => { const b = q && (q.base || q); if (!q || q.hole || q.roped || q.open || q.deck || q.aid || q.kind === 'sos' || !(man(b) || ['wrk', 'inc', 'wall'].includes(b.id))) return '拉不動'; if (q.cut) return '剪過了'; const H = his(), e = H && H.t9.P; if (e && e.threat() && (man(b) || b.id === 'wall')) return '他家正在被打'; const s = share(q); if (man(b) && P.room() < U[b.id].supply * s.n) return '你的兵滿了'; if (b.id === 'wrk' && P.seats() < 1) return '你的礦坐滿了'; if (b.id === 'inc' && R.upCost(g, o, 'inc') == null) return '你升滿了'; if (b.id === 'wall' && P.count('tur') >= K.maxTur + 4) return '你的塔滿了'; return null; };
    X.lid = lid; const seek = () => { if (page()) return null; const l = his().trio; for (let i = 2; i >= 0; i--) if (!lid(l[i])) return { q: l[i], i }; return null; };
    const proxy = (q, i) => { const b = q.base || q, s = share(q), z = { id: 'rope', roped: true, src: q, at: i, was: b.id, kind: b.kind, art: b.art, name: s.say, n: s.n, line: () => '他沒買走就是你的', full: () => share(q).pay, cost: () => Math.ceil(share(q).pay * Z.down), run: () => toss(z) }; return z; };
    const hung = () => ({ id: 'rope', roped: true, hung: true, src: X.rope.src, at: X.rope.at, was: X.rope.id, kind: X.rope.kind, art: X.rope.art, name: X.rope.name, line: '繩子掛著，再點一次剪斷', cost: () => 0, run: () => '繩子已經掛著了' }), cover = (why, id) => ({ id: 'cover', hole: true, veil: true, kind: 'hole', art: id || 'eye', name: why, line: '', cost: () => 1e9 });
    const toss = z => { const H = his(), pay = z.cost(); if (page() || !H.trio.includes(z.src) || lid(z.src)) return '他那張牌已經不見了'; if (p.gold < pay) return '錢不夠'; p.gold -= pay; p.stats.spent += pay; X.rope = p.rope = { src: z.src, id: z.was, name: z.name, art: z.art, kind: z.kind, pay, all: z.full(), n: z.n, t0: g.t, at: z.at }; z.src.tied = true; plus('toss'); if (H.tieN !== H.n + '|' + H.n2) { H.tieN = H.n + '|' + H.n2; H.left = Math.max(H.left, Z.least); } return null; };
    const drop = back => { const r = X.rope; if (!r) return null; X.rope = p.rope = null; r.src.tied = false; if (back) { p.gold += r.pay; p.stats.spent -= r.pay; } return r; };
    const snip = () => { drop(true); plus('snip'); const H = his(); waitN = H ? H.n : -1; X.msg = '剪斷了，錢全退'; face = null; return 'cut'; };
    // 對手那一手結束
    T.settle = (q, ate) => { const r = X.rope; if (!r) { if (face && face.src && q && (q === face.src || ate.includes(face.src))) veil = { t: g.t, why: ate.includes(face.src) ? '他餵掉了' : '他買走了', art: face.art }; return; }
      const took = q === r.src, fed = ate.includes(r.src); if (took || fed) { drop(true); plus('miss'); veil = { t: g.t, why: fed ? '他餵掉了，錢退回' : '他買走了，錢退回', art: r.art }; X.pull = { ok: false, t: g.t, r }; return; }
      drop(false); const H = his(); if (r.src.pot) { r.src.cut = r.src.still = true; } else { r.src.taken = true; if (H.want === r.src) { H.want = null; H.msg = `${r.name}被拉走了`; } } plus('got'); give(r); veil = { t: g.t, why: '拉到了', art: r.art }; X.pull = { ok: true, t: g.t, r }; };
    X.ropeAt = () => { if (!Z.front || P.threat() || P.door()) return null; const L = P.out(); if (L.length < Z.front) return null; const x = L.reduce((s, u) => s + u.x, 0) / L.length, y = L.reduce((s, u) => s + u.y, 0) / L.length, m = L.slice().sort((a, b) => R.hyp(a.x - x, a.y - y) - R.hyp(b.x - x, b.y - y))[0]; return { x: m.x, y: m.y }; }; // 主力在外面有幾個以上，拉來的兵就從主力旁邊出來
    const front = () => { const th = P.threat() || P.door(), hs = P.bases(); return (th && P.hitBase()) || hs.slice().sort((a, b) => R.hyp(a.x - P.away.x, a.y - P.away.y) - R.hyp(b.x - P.away.x, b.y - P.away.y))[0] || P.home; };
    function give(r) {
      const back = c => { p.gold += c; p.stats.spent -= c; }; if (r.all > r.pay) { // 拉到了，補另一半。錢不夠：付得起幾個就來幾個，多的訂金退回來
        const one = r.all / r.n, n = Math.min(r.n, Math.floor((r.pay + Math.max(0, p.gold)) / one + 1e-6)); if (n < r.n) X.msg = n ? `錢不夠補另一半，只來了 ${n} 個` : `錢不夠補另一半，${r.name}沒有來`; r.n = n; back(r.pay - n * one); r.pay = n * one; if (n < 1) return; }
      if (U[r.id] && r.id !== 'wrk') { const n = Math.min(r.n, Math.floor((R.popMax(g, o) - R.pop(g, o)) / U[r.id].supply)); if (n < r.n) back((r.n - Math.max(0, n)) * U[r.id].cost); if (n < 1) return; const st = P.threat() ? 'def' : k.now3(), b = front(); const F = X.ropeAt(); /* 主力在外面：就從主力旁邊出來，直接加入 */ if (F) { const L = R.arrive(g, { x: F.x + (o ? 46 : -46), y: F.y, w: 0, o }, { mix: [[r.id, n]], tag: 'atk', pid: null, to: F }, o ? 1 : -1); for (const u of L) { u.from = foe; u.sq = 'atk'; u.on = u.old = true; } X.came = L.map(u => u.id); return; }
        const L = R.arrive(g, b, { mix: [[r.id, n]], tag: st, pid: null, to: P.threat() ? R.freeNear(g, b.x + (o ? -60 : 60), b.y) : P.rally9(st) }, o ? -1 : 1); for (const u of L) u.from = foe; X.came = L.map(u => u.id); }
      else if (r.id === 'wrk') { const hs = P.bases(), b = hs.slice().sort((a, z) => (z.k === 'exp') - (a.k === 'exp'))[0] || P.home; for (let i = 0; i < r.n; i++) { const q = R.freeNear(g, b.x + (o ? -1 : 1) * (b.w * R.C / 2 + 14), b.y + (i - r.n / 2) * 14); R.spawn(g, o, 'wrk', q.x, q.y).from = foe; p.stats.made++; } }
      else if (r.id === 'inc') { back(r.pay); const e = R.upgrade(g, o, 'inc'); if (e) X.msg = `錢退回來了：${e}`; }
      else { for (let j = 0; j < r.n; j++) { const c = P.wallSpot(j); if (c) { const b = R.addB(g, o, 'tur', c[0], c[1], true); b.from = foe; } else back(B.tur.cost); } }
    }
    T.lock = q => !!(q && (q.hole || q.roped)); T.ready = z => { k = z; };
    T.tap = i => { if (i >= 10) return 'none'; if (i !== 2 || !X.trio || X.aim || (X.first && !X.open)) return undefined; const q = X.trio[2]; if (!q) return undefined; if (q.hole) return 'none'; if (q.hung) return !X.rope || g.t - X.rope.t0 < 0.5 ? 'none' : snip(); if (q.roped && g.t - (q.t0 || 0) < 0.2) return 'none'; return undefined; }; // 剛翻出來的 0.2 秒內不算，才不會按到別張
    T.mine = (i, e) => e === 'cut';
    // 右邊那一格現在該是什麼
    const slot3 = have => {
      if (X.rope) return face && face.hung && face.src === X.rope.src ? face : (face = hung()); if (veil && g.t - veil.t < Z.veil) return face && face.veil && face.name === veil.why ? face : (face = cover(veil.why, veil.art)); veil = null; const H = his(), s = seek();
      if (H && waitN === H.n) return face && face.wait ? face : (face = { ...cover('等他下一手', face && face.art), wait: true }); waitN = -1;
      if (s) { own3 = null; if (face && face.roped && !face.hung && face.src === s.q && face.at === s.i) return face; face = proxy(s.q, s.i); face.t0 = g.t; plus('see'); return face; }
      if (H && !H.trio && face && face.roped && !face.hung) return face; /* 他換牌中間的空檔 */ if (H && H.trio && !page() || !H) { if (!own3 || k.stale(own3) || have.some(q => q && q.id === own3.id)) own3 = T.one ? T.one(have) : null; return (face = own3) || cover('沒有可以拉的'); } return face && face.hole ? face : (face = cover(H && H.first && !H.open ? '他在想戰術' : '他正在抽牌'));
    };
    T.deal = C => {
      const cy = C.saving, rope = cy && cy.roped; let out; T.one = have => C.one(have); if (first && !cy) { first = false; const w = k.eco().find(e => e[1].id === 'wrk'), G = k.squad('gun', 'def', { n: 1 }); out = [w && w[1], G].filter(Boolean); if (out.length < 2) out = C.base(2); } else { first = false; if (cy && !rope) { out = C.base(2); out = out.filter(q => q !== cy); out.splice(Math.min(1, C.spot), 0, cy); } else { out = (rope ? C.base(3).filter(q => q !== cy) : C.base(2)).slice(0, 2); } }
      own3 = null; if (rope) { face = cy; return [...out, cy]; } return [...out.slice(0, 2), slot3(out)];
    };
    T.step = () => {
      if (X.rope) { const H = his(), r = X.rope; if (H && H.trio && !(H.first && !H.open) && !H.trio.includes(r.src)) { const q = H.trio[r.at], b = q && !q.hole && !q.roped && (q.base || q); if (b && b.id === r.id && !q.aid && q.kind !== 'sos') { r.src.tied = false; r.src = q; q.tied = true; return; } /* 還是同一種，只是變多幾個：繩子跟著 */ drop(true); plus('void'); veil = { t: g.t, why: '他那張換掉了，錢退回', art: r.art }; } }
      if (!X.trio || (X.first && !X.open)) return; const q = X.trio[2]; if (X.want && X.want.roped) { const s = seek(); if (!s || s.q !== X.want.src) { if (!page() || !his()) { X.want = X.carry = null; X.msg = '那張不見了，先不存了'; } } } if (X.aim || (g.tick % 3 && !(q && q.hung && !X.rope))) return; if (q && !q.hole && !q.roped && q === X.want) return; const z = slot3([X.trio[0], X.trio[1]]); if (z && z !== q) { X.trio[2] = z; X.dealT3 = g.t; X.n2++; }
    };
  }; };
  if (node) module.exports = init; else init(root.TRIO);
})(this);
