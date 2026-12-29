// 關燈（共用，魔法）：整張地圖暗 T.sec 秒，兩邊的兵都看不遠、打不遠；只有塔和基地旁邊有燈，燈照得到的地方跟平常一樣。
// 丟的時候點一個地方：你的兵摸黑走過去（走快一點、路上不開槍）。點前面＝趁黑往前走，點後面＝趁黑撤退。
// 摸到面前，他和旁邊那一堆人會嚇一跳，愣 T.boo 秒（一次關燈每個人只嚇一次），你的人馬上動手。燈下的人看得到你走過來，不會被嚇到。
// 破法：站在塔或基地旁邊等它過（上排「退到燈下」）。跟木頭人搭：暗的時候沒人看得到牠，牠就會動。
(function (root) {
  const DECK = typeof module !== 'undefined' ? require('./index.js') : root.DECK, { R, U, B, W, H, DM, hyp, clamp } = DECK;
  const T = { cost: 130, sec: 15, dim: 0.53, range: 62, lamp: 155, pace: 1.35, near: 170, touch: 56, boo: 3, wide: 90, fade: 0.7 };
  const st = g => DECK.st(g, 'lights'), on = g => !!g.dim, mid = L => ({ x: L.reduce((s, u) => s + u.x, 0) / L.length, y: L.reduce((s, u) => s + u.y, 0) / L.length });
  const lampB = b => b.up && !b.dead && (B[b.k].base || !!B[b.k].hit), lamps = (g, o) => { const Z = st(g); if (Z.lt !== g.tick) { Z.lt = g.tick; Z.lp = [[], []]; for (const b of g.blds) if (lampB(b)) Z.lp[b.o].push(b); } return Z.lp[o]; }, lit = (g, o, x, y) => lamps(g, o).some(b => hyp(b.x - x, b.y - y) < T.lamp); // 這裡有沒有 o 這一邊的燈
  const fit = u => !u.dead && u.k !== 'wrk' && !u.air && !u.hide && !u.fly && !u.held && !u.raw && !u.card && !u.tour && !u.sit && !u.pack, out = P => P.out().filter(u => fit(u) && u.on !== false), home = P => P.team('def').filter(u => fit(u) && !u.post);
  const mine = (g, o) => g.units.filter(u => u.o === o && u.card === 'lights' && !u.dead), stuck = (g, o) => { const q = DECK.doll && DECK.doll.st(g).L[o]; return q && q.down && q.n > 1 ? q : null; }; // stuck：我的木頭人正被看住
  DECK.dark = on; DECK.lit = lit;
  DECK.add({
    id: 'lights', name: '關燈', type: 'spell', race: null, cost: T.cost, radius: 60,
    line: S => (S && stuck(S.g, S.o) ? `暗 15 秒，誰都看不到${DECK.all.doll.name}` : '暗 15 秒，看不遠也打不遠'), beat: '站到塔或基地旁邊，有燈的地方照常', ask: '點一個地方：全隊摸黑走過去',
    when: S => (on(S.g) || S.T < 60 ? 0 : S.P.fight() != null ? 1.4 : S.P.out().length > 3 || stuck(S.g, S.o) ? 1.3 : 0.4),
    want(S) { const f = S.P.fight(), n = S.P.out().length; return 1.3 + (stuck(S.g, S.o) ? 1.9 : 0) + (f != null && f < 0.7 ? 1.5 : 0) + (f == null && n > 5 ? 1 : 0); },
    place: (S, pt) => (pt.x < 10 || pt.y < 10 || pt.x > W - 10 || pt.y > H - 10 ? '點到地圖外面了' : on(S.g) ? '現在就是暗的' : null),
    cast(S, x, y) {
      const { g, o, P } = S, Z = st(g), q = { o, t: g.t, end: g.t + T.sec, x, y, way: null, n: 0 }; Z.q = q; g.dim = T.dim; g.visT = 0; for (const u of g.units) if (u.k !== 'wrk') { u.tgt = null; u.acq = 0.05; } for (const b of g.blds) b.tgt = null; if (P) { const e = walk(g, P, q, x, y); void e; }
      const s = g.p[o].stats; s.dark = (s.dark || 0) + 1; DECK.say(g, o, 'info', q.n ? `關燈了，${q.n} 個摸黑${q.way === 'back' ? '往回走' : '往前走'}` : '關燈了', x, y); DECK.say(g, 1 - o, 'alarm', `他把燈關了，${T.sec} 秒後才亮`, P ? P.away.x : x, P ? P.away.y : y); return null;
    },
    pace: (g, u) => (g.dim && u.k !== 'wrk' && st(g).q && st(g).q.o === u.o ? T.pace : 1), // 丟的人自己知道要關燈，走得比較快
    drive(g, u, dt) { // 摸黑走：不開槍；附近有人就往他身上摸，摸到面前嚇他一跳、開打；走到了沒人就聽副官的
      const q = st(g).q; if (!q || !g.dim || !u.lt || g.t - (u.hurtT ?? -99) < 0.3) { free(u); return false; } u.tgt = null; u.mic = null; const m = U[u.k].range < 30; if (g.tick % 5 === u.id % 5 || u.see === undefined) { let b = null, bd = T.near; for (const e of g.units) if (e.o !== u.o && e.k !== 'wrk' && !e.dead && !e.hide && !e.air) { const d = hyp(e.x - u.x, e.y - u.y); if (d < bd) { bd = d; b = e; } } u.see = b ? b.id : 0; }
      const e = u.see && g.byId.get(u.see); if (e && !e.dead) { const L = lit(g, e.o, e.x, e.y), d = R.gap(u, e); if (L ? d < U[u.k].range : d < (m ? 20 : T.touch)) { if (!L) startle(g, q, e); free(u); u.tgt = e.id; return false; } R.moveTo(g, u, e.x, e.y, dt); return true; } if (hyp(u.lt.x - u.x, u.lt.y - u.y) < 8) { if (g.t - q.t > 1) free(u); return true; } R.moveTo(g, u, u.lt.x, u.lt.y, dt); return true;
    },
    step(g, dt, Z) { const q = Z.q; if (!q || !g.dim) return; void dt; if (g.t >= q.end) { g.dim = 0; g.visT = 0; q.off = g.t; for (const u of g.units) if (u.card === 'lights') free(u); for (const o of [0, 1]) DECK.say(g, o, 'info', '燈亮了', q.x, q.y); } },
    aim(g, a, e, s) { return !g.dim || R.gap(a, e) <= T.range || lit(g, a.o, e.x, e.y) || (e.boo && g.t - e.boo < T.boo) ? s : Infinity; }, // 暗的時候只打得到面前的；走進我的燈下就看得到
    aim2(S) { // 電腦什麼時候關：打輸了要跑；木頭人被看住；大隊快到他家、他有人在等
      const { g, o, P } = S; if (on(g)) return null; const O = out(P), f = P.fight(), dir = o ? -1 : 1, near1 = (L, p) => L.slice().sort((a, b) => hyp(a.x - p.x, a.y - p.y) - hyp(b.x - p.x, b.y - p.y))[0], to = q => ({ x: Math.round(q.x), y: Math.round(q.y) });
      if (O.length > 2 && f != null && f < 0.6) { const h = near1(P.bases(), mid(O)) || P.home; return to(R.freeNear(g, h.x + dir * 90, h.y)); } const k = stuck(g, o); if (k && k.end - g.t > 16) return to(O.length ? mid(O) : P.front());
      if (O.length > 5 && f == null) { const m = mid(O), G = [...S.p.ghosts.values()].filter(b => B[b.k].base), b = near1(G.length ? G : [P.away], m), d = hyp(b.x - m.x, b.y - m.y), E = S.foes.filter(e => hyp(e.x - m.x, e.y - m.y) < 460 && hyp(e.x - m.x, e.y - m.y) > 130); const lampN = c => Math.min(...S.p.ghosts.size ? [...S.p.ghosts.values()].filter(b => B[b.k].base || B[b.k].hit).map(b => hyp(b.x - c.x, b.y - c.y)) : [999]); if (E.length > 3 && d > 260 && lampN(mid(E)) > 340 && DECK.sum(O) > DECK.sum(E) * 0.7) { const c = mid(E); return to(R.freeNear(g, c.x, c.y)); } } return null;
    },
    late(S) { const O = out(S.P), G = [...S.p.ghosts.values()].filter(b => B[b.k].base); if (O.length < 4 || !G.length) return null; const m = mid(O), b = G.sort((a, b) => hyp(a.x - m.x, a.y - m.y) - hyp(b.x - m.x, b.y - m.y))[0]; return hyp(b.x - m.x, b.y - m.y) < 900 ? { x: Math.round(b.x - (S.o ? -1 : 1) * 70), y: Math.round(b.y) } : null; },
    hots: { lt_go: { slot: 2, nope: '沒有兵可以走' }, lt_back: { slot: 0, nope: '沒有兵可以走' }, lt_lamp: { slot: 0, nope: '附近沒有燈' } },
    acts(S) {
      const { g, o, P } = S, q = st(g).q; if (!q || !g.dim) return null; const left = q.end - g.t, l = []; if (left < 1.2) return null;
      if (q.o === o) {
        const V = S.foes.filter(e => e.k !== 'wrk' && P.out().some(u => hyp(u.x - e.x, u.y - e.y) < 260)), a = DECK.sum(P.out()), b = DECK.sum(V);
        if (q.way !== 'back' && P.out().length > 2) l.push({ id: 'lt_back', w: V.length && a < b * 0.8 ? 4.6 : 2.6, name: '趁黑撤退', who: () => P.out(), line: '\uE002 個往回走，他看不到', can: () => !!g.dim, run: () => { for (const u of mine(g, o)) free(u); const O = P.out(); if (!O.length) return '沒有兵可以走'; q.way = 'back'; P.pull('atk'); return null; } });
        else if (q.way !== 'go' && left > 6) { const O = out(P), M = O.length > (P.me ? 0 : 2) ? O : home(P), G = [...S.p.ghosts.values()].filter(b => B[b.k].base), m = M.length > 3 ? mid(M) : null, b = m && (G.length ? G : [P.away]).slice().sort((x, y) => hyp(x.x - m.x, x.y - m.y) - hyp(y.x - m.x, y.y - m.y))[0]; if (b && hyp(b.x - m.x, b.y - m.y) < left * 62 + 200) l.push({ id: 'lt_go', w: S.danger ? 2 : DECK.sum(M) > S.kn * 0.8 ? 4.2 : 2.6, name: '趁黑往前走', who: () => { const O9 = out(P); return O9.length ? O9 : DECK.join(DECK.goes(P), home(P)); }, line: '\uE002 個摸到他家門口', can: () => !!g.dim, run: () => walk(g, P, q, b.x - (o ? -1 : 1) * 60, b.y, true) }); }
      } else { const L = shy(S); if (L.length > 2) { const E = S.foes.length ? S.kn : S.kn * 0.9, v = DECK.sum(L); l.push({ id: 'lt_lamp', w: v < E * 1.3 ? 4.4 : 3, name: '退到燈下', who: () => shy(S), line: '\uE002 個站到塔和基地旁邊', can: () => !!g.dim, run: M => { for (const u of M) { const b = lamp1(g, o, u); u.tgt = null; DECK.dodge(g, u, b.x + (u.x - b.x) / (hyp(u.x - b.x, u.y - b.y) || 1) * 62, b.y + (u.y - b.y) / (hyp(u.x - b.x, u.y - b.y) || 1) * 62, Math.max(0.5, q.end - g.t)); } return null; } }); } }
      return l.length ? l : null;
    },
    icon(c, T2) { const { A } = T2, dk = '#241522'; A.el(c, 0, 0, 66, 66, '#2a2350'); A.line(c, dk, 11, 0, -66, 0, -30); A.poly(c, dk, -36, 6, -17, -34, 17, -34, 36, 6); A.poly(c, '#6a5fa8', -28, 1, -13, -28, 13, -28, 28, 1); A.el(c, 0, 8, 14, 13, dk); A.el(c, 0, 8, 9.5, 8.8, '#8f88b8'); A.line(c, '#ffe45c', 5, 24, 4, 24, 30); A.el(c, 24, 36, 7, 7, dk); A.el(c, 24, 36, 4.6, 4.6, '#ffe45c'); for (const x of [-20, 2]) { A.el(c, x, 40, 8, 8.6, dk); A.el(c, x, 40, 6, 6.6, '#fff'); A.el(c, x + 1.6, 40.4, 2.6, 3, dk); } }, // 熄掉的吊燈，黑暗裡一雙眼睛
    top(T2, g) {
      const Z = g.dk.by.lights, q = Z && Z.q; if (!q) return; const c = T2.c, us = T2.us, a = g.dim ? Math.min(1, (g.t - q.t) / T.fade) : q.off != null ? Math.max(0, 1 - (g.t - q.off) / T.fade) : 0; if (a > 0) night(T2, g, a);
      if (g.dim) { const L = mine(g, 0); if (q.o === 0 && L.length) { const m = mid(L), [x, y] = T2.V(m.x, m.y); T2.ring(x, y - 62 * us, 13 * us, (q.end - g.t) / T.sec, '#ffe45c', String(Math.ceil(q.end - g.t))); if (g.t - q.t < 3.5) T2.plate('摸黑前進', x, y - 88 * us, 13 * us, '#ffe9b0'); } }
      for (const u of g.units) if (u.boo && g.t - u.boo < 1.4 && !u.dead && (u.o === 0 || T2.see(u.x, u.y))) { const [x, y] = T2.V(u.x, u.y); T2.text('！', x, y - 34 * us, 26 * us, '#ffe45c', '#1e111e'); } // 嚇一跳
    },
  });
  function free(u) { if (u.card === 'lights') u.card = null; u.lt = null; u.see = undefined; u.wp = null; u.acq = 0; }
  function startle(g, q, e0) { const p = g.p[q.o], s = p.stats; (p.scans = p.scans || []).push({ x: e0.x, y: e0.y, r: T.wide + 30, until: g.t + T.boo }); /* 嚇到大叫：看得到他們在哪 */ for (const e of g.units) { if (e.o === q.o || e.k === 'wrk' || e.dead || e.air || e.hide || e.booD === q.t || U[e.k].heavy || hyp(e.x - e0.x, e.y - e0.y) > T.wide || lit(g, e.o, e.x, e.y)) continue; e.booD = q.t; e.boo = g.t; DECK.stun(g, e, T.boo); s.boo = (s.boo || 0) + 1; } } // 他旁邊那一堆都會嚇到；大隻的嚇不倒
  function lamp1(g, o, u) { return lamps(g, o).slice().sort((a, b) => hyp(a.x - u.x, a.y - u.y) - hyp(b.x - u.x, b.y - u.y))[0]; }
  function shy(S) { const { g, o } = S; return S.army.filter(u => fit(u) && !u.dodge && !lit(g, o, u.x, u.y) && !DECK.busy(g, u)).filter(u => { const b = lamp1(g, o, u); return b && hyp(b.x - u.x, b.y - u.y) < 480; }); } // 不在燈下、走得到燈下的人
  function walk(g, P, q, x, y, go) { // 摸黑走過去。外面有主力就動主力；沒有的話，點得夠遠才動家裡的兵
    const o = P.o, O = out(P), far = !P.bases().some(b => hyp(b.x - x, b.y - y) < 380), M = O.length ? O : far || go ? home(P) : []; if (M.length < (O.length ? 1 : 3)) return '沒有兵可以走'; const m = mid(M), dh = p => hyp(p.x - P.home.x, p.y - P.home.y);
    if (O.length && !go && dh({ x, y }) < dh(m) - 80) { q.way = 'back'; q.n = O.length; P.pull('atk'); P.regroup({ x, y }); return null; } if (!O.length) P.march(null, { x, y }, 0, false, 'push'); q.way = 'go'; q.n = M.length; q.x = x; q.y = y; const c = R.freeNear(g, clamp(x, 14, W - 14), clamp(y, 14, H - 14));
    M.sort((a, b) => hyp(a.x - c.x, a.y - c.y) - hyp(b.x - c.x, b.y - c.y) || a.id - b.id).forEach((u, i) => { const r = 15 * Math.sqrt(i), a = i * 2.39996, p = R.freeNear(g, clamp(c.x + DM.cos(a) * r, 14, W - 14), clamp(c.y + DM.sin(a) * r, 14, H - 14)); u.card = 'lights'; u.lt = { x: p.x, y: p.y }; u.see = undefined; u.on = true; u.leg = u.mic = u.cv = null; u.tgt = null; u.wp = null; }); return null;
  }
  let lay = null; function night(T2, g, a) { // 一層夜色，自己的兵和有燈的房子旁邊挖亮。先畫在一張小圖上再放大：邊緣是軟的，也比較省
    const c = T2.c, cv = c.canvas, m = c.getTransform(), S = 5, w = Math.ceil(cv.width / S), h = Math.ceil(cv.height / S); if (!lay) { lay = { cv: document.createElement('canvas'), dot: document.createElement('canvas') }; lay.dot.width = lay.dot.height = 64; const x = lay.dot.getContext('2d'), z = x.createRadialGradient(32, 32, 6, 32, 32, 32); z.addColorStop(0, 'rgba(0,0,0,1)'); z.addColorStop(0.55, 'rgba(0,0,0,.85)'); z.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = z; x.fillRect(0, 0, 64, 64); }
    if (lay.cv.width !== w || lay.cv.height !== h) { lay.cv.width = w; lay.cv.height = h; } const x = lay.cv.getContext('2d'); x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, w, h); x.fillStyle = '#0d0b2e'; x.globalAlpha = 0.62 * a; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'destination-out'; x.globalAlpha = 1;
    const hole = (px, py, r, v) => { const [vx, vy] = T2.V(px, py), X = (m.a * vx + m.e) / S, Y = (m.d * vy + m.f) / S, z = r * m.a / S; if (X < -z || Y < -z || X > w + z || Y > h + z) return; x.globalAlpha = v; x.drawImage(lay.dot, X - z, Y - z, z * 2, z * 2); }, warm = []; for (const u of g.units) if (u.o === 0 && !u.dead && !u.hide && !u.air) hole(u.x, u.y, u.k === 'wrk' ? 46 : 92, u.k === 'wrk' ? 0.6 : 0.9);
    for (const o of [0, 1]) for (const b of lamps(g, o)) if (!o || R.canSee(g, 0, b) || g.p[0].ghosts.has(b.id)) { hole(b.x, b.y, T.lamp * 1.12, 1); warm.push(b); } c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingEnabled = true; c.drawImage(lay.cv, 0, 0, w * S, h * S); c.restore();
    c.save(); c.globalAlpha = a; for (const b of warm) { const [vx, vy] = T2.V(b.x, b.y); c.strokeStyle = b.o ? '#ffb38a' : '#ffe9a0'; c.lineWidth = 2.5; c.setLineDash([3, 9]); c.lineCap = 'round'; c.beginPath(); c.arc(vx, vy, T.lamp, 0, 7); c.stroke(); } c.restore(); // 燈照得到的範圍：虛線圈
  }
  DECK.lights = { T, st, lit, stuck };
})(this);
