// 沒有開新牌的對局，結果要跟加新牌之前一模一樣：沒選種族、選了種族但沒開新牌，各跑幾個種子，跟 decksame_ref.txt 比。
// node decksame.js save 會重新存一份（只有規則本來就要改的時候才用；DIR=別份/cards_proto 可以用別份程式存）
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { C, note, end, game } = require('./lib.js'), { K, R, PL, F } = game(), f = path.join(__dirname, 'decksame_ref.txt');
K.sharp = false; R.D.units.art.shell = 260; // 這一項比的是「關掉看一步、砲彈照以前的速度」：要跟以前一模一樣
const JOBS = [[11, null], [12, null], [13, null], [21, ['debt', 'grow']], [22, ['haul', 'debt']], [23, ['grow', 'haul']]], st = Object.keys(K.styles);
const play = ([s, race]) => { const g = R.make(s, 'normal', race || undefined), P = [PL.make(g, 0), PL.make(g, 1)], A = P.map((p, o) => F.make(g, p, { style: st[(s + o * 2) % 5], diff: 'normal' })); while (!g.over && g.t < 420) { for (const x of A) x.think(1 / 30); for (const p of P) { p.tick(1 / 30); p.news = []; } R.step(g, 1 / 30); }
  return [s, race ? race.join('+') : '沒種族', g.over, g.t.toFixed(2), crypto.createHash('md5').update(JSON.stringify([g.units.map(u => [u.id, u.k, u.x, u.y, u.hp]), g.p.map(p => p.gold), A.map(a => a.X.log.map(q => q.name))])).digest('hex').slice(0, 10)].join(' '); };
const now = JOBS.map(play); if (process.argv[2] === 'save') { fs.writeFileSync(f, now.join('\n') + '\n'); console.log(now.join('\n')); process.exit(0); }
const ref = fs.readFileSync(f, 'utf8').trim().split('\n'); now.forEach((l, i) => C(`沒開新牌的對局不變：${ref[i].split(' ').slice(0, 2).join(' ')}`, l === ref[i], { 應該: ref[i], 現在: l })); note(`比了 ${ref.length} 場`); end();
