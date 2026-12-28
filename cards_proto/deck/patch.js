// 東拼西湊（搬家，王牌）：一隻什麼都沒有的拼裝怪。之後打倒誰、把包裹搬回家（或拿到牠旁邊），就裝在牠身上，不換錢，最多 T.max 件。
// 射手→多一把槍；衝車→多一顆輪子（跑得快、撞人更痛）；砲車→多一根砲管（往人堆轟）；路口的舊貨和其他→鐵皮（只加血）。每一件都看得到，也都加血。
// 你要決定的：現在先打哪一種兵，才能拼出想要的樣子（上排有按鈕）；帶牠上前線現場撿，還是躲在家裡等人送。
// 破法：趁牠還光溜溜先打；把包裹撿回去；砲車先退，只給牠撿便宜的。牠倒下，身上的東西會掉回地上。
(function (root) {
  const DECK = typeof module !== 'undefined' ? require('./index.js') : root.DECK, { R, U, B, D, DM, W, H, hyp, clamp } = DECK;
  const T = { cost: 300, from: 60, early: 5, max: 8, hp: 260, add: { gun: 60, fast: 60, art: 60, tin: 110 }, pick: 42, hand: 80, home: 48, slow: 0.9, fist: 15, gun: { every: 0.6, r: 112, n: 7.5 }, wheel: { spd: 0.24, most: 4, hit: 9 }, art: { every: 2.5, r: 195, splash: 40 }, back: 25, gap: 90 };
  const NAME = { gun: '槍', fast: '輪子', art: '砲管', tin: '鐵皮' }, FOE = { get gun() { return U.gun.name; }, get fast() { return U.fast.name; }, get art() { return U.art.name; } }, GIVE = { gun: '多一把槍', fast: '多一顆輪子', art: '多一根砲管' };
  const st = g => { const Z = DECK.st(g, 'patch'); if (!Z.off) Object.assign(Z, { off: [-999, -999], dead: [], hunt: [null, null], fly: [] }); return Z; };
  const mon = (g, o) => g.units.find(u => u.k === 'patch' && u.o === o && !u.dead), kit = u => { if (!u.parts) { u.parts = []; u.gc = []; u.ac = []; } return u.parts; }, room = u => T.max - kit(u).length, num = (u, k) => kit(u).filter(p => p === k).length, sort = k => (k === 'gun' || k === 'fast' || k === 'art' ? k : U[k] && ['gun', 'fast', 'art'].includes(U[k].like) ? U[k].like : 'tin'), start = S => (S.g.dk.try[S.o] === 'patch' ? T.early : T.from);
  const kinds = q => (q.o < 0 ? ['tin'] : q.ks && q.ks.length ? q.ks : Array(Math.max(1, q.n || 1)).fill('tin')); // 這一包裡面是誰
  const need = u => { const g = num(u, 'gun'), f = num(u, 'fast'), a = num(u, 'art'); return { art: 3 - a * 0.9, gun: 2.4 - g * 0.55, fast: f < 2 ? 2 - f * 0.9 : 0.1 }; }; // 還缺什麼：電腦用的，也決定按鈕先問哪一個
  DECK.add({
    id: 'patch', name: '東拼西湊', type: 'king', race: 'haul', cost: T.cost, hint2: '開場 5 秒後',
    line: S => (S && S.T < start(S) ? '1:00 之後才會來' : `打誰就裝誰：${U.gun.name}會射，${U.art.name}會轟`), beat: `趁牠還光溜溜先打；${U.art.name}離牠遠一點`,
    unit: { n: 1, name: '拼裝怪', hp: T.hp, spd: 46, range: 18, every: 9, hit: { gun: 1, fast: 1, art: 1, wrk: 1, bld: 1 }, supply: 5, r: 15, sight: 190, like: 'gun', bold: true, heavy: true },
    ok: S => S.T >= start(S) && S.g.t - st(S.g).off[S.o] > T.gap && R.popMax(S.g, S.o) - R.pop(S.g, S.o) >= 5, when: S => (S.T < start(S) ? 0 : S.danger && S.V < S.kn * 0.6 ? 0.5 : 1.4),
    want: S => 2.9 + (S.P.fight() != null || S.foes.length > 4 ? 0.8 : 0) + (S.army.length > 6 ? 0.3 : -0.9) - (S.T > 520 ? 1.2 : 0),
    buy(S) { const { g, o } = S, e = DECK.pay(g, o, T.cost); if (e) return e; const h = g.p[o].home, d = o ? -1 : 1, q = R.freeNear(g, h.x + d * 66, h.y + 60), u = R.spawn(g, o, 'patch', q.x, q.y); u.sq = 'def'; u.ang = o ? Math.PI : 0; kit(u); g.p[o].stats.made++; g.p[o].stats.patch = { 買: +g.t.toFixed(1), 槍: 0, 輪子: 0, 砲管: 0, 鐵皮: 0 }; DECK.say(g, o, 'good', '拼裝怪來了：打倒誰，搬回來就裝在牠身上', u.x, u.y); if (R.sees(g, 1 - o, u.x, u.y)) DECK.say(g, 1 - o, 'alarm', '他有一隻拼裝怪，別送東西給牠裝', u.x, u.y); return null; },
    pace: (g, u) => (u.k === 'patch' ? 1 + T.wheel.spd * Math.min(T.wheel.most, num(u, 'fast')) : 1),
    gone(g, e) { // 誰倒下：等一下地上那一包就是他；拼裝怪倒下：身上的零件掉回去
      if (!g.race || e.b) return; const Z = st(g); if (e.k !== 'wrk' && e.k !== 'patch' && g.p[1 - e.o].race === 'haul') Z.dead.push({ x: e.x, y: e.y, k: sort(e.k), o: e.o, t: g.t }); if (e.k !== 'patch') return; Z.off[e.o] = g.t; for (let i = 0; i < kit(e).length; i++) R.lay(g, 1 - e.o, T.back, e.x + ((i % 4) - 1.5) * 34, e.y + (i < 4 ? -20 : 20)); if (kit(e).length) for (const o of [0, 1]) DECK.say(g, o, o === e.o ? 'warn' : 'good', '拼裝怪散了，零件掉滿地', e.x, e.y);
    },
    step(g) {
      if (!g.race) return; const Z = st(g); if (Z.dead.length) { for (const d of Z.dead) { const q = g.packs.filter(q => !q.done && q.o === d.o && hyp(q.x - d.x, q.y - d.y) < 60).sort((a, b) => (b.t === g.t) - (a.t === g.t) || hyp(a.x - d.x, a.y - d.y) - hyp(b.x - d.x, b.y - d.y))[0]; if (q) (q.ks = q.ks || []).push(d.k); } Z.dead = []; } // 記下每一包裡面是誰
      for (const o of [0, 1]) { const u = mon(g, o); if (!u || !room(u)) continue; const hs = g.blds.filter(b => b.o === o && b.up && !b.dead && B[b.k].base);
        for (const q of g.packs) { if (q.done || q.o === o || !room(u)) continue; let from = null; if (q.by) { const c = g.byId.get(q.by); if (!c || c.o !== o) continue; if (hyp(c.x - u.x, c.y - u.y) < T.hand || hs.some(b => R.gap(c, b) < T.home)) { from = c; c.pack = 0; } } else if (g.t > (u.busyT || 0) && hyp(q.x - u.x, q.y - u.y) < T.pick) { from = q; u.busyT = g.t + T.slow; } if (from) wear1(g, Z, u, q, from); } }
      if (Z.fly.length) Z.fly = Z.fly.filter(f => g.t - f.t < 0.7);
    },
    act(g, u, dt) { // 每一件武器自己開火；打得到人就站著打
      u.cd = 9; u.fc = (u.fc || 0) - dt; const n = num(u, 'gun'), a = num(u, 'art'), r = a ? T.art.r : n ? T.gun.r : 22; for (let i = 0; i < n; i++) u.gc[i] = (u.gc[i] ?? i * 0.13) - dt; for (let i = 0; i < a; i++) u.ac[i] = (u.ac[i] ?? 0.4 + i * 0.5) - dt; if ((u.look = (u.look || 0) - dt) > 0 && !(u.tgt && g.byId.has(u.tgt))) return false; let e = u.tgt && g.byId.get(u.tgt); if (u.look <= 0 || !e || e.dead) { u.look = 0.3; const z = R.acquire(g, u, Math.max(r, 70)); if (z) { e = z; u.tgt = z.id; } } if (!e || e.dead || e.hide || R.gap(u, e) > r) return false;
      if (u.back || (u.ord.t === 'move' && g.t - (u.hurtT ?? -9) > 1.5 && R.gap(u, e) > 60)) return false; const d = R.gap(u, e), an = DM.atan2(e.y - u.y, e.x - u.x), me = k => ({ b: false, o: u.o, k, id: u.id, x: u.x, y: u.y, sq: u.sq }); u.ang = an;
      if (d < 22 && u.fc <= 0) { u.fc = 0.9; u.hitT = g.t; R.damage(g, me('patch'), e, T.fist + T.wheel.hit * Math.min(T.wheel.most, num(u, 'fast'))); R.fx(g, { k: 'slash', x: u.x + DM.cos(an) * 16, y: u.y + DM.sin(an) * 16, x2: e.x, y2: e.y, a: an, o: u.o, w: 1, life: 0.16 }); }
      if (d < T.gun.r) for (let i = 0; i < n; i++) if (u.gc[i] <= 0 && !e.dead) { u.gc[i] = T.gun.every; u.shot = 0.12; R.damage(g, me('patch'), e, T.gun.n); const s = (i % 2 ? 1 : -1) * 11; R.fx(g, { k: 'trace', x: u.x + DM.cos(an) * 16 - DM.sin(an) * s, y: u.y + DM.sin(an) * 16 + DM.cos(an) * s, x2: e.x, y2: e.y, a: an, o: u.o, w: 1, life: 0.09 }); }
      for (let i = 0; i < a; i++) if (u.ac[i] <= 0 && d > 26 && !e.dead) { u.ac[i] = T.art.every; const x = u.x + DM.cos(an) * 12, y = u.y + DM.sin(an) * 12; g.shots.push({ src: me('patch_art'), o: u.o, x, y, x0: x, y0: y, tx: e.x, ty: e.y, t: 0, dur: d / 260 + 0.05, r: T.art.splash }); R.fx(g, { k: 'muzzle', x, y, a: an, big: 1, life: 0.16 }); }
      return d < (a ? T.art.r - 20 : n ? T.gun.r - 8 : 22) && !(u.ord.t === 'move');
    },
    aim(g, a, e, s) { if (a.b || a.o === e.o) return s; const h = st(g).hunt[a.o]; if (!h || h.end < g.t) return s; return h.k === 'mon' ? (e.k === 'patch' ? s - 160 : s) : e.k !== 'wrk' && sort(e.k) === h.k ? s - 130 : s; }, // 按了「先打…」：那幾秒大家先打那一種
    hots: { pt_a: { slot: 2, nope: '看不到那種兵了' }, pt_b: { slot: 1, nope: '看不到那種兵了' }, pt_kill: { slot: 2, nope: '看不到牠了' }, pt_keep: { slot: 0, nope: '已經退了' } },
    acts(S) {
      const { g, o, P } = S, Z = st(g), me = mon(g, o), he = mon(g, 1 - o), out = [], h = Z.hunt[o];
      if (me && room(me) && !(h && h.end + 5 > g.t)) { // 我的還有空位：先打哪一種
        const w = need(me), F = S.foes.filter(e => e.k !== 'wrk'), A = P.army().filter(u => !u.card && !u.air && !u.tour && ((u.sq || 'def') === 'def' || u.sq === 'atk')), L = ['art', 'gun', 'fast'].map(k => { const l = F.filter(e => sort(e.k) === k); if (!l.length) return null; const c = l.reduce((s, e) => ({ x: s.x + e.x / l.length, y: s.y + e.y / l.length }), { x: 0, y: 0 }), z = l.slice().sort((a, b) => hyp(a.x - c.x, a.y - c.y) - hyp(b.x - c.x, b.y - c.y))[0], n = A.filter(u => l.some(e => hyp(e.x - u.x, e.y - u.y) < 280)).length; return { k, n: l.length, z, near: n, w: w[k] }; }).filter(Boolean).sort((a, b) => b.w - a.w);
        L.slice(0, 2).forEach((q, i) => { const all = DECK.sum(A) > DECK.sum(F.filter(e => hyp(e.x - q.z.x, e.y - q.z.y) < 300)) * 1.1; if (!q.near && (!all || A.length < 5)) return; const have = num(me, q.k); out.push({ id: i ? 'pt_b' : 'pt_a', w: i ? 3.1 : q.near > 2 ? 4.3 + (q.k === 'art' ? 0.2 : 0) : S.danger ? 2.4 : 4.05, name: `先打${FOE[q.k]}`, line: () => `牠會${GIVE[q.k]}${have ? `（有 ${have}）` : ''}`, can: () => S.foes.some(e => !e.dead && sort(e.k) === q.k), run: () => { Z.hunt[o] = { k: q.k, end: g.t + 9 }; for (const u of A) { u.tgt = null; u.acq = 0; u.aim9 = g.t + 9; } /* aim9：這幾秒聽按鈕的，plan.js 的 duty9 會把目標換成這一種 */ return q.near ? null : P.meet({ x: q.z.x, y: q.z.y }); } }); });
      }
      if (he && R.sees(g, o, he.x, he.y)) { // 他的拼裝怪
        const N = P.army().filter(u => !u.card && !u.air && hyp(u.x - he.x, u.y - he.y) < 330), G = N.filter(u => sort(u.k) === 'art' && !u.dodge), n = kit(he).length; if (N.length > 3 && !(h && h.end > g.t)) out.push({ id: 'pt_kill', w: he.hp < he.max * 0.5 || n < 3 ? 4.4 : 3.1, name: '先打拼裝怪', line: () => (n < 3 ? '牠身上還沒什麼東西' : `裝了 ${n} 件，打倒全掉出來`), can: () => !he.dead, run: () => { Z.hunt[o] = { k: 'mon', end: g.t + 8 }; for (const u of N) { u.tgt = null; u.acq = 0; u.aim9 = g.t + 8; } return null; } });
        if (G.length && room(he) && hyp(G[0].x - he.x, G[0].y - he.y) < 240 && !(Z.keep > g.t)) out.push({ id: 'pt_keep', w: S.V < S.kn * 1.2 ? 4.2 : 3, name: `${U.art.name}先退`, line: `${G.length} 台別送給牠裝`, can: () => G.some(u => !u.dead), run: () => { Z.keep = g.t + 12; const h = P.home; for (const u of G) { const d = hyp(h.x - u.x, h.y - u.y) || 1; DECK.dodge(g, u, u.x + (h.x - u.x) / d * 150, u.y + (h.y - u.y) / d * 150, 4); } return null; } }); }
      return out.length ? out : null;
    },
    icon(c, T2) { T2.big(c, 0, 10, 1.3, () => beast(c, T2, { o: 0, parts: ['art', 'gun', 'gun', 'fast', 'fast', 'tin'], face: 1 })); },
    unit2(T2, u) { const [x, y] = T2.V(u.x, u.y), us = T2.us, g = T2.g, n = kit(u).length; T2.body(u, 1.45, c => beast(c, T2, { o: u.o, parts: u.parts, walk: u.mv ? u.walk : 0, face: Math.cos(T2.VA(u.ang)) < 0 ? -1 : 1, hit: g.t - (u.hitT ?? -9) < 0.2, neu: g.t - (u.newT ?? -9) })); if (n < T.max) { for (let i = 0; i < T.max; i++) T2.A.el(T2.c, x + (i - 3.5) * 6.4 * us, y + 21 * us, 2.6 * us, 2.6 * us, i < n ? '#ffd36b' : '#1e111e99'); } if (g.t - (u.newT ?? -9) < 1.4) T2.text(`＋${NAME[u.newK]}`, x, y - (52 + 14 * (g.t - u.newT)) * us, 15 * us, '#c9f07a', '#1e111e'); }, // 腳邊八顆點＝裝了幾件
    top(T2, g) { const Z = g.dk.by.patch; if (!Z || !Z.fly) return; for (const f of Z.fly) { const u = g.byId.get(f.id); if (!u || !(u.o === 0 || T2.see(u.x, u.y))) continue; const s = clamp((g.t - f.t) / 0.7, 0, 1), [a, b] = T2.V(f.x, f.y), [x, y] = T2.V(u.x, u.y); T2.c.save(); T2.c.translate(a + (x - a) * s, b + (y - b) * s - Math.sin(s * 3.14) * 40 * T2.us); T2.c.rotate(s * 6); T2.c.scale(T2.us * 1.5, T2.us * 1.5); part(T2.c, T2, f.k); T2.c.restore(); } },
    mini(dot, V, px, g) { const u = mon(g, 0); if (u) { const [x, y] = V(u.x, u.y); dot(x, y, 4 * px, '#1b101b'); dot(x, y, 2.8 * px, '#c9f07a'); } },
  });
  U.patch_art = { ...U.art, name: '拼裝怪的砲', cost: 0, supply: 0, deck: null }; // 砲管打出去的跟砲車一樣痛
  function wear1(g, Z, u, q, from) { // 把一包裝上去；裝不下的照常換錢
    q.done = true; const L = kinds(q), s = g.p[u.o].stats, each = q.v / L.length; for (const k of L) { if (!room(u)) { g.p[u.o].gold += each; continue; } kit(u).push(k); u.max += T.add[k]; u.hp += T.add[k]; u.newT = g.t; u.newK = k; Z.fly.push({ id: u.id, k, x: from.x, y: from.y, t: g.t }); if (s.patch) s.patch[NAME[k]]++; } s.haul = (s.haul || 0) + q.v; if (!room(u)) DECK.say(g, u.o, 'good', '拼裝怪裝滿了，之後搬回來的照常換錢', u.x, u.y);
  }
  function part(c, T2, k) { const { A } = T2, dk = '#241522'; if (k === 'fast') { A.el(c, 0, 0, 7.5, 7.5, dk); A.el(c, 0, 0, 5.4, 5.4, '#8d8a96'); A.el(c, 0, 0, 2.2, 2.2, '#ffd36b'); } else if (k === 'art') { A.box(c, -6, -5.5, 20, 11, dk, 3); A.box(c, -4.4, -3.9, 15, 7.8, '#5f6b7a', 2); A.box(c, 9, -7, 6, 14, dk, 2); A.box(c, 10.4, -5.4, 3.2, 10.8, '#8fa0b3', 1); } else if (k === 'gun') { A.box(c, -5, -3.4, 18, 6.8, dk, 2); A.box(c, -3.6, -2, 15.4, 4, '#ff9a4a', 1); A.box(c, -3.6, -2, 5, 4, '#7a4a2c', 1); } else { A.box(c, -7, -6, 14, 12, dk, 2); A.box(c, -5.6, -4.6, 11.2, 9.2, '#b9c3cc', 1); for (const [x, y] of [[-3.6, -2.8], [3.6, -2.8], [-3.6, 2.8], [3.6, 2.8]]) A.el(c, x, y, 1, 1, dk); } }
  function beast(c, T2, q) { // 一個木箱身體的怪：兩隻眼睛不一樣大，身上掛滿搶來的東西
    const { A } = T2, dk = '#241522', m = A.TEAM[q.o].m, P = q.parts || [], n = k => P.filter(p => p === k).length, f = q.face || 1, st = q.walk ? Math.sin(q.walk * 0.3) * 3 : 0, wh = Math.min(4, n('fast')), at = (x, y, r, k, s = 1) => { c.save(); c.translate(x, y); c.rotate(r); c.scale(s, s); part(c, T2, k); c.restore(); }; c.save(); c.scale(f, 1);
    for (let i = 0; i < n('art'); i++) at(-7 + i * 9, -22 - (i % 2) * 5, -0.5 + i * 0.12, 'art', 1.05); // 背上的砲管
    if (!wh) for (const [x, d] of [[-7, st], [7, -st]]) { A.box(c, x - 5, 9 + Math.min(0, d), 10, 11, dk, 3); A.box(c, x - 3.4, 10.4 + Math.min(0, d), 6.8, 7.6, '#8a5a2c', 2); }
    for (let i = 0; i < Math.min(8, n('gun')); i += 2) at(-9, -12 + i * 4.2, 2.9, 'gun', 0.85); // 後面那一側的槍
    A.box(c, -15, -19, 30, 32, dk, 6); A.box(c, -13.2, -17.2, 26.4, 28.4, '#d9a05c', 4.5); A.box(c, -13.2, -17.2, 26.4, 5, '#efc384', 4); A.line(c, '#8a5a2c', 1.6, -13, 1, 13, 1); A.box(c, -13.2, 3, 26.4, 4.4, m, 0); for (let i = 0; i < Math.min(4, n('tin')); i++) at(-8 + (i % 2) * 15, 6 - Math.floor(i / 2) * 13, i * 0.5 - 0.3, 'tin', 0.72); // 釘上去的鐵皮
    A.el(c, -3, -8, 6, 6.4, dk); A.el(c, -3, -8, 4.5, 4.9, '#fff'); A.el(c, -1.6, -7.6, 1.9, 2.3, dk); A.el(c, 8, -8.6, 4.4, 4.8, dk); A.el(c, 8, -8.6, 3.1, 3.5, '#fff'); A.el(c, 8.9, -8.2, 1.4, 1.8, dk); A.line(c, dk, 2, -4, -0.6, 2, 1.4, 9, -1); if (q.hit) A.el(c, 21, -2, 6, 6, '#fff'); A.el(c, 17, 1, 4.6, 4.6, dk); A.el(c, 17, 1, 3, 3, '#d9a05c');
    for (let i = 1; i < Math.min(8, n('gun')); i += 2) at(13, -13 + i * 4, -0.05, 'gun', 0.95); for (let i = 0; i < wh; i++) at([-11, 11, 0, 20][i], 16, q.walk ? q.walk * 0.2 : 0, 'fast', 1.05); if (n('gun') === 1) at(13, 5, -0.05, 'gun', 0.95); if (q.neu < 0.35) { c.globalAlpha = 1 - q.neu / 0.35; A.el(c, 0, -4, 26, 26, '#fff8'); } c.restore();
  }
  DECK.patch = { st, T, mon, num, kinds };
  void D; void H; void W; void B;
})(this);
