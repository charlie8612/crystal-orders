// 新的三個種族（第四版）：吃家 eat、養家 raise、疊家 stack（撿家 rope 沒過關，換成疊家；rope.js 留著，網址 ?race=rope 還開得到）。這個檔放三族共用的部分；每族的規則各自一個檔（eat.js、raise.js、stack.js、rope.js），電腦怎麼想在 wit.js。
// 只要有一邊是新三族，兩邊的 X（pick.js 的選牌）都會多一個 X.t9。沒有新三族的場次 make() 不會被呼叫，跟以前一模一樣。
//
// 共用的三件事：
//   一手：付了錢、或時間到，就算過了一手（over）。選戰術那一頁不算；0 元的牌不算（消化和長大都不看它）。
//   節拍：離上一次消化或長大不到 6 秒，這一手就不再算一次（K.race.beat）。
//   看得到對手什麼：吃家的肚子 p.belly、養家的三棵 p.shelf、撿家掛著的繩子 p.rope。都放在 g.p[那一邊] 上，畫面和電腦只能看這三個（撿家另外看得到對手一張牌）。
//
// 餵牌、反悔都走 X.choose(號碼)，跟平常點牌同一條路，所以紀錄和重播不用另外寫：
//   0、1、2 點那張牌（右邊那格是繩子：點了丟、掛著再點剪斷）　10＋i 第 i 張當食物／反悔　20＋3i＋j 把第 i 張拖進第 j 張的嘴裡
//   X.touch(10) 手指還按著或拖著：這段時間不換牌、也不自動付（game.js 按著就一直叫，一次管 0.4 秒）
(function (root) {
  const node = typeof module !== 'undefined', K = node ? require('./cards.js') : root.CARDS, R = node ? require('../rts_proto/sim.js') : root.RTS, HAND = node ? require('./hand.js') : root.HAND, POOL = node ? require('./pool.js') : root.POOL, D = R.D, U = D.units, Z = K.race, way = {}; if (POOL) { POOL.CLS.gap = 'atk'; POOL.CLS.stomp = 'side'; }
  const NEW = Z.fresh, on = g => !!g.race && g.p.some(p => NEW.includes(p.race));

  function make(g, P, X) {
    const o = P.o, foe = 1 - o, p = g.p[o], both = g.trio || (g.trio = [null, null]), T = { o, foe, P, race: p.race || null, st: {} }; both[o] = X; X.t9 = T; p.stats.t9 = T.st; let endK = '', touchT = -99; const plus = (k, n = 1) => { T.st[k] = (T.st[k] || 0) + n; }; T.plus = plus; if (Z.siege0 && T.race) p.lv.siege = Math.max(p.lv.siege || 0, Z.siege0); if (T.race && Z.beats) { g.beat9 = Z.beats[0]; g.weak9 = Z.beats[1]; } // 新三族：重砲一開始就會，砲車隨時練得到（槍兵才有東西剋）
    T.apart = q => !!q && (!!q.open || q.id === 'exp' || q.id === 'open'); /* 開礦和戰術跟種族規則無關：不會打斷疊家、不會讓養家長大或謝掉、吃家不能餵 */ T.his = () => both[foe]; T.ate = []; T.paid = null; T.real = false; T.k = null;
    // 預設：什麼都不改。種族的檔案再各自換掉要改的
    T.may = () => true; T.ban = s => s; T.sift = z => z; T.lock = q => !!(q && (q.hole || q.roped)); T.mix = (used, z) => ({ z }); T.laid = T.back = T.bulk = T.digest = () => {}; T.gap = v => v; T.tap = i => (i >= 10 ? 'none' : undefined); T.mine = i => i >= 10; T.gone = q => !!(q.hole || q.roped || q.taken); T.deal = C => C.base(); T.rest = () => []; T.chosen = (C, run) => run(); T.step = () => {}; T.names = () => {};
    T.finger = () => g.t < touchT; T.wire = k => { T.k = k; const t0 = X.touch; X.touch = i => { if (i >= 10) touchT = g.t + 0.4; else if (t0) t0(i); }; if (T.ready) T.ready(k); };
    // 一手結束。q＝付錢買的那張（時間到是 null）。順序固定：對手的繩子先揭曉 → 自己消化
    T.over = (q, c) => {
      const k = `${g.tick}|${X.n}|${X.n2}|${q ? q.id : ''}`; if (!q && endK.split('|').slice(0, 3).join('|') === k.split('|').slice(0, 3).join('|')) return; endK = k; T.paid = q || null; T.real = q ? c > 0 : true; plus('hands');
      const h = both[foe]; if (h && h.t9.settle) h.t9.settle(q, T.ate); T.digest(); T.ate = [];
    };
    T.tick = dt => { T.step(dt); };
    // ---------- 對手是吃家、養家的時候，上排多一顆 ----------
    const e = g.p[foe], home = () => P.home, sec = (L, at) => { const d = L.map(u => R.hyp(u.x - at.x, u.y - at.y) * 1.2 / R.spdOf(g, u)).sort((a, b) => a - b); return Math.round(d[Math.floor(d.length / 2)] || 0); };
    const free = () => P.army().filter(u => !u.tour && !u.air && !u.raw && !u.ret), packs = L => { const out = []; for (const u of L) { const c = out.find(c => R.hyp(c[0].x - u.x, c[0].y - u.y) < 170); if (c) c.push(u); else out.push([u]); } return out; };
    const near = (L, at) => { const z = packs(L).filter(c => c.length > 1).map(c => [sec(c, at), c]).sort((a, b) => a[0] - b[0])[0]; return z || null; };
    // 趁他練不出某一種：肚子裡有兵、我有三隻以上剋得到、趕得上、他那種兵沒有我的多
    // 有沒有在打、誰比較強，一律問 X.sit（sit.js），跟別的按鈕同一個答案。only：只看這一種（按鈕上已經寫了哪一種，就只算那一種）
    const gap = only => {
      if (e.race !== 'eat' || !e.belly || !e.belly.length) return null; const SI = X.sit, hot = SI ? SI.front.d != null : P.fight() != null || !!P.threat(), on = (X.hot || []).find(q => q && q.id === 'gap'); if (SI && SI.home.d != null && !P.out().length) return null; /* 家裡正在被打：不叫守家的人全部出門 */ let best = null;
      for (const b of e.belly) { if (!U[b.id] || b.id === 'wrk' || (only && b.id !== only)) continue; const keep = !!on && on.foe9 === b.id, /* 已經在上面的那種：放寬一點，也優先，才不會跳來跳去 */ L = free().filter(u => (U[b.id].good || []).includes(u.k)); if (L.length < (keep ? 2 : 3)) continue; const seen = P.foes().filter(u => u.k === b.id).length; if (seen >= L.length + (keep ? 2 : 0)) continue; const fr = [...p.ghosts.values()].filter(q => D.blds[q.k].base).sort((a, z) => R.hyp(a.x - home().x, a.y - home().y) - R.hyp(z.x - home().x, z.y - home().y))[0] || P.away, c = near(L, fr); if (!c) continue; const t = c[0], room = b.left * Z.beat; if (!hot && t > room + (keep ? 3 : 0)) continue; if (keep || !best || t < best.t) best = { b, L: c[1], t: hot ? 0 : t, at: fr, hot }; if (keep) break; }
      return best;
    };
    // 去踩苗：他有一棵長到「中」以上，我有衝鋒兩台以上或閒著的兵三個以上，我家沒有正在被打
    const sprout = any => { // any：按鈕已經在上面了，有人來騷擾也還做得到
      if (e.race !== 'raise' || !e.shelf || !e.rack || (!any && P.threat()) || T.tread) return null; const l = e.shelf.map((s, i) => ({ s, i })).filter(z => z.s && z.s.pot && z.s.sz >= 1); if (!l.length) return null; const H = free().filter(u => (u.sq || 'def') === 'def'), F = free().filter(u => u.k === 'fast' && (u.sq || 'def') !== 'har'), L = F.length >= 2 ? F.slice(0, 5) : H.length >= 3 ? H.filter(u => u.k !== 'art').slice(0, 5) : []; if (L.length < 2 || (L[0].k !== 'fast' && L.length < 3)) return null;
      const z = l.sort((a, b) => (b.s.top === 3 ? 1 : 0) - (a.s.top === 3 ? 1 : 0) || b.s.sz - a.s.sz)[0], r = e.rack.find(r => r.i === z.i); return r ? { i: z.i, s: z.s, r, L, t: sec(L, r) } : null;
    };
    T.gapNow = gap; T.sproutNow = sprout;
    T.hots = (SLOT, CAN, NOPE, HIT3) => { SLOT.gap = 2; SLOT.stomp = 1; CAN.gap = q => !!gap(q.foe9); CAN.stomp = () => !!sprout(true); NOPE.gap = '他已經練得出來了'; NOPE.stomp = '現在沒有可以踩的'; HIT3.gap = 1; };
    T.live = (l, add) => {
      const SI = X.sit, weak = () => !!SI && !P.out().length && SI.go.lv < 1, G = gap(); if (G) add(G.hot ? (SI && SI.front.d < 0 ? 2.4 : 4.2) : weak() ? 2.4 : G.t < G.b.left * Z.beat * 0.75 ? 4.2 : 3.4, { id: 'gap', foe9: G.b.id, art: G.L[0].k, name: `趁他練不出${U[G.b.id].name}`, line: () => { const q = gap(G.b.id); return q ? (q.hot ? `${SI ? SI.tell() || '正在打' : '正在打'}，他還要 ${q.b.left} 手` : weak() ? `他整體比較強，過去約 ${q.t} 秒` : `\uE000 個過去約 ${q.t} 秒，他還要 ${q.b.left} 手`) : '來不及了'; }, run: () => strike(G.b.id) });
      const S = sprout(); if (S) add(3.95, { id: 'stomp', art: 'fast', name: '去踩苗', line: () => { const q = sprout(); return q ? `${q.s.name}，${q.s.bloom ? '現在最大' : `還有 ${q.s.top - q.s.sz} 手就最大`}，${q.L[0].k === 'fast' ? '衝車' : ''}過去約 ${q.t} 秒` : ''; }, who: () => (sprout(true) || { L: [] }).L, run: () => trample() }); T.names(l);
    };
    function strike(id) { const q = gap(id); if (!q) return '他已經練得出來了'; plus('gapHit'); T.gapRun = { id: q.b.id, t: g.t, at: q.at, L: q.L }; if (P.out().length) { if (P.G.atk.mode === 'poke') P.press(); P.hold(20); return null; } const l = X.lanes().slice().sort((a, b) => a.risk - b.risk)[0]; if (!P.march(l.way, { x: q.at.x, y: q.at.y }, P.me ? 0 : K.pick.leave)) return '兵都不在家了'; P.hold(20); return null; }
    // 踩苗的小隊：跑到苗上站一下。踩到了就照騷擾隊的規矩躲在旁邊、順手咬工兵；路上被打得太慘就回家
    function trample() { const q = sprout(true); if (!q) return '現在沒有可以踩的'; plus('stompGo'); for (const u of q.L) { u.sq = 'def'; u.on = u.fwd = u.post = false; u.leg = u.mic = u.cv = u.ret = null; u.tour = true; } const v = q.L.reduce((s, u) => s + u.hp, 0), up = q.r.y < R.H / 2, m = q.L[0], far = Math.abs(m.x - q.r.x) > 420, via = far ? R.freeNear(g, q.r.x + (o ? 1 : -1) * 260, up ? R.H * 0.1 : R.H * 0.9) : null; T.tread = { L: q.L, i: q.i, r: q.r, via, v, t: g.t, n: (e.trod || 0) }; go(q.L, via || q.r); return null; }
    const go = (L, at) => R.order(g, o, L.map(u => u.id), at.x, at.y, 'move', { loud: true });
    const off = (L, back) => { T.tread = null; for (const u of L) { u.tour = false; u.sq = 'def'; u.on = u.fwd = false; } if (!L.length) return; if (back || !P.slot() || P.slip(L, P.away, g.sites.find(s => s.side === foe && s.main))) { const f = P.front(); R.order(g, o, L.map(u => u.id), f.x, f.y, 'move', { loud: true }); } };
    const march = () => {
      const q = T.tread; if (!q || g.tick % 6) return; const L = q.L = q.L.filter(u => !u.dead && g.byId.has(u.id) && u.tour /* 被玩家叫走的不算 */), hp = L.reduce((s, u) => s + u.hp, 0); if (!L.length) { T.tread = null; return; } if ((e.trod || 0) > q.n) { plus('stompOk'); return off(L, hp < q.v * 0.4); }
      if (hp < q.v * 0.35 || g.t - q.t > 60 || P.threat()) return off(L, true); const z = e.shelf && e.shelf[q.i]; if (!(z && z.pot && z.sz > 0)) { const S = (e.shelf || []).findIndex(s => s && s.pot && s.sz > 0), r = S >= 0 && e.rack.find(r => r.i === S); if (!r) return off(L); q.i = S; q.r = r; q.sent = false; }
      if (q.via) { if (L.some(u => R.hyp(u.x - q.via.x, u.y - q.via.y) < 70)) { q.via = null; q.sent = false; } } if (!q.via && (!q.sent || g.tick % 30 === 0)) { q.sent = true; go(L, q.r); }
    };
    T.tick = dt => { march(); if (T.gapRun && !T.gapRun.done) { const q = T.gapRun, open = (e.belly || []).some(b => b.id === q.id), there = q.L.some(u => !u.dead && (R.hyp(u.x - q.at.x, u.y - q.at.y) < 330 || g.t - (u.hurtT ?? -99) < 1 || u.shot > 0)); if (there && open) { q.done = true; plus('gapOk'); } else if (!open || g.t - q.t > 40) q.done = true; } T.step(dt); };
    if (way[p.race]) way[p.race](T, { g, P, X, o, p, foe, plus, both });
    return T;
  }
  for (const r of NEW) HAND.race[r] = { deal: C => C.X.t9.deal(C), rest: (C, l) => C.X.t9.rest(C, l), chosen: (C, run) => C.X.t9.chosen(C, run) };
  const api = { on, make, way }; if (node) { module.exports = api; for (const f of ['eat', 'raise', 'rope', 'stack']) require(`./${f}.js`)(api); } else { root.TRIO = api; }
})(this);
