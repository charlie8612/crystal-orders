// 整座搬走（搬家，兵）：六個人跑去把他的塔或兵營整座扛起來，扛回你最近的礦，放下就是你的。扛在頭上的塔照樣開火，打追來的人。
// 你要決定的：搬哪一座（選牌時選地點）、有人守的時候等不等（他們會先躲在旁邊）、扛到一半要不要就地放下、回家後要不要再搬一座。
// 破法：追上去打扛的人。剩不到三個就扛不動，塔掉在原地、還是原主人的。同一座 30 秒內不能再搬。
(function (root) {
  const DECK = typeof module !== 'undefined' ? require('./index.js') : root.DECK, { R, B, DM, C, W, H, hyp, clamp } = DECK;
  const T = { men: 6, need: 3, lift: 2.6, dash: 1.25, again: 30, spd: { 6: 43, 5: 39, 4: 35, 3: 30 }, guard: 230, few: 2, shy: 230, stop: [170, 350], wait: 30, rest: 6 };
  const CELL = [[-15, -7], [0, -9], [15, -7], [-15, 9], [0, 11], [15, 9]], st = g => { const Z = DECK.st(g, 'moveout'); if (!Z.C) Object.assign(Z, { C: [null, null], next: [0, 0], moved: {}, got: [[], []] }); return Z; };
  const can = b => b.up && !B[b.k].base && b.k !== 'rack', nm = b => B[b.k].name;
  const mates = (g, o) => g.units.filter(u => u.o === o && u.k === 'moveout' && !u.dead);
  const watch = (g, o, b, r = T.guard) => g.units.filter(e => e.o !== o && e.k !== 'wrk' && e.k !== 'moveout' && !e.dead && !e.hide && !e.air && !e.lure && hyp(e.x - b.x, e.y - b.y) < r && R.sees(g, o, e.x, e.y)); // 看得到的守衛（被引開的不算）
  const baseOf = (g, o, q) => g.blds.filter(b => b.o === o && B[b.k].base && b.up && !b.dead).sort((a, b) => hyp(a.x - q.x, a.y - q.y) - hyp(b.x - q.x, b.y - q.y) || a.id - b.id)[0];
  const list = (g, o) => { // 看過的塔和兵營，好搬的在前面
    const Z = st(g), out = []; for (const b of g.p[o].ghosts.values()) { if (!can(b) || g.t - (Z.moved[b.id] ?? -99) < T.again) continue; const h = baseOf(g, o, b); if (!h) continue; const n = watch(g, o, b).length, age = g.t - (b.seen ?? 0), d = hyp(h.x - b.x, h.y - b.y) * 1.2, hq = [...g.p[o].ghosts.values()].some(z => B[z.k].base && hyp(z.x - b.x, z.y - b.y) < 200);
      out.push({ id: b.id, k: b.k, art: b.k === 'tur' || b.k === 'bar' ? b.k : B[b.k].deck ? 'c_' + b.k : undefined, x: b.x, y: b.y, n, name: nm(b), what: n ? `看到 ${n} 個人在守` : age < 20 ? '現在沒人守' : `${Math.round(age)} 秒前看過`, more: `扛回來約 ${Math.round(d / T.spd[6])} 秒`, w: n * 75 + d / 14 + Math.min(40, age / 3) + (hq ? 30 : 0) - (B[b.k].hit ? 25 : 0) }); }
    return out.sort((a, b) => a.w - b.w || a.id - b.id);
  };
  const free = (g, o, k, x, y, n, loose) => { // 離這裡最近、放得下的地方
    const d = B[k], a = Math.round(x / C - d.w / 2), b = Math.round(y / C - d.h / 2); for (let r = 0; r <= n; r++) { let best = null, bs = 1e9; for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; if (loose ? !open(g, d, a + i, b + j) : R.canPlace(g, o, k, a + i, b + j, true)) continue; const s = hyp(i, j); if (s < bs) { bs = s; best = [a + i, b + j]; } } if (best) return best; } return null;
  };
  const open = (g, d, cx, cy) => { for (let i = 0; i < d.w; i++) for (let j = 0; j < d.h; j++) { const x = cx + i, y = cy + j; if (x < 0 || y < 0 || x >= R.GX || y >= R.GY || g.block[y * R.GX + x]) return false; } return true; };
  const nest = (g, o, k, q) => { const h = baseOf(g, o, q); if (!h) return null; const dir = o ? -1 : 1; return free(g, o, k, h.x + dir * 72, h.y + (H / 2 - h.y) * 0.14 + (q.y > h.y ? 26 : -26), 9); }; // 扛回家放哪：最近的礦，靠外面那一側
  function lift(g, c, b) { // 離地：從地圖上拿起來，換人當主人
    const f = b.o; for (let i = 0; i < g.block.length; i++) if (g.block[i] === b.id) g.block[i] = 0; g.ver++; g.fields.clear(); for (const it of b.q) g.p[f].gold += it.cost; g.blds = g.blds.filter(z => z !== b); g.byId.delete(b.id); for (const p of g.p) p.ghosts.delete(b.id);
    b.q = []; b.qt = 0; b.tgt = null; b.o = c.o; c.b = b; c.st = 'haul'; c.t = g.t; c.hurry = 0; c.at = { k: 'moveout', o: c.o, id: b.id, x: b.x, y: b.y, r: 8, ang: b.ang, walk: 0, wp: null, wpT: 0 }; if (g.block[R.cellOf(b.x, b.y)]) R.unstick(g, c.at); c.to = nest(g, c.o, b.k, b);
    g.p[f].stats.lost += B[b.k].cost; g.p[c.o].stats.killValue += B[b.k].cost; g.p[c.o].stats.moved = (g.p[c.o].stats.moved || 0) + 1; DECK.say(g, f, 'lost', `${nm(b)}被他扛走了，追上去打扛的人`, b.x, b.y); DECK.say(g, c.o, 'good', `扛起來了，${nm(b)}正在回家`, b.x, b.y); R.fx(g, { k: 'ring', x: b.x, y: b.y, r: 46, o: c.o, life: 0.5 });
  }
  function put(g, Z, c, at, o) { // 放下：變成 o 的
    const b = c.b, n = R.addB(g, o, b.k, at[0], at[1], true); for (const k in b) if (!['id', 'o', 'k', 'cx', 'cy', 'x', 'y', 'w', 'h', 'r', 'q', 'qt', 'tgt', 'rally', 'ang'].includes(k)) n[k] = b[k]; Z.moved[n.id] = g.t; Z.drop = { x: n.x, y: n.y, t: g.t, o }; c.b = null; c.at = null; R.fx(g, { k: 'blast', x: n.x, y: n.y, r: 1, life: 0.1 }); return n;
  }
  function lose(g, Z, c) { // 扛的人不夠了：掉在原地，還給原主人
    const b = c.b, f = 1 - c.o, s = free(g, f, b.k, c.at.x, c.at.y, 9, true); if (s) { const n = put(g, Z, c, s, f); g.p[f].stats.lost -= B[n.k].cost; g.p[c.o].stats.killValue -= B[n.k].cost; DECK.say(g, f, 'good', `${nm(n)}搶回來了，掉在這裡`, n.x, n.y); DECK.say(g, c.o, 'warn', `扛的人不夠了，${nm(n)}又變回他的`, n.x, n.y); } c.b = null;
  }
  const spread = (b, i, n) => { const a = i * 6.283 / n + 0.4, x = DM.cos(a), y = DM.sin(a), m = Math.max(Math.abs(x), Math.abs(y)); return { x: b.x + x / m * (b.w * C / 2 + 7), y: b.y + y / m * (b.h * C / 2 + 7) }; }; // 圍著房子站一圈

  DECK.add({
    id: 'moveout', name: '整座搬走', type: 'unit', race: 'haul', cost: 180,
    line: '把他的塔或兵營扛回家，變你的', hint2: '看過他的塔或兵營之後，先派人去探路', beat: '追著打扛的人，剩兩個就扛不動', free: '選一座',
    unit: { n: T.men, cost: 30, hp: 52, spd: 56, range: 10, every: 1, hit: 0, supply: 1, r: 6, sight: 300, like: 'gun', bold: true, time: 5 },
    when(S) { const c = st(S.g).C[S.o]; if (c || S.P.plans.some(q => q.card === this.cid && !q.end) || mates(S.g, S.o).length) return 0; const l = list(S.g, S.o); return !l.length ? 0 : S.danger ? 0.5 : l[0].n < T.few ? 1.7 : 1; },
    ok(S) { return this.when(S) > 0; },
    want(S) { const q = list(S.g, S.o)[0]; return !q ? 0 : (q.n < T.few ? 3.2 : S.p.pocket && S.p.pocket.id === 'doorbell' ? 2.9 : 1.6) - (S.danger ? 1.6 : 0) - (S.army.length < 4 ? 0.8 : 0); },
    pins: S => list(S.g, S.o).slice(0, 3).map((q, i) => ({ ...q, no: i + 1 })),
    place: (S, pt) => (list(S.g, S.o).some(q => hyp(q.x - pt.x, q.y - pt.y) < 90) ? null : '要點他的塔或兵營'),
    buy(S, at) {
      const { g, o, P } = S, l = list(g, o), q = at && at.id ? l.find(z => z.id === at.id) || l[0] : at && at.x != null ? l.slice().sort((a, b) => hyp(a.x - at.x, a.y - at.y) - hyp(b.x - at.x, b.y - at.y))[0] : l[0]; if (!q) return '沒看到可以搬的'; P.stance = 'def';
      const e = P.play(this.cid, 1, null, { list: [...(P.count('bar') ? [] : [['build', 'bar', 1]]), ['units', 'moveout', T.men]], pay: 180, name: `搬他的${q.name}` }); if (!e) st(g).next[o] = q.id; return e;
    },
    pace: (g, u) => (u.k === 'moveout' && u.run ? T.dash : 1), // 守的人一走開就用跑的
    act: () => true, // 走路、扛東西都在 step 裡一起算
    step(g, dt) {
      const Z = st(g); for (const o of [0, 1]) {
        const L = mates(g, o); let c = Z.C[o]; if (!L.length) { if (c && c.b) lose(g, Z, c); Z.C[o] = null; continue; } if (!c) c = Z.C[o] = { o, st: 'go', id: Z.next[o], t: g.t };
        for (const u of L) { u.run = c.run && c.st === 'go'; u.tour = true; u.sq = 'moving'; u.mic = null; u.tgt = null; u.lure = null; u.ord = { t: 'idle' }; } // 不歸副官管，也不算進各隊人數
        const m = { x: L.reduce((s, u) => s + u.x, 0) / L.length, y: L.reduce((s, u) => s + u.y, 0) / L.length }, sneak = o + 1, home = baseOf(g, o, m) || g.p[o].home, hurt = L.some(u => g.t - (u.hurtT ?? -99) < 0.6);
        if (L.length < T.need && c.st !== 'flee') { if (c.b) lose(g, Z, c); c.st = 'flee'; DECK.say(g, o, 'warn', '搬的人剩太少，收工了', m.x, m.y); }
        if (c.st === 'flee') { for (const u of L) { R.moveTo(g, u, home.x, home.y + 50, dt, 0, sneak); if (hyp(u.x - home.x, u.y - home.y) < 90) DECK.leave(g, u); } continue; }
        if (c.st === 'idle' || c.st === 'back') { // 在家休息，等你叫他們再去
          const x = home.x + (o ? 1 : -1) * 6, y = home.y + (home.y > H / 2 ? -58 : 58); let far = 0; L.forEach((u, i) => { const a = x + (i % 3 - 1) * 17, b = y + (i > 2 ? 17 : 0); if (hyp(u.x - a, u.y - b) > 14) { R.moveTo(g, u, a, b, dt, 0, c.st === 'back' ? sneak : 0); far++; } if (g.t - (u.hurtT ?? -99) > 4) u.hp = Math.min(u.max, u.hp + T.rest * dt); }); if (far < 2) c.st = 'idle'; continue; }
        if (c.st === 'haul') { haul(g, Z, c, L, dt); continue; }
        const q = g.p[o].ghosts.get(c.id), b = g.byId.get(c.id); if (!q || !can(q) || (b && b.dead)) { const n = list(g, o).filter(z => hyp(z.x - m.x, z.y - m.y) < 420)[0]; if (n) { c.id = n.id; c.st = 'go'; } else { c.st = 'back'; DECK.say(g, o, 'warn', '那座已經不在了，先回家', m.x, m.y); } continue; }
        const d = hyp(m.x - q.x, m.y - q.y), G = watch(g, o, q), mine = DECK.men(g, o, q.x, q.y, 300).filter(u => u.k !== 'moveout').length, held = G.length >= T.few && G.length > mine && !c.force;
        if (c.st === 'wait') { // 有人守：躲在旁邊等他們走開，或等你下令直接衝
          c.n = G.length; c.clear = held ? 0 : (c.clear || 0) + dt; if (c.clear > 0.3) { c.st = 'go'; c.run = true; DECK.say(g, o, 'good', c.force ? '直接衝了' : '守的人走了，上', q.x, q.y); continue; } if (hurt || g.t - c.wt > T.wait || g.units.some(e => e.o !== o && e.k !== 'wrk' && !e.dead && !e.hide && hyp(e.x - m.x, e.y - m.y) < 120)) { c.st = 'back'; DECK.say(g, o, 'warn', hurt ? '被發現了，先回家' : '一直有人守，先回家', m.x, m.y); } continue; }
        if (c.st === 'go') {
          if (!c.force && d > 300) { const N = g.units.filter(e => e.o !== o && e.k !== 'wrk' && e.k !== 'moveout' && !e.dead && !e.hide && !e.air && !e.lure && hyp(e.x - m.x, e.y - m.y) < T.shy && R.sees(g, o, e.x, e.y)); if (N.length) { const x = N.reduce((s, e) => s + e.x, 0) / N.length, y = N.reduce((s, e) => s + e.y, 0) / N.length, l = hyp(m.x - x, m.y - y) || 1, z = R.freeNear(g, clamp(m.x + (m.x - x) / l * 130, 20, W - 20), clamp(m.y + (m.y - y) / l * 130, 20, H - 20)); c.shy = { x: z.x, y: z.y, t: g.t + 0.8 }; } } // 路上看到人就先讓開
          if (c.shy && c.shy.t > g.t && !c.force) { c.off = (c.off || 0) + dt; if (c.off > 14) { c.st = 'back'; c.off = 0; DECK.say(g, o, 'warn', '路上都是他的人，先回家', m.x, m.y); continue; } L.forEach((u, i) => { u.run = true; R.moveTo(g, u, c.shy.x + (i % 3 - 1) * 14, c.shy.y + (i > 2 ? 14 : 0), dt); }); continue; }
          if (held && d > T.stop[0] && d < T.stop[1]) { c.st = 'wait'; c.wt = g.t; c.clear = 0; c.n = G.length; DECK.say(g, o, 'warn', `有 ${G.length} 個人守著，先躲在旁邊`, m.x, m.y); continue; }
          let at = 0; c.hug = b && L.filter(u => R.gap(u, b) < 26).length >= Math.max(T.need, L.length - 1) ? (c.hug || 0) + dt : 0; /* 擠在旁邊站不進去：也算到了 */ L.forEach((u, i) => { const e = spread(q, i, L.length), near = b && R.gap(u, b) < 12; if (near && hyp(e.x - u.x, e.y - u.y) < 16) { at++; return; } if (near) { u.wt = (u.wt || 0) + dt; if (u.wt > 0.9) { at++; return; } } R.moveTo(g, u, b ? e.x : q.x, b ? e.y : q.y, dt, b ? b.id : 0, d > 260 ? sneak : 0); });
          if (b && (at >= Math.max(T.need, L.length - 1) || c.hug > 2.5)) { c.hug = 0; c.st = 'lift'; c.v = 0; for (const u of L) u.wt = 0; const f = g.p[1 - o]; f.alert = { t: g.t, x: b.x, y: b.y }; DECK.say(g, 1 - o, 'alarm', `他要把${nm(b)}搬走！`, b.x, b.y); } continue; }
        if (c.st === 'lift') { if (!b) { c.st = 'back'; continue; } b.cd = Math.max(b.cd, 0.3); g.p[1 - o].alert = { t: g.t, x: b.x, y: b.y }; L.forEach(u => R.turn(u, DM.atan2(b.y - u.y, b.x - u.x), dt)); c.v += dt / T.lift * (L.length > 4 ? 1 : 0.7); if (c.v >= 1) lift(g, c, b); } // 手扶上去的時候塔就打不出來了
      }
    },
    hots: { mv_go: { slot: 2 }, mv_drop: { slot: 2, nope: '這裡放不下' }, mv_again: { slot: 2, nope: '現在沒有好搬的' } },
    acts(S) { // 上排（免費）：直接衝、就地放下、再搬一座
      const { g, o } = S, Z = st(g), c = Z.C[o]; if (!c) return null; const L = mates(g, o); if (c.st === 'wait') { const q = g.p[o].ghosts.get(c.id), far = q ? watch(g, o, q, 480).length - c.n : 0; return [{ id: 'mv_go', w: c.n < 3 && far < 2 ? 3 : 2.4, name: '直接衝進去搬', line: `${c.n} 個人守著${far > 0 ? `，旁邊還有 ${far} 個` : c.n < 3 ? '，拼拼看' : '，會挨打'}`, who: () => mates(g, o), can: () => c.st === 'wait', run: () => { c.force = true; return null; } }]; }
      if (c.st === 'haul' && c.b && g.t - c.t > 1) { const risk = L.length <= 4 && L.some(u => g.t - (u.hurtT ?? -99) < 1.5), war = B[c.b.k].hit && DECK.men(g, o, c.at.x, c.at.y, 260).some(u => u.k !== 'moveout' && u.tgt); return [{ id: 'mv_drop', w: risk ? 4.5 : war ? 4.1 : 3, name: '就地放下', line: risk ? '快扛不動了，放下就是你的' : `${nm(c.b)}就蓋在這裡，不扛回家`, who: () => mates(g, o), can: () => c.st === 'haul' && !!c.b && !!free(g, o, c.b.k, c.at.x, c.at.y, 4), run: () => { const s = c.b && free(g, o, c.b.k, c.at.x, c.at.y, 4); if (!s) return '這裡放不下'; done(g, Z, c, s, true); return null; } }]; }
      if (c.st === 'idle' && L.length >= T.need) { const q = list(g, o)[0]; if (q) return [{ id: 'mv_again', w: q.n < T.few ? (S.danger ? 3 : 4.1) : 2.6, name: `再搬${q.name}`, who: () => mates(g, o), line: `\uE002 個人去，${q.what}`, can: () => c.st === 'idle' && g.p[o].ghosts.has(q.id), run: () => { c.id = q.id; c.st = 'go'; c.force = c.run = false; c.off = 0; return null; } }]; } return null;
    },
    team(g) { const c = st(g).C[0], L = c ? mates(g, 0) : []; return L.length ? { n: L.length, x: c.at ? c.at.x : L.reduce((s, u) => s + u.x, 0) / L.length, y: c.at ? c.at.y : L.reduce((s, u) => s + u.y, 0) / L.length, fight: c.st === 'wait' || c.st === 'lift' || L.some(u => g.t - (u.hurtT ?? -99) < 1.5) } : null; },
    icon(c, T2) { for (const [x, y] of [[-30, 34], [0, 38], [30, 34]]) T2.big(c, x, y, 0.95, () => guy(c, T2, 0, x, 1, 1)); c.save(); c.translate(0, -12); c.rotate(-0.08); c.scale(2.1, 2.1); T2.A.bld(c, 'tur', 1, 37, 37, { ang: -0.6 }); face(c, T2, 7, 1); c.restore(); },
    unit2(T2, u) { const c = DECK.st(T2.g, 'moveout').C, q = c && c[u.o], up = q && (q.st === 'haul' || q.st === 'lift') ? 1 : 0; T2.body(u, 0.78, k => guy(k, T2, u.o, u.mv ? u.walk : 0, up, up ? 1 : Math.cos(T2.VA(u.ang)) < 0 ? -1 : 1)); },
    tall(T2, g, L) { // 扛在頭上的房子：一蹦一蹦，還會東張西望
      const Z = g.dk.by.moveout; if (!Z || !Z.C) return; for (const q of Z.C) if (q && q.b && T2.see(q.at.x, q.at.y)) { const b = q.b, [x, y] = T2.V(q.at.x, q.at.y); L.push({ y: y + 24, f() { const c = T2.c, us = T2.us, w = b.w * C - 3, h = b.h * C - 3, k = q.at.walk, hop = T2.still || !q.at.mv ? 0 : Math.abs(Math.sin(k * 0.22)) * 5 * us, tilt = T2.still ? 0 : Math.sin(k * 0.22) * 0.07; c.save(); c.translate(x, y - 15 * us - hop); c.rotate(tilt); if (B[b.k].deck && B[b.k].deck.bld2) { c.translate(-x, -y); const X = b.x, Y = b.y; b.x = q.at.x; b.y = q.at.y; B[b.k].deck.bld2(T2, b, true); b.x = X; b.y = Y; } else { T2.A.bld(c, b.k, b.o, w, h, { time: T2.t, ang: T2.VA(b.ang || 0), shot: b.shot || 0 }); face(c, T2, h * 0.24, q.at.mv ? 1 : 0); if (b.shot > 0) { c.save(); c.translate(0, -5); c.rotate(T2.VA(b.ang || 0)); T2.A.poly(c, '#fff3b0', 18, -7, 40, 0, 18, 7, 24, 0); T2.A.el(c, 22, 0, 7, 7, '#ffd84a'); c.restore(); } if (b.hp < b.max) T2.bar(0, -h / 2 - 12, w * 0.8, b.hp / b.max, T2.hpCol(b.hp / b.max), 4); } c.restore(); } }); } },
    top(T2, g) {
      const Z = g.dk.by.moveout; if (!Z || !Z.C) return; const c = T2.c, us = T2.us; Z.C.forEach((q, o) => { if (!q) return; const L = mates(g, o); if (!L.length) return; const n = L.length;
        if (q.st === 'lift') { const b = g.byId.get(q.id); if (!b || !T2.see(b.x, b.y)) return; const [x, y] = T2.V(b.x, b.y); T2.ring(x, y - b.h * C / 2 - 24, 15 * us, q.v, o ? '#ff6a5a' : '#ffd36b', String(Math.max(1, Math.ceil((1 - q.v) * T.lift)))); T2.plate(o ? `他要搬走你的${nm(b)}！` : '嘿咻！一、二、三', x, y + b.h * C / 2 + 22 * us, 13 * us, o ? '#ffb0a0' : '#ffd36b'); }
        else if (q.st === 'haul' && T2.see(q.at.x, q.at.y)) { const [x, y] = T2.V(q.at.x, q.at.y); T2.plate(o ? `打扛的人！剩 ${n} 個` : `扛回家，還有 ${n} 個人`, x, y + 26 * us, 13 * us, o ? '#ffb0a0' : n < 5 ? '#ff9a7a' : '#ffd36b'); }
        else if (q.st === 'wait' && !o) { const [x, y] = T2.V(L[0].x, L[0].y); T2.plate(`等守的人走開（${q.n} 個）`, x, y + 16 * us, 12 * us, '#ffd36b'); } });
      const d = Z.drop; if (d && g.t - d.t < 0.6 && T2.see(d.x, d.y)) { const s = (g.t - d.t) / 0.6, [x, y] = T2.V(d.x, d.y); c.save(); c.globalAlpha = 1 - s; for (let i = 0; i < 12; i++) { const a = i * 0.524, r = (26 + 34 * s) * us; T2.A.el(c, x + Math.cos(a) * r, y + 12 + Math.sin(a) * r * 0.6, 8 * us * (1 - s * 0.6), 6 * us * (1 - s * 0.6), '#d9c3a4'); } c.restore(); T2.text(d.o ? '他的了' : '是你的了', x, y - 40 * us - s * 14, 17 * us, d.o ? '#ffb0a0' : '#c9f07a', '#1e111e'); }
    },
  });
  function haul(g, Z, c, L, dt) {
    const a = c.at, b = c.b, d = B[b.k]; if (!c.to || g.t - (c.tt ?? -9) > 2) { c.tt = g.t; const s = c.to; if (!s || R.canPlace(g, c.o, b.k, s[0], s[1], true)) c.to = nest(g, c.o, b.k, a); } a.mv = false;
    if (c.to) { const x = (c.to[0] + d.w / 2) * C, y = (c.to[1] + d.h / 2) * C; R.moveTo(g, a, x, y, dt, 0, hyp(x - a.x, y - a.y) > 300 ? c.o + 1 : 0, T.spd[Math.min(6, L.length)]); if (hyp(x - a.x, y - a.y) < 14) { if (!R.canPlace(g, c.o, b.k, c.to[0], c.to[1], true)) { done(g, Z, c, c.to, false); return; } c.to = null; } }
    b.x = a.x; b.y = a.y; const f = b.w / 2; L.forEach((u, i) => { const s = CELL[i], x = a.x + s[0] * f, y = a.y + s[1] * f, k = Math.min(1, dt * 9); let nx = u.x + (x - u.x) * k, ny = u.y + (y - u.y) * k; if (g.block[R.cellOf(nx, ny)]) { nx = u.x + (a.x - u.x) * k; ny = u.y + (a.y - u.y) * k; } if (!g.block[R.cellOf(nx, ny)]) { u.x = nx; u.y = ny; } u.mv = a.mv; u.walk = a.walk + i * 7; u.ang = a.ang; });
    b.shot = Math.max(0, (b.shot || 0) - dt); b.cd -= dt; if (d.hit) { const r = d.range * (b.far || 1) * (b.big ? R.D.race.grow.far[b.big] : 1); if ((b.acq = (b.acq || 0) - dt) <= 0) { b.acq = 0.25; const e = R.acquire(g, b, r); b.tgt = e ? e.id : null; } const e = b.tgt && g.byId.get(b.tgt); if (e && !e.dead && R.gap(b, e) <= r) { b.ang = DM.atan2(e.y - b.y, e.x - b.x); if (b.cd <= 0) R.fire(g, b, e); } } // 扛在頭上的塔照樣開火
  }
  function done(g, Z, c, s, here) { const k = c.b.k, n = put(g, Z, c, s, c.o); c.st = here ? 'back' : 'idle'; c.force = false; Z.got[c.o].push({ t: g.t, k, v: B[k].cost }); g.p[c.o].stats.got = (g.p[c.o].stats.got || 0) + 1; DECK.say(g, c.o, 'good', here ? `${nm(n)}放在這裡，現在是你的` : `${nm(n)}到家了，現在是你的`, n.x, n.y); }
  function face(c, T2, y, o) { const { A } = T2, dk = '#241522'; for (const s of [-1, 1]) { A.el(c, s * 6, y, 4, 4.6, dk); A.el(c, s * 6, y, 3, 3.6, '#fff'); A.el(c, s * 6 + (T2.still ? 0 : Math.sin(T2.t * 5) * 1.2), y, 1.4, 1.7, dk); } A.el(c, 0, y + 7, o ? 2.6 : 3.2, o ? 3 : 1.2, dk); } // 房子的臉：被扛著跑，嚇一跳
  function guy(c, T2, o, walk, up, f = 1) { // 搬家工人：頭上綁白毛巾、條紋衫、短褲
    const { A } = T2, m = A.TEAM[o].m, dk = '#241522', sk = '#f0b184', s = Math.sin(walk * 0.5) * 3.4; c.save(); c.scale(f, 1); A.box(c, -6, 5 + s, 5, 10 - s, dk, 2); A.box(c, 1, 5 - s, 5, 10 + s, dk, 2); A.box(c, -5, 6 + s, 3, 6 - s, sk, 1); A.box(c, 2, 6 - s, 3, 6 + s, sk, 1);
    for (const a of [-1, 1]) { const x1 = a * (up ? 9 : 11), y1 = up ? -21 : 3 + a * s * 0.6; A.line(c, dk, 5.6, a * 7, -4, x1, y1); A.line(c, sk, 3.4, a * 7, -4, x1, y1); A.el(c, x1, y1, 2.8, 2.8, '#fff'); }
    A.box(c, -8.4, -8, 16.8, 15, dk, 5); A.box(c, -7, -6.6, 14, 12.2, m, 4); A.box(c, -7, -4, 14, 2.4, '#ffffffcc', 0); A.box(c, -7, 0.4, 14, 2.4, '#ffffffcc', 0); A.el(c, 0, -13, 7, 7, dk); A.el(c, 0, -13, 5.6, 5.6, sk); A.box(c, -6.6, -18.4, 13.2, 4.6, '#fff', 2); A.box(c, 5, -17, 5, 3, '#fff', 1); A.el(c, -2, -11.6, 1, 1.3, dk); A.el(c, 2.4, -11.6, 1, 1.3, dk); c.restore();
  }
  DECK.moveout = { list, st, mates, watch, T }; // 按門鈴、退貨會來問
})(this);
