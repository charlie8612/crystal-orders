// 每一種會生兵的牌都打一次：主力在外面打，之後兵有沒有加入主力。node tests/born15.js [v]
process.env.ME = '1'; const { C, end, game, world } = require('./lib.js'), { K, R } = game(), DECK = require('../deck/index.js'), V = process.argv[2] === 'v';
const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), mid = L => ({ x: L.reduce((s, u) => s + u.x, 0) / L.length, y: L.reduce((s, u) => s + u.y, 0) / L.length });
const SPECIAL = { moveout: '扛塔的六個：買來就是專門扛塔的', tiny: '小不點：買來睡在家裡長大，叫了才出門' }; // 特別的兵種，不算主力（使用者 12-29）
const ids = [...new Set([...Object.values(K.lend).flat(), ...['eat', 'raise', 'stack'].flatMap(r => K.kits[r])])].filter(id => DECK.all[id]);
for (const race of ['eat', 'raise', 'stack']) for (const id of ['兵營', '前線堡壘', ...ids]) {
  const w = world(200, { race: [race, race === 'raise' ? 'eat' : 'raise'], deck: {} }), { g, P, X } = w; for (const u of g.units) if (u.k !== 'wrk') u.dead = true; w.E.tick = () => {}; w.run(0.1); g.t = 100; const h = P.home, a = P.away, M = w.put(0, 'gun', 10, a.x - 420, a.y); for (const u of M) u.max = u.hp = 9000;
  w.bld(0, 'bar', h.x + 110, h.y + 80); if (id === '前線堡壘') w.bld(0, 'bar', R.W * 0.42, R.H * 0.5); w.run(0.3); P.march(null, { x: a.x, y: a.y }, 0, false, 'push'); w.run(1.5); g.p[0].gold = 3000; const old = new Set(g.units); let e = null;
  if (DECK.all[id]) { try { const q = DECK.q(g, P, X, DECK.all[id]), l = q.pins ? q.pins() : []; P.stance = 'atk'; e = q.run(l && l[0]); } catch (x) { e = '壞 ' + x.message; } if (id === 'truck' && !e) { w.run(1); P.stance = 'atk'; P.play('gun', 2); } } else { P.stance = 'atk'; P.play('gun', 2); }
  const seen = new Map(); for (let t = 0; t < 55; t++) { w.run(1); for (const u of g.units) if (u.o === 0 && u.k !== 'wrk' && u.k !== 'truck' && !old.has(u)) seen.set(u, u.dead ? '死' : `${u.sq || 'def'}${u.on ? 'O' : ''}`); }
  const L = [...seen.keys()], left = L.filter(u => !u.dead), lost = left.filter(u => u.sq !== 'atk'); if (V) console.log(race, id, e ? `出不了：${String(e).slice(0, 40)}` : '', L.length ? `出 ${L.length}（${[...new Set(L.map(u => u.k))]}）現在 ${JSON.stringify([...seen.values()].reduce((o, s) => (o[s] = (o[s] || 0) + 1, o), {}))} 離主力 ${left.length ? Math.round(D(mid(left), mid(M.filter(u => !u.dead)))) : '-'}` : '沒有生兵');
  for (let i = lost.length - 1; i >= 0; i--) if (lost[i].sq === 'ball') lost.splice(i, 1); /* 滾大球是法術，副官自己丟出去的，不是兵 */ if (L.length && !SPECIAL[id]) C(`${race}：${id}出來的兵加入主力`, !lost.length, lost.map(u => `${u.k}:${u.sq}:${u.card || ''}`).slice(0, 4)); if (id === '兵營' || id === '前線堡壘' || id === 'truck') C(`${race}：${id}真的有出兵`, L.length > 3, L.length);
}
end();
