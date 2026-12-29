// 下排三張的每一種狀態怎麼擺、按下去怎麼算。shot15.js 和 card15.js 共用
const START = (race, seed = 5, gold = null, diff = 'normal', o = {}) => [race, seed, gold, diff, o];
const list = {
  開場_吃: { a: START('eat', 5) }, 開場_養: { a: START('raise', 5) }, 開場_疊: { a: START('stack', 5) },
  付得起_吃: { a: START('eat', 5, 900, 'normal', { t: 1.5 }) }, 付得起_養: { a: START('raise', 5, 900, 'normal', { t: 1.5 }) }, 付得起_疊: { a: START('stack', 5, 900, 'normal', { t: 1.5 }) },
  不夠_吃: { a: START('eat', 7, 20, 'normal', { t: 3 }) }, 不夠_養: { a: START('raise', 7, 20, 'normal', { t: 3 }) }, 不夠_疊: { a: START('stack', 7, 20, 'normal', { t: 3 }) },
  混著_吃: { a: START('eat', 11, 'mid', 'normal', { t: 4 }) }, 混著_養: { a: START('raise', 11, 'mid', 'normal', { t: 4 }) }, 混著_疊: { a: START('stack', 11, 'mid', 'normal', { t: 4 }) },
  新手推薦: { a: START('stack', 5, 'mid', 'easy', { t: 4 }) },
  存著_吃: { a: START('eat', 7, 'want', 'normal', { t: 3 }) }, 存著_養: { a: START('raise', 7, 'want', 'normal', { t: 3 }) }, 存著_疊: { a: START('stack', 7, 'want', 'normal', { t: 3 }) },
  存著旁邊付得起: { a: START('stack', 11, 'wantmid', 'normal', { t: 4 }) },
  沒收入: { a: START('stack', 7, 10, 'normal', { t: 3, broke: true }) },
  肚子滿: { a: START('eat', 5, 900, 'normal', { t: 2, belly: true }) },
  含著: { a: START('eat', 5, 900, 'normal', { t: 2, mouth: true }) },
  含著錢不夠: { a: START('eat', 5, 900, 'normal', { t: 2, mouth: true, then: 20 }) },
  快謝: { a: START('raise', 5, 900, 'normal', { t: 2, bloom: true }) },
  疊二層: { a: START('stack', 5, 900, 'normal', { t: 2, pile: 2 }) }, 疊二層沒錢: { a: START('stack', 5, 900, 'normal', { t: 2, pile: 2, then: 20 }) },
  疊三層: { a: START('stack', 5, 900, 'normal', { t: 2, pile: 3 }) },
  戰術: { a: START('stack', 5, 60, 'normal', { t: 2, tact: 0.6 }) }, 戰術剛翻: { a: START('stack', 5, 60, 'normal', { t: 2, tact: 0.07 }) },
  剛換牌: { a: START('stack', 5, 900, 'normal', { t: 7, swap: true }) },
  做滿了: { a: START('stack', 5, 1500, 'normal', { t: 2, plans: true }) },
};
const prep = T => T.E(() => { { const s = document.createElement('style'); s.textContent = '*,*::before,*::after{transition:none!important}'; document.head.append(s); } /* 量的是停下來的樣子，不是變到一半 */ document.body.addEventListener('pointerdown', () => {}); window.set15 = ([race, seed, gold, diff, o]) => { const foe = race === 'eat' ? 'stack' : 'eat'; __c.start(seed, diff, { race: [race, foe], style: 'macro' }); const { g, P, X } = __c, R = RTS, G = v => { g.p[0].gold = v; }, wait = f => { for (let k = 0; k < 200 && !f(); k++) { X.left = 0; if (X.aim) X.choose(-1); __c.run(.3); } return !!f(); };
  if (o.tact == null) X.due = 1e9; __c.run(o.t || .9); if (X.first && !X.open) { X.choose(0); __c.run(.8); if (X.aim) { X.choose(0); __c.run(.8); } } if (o.tact == null) { X.due = 1e9; if (X.first && !X.open) return false; }
  if (o.army) { const h = P.home, d = h.x < R.W / 2 ? 1 : -1; for (let i = 0; i < o.army; i++) { const q = R.freeNear(g, h.x + d * 90 + (i % 4) * 14, h.y + (i >> 2) * 14); R.spawn(g, 0, 'gun', q.x, q.y).sq = 'def'; } __c.run(.4); }
  if (o.broke) { for (const u of g.units) if (!u.o && u.k === 'wrk') u.dead = true; __c.run(.5); }
  if (o.belly) { G(900); if (!wait(() => X.trio && X.trio.some(X.isMan) && X.trio.some((q, i) => X.isFood(q) && !X.isMan(q)) && g.t - X.dealT > .5)) return false; const j = X.trio.findIndex(X.isMan), i = X.trio.findIndex(q => X.isFood(q) && !X.isMan(q)); X.choose(20 + 3 * i + j); __c.run(.1); X.choose(j); __c.run(1.2); if (!X.trio.some(q => q && q.hole)) return false; }
  if (o.mouth) { G(900); if (!wait(() => X.trio && X.trio.some(X.isMan) && X.trio.some((q, i) => X.isFood(q) && !X.isMan(q)) && g.t - X.dealT > .5)) return false; const j = X.trio.findIndex(X.isMan), i = X.trio.findIndex(q => X.isFood(q) && !X.isMan(q)); X.choose(20 + 3 * i + j); __c.run(.2); }
  if (o.bloom) { for (const q of X.trio) for (let k = 0; k < 4 && q && q.pot && !q.bloom; k++) Object.assign(q, X.nextPot(q)); }
  if (o.pile) { let k = 0; for (let n = 0; n < 60 && (!X.pile() || X.pile().n < o.pile); n++) { G(900); const i = X.trio ? (X.pile() ? X.trio.findIndex(q => q && q.on9) : X.trio.findIndex(q => q && q.id === 'gun')) : -1; if (i >= 0 && g.t - X.dealT > .5) X.choose(i); else X.left = X.pile() ? X.left : 0; __c.run(.4); } if (!X.pile() || X.pile().n !== o.pile) return false; if (!wait2(() => X.trio && g.t - X.dealT > .5)) return false; }
  if (o.free) { if (!wait(() => X.trio && X.trio.some(q => q && !q.cost()) && g.t - X.dealT > .5)) return false; }
  CARDS.maxPlans = window.max9 ||= CARDS.maxPlans; if (o.plans) { G(1500); const i = X.trio.findIndex(q => q && q.cost() > 0 && !q.dir && !q.sub); X.choose(i); if (!wait2(() => X.trio && g.t - X.dealT > .5) || !P.plans.length) return false; CARDS.maxPlans = P.plans.length; G(1500); }
  if (gold === 'mid' || gold === 'wantmid') { if (!wait(() => X.trio && X.trio.every(q => q && q.cost() > 0) && new Set(X.trio.map(q => q.cost())).size > 1 && g.t - X.dealT > .5)) return false; const L = X.trio.map(q => q.cost()).sort((a, b) => a - b); G((L[0] + L[2]) / 2); if (gold === 'wantmid') { G(L[2] - 12); X.choose(X.trio.findIndex(q => q.cost() === L[2])); if (!X.want) return false; __c.run(.4); if (!X.want) return false; } }
  else if (gold === 'want') { if (!wait(() => X.trio && X.trio.filter(q => q && q.cost() > 60).length > 1 && g.t - X.dealT > .5)) return false; G(40); const i = X.trio.findIndex(q => q && q.cost() > 60 && !q.dir && !q.sub); if (i < 0) return false; X.choose(i); if (!X.want) return false; __c.run(.5); } else if (gold != null) G(gold);
  if (o.tact != null) { X.due = g.t; for (let n = 0; n < 200 && !(X.first && !X.open); n++) { X.left = 0; __c.run(1 / 30); } if (!X.first) return false; __c.run(o.tact); }
  if (o.swap) { if (!X.trio) return false; X.left = 0; for (let n = 0; n < 30 && !(X.old(0) || X.old(1) || X.old(2)); n++) __c.run(1 / 30); if (![0, 1, 2].some(i => X.old(i))) return false; }
  if (o.aim) { if (o.aim === 'mine') { X.askMine(); } else { if (!wait(() => { const i = X.trio ? X.trio.findIndex(q => q && (o.aim === 'tech' ? q.sub : q.id === o.aim)) : -1; return i >= 0 && g.t - X.dealT > .5; })) return false; if (o.labs) { g.p[0].lv.drop = 1; } X.choose(X.trio.findIndex(q => q && (o.aim === 'tech' ? q.sub : q.id === o.aim))); } if (gold != null) G(gold); __c.run(.4); if (gold != null) G(gold); if (!X.aim) return false; }
  if (!X.aim && !o.swap && o.tact == null && !wait2(() => X.trio && g.t - X.dealT > .5)) return false; if (o.then != null) G(o.then); __c.ui(); return true; function wait2(f) { for (let k = 0; k < 90 && !f(); k++) __c.run(.1); return !!f(); } };
  window.sum15 = () => { const X = __c.X, g = __c.g, q = X.want; return { log: X.log.length, want: q ? q.name : '', aim: X.aim ? X.aim.id || X.aim.name || '?' : '', pit: !!X.pit, mouth: X.mouth ? X.mouth.f.length : 0, first: !!(X.first && !X.open), trio: (X.trio || []).map(z => z && z.name).join('／'), gold: Math.round(g.p[0].gold), last: X.log.length ? X.log[X.log.length - 1].name : '' }; }; });
const set = async (T, n) => { const ok = await T.E(a => set15(a), list[n].a); if (!ok) return false; if (list[n].a[4].swap) { await T.tick(0.02); return true; } if (list[n].a[4].tact < .2) { await T.tick(0.02); return true; } await T.tick(0.13); if (list[n].hold) return true; await T.E(() => document.getAnimations().forEach(a => { try { if (a.effect.getTiming().iterations !== Infinity) a.finish(); } catch {} })); return true; };
const see = T => T.E(() => [0, 1, 2].map(i => { const b = __N('#o' + i); if (!b) return '（沒有牌）'; return `[${b.dataset.st}${/ (lit)\b/.test(b.className) ? ' 亮' : ''}${b.dataset.can ? ' can=' + b.dataset.can : ''}] ${b.innerText.replace(/\s+/g, ' ')}`; }));
const press = async (T, i) => { const a = await T.E(() => sum15()), ok = await T.tap('#o' + i); const b = await T.E(() => ({ ...sum15(), say: __N('#msg').textContent, msg: document.getElementById('msg').className === 'on' ? document.getElementById('msg').textContent : '' })); return !ok ? '沒有東西可按' : `${kind(a, b)}　${b.msg}`; };
const kind = (a, b) => (b.log > a.log ? '做了 ' + b.last : b.want && b.want !== a.want ? '開始存 ' + b.want : b.aim && b.aim !== a.aim ? '選地方' : a.want && !b.want ? '取消存' : a.aim && !b.aim ? '選好了' : b.mouth !== a.mouth ? '拿回來' : '沒反應');
module.exports = { list, prep, set, see, press, kind };
