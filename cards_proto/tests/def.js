// B3 同樣兵力正面打、D4/D9 防守的人有沒有還手。守方有二礦，攻方推過來。node def.js [沒碉堡|一座|多三成|拉扯]（不給就四種都跑）
// 每場都打滿 120 秒或打到一方沒兵：試過「沒接觸就提早收」，攻方其實會再回來拆基地，結果會變成守方全贏，是錯的。
// 及格線（設計文件 B3）：沒碉堡約五五波（守方合計贏 25～75%）；一座碉堡守方小優（合計 50～90%；兩邊花一樣多，碉堡的錢從守方的兵裡扣，以前是白送的）；攻方多三成攻得下（守方合計 50% 以下）；任何一種都不該全贏或全輸。
//   D9：交戰時守軍站著沒事的時間 15% 以下。每格 N 場（預設 8）。
// 基準 v0.9（守方贏幾場／8，順序 槍兵、混編、帶車）：沒碉堡 8 4 8｜一座 8 8 8｜多三成 0 7 1｜拉扯 4 8 8。站著沒事 0～3%。目前很多格一面倒，所以沒過是真的。
const { C, note, end, game, world, alive, pct } = require('./lib.js'), { R, U } = game(), N = +(process.env.N || 8), V = 1400;
const MIX = { 槍兵: ['gun'], 混編: ['gun', 'gun', 'gun', 'fast', 'art'], 帶車: ['gun', 'gun', 'fast'] }, SET = { 沒碉堡: { tur: 0, r: 1, lo: 0.25, hi: 0.75 }, 一座: { tur: 1, r: 1, lo: 0.5, hi: 0.9, pay: true }, 多三成: { tur: 1, r: 1.3, lo: 0, hi: 0.5 }, 拉扯: { tur: 1, r: 1, lo: 0.4, hi: 0.95, poke: true } };
const val = L => alive(L).reduce((a, u) => a + U[u.k].cost, 0);
for (const nm of process.argv[2] ? process.argv[2].split(',') : Object.keys(SET)) { const z = SET[nm]; let W = 0, T = 0; for (const mx in MIX) { const ks = MIX[mx]; let win = 0, ld = 0, la = 0, idle = 0, walk = 0, shoot = 0, tot = 0, met = 0; for (let s = 0; s < N; s++) {
  const w = world(700 + s, { deaf: true }), { g, P, E } = w, nat = g.sites.filter(q => q.side === 0 && !q.main).sort((a, b) => R.hyp(a.x - P.home.x, a.y - P.home.y) - R.hyp(b.x - P.home.x, b.y - P.home.y))[0], ex = w.base(0, nat);
  for (let i = 0, n = 0; i < 40 && n < z.tur; i++) { const cx = nat.cx + 3 + (i % 4), cy = nat.cy - 2 + Math.floor(i / 4) * 2; if (!R.canPlace(g, 0, 'tur', cx, cy, true)) { const b = R.addB(g, 0, 'tur', cx, cy); b.up = true; b.hp = b.max; b.prog = 1; n++; } }
  const mk = (o, v, x, y) => { const L = []; for (let c = 0, i = 0; c < v; i++) { const k = ks[i % ks.length]; L.push(...w.put(o, k, 1, x + (i % 6) * 14, y - 20 + Math.floor(i / 6) * 15, 'def')); c += U[k].cost; } return L; }, D = mk(0, V - (z.pay ? z.tur * R.D.blds.tur.cost : 0), P.home.x + 110, P.home.y), A = mk(1, V * z.r, E.home.x - 160, E.home.y), d0 = val(D), a0 = val(A); w.run(4);
  E.march({ x: R.W / 2, y: (nat.y + R.H / 2) / 2 }, { x: ex.x, y: ex.y, k: 'exp', id: ex.id }, 0, false, z.poke ? 'poke' : undefined); let hit = false; w.run(120, () => { if (g.tick % 15) return; const d = alive(D), a = alive(A); if (!d.length || !a.length) return false; const near = a.some(x => d.some(y => R.hyp(x.x - y.x, x.y - y.y) < 230)); if (!near) return; hit = true; for (const u of d) { const e = a.some(x => R.hyp(x.x - u.x, x.y - u.y) < Math.max(U[x.k].range + 30, U[u.k].range + 20)); tot++; if (u.shot > 0 || (u.tgt && u.cd > 0 && !u.mv)) shoot++; else if (u.mv) e && walk++; else e && idle++; } });
  if (hit) met++; const d = val(D), a = val(A); if (d / d0 > a / a0 && !ex.dead) win++; ld += d0 - d; la += a0 - a; } W += win; T += N;
  C(`B3 ${nm}（${mx}）：真的有打起來`, met >= N - 1, [met, N]); C(`B3 ${nm}（${mx}）：不該一面倒`, win > 0 && win < N, `守方贏 ${win}/${N}`); C(`D9 ${nm}（${mx}）：守軍不會站著被打`, idle <= tot * 0.15, `${pct(idle, tot)}%`); note(`${nm}・${mx}：守方贏 ${win}/${N}，守方損失 ${Math.round(ld / N)} 攻方 ${Math.round(la / N)}，交戰時守軍開火 ${pct(shoot, tot)}% 走動 ${pct(walk, tot)}% 站著 ${pct(idle, tot)}%`); }
  C(`B3 ${nm}：守方合計贏 ${z.lo * 100}～${z.hi * 100}%`, W >= T * z.lo && W <= T * z.hi, `${W}/${T}`); }
end();
