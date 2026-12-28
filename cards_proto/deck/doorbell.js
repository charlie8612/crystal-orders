// 按門鈴（搬家，魔法）：叮咚！附近沒在打的敵人都跑去看是誰，8 秒後發現沒人，才走回去。正在打的人聽不到；路上碰到人、被打到就醒。
// 用法是「引開」：守軍跑去右邊，你從左邊把塔扛走。破法：上排按「別去看」就全部叫回來（不花錢），所以要挑他忙的時候按。
(function (root) {
  const DECK = typeof module !== 'undefined' ? require('./index.js') : root.DECK, { R, U, B, DM, W, H, hyp } = DECK;
  const T = { r: 300, sec: 8, wake: 0.6, eye: 60 }, live = (g, Z) => (Z.L || []).filter(q => g.t < q.t + T.sec);
  const hears = (g, o, x, y, r = T.r) => g.units.filter(e => e.o !== o && e.k !== 'wrk' && !e.dead && !e.air && !e.hide && !e.fly && !e.held && !e.grab && !e.sit && !e.tour && !e.until && !(e.stun > g.t) && !DECK.busy(g, e) && hyp(e.x - x, e.y - y) < r); // 聽得到、又沒事做的
  DECK.add({
    id: 'doorbell', name: '按門鈴', type: 'spell', race: 'haul', cost: 80, radius: T.r,
    line: '叮咚！附近的敵人都跑去看', beat: '上排按「別去看」就全部叫回來',
    when: S => (!DECK.calm(S.g) ? 0 : (crew(S) ? 1.8 : 0) + (S.P.out().length ? 1 : S.army.length > 3 ? 0.6 : 0.2)),
    want: S => (crew(S) ? 3.1 : S.P.out().length ? 2.1 : 1.5) + (S.danger ? 0.2 : 0),
    place(S, pt) { if (pt.x < 10 || pt.y < 10 || pt.x > W - 10 || pt.y > H - 10) return '按到地圖外面了'; if (S.g.block[R.cellOf(pt.x, pt.y)]) return '這裡放不下門鈴'; const c = S.g.dk.calm; return DECK.calm(S.g) ? null : `大家剛被騙過，再等 ${Math.ceil(20 - S.g.t + c)} 秒`; },
    cast(S, x, y) {
      const { g, o } = S, Z = DECK.st(g, 'doorbell'), L = hears(g, o, x, y), q = { o, x, y, t: g.t, ids: L.map(u => u.id), n: L.length }; (Z.L = live(g, Z)).push(q); DECK.calmed(g);
      L.sort((a, b) => hyp(a.x - x, a.y - y) - hyp(b.x - x, b.y - y) || a.id - b.id).forEach((u, i) => { const r = 26 + 9 * Math.sqrt(i) * 1.6, a = DM.atan2(u.y - y, u.x - x) + (i % 2 ? 1 : -1) * 0.25 * Math.floor(i / 2); DECK.lure(g, u, x + DM.cos(a) * r, y + DM.sin(a) * r, x, y, T.sec); u.belled = q.t; }); // 從自己那一側圍過來，看著門鈴
      R.fx(g, { k: 'ring', x, y, r: T.r, o, life: 0.7 }); const s = g.p[o].stats; s.bells = (s.bells || 0) + 1; s.lured = (s.lured || 0) + L.length; DECK.say(g, o, L.length ? 'good' : 'warn', L.length ? `叮咚！${L.length} 個人跑去看了` : '沒人來：離太遠，或都在打', x, y); if (L.length) DECK.say(g, 1 - o, 'warn', `有人按門鈴，${L.length} 個人跑去看了`, x, y); return null;
    },
    step(g, dt, Z) { // 走到一半真的看到敵人：醒過來打
      if (!Z.L || g.tick % 5) return; Z.L = Z.L.filter(q => g.t < q.t + T.sec + 1.5); for (const q of Z.L) if (g.t < q.t + T.sec && g.t > q.t + T.wake) for (const id of q.ids) { const u = g.byId.get(id); if (!u || !u.lure || u.belled !== q.t) continue; const r = Math.max(R.rangeOf(g, u), 40) + T.eye; if (g.units.some(e => e.o !== u.o && !e.dead && !e.hide && !e.air && e.k !== 'wrk' && hyp(e.x - u.x, e.y - u.y) < r && R.sees(g, u.o, e.x, e.y))) u.lure = null; }
    },
    aim2(S) { // 電腦按在哪：搬家的人被守衛擋著；主力快到了或正在打、他有人閒著；他的大隊正往家裡走
      const { g, o, P } = S; if (!DECK.calm(g)) return null; const M = DECK.moveout, c = M && M.st(g).C[o]; let G = null, from = null;
      if (c && (c.st === 'wait' || c.st === 'lift' || (c.st === 'go' && c.id))) { const b = g.p[o].ghosts.get(c.id), L = M.mates(g, o); if (b && L.length && hyp(L[0].x - b.x, L[0].y - b.y) < 380) { const E = M.watch(g, o, b, 260).filter(e => !DECK.busy(g, e)); if (E.length > 1) { G = E; from = c.st === 'lift' ? P.home : L[0]; } } }
      else if (c && c.st === 'haul') { const E = g.units.filter(e => e.o !== o && e.k !== 'wrk' && !e.dead && !e.hide && !e.lure && hyp(e.x - c.at.x, e.y - c.at.y) < 330 && hyp(e.x - c.at.x, e.y - c.at.y) > 130 && R.sees(g, o, e.x, e.y) && !DECK.busy(g, e)); if (E.length > 1) { G = E; from = c.at; } }
      if (!G) { const L = P.out(), F = L.filter(u => DECK.busy(g, u)); if (F.length > 2) { const m = mid(F), E = S.foes.filter(e => !e.lure && !DECK.busy(g, e) && hyp(e.x - m.x, e.y - m.y) > 150 && hyp(e.x - m.x, e.y - m.y) < 420); if (E.length > 2) { G = E; from = m; } } else if (L.length > 4) { const m = mid(L), E = S.foes.filter(e => !e.lure && !DECK.busy(g, e) && hyp(e.x - m.x, e.y - m.y) < 400); if (E.length > 2 && !E.some(e => hyp(e.x - m.x, e.y - m.y) < 170)) { G = E; from = m; } } } // 主力快到了、他還沒發現：先把守軍騙走
      if (!G && S.danger) { const h = P.home, E = S.foes.filter(e => !DECK.busy(g, e)), near = S.army.length; if (E.length > 3 && near < E.length * 1.2) { const m = mid(E); if (P.bases().some(b => hyp(b.x - m.x, b.y - m.y) < 520)) { G = E; from = P.bases().sort((a, b) => hyp(a.x - m.x, a.y - m.y) - hyp(b.x - m.x, b.y - m.y))[0] || h; } } }
      if (!G) return null; const m = mid(G), d = hyp(m.x - from.x, m.y - from.y) || 1; let best = null, bs = 0; // 按在守衛的另一邊，離要保護的東西越遠越好
      for (const [k, s] of [[0, 230], [0.7, 230], [-0.7, 230], [1.3, 210], [-1.3, 210], [0, 150]]) { const a = DM.atan2((m.y - from.y) / d, (m.x - from.x) / d) + k, x = m.x + DM.cos(a) * s, y = m.y + DM.sin(a) * s; if (this.place(S, { x, y })) continue; const n = hears(g, o, x, y).filter(e => G.includes(e)).length, v = n * (hyp(x - from.x, y - from.y) - 60); if (n >= Math.min(2, G.length) && v > bs) { bs = v; best = { x: Math.round(x), y: Math.round(y) }; } } return best;
    },
    late(S) { const E = S.foes.filter(e => !DECK.busy(S.g, e)); if (E.length < 2) return null; const m = mid(E), x = m.x + (S.o ? -1 : 1) * 160; return this.place(S, { x, y: m.y }) ? null : { x: Math.round(x), y: Math.round(m.y) }; }, // 放太久：看到人就按
    hots: { bell_no: { slot: 0, nope: '他們已經回來了' } },
    acts(S) { // 被騙的那一邊：上排左邊多一顆「別去看」
      const { g, o } = S, q = live(g, DECK.st(g, 'doorbell')).find(z => z.o !== o), L = q ? fooled(g, q) : []; if (!L.length) return null; const M = DECK.moveout, c = M && M.st(g).C[1 - o], bad = S.danger || (c && (c.st === 'lift' || c.st === 'haul')); // 家裡真的出事才催他，不然只是放著
      return [{ id: 'bell_no', w: bad ? 5.3 : g.t - q.t > 3.5 ? 4.1 : 3, name: '別去看', line: `${L.length} 個人被門鈴騙走，叫回來`, can: () => fooled(g, q).length > 0, run: () => { for (const u of fooled(g, q)) { u.lure = null; u.wp = null; } q.off = g.t; return null; } }];
    },
    icon(c, T2) { bell(c, T2, 0, 4, 3.1, 0); for (const s of [-1, 1]) for (const r of [48, 60]) { c.strokeStyle = '#ffd84a'; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.arc(0, 0, r, s > 0 ? -0.5 : Math.PI - 0.5, s > 0 ? 0.5 : Math.PI + 0.5); c.stroke(); } },
    ground(T2, g) { const Z = g.dk.by.doorbell; for (const q of (Z && Z.L) || []) { if (g.t > q.t + T.sec) continue; const c = T2.c, [x, y] = T2.V(q.x, q.y), a = g.t - q.t; if (a < 1.6) for (const d of [0, 0.35, 0.7]) { const s = (a - d) / 0.9; if (s <= 0 || s >= 1) continue; c.save(); c.globalAlpha = (1 - s) * 0.7; c.strokeStyle = '#ffd84a'; c.lineWidth = 5; c.beginPath(); c.arc(x, y, 20 + (T.r - 20) * s, 0, 7); c.stroke(); c.restore(); } } }, // 聲音一圈一圈傳出去：圈到哪，哪裡的人就會來
    top(T2, g) {
      const Z = g.dk.by.doorbell; for (const q of (Z && Z.L) || []) { const [x, y] = T2.V(q.x, q.y), us = T2.us, a = g.t - q.t, left = T.sec - a, L = fooled(g, q), c = T2.c; if (left > 0) { bell(c, T2, x, y, us * 0.95, T2.still || a > 1.4 ? 0 : Math.sin(a * 40) * 0.3); T2.ring(x, y - 34 * us, 10 * us, left / T.sec, '#ffd36b', String(Math.ceil(left))); if (a < 1.5) T2.text('叮咚！', x, y - (52 + a * 12) * us, 22 * us, '#ffd84a', '#1e111e'); }
        const say = left <= 0 ? '沒人啊' : q.off ? '別去看，回來！' : a > 1.5 && L.length ? (L.some(u => hyp(u.x - q.x, u.y - q.y) < 90) ? '誰啊？' : '去看看') : ''; if (say && (T2.see(q.x, q.y) || !q.o) && (left > 0 ? !q.off || g.t - q.off < 1.5 : q.n > 0 && !q.off)) T2.plate(say, x, y + 16 * us, 14 * us, '#fff'); }
    },
  });
  function fooled(g, q) { return q.ids.map(i => g.byId.get(i)).filter(u => u && !u.dead && u.lure && u.belled === q.t); }
  function crew(S) { const M = DECK.moveout, c = M && M.st(S.g).C[S.o]; return !!c && ['go', 'wait', 'lift'].includes(c.st); }
  function mid(L) { return { x: L.reduce((s, u) => s + u.x, 0) / L.length, y: L.reduce((s, u) => s + u.y, 0) / L.length }; }
  function bell(c, T2, x, y, s, tilt) { // 地上一塊踏墊、一顆紅色大門鈴
    const { A } = T2, dk = '#241522'; c.save(); c.translate(x, y); c.scale(s, s); A.el(c, 1, 9, 17, 6, '#3d211c66'); A.box(c, -15, 1, 30, 11, dk, 3); A.box(c, -13.4, 2.6, 26.8, 7.8, '#b0703a', 2); c.rotate(tilt); A.box(c, -10, -15, 20, 20, dk, 5); A.box(c, -8.4, -13.4, 16.8, 16.8, '#fff4e4', 4); A.el(c, 0, -5, 6.4, 6.4, dk); A.el(c, 0, -5, 5, 5, '#ff4a55'); A.el(c, -1.6, -6.8, 1.6, 1.3, '#ffffffcc'); c.restore();
  }
})(this);
