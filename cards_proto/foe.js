// 電腦怎麼選：跟玩家一樣一次看到三個選項、選一個，不能直接控兵，也看不到迷霧裡的東西。
// rate() 替每個選項打分數；不同打法只是偏好不同（cards.js 的 styles）。
(function (root) {
  const node = typeof module !== 'undefined', K = node ? require('./cards.js') : root.CARDS, R = node ? require('../rts_proto/sim.js') : root.RTS, PLAN = node ? require('./plan.js') : root.PLAN, PICK = node ? require('./pick.js') : root.PICK, WIT = node ? require('./wit.js') : root.WIT, D = R.D, U = D.units, B = D.blds;
  // 三個種族各自怎麼想（電腦和試玩員共用）：回傳加減幾分；拆了賣直接給分
  const HITS = { go: 1, poke: 1, duo: 1, press: 1, push: 1, trade: 1, redo: 1, join: 1 };
  function tilt(g, P, X, q, V, H) {
    const p = g.p[P.o], e = g.p[1 - P.o], c = q.cost(), Z = K.race, hit = !!HITS[q.id], n = val2(H); let s = 0;
    if (hit) s += R.flags(e) * 0.7 + (e.race === 'haul' && g.packs.some(k => k.by && k.o === P.o) ? 0.5 : 0) + (e.race === 'grow' && e.shelf && e.shelf.filter(k => k && k.sz > 1).length > 1 ? 0.4 : 0); // 他欠錢、他抱著東西、他養得很大：現在打
    if (p.race === 'debt') { const d = R.owed(p), b = q.id === 'sell' && P.spare(); if (b) return b.hp < b.max * 0.45 && g.t - (b.hurtT ?? -99) < 5 ? 5 : d > 150 && (P.threat() || V < 200) ? 2.4 : 0.4; if (hit && n > 250) s += Math.min(1, d / 400); /* 欠著：去打他的房子來抵 */ if (c > p.gold && d <= 0) s += Math.min(1.7, (c - Math.max(0, p.gold)) / 250) - 0.9; } // 要借就借大的；為了小東西欠錢不划算
    if (hit && n > 250) s += Z[p.race] ? Z[p.race].bold || 0 : 0; // 這一族多愛出擊（只有電腦和試玩員用）
    if (p.race === 'grow' && q.re) s += [-0.8, 0.3, 1.4, 3.2][q.sz]; // 先出養大的，特大的再放就掉了
    return s;
  }
  const val2 = L => L.reduce((s, u) => s + U[u.k].cost, 0);
  function rate(g, P, X, q, S = {}) { // 這個選項現在值幾分
    const p = g.p[P.o], cash = X.purse(), T = g.t, val = PLAN.val, V = val(P.army()), out = P.out(), H = P.team('def').filter(u => !u.tour && !u.post), kn = Object.values(P.known).reduce((a, b) => a + b, 0), nb = P.bases().length, inc = R.income(g, P.o), id = q.id, c = q.cost(), brave = S.brave || 1.1, thin = V < Math.max(180, Math.min(900, T * 4.5)), full = R.pop(g, P.o) > R.popMax(g, P.o) * 0.85, r = kn ? val(H) / kn : T < 60 ? 0.9 : 1.2, seen = g.t - (P.seenT ?? -99) < 45;
    let s = 1.5; const like = ((g.t < 60 && !X.tact && S.pre) || S.like || {})[id] || 0;
    if (id === 'wrk') s = q.aid ? 5 : 2.7 + (T > 50 && P.bases().length > 1 && P.seats() > 3 && !X.sos ? 0.5 + Math.min(4, P.seats() - 3) * 0.2 : 0); /* 開了礦卻沒人挖，等於白開 */ else if (id === 'inc') s = c / Math.max(1, inc * D.ups.inc.gain) < 75 ? 2.4 : 1.2; else if (id === 'camp') s = T < 25 ? 1.6 : cash > 200 || !P.idle() ? 2.7 : 2;
    else if (id === 'tech') s = thin ? 1.4 : 2.3; else if (q.up) s = (cash > 400 ? 2.4 : 1.5);
    else if (U[id]) s = 2 + (q.good ? 0.7 : 0) + (thin ? 0.7 : 0) + (kn > V ? 0.5 : 0) + (out.length ? 0.3 : 0) - (full ? 1 : 0) + (id === 'gun' && P.hurt() ? 0.6 : 0); else if (id === 'all') s = cash > 450 ? 2.9 : 1.6;
    else if (id === 'wall') s = P.hurt() && P.count('tur') < nb * 2 ? 3.3 : kn > V * 1.2 ? 2.1 : 1; else if (id === 'fort') s = V > 500 ? 1.9 : 0.9;
    else if (id === 'go' || id === 'poke' || id === 'duo') s = (full ? 3 : 0) + (H.length < 7 ? -2 : r > brave * 1.4 ? 3.6 : r > brave ? 3 : r > brave * 0.75 ? 1.2 : -1) - (seen || !kn ? 0 : 0.4) + (id === 'duo' ? 1 : id === 'poke' ? 0.5 : 0);
    else if (id === 'slip') s = [...p.ghosts.values()].some(b => b.k === 'exp') ? 2.6 : 1.2; else if (id === 'press') s = val(out) > (kn || 1) * brave * 1.3 ? 3 : 0.5;
    else if (id === 'drop') s = 2.8; else if (id === 'raid') s = P.team('har').length > 3 ? 0.8 : 2.4; else if (id === 'scan') s = kn && seen ? 0.4 : T > 40 ? 1.9 : 1; else if (id === 'post') s = 0.6;
    else if (id === 'back') s = X.sos ? 3 : (P.fight() ?? 1) < 0.6 ? 2.6 : 0.4; else if (id === 'join') s = (P.fight() ?? 1) > 0.5 ? 2.4 : 1; else if (id === 'die') s = (P.fight() ?? 1) > 0.65 ? 2 : 0.8; else if (id === 'turn') s = 0.2; else if (id === 'redo') s = 0.8 + (r > brave ? 2.4 : 0); else if (id === 'focus') s = 4; else if (id === 'trade') s = val(H) + val(out) > 1.6 * (kn || 1) ? 2.4 : 0.6;
    if (id === 'gap') s = r > brave * 0.7 ? 3.6 : 1.6; else if (id === 'stomp') s = 3.6; /* 對吃家、對養家才有的兩顆 */ if (id === 'bell') s = 3.2; if (X.sos && id === 'wall') s = P.coming() && !P.threat() ? 3.1 : 2; /* 人還在路上：先蓋碉堡 */ if (['go', 'poke', 'duo', 'slip', 'raid', 'press', 'drop'].includes(id) && P.coming()) s -= 3; // 他快到了，別把兵派出去
    if (g.deck) s = g.deck.rate(g, P, X, q, s); const lack = c - Math.max(0, cash); if (lack > 0) s -= Math.min(1.6, lack / Math.max(4, inc) / 18); if (g.race) { if (q.id === 'sell') return tilt(g, P, X, q, V, H); s += tilt(g, P, X, q, V, H); } return s + like; // 要等越久，越不划算
  }
  // 該不該開礦、開哪一塊：第二座看打法（w：幾秒後、有幾個兵、幾座碉堡），之後看礦剩多少、兵夠不夠
  function dig(g, P, X, S = {}, w = {}) {
    if (X.pit || X.aim || (!X.broke() && (X.sos || P.threat() || P.coming())) || P.plans.some(q => q.card === 'exp' && !q.end)) return null; const l = X.spots(), nb = P.bases().length, T = g.t * (g.p[P.o].race === 'debt' ? K.race.debt.dig : 1) /* 借得到就早點開：多一座礦，能借的也多一倍 */, n = P.army().length; if (!l.length || nb > 5) return null;
    const poor = X.oreLeft() < 0.35 || P.seats() < -2, V = PLAN.val(P.army()), like = (S.like || {}).exp || 0; if (poor) return l[0]; if (P.seats() > 3) return null;
    if (nb === 1) return (T >= (w.at || 0) && n >= (w.n || 0) && P.count('tur') >= (w.tur || 0)) || T > 100 ? l[0] : null;
    return T > 62 * nb * (1 - like * 0.25) && V > Math.min(900, T * 4.5) ? l.find(s => s.gold && g.rand() < 0.35) || l[0] : null;
  }
  const tact = (g, P, X, q, S = {}) => { const m = K.open[q.open].m, b = S.brave || 1.1, thin = PLAN.val(P.army()) < Math.min(900, g.t * 3); return q.open === S.open && g.t < 100 ? 9 : 1.5 + g.rand() * 1.2 + m * (b < 1 ? 0.9 : b > 1.2 ? -0.5 : 0.3) + (thin && ['mass', 'wall', 'drag', 'push'].includes(q.open) ? 0.6 : 0) + (X.oreLeft() < 0.35 && q.open === 'greed' ? 1.5 : 0); }; // 選戰術：第一次照自己的打法，之後看情況
  // 上排即時指揮：建議程度（v）夠高才按
  const quick = (X, min = 4) => { let b = -1, s = min; if (X.meldWay === 'always') { const i = X.hot.findIndex(q => q && q.id === 'meld'); if (i >= 0) return i; } X.hot.forEach((q, i) => { if (q && q.v >= s && !(q.id === 'meld' && ['never', 'watch'].includes(X.meldWay))) /* meldWay 只有量測用：從來不拼、能拼就拼 */ { s = q.v; b = i; } }); return b; };
  // 新的上排：出擊、騷擾、分兵也在上面。跟下排同一把尺打分數，夠高才按；平常發亮的（v 到 4）還是先按
  const MOVE = { go: 1, poke: 1, duo: 1, raid: 1, slip: 1, press: 1, drop: 1, join: 1, turn: 1 }; if (WIT) WIT.moves(MOVE); const CALM = {}; for (const k of 'go poke duo slip press raid drop trade meet push dive redo focus c_snowball c_truck tr_load ty_out ty_poke mv_go fw_push stomp gap'.split(' ')) CALM[k] = 1; /* 新手難度的前兩分鐘：會有兵跑到你家的，全部先不做（以前漏了滾大球、補貨車載兵這幾樣） */
  const quick2 = (g, P, X, S, hot = 4) => { const mv = q => !!q && !!MOVE[q.id] && !q.sp; let b = -1, s = hot; X.hot.forEach((q, i) => { if (q && !mv(q) && q.v >= s && !(q.id === 'meld' && ['never', 'watch'].includes(X.meldWay))) { s = q.v; b = i; } }); if (b >= 0) return b; s = K.pool.go; X.hot.forEach((q, i) => { if (!mv(q) || g.t - q.t0 < 0.3 || q.cost() > Math.max(0, R.cash(g, P.o))) return; const v = rate(g, P, X, q, S) + (q.v >= 4 ? 1 : 0) + g.rand() * 0.3; if (v >= s) { s = v; b = i; } }); return b; };
  const road = (X, wild) => { const l = X.lanes(); return wild ? Math.floor(wild * 3) % 3 : l.slice().sort((a, b) => a.risk - b.risk)[0].i; };
  function study(g, P, X, want) { const l = X.labs(), n = Object.values(P.known).reduce((a, b) => a + b, 0) || 1, w = l.map((q, i) => (!q ? -9 : (want === q.k ? 1 : 0) + (q.k === 'siege' ? 0.4 + (P.known.gun || 0) / n * 0.5 : q.k === 'stim' ? 0.7 + (P.known.fast || 0) / n * 0.4 : 0.5) + (g.p[P.o].lv[q.k] ? 0.35 : 0))); return w.indexOf(Math.max(...w)); } // 選哪條科技
  // 電腦只能按跟人一樣的按鈕（12-29 使用者）：下排三張 X.choose、指揮三張 X.hit、開礦 X.askMine、左下角 T2.set／T2.home9。看到的資訊可以比人多，但不准直接叫副官（P.xxx）或改兵
  function make(g, P, opt = {}) {
    const Q = K.diffs[opt.diff || g.diff] || K.diffs.normal, names = Object.keys(K.styles).filter(s => !(Q.calm && (s === 'rush' || s === 'raid'))), /* 新手：第一個戰術不抽快攻、也不抽獸群騷擾（那張 51 秒就送車出門，80 秒到你家），之後都可以用 */ sk = opt.style || names[Math.floor(g.rand() * names.length)], S = K.styles[sk], p = g.p[P.o], X = opt.X || (Q.old && (P.sharp = false), PICK.make(g, P, { open: S.open })) /* opt.X：替玩家按（示範）。用玩家那一套牌和按鈕，規則完全一樣 */, me = { style: sk, label: S.name, beat: K.open[S.open].beat, X, log: [] }; if (!opt.X) p.inc = Q.inc;
    const wait = () => Q.wait[0] + g.rand() * (Q.wait[1] - Q.wait[0]), line = opt.tech || Object.keys(K.tech)[Math.floor(g.rand() * 3)]; const w = S.dig[Math.floor(g.rand() * S.dig.length)]; let t = 1 + g.rand(), n = -1, dt2 = 0.5, dt3 = 1; me.w = w; let fed9 = -1;
    me.think = dt => {
      if (!K.xSave9 && P.me && X.pit && !X.sos && !P.threat() && !P.coming() && R.cash(g, P.o) < X.pit.pay && X.pit.pay - R.cash(g, P.o) < R.income(g, P.o) * 45 && PLAN.val(P.army()) >= 0.7 * Object.values(P.known).reduce((a, b) => a + b, 0)) t = Math.max(t, 0.3); // 按了「開礦」就先不買別的，存到夠（家裡有事、兵比他少太多、或四十五秒內存不到，就照常買牌）。人的規則是「牌一律先買、開礦往後延」，電腦以前一直買牌，錢永遠存不到，五分鐘都只有一座基地
      if (X.t9) WIT.stand(g, P, X);
      if (!opt.X) X.tick(dt); if (g.over) return; if (g.deck && !P.me) g.deck.think(g, P, X, dt); /* P.me：法術由副官放，X.tick 裡會叫 */ if (P.me && P.T2) { // 左下角那三顆按鈕，電腦也會按：兵夠了分成兩團；主力在外面、家裡被打，就打開「守家」
        const T = P.T2; if (T.n < 2 && g.t > 45 && g.t - T.back > 30 && P.army().filter(u => !u.air).length >= 8) { T.set(2); me.log.push([Math.round(g.t), '兵團 2']); } if (!T.grd && P.out().length > 5 && P.threat()) { T.home9(true); me.log.push([Math.round(g.t), '守家']); } }
      if ((dt3 -= dt) <= 0) { dt3 = wait() * 0.5; const pool = g.dk && g.dk.pool; let i = pool ? quick2(g, P, X, S) : quick(X); if (i < 0 && (S.brave || 1.1) <= 1) i = X.hot.findIndex(q => q && q.id === 'charge'); /* 膽子大的，硬換也衝 */ const q = X.hot[i]; if (q && !(g.t < Q.calm && (CALM[q.id] || (pool && MOVE[q.id]))) && !(q.id === 'redo' && PLAN.val(P.army()) < (S.brave || 1.1) * Object.values(P.known).reduce((a, b) => a + b, 0)) /* 剛打贏：照自己的膽量決定要不要追出去 */ && Q.slip < g.rand()) { const y9 = opt.say && opt.say(q); let e = X.hit(i); if (e === 'aim') { X.aimT = -9; e = X.choose(q.pins ? X.best() : road(X, g.rand() < 0.3 ? g.rand() : 0)); } if (e == null) { me.log.push([Math.round(g.t), '▲' + q.name]); if (opt.did) opt.did('hot', i, y9); } } } if ((dt2 -= dt) <= 0) { dt2 = wait() * 0.4; const s = dig(g, P, X, S, w); if (s && !(X.t9 && WIT.afraid(g, P, X))) { if (opt.did) opt.did('mine', 0, opt.say({ id: 'exp', name: s.name })); /* 跟人一樣按「開礦」再選哪一塊 */ if (!P.me) X.dig(s); else if (X.askMine() === 'aim') { X.aimT = -9; X.choose(Math.max(0, X.aim.list.findIndex(z => z === s || z.id === s.id))); } } } if (!X.trio) return; if (n !== X.n + X.n2 * 1e4) { n = X.n + X.n2 * 1e4; t = X.first ? 1 : wait() * (X.sos ? 0.6 : g.t < 12 ? 0.5 : 1); if (X.t9) t = WIT.slow(X, t); } if ((t -= dt) > 0 || X.old(0) || X.old(1) || X.old(2)) return; /* 剛換牌，等看到新的再選 */ t = 1e9;
      if (Q.feed < 1 && X.t9 && X.t9.race === 'eat' && fed9 !== X.n) { fed9 = X.n; X.wit = g.rand() < Q.feed ? '' : 'never'; } /* 新手難度的吃家：一半的手忘了餵。不然新手的疊家打不過 */
      const l = X.t9 && !(X.first && !X.open) ? WIT.rank(g, P, X, S, (q, i) => (Q.slip > g.rand() ? g.rand() * 3 : rate(g, P, X, q, S) + g.rand() * 0.3) - (g.t < Q.calm && CALM[q.id] ? 9 : 0)) : X.trio.map((q, i) => [q.open ? tact(g, P, X, q, S) : (Q.slip > g.rand() ? g.rand() * 3 : rate(g, P, X, q, S) + g.rand() * 0.3) - (g.t < Q.calm && CALM[q.id] ? 9 : 0), i]).sort((a, b) => b[0] - a[0]); if (X.want && X.trio[l[0][1]] === X.want) return; if (l[0][0] < 0.5 && !X.first) { if (X.t9) t = 1; return; } if (l[0][2]) for (const c of l[0][2]) X.choose(c); /* 先餵再點 */
      const q = X.trio[l[0][1]], y9 = opt.say && opt.say(q); let e = X.choose(l[0][1]); if (e === 'aim') { X.aimT = -9; e = X.choose(q.sub ? study(g, P, X, line) : q.pins ? X.best() : road(X, g.rand() < 0.3 ? g.rand() : 0)); } if (e === 'none') t = 0.3; else { me.log.push([Math.round(g.t), q.name]); if (opt.did) opt.did('pick', l[0][1], y9 + (e === 'save' ? '（先存錢）' : '')); }
    };
    return me;
  }
  // 推薦餵：電腦會選「先餵再放」的時候，該餵哪張（from）給哪張兵（to）。沒有就 null。問了不會用掉亂數，也不改東西
  function feedTip(g, P, X) { const G = Object.create(g); G.rand = () => 0.5; const S = { brave: 1.1 }, l = WIT.rank(G, P, X, S, q => rate(G, P, X, q, S))[0], c = l && l[0] >= 1 && (l[2] || []).find(c => c >= 20); if (!c) return null; const from = Math.floor((c - 20) / 3), to = (c - 20) % 3, b = X.bars(X.trio[from], X.trio[to]); return b && b.kind && !b.dull ? { from, to, kind: b.kind } : null; }
  const api = { feedTip, make, rate, road, study, dig, quick, quick2, tact }; if (node) module.exports = api; else root.FOE = api;
})(this);
