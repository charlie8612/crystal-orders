// 不開網頁的量測，規則一律從這裡載：const { K, R, PL, PK, F, W } = require('./load.js')(資料夾)
// cards.js 一定要最先載：大地圖（108×66）是它換上去的。sim.js 先載就會一直在沒人用的 50×31 小圖上打，基地在圖外、永遠打不掉，數字看起來正常其實全部不能用（12-28 真的發生過）。
const path = require('path');
const mapOK = R => { if (R.GX !== 108 || R.GY !== 66 || R.D.GX !== R.GX) throw new Error(`地圖載錯了：${R.GX}×${R.GY}，應該是 108×66。先載 cards.js，再載 sim.js`); return R; };
module.exports = (dir = path.join(__dirname, '..')) => { const q = f => require(path.join(dir, f)), K = q('cards.js'), R = mapOK(q('../rts_proto/sim.js')); q('deck/index.js'); return { K, R, PL: q('plan.js'), PK: q('pick.js'), F: q('foe.js'), W: q('wit.js'), q }; };
module.exports.mapOK = mapOK;
