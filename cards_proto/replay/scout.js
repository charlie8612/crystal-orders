// 找好看的場次：很多場快快打完，只記誰贏、出了哪些新牌、領先換了幾次。挑好的寫進 lineup.js，再交給 record.js 錄。
// node replay/scout.js 場數 輸出.jsonl ；SEED 第幾批、NW 幾個執行緒（預設 3）、MAX 最多幾秒
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads'), fs = require('fs'), ENV = process.env, RN = ['eat', 'raise', 'stack'];
function game([a, b, seed, ra]) {
  const { ROLES, driver } = require('./record.js').roles(), K = require('../cards.js'), PL = require('../plan.js'), R = require('../../rts_proto/sim.js'), D = R.D, U = D.units, B = D.blds, g = R.make(seed, 'normal', ra, { decks: ra.map(require('./record.js').kitOf) }), P = [PL.make(g, 0), PL.make(g, 1)], S0 = require("./record.js").seat, A = [S0(g, P[0], a, driver), S0(g, P[1], b, driver)], ev = [], seen = [0, 0], cur = []; void ROLES; void K;
  const val = o => g.units.reduce((s, u) => s + (u.o === o && !u.dead && u.k !== 'wrk' ? U[u.k].cost : 0), 0), add = (o, k, x) => ev.push([+g.t.toFixed(1), o, k, x]); let boom = null, fizz = null, base = new Map(), lost = [0, 0], w0 = 0;
  while (!g.over && g.t < 780) {
    for (const q of A) q.think(1 / 30); for (const q of P) { q.tick(1 / 30); q.news = []; } R.step(g, 1 / 30);
    for (const o of [0, 1]) for (const L = A[o].X.log; seen[o] < L.length; seen[o]++) { const l = L[seen[o]]; if (/^c_/.test(l.id) || /^(mv_|bell_)/.test(l.id)) add(o, l.kind === 'hot' ? 'cast' : 'card', l.id + ':' + l.name); }
    const Z = g.dk.by.firework; if (Z && Z.boom && Z.boom !== boom) { boom = Z.boom; add(boom.o, 'boom', ''); } if (Z && Z.fizz && Z.fizz !== fizz) { fizz = Z.fizz; add(-1, 'fizz', ''); }
    for (const q of g.blds) if (B[q.k].base) base.set(q.id, q); for (const [id, q] of base) if (q.dead) { base.delete(id); lost[q.o]++; add(q.o, 'base', q.k); }
    if (g.t >= cur.length * 15) { const wk = o => g.units.reduce((s, u) => s + (u.o === o && !u.dead && u.k === 'wrk'), 0); cur.push([val(0), val(1), wk(0), wk(1)]); }
  } void w0;
  return { a, b, seed, ra, w: g.over === 'win' ? 0 : g.over ? 1 : -1, t: Math.round(g.t), late: !!g.byTime, lost, wk: g.p.map(p => p.stats.wk || 0), ev, cur };
}
if (!isMainThread && workerData === 'scout') parentPort.on('message', j => parentPort.postMessage(game(j)));
else if (require.main === module) {
  const n = +(process.argv[2] || 30), out = process.argv[3], s0 = +(ENV.SEED || 1), N0 = Object.keys(require('./record.js').roles().ROLES), jobs = []; let s = s0 * 7919 + 17; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) { const p = [[0, 1], [0, 2], [1, 2]][i % 3], sw = rnd() < 0.5; let a = N0[Math.floor(rnd() * N0.length)], b = a; while (b === a) b = N0[Math.floor(rnd() * N0.length)]; if (ENV.PC) { const ST = Object.keys(require('../cards.js').styles), L = ENV.PC.split(','), pk = () => ST[Math.floor(rnd() * ST.length)], [x, y] = L[i % L.length].split('-'); a = `電腦・${x}・${pk()}`; b = `電腦・${y}・${pk()}`; } if (ENV.WHO) { const w = ENV.WHO.split(','); a = w[i % w.length]; } jobs.push([a, b, s0 * 10000 + i * 37 + 5, sw ? [RN[p[1]], RN[p[0]]] : [RN[p[0]], RN[p[1]]]]); }
  const t0 = Date.now(); let left = jobs.length, done = 0; const end = () => { console.log(`${done} 場，${Math.round((Date.now() - t0) / 1000)} 秒`); process.exit(0); }; setTimeout(end, 1000 * +(ENV.MAX || 55));
  for (let w = 0; w < +(ENV.NW || 3); w++) { const k = new Worker(__filename, { workerData: 'scout' }), next = () => { const j = jobs.shift(); if (j) k.postMessage(j); else if (!left) end(); }; k.on('message', m => { left--; done++; fs.appendFileSync(out, JSON.stringify(m) + '\n'); next(); }).on('error', e => { console.log(e.stack); process.exit(1); }); next(); }
} else module.exports = { game };
