// 工兵不卡住（使用者 12-27 玩到的第 40 項）：整場電腦對打，任何工兵 10 秒沒有進度就記下來，分四種。
// 站在礦前不挖、揹著礦站著、一直挖卻挖不出來：都要是 0。沒有空的礦可挖而站在基地旁：不是壞掉，畫面上要寫「沒礦挖」。
//   node tests/work.js [場數] [第一個種子]    預設 6 場；DIR=舊版 可以比
const { C, note, end, game, world } = require('./lib.js'), { K, R, PL, F } = game(), N = +(process.argv[2] || 6), S0 = +(process.argv[3] || 5000), S = Object.keys(K.styles), sum = { 礦前: 0, 揹著: 0, 空挖: 0, 沒礦: 0 }, had = { 礦前: 0, 揹著: 0, 空挖: 0, 沒礦: 0 }, first = {}; let min = 0;
for (let s = 0; s < N; s++) { const g = R.make(S0 + s, 'normal'), P = [PL.make(g, 0), PL.make(g, 1)], b = [F.make(g, P[0], { diff: 'normal', style: S[s % S.length] }), F.make(g, P[1], { diff: 'normal', style: S[(s * 3 + 1) % S.length] })], M = new Map(), one = new Set();
  for (let i = 0; i < 30 * 600 && !g.over; i++) { for (const q of b) q.think(1 / 30); for (const q of P) { q.tick(1 / 30); q.news = []; } R.step(g, 1 / 30); if (i % 3) continue;
    for (const u of g.units) { if (u.k !== 'wrk') continue; const m = M.get(u.id), key = u.dead || u.hide ? 'x' + i : (u.task ? 'T' + u.task.k : '') + u.job + (u.load || 0) + (u.ore ? '' : '-'); /* 剛分到礦也算有進度 */ if (!m || m.key !== key || R.hyp(u.x - m.x, u.y - m.y) > 30) { M.set(u.id, { key, x: u.x, y: u.y, t: g.t }); continue; } if (m.rep || g.t - m.t <= 10 || u.fear > g.t) continue; m.rep = true;
      const k = u.task ? null : u.load ? '揹著' : u.digging ? '空挖' : u.ore ? '礦前' : '沒礦'; if (!k) continue; sum[k]++; one.add(k); first[k] = first[k] || { 種子: S0 + s, 秒: Math.round(g.t), 邊: u.o, 位置: [Math.round(u.x), Math.round(u.y)], 礦: u.ore && [Math.round(u.ore.x - u.x), Math.round(u.ore.y - u.y), Math.round(u.ore.left)], 人數: u.ore && u.ore.workers }; } } min += g.t / 60; for (const k of one) had[k]++; }
C('工兵不會站在礦前面不挖', !sum.礦前, first.礦前); C('工兵不會揹著礦站著不交', !sum.揹著, first.揹著); C('工兵不會一直挖卻挖不出東西', !sum.空挖, first.空挖);
note(`${N} 場（${Math.round(min)} 分鐘）：站在礦前不挖 ${sum.礦前} 個（${had.礦前} 場）、揹著礦站著 ${sum.揹著} 個（${had.揹著} 場）、一直挖沒進度 ${sum.空挖} 個（${had.空挖} 場）、沒礦可挖 ${sum.沒礦} 個（${had.沒礦} 場）`);
end();
