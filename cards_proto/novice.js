// 模擬剛學會的玩家打三種難度：每 4 秒出一張買得起的牌，兵多了就全員進攻，打輸就回來存。node novice.js [場數]
const { Worker, isMainThread, workerData, parentPort } = require('worker_threads'), K = require('./cards.js'), D = require('../rts_proto/data.js'), U = D.units, B = D.blds; if (process.env.SET) eval(process.env.SET);
function game(seed, diff, style, pace) {
  const PL = require('./plan.js'), R = require('../rts_proto/sim.js'), F = require('./foe.js'), g = R.make(seed, 'normal'), P = [PL.make(g, 0), PL.make(g, 1)], A = F.make(g, P[1], { style, diff }); let t = 2, first = true, atk = false, at = 0;
  while (!g.over && g.t < 800) for (let i = 0; i < 30; i++) {
    A.think(1 / 30); for (const q of P) q.tick(1 / 30); R.step(g, 1 / 30); if ((t -= 1 / 30) > 0) continue; t = pace * (0.7 + g.rand() * 0.6); const p = P[0], n = p.army().length;
    if (first) { p.stance = 'def'; first = !!p.play('exp'); continue; } if (g.p[0].gold > 250 && g.rand() < 0.3 && !R.canUp(g, 0, 'inc')) { R.upgrade(g, 0, 'inc'); continue; }
    if (!atk && n >= 18) { atk = true; at = g.t; p.stance = 'atk'; p.all('atk'); continue; } if (atk && n < 7 && g.t - at > 20) { atk = false; p.stance = 'def'; p.all('def'); continue; }
    if (!atk) p.stance = g.rand() < 0.15 ? 'har' : 'def'; const l = K.order.filter(id => p.hand[id] && !p.block(id)); if (l.length) { const id = l[Math.floor(g.rand() * l.length)]; p.play(id, p.most(id)); }
  }
  return { w: g.over === 'win', t: g.t };
}
if (isMainThread) {
  const N = +(process.argv[2] || 3), S = Object.keys(K.styles), jobs = []; for (const d of Object.keys(K.diffs)) for (const s of S) for (let n = 0; n < N; n++) jobs.push([700 + n * 3, d, s, 4]); const res = []; let left = 9;
  for (let w = 0; w < 9; w++) new Worker(__filename, { workerData: jobs.filter((_, i) => i % 9 === w) }).on('message', m => res.push(...m)).on('error', e => { console.log(e.stack); process.exit(1); }).on('exit', () => { if (!--left) for (const d of Object.keys(K.diffs)) { const l = res.filter(r => r.d === d), ls = l.filter(r => !r.w).map(r => r.t).sort((a, b) => a - b); console.log(K.diffs[d].name, '勝率', Math.round(100 * l.filter(r => r.w).length / l.length) + '%', '平均', Math.round(l.reduce((s, r) => s + r.t, 0) / l.length) + 's', '最快輸', ls[0] ? Math.round(ls[0]) + 's' : '-', S.map(s => s + ' ' + l.filter(r => r.s === s && r.w).length + '/' + N).join('  ')); } });
} else parentPort.postMessage(workerData.map(([seed, d, s, pace]) => ({ ...game(seed, d, s, pace), d, s })));
