// 「邊打邊退」怎麼打：從 tools/micro/pol/kite.js 搬過來，外面包一層讓網頁也能讀，再加上新兵種、砲車和護衛的分工。plan.js 每 4 步叫一次 think(c)，c 的欄位跟練習場一樣。
(function(root){
// 邊打邊退：開槍不用站定，所以一路退一路打。先往援軍那邊拉開；追兵拉長、前面只剩幾個時停下來一起吃掉；
// 退到援軍背後，等他們接火再一起反打；殘血的自己站到射程外。全是衝車又打不過，就往空地繞開，不躲進死角。
const K = { run: 5, loss: 1, weak: 2, lead: 32, keep: 1, crowd: 0.5, gain: 8, join: 16, pull: 4, away: 3, step: 26, back: 120, inn: 90, look: 0.5, commit: 0.5, esc: 2, escR: 300, focus: 1, share: 1, stop: 1 };
const BASE={gun:1,fast:1,art:1},kin=(k,U)=>BASE[k]?k:BASE[(U[k]||{}).like]?U[k].like:(U[k]||{}).range<30?'fast':'gun',cst=(k,U)=>(U[k]||{}).worth||(U[k]||{}).cost||50; // 新牌的兵：動作照牌檔寫的 like（像哪一種）；沒寫價錢當 50
const H = (x, y) => Math.sqrt(x * x + y * y), Q = Math.SQRT1_2, DIR = [[0, 0], [1, 0], [Q, Q], [0, 1], [-Q, Q], [-1, 0], [-Q, -Q], [0, -1], [Q, -Q]];
const NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const F64 = () => new Float64Array(256), EX = F64(), EY = F64(), E0 = F64(), E1 = F64(), E2 = F64(), E3 = F64(), E4 = F64(), E5 = F64(), EW = F64(), PX = F64(), PY = F64(); // 內圈暫存，省得一直開新陣列
const api = { name: '邊打邊退', K, think(c) {
  const m = c.mem, { U, L, R, g } = c, Z = c.Z.filter(z => z.k !== 'wrk'), n = L.length, C = R.C, GX = R.GX, GY = R.GY; if (!m.d) { m.d = new Map(); m.p = new Map(); m.n = 0; } m.n++;
  let mx = 0, my = 0; for (const u of L) { mx += u.x / n; my += u.y / n; }
  // ---- 退到哪：援軍（自己人，不歸我管）現在站的地方再往後一點，讓滿血的他們在前面；沒有援軍就 c.home
  const ids = new Set(L.map(u => u.id)), pals = c.pals || g.units.filter(u => u.o === c.o && u.k !== 'wrk' && !u.dead && !u.air && !ids.has(u.id));
  let hx = c.home.x, hy = c.home.y; if (pals.length) { hx = hy = 0; for (const u of pals) { hx += u.x / pals.length; hy += u.y / pals.length; } const d = H(hx - mx, hy - my) || 1; if (d > 120 || !m.bk) m.bk = [(hx - mx) / d, (hy - my) / d]; hx += m.bk[0] * K.back; hy += m.bk[1] * K.back; }
  if (!m.h || (c.t - m.h.t > 1 && H(hx - m.h.x, hy - m.h.y) > 40)) { const q = R.freeNear(g, hx, hy); m.h = { x: q.x, y: q.y, t: c.t }; } hx = m.h.x; hy = m.h.y; // 不用每次重算路線
  const cell = R.cellOf(hx, hy), F = R.field(g, cell, 0, 0, R.cellOf(mx, my)), dh = H(mx - hx, my - hy);
  const way = u => { // 照地形走，下一步往哪
    let k = R.cellOf(u.x, u.y), bx = hx, by = hy; R.field(g, cell, 0, 0, k);
    for (let s = 0; s < 4; s++) { const x = k % GX, y = (k - x) / GX; let b = -1, v = F[k]; for (const [a, e] of NB) { const p = x + a, q = y + e; if (p < 0 || q < 0 || p >= GX || q >= GY) continue; const i = q * GX + p; if (g.block[i] || (a && e && (g.block[y * GX + p] || g.block[q * GX + x]))) continue; if (F[i] < v) { v = F[i]; b = i; } } if (b < 0) break; k = b; bx = (k % GX + 0.5) * C; by = (Math.floor(k / GX) + 0.5) * C; }
    const dx = bx - u.x, dy = by - u.y, d = H(dx, dy) || 1; return [dx / d, dy / d]; };
  // ---- 距離只算一次：near 最近的敵人、in 射程內的敵人；e.n＝這個敵人打得到幾個自己人（大家分攤）
  const I = L.map(u => ({ u, d: U[u.k], fast: kin(u.k, U) === 'fast', r: c.range(u), near: null, ng: 1e9, in: [], G: [] })), ZI = Z.map(z => ({ z, r: c.range(z), n: 0, my: 0, d: U[z.k] }));
  for (const q of I) for (const e of ZI) { const x = q.u.x - e.z.x, y = q.u.y - e.z.y, gp = Math.sqrt(x * x + y * y) - q.u.r - e.z.r; q.G.push(gp); if (gp < q.ng) { q.ng = gp; q.near = e.z; } if (gp <= q.r && gp >= (q.d.min || -99)) q.in.push(e); if (gp <= e.r + K.lead) { e.n++; e.my = 1; } if (gp < q.r + 24) e.my = 1; }
  if (K.share) for (const e of ZI) for (const u of pals) if (H(u.x - e.z.x, u.y - e.z.y) - u.r - e.z.r <= e.r + K.lead) e.n++;
  // ---- 停下來打，還是走
  const pin = pals.filter(u => Z.some(z => H(u.x - z.x, u.y - z.y) < 146)), all = I.map(q => q.u);
  if (dh < K.inn || (pin.length > 1 && dh < 200)) m.in = true; if (!pals.length || c.hard) m.in = false;
  const zz = ZI.filter(e => e.my || (m.in && pin.some(u => H(u.x - e.z.x, u.y - e.z.y) < 150))).map(e => e.z), us = I.filter(q => q.ng < q.r + (m.in ? 150 : 45)).map(q => q.u).concat(pin);
  const sum = A => { const o = { v: 0, k: {} }; for (const a of A) { const w = cst(a.k, U); o.v += w * a.hp / a.max; const e = o.k[a.k] || (o.k[a.k] = { n: 0, c: 0, m: a.max }); e.n++; e.c += w; } return o; };
  const pow = (A, B) => { let dps = 0, bn = 0; for (const k in B.k) bn += B.k[k].c; for (const a in A.k) for (const b in B.k) dps += A.k[a].n * U[a].hit[b] / U[a].every / B.k[b].m * cst(b, U) * B.k[b].c / (bn || 1); return dps * A.v; }; // 剋制、血量都算
  const sA = sum(us), sB = sum(zz), od = zz.length ? Math.sqrt(pow(sA, sB) / (pow(sB, sA) || 1e-9)) : 9;
  if (!zz.length) m.stand = false;
  else if (m.in && pin.length) m.stand = od > K.commit * (m.stand ? 0.85 : 1); // 援軍接火了：一起打，除非真的沒希望
  else if (!K.stop || c.hard) m.stand = false; // hard：玩家按的撤退，一定往回走
  else { m.k = (m.k || 0) + 1; if (m.k % (n > 24 ? 4 : 2) === 1 || m.adv == null) m.adv = ahead(c, I, Z, pals, way); m.stand = m.adv > 0; } // 還在路上：往前推演半秒，停下來打比較賺才停
  m.esc = K.esc && od < K.esc && (m.in || dh < 250) && !c.hard && I.every(q => q.fast); if (m.esc) m.stand = false;
  // ---- 集火：剋的、血少的優先，算好打夠死就換人；砲車挑人堆
  for (const e of ZI) { e.pile = e.guns = 0; for (const z of Z) if (z !== e.z) { const x = z.x - e.z.x, y = z.y - e.z.y, d = x * x + y * y; if (d < 1024) e.pile++; if (d < 12100 && kin(z.k, U) === 'gun') e.guns++; } }
  const put = new Map();
  for (const q of I.filter(q => q.in.length).sort((a, b) => a.in.length - b.in.length || a.u.id - b.u.id)) {
    let b = null, bs = -1e9; const h = q.d.hit, u = q.u;
    if (!K.focus) { q.t = q.near; continue; }
    for (const e of q.in) { const z = e.z, left = z.hp - (put.get(z.id) || 0); let s = cst(z.k, U) / z.max * h[z.k] * (1 + 1.5 * (1 - Math.max(0, left) / z.max)); if (left <= 0) s *= 0.15; if (q.d.splash) s *= 1 + 0.6 * e.pile; if (s > bs) { bs = s; b = z; } }
    q.t = b; if (u.cd <= 0.15) put.set(b.id, (put.get(b.id) || 0) + h[b.k]);
  }
  // ---- 每一隻走哪
  const claim = new Map();
  for (const q of I) {
    const u = q.u, t = q.t || q.near, st = K.step, home = H(u.x - hx, u.y - hy);
    if (!Z.length) { if (home > 60) c.set(u, hx, hy, 0); else c.set(u, null, null, 0); continue; }
    if (m.esc) { // 全隊衝車打不過：往空的地方繞開
      let v = m.dg && m.dg.get(u.id); if (v && (H(v.x - u.x, v.y - u.y) < 40 || c.t - v.t > 2.5)) v = null;
      if (!v && q.ng < K.escR) { let bs = -1e9; for (const [a, b] of DIR) { const x = u.x + a * 300, y = u.y + b * 300; if (!(a || b) || !c.free(x, y)) continue; let s = -Math.max(0, 200 - Math.min(x, y, R.W - x, R.H - y)), lo = 1e9; for (const z of Z) { const k = Math.max(0, Math.min(1, ((z.x - u.x) * a + (z.y - u.y) * b) / 300)), e = H(u.x + a * 300 * k - z.x, u.y + b * 300 * k - z.y); if (e < lo) lo = e; s += Math.min(400, H(x - z.x, y - z.y)) / Z.length; } s += Math.min(0, lo - 170) * 4; if (s > bs) { bs = s; v = { x, y, t: c.t }; } } if (v) (m.dg = m.dg || new Map()).set(u.id, v); }
      if (v) c.set(u, v.x, v.y, t); else c.set(u, null, null, t); continue; }
    if (!m.stand && m.in && q.ng > 135) { if (q.ng > 180 && home > 50) c.set(u, hx, hy, t); else c.set(u, null, null, t); continue; } // 到了，他還沒來：等
    if (q.fast && m.stand) { // 衝車：挑最划算的一起咬，旁邊槍多的先不碰
      let b = null, bs = -1e9; for (let j = 0; j < Z.length; j++) { const z = Z[j], gp = Math.max(0, q.G[j]); if (gp > 260) continue; const left = z.hp - (claim.get(z.id) || 0); let s = cst(z.k, U) / z.max * q.d.hit[z.k] * (1 + 1.5 * (1 - Math.max(0, left) / z.max)) / (1 + gp / 60) / (1 + 0.12 * ZI[j].guns); if (left <= 0) s *= 0.4; if (u.tq === z.id) s *= 1.2; if (s > bs) { bs = s; b = z; } }
      if (b) { claim.set(b.id, (claim.get(b.id) || 0) + q.d.hit[b.k] * 2); u.tq = b.id; c.set(u, b.x, b.y, b); continue; } }
    // 其他人：八個方向（加站著、加往援軍的路）挑一個——少挨打（殘血更怕）、打得到人、往援軍靠
    if (n > 24 && (u.id + m.n) % (n > 40 ? 3 : 2) && m.p.has(u.id)) { const v = m.p.get(u.id); c.set(u, v[0], v[1], t); continue; } // 人多時輪流想，一次想一半或三分之一
    const w = way(u), last = m.d.get(u.id) || 0, frag = 1 + K.weak * (1 - u.hp / u.max), nx = q.near.x - u.x, ny = q.near.y - u.y, nd = H(nx, ny) || 1, max = m.stand || m.in ? 9 : 10; let bi = 0, bs = -1e9, ne = 0, np = 0;
    for (let j = 0; j < ZI.length; j++) { const e = ZI[j]; if (q.G[j] > e.r + 90 && q.G[j] > q.r + 60) continue; const rr = u.r + e.z.r, far = rr + e.r + (e.r < 40 ? 45 : K.lead), full = far - (e.r < 40 ? 40 : 20); EX[ne] = e.z.x; EY[ne] = e.z.y; E0[ne] = full * full; E1[ne] = far; E2[ne] = far * far; EW[ne] = e.d.hit[u.k] / e.d.every / u.max * cst(u.k, U) / Math.max(1, e.n); const rg = q.r - 3 + rr; E3[ne] = rg * rg; const mn = q.d.min ? q.d.min + rr : 0; E4[ne] = mn * mn; E5[ne++] = far - full; }
    for (const p of L) if (p !== u) { const x = p.x - u.x, y = p.y - u.y; if (x < 48 && x > -48 && y < 48 && y > -48) { PX[np] = p.x; PY[np++] = p.y; } }
    for (let i = 0; i < max; i++) {
      const vx = i < 9 ? DIR[i][0] : w[0], vy = i < 9 ? DIR[i][1] : w[1], dx = vx * st, dy = vy * st, x = u.x + dx, y = u.y + dy; if (i && i < 9 && (!c.free(x, y) || !c.free(u.x + dx * 0.5, u.y + dy * 0.5) || !c.free(u.x + dx * 1.5, u.y + dy * 1.5))) continue;
      let loss = 0, inr = 0; for (let j = 0; j < ne; j++) { const a = x - EX[j], b = y - EY[j], d = a * a + b * b; if (d < E2[j]) loss += d < E0[j] ? EW[j] : EW[j] * (E1[j] - Math.sqrt(d)) / E5[j]; if (d <= E3[j] && d >= E4[j]) inr = 1; }
      const to = (vx * nx + vy * ny) / nd; let s = -K.loss * loss * frag;
      if (m.stand) s += inr ? (m.in ? K.join : K.gain) : K.pull * to; else if (m.in) s -= K.away * to; else s += K.run * (c.hard ? 2 : 1) * (vx * w[0] + vy * w[1]);
      if (i === last) s += K.keep; for (let j = 0; j < np; j++) { const a = PX[j] - x, b = PY[j] - y, d = a * a + b * b; if (d < 400) s -= K.crowd * (1 - Math.sqrt(d) / 20); }
      if (s > bs) { bs = s; bi = i; } }
    const to = bi === 9 ? [hx, hy] : bi ? [u.x + DIR[bi][0] * st, u.y + DIR[bi][1] * st] : [null, null]; m.d.set(u.id, bi); if (n > 24) m.p.set(u.id, to); c.set(u, to[0], to[1], t);
  }
} };
// 往前推演 look 秒：停下來打 vs 繼續退，誰賺得多（打掉的錢－損失的錢）。援軍照站，敵人照追
function ahead(c, I, Z, pals, way) {
  const { U, R, g } = c, dt = 0.25, val = (a, h) => (h > 0 ? a.w * (0.35 + 0.65 * h / a.m) : 0), mk = (u, run, pal) => ({ x: u.x, y: u.y, h: u.hp, m: u.max, w: cst(u.k, U), k: u.k, r: c.range(u), v: u.o === c.o ? R.spdOf(g, u) : U[u.k].spd, e: U[u.k].every, hit: U[u.k].hit, min: U[u.k].min || -99, rr: u.r, run, pal, d: 0 });
  const near = I.filter(q => q.ng < 260).map(q => q.u), foe = Z.filter(z => near.some(u => H(u.x - z.x, u.y - z.y) < 330)), D = near.map(way), P = pals.filter(u => foe.some(z => H(u.x - z.x, u.y - z.y) < 300));
  const half = (A, E) => { for (const p of A) { if (p.h <= 0) continue; let t = null, ts = -1e9, n = null, nd = 1e9; for (const e of E) { if (e.h <= 0) continue; const gp = H(p.x - e.x, p.y - e.y) - p.rr - e.rr; if (gp < nd) { nd = gp; n = e; } if (gp <= p.r && gp >= p.min) { const v = p.hit[e.k] / e.m * e.w * (2 - e.h / e.m) - gp * 0.002; if (v > ts) { ts = v; t = e; } } } if (!n) continue; if (t) t.d += p.hit[t.k] / p.e * dt;
    if (p.run) { p.x += p.run[0] * p.v * dt; p.y += p.run[1] * p.v * dt; } else if (!t && nd > p.r && !(p.pal && nd > 145)) { const k = Math.min(p.v * dt, nd - p.r + 2) / (H(n.x - p.x, n.y - p.y) || 1); p.x += (n.x - p.x) * k; p.y += (n.y - p.y) * k; } } };
  const play = stand => { const A = near.map((u, i) => mk(u, stand ? null : D[i])), O = P.map(u => mk(u, null, 1)), B = foe.map(u => mk(u)), W = A.concat(O), sum = X => X.reduce((s, a) => s + val(a, a.h), 0), v0 = sum(A) - sum(B); for (let s = 0; s < K.look / dt; s++) { half(W, B); half(B, W); for (const p of W) { p.h -= p.d; p.d = 0; } for (const p of B) { p.h -= p.d; p.d = 0; } } return sum(A) - sum(B) - v0; };
  return play(true) - play(false);
}
if(typeof module!=='undefined')module.exports=api;else root.KITE=api;
})(this);
