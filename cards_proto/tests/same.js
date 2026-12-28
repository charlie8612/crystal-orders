// 《晶礦戰線》的行為完全不變：三個種子的結局，要跟 same_ref.txt（v0.8 時存的）一模一樣。
// 每一行：種子、結果、秒數、全部的兵（編號、兵種、位置、血）算出來的指紋。
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { RTS, C, note, end } = require('./lib.js');
const R = require(path.join(RTS, 'sim.js')), AI = require(path.join(RTS, 'ai.js')), ref = fs.readFileSync(path.join(__dirname, 'same_ref.txt'), 'utf8').trim().split('\n');
for (const line of ref) { const s = +line.split(' ')[0], g = R.make(s, 'normal'), a = [0, 1].map(q => AI.make(g, q, {})); while (!g.over && g.t < 400) { for (const q of a) (q.think || q.tick)(1 / 30); R.step(g, 1 / 30); } const now = [s, g.over, g.t.toFixed(2), crypto.createHash('md5').update(JSON.stringify(g.units.map(u => [u.id, u.k, u.x, u.y, u.hp]))).digest('hex').slice(0, 8)].join(' '); C(`《晶礦戰線》種子 ${s} 結果不變`, now === line, { 應該: line, 現在: now }); }
note(`比了 ${ref.length} 個種子`); end();
