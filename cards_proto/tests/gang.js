// D12 一起到、一起打、一起走：每一種「人沒到齊就開打」各擺一個場面，換幾個種子重複，看平均。SHOW=1 印出每一場的數字。
const { C, note, end, game, world, mean, alive, far } = require('./lib.js'), { R, U } = game(), { hyp } = R, N = +(process.env.N || 6), only = process.env.ONLY;
const V = L => alive(L).reduce((a, u) => a + U[u.k].cost, 0), at = L => ({ x: mean(alive(L), u => u.x), y: mean(alive(L), u => u.y) }), touch = (L, Z, m = 25) => alive(L).filter(u => alive(Z).some(e => R.gap(u, e) < Math.max(U[u.k].range, U[e.k].range) + m)), avg = l => l.reduce((a, b) => a + b, 0) / (l.length || 1), show = (...a) => process.env.SHOW && console.log(...a);
const T = (id, f) => { if (only && !only.split(',').includes(id)) return; const l = []; for (let s = 0; s < N; s++) { const r = f(world(6100 + s * 13, { deaf: true }), s); if (r) l.push(r); } const m = {}; for (const k in l[0]) m[k] = +avg(l.map(q => +q[k])).toFixed(2); show(id, JSON.stringify(m), '｜', l.map(q => Object.values(q).map(v => +(+v).toFixed(2)).join('/')).join('  ')); return m; };
const old = w => { for (const u of w.g.units) u.old = true; };

// 一、守軍也壓上：前面 8 個、家裡 10 個，他有 13 個在半路等。開打那一刻到了幾成
{ const m = T('join', w => { const { P, g } = w; w.run(1); const A = w.put(0, 'gun', 8, R.W * 0.4, R.H / 2), H = w.put(0, 'gun', 10, P.home.x + 80, P.home.y, 'x0'), Z = w.put(1, 'gun', 13, R.W * 0.72, R.H / 2); P.march(null, { x: R.W * 0.72, y: R.H / 2 }, 0, false, 'push'); for (const u of H) u.sq = 'def'; old(w); w.run(2); P.join(); const all = [...A, ...H]; if (!w.until(60, () => touch(all, Z).length > 0)) return { got: 0, won: 0, left: 0 }; const f = touch(all, Z)[0], got = V(all.filter(u => hyp(u.x - f.x, u.y - f.y) < 330)) / V(all); w.until(40, () => !alive(Z).length || !alive(all).length); return { got, won: !alive(Z).length, left: alive(all).length }; });
  if (m) C('守軍也壓上：開打時八成以上到了', m.got >= 0.8, m); }

// 二、守軍散在各處、新兵兩個兩個練出來，家門口有 12 個敵人：不兩個兩個走進去
{ const m = T('drip', w => { const { P, g } = w; w.run(1); const n = w.site(0, '天然礦'); w.base(0, n); const Z = w.put(1, 'gun', 12, P.home.x + 150, P.home.y), L = []; w.go(Z, P.home.x + 120, P.home.y); for (const [x, y] of [[n.x + 60, n.y], [P.home.x + 640, R.H * 0.3], [P.home.x + 700, R.H * 0.72]]) L.push(...w.put(0, 'gun', 2, x, y)); old(w); let t = 0, feed = 0; const seen = new Map(); for (let i = 0; i < 26 * 4 && !g.over; i++) { if (g.t - t > 5 && L.length < 16) { t = g.t; L.push(...w.put(0, 'gun', 2, n.x + 40, n.y + 30)); } w.run(0.25); for (const u of touch(L, Z)) if (!seen.has(u)) { const pal = alive(L).filter(v => hyp(u.x - v.x, u.y - v.y) < 260).length, foe = alive(Z).filter(v => hyp(u.x - v.x, u.y - v.y) < 300).length; seen.set(u, 1); if (pal < 4 && foe > pal * 2) feed++; } } return { feed, dead: L.filter(u => u.dead).length, kill: Z.filter(u => u.dead).length }; });
  if (m) C('守軍：不兩個兩個走進一大群敵人', m.feed <= 1.5, m); }

// 三、拉回主力，回家的路上有 14 個敵人：繞過去或等人，不一個一個穿過去
{ const m = T('back', w => { const { P } = w; w.run(1); const A = [...w.put(0, 'gun', 8, R.W * 0.62, R.H / 2), ...w.put(0, 'fast', 2, R.W * 0.6, R.H / 2)]; P.march(null, P.away, 0, false, 'push'); old(w); w.run(1); const Z = w.put(1, 'gun', 14, R.W * 0.3, R.H * 0.5); for (const [x, y] of [[R.W * 0.3, R.H * 0.5]]) w.go(Z, x, y); P.pull('atk'); w.run(30); return { left: alive(A).length, home: alive(A).filter(u => hyp(u.x - P.home.x, u.y - P.home.y) < 520).length }; });
  if (m) C('撤退：不穿過敵群，七成以上活著', m.left >= 7, m); }

// 四、家裡 18 個加一座碉堡，來了 7 個：全部的人一起上，不讓前面三個自己死
{ const m = T('crush', w => { const { P, g } = w; w.run(1); const x = P.home.x, y = P.home.y, t = w.bld(0, 'tur', x + 60, y - 40), F = w.put(0, 'gun', 3, x + 200, y - 20), A = w.put(0, 'gun', 15, x + 30, y - 70), Z = w.put(1, 'gun', 7, x + 330, y - 20); old(w); w.go(Z, x + 200, y - 20); w.until(12, () => touch(F, Z).length); w.go(Z, at(Z).x, at(Z).y); const t0 = g.t; w.until(20, () => alive(Z).length < 2); /* 剩一個跑掉的不算 */ return { sec: g.t - t0, lost: 18 - alive([...F, ...A]).length }; });
  if (m) C('人多一倍以上：八秒內一起打完', m.sec <= 8 && m.lost <= 3, m); }

// 五、衝車：不丟下槍兵自己停在他家門口
{ const m = T('door', w => { const { P, g } = w; w.run(1); const G = w.put(0, 'gun', 9, P.home.x + 90, P.home.y), F = w.put(0, 'fast', 4, P.home.x + 130, P.home.y + 30), Z = w.put(1, 'gun', 5, P.away.x - 60, P.away.y); old(w); P.march(null, P.away, 0, false, 'push'); let s = 0, first = 0, near = 0, hurt = 0, lone = 0; const at2 = L => ({ x: mean(L, u => u.x), y: mean(L, u => u.y) }), at = new Map(); w.run(60, () => { const f = alive(F), l = alive(G); if (!f.length || !l.length || first) return; for (const u of f) { const o = at.get(u) || [u.x, u.y], v = hyp(u.x - o[0], u.y - o[1]) * 30; at.set(u, [u.x, u.y]); if (hyp(u.x - P.away.x, u.y - P.away.y) > 900 || l.some(v => hyp(v.x - u.x, v.y - u.y) < 330) || v > U.fast.spd * 0.3) continue; s += 1 / 30 / f.length; /* 站著、射手還沒到 */ if (alive(Z).some(e => hyp(e.x - u.x, e.y - u.y) < U[e.k].range + 20) || g.blds.some(b => b.o === 1 && !b.dead && R.D.blds[b.k].hit && hyp(b.x - u.x, b.y - u.y) < R.D.blds[b.k].range + b.w * R.C / 2 + 8)) near += 1 / 30 / f.length; if (w.g.t - (u.hurtT ?? -9) < 0.1) hurt++; } if (touch([...F, ...G], Z).length) { first = g.t; const c = at2(f); lone = l.some(v => hyp(v.x - c.x, v.y - c.y) < 330) ? 0 : 1; } }); return { alone: s, near, hurt, lone, got: first ? 1 : 0 }; });
  if (m) { C('衝車先到門口：站著等射手最多六秒', m.alone <= 6, m); C('衝車等的時候不在他的兵、基地、碉堡的射程裡，也沒挨打', m.near <= 0.2 && m.hurt === 0, m); C('開打的時候射手已經在旁邊，不是衝車自己先衝進去', m.lone === 0 && m.got === 1, m); } }

// 六、看不到的砲車在轟：衝上去打掉，不站著挨轟
{ const m = T('shell', w => { const { P, g } = w; w.run(1); const n = w.site(1, '天然礦'), x = n.x - 90, y = n.y, A = w.put(0, 'gun', 14, x, y), Z = w.put(1, 'art', 2, x + 230, y); w.base(1, n); old(w); P.march(null, { x: x + 40, y }, 0, false, 'push'); const t0 = g.t; for (const z of Z) R.order(g, 1, [z.id], z.x, z.y, 'amove'); w.until(30, () => !alive(Z).length || !alive(A).length); return { sec: g.t - t0, left: alive(A).length }; });
  if (m) C('被砲車轟：十秒內衝上去打掉', m.sec <= 10 && m.left >= 8, m); }

// 七、騷擾隊半路遇到差不多大的隊伍：決定了就做，不一秒打一秒閃
{ const m = T('flip', (w, s) => { const { P } = w; w.run(1); const A = w.put(0, 'fast', 4, P.home.x + 300, R.H * 0.1); old(w); P.slip(A, P.away); w.run(2); const Z = w.put(1, 'gun', 5 + (s % 3), R.W * 0.5, R.H * 0.09); let last = '', n = 0; w.run(25, () => { const c = at(A); if (alive(A).length && w.g.tick % 30 === 0) w.go(Z, c.x, c.y); const i = P.info.har || '', k = /一起打/.test(i) ? 'f' : /閃|躲/.test(i) ? 'r' : ''; if (k && k !== last) { if (last) n++; last = k; } }); return { n, left: alive(A).length }; });
  if (m) C('騷擾隊：一起打和先閃開不來回切換', m.n <= 1, m); }

// 八、對面只剩兩台殘血砲車：直接補刀，不停下來排隊、不等自己的砲車
{ const m = T('finish', w => { const { P, g } = w; w.run(1); const x = R.W * 0.5, y = R.H / 2, A = w.put(0, 'gun', 12, x, y), B2 = w.put(0, 'art', 2, x - 420, y), D0 = w.put(1, 'gun', 7, x + 130, y); old(w); P.march(null, { x: R.W * 0.8, y }, 0, false, 'push'); for (const u of D0) u.hp *= 0.25; w.until(12, () => !alive(D0).length); const f = at(A), q = R.freeNear(g, f.x + 260, f.y), Z = w.put(1, 'art', 2, q.x, q.y); for (const z of Z) { z.hp *= 0.35; R.order(g, 1, [z.id], z.x, z.y, 'amove'); } const t0 = g.t; void B2; w.until(30, () => !alive(Z).length); return { sec: g.t - t0, left: alive(A).length }; });
  if (m) C('只剩兩台殘血砲車：九秒內補刀', m.sec <= 9, m); }

// 九、出去攔他：主力 8 個往天然礦、旁邊一台車引我們走。要攔到那 8 個，還在打就不說攔下來了
{ const m = T('meet', w => { const { P, g } = w; w.run(1); const n = w.site(0, '天然礦'); w.base(0, n); const A = w.put(0, 'gun', 13, P.home.x + 110, P.home.y), Z = w.put(1, 'gun', 8, n.x + 620, n.y), S = w.put(1, 'fast', 1, P.home.x + 420, R.H - n.y); old(w); w.go(Z, n.x, n.y); P.meet(at(S)); let hurt = 0, lie = 0; w.run(35, () => { if (g.tick % 15 === 0 && alive(S).length) { const c = at(A), s = alive(S)[0]; if (hyp(c.x - s.x, c.y - s.y) < 190) w.go(S, Math.min(R.W - 60, s.x + 200), s.y, 'move'); } if (alive(Z).some(e => hyp(e.x - n.x, e.y - n.y) < 200)) hurt += 1 / 30; if (w.news.some(q => /攔下來了/.test(q.s)) && alive(Z).filter(e => hyp(e.x - n.x, e.y - n.y) < 420).length > 2) lie = 1; }); return { hurt, lie, kill: 8 - alive(Z).length }; });
  if (m) { C('出去攔他：攔的是大隊，不被一台車引走', m.kill >= 7, m); C('出去攔他：他還在打，不說攔下來了', m.lie === 0, m); } }

// 十、主力在外面，新車一出兵營就遇到 10 個敵人：不自己撞進去
{ const m = T('fresh', w => { const { P, g } = w; w.run(1); const A = w.put(0, 'gun', 8, R.W * 0.66, R.H * 0.5); P.march(null, P.away, 0, false, 'push'); old(w); w.run(0.5); const Z = w.put(1, 'gun', 10, P.home.x + 420, P.home.y); w.go(Z, P.home.x + 400, P.home.y); const F = w.put(0, 'fast', 3, P.home.x + 80, P.home.y); let b = 0; void A; w.run(9, () => { if (touch(F, Z).length && alive(F).length && w.g.t > 2) b = 1; }); return { left: alive(F).length, bump: b }; });
  if (m) C('新車：不自己撞進一大群敵人', m.left >= 2.5, m); }

// 十一、警報：大隊掉頭回家（出了哨塔視野），四秒內取消；又回來會再響
{ const m = T('alarm', w => { const { P, g } = w; w.run(1); const Z = w.put(1, 'gun', 11, R.W * 0.56, R.H * 0.5); w.go(Z, P.home.x + 60, P.home.y); if (!w.until(25, () => P.coming())) return null; w.run(2.5); w.go(Z, P.away.x, P.away.y, 'move'); const t0 = g.t; w.until(40, () => !P.coming()); const sec = g.t - t0; w.run(3); const quiet = !P.coming(); w.go(Z, P.home.x + 60, P.home.y); const again = w.until(40, () => P.coming()); return { sec, quiet: +quiet, again: +again }; });
  if (m) { C('警報：掉頭後五秒內取消', m.sec <= 5, m); C('警報：取消了不會自己又響；真的又來會再響', m.quiet === 1 && m.again === 1, m); } }

// 十二、空投：每一隊分開列（畫面用），拉回是一次全部
if (!only || only.includes('drops')) { const w = world(77, { deaf: true }), { P, g } = w; w.run(1); g.p[0].lv.drop = 1; if (C('空投：有 P.drops', !!P.drops)) {
  w.put(0, 'gun', 20, P.home.x + 90, P.home.y); old(w); C('空投：沒有隊伍時是空的', P.drops().length === 0); C('空投：沒有隊伍時拉回會說原因', typeof P.pull('drop') === 'string'); P.airdrop(P.away); const a = P.drops(); C('空投：飛的時候有一隊', a.length === 1 && a[0].air && a[0].n >= 4 && Number.isFinite(a[0].x), a); w.until(40, () => !P.drops()[0].air); w.run(1); const M = w.put(0, 'gun', 6, R.W / 2, R.H / 2, 'atk'); void M; C('空投：第二隊也能派', P.airdrop(w.site(1, '天然礦')) === null); const b = P.drops(); C('空投：兩隊分開列', b.length === 2 && b[0].id !== b[1].id && !b[0].air && b[1].air, b); C('空投：人數加起來對', b.reduce((s, q) => s + q.n, 0) === g.units.filter(u => u.o === 0 && u.dr).length, b);
  const L = g.units.filter(u => u.o === 0 && u.dr), fly = L.filter(u => u.air), x0 = mean(fly, u => u.x); C('空投：一次全部拉回', P.pull('drop') === null); C('空投：在地上的馬上歸隊往回走', L.filter(u => !u.air).every(u => u.sq === 'def' && u.ord.t === 'move')); w.run(22); C('空投：在飛的也掉頭回來', alive(fly).every(u => !u.air && u.sq === 'def' && hyp(u.x - P.home.x, u.y - P.home.y) < 700), [x0, mean(alive(fly), u => u.x)]); C('空投：都回來了就不列', P.drops().length === 0, P.drops()); } }
note(`每種場面 ${N} 場`); end();
