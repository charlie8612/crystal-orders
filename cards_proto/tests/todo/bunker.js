// 同樣多花 200 元：什麼都不加／兩座碉堡／四個槍兵。守二礦，看守不守得住、各損失多少錢
const { game, world, alive } = require('../lib.js'), { R, U } = game(), [mx, N] = [process.argv[2], +process.argv[3]];
const MIX = { 槍兵: ['gun'], 混編: ['gun', 'gun', 'gun', 'fast', 'art'], 帶車: ['gun', 'gun', 'fast'], 砲車多: ['gun', 'gun', 'art'] }, ks = MIX[mx], BASE = 600, val = L => alive(L).reduce((a, u) => a + U[u.k].cost * u.hp / U[u.k].hp, 0), rows = [], T0 = Date.now();
for (const r of [1.0, 1.35, 1.7]) for (const opt of ['不加', '兩碉堡', '四槍兵']) { let win = 0, ld = 0, la = 0, tl = 0, n = 0; for (let s = 0; s < N && Date.now() - T0 < 52000; s++) {
  const w = world(900 + s, { deaf: true }), { g, P, E } = w, nat = g.sites.filter(q => q.side === 0 && !q.main).sort((a, b) => R.hyp(a.x - P.home.x, a.y - P.home.y) - R.hyp(b.x - P.home.x, b.y - P.home.y))[0], ex = w.base(0, nat), tu = [];
  if (opt === '兩碉堡') for (let i = 0; i < 40 && tu.length < 2; i++) { const cx = nat.cx + 3 + (i % 4), cy = nat.cy - 2 + Math.floor(i / 4) * 2; if (!R.canPlace(g, 0, 'tur', cx, cy, true)) { const b = R.addB(g, 0, 'tur', cx, cy); b.up = true; b.hp = b.max; b.prog = 1; tu.push(b); } }
  const mk = (o, v, x, y, kk) => { const L = []; for (let c = 0, i = 0; c < v - 20; i++) { const k = kk[i % kk.length]; L.push(...w.put(o, k, 1, x + (i % 6) * 14, y - 20 + Math.floor(i / 6) * 15, 'def')); c += U[k].cost; } return L; };
  const D = mk(0, BASE, P.home.x + 110, P.home.y, ['gun', 'gun', 'gun', 'fast', 'art']); if (opt === '四槍兵') D.push(...mk(0, 200, P.home.x + 110, P.home.y + 60, ['gun'])); const A = mk(1, 800 * r, E.home.x - 160, E.home.y, ks), d0 = val(D), a0 = val(A); w.run(4);
  E.march({ x: R.W / 2, y: (nat.y + R.H / 2) / 2 }, { x: ex.x, y: ex.y, k: 'exp', id: ex.id }, 0, false); w.run(110, () => g.tick % 15 ? undefined : (alive(D).length && alive(A).length) ? undefined : false);
  n++; const d = val(D), a = val(A), t = tu.reduce((q, b) => q + (b.dead ? 100 : 100 * (1 - b.hp / b.max)), 0); if (!ex.dead && d / d0 > a / a0) win++; ld += d0 - d + t; la += a0 - a; tl += t; }
  rows.push({ mx, r, opt, n, win, ld: Math.round(ld / n), la: Math.round(la / n), tl: Math.round(tl / n) }); }
console.log(JSON.stringify(rows));
