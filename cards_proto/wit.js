// 新三族的電腦怎麼想（foe.js 叫它）。只看畫面上露出來的：自己的三張、對手的肚子／三棵苗／繩子、看得到的兵。
//   X.wit：'smart' 看情況（預設）、'always' 每次都用、'mono' 從頭到尾只買槍兵（吃家每次都餵滿）、'old' 養家永遠拿快謝的、'never' 從來不用。後三種只有量測用，除了種族那一步以外都一樣
//   rank() 回傳 [分數, 第幾格, 先餵的號碼]，由高到低
(function (root) {
  const node = typeof module !== 'undefined', K = node ? require('./cards.js') : root.CARDS, R = node ? require('../rts_proto/sim.js') : root.RTS, D = R.D, U = D.units, B = D.blds, Z = K.race, W = K.race.wit;
  const man = q => !!q && !q.hole && !q.roped && !!U[q.id] && q.id !== 'wrk';
  const slow = (X, t) => { const h = X.t9.his(); return h && h.t9.race === 'rope' && !X.rope ? Math.max(t, W.wait - (X.life - X.left)) : t; }; // 對上撿家：一手至少過了五秒才付錢，繩子才丟得到（從發牌開始算，右邊那格換了不重算）
  const moves = M => { M.gap = 1; M.stomp = 1; };
  // 看得到的兵：各種佔多少
  const seen = P => { const k = P.known, n = (k.gun || 0) + (k.fast || 0) + (k.art || 0); return { n, gun: n ? (k.gun || 0) / n : 0, fast: n ? (k.fast || 0) / n : 0, art: n ? (k.art || 0) / n : 0 }; };
  const danger = P => (P.threat() ? 2 : P.coming() || P.door() ? 1 : 0);

  // 他有多少兵：只用畫面上看得到的。疊家又選了一次、養家收走一張長大的兵，都看得到是什麼；扣掉我打倒的
  const watch = (g, P, X) => { const e = g.p[1 - P.o], w = X.eye = X.eye || { v: 0, pn: 0, id: '', shelf: null, k: { gun: 0, fast: 0, art: 0 } }, add = (id, n) => { if (U[id] && id !== 'wrk') { w.v += U[id].cost * n; w.k[id] += U[id].cost * n; } };
    if (e.race === 'stack') { const p = e.pile, n = p ? p.n : 0, id = p ? p.id : ''; if (p && U[id] && id !== 'wrk' && (id !== w.id || n > w.pn)) add(id, Math.round(K9[id] * Z.stack.mult[n - 1])); w.pn = n; w.id = id; }
    if (e.race === 'raise' && e.shelf) { const l = w.shelf; if (l) l.forEach((z, i) => { const q = e.shelf[i]; if (z && z.pot && !z.bloom && U[z.id] && z.id !== 'wrk' && (!q || q.id !== z.id || q.sz < z.sz - 1)) add(z.id, Z.raise[z.id][z.sz]); }); w.shelf = e.shelf.map(q => q && { ...q }); } };
  const his = (g, P, X) => { const kn = Object.values(P.known).reduce((a, b) => a + b, 0), w = X.eye; return Math.max(kn, w ? w.v - (g.p[P.o].stats.killValue || 0) : 0); };
  const mainly = (g, P, X) => { const e = g.p[1 - P.o], w = X.eye ? { ...X.eye.k } : { gun: 0, fast: 0, art: 0 }, k = P.known; for (const id in w) w[id] = Math.max(w[id], k[id] || 0); if (e.pile && w[e.pile.id] != null) w[e.pile.id] += e.pile.n * 120; const n = w.gun + w.fast + w.art; return n < W.beat.least ? '' : Object.keys(w).find(id => w[id] / n > 0.62) || ''; }; // 他幾乎都練哪一種
  const short = (g, P, X) => { const V = P.army().reduce((s, u) => s + U[u.k].cost, 0) + P.count('tur') * W.fear.tur; return his(g, P, X) - V; }; // 他比我多多少（碉堡也算一份）
  const afraid = (g, P, X) => W.fear.on > 0 && short(g, P, X) > W.fear.dig; // 這時候不開新礦

  const back9 = (g, P) => { const c = R.upCost(g, P.o, 'inc'), a = D.ups.inc.gain; return c == null ? 999 : c / Math.max(0.1, R.income(g, P.o) / (1 + a * g.p[P.o].lv.inc) * a); }; // 再升一次採集，幾秒回本
  // 四個應對習慣（誰當對手都有）。加在平常的分數上
  function habit(g, P, X, q) {
    const e = g.p[1 - P.o], keen = X.keen || 1; let s = 0; const main = W.beat.on ? mainly(g, P, X) : ''; if (man(q)) s += (main === 'art' ? 0 : W.taste[q.id] || 0); /* 不知道他練什麼的時候：槍兵最不吃虧 */ if (main && man(q) && (U[main].good || []).includes(q.id)) s -= W.beat.bad * keen; /* 他幾乎都是剋這種的：別練來送 */ if (q.id === 'inc' && !P.threat() && !P.coming() && ((g.t < W.beat.early && !g.p[P.o].lv.inc) || (W.beat.back && back9(g, P) < W.beat.back))) s += W.beat.inc; /* 早點升一次採集最划算；之後只要幾秒內就回本也升（以前只有養家會一直升，另外兩族五分鐘才升半次，收入差一倍） */
    if (main === 'gun') { const V = P.army().reduce((s, u) => s + U[u.k].cost, 0), sg = g.p[P.o].lv.siege, tur = P.count('tur'); // 他幾乎都是槍兵：先蓋兩座碉堡擋住，兵夠了就去研究重砲，研究好就出砲車
      if (q.id === 'wall' && tur < W.beat.tur) s += W.beat.wall * keen; if (q.id === 'tech' && !sg && V + tur * 200 > W.beat.from) s += W.beat.tech * keen; if (q.id === 'art' && sg) s += W.beat.art * keen; }
    if (q.id === 'tech') return s;
    if (W.fear.on) { const d = short(g, P, X) * W.fear.on; if (q.deck && d > -W.fear.near) s -= W.fear.card; /* 沒有明顯比他多：先練兵，少玩花樣 */ if (d > 0) { const m = Math.min(W.fear.most, d / 300); if (man(q)) s += m; else if (q.id === 'wall') s += m * W.fear.wall; else if (q.kind === 'eco' && !q.aid) s -= m * W.fear.eco; } }
    if (!man(q)) return s + (q.tied && q.cost() <= Math.max(0, X.purse()) ? W.tied : 0);
    if (e.belly) for (const b of e.belly) if (U[b.id] && b.id !== 'wrk' && (U[b.id].good || []).includes(q.id)) s += W.belly * b.left / 2; // 他練不出剋我的那種：放心多練
    if (e.shelf) for (const z of e.shelf) if (z && z.pot && z.sz >= 1 && U[z.id] && z.id !== 'wrk' && (U[q.id].good || []).includes(z.id)) s += W.grown * z.sz; // 他正在養哪一種：先練剋它的
    if (e.pile && U[e.pile.id] && e.pile.id !== 'wrk' && (U[q.id].good || []).includes(e.pile.id)) s += W.pile * keen * e.pile.n; // 他在疊哪一種兵：先練剋它的，疊越高越急
    if (q.tied && q.cost() <= Math.max(0, X.purse())) s += W.tied; return s; // 被繩子套住、又買得起：差不多想要就買走
  }

  // ---------- 吃家 ----------
  const help = (g, P, E, f, S) => { // 這口本事對現在的對手多有用
    const k = seen(P), tur = [...g.p[P.o].ghosts.values()].filter(b => b.k === 'tur').length, d = danger(P), out = P.out().length > 0;
    if (f.id === 'gun') return E.id === 'fast' ? W.eat.far[0] + k.art * 0.1 : W.eat.far[1] + (E.id === 'art' ? 0.25 + (tur ? 0.35 : 0) : k.fast * 0.35); if (f.id === 'fast') return W.eat.spd + (E.id === 'art' ? 0.1 : 0) + (out ? 0.25 : 0) + (E.id === 'gun' ? k.art * 0.4 : 0); if (f.id === 'art') return W.eat.splash + (k.fast + k.gun) * 0.3 * Math.min(1, k.n / 600); return W.eat.tough + (d ? 0.15 : 0);
  };
  function eat(g, P, X, S, base) {
    const p = g.p[P.o], mode = X.wit || 'smart', T3 = X.trio, d = danger(P), open = T3.filter(q => q && !q.hole).length, l = []; T3.forEach((q, i) => { if (q.hole) return; const b = base[i]; if (!man(q)) { l.push([b, i]); return; }
      const F = T3.map((f, j) => ({ f, j })).filter(z => z.j !== i && X.isFood(z.f)), gain = F.map(z => help(g, P, q, z.f, S) * Math.min(1.8, q.cost() / 200) + W.eat.more * X.extra(q, 1) / (K9[q.id] || 1)), lose = F.map(z => W.eat.slot[Math.min(2, d)] * (open < 3 ? W.eat.last : 1) + Math.max(0, base[z.j] - W.eat.good) * W.eat.miss - (z.f.tied ? 0.3 : 0)); if (mode === 'never' || !F.length) { l.push([b, i]); return; }
      if (mode === 'always' || mode === 'mono') { l.push([b + (mode === 'mono' && q.id === 'gun' ? 9 : 0), i, F.map(z => 20 + z.j * 3 + i)]); return; } /* 每次都用：選哪張跟平常一樣，只要選了兵就一定餵滿 */ const net = v => b + (v > 0 ? v * W.eat.pull : v); /* 餵了更好就餵，但不能因為有得餵就一直練兵、不補工兵不升採集（以前這樣，兩分鐘後收入只有養家的一半） */ l.push([b, i]); F.forEach((z, a) => { l.push([net(gain[a] - lose[a]), i, [20 + z.j * 3 + i]]); F.forEach((y, c) => { if (c > a) l.push([net(gain[a] + gain[c] - lose[a] - lose[c] - W.eat.two), i, [20 + z.j * 3 + i, 20 + y.j * 3 + i]]); }); }); });
    return l;
  }

  // ---------- 養家 ----------
  const part = (q, s) => { const id = q.id, r = Z.raise; return id === 'wall' ? r.wall.n[s] / 2 * (0.4 + 0.6 * r.wall.hp[s]) : id === 'inc' ? r.inc[s] / D.ups.inc.gain : id === 'wrk' ? ((q.n9 || 4) + r.wrk[s]) / (q.n9 || 4) : (r[id][s] / K9[id]) * (id === 'art' && !s ? 0.87 : 1); }, K9 = K.lot;
  function raise(g, P, X, S, base) {
    const mode = X.wit || 'smart', T3 = X.trio, w = W.raise; if (mode === 'never') return base.map((b, i) => [b, i]); if (mode === 'mono') return base.map((b, i) => [b + (T3[i].id === 'gun' ? 9 : 0), i]);
    if (mode === 'always' || mode === 'old') return base.map((b, i) => { const q = T3[i]; return [b * 0.1 + (!q.pot ? -5 : mode === 'old' ? (4 - q.top + q.sz) * 3 : q.sz * 3), i]; }); // 永遠拿最大的／永遠拿最快謝的
    const calm = danger(P) === 0; return base.map((b, i) => { const q = T3[i]; let s = b; if (calm) s += q.pot ? w.ripe * (2 - Math.min(2, q.top - q.sz)) / 2 : q.aid ? 0 : -w.idle; /* 沒事：先收快謝的，少拿不會長的；被打：照需要拿（fork.js 量出來的） */ if (q.pot) { const v = part(q, q.sz), nx = q.bloom ? 0 : part(q, q.sz + 1); s += (v - 1) * w.size * Math.min(1.4, b / 2) - (q.bloom || danger(P) > 1 ? 0 : (nx - v) * w.wait); } if (q.pot) T3.forEach((z, j) => { if (Math.abs(i - j) === 1 && z.pot && !z.bloom) s += (part(z, z.sz + 1) - part(z, z.sz)) * w.near * Math.max(0.3, Math.min(1.4, base[j] / 2)); }); T3.forEach((z, j) => { if (j !== i && z.bloom && !z.still && Math.abs(i - j) === 1) s -= w.lost * Math.max(0, base[j] - 1) * part(z, z.sz) * 0.5; }); if (!q.pot && !q.aid && T3.some(z => z.pot && !z.bloom && z.top === 3 && z.sz === 2)) s += 0.2; return [s, i]; });
  }

  // ---------- 撿家 ----------
  function rope(g, P, X, S, base, rate) {
    const mode = X.wit || 'smart', p = g.p[P.o], w = W.rope, q = X.trio[2], l = []; base.forEach((b, i) => { const c = X.trio[i]; if (c && !c.hole && !c.roped) l.push([b, i]); });
    if (q && q.hung && !X.rope) return l; if (q && q.hung) { const need = danger(P) > 1 && !l.some(([, i]) => man(X.trio[i]) && X.trio[i].cost() <= Math.max(0, X.purse())) && l.some(([, i]) => man(X.trio[i]) && X.trio[i].cost() <= X.purse() + X.rope.pay); if (need && mode === 'smart') l.push([4, 2]); return l; } // 家裡被打、錢卡在繩子上：剪斷
    if (!q || !q.roped || mode === 'never') return l; const c = q.full(), now = Math.max(0, X.purse()), inc = Math.max(4, R.income(g, P.o)), able = q.cost() <= now; if (mode === 'always') { if (able) l.push([9, 2]); return l; }
    const src = q.src.base || q.src, want = rate({ ...src, cost: () => c, good: src.good }, 2) + (man(src) ? (X.ropeAt && X.ropeAt() ? w.front : w.now) + (P.idle() < 1 ? w.busy : 0) : 0), e = P.known, his = { gun: e.gun || 0, fast: e.fast || 0, art: e.art || 0 }, mine = {}; for (const u of P.army()) mine[u.k] = (mine[u.k] || 0) + U[u.k].cost;
    // 他會不會買：剛買過東西多半沒錢；那張剛好剋我現在的兵，他就會想要；這一手過越久還沒買，越不會買
    const H = X.t9.his(), past = H && H.trio ? K.pick.life - H.left : 0, since = g.t - (X.hisBuy ?? 0), rich = Math.min(1, (60 + Math.max(4, R.income(g, P.o)) * since) / Math.max(1, c)), m = Object.values(mine).reduce((a, b) => a + b, 0) || 1, fit = man(src) ? Object.keys(mine).reduce((a, k) => a + ((U[src.id].good || []).includes(k) ? mine[k] / m : 0), 0) : 0.3; let buy = w.odds * rich * (0.6 + fit) * (1 - past / 14); buy = Math.max(0.05, Math.min(0.9, buy));
    const got = 1 - buy, lock = danger(P) > 1 ? w.lock[1] : p.gold - q.cost() < 120 ? w.lock[0] : 0, own = Math.max(1, ...l.map(z => z[0])), come = Math.min(1, (now + inc * 5) / c), s = got * want * come + buy * (own - w.wait) - lock; X.guess = { buy, want, s }; l.push([s, 2]); return l;
  }

  // ---------- 疊家 ----------
  // 接著選，還是換一種？接著選：這次多拿的，加上下一次還會更多（打折：下一次不一定還想要；敵人越近越不能等）。換一種：看它現在多有用，再加上從它開始疊的那一點指望
  const pct9 = (id, s) => (Z.stack.mult[s] || 1) - 1; // 第 s＋1 次比第 1 次多幾成
  function stack(g, P, X, S, base) {
    const mode = X.wit || 'smart', T3 = X.trio, w = W.stack, j = T3.findIndex(q => q && q.on9); if (mode === 'never') return base.map((b, i) => [b, i]); if (mode === 'always') return base.map((b, i) => [b + (i === j ? 9 : 0), i]); if (mode === 'cash') return base.map((b, i) => [b - (i === j ? 9 : 0), i]); if (mode === 'mono') return base.map((b, i) => [b + (T3[i] && T3[i].id === 'gun' ? 9 : 0), i]);
    const v = b => Math.min(1.6, Math.max(0, b) / 2), late = w.later[danger(P)]; return base.map((b, i) => { const q = T3[i]; return [b + (q && q.lay >= 0 ? w.size * v(b) * (pct9(q.id, q.lay) + late * (pct9(q.id, q.lay + 1) - pct9(q.id, q.lay > 1 ? 3 : 0))) : 0), i]; });
  }

  // 照清單買（只有量測用）：'p-gun3.wall2.gun'＝先三次槍兵、碉堡最多兩次、之後都槍兵；手上沒有就看下一個，都沒有才照平常
  const byList = (X, b) => { const n = {}; for (const l of X.log) if (l.kind !== 'hot') n[l.id] = (n[l.id] || 0) + 1; const L = X.wit.slice(2).split('.').map(s => [s.replace(/\d+$/, ''), +(s.match(/\d+$/) || [99])[0]]); return b.map((v, i) => { const q = X.trio[i], k = L.findIndex(([id, m]) => q && q.id === id && (n[id] || 0) < m); return [k < 0 ? v : 20 - k + (v > -50 ? 0 : -99), i]; }); };
  // 只有量測用：'m-wall.tech'＝只買槍兵，但看情況的電腦最想要的是這幾種時，照看情況的買；'s-wall'＝看情況，但它想買這幾種時改買槍兵
  const mix9 = (X, l) => { const t = X.wit[0], S9 = X.wit.slice(2).split('.'), q = l.length && X.trio[l[0][1]], hit = q && S9.some(s => (s === 'deck' ? !!q.deck : q.id === s)); if (!l.length || (t === 'm' ? hit : !hit)) return l; const k = l.findIndex(z => X.trio[z[1]] && X.trio[z[1]].id === 'gun'); return k > 0 ? [l[k], ...l.filter((z, i) => i !== k)] : l; };
  function rank(g, P, X, S, rate) {
    if (/^[ms]-/.test(X.wit || '')) { const w0 = X.wit; X.wit = 'smart'; const l = rank(g, P, X, S, rate); X.wit = w0; return mix9(X, l); }
    const T3 = X.trio, raw = T3.map((q, i) => (!q || q.hole || q.roped ? -99 : rate(q, i))), base = T3.map((q, i) => (raw[i] < -50 ? raw[i] : raw[i] + habit(g, P, X, q))), race = X.t9.race, head = b => (/^p-/.test(X.wit || '') ? byList(X, b) : race === 'eat' ? eat(g, P, X, S, b) : race === 'raise' ? raise(g, P, X, S, b) : race === 'rope' ? rope(g, P, X, S, b, rate) : race === 'stack' ? stack(g, P, X, S, b) : b.map((v, i) => [v, i])).filter(z => z[0] > -50).sort((a, b) => b[0] - a[0]), l = head(base);
    if (X.spy9) X.spy9({ l, base, raw, head, S, rate }); /* 只有量測用 */ return l.length ? l : [[-9, 0]];
  }
  // 對上吃家：沒事的時候主力停在中線自己這邊，他一練不出來才趕得上
  const stand = (g, P, X) => { if (g.tick % 6 === 0) watch(g, P, X); if (g.tick % 30) return; const e = g.p[1 - P.o], calm = e.race === 'eat' && !P.threat() && !P.coming() && !P.door() && P.army().length > 5 && g.t > 60, dir = P.o ? -1 : 1; P.post9 = calm && !P.me /* 直接叫兵站到地圖中間：人按不到，所以同一套規則時不做 */ ? { x: R.W / 2 - dir * W.post, y: R.H / 2 } : null; if (X.t9.race === 'rope') { const H = X.t9.his(); if (H && H.trio !== X.hisT) { if (H.trio && X.hisT !== undefined && H.did && H.did.t > g.t - 2) X.hisBuy = g.t; X.hisT = H.trio; } } };
  const api = { heads: { eat, raise, rope, stack }, man, rank, slow, moves, stand, part, danger, his, short, afraid, mainly }; if (node) module.exports = api; else root.WIT = api;
})(this);
