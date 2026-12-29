// 示範：副官當場打給你看，每選一次就說明理由（不是錄影，所以改了規則也不會壞）。seed、foe 只是挑一場好看的
(function (root) {
  const node = typeof module !== 'undefined', K = node ? require('./cards.js') : root.CARDS, R = node ? require('../rts_proto/sim.js') : root.RTS, FOE = node ? require('./foe.js') : root.FOE, U = R.D.units;
  const DEMO = { seed: 7, foe: 'macro', open: 'raid', diff: 'normal' };
  const WHY = { greed: '先把經濟拉開', raid: '用車隊拖慢他，家裡照常發展', rush: '趁他還沒什麼兵，先打一波', wall: '先守穩，等他自己撞上來', tech: '早一步拿到新能力', push: '有兩座礦撐著，邊賺邊壓', mass: '趁這段時間把兵補滿', boom: '現在還安全，多賺一點', drag: '兵夠了，邊打邊退慢慢磨', creep: '把出兵的地方搬到他家附近' }; // 十種戰術，為什麼選這個
  function reason(g, P, X, q) {
    const p = g.p[P.o], n = P.army().length, out = P.out().length, top = Object.entries(P.known).sort((a, b) => b[1] - a[1])[0], ore = Math.round(X.oreLeft() * 100), foe = top && top[1] > 100 ? U[top[0]].name : '';
    if (q.open) return `戰術「${q.name}」：${WHY[q.open] || q.line}。${K.open[q.open].perk}`;
    if (q.kind === 'hot') { const w = { charge: '一直被他的砲車轟，集合一起衝掉它', duck: '硬衝會虧，先退到砲車打不到的地方', save: '他要打這座，其他地方的兵都過去', back: '家裡擋不住，外面的先回來救', cede: '這邊人太少，先退，等人到齊再打回來', bell: '工兵躲進基地一起開火，先撐住', trade: '回去也來不及，乾脆拆他的家', pull: '再打會虧，先保住兵', push: '佔上風了，不拉扯，直接壓上', join: '前線在打，家裡的也去幫忙', dive: '他的兵都在正面，現在衝進去殺工兵', raze: '他把碉堡蓋到我家門口，先拆掉', meet: '趁他還在路上，主動攔下來', again: '他們還躲在他家旁邊，再衝一次', hback: '碰到他的兵了，先退開', turn: '這邊守得緊，換一路', drop: '上一趟有用，再載一批過去' }[q.id]; return `上排「${q.name}」：${w || (typeof q.line === 'function' ? q.line() : q.line)}`; }
    { const T = X.t9 && (node ? require('./racetext.js')(K) : root.RACETEXT).of(X.t9.race), w = T && T.why && T.why(X, q); if (w) return w; } // 跟種族規則有關的理由，由那一族自己講
    if (X.sos && (U[q.id] || q.id === 'wall')) return X.warn ? `哨塔看到人了，趁他還在路上先${q.id === 'wall' ? '蓋碉堡' : '練兵'}` : `家裡被打，趕快補${U[q.id] ? U[q.id].name : '碉堡'}`;
    switch (q.id) {
      case 'exp': return ore < 40 ? `礦剩 ${ore}%，先開${q.name}，工兵會自己搬過去` : out ? `主力在前面頂著，趁現在開${q.name}最安全` : `有 ${n} 個兵顧家了，開${q.name}`;
      case 'wrk': return q.aid ? '工兵快被打光，趕快補' : '礦區還有空位，補滿工兵';
      case 'inc': return `每秒收入 ${R.income(g, P.o).toFixed(0)}，升級採集很快就回本`;
      case 'camp': return '一座兵營一次只練一隊，多蓋一座就多練一隊';
      case 'tech': return '選一條科技，決定後面怎麼打';
      case 'gun': case 'fast': case 'art': return q.good ? `他${foe}多，出${U[q.id].name}剋他` : out ? `前線在換血，補${U[q.id].name}接上` : n < 3 ? `家裡沒人顧，先練${U[q.id].name}` : `才 ${n} 個兵，先補${U[q.id].name}`;
      case 'all': return `存了 ${Math.round(p.gold)}，一次全部換成兵`;
      case 'wall': return '家裡先蓋碉堡，兵才能放心出門';
      case 'scan': return q.at ? `看${q.at.name}：${q.at.why}` : '先看一眼';
      case 'poke': return '兵不夠硬衝，先到他門口邊打邊退，慢慢換';
      case 'duo': return '分兩邊：主力在正面拉扯，另一隊繞後殺工兵';
      case 'slip': return '他的兵都在正面，再溜一隊去背後';
      case 'press': return '佔上風了，不拉扯，全部衝進去拆';
      case 'go': { const s = q.note ? q.note() : ''; return `我有 ${n} 個兵，${s === '稍微佔上風' ? '我們佔上風，出擊' : s === '跟他差不多強' ? '跟他差不多，先壓過去' : '先壓過去看看'}`; }
      case 'raid': return '兵在家裡閒著也沒用，派一隊去偷他的工兵';
      case 'drop': return '飛過防線，直接丟到他的礦區';
      case 'join': return '前線在打，家裡的也去幫忙';
      case 'fort': return '在半路蓋堡壘，之後新兵直接從那裡出來';
      default: return q.up ? `主力多半是${U[q.id.slice(1)].name}，升${q.id[0] === 'w' ? '武器' : '護甲'}最划算` : `選「${q.name}」`;
    }
  }
  function make(g, P, X, opt = {}) {
    const side = i => K.road(i);
    const me = { why: '', log: [], mineT: -9 }; let n = -1, t = 1.6, dt2 = 3, dt3 = 1;
    me.think = dt => {
      if (g.over) return; if ((dt3 -= dt) <= 0) { dt3 = 1.2; const j = X.aim || (me.pick && g.t - me.pick.t < 1.2) ? -1 : FOE.quick(X), q = X.hot[j]; if (q) { const why = reason(g, P, X, q); if (X.hit(j) == null) { me.why = why; me.hot = { i: j, t: g.t }; me.log.push([+g.t.toFixed(1), 'hot', why]); t = Math.max(t, 1.4); return; } } } if ((dt2 -= dt) <= 0) { dt2 = 1.5; const s = g.t - (me.pick ? me.pick.t : -9) > 1.2 && FOE.dig(g, P, X, {}, { n: 8 }); if (s) { me.why = reason(g, P, X, { id: 'exp', name: s.name }) + (X.quote(s).pay > g.p[P.o].gold ? '（先存錢）' : ''); me.mineT = g.t; me.log.push([+g.t.toFixed(1), 'mine', me.why]); X.dig(s); t = Math.max(t, 1.6); return; } } if (!X.trio) return; const id = X.n + X.n2 * 1e4 + (X.aim ? 0.5 : 0); if (n !== id) { n = id; t = X.aim ? 1.1 : X.sos ? 1 : 1.9; } if ((t -= dt) > 0) return; t = 0.6; let i, why;
      if (X.aim) { const q = X.aim, l = q.sub ? null : q.pins ? q.list.map(z => ({ what: z.what, more: z.more, name: z.lane != null ? side(z.lane) : z.name })) : X.lanes(); i = q.pins ? (X.best ? X.best() : 0) : q.sub ? FOE.study(g, P, X, 'stim') : FOE.road(X, 0); why = q.pins ? `選${l[i].name}：${l[i].what}，${l[i].more}` : l ? `走${side(i)}：${l[i].what}，${l[i].more}` : X.labs()[i] ? `研究${X.labs()[i].name}：${X.labs()[i].line}` : ''; }
      else { const l = X.trio.map((q, j) => [q.open ? FOE.tact(g, P, X, q, { open: DEMO.open }) : FOE.rate(g, P, X, q, { brave: 1.1, like: { duo: 0.8, slip: 0.3 } }), j]).sort((a, b) => b[0] - a[0]); i = l[0][1]; const q = X.trio[i]; if (X.want === q || (l[0][0] < 0.5 && !X.first)) { t = 9; return; } why = reason(g, P, X, q); if (q.cost() > p0(g, P, X)) why += '（先存錢）'; }
      const e = X.choose(i); if (e === 'none') return; me.why = why; me.pick = { i, t: g.t }; me.log.push([+g.t.toFixed(1), i, why]);
    };
    return me;
  }
  const p0 = (g, P, X) => Math.max(0, X.purse());
  const api = { DEMO, make, reason }; if (node) module.exports = api; else root.DEMO = api;
})(this);
