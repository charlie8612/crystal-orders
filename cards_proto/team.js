// 兵團（12-29 使用者定）：① 主力，② 從主力分出去的一隊。
//   新兵一律先進 ①。② 的人只從 ① 來；「補人」開著，少了副官就從 ① 補過去。
//   ② 自己找事做（自動）：① 出門就躲在側面，正面打起來從另一邊進；① 在家就輪流去看他的礦，有空檔就咬，咬完退到側面等下一次。
//   怎麼繞、怎麼咬、什麼時候撤，都在 plan.js 的 sting；這裡只管「有沒有 ②、誰是 ②、什麼時候派、什麼時候補」。
//   只有真人用（P.me）；電腦照舊。關掉整套：K.xTeam。
(function (root) {
  const node = typeof module !== 'undefined', K = node ? require('./cards.js') : root.CARDS, R = node ? require('../rts_proto/sim.js') : root.RTS, Q = K.team, hyp = R.hyp;
  function make(e) { // e：副官那邊借來的 { g, P, G, take, enlist, fallBack, send, news, mid }
    const { g, P, G } = e, T = { n: 1, fill: true, hold: false, back: -99, add: -99, ids: new Set() }; let st9 = 'home', all9 = 0;
    const on = () => P.me && !K.xTeam, men = () => P.team('har').filter(u => u.t2 && !u.dead), crew = () => { const L = men(); return L.length ? L[0].crew : null; };
    const base = () => P.army().filter(u => !u.air && !u.tour && !u.raw && !R.D.units[u.k].deck && ((u.sq || 'def') === 'def' || u.sq === 'atk')), pool = () => base().filter(u => !u.post && !u.cmd && !u.lure); // ① 的人：base 全部、pool 現在走得開的（正在打的、被騙走的不算）
    const want = n => R.clamp(Math.round(n * Q.part), Q.min, Q.max);
    // 挑誰：快的先（兩個以上就全用快的），沒有就挑血多的槍兵；砲車不去
    const pick = (L, n) => { const ok = L.filter(u => u.k !== 'art' && u.hp > u.max * Q.hp), c = ok.filter(u => u.k === 'fast'), by = (a, b) => b.hp / b.max - a.hp / a.max || a.id - b.id; return (c.length >= Q.min ? c : ok).sort(by).slice(0, n); };
    // 現在派得出誰。push：玩家自己按的，① 剩一個也照派
    T.ready = push => { if (!on() || men().length) return []; const A = pool(), old = A.filter(u => T.ids.has(u.id)), n = want(base().length), L = T.fill || !T.ids.size || (push && old.length < Q.min) ? pick(A, n) : pick(old, Q.max); /* 補人關著：只有原來那幾個會再出去，死光了就沒有 ②，除非玩家自己按「繞去側面」 */ return L.length >= Q.min && A.length - L.length >= (push ? 1 : Q.keep) ? L : []; };
    T.men = men; T.crew = crew; T.on = () => on() && T.n > 1;
    T.mark = L => { for (const u of P.army()) u.t2 = false; for (const u of L) u.t2 = true; T.ids = new Set(L.map(u => u.id)); T.hold = false; T.n = 2; }; // plan.js 的 slip 派人出去時叫
    T.go = push => { const L = T.ready(push); if (!L.length) return '人不夠分出 ②'; const r = P.raidGo({ ids: L.map(u => u.id) }); if (!r.ok) return r.say; const q = crew(); if (q) q.ask = !!push; T.hold = false; return null; };
    // 回去跟 ① 會合：① 在外面就去找他們，在家就回家
    T.home = L => { const out = P.out().length, hm = P.goers().filter(u => !u.air).length; e.take(L); for (const u of L) { u.wing = 0; u.raided = u.slip = u.t2 = false; } if (G.atk.st === 'attack' && out && out >= hm /* 去人多的那邊：主力在家、外面只有零星幾個，就是回家 */) return void L.forEach(e.enlist);
      const h = P.haven(e.mid(L)); for (const u of L) { u.sq = 'def'; u.on = false; u.leg = u.mic = null; u.fwd = !!h.fort; } e.send(L, h.x, h.y, 'move'); e.fallBack(L, h, true); };
    T.join = () => { const L = men(); T.hold = true; T.back = g.t; if (!L.length) return '② 已經跟主力在一起了'; const q = L[0].crew; if (q) Object.assign(q, { st: 'home', n0: 0, sync: 0, t: 6 }); T.home(L); return null; };
    T.set = n => { if (!on()) return '現在不能分團'; if (n < 2) { const L = men(); if (L.length) T.join(); T.n = 1; T.hold = false; T.ids = new Set(); return null; } T.n = 2; T.hold = false; T.back = -99; return null; };
    T.keep = v => { T.fill = !!v; return null; };
    T.cmd = v => (v === 'n1' ? T.set(1) : v === 'n2' ? T.set(2) : v === 'f1' ? T.keep(true) : v === 'f0' ? T.keep(false) : '沒有這個'); // 畫面和重播都走這裡：n1／n2 用幾團、f1／f0 補不補人
    const refill = (L, q) => { // ② 躲著的時候才補：正在衝、正在繞的不等人
      const calm = q.st === 'lurk' || (q.st === 'go' && q.hide), A = pool(), n = want(base().length + L.length) - L.length; if (!T.fill || !calm || n < Math.min(2, Math.max(1, 4 - L.length)) || g.t - T.add < Q.gap || P.fight() != null || P.threat()) return; const N = pick(A, n); if (!N.length || A.length - N.length < Q.keep) return; T.add = g.t; e.take(N);
      for (const u of N) { u.sq = 'har'; u.on = u.fwd = u.kept = false; u.leg = u.mic = u.cv = null; u.slip = u.raided = u.t2 = true; u.wing = L[0].wing; u.crew = q; T.ids.add(u.id); } const s = q.st === 'lurk' ? q.spot : q.mid; e.send(N, s.x, s.y, 'move', { sneak: true }); e.news('info', `主力補 ${N.length} 個給 ②`, s.x, s.y); };
    T.tick = () => { const st = G.atk.st, al = G.atk.allin || 0; if (T.hold && ((st9 !== 'attack' && st === 'attack') || (al > g.t && al !== all9))) T.hold = false; /* 叫回來以後先跟著主力，直到你下次叫主力出擊 */ st9 = st; all9 = al;
      { const X = P.team('har').filter(u => !u.dead && !u.t2 && !(u.crew && u.crew.out9)); if (X.length) { const L = men(); if (!L.length || L[0].crew === X[0].crew || !L[0].crew || !X[0].crew) { const ask = T.on(); T.mark([...L, ...X]); if (!ask) e.news('info', '這幾台編成 ②', X[0].x, X[0].y); } else T.home(X); } } /* 牌自己練出來的繞後隊（開場牌「車隊騷擾」）：就是 ②；② 已經有別人了就回主力。場上永遠只有 ①② */
      if (!T.on()) return; const L = men(), q = crew(); if (L.length) { T.back = g.t; if (q) refill(L, q); return; }
      if (T.hold || g.t - T.back < Q.rest || P.threat() || P.fight() != null || P.rushing()) return; if (!T.go(false)) { const N = men(); if (N.length) e.news('info', `② 帶 ${N.length} 個繞去側面`, N[0].x, N[0].y); } };
    // 現在在做什麼：一句話（sit.js 拿去寫在左下角）
    T.say = () => { const L = men(), q = crew(); if (!L.length) return T.hold ? '跟著主力' : !T.fill && T.ids.size && base().filter(u => T.ids.has(u.id)).length < Q.min ? '沒人了，打開補人才會有' : g.t - T.back < Q.rest ? '回來休息' : base().length < Q.min + Q.keep ? '主力人還不夠分' : P.threat() ? '一起守家' : '等主力有空就分出去'; if (!q) return ''; return q.st === 'dive' ? (q.k ? '在咬他的工兵' : '衝進去了') : q.st === 'lurk' ? '躲在側面' : q.st === 'go' ? (q.hide ? '躲好了，等開打' : '繞路過去') : '集合中'; };
    return T;
  }
  const api = { make }; if (node) module.exports = api; else root.TEAM = api;
})(this);
