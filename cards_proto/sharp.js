// 看一步：四招（正面開打 front、邊打邊退 kite、守住陣地 hold、衝掉砲車 dive）包一層：先看要不要換一招，招式下完命令，再讓每一隻自己看一步。
// 兩件事：
//   換招  看眼前這一團打到底誰會贏，不划算的正面開打改成邊打邊退，有砲車又打得贏就去衝砲車，反過來也會換回來。
//   看一步 每一隻把「照招式走、站著、往八個方向各走一步」都算分，走最划算的那一個。分數＝這一下打得到的價值－會挨到的打。
// 不試打、不偷看，只看現在看得到的距離、射程、傷害。玩家按的撤退、先打那一種，都排在這後面，照樣聽玩家的。
// 數字是用練習場調出來的（w18/best/micro）。只用 Math.sqrt，不用亂數，重播才會一樣。
// c.fear：怕挨打的程度再打幾折（守家的站定打用；不給＝1）。可以給一個數字，或三種兵各一個 { gun, fast, art }。
// 用法：本來叫 四招[招名].think(c) 的地方，改叫 SHARP.think(c, 招名, 四招)。記憶放在 c.mem.sh。
(function (root) {
  const P0 = {
    aK: 0.9, aF: 1.15, aT: 0.9, aD: 0.76, kF: 2.16, hF: 1.5, aP: 2.68, // 換招的門檻，都是「我打贏的把握」（1＝五五波）：低於 aK 改邊打邊退，回到 aF 才回來；有砲車而且高過 aD 就去衝；邊打邊退高過 kF、守著高過 hF 改正面；高過 aP 壓上去。換一次至少做 aT 秒
    yF: 242, yT: 0.41, ySlack: 10, yV: 1, // 多近的敵人才開始想、一步走幾秒、對方射程多算幾步、要不要猜他接下來走到哪
    yR: 3.64, yH: 1.08, yS: 0.44, yO: 0.32, yPr: 0.38, // 怕挨打的程度；血少的更怕；很多人一起分攤就比較不怕；打得贏就比較不怕；玩家按了壓上再少怕一點
    yCa: 0.25, yGa: 0.8, // 對面有砲車的時候，衝車和步槍怕挨打的程度打幾折（站在外面只會被轟）
    yTg: 2, // 招式說要先打的那個，加幾倍
    yL: 0.38, yQ: 0.6, yD: 2.01, yB: 7.38, // 先打殘血的；不要全部打同一隻打過頭；離太遠打不到要扣分；照招式說的走加幾分
    yGo: 1, //  衝砲車要先集合，砲彈已經落在身邊就不等了
    yK: 3, // 跟剛剛走的方向一樣加幾分、相反扣幾分（不會來回抖）
  };
  const FOUR = { front: 1, kite: 1, hold: 1, dive: 1 }, BASE = { gun: 1, fast: 1, art: 1 }, H = (x, y) => Math.sqrt(x * x + y * y);
  const kin = (k, U) => (BASE[k] ? k : BASE[(U[k] || {}).like] ? U[k].like : (U[k] || {}).range < 30 ? 'fast' : 'gun');
  // 打到底誰會贏：大於 1 是我。剋制和血量都算
  const sum = (l, U) => { const q = { v: 0, t: 0, n: {}, c: {} }; for (const u of l) { const d = U[u.k]; if (!d.hit) continue; q.v += (d.worth ?? d.cost) * (0.35 + 0.65 * u.hp / u.max); q.t += (d.worth ?? d.cost); q.n[u.k] = (q.n[u.k] || 0) + 1; q.c[u.k] = (q.c[u.k] || 0) + (d.worth ?? d.cost); } return q; };
  const pow = (a, b, U) => { let d = 0; for (const i in a.n) for (const j in b.n) d += a.n[i] * (U[i].hit[j] || 0) / U[i].every / U[j].hp * (U[j].worth ?? U[j].cost) * (U[i].splash ? 1.6 : 1) * b.c[j] / b.t; return d * a.v; };
  const odds = (U, M, Z) => { const a = sum(M, U), b = sum(Z, U); return !b.t ? 9 : !a.t ? 0 : Math.min(9, Math.sqrt(pow(a, b, U) / (pow(b, a, U) || 1e-9))); };

  // 換招：看眼前這一團，這群人現在該用哪一招。換了至少做 aT 秒，不會一直跳
  function pick(c, kind, p, m, arty) {
    let k = m.k || kind; if (m.k0 !== kind) { m.k0 = kind; k = kind; m.kT = -9; } if (c.told || c.t - m.kT < p.aT) return (m.k = c.told ? kind : k); // told：玩家自己選了這一招，不換
    const od = m.od; let w = kind; if (kind === 'front') w = od < (k === 'kite' ? p.aF : p.aK) && !c.press /* 玩家按了壓上，就不往後拉 */ ? 'kite' : arty && od > p.aD ? 'dive' : 'front'; else if (kind === 'kite' && !c.hard) w = od > p.kF ? 'front' : 'kite'; else if (kind === 'hold') w = od > p.hF ? 'front' : 'hold';
    if (w !== k) m.kT = c.t; return (m.k = w);
  }

  // 八個方向；下面的陣列是算的時候用的暫存，一直重用，不留東西
  const F = n => new Float64Array(n), N = 256, DX = Float64Array.of(0, 0, 1, 0.7071, 0, -0.7071, -1, -0.7071, 0, 0.7071), DY = Float64Array.of(0, 0, 0, 0.7071, 1, 0.7071, 0, -0.7071, -1, -0.7071);
  const ex = F(N), ey = F(N), er = F(N), eg = F(N), em = F(N), eh = F(N), el = F(N), en = F(N), ea = F(N), eb = F(N), nb = F(N * 7), ns = new Int32Array(N), pool = []; let gap = F(4096);
  function look(c, p, m, L, Z, arty) {
    const U = c.U, S = c.shells.filter(q => q.t < 1), T = p.yT, t = c.t, k = Math.min(Z.length, N), fr9 = c.fear ?? 1, W = p.yR * (c.press ? p.yPr : 1) * Math.max(0.2, 1 + p.yO * (1 - Math.min(2, m.od))), old = m.z || (m.z = new Map()), mem = m.u || (m.u = new Map()), kinds = {}; let kn = 0;
    for (let j = 0; j < k; j++) { // 每個敵人剛剛怎麼走，猜他一步之後在哪
      const z = Z[j], D = U[z.k]; let q = old.get(z.id), vx = 0, vy = 0; if (q) { const d = t - q.t; if (d > 0.05 && d < 0.5) { vx = q.vx * 0.5 + (z.x - q.x) / d * 0.5; vy = q.vy * 0.5 + (z.y - q.y) / d * 0.5; } } else old.set(z.id, (q = { t, x: 0, y: 0, vx: 0, vy: 0 })); q.t = t; q.x = z.x; q.y = z.y; q.vx = vx; q.vy = vy;
      const r = c.range(z); ex[j] = z.x + vx * T * p.yV; ey[j] = z.y + vy * T * p.yV; er[j] = z.r; eg[j] = r; em[j] = D.min || -99; eh[j] = r + (r < 30 ? D.spd * T : 0) + p.ySlack; el[j] = z.hp; en[j] = 0; ea[j] = (D.worth ?? D.cost) / z.max * (1 + p.yL * (1 - z.hp / z.max)); eb[j] = (D.worth ?? D.cost) * 0.5;
    }
    if (gap.length < L.length * k) gap = F(L.length * k * 2); // 每一隻到每個敵人的距離，順便數每個敵人的射程裡有我們幾個人
    for (let i = 0, a = 0; i < L.length; i++) { const u = L[i], x = u.x, y = u.y, r = u.r; for (let j = 0; j < k; j++, a++) { const dx = x - ex[j], dy = y - ey[j], g = (gap[a] = Math.sqrt(dx * dx + dy * dy) - r - er[j]); if (g <= eg[j] + 12) en[j]++; } }
    for (let j = 0; j < k; j++) en[j] = 1 / Math.max(1, (en[j] + p.yS) / (1 + p.yS)); // 很多人一起分攤
    for (let i9 = 0; i9 < L.length; i9++) {
      const u = L[i9], o9 = i9 * k, d0 = U[u.k], hit = d0.hit; if (!hit) continue; let q0 = 1e9; for (let j = 0; j < k; j++) if (gap[o9 + j] < q0) q0 = gap[o9 + j]; if (q0 > p.yF) continue;
      let K = kinds[u.k]; if (!K) { K = kinds[u.k] = pool[kn] || (pool[kn] = { out: F(N), in: F(N), car: false }); kn++; K.car = kin(u.k, U) === 'fast'; K.fr = typeof fr9 === 'number' ? fr9 : fr9[kin(u.k, U)] ?? 1; for (let j = 0; j < k; j++) { const D = U[Z[j].k]; K.out[j] = hit[Z[j].k] || 0; K.in[j] = D.hit ? (D.hit[u.k] || 0) / D.every * en[j] : 0; } } // 這種兵打每個敵人多痛、被打多痛
      const cm = u.cmd, R0 = c.range(u), R1 = R0 - 1, mn = d0.min || -99, v = d0.spd * T, bx = cm.x == null ? 0 : cm.x - u.x, by = cm.x == null ? 0 : cm.y - u.y, bl = H(bx, by), rd = u.cd <= T ? 1 : Math.max(0, 1 - (u.cd - T) / 0.4), RK = W * K.fr * (arty ? (K.car ? p.yCa : p.yGa) : 1) * T / u.max * (d0.worth ?? d0.cost) * (1 + p.yH * (1 - u.hp / u.max)), hv = v + 0.01;
      // 分三種敵人：怎麼走都打得到他、怎麼走都躲不掉他（只算一次）；走一步就會改變的（每個方向都算）；一步之內碰不到的（只記最近的）
      let n = 0, all = false, sh0 = 0, sh9 = 0, pt0 = -1, fz = 1e9, fx = 0, fy = 0, fr = 0;
      for (let j = 0; j < k; j++) {
        const g = gap[o9 + j], risk = eh[j]; if (g > (R1 > risk ? R1 : risk) + v + 1) { if (g < fz) { fz = g; fx = ex[j]; fy = ey[j]; fr = u.r + er[j]; } continue; } all = true;
        const hp = Z[j].hp, hl = Math.max(0, hp - (hp - el[j]) * p.yQ), h = K.out[j] < hl ? K.out[j] : hl, a = (h * ea[j] + (h > 0 && h >= hl ? eb[j] : 0)) * (Z[j].id === cm.tgt ? p.yTg : 1), can = g + hv <= R1 && g - hv >= mn; if (a > sh9) sh9 = a; if (can && a > sh0) { sh0 = a; pt0 = j; }
        const deep = (g + hv <= risk - 20 && g - hv >= em[j]) || g - hv > risk; if (can && deep) continue; // 走不走都一樣
        nb[n] = ex[j]; nb[n + 1] = ey[j]; nb[n + 2] = u.r + er[j]; nb[n + 3] = deep ? -1e9 : risk; nb[n + 4] = K.in[j]; nb[n + 5] = can ? -1 : a; nb[n + 6] = j; n += 7;
      }
      let sn = 0; for (let j = 0; j < S.length; j++) { const q = S[j], a = u.x - q.tx, b = u.y - q.ty, w = q.r + u.r + 2 + v; if (a * a + b * b < w * w) ns[sn++] = j; } if (!all && !sn) continue; // 誰也碰不到誰、也沒有砲彈要掉下來：照招式走
      let a = mem.get(u.id); const kx = a && t - a.t < 0.45 ? a.dx : 0, ky = a && t - a.t < 0.45 ? a.dy : 0; // 剛剛往哪走
      let b, bs, bt, bx9, by9, no = 0; for (;;) { // no：被石頭擋住、不能走的方向
        b = -1; bs = -1e9; bt = -1; bx9 = by9 = 0;
        for (let i = 0; i < 10; i++) {
          if (no >> i & 1) continue; let dx = DX[i] * v, dy = DY[i] * v, s = 0, ux = DX[i], uy = DY[i];
          if (i === 0) { const f = bl > v ? v / bl : 1; dx = bx * f; dy = by * f; s = p.yB; if (bl > 3) { ux = bx / bl; uy = by / bl; } } else if (bl < 3) { if (i === 1) continue; } else if (i > 1) { const q = ux * bx + uy * by; if (q > 0) s = p.yB * 0.7 * q / bl; }
          s += p.yK * (ux * kx + uy * ky); const lim = (s + sh9 * rd - bs) / RK; if (lim < 0) continue; // 就算完全不挨打也贏不了現在最好的：不用算了
          const x = u.x + dx, y = u.y + dy; let sh = sh0, e = pt0, far = 1e9, risk = 0;
          for (let j = 0; j < n && risk <= lim; j += 7) { const qx = x - nb[j], qy = y - nb[j + 1], d = Math.sqrt(qx * qx + qy * qy) - nb[j + 2], g = nb[j + 3]; if (d <= R1 && d >= mn) { if (nb[j + 5] > sh) { sh = nb[j + 5]; e = nb[j + 6]; } } else if (d - R0 < far) far = d - R0; if (d <= g && d >= em[nb[j + 6]]) { const w = (g - d) * 0.05; risk += w > 1 ? nb[j + 4] : w < 0.3 ? nb[j + 4] * 0.3 : nb[j + 4] * w; } }
          if (risk > lim) continue; if (e < 0) { if (fz < 1e8) { const d = H(x - fx, y - fy) - fr - R0; if (d < far) far = d; } if (far < 1e8) s -= p.yD * Math.max(0, far) / 40 * (0.3 + 0.7 * rd); }
          for (let j = 0; j < sn; j++) { const q = S[ns[j]]; if (H(x - q.tx, y - q.ty) < q.r + u.r + 2) s -= 8; } // 砲彈快掉在這裡
          s += sh * rd - risk * RK; if (s > bs) { bs = s; b = i; bt = e; bx9 = x; by9 = y; }
        }
        if (b < 2 || (c.free(bx9, by9) && c.clear(u.x, u.y, bx9, by9))) break; no |= 1 << b;
      }
      const e = bt < 0 ? null : Z[bt]; if (b === 0) { if (e && !cm.tgt) c.set(u, cm.x, cm.y, e); } else if (b === 1) c.set(u, null, null, e || cm.tgt); else c.set(u, bx9, by9, e || cm.tgt);
      const go = b > 1 || (b === 0 && bl > 3), o = u.cmd; if (!a) mem.set(u.id, (a = { t: 0, dx: 0, dy: 0 })); a.t = t; a.dx = b > 1 ? DX[b] : go ? bx / bl : kx * 0.7; a.dy = b > 1 ? DY[b] : go ? by / bl : ky * 0.7;
      if (u.cd <= 0.15 && o.tgt) for (let j = 0; j < k; j++) if (Z[j].id === o.tgt) { if (H(u.x - Z[j].x, u.y - Z[j].y) - u.r - Z[j].r <= R0) el[j] -= K.out[j]; break; } // 這一發會打掉多少，後面的人就知道不用再打他
    }
  }

  // 帶一組人：先決定用哪一招、照那一招下令，再讓每一隻看一步。c 就是招式收到的那個 c（多一個 told），TAC 是四招；P 只有練習場調數字的時候才給
  function think(c, kind, TAC, P) {
    const p = P || P0, L = c.L, Z = c.Z, run = (k, c2) => { if (k === 'dive' && p.yGo && !c2.mem.go && c.shells.some(q => L.some(u => H(q.tx - u.x, q.ty - u.y) < 75))) c2.mem.go = 1; (TAC[k].raw || TAC[k].think)(c2); }; let near = false; if (FOUR[kind]) { const n = L.length, k = Z.length, i0 = c.mem.shi < n ? c.mem.shi : 0; for (let i9 = 0; i9 < n && !near; i9++) { const i = i9 + i0 < n ? i9 + i0 : i9 + i0 - n, u = L[i], r = 230 + u.r; for (let j = 0; j < k; j++) { const z = Z[j], x = u.x - z.x, y = u.y - z.y, q = r + z.r; if (x * x + y * y < q * q) { near = true; c.mem.shi = i; break; } } } } /* 從上次靠近的那一隻開始找，通常一次就找到 */ if (!near) return run(kind, c); // 還沒靠近：照原本的招式就好
    const m = c.mem.sh || (c.mem.sh = { kT: -9 }), arty = Z.some(z => c.U[z.k].splash); if (m.odT == null || c.t - m.odT > 0.38) { m.odT = c.t; m.od = odds(c.U, L, Z); }
    const k = pick(c, kind, p, m, Z.some(z => kin(z.k, c.U) === 'art')), press = c.press || (k === 'front' && !c.told && m.od > p.aP); if (k === kind && press === c.press) run(k, c); else { if (m.subK !== k) { m.sub = {}; m.subK = k; } for (const u of L) u.cmd = null; run(k, { ...c, press, mem: m.sub }); for (const u of L) if (!u.cmd) c.set(u, null, null); }
    if (!c.hard) look(c, p, m, L.filter(u => u.cmd), Z, arty); // 玩家按了撤退就一直退，不自作主張
  }
  const SHARP = { P0, odds, think }; if (typeof module !== 'undefined') module.exports = SHARP; else root.SHARP = SHARP;
})(this);
