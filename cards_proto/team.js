// 兵團（12-29 使用者定）：① 主力，② 從主力分出去的一隊。
//   新兵一律先進 ①。② 的人只從 ① 來；「補人」開著，少了副官就從 ① 補過去。
//   ② 自己找事做（自動）：① 出門就躲在側面，正面打起來從另一邊進；① 在家就輪流去看他的礦，有空檔就咬，咬完退到側面等下一次。
//   ② 往回走的路上還是 ②（st 'back'），走到主力或家裡才併回去；下次出門先找原來那幾個，所以場上永遠只有 ①② 兩群（12-29 使用者：3:10 看到三群）。
//   ② 優先用衝車、不摻槍兵：走得快才切得進去；補人也只補衝車。帶幾台由副官看情況（carN）：正面不夠人、或他砲車多，就留幾台在 ①。
//   怎麼繞、怎麼咬、什麼時候撤，都在 plan.js 的 sting；這裡只管「有沒有 ②、誰是 ②、什麼時候派、什麼時候補、怎麼回來」。
//   守家（12-29 使用者：要不要有人守家是一個獨立按鈕，預設關）：開著就留 K.team.home 那麼多人在家（u.grd），全軍出擊、分 ②、上車都不帶他們；家裡被打就一起打，打完回原位；主力在外面時，新兵先補守家、補滿才去主力。
//   只有真人用（P.me）；電腦照舊。關掉整套：K.xTeam。
(function (root) {
  const node = typeof module !== 'undefined', K = node ? require('./cards.js') : root.CARDS, R = node ? require('../rts_proto/sim.js') : root.RTS, Q = K.team, hyp = R.hyp;
  function make(e) { // e：副官那邊借來的 { g, P, G, take, enlist, fallBack, send, news, mid }
    const { g, P, G } = e, T = { n: 1, fill: true, back: -99, add: -99, ids: new Set(), grd: false };
    const on = () => P.me && !K.xTeam, men = () => P.team('har').filter(u => u.t2 && !u.dead), crew = () => { const L = men(); return L.length ? L[0].crew : null; };
    const base = () => P.army().filter(u => !u.air && !u.tour && !u.raw && !R.D.units[u.k].deck && ((u.sq || 'def') === 'def' || u.sq === 'atk')), pool = () => base().filter(u => !u.post && !u.cmd && !u.lure); // ① 的人：base 全部、pool 現在走得開的（正在打的、被騙走的不算）
    const want = n => R.clamp(Math.round(n * Q.part), Q.min, Q.max);
    // 挑誰：衝車兩台以上就全用衝車，沒有才挑槍兵；原來就是 ② 的先，再看血量；砲車不去
    const quick = L => L.length > 0 && L.every(u => u.k === 'fast'), fit = L => L.filter(u => u.k !== 'art' && u.hp > u.max * Q.hp), one = R.D.units.fast.cost, known = () => Object.values(P.known).reduce((a, b) => a + b, 0), carN = (n, rest) => { const k = known(), lack = k * Q.front - P.val(rest), stay = Math.max(lack > 0 ? Math.ceil(lack / one) : 0, k > 100 && (P.known.art || 0) / k > Q.art ? Math.ceil(n / 2) : 0); return R.clamp(n - stay, Q.min, Q.carMax); }; // n 台衝車，幾台去 ②。rest：① 其他的人。理想是槍兵正面拉扯、衝車側邊騷擾；正面不夠人、或他砲車多，就留幾台在 ①
    const pick = (L, tot) => { const ok = fit(L), c = ok.filter(u => u.k === 'fast'), by = (a, b) => (T.ids.has(b.id) ? 1 : 0) - (T.ids.has(a.id) ? 1 : 0) || b.hp / b.max - a.hp / a.max || a.id - b.id; return (c.length >= Q.min ? c : ok).sort(by).slice(0, c.length >= Q.min ? carN(c.length, L.filter(u => u.k !== 'fast')) : want(tot)); };
    // 現在派得出誰。push：玩家自己按的，① 剩一個也照派
    T.ready = push => { if (!on() || men().length) return []; const A = pool(), old = A.filter(u => T.ids.has(u.id)), L = (T.fill || !T.ids.size || (push && old.length < Q.min) ? pick(A, base().length) : pick(old, 99)).slice(0, Math.max(Q.min, A.length - (push ? 1 : Q.keep))); /* 補人關著：只有原來那幾個會再出去，死光了就沒有 ②，除非玩家自己按「繞去側面」 */ return L.length >= Q.min && A.length - L.length >= (push ? 1 : Q.keep) ? L : []; };
    T.men = men; T.crew = crew; T.on = () => on() && T.n > 1; T.show = () => on() && (T.n > 1 || men().length > 0); /* 畫面要不要分 ①②：併回去的路上還是兩群 */
    T.mark = L => { for (const u of P.army()) u.t2 = false; for (const u of L) u.t2 = true; T.ids = new Set(L.map(u => u.id)); T.n = 2; }; // plan.js 的 slip 派人出去時叫
    T.go = push => { const L = T.ready(push); if (!L.length) return '人不夠分出 ②'; const r = P.raidGo({ ids: L.map(u => u.id) }); if (!r.ok) return r.say; const q = crew(); if (q) q.ask = !!push; return null; };
    // 回去跟 ① 會合：① 在外面就去找他們，在家就回家
    T.home = L => { const out = P.out().length, hm = P.goers().filter(u => !u.air).length; e.take(L); for (const u of L) { u.wing = 0; u.raided = u.slip = u.t2 = false; } if (G.atk.st === 'attack' && out && out >= hm /* 去人多的那邊：主力在家、外面只有零星幾個，就是回家 */) return void L.forEach(e.enlist);
      const h = P.haven(e.mid(L)); for (const u of L) { u.sq = 'def'; u.on = false; u.leg = u.mic = null; u.fwd = !!h.fort; } e.send(L, h.x, h.y, 'move'); e.fallBack(L, h, true); };
    // 往回走：人還是 ②，走到了才併進去。主力在外面、還撐得住就去找他們，不然回最近的據點
    const dest = (m, q) => { const M = P.out().filter(u => u.on && !u.cv), f = P.fight() ?? 9; q.bkM = G.atk.st === 'attack' && M.length >= Math.max(2, P.goers().filter(u => !u.air).length) && f > (q.bkM ? 0.5 : 0.7); return q.bkM ? { ...e.mid(M), main: true } : e.rest9(m); };
    const arrive = (u, z) => { u.t2 = u.slip = u.raided = false; u.wing = 0; u.crew = u.ret = u.leg = u.mic = null; u.old = true; if (z.main) { u.sq = 'atk'; u.on = true; u.fwd = false; } else { u.sq = 'def'; u.on = false; u.fwd = !!z.fort; } };
    T.retreat = (L, q, hard) => { if (!L.length) return; e.take(L); for (const u of L) { u.sq = 'har'; u.on = false; u.t2 = u.slip = true; u.crew = q; } Object.assign(q, { st: 'back', n0: 0, sync: 0, hide: 0, bkM: false, back: g.t, t: 6 }); const z = dest(e.mid(L), q); e.send(L, z.x, z.y, 'move'); e.fallBack(L, z, hard); };
    T.step = (L, q) => { const z = dest(e.mid(L), q), lose = []; for (const u of L) { const r = u.ret; if (r) { r.x = z.x; r.y = z.y; } if (hyp(u.x - z.x, u.y - z.y) < (z.main ? 230 : 110) || (!r && !z.main && P.bases().some(b => hyp(b.x - u.x, b.y - u.y) < 430))) arrive(u, z); else if (!r) lose.push(u); } if (lose.length) { e.send(lose, z.x, z.y, 'move'); e.fallBack(lose, z, false); } /* 命令被清掉、人還在半路：再叫一次，不能丟在那裡 */ P.info.har = z.main ? '回去找主力' : '退回家'; if (!men().length) { q.st = 'home'; T.back = g.t; if (T.n < 2) T.ids = new Set(); } }; // sting 每一輪叫一次
    // 玩家把 ② 併回來（牌、拉回鈕、點「兵團 1」都是這個）：按鈕當場變 1，人走到了才算主力
    T.join = () => { const L = men(); T.n = 1; T.back = g.t; if (!L.length) { T.ids = new Set(); return null; } T.retreat(L, L[0].crew, true); return null; };
    T.set = n => { if (!on()) return '現在不能分團'; if (n < 2) return T.join(); T.n = 2; T.back = -99; const L = men(), q = crew(); if (q && q.st === 'back') { const z = dest(e.mid(L), q); for (const u of L) arrive(u, z); q.st = 'home'; } return null; }; // 併回來的路上又改成兩團：當場掉頭，不用先走回家
    // ---------- 守家 ----------
    const grds = T.guards = () => P.army().filter(u => u.grd && !u.dead), quota = () => { const n = base().length + men().length, z = Q.home; return on() && T.grd && n >= z[3] ? R.clamp(Math.round(n * z[0]), z[1], z[2]) : 0; }, spot = () => { const L = P.bases(), b = L.slice().sort((a, c) => hyp(a.x - P.away.x, a.y - P.away.y) - hyp(c.x - P.away.x, c.y - P.away.y))[0] || P.home; return e.nook(b); }; // 站在最靠近他的那座基地
    const post = (L, s) => { if (!L.length) return; for (const u of L) { u.grd = u.post = true; u.at = { x: s.x, y: s.y }; u.kept = u.on = u.fwd = false; u.sq = 'def'; u.leg = u.mic = u.cv = null; } const F = L.filter(u => hyp(u.x - s.x, u.y - s.y) > 90); if (F.length) e.send(F, s.x, s.y, 'move'); }, free = L => { for (const u of L) { u.grd = u.post = false; u.at = null; u.kept = true; } }; // kept：主力在外面的話，沒事就自己去會合
    T.enroll = u => { if (!T.grd || !base().includes(u) || grds().length >= quota()) return false; post([u], spot()); return true; }; // 新練好的（plan.js 的 joinNew）
    const guard = () => { for (const u of P.army()) if (u.grd && ((u.sq || 'def') !== 'def' || u.tour || u.air || u.ret)) { u.grd = u.post = false; u.at = null; } /* 被別的命令帶走了：再補一個 */ const L = grds(), n = quota(); g.p[P.o].stay9 = L.length < n; /* 補貨車看這個決定新兵從哪裡出來 */ if (L.length > n) free(L.slice(n)); if (!n || P.threat() || P.door()) return; const s = spot(), back = L.filter(u => !u.post || hyp((u.at || u).x - s.x, (u.at || u).y - s.y) > 120); if (back.length) post(back, s); if (L.length >= n) return;
      const C = pool().filter(u => (u.sq || 'def') === 'def' && !u.ret && P.bases().some(b => hyp(b.x - u.x, b.y - u.y) < 460)), lv = u => (T.ids.has(u.id) ? 2 : 0) + (u.k === 'gun' ? 0 : u.k === 'art' ? 1 : 3); post(C.sort((a, b) => lv(a) - lv(b) || a.hp / a.max - b.hp / b.max || a.id - b.id).slice(0, n - L.length), s); }; // 誰留下：槍兵先、傷的先，衝車留給 ②
    T.home9 = v => { T.grd = !!v; if (T.grd) guard(); else free(grds()); return null; };
    T.keep = v => { T.fill = !!v; return null; };
    T.cmd = v => (v === 'n1' ? T.set(1) : v === 'n2' ? T.set(2) : v === 'f1' ? T.keep(true) : v === 'f0' ? T.keep(false) : v === 'g1' ? T.home9(true) : v === 'g0' ? T.home9(false) : '沒有這個'); // 畫面和重播都走這裡：n1／n2 用幾團、f1／f0 補不補人、g1／g0 留不留人守家
    const refill = (L, q) => { // ② 躲著的時候才補：正在衝、正在繞的不等人
      const calm = q.st === 'lurk' || (q.st === 'go' && q.hide), A = pool(), car = quick(L), n = (car ? carN(L.length + fit(A).filter(u => u.k === 'fast').length, A.filter(u => u.k !== 'fast')) : want(base().length + L.length)) - L.length; if (!T.fill || !calm || n < Math.min(2, Math.max(1, 4 - L.length)) || g.t - T.add < Q.gap || P.fight() != null || P.threat()) return; const N = fit(A).filter(u => (u.k === 'fast') === car) /* 不混：衝車隊補衝車，槍兵隊補槍兵；下次出門有兩台衝車就整隊換成衝車 */.sort((a, b) => b.hp / b.max - a.hp / a.max || a.id - b.id).slice(0, n); if (!N.length || A.length - N.length < Q.keep) return; T.add = g.t; e.take(N);
      for (const u of N) { u.sq = 'har'; u.on = u.fwd = u.kept = false; u.leg = u.mic = u.cv = null; u.slip = u.raided = u.t2 = true; u.wing = L[0].wing; u.crew = q; T.ids.add(u.id); } const s = q.st === 'lurk' ? q.spot : q.mid; e.send(N, s.x, s.y, 'move', { sneak: true }); e.news('info', `主力補 ${N.length} 個給 ②`, s.x, s.y); };
    T.tick = () => {
      guard();
      { const X = P.team('har').filter(u => !u.dead && !u.t2 && !(u.crew && u.crew.out9)); if (X.length) { const L = men(); if (!L.length || L[0].crew === X[0].crew || !L[0].crew || !X[0].crew) { const ask = T.on(); T.mark([...L, ...X]); if (!ask) e.news('info', '這幾台編成 ②', X[0].x, X[0].y); } else T.home(X); } } /* 牌自己練出來的繞後隊（開場牌「車隊騷擾」）：就是 ②；② 已經有別人了就回主力。場上永遠只有 ①② */
      if (!T.on()) return; const L = men(), q = crew(); if (L.length) { T.back = g.t; if (q) refill(L, q); return; }
      if (g.t - T.back < Q.rest || P.threat() || P.fight() != null || P.rushing()) return; if (!T.go(false)) { const N = men(); if (N.length) e.news('info', `② 帶 ${N.length} 個繞去側面`, N[0].x, N[0].y); } };
    // 現在在做什麼：一句話（sit.js 拿去寫在左下角）
    T.say = () => { const L = men(), q = crew(); if (!L.length) return !T.fill && T.ids.size && base().filter(u => T.ids.has(u.id)).length < Q.min ? '沒人了，打開補人才會有' : g.t - T.back < Q.rest ? '回來休息' : base().length < Q.min + Q.keep ? '主力人還不夠分' : P.threat() ? '一起守家' : '等主力有空就分出去'; if (!q) return ''; if (q.st === 'back') return `${T.n < 2 ? '併回主力' : '打完了'}，${q.bkM ? '正在去找主力' : '正在回家'}`; return q.st === 'dive' ? (q.rz && g.t - q.rz < 1.5 ? '在拆他的分基地' : q.k ? '在咬他的工兵' : '衝進去了') : q.st === 'lurk' ? '躲在側面' : q.st === 'go' ? (q.hide ? '躲好了，等開打' : '繞路過去') : '集合中'; };
    return T;
  }
  const api = { make }; if (node) module.exports = api; else root.TEAM = api;
})(this);
