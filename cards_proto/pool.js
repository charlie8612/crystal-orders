// 兩排牌的規則（設計文件第 7 節「兩排牌各管一件事」）。一句話：下排是你帶來的，上排是場上長出來的。
// 上排 upper()：每個動作自己說「什麼時候在池子裡」（when）和「現在多合用」（fit，4 以上＝很急）。三格怎麼抽：一格給最要緊的；開打時進攻、防守一定各有一張；
//   剩下的照合用程度隨機；特別牌自己帶來的動作最多一格；三格不會全是同一類。出現之後只要還做得到就留著，有空格才補；很急的、或開打了少進攻／防守，才擠掉最不要緊的那張。
//   誰強誰弱、有沒有在打：只問 sit.js，這裡不算。
// 下排 lower()：機率＝牌本身 × 情況 × 傾向 × 連貫（odds），每張永遠大於零。
// 數字全部在 cards.js 的 K.pool、K.hand、K.kits。只有開了新牌（g.deck）的場次才用；沒選種族的跟以前一樣。
// 加一個動作：在 ACTS 加一段就好。特別牌的動作寫在牌檔的 acts()／hot()，會自動進池子，牌離場就自己不見。
(function (root) {
  const node = typeof module !== 'undefined', K = node ? require('./cards.js') : root.CARDS, R = node ? require('../rts_proto/sim.js') : root.RTS, D = R.D, B = D.blds, DM = D.math || Math, Z = K.pool, H = K.hand;
  const CLS = {}; for (const c in Z.cls) for (const id of Z.cls[c]) CLS[id] = c;
  const kindOf = q => (q.sp ? 'card' : CLS[q.id] || 'aid'); // 這個動作算哪一類
  const near = (a, b, r) => R.hyp(a.x - b.x, a.y - b.y) < r;

  // ---------- 上排多出來的動作（其他的在 pick.js 的 live() 和 act()）。S 是現在的場面，見下面 scene()；誰強誰弱一律問 S.sit（sit.js），這裡不自己算 ----------
  const dare = (S, go, s) => S.P.dare(go, s, !S.th || !!S.th.old), left = (S, go) => (S.G.dare && S.G.dare.go === go ? Math.ceil(S.G.dare.until - S.g.t) : 0) /* 大於零＝正在做。玩家按的做到底、沒有秒數（plan.js 的 sally） */, by = (d, l) => l[(d ?? 0) + 1];
  const ACTS = [
    { id: 'hug', slot: 0, name: () => '排好守家', when: S => S.at && S.home.length > 0 && !S.P.rushing(), can: S => S.home.length > 0 && !S.P.rushing(), /* 人退了也留著：常常過幾秒又來 */ fit: S => (left(S, false) > 0 ? 1.4 : !S.Z.length ? 1.8 : by(S.sit.home.d, [3.2, 2.2, 1.4])),
      line: S => { const n = left(S, false); return !S.at ? `現在沒人來，${S.home.length} 個先排好` : n > 0 ? '排好了，他沒走就不追出去' : `${S.home.length} 個靠著${S.tur ? '碉堡' : '基地'}打，不追`; }, run: S => { S.P.defend(S.at || S.P.bases()[0]); return dare(S, false, 20); }, nope: '家裡沒有兵了' },
    { id: 'clash', slot: 2, name: () => '衝上去打', when: S => S.P.rushing() || (S.at && S.th && S.home.length > 1), fit: S => (left(S, true) > 0 ? 1.4 : by(S.sit.home.d, [1.2, 2.4, 3.2])),
      line: S => { const n = left(S, true); return n > 0 && S.P.rushSay() ? S.P.rushSay() : n > 0 && S.P.rushers().length ? `正在衝，${S.P.rushers().length} 個` : !S.th || S.th.old ? '他退開了，再進來就衝上去' : n > 0 ? '正在衝' : `${S.P.rushers(S.th).length || S.home.length} 個一起衝，${S.sit.who(S.sit.home.d)}`; }, run: S => dare(S, true, S.th && S.th.old ? 20 : 14), nope: '人已經走了' },
    { id: 'into', slot: 2, name: () => '照樣衝進去', when: S => !!S.P.into(), fit: () => 5.5, glow: () => 2, /* 一定要馬上拿出來；要不要進去由他決定，所以不發亮 */ line: S => { const z = S.P.into(); return z ? `${z.L.length} 個進去打，他有 ${z.tw} 座會開火` : '人已經走遠了'; }, run: S => S.P.goInto(), nope: '人已經走遠了' },
    { id: 'fall', slot: 0, name: () => '先退回來', when: S => S.P.rushing() && S.P.rushers().length > 0, fit: S => (S.P.rushFew() ? 5 : by(S.sit.home.d, [5, 2.2, 1.2])), line: S => (S.P.rushFew() ? '人比他少，先退回家裡守' : S.sit.home.d === -1 ? '打不過，先退回家裡守' : S.sit.home.d === 1 ? '現在佔上風，退了可惜' : '不追了，退回家裡守'), run: S => S.P.rushBack(), nope: '已經回來了' },
    { id: 'push', slot: 2, name: () => '全力壓上', when: S => S.out.length > 0, fit: S => (S.f == null ? 1.2 : S.allin > 0 ? 1.3 : by(S.sit.front.d, [1.2, 2.2, 2.6])), line: S => S.pushSay(), run: S => { if (S.G.atk.mode === 'poke') S.P.press(); S.P.hold(20); return null; } },
    { id: 'pull', slot: 0, name: () => '拉回主力', when: S => S.out.length > 0, fit: () => 1.1, line: S => `${S.out.length} 個退到${S.P.outpost() ? '前線堡壘' : '最近的基地'}`, run: S => S.P.pull('atk') },
    { id: 'hback', slot: 0, name: () => '拉回騷擾隊', when: S => S.har.length > 0, fit: () => 0.5, line: S => `${S.har.length} 個先退回來`, run: S => S.P.pull('har') },
    { id: 'turn', slot: 1, name: () => '主力換一路', when: S => S.out.length > 0 && S.f == null && !S.th, fit: () => 0.9, make: S => S.turn() },
  ];

  // ---------- 上排：抽三張。按鈕出現之後，只要還做得到就留著；一直換來換去，看到了也來不及按 ----------
  const NAMED = { save: 1, cede: 1, meet: 1, raze: 1, more: 1 }, ALIAS = { slip: 'raid' }, sameAt = (a, b) => a.id === 'save' && b.id === 'save' && !a.fort && !b.fort && !!a.at && a.at === b.at, /* 去救、去護苗、全部集合：去同一座基地就是同一件事 */ keyOf = q => (q.id === 'save' && q.at && !q.fort ? 'save@' + q.at.id : NAMED[q.id] ? q.id + q.name : ALIAS[q.id] || q.id), SAME = { go: 1, raid: 1, slip: 1, drop: 1 }, alike = (a, b) => a.name === b.name || sameAt(a, b) || !!(SAME[a.id] && SAME[b.id]); // 同一個代號、去的地方不一樣，算兩張；名字和意思都一樣的（兩種騷擾）算同一張。alike：名字變了是不是還是同一件事
  function upper(e) {
    const { g, P, X, SLOT, CAN, NOPE, HIT3, cool, OPP, sit } = e, W = K.pick, T3 = [0, 1, 2], hold = [-9, -9, -9], off = [0, 0, 0], bad = [0, 0, 0], was = {}, since = {}, skip = {}, blank = e.blank, why = ['', '', '']; /* why：每一格上次為什麼收掉（量測用） */ let turnT = 0, now = null, lit = null;
    for (const a of ACTS) { SLOT[a.id] = SLOT[a.id] ?? a.slot; if (a.nope) NOPE[a.id] = NOPE[a.id] || a.nope; if (CLS[a.id] === 'atk') HIT3[a.id] = 1; const old = CAN[a.id]; CAN[a.id] = q => (q.own ? (a.can || a.when)(scene()) : !old || old(q)); }
    for (const id in Z.slot) SLOT[id] = SLOT[id] ?? Z.slot[id]; for (const id of ['raid', 'slip', 'duo', 'drop', 'poke', 'press']) CAN[id] = q => (!q.ok || q.ok()) && !(q.cost() > Math.max(0, R.cash(g, P.o)));
    const errand = q => !!q && (q.errand || Z.errand.includes(q.id)); // 要派兵走開的雜事
    const scene = () => { // 現在的場面：每一步只算一次。有沒有在打、打不打得贏，都看 sit（停火幾秒才算打完，按鈕才不會跟著槍聲閃）
      if (now && now.t === g.t && now.n === X.log.length) return now; const at = sit.home.d == null ? null : sit.home.at, th = P.threat() || (at && g.t - sit.home.hit < K.sit.keep[1] ? { v: 0, n: 0, x: at.x, y: at.y, old: true } : null), home = P.team('def').filter(u => !u.tour && !u.post && !u.air), out = P.out(), f = sit.front.d == null ? null : sit.front.f, n = P.army().filter(u => !u.air).length, gate = out.filter(u => near(u, P.away, 520)).length;
      return (now = { g, P, X, sit, G: P.G, t: g.t, n: X.log.length, th, at, home, out, f, few: ((!!th && !th.old) || (!!at && !!P.coming())) && n <= Z.few, Z: at ? P.foes().filter(u => u.k !== 'wrk' && near(u, at, 430)) : [], har: P.team('har'), cap: e.cap(), allin: Math.max(0, (P.G.atk.allin || 0) - g.t), tur: !!at && g.blds.some(b => b.o === P.o && b.k === 'tur' && b.up && !b.dead && near(b, at, 210)), busy: f != null || !!th || sit.away() || gate > 2, coming: !!P.coming(), trade: e.trade, turn: e.turn, pushSay: e.pushSay });
    };
    const battle = S => !!S.th || S.f != null;
    const pool = () => { // 池子：現在做得到的全部動作
      const S = scene(), l = new Map(), put = (w, q) => { if (!(w > 0) || cool[q.id] > g.t || (errand(q) && S.busy) || (CAN[q.id] && !CAN[q.id](q))) return; const k = keyOf(q), a = l.get(k), z = { key: k, id: q.id, w, q, sp: !!q.sp, c: kindOf(q) }, plain = [z, a, a && a.plain].filter(b => b && !b.sp).sort((b, c) => c.w - b.w)[0]; if (a && a.w >= w) { a.plain = plain; return; } z.plain = plain; l.set(k, z); }; /* plain：同一顆按鈕的普通版本（出擊／多派人去推） */
      for (const [w, q] of e.live()) put(w, q); if (S.few) for (const q of e.rescue()) put(5, { ...q, v: 5 }); else if (X.broke2()) for (const q of e.rescue(true)) put(4.2, { ...q, v: 4.2 }); /* 沒收入又開不起礦：讓他能賣房子換錢 */ const slow = S.th || (S.coming && !S.out.length) ? 0.4 : S.f != null ? 0.7 : 1; for (const [w, q, v] of e.calm()) put(Math.min(3.6, w) * slow, { ...q, kind: 'hot', v: slow < 1 ? Math.min(v, 2) : v });
      for (const a of ACTS) if (!l.has(a.id) && a.when(S)) { const w = a.fit(S); put(w, a.make ? { ...a.make(S), kind: 'hot', v: w, own: true } : { id: a.id, kind: 'hot', own: true, cost: () => 0, art: { hug: 'tur', fall: 'back', clash: 'go', into: 'go', trade: 'go', push: 'go', pull: 'back', hback: 'back' }[a.id], name: a.name(S), line: () => a.line(scene()), run: () => a.run(scene()), v: a.glow ? a.glow(S) : w }); }
      return l;
    };
    const anti = (a, b) => (OPP[a] || []).includes(b) || (OPP[b] || []).includes(a), kk = q => q.key ?? q.id, KIN = {}; Z.kin.forEach((L, i) => { for (const id of L) KIN[id] = i + 1; }); const kin = (a, b) => kk(a) !== kk(b) && (a.id === b.id || (!!KIN[a.id] && KIN[a.id] === KIN[b.id])); // 做的事差不多
    const draw = (l, out) => { // 照合用程度隨機抽一張；剛剛才看過的打折
      const m = l.map(q => Math.pow(q.w, Z.pow) * Math.pow(Z.same, out.filter(z => z.c === q.c).length) * (g.t - (was[kk(q)] ?? -99) < 12 ? Z.seen : 1)), s = m.reduce((a, b) => a + b, 0); if (!l.length) return null; let r = g.rand() * s; for (let i = 0; i < l.length; i++) if ((r -= m[i]) <= 0) return l[i]; return l[l.length - 1];
    };
    const choose = (l, have, war) => { // have：已經在上面的。回傳三張
      const out = have.slice(), all = [...l.values()], ok = q => !out.some(z => kk(z) === kk(q) || anti(z.id, q.id) || kin(z, q)) && !(q.sp && out.filter(z => z.sp).length >= Z.most) && out.filter(z => z.c === q.c).length < 2 && !Object.keys(was).some(id => anti(id, q.id) && g.t - was[id] < W.flip), top = all.slice().sort((a, b) => b.w - a.w).find(q => q.w >= Z.top && (out.includes(q) || ok(q)));
      if (top && !out.includes(top) && out.length < 3) out.push(top); // 真的要緊的一定在；都差不多的時候照機率抽，才會有變化
      for (const c of war || scene().out.length || scene().at ? ['def', 'atk'] : ['atk']) if (out.length < 3 && !out.some(q => q.c === c)) { const z = all.filter(q => q.c === c && ok(q)), m = z.slice().sort((a, b) => b.w - a.w)[0], q = m && m.w >= Z.urgent ? m : draw(z, out); if (q) out.push(q); } // 開打、主力在外面、有人要來：進攻和防守一定都有得按；在家沒事：一定有進攻
      while (out.length < 3) { const q = draw(all.filter(ok), out); if (!q) break; out.push(q); } return out;
    };
    const locked = i => hold[i] > g.t || (X.aim && X.hot[i] && X.aim.id === X.hot[i].id), age = i => g.t - X.hot[i].t0, drop = (i, r) => { const q = X.hot[i]; why[i] = r; if (q) was[keyOf(q)] = g.t; off[i] = bad[i] = 0; turnT = g.t; e.clear(i, q); };
    const show = (i, q) => { X.hot[i] = { ...q.q, t0: g.t, cls: q.c }; off[i] = bad[i] = 0; turnT = g.t; e.fresh(i); was[q.key] = g.t; };
    function heat() {
      sit.look(); now = null; const S = scene(), l = pool(), war = battle(S), both = war || !!S.at; { let one = (X.hot.find(q => q && q.sp) || null) && keyOf(X.hot.find(q => q && q.sp)); for (const q of X.hot) { if (!q) continue; const k = keyOf(q), m = l.get(k); if (!m || !m.sp) continue; if (one == null) one = k; else if (k !== one) { if (m.plain && m.plain !== m) l.set(k, m.plain); else l.delete(k); } } } /* 特別牌的動作最多一格：已經在上面的普通按鈕，不會在別張特別牌還在的時候原地變成特別牌 */ for (const k in since) if (!l.has(k)) delete since[k]; for (const k of l.keys()) since[k] = since[k] ?? g.t;
      // 一、已經在上面的：還在池子裡就更新字和分數；離開池子但還做得到的先留著；真的做不到了才收
      X.hot.forEach((q, i) => { if (!q) return; const k = keyOf(q), m = l.get(k); if (m && alike(m.q, q)) { X.hot[i] = Object.assign(Object.defineProperties({}, Object.getOwnPropertyDescriptors(m.q)), { t0: q.t0, cls: m.c, ...(sameAt(m.q, q) ? { name: q.name } : {}) }); was[k] = g.t; off[i] = bad[i] = 0; return; } q.v = Math.min(q.v, 1.5);
        if (!CAN[q.id] || CAN[q.id](q)) { bad[i] = 0; q.dim = ''; off[i] = off[i] || g.t; if (!locked(i) && age(i) >= Z.hold && (m /* 同一個東西變成別的意思：收掉，空一下再出現新的 */ || g.t - off[i] >= Z.linger || (errand(q) && S.busy))) drop(i, '過時'); } else { bad[i] = bad[i] || g.t; q.dim = NOPE[q.id] || '主力已經不在外面了'; /* 還留著、但已經做不到：畫面變淡、直接寫原因 */ if (!locked(i) && g.t - bad[i] >= Z.gone[0] && age(i) >= Z.gone[1]) drop(i, '做不到'); } });
      const on = () => T3.map(i => X.hot[i] && (l.get(keyOf(X.hot[i])) || { key: keyOf(X.hot[i]), id: X.hot[i].id, w: 0.6, c: X.hot[i].cls, sp: !!X.hot[i].sp, old: true })), shown = on().filter(Boolean), has = k => shown.some(z => z.key === k), ready = q => g.t - since[q.key] >= (q.w >= Z.urgent ? 0.3 : Z.enter), one = c => shown.filter(z => z.c === c).length < 2;
      // 二、三格都滿了，還是有非拿出來不可的（很急的、開打了卻少了進攻或防守）：擠掉最不要緊的那張。那格會先空一下，新的才出現，手指不會按錯
      const rest = !both && !S.out.length && g.t - turnT >= Z.turn; if (shown.length > 2 || (rest && shown.length > 1)) { const all = [...l.values()].filter(q => !has(q.key) && ready(q)).sort((a, b) => b.w - a.w), top = all.find(q => !(q.sp && shown.some(z => z.sp && z.w >= q.w - Z.gap)) && !shown.some(z => kin(z, q) && z.w > q.w - Z.gap)), want = []; if (shown.length > 2 && top && top.w >= Z.shove) want.push([top, false]); if (shown.length > 2 && both) for (const c of ['def', 'atk']) if (!shown.some(q => q.c === c)) { const m = all.find(q => q.c === c); if (m) want.push([m, true]); }
        for (const [q, must] of want) { const v = on().map((z, i) => [z, i]).filter(([z, i]) => z && !locked(i) && age(i) >= (q.w >= Z.dire ? Z.rush : Z.hold) && !(both && (z.c === 'def' || z.c === 'atk') && z.c !== q.c && one(z.c)) && (must ? z.w < Z.urgent : z.w <= q.w - Z.gap)).sort((a, b) => (anti(b[0].id, q.id) || kin(b[0], q) ? 1 : 0) - (anti(a[0].id, q.id) || kin(a[0], q) ? 1 : 0) || (q.sp && b[0].sp ? 1 : 0) - (q.sp && a[0].sp ? 1 : 0) || a[0].w - b[0].w)[0]; if (q.id === 'into' && !locked(SLOT.into) && on()[SLOT.into]) { drop(SLOT.into, '擠掉 into'); break; } /* 就放在他剛剛按「衝上去打」的那一格 */ if (v) { drop(v[1], (must ? '補攻守' : '擠掉') + ' ' + q.id); break; } }
        if (rest) { const L = on().map((z, i) => [z, i]).filter(([z, i]) => z && !locked(i) && z.w < 3 && all.some(q => q.w >= Z.fill && q.c !== 'card' && !shown.some(y => y !== z && (kin(y, q) || anti(y.id, q.id))))), v = L.length ? L[Math.floor(g.rand() * L.length)] : null; if (v) { skip[v[0].key] = g.t + 20; drop(v[1], '輪換'); } } // 平常沒事：隔一陣子換一張看看
      }
      // 三、有空格就補：先空 1.2 秒，再照 choose 的規矩抽
      const free = [1, 2, 0].filter(i => !X.hot[i] && g.t - blank[i] >= W.blank); if (free.length) { const have = on().filter(Boolean), L = new Map([...l].filter(([k, q]) => ready(q) && !(skip[k] > g.t) && (q.w >= (have.length > 1 ? Z.third[both ? 0 : 1] : have.length ? Z.fill : Z.lone) || ((both || S.out.length) && (q.c === 'def' || q.c === 'atk'))))); for (const q of choose(L, have, war)) { if (have.includes(q) || !free.length) continue; const s = SLOT[q.id] ?? 1, i = free.includes(s) ? s : free[0]; free.splice(free.indexOf(i), 1); show(i, q); } } // 每個動作有自己習慣的位置，被佔了才放別格
      // 四、同時只有一張發亮，而且方向要跟戰局一致
      { const L = X.hot.filter(q => q && q.v >= Z.urgent && ((!Z.quiet.includes(q.id) && sit.agree(q)) || !(q.v = 3.9))).sort((a, b) => b.v - a.v), old = L.find(q => keyOf(q) === lit), top = old && L[0].v - old.v < 0.5 ? old : L[0]; lit = top ? keyOf(top) : null; for (const q of L) if (q !== top) q.v = 3.9; }
    }
    return { heat, pool, scene, choose, why, touch: i => { if (X.hot[i]) hold[i] = g.t + Z.touch; }, forget: () => { for (const k in was) delete was[k]; }, kindOf, keyOf, battle: () => battle(scene()) };
  }

  // ---------- 下排 ----------
  function lower(e) {
    const { g, X } = e, M = K.mood, own = g.dk && g.dk.own && g.dk.own[e.o] ? g.dk.own[e.o] : null, basic = new Set(H.basic), last = {}; let n = 0, dry3 = 0;
    const key = q => (q.deck ? q.deck.id : q.up ? 'up' : q.id), mine = q => !!q && !basic.has(q.id) && q.id !== 'sell' && (!own || own.has(key(q))), may = q => !!q && (basic.has(q.id) || q.id === 'sell' || !own || own.has(key(q))); // mine：自己帶的；may：這一場會不會來
    // 這就是下排的算式。w：情況分數（eco、force、每張牌的 when）。回傳四個部分和乘起來的結果，測試和量測直接看得到
    const odds = (q, w) => {
      const dry = Math.min(H.wait.length - 1, last[key(q)] == null ? Math.min(n, 3) : n - last[key(q)]), card = H.base[q.deck ? 'card' : basic.has(q.id) ? 'basic' : 'own'] * H.wait[dry]; // 牌本身：自己帶的比較常來；越久沒看到越容易來
      const fit = Math.pow(Math.max(H.low, w), H.flat) * e.like(q); // 情況：現在合不合用（再加上這段時間的戰術加成）
      const lean = R.clamp(DM.exp(X.mood / M.max * (H.pull[q.id] ?? M.pull[q.id] ?? 0) * H.lean), H.floor, H.top); // 傾向：一路點下來偏進攻還是發展
      const link = e.link(q); // 連貫：接在上一張後面順不順
      return { card, fit, lean, link, p: card * fit * lean * link };
    };
    const kind = q => (q.deck ? 'card' : q.kind === 'eco' || q.kind === 'tech' ? 'eco' : q.kind === 'spy' || q.kind === 'atk' ? 'act' : 'army');
    const draw = (l, hand) => { // 照機率抽一張；一手裡同類的打折，特別牌不超過上限
      const c = hand.filter(q => q && q.deck).length, z = l.filter(([, q]) => !(q.deck && c >= H.card[0])), m = z.map(([w, q]) => odds(q, w).p * Math.pow(H.same, hand.filter(h => h && kind(h) === kind(q)).length)), s = m.reduce((a, b) => a + b, 0); if (!z.length) return null; let r = g.rand() * s; for (let i = 0; i < z.length; i++) if ((r -= m[i]) <= 0) return z[i][1]; return z[z.length - 1][1];
    };
    return { odds, draw, mine, may, key, own, kind, dealt: T => { n++; for (const q of T) if (q) last[key(q)] = n; dry3 = T.some(q => q && q.deck) ? 0 : dry3 + 1; }, thirsty: () => dry3 >= H.card[1] };
  }
  const api = { upper, lower, kindOf, CLS, ACTS }; if (node) module.exports = api; else root.POOL = api;
})(this);
