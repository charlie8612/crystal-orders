// 兵團（team.js）：① 主力、② 從主力分出去的一隊。node tests/team15.js [種子從] [到] [整場幾秒，0＝只擺場面] [v]
process.env.ME = '1';
const { world, C, note, end, game } = require('./lib.js'), { R, K } = game(), ks = ['eat', 'raise', 'stack'], styles = Object.keys(K.styles), S0 = +(process.argv[2] || 0), S = +(process.argv[3] || S0 + 3), V = process.argv[5] === 'v', hyp = R.hyp;
const mk = (s, o = {}) => { const w = world(300 + s, { race: ['eat', 'eat'], ...o }); w.g.p[0].gold = 0; return w; }, h = w => w.P.home, near = (u, z, d) => hyp(u.x - z.x, u.y - z.y) < d;
const army = (w, n, f = 0) => [...w.put(0, 'gun', n, h(w).x + 130, h(w).y), ...(f ? w.put(0, 'fast', f, h(w).x + 130, h(w).y + 70) : [])], live = L => L.filter(u => !u.dead);
for (let s = S0; s < S; s++) {
  { // 只有一團：沒有人會自己跑出去
    const w = mk(s); army(w, 8, 4); w.run(30); C('一團：沒有人被分出去', !w.P.team('har').length, w.P.team('har').length);
  }
  { // 開兩團：副官自己分，主力留得比較多；新兵都進主力
    const w = mk(s), A = army(w, 8, 4), P = w.P; w.run(1); P.T2.set(2); w.run(4); const M = P.T2.men(); C('兩團：四秒內分出去了', M.length >= 2, M.length); C('兩團：② 不超過三分之一', M.length <= 5, M.length); C('兩團：② 先挑快的', M.every(u => u.k === 'fast'), M.map(u => u.k));
    const [N] = w.put(0, 'gun', 1, h(w).x + 60, h(w).y); w.run(3); C('新兵進主力，不進 ②', !N.t2 && N.sq !== 'har', N.sq); let far = false; w.until(40, () => (far = far || live(M).some(u => !near(u, h(w), 700)))); C('② 真的離開家', far); if (V) note(`${s} ② ${M.length} 個，40 秒後：${P.T2.say()}｜${P.info.har}`);
    const L0 = live(P.T2.men()); if (C('② 還在外面', L0.length > 0)) { P.T2.join(); w.run(1); C('叫 ② 回來：不算 ② 了', !P.T2.men().length); w.until(45, () => live(L0).every(u => near(u, h(w), 460))); C('叫 ② 回來：主力在家，都回到家', live(L0).every(u => near(u, h(w), 460)), live(L0).map(u => Math.round(hyp(u.x - h(w).x, u.y - h(w).y)))); w.run(20); C('叫回來以後不會自己又跑出去', !P.T2.men().length); }
    P.march(null, { x: R.W * 0.6, y: h(w).y }, 0, false, 'push'); w.run(8); C('叫主力出擊：② 又自己出去配合', P.T2.men().length >= 2, [P.T2.hold, P.G.atk.st, P.T2.say()]); P.T2.set(1); w.run(1); C('改回一團：② 收回主力', !P.T2.men().length && P.army().every(u => u.sq !== 'har')); w.run(25); C('一團以後不再分', !P.T2.men().length);
  }
  { // 補人
    const w = mk(s), P = w.P; army(w, 10); w.run(1); P.T2.set(2); w.run(4); const M = P.T2.men(); for (const u of M.slice(1)) { u.hp = 0; u.dead = true; } w.g.units = w.g.units.filter(u => !u.dead); for (const u of M) if (u.dead) w.g.byId.delete(u.id); P.T2.keep(false); w.run(40); const a = P.T2.men().length; C('補人關：副官不補', a <= 1, a); for (const u of P.T2.men()) { u.hp = 0; u.dead = true; w.g.byId.delete(u.id); } w.g.units = w.g.units.filter(u => !u.dead); w.run(30); C('補人關：② 死光了也不會偷偷再派', !P.T2.men().length, P.T2.men().length); P.T2.keep(true); w.until(60, () => P.T2.men().length >= 2); C('補人開：補到兩個以上', P.T2.men().length >= 2, [P.T2.men().length, P.T2.say()]);
  }
  { // 主力正面打，② 從側面咬工兵：真的有打到，而且沒跟主力走同一條路
    const w = mk(s), P = w.P, a = P.away; army(w, 14, 5); w.put(1, 'gun', 8, a.x - 330, a.y); w.run(1); P.T2.set(2); w.run(6); const M = P.T2.men(), n0 = w.g.units.filter(u => u.o === 1 && u.k === 'wrk' && !u.dead).length; P.march(null, { x: a.x - 200, y: a.y }, 0, false, 'push'); let side = 0, dive = false; w.until(110, () => { const L = live(P.T2.men()); if (L.length) side = Math.max(side, Math.max(...L.map(u => Math.abs(u.y - R.H / 2)))); dive = dive || !!(P.T2.crew() && P.T2.crew().st === 'dive'); return false; });
    C('正面在打：② 衝進去了', dive, P.T2.say()); C('② 走側面，不跟主力擠同一條', side > R.H * 0.25, Math.round(side)); const n1 = w.g.units.filter(u => u.o === 1 && u.k === 'wrk' && !u.dead).length; if (V) note(`${s} 正面＋側面：工兵 ${n0}→${n1}，② 剩 ${live(P.T2.men()).length}/${M.length}，${P.T2.say()}｜` + w.news.filter(n => /②|主力/.test(n.s)).map(n => `${Math.round(n.t)} ${n.s}`).join('；')); }
  { // 主力在外面：叫 ② 回來是去找主力，不是回家
    const w = mk(s), P = w.P, A = army(w, 9, 3), c = { x: R.W * 0.5, y: h(w).y }; w.run(1); P.T2.set(2); w.run(12); P.march(null, c, 0, false, 'push'); w.run(14); const M = live(P.T2.men()); if (C('主力出門，② 還在', M.length > 0)) { P.T2.join(); w.run(1); C('叫回來：編進主力', M.every(u => u.sq === 'atk'), M.map(u => u.sq)); const mid = () => { const O = live(P.out()).filter(u => !M.includes(u)); return O.length ? { x: O.reduce((a, u) => a + u.x, 0) / O.length, y: O.reduce((a, u) => a + u.y, 0) / O.length } : h(w); }; w.until(40, () => live(M).every(u => near(u, mid(), 320))); C('叫回來：走到主力旁邊', live(M).every(u => near(u, mid(), 320)), live(M).map(u => Math.round(hyp(u.x - mid().x, u.y - mid().y)))); }
  }
}
// 整場跟電腦打：卡上的編號、三張至少一張主力的、按下去只動那一團
const T9 = +(process.argv[4] ?? 240), seen = {}; let strT = 0, two = 0, none = 0, tot = 0, max2 = 0, pressed = 0, stray = 0; const strayS = []; for (let s = S0; s < S; s++) {
  const race = [ks[s % 3], ks[(s + 1) % 3]], w = world(500 + s, { race, deck: { decks: race.map(z => K.kits[z].slice()) }, foe: styles[s % 5], diff: 'easy' }), { P, X, g } = w; let last = -9; strT = 0; P.T2.set(2);
  w.run(T9, () => { if (g.tick % 6) return; const H = X.hot.filter(Boolean), a = H.filter(q => q.two).length; if (g.t > 60 && P.T2.men().length) { tot++; if (a) two++; if (H.length === 3 && a === 3) none++; max2 = Math.max(max2, a); } for (const q of H) if (q.two) seen[q.id] = (seen[q.id] || 0) + 1;
    { const B = P.army().filter(u => u.sq === 'har' && !u.t2 && !(u.crew && u.crew.out9)); if (!B.length) strT = g.t; if (g.t - strT > 1) { if (!stray++ || !(stray % 40)) strayS.push([s, Math.round(g.t), B.length, B[0].k, B[0].crew && B[0].crew.st, B[0].card || '', X.log.slice(-3).map(q => q.id).join('>')].join()); } }
    if (X.first || X.trio) { const i = [0, 1, 2].find(i => X.trio && X.trio[i] && (!X.trio[i].cost || X.trio[i].cost() <= g.p[0].gold)); if (i != null && g.t - X.dealT > 1) { X.choose(i); if (X.aim) X.choose(0); } }
    if (g.t - last > 7) { const i = X.hot.findIndex(q => q && !q.dim && g.t - q.t0 > 1 && (q.two || g.t > 90)); if (i >= 0) { const q = X.hot[i], out = new Map(P.army().map(u => [u.id, u.sq + '|' + (u.t2 ? 2 : 1) + '|' + (u.ord.gx ?? u.ord.x ?? 0).toFixed(0)])), L = new Set(X.upper.who(q) || []), kp = P.keepsNew(), r = X.hit(i); if (!r && q.two) C('按 ② 的卡：新兵要不要留在家不變', P.keepsNew() === kp, q.id); if (r === 'aim') X.choose(0); last = g.t; if (!r && q.two) { pressed++; const bad = P.army().filter(u => !L.has(u) && out.get(u.id) && out.get(u.id).split('|')[0] !== u.sq); C('按 ② 的卡：主力的人不換隊', !bad.length, [q.id, bad.length]); } } } });
}
note(`有 ② 的時候，${Math.round(100 * two / Math.max(1, tot))}% 的時間看得到 ② 的卡；最多同時 ${max2} 張；按了 ${pressed} 次；看過 ${JSON.stringify(seen)}`); C('三張不會全是 ② 的', !none, none); C('沒有第三隊', !stray, strayS); if (T9 > 200) C('② 的卡真的會出來', two > tot * 0.25, [two, tot]);
end();
