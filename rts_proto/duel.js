// 平衡測試：電腦對電腦，三種開局互打，左右兩邊各半。node duel.js [每組場數] [難度]；TUNE='{"units":{"gun":{"cost":40}}}' 試數值
const D = require('./data.js'), merge = (a, b) => { for (const k in b) b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] ? merge(a[k], b[k]) : (a[k] = b[k]); }; if (process.env.TUNE) merge(D, JSON.parse(process.env.TUNE));
const R = require('./sim.js'), AI = require('./ai.js'), W = require('worker_threads');
function game(seed, sa, sb, da, db, watch) { const g = R.make(seed, 'normal'), a = AI.make(g, 0, { style: sa, diff: da, talk: true }), b = AI.make(g, 1, { style: sb, diff: db }); g.p[0].inc = D.diffs[da].inc || 1; while (!g.over) { a.think(1 / 30); b.think(1 / 30); R.step(g, 1 / 30); if (watch) watch(g, a, b); } return { g, a, b }; }
module.exports = { game, R, D, AI };
if (!W.isMainThread) { for (const j of W.workerData) { const { g } = game(j.seed, j.flip ? j.b : j.a, j.flip ? j.a : j.b, j.flip ? j.db : j.da, j.flip ? j.da : j.db); W.parentPort.postMessage({ ...j, win: (g.over === 'win') !== !!j.flip, t: g.t, over: !!g.byTime, left: g.over === 'win' }); } }
else if (require.main === module) {
  const N = +process.argv[2] || 20, da = process.argv[3] || 'normal', db = process.argv[4] || da, S = Object.keys(D.styles), J = []; for (const a of S) for (const b of S) if ((da !== db || S.indexOf(a) <= S.indexOf(b)) && (!process.env.ONLY || process.env.ONLY.split(',').includes(a + '-' + b))) for (let i = 0; i < N; i++) J.push({ a, b, da, db, seed: i * 13 + 5, flip: i % 2 });
  const res = [], n = 9; let live = n; for (let k = 0; k < n; k++) { const w = new W.Worker(__filename, { workerData: J.filter((_, i) => i % n === k) }); w.on('message', m => res.push(m)); w.on('error', e => console.log(e)); w.on('exit', () => { if (--live) return; const pc = l => Math.round(l.filter(r => r.win).length / l.length * 100) + '%';
    for (const a of S) for (const b of S) { const l = res.filter(r => r.a === a && r.b === b); if (l.length) console.log(`${a.padEnd(5)} vs ${b.padEnd(5)} ${pc(l).padStart(4)}  平均 ${Math.round(l.reduce((s, r) => s + r.t, 0) / l.length)}s  過載 ${l.filter(r => r.over).length}/${l.length}`); }
    const T = res.map(r => r.t).sort((x, y) => x - y); console.log(`左邊勝率 ${Math.round(res.filter(r => r.left).length / res.length * 100)}%  中位數 ${Math.round(T[T.length >> 1])}s  過載 ${Math.round(res.filter(r => r.over).length / res.length * 100)}%`); }); }
}
