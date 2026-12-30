// 吃家：把不要的牌餵給你要的兵，吃了什麼就學會什麼本事。數字在 cards.js 的 K.race.eat。
//   X.mouth = { f: [當食物的牌], e: 哪一張在吃（拖過去才有；用點的是 null，點哪一張兵就給哪一張吃） }，還沒付錢，隨時能反悔
//   p.belly = [{ slot 第幾格, id, name, art, left 還要幾手, at 上次消化的時間 }]，付了錢才進肚子；對手看得到
// 餵的做法：點食物牌上的「餵」→ 點兵。兩下就買好了，不用先選兵、也不會一碰兵就先付掉。兩張都要餵就點兩個「餵」再點兵。拖過去也可以。
(function (root) {
  const node = typeof module !== 'undefined', K = node ? require('./cards.js') : root.CARDS, R = node ? require('../rts_proto/sim.js') : root.RTS, D = R.D, U = D.units, B = D.blds;
  const init = api => { api.way.eat = (T, { g, P, X, o, p, plus }) => {
    const Z = K.race.eat, beat = K.race.beat, belly = X.belly = p.belly = [], man = q => !!q && !q.hole && !!U[q.id] && q.id !== 'wrk'; X.mouth = null; let k = null, first = true;
    const food = q => !!q && !q.hole && !q.aid && !q.few && !T.apart(q) && q.kind !== 'sos' && q.cost() > 0, alive = () => { const m = X.mouth; if (!m) return null; m.f = m.f.filter(q => X.trio && X.trio.includes(q)); if (m.e && !(X.trio && X.trio.includes(m.e))) m.e = null; if (!m.f.length) X.mouth = null; return X.mouth; }; // man：有嘴的（只有兵）；food：能餵的（急補、救急、免費的不行）
    // 吃一口、兩口，這隊多幾隻（人口不夠就少一點）。牌上的數字跟著變：name9 是沒吃之前的名字
    const cnt9 = E => +(/×\s*(\d+)/.exec(E.name9 || E.name || '') || [0, 1])[1]; X.extra = (E, n) => (n && Z.more[E.id] ? Math.max(0, Math.min(Z.more[E.id][Math.min(n, 2) - 1], Math.floor(P.room() / U[E.id].supply) - cnt9(E))) : 0);
    const label9 = () => { for (const q of X.trio || []) if (man(q)) { q.name9 = q.name9 || q.name; const m = X.mouth && eater() === q ? X.extra(q, X.mouth.f.length) : 0; q.name = m ? q.name9.replace(/×\s*\d+/, `×${cnt9(q) + m}`) : q.name9; } };
    X.isFood = food; X.isMan = man; X.foods = q => { const m = X.mouth; return m && man(q) && !m.f.includes(q) && (!m.e || m.e === q) ? m.f : []; };
    // 吃了什麼就會什麼。v：這隊兵大約多值幾倍（副官算打不打得贏用）
    X.gift = (E, F) => { if (!F.length) return null; const q = { eat: F.map(f => f.id), v: 1 }; let n = 0; for (const f of F) { if (f.id === 'gun') { q.far = U[E.id].range < 30 ? Z.bite / U[E.id].range : Z.far; q.v *= Z.val.far; } else if (f.id === 'fast') { q.spd = Z.spd; q.quick = Z.quick; q.v *= Z.val.spd; } else if (f.id === 'art') { q.splash = Z.splash; q.v *= Z.val.splash; } else n++; } if (n) { q.tough = Z.tough[n - 1]; q.v *= Z.val.tough[n - 1]; } return q; };
    X.giftSay = F => { const l = F.map(f => ({ gun: '打得遠', fast: '跑得快、出手快', art: '打一片' })[f.id] || '更耐打'); return l.length > 1 && l[0] === l[1] ? '更耐打很多' : l.join('、'); };
    // ---------- 給畫面讀的（不改規則）：試玩 15 的「養胖再放」也是同一組名字，畫面不用分兩版 ----------
    //   X.kindOf(食物) → 'gun' 打得遠、'fast' 跑得快、'art' 打一片、'etc' 耐打；X.abil 是中文名
    //   X.pet() → 已經決定給誰吃的那一隊：{ q 那張兵, i 第幾格, eat: [{ id, art, name }], kinds: ['etc', …], n 幾口, max }；還沒決定、沒在吃是 null
    //   X.bars(食物, 兵) → { id, kind, bites, now, next, dull, say }：吃這一口的前後；X.bars(null, 兵) → { id, now, bites }，如果有牌等著被吃、點牠就會吃到，也有 next
    //   now、next 都是一隻的 { n 幾隻, range 射程, spd 速度, every 幾秒打一下, area 範圍（槍兵衝車＝濺到旁邊幾成傷，砲車＝炸開的圈）, hp 等於多少血 }；dull：這種兵吃這個幾乎沒差
    const ABIL = X.abil = { gun: '打得遠', fast: '跑得快', art: '打一片', etc: '耐打' }, kindOf = X.kindOf = q => (['gun', 'fast', 'art'].includes(q.id) ? q.id : 'etc'), TOP9 = 2, dull9 = (e, z) => e.id === 'art' && (z === 'gun' || z === 'art'), list9 = l => l.map(f => ({ id: f.id, art: f.art, name: f.name })); // 砲車本來就打得遠、本來就打一片：現在的規則吃了都沒有用
    const one9 = (E, F) => { const u = U[E.id], G = X.gift(E, F) || {}, m = cnt9(E) + X.extra(E, F.length); return { n: m, range: Math.round(u.range * (G.far || 1)), spd: Math.round(u.spd * (G.spd || 1)), every: Math.round(u.every * (G.quick || 1) * 100) / 100, area: u.splash ? u.splash : G.splash ? Math.round(G.splash.part * 100) : 0, hp: Math.round(u.hp / (G.tough || 1)) }; };
    const eater = () => { const m = X.mouth; if (!m || !X.trio) return null; if (m.e) return m.e; const l = X.trio.filter(q => man(q) && !m.f.includes(q)); return l.length === 1 ? l[0] : null; };
    X.pet = () => { const m = X.mouth, e = eater(); return m && e ? { q: e, i: X.trio.indexOf(e), eat: list9(m.f), kinds: m.f.map(kindOf), n: m.f.length, max: TOP9 } : null; };
    X.mayFeed = X.canFeed = f => food(f) && f !== X.want && !X.aim && !!X.trio && X.trio.some(q => q !== f && man(q)); X.noFeed = () => '';
    X.biteSay = (f, e9) => { const e = e9 || eater(); if (!food(f)) return ''; const z = kindOf(f), m = X.mouth, again = z === 'etc' && m && m.f.some(q => q !== f && q !== e && kindOf(q) === 'etc'); return e && dull9(e, z) ? (e9 ? `${U[e.id].name}本來就${ABIL[z]}，沒差` : '') : again ? '更耐打很多' : ABIL[z]; };
    X.petSay = () => { const p9 = X.pet(); return p9 ? X.giftSay(X.mouth.f) : ''; };
    X.bars = (f, e = eater()) => { if (!man(e)) return null; const m = X.mouth, got = m ? m.f.filter(q => q !== e && q !== f) : [], sure = eater() === e, base = sure ? got : [], G = { id: e.id, bites: base.length, now: one9(e, base) }; if (f) { if (!food(f) || f === e) return G; const z = kindOf(f); return { ...G, kind: z, next: one9(e, [...got.slice(-1), f]), dull: dull9(e, z), say: X.biteSay(f, e) }; } return !sure && got.length && !(m && m.e) ? { ...G, kind: kindOf(got[got.length - 1]), next: one9(e, got), dull: got.every(q => dull9(e, kindOf(q))), say: got.map(q => X.biteSay(q, e)).join('、') } : G; };
    // 給畫面：現在該餵哪張給哪張 → null 或 { from, to, kind }。同一手一旦說了就不變；正在存錢、選地點、牌已經含在嘴裡、家裡被打、錢還要等 8 秒以上：null。只讀，畫面一直問也沒關係（同一手一秒最多真的算一次）
    let tipK = '', tipV = null, tipT = -9; X.feedTip = () => {
      if (!X.trio || (X.first && !X.open) || X.aim || X.want || X.pit || X.mouth || X.sos || P.threat() || [0, 1, 2].some(i => X.old(i)) || g.t - X.dealT < 0.3) return null; const key = X.n + '|' + X.trio.map(q => (q ? q.id + (q.num || '') : '')).join(); if (key !== tipK) { tipK = key; tipV = null; tipT = -9; } if (tipV || g.t - tipT < 1) return tipV; tipT = g.t;
      const t = (node ? require('./foe.js') : root.FOE).feedTip(g, P, X), short = t ? X.trio[t.to].cost() - Math.max(0, X.purse()) : 0; tipV = t && X.canFeed(X.trio[t.from]) && short <= 8 * R.income(g, o) ? t : null; return tipV; };
    const own = q => { const m = X.mouth; if (m && m.e === q) X.mouth = null; }, only = () => X.trio.filter(q => man(q)); // 嘴裡有東西的兵被拿去餵：先吐出來
    const mark = i => { const q = X.trio[i]; if (!food(q) || q === X.want) return 'none'; const m = X.mouth; if (m && m.f.includes(q)) { m.f = m.f.filter(f => f !== q); alive(); return 'spit'; } own(q); let f = X.mouth ? X.mouth.f : []; if (!only().some(z => z !== q && !f.includes(z))) { if (!only().some(z => z !== q)) return 'none'; f = []; } /* 剩下的兵都被當食物了：改成餵這一張 */ if (f.length > 1) f = f.slice(1); X.mouth = { f: [...f, q], e: X.want && man(X.want) && !f.includes(X.want) ? X.want : m && m.e && m.e !== q && !f.includes(m.e) ? m.e : null }; return 'feed'; };
    const stuff = (i, j) => { const q = X.trio[i], e = X.trio[j]; if (i === j || !food(q) || !man(e) || q === X.want) return 'none'; own(q); let m = X.mouth; const f = (m ? m.f : []).filter(z => z !== q && z !== e); X.mouth = { f: [...f, q], e }; return 'feed'; };
    T.may = id => !belly.some(b => b.id === id); T.ban = s => new Set([...s, ...belly.map(b => b.id)]); T.sift = z => { for (const c in z) z[c] = z[c].filter(e => e[1] && T.may(e[1].id)); return z; };
    T.lock = q => !!(q && (q.hole || (X.mouth && X.mouth.e && X.mouth.e === X.want && X.mouth.f.includes(q)))); // 正在存錢的那張已經含在嘴裡的，不會被換掉
    T.tap = i => { if (typeof i !== 'number' || i < 0) return undefined; const no = X.aim || !X.trio || (X.first && !X.open); if (i >= 20) { i -= 20; return no ? 'none' : stuff(Math.floor(i / 3), i % 3); } if (i >= 10) return no ? 'none' : mark(i - 10); if (no) return undefined; const q = X.old(i) || X.trio[i]; if (q && q.hole) return 'none'; if (q && X.mouth && X.mouth.f.includes(q)) { mark(i); return 'spit'; } return undefined; }; // 點到已經當食物的那張：放回來，不會買下去
    T.mine = (i, e) => i >= 10 || e === 'spit';
    T.back = (old, q) => { const m = X.mouth, now = X.trio || [], f = m ? m.f.map(z => old.trio[now.indexOf(z)]).filter((z, i) => z && z.id === m.f[i].id && z !== q && food(z)) : []; X.trio = old.trio.slice(); X.mouth = f.length ? { f, e: null } : old.mouth || null; }; // 剛換牌那一下點的算舊的：連嘴裡的一起算（牌只是變多幾個、還是同一種，剛點的「餵」也算）
    const cardInc = () => ({ id: 'inc', kind: 'eco', art: 'inc', name: D.ups.inc.name, line: '每個工兵都挖得比較多', ok: () => R.upCost(g, o, 'inc') != null, cost: () => R.upCost(g, o, 'inc') ?? 0, run: () => R.upgrade(g, o, 'inc') });
    const soldier = have => { const u = new Set(have.map(q => q.id)), l = k.pools().F.filter(e => man(e[1])); return k.choose1(l, u) || k.kinds().map(z => k.squad(z, k.now3()) || k.quick2(z)).find(q => q && !u.has(q.id) && !k.stale(q)) || null; };
    T.ready = z => { k = z; };
    T.deal = C => { // 肚子裡的格子空著；兩格以上至少一張兵，只剩一格一定是兵（都不是肚子裡那種）
      const cy = C.saving, m = cy && X.mouth && X.mouth.e === cy ? X.mouth : null; X.mouth = m; const n = 3 - belly.length; let out;
      if (first && !cy && n === 3) { first = false; const w = k.eco().find(e => e[1].id === 'wrk'), G = k.squad('gun', 'def', { n: 1 }); out = [cardInc(), w && w[1], G].filter(Boolean); if (out.length < 3) out = C.base(n); else for (let i = 2; i > 0; i--) if (i === 1) { const j = Math.floor(g.rand() * 2); [out[i], out[j]] = [out[j], out[i]]; } } else { first = false; out = C.base(n); }
      if (!out.some(man)) { const s = soldier(out), i = [...out.keys()].reverse().find(i => out[i] !== cy && !out[i].aid && !C.kept.includes(out[i])); if (s && i != null) out[i] = s; }
      const T3 = [null, null, null]; for (const b of belly) T3[b.slot] = hole(b); const put = (q, i) => { if (i != null && i >= 0 && !T3[i]) T3[i] = q; else { const j = T3.indexOf(null); if (j >= 0) T3[j] = q; } }; const rest = out.slice(); for (const { q, i } of C.keptAt) if (rest.includes(q)) { put(q, i); rest.splice(rest.indexOf(q), 1); } if (cy && rest.includes(cy)) { put(cy, C.spot); rest.splice(rest.indexOf(cy), 1); } rest.forEach(q => put(q)); return T3;
    };
    const hole = b => ({ id: 'belly' + b.slot, hole: true, kind: 'hole', art: b.art, name: b.name, b, line: () => `還要 ${b.left} 手`, cost: () => 1e9 }); X.holeOf = hole;
    T.rest = (C, l) => (C.keep && X.mouth && X.mouth.e === C.keep ? l.filter(q => X.mouth.f.includes(q)) : []); // 先買別張：存錢那張嘴裡的還含著
    T.chosen = (C, run) => { // 付得成才真的吃下去
      const q = C.picked, f = X.foods(q).slice(), n = P.plans.length, m = man(q) ? X.extra(q, f.length) : 0, e = run(); if (e) return e; plus('pick'); const free = X.trio ? X.trio.filter(z => food(z) && z !== q).length : 0; if (man(q) && free) plus('chance'); if (man(q)) plus('ate' + f.length); if (!f.length) { if (!(C.keep && X.mouth && X.mouth.e === C.keep)) X.mouth = null; return null; }
      if (P.plans.length > n) { const pl = P.plans[P.plans.length - 1], z = pl.steps.find(z => z.t === 'units'), a = z && z.mix.find(e => e[0] === q.id); pl.gift = X.gift(q, f); if (a && m) { z.n += m; a[1] += m; z.time += m * (K.train[q.id] || 0); if (pl.name) pl.name = pl.name.replace(/×\s*\d+/, `×${cnt9(q) + m}`); } } for (const z of f) belly.push({ slot: X.trio.indexOf(z), id: z.id, name: z.name, art: z.art, left: Z.hold, at: g.t }); T.ate = f; X.mouth = null; X.ateT = g.t; return null;
    };
    T.digest = () => { if (T.real) for (const b of belly) if (g.t - b.at >= beat - 1e-6) { b.left--; b.at = g.t; } for (let i = belly.length - 1; i >= 0; i--) if (belly[i].left <= 0) { plus('digest'); belly.splice(i, 1); } };
    T.step = () => { if (X.mouth) { alive(); if (X.mouth && !X.mouth.e && X.want && man(X.want) && !X.mouth.f.includes(X.want)) X.mouth.e = X.want; } label9(); };
  }; };
  if (node) module.exports = init; else init(root.TRIO);
})(this);
