// 畫面與操作。規則在 sim.js、數值在 data.js、電腦對手在 ai.js、造型在 art.js。
{
  const R = window.RTS, D = R.D, A = window.ART, AI = window.AI, { C, GX, GY, W: WW, H: WH } = R, $ = id => document.getElementById(id), U = D.units, B = D.blds;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, keys = matchMedia('(hover: hover)').matches;
  const store = { get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
  let diff = store.get('rts-diff', 'easy'); if (!D.diffs[diff]) diff = 'easy';
  let g = R.make(1, diff), bot = null, auto = null, running = false, started = false, clock = 0, sel = new Set(), mode = null, press = null, cardDrag = null, mouse = null, marks = [], speed = 1, seenLog = 0, feed = [];

  // ---------- 視角：整張地圖放進畫面；直式畫面把地圖轉 90 度，自己在下面 ----------
  const cv = $('cv'), c = cv.getContext('2d'), ground = document.createElement('canvas');
  let W = 0, H = 0, k = 1, ox = 0, oy = 0, tall = false, dpr = 1, us = 1;
  const V = (x, y) => (tall ? [y, WW - x] : [x, y]), unV = (x, y) => (tall ? [WW - y, x] : [x, y]), VA = a => (tall ? a - Math.PI / 2 : a);
  const toWorld = e => { const r = cv.getBoundingClientRect(), [x, y] = unV((e.clientX - r.left - ox) / k, (e.clientY - r.top - oy) / k); return { x, y, sx: e.clientX - r.left, sy: e.clientY - r.top, on: e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom }; };
  function size() {
    const r = $('stage').getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; if (!W || !H) return;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); tall = H > W * 0.95; const vw = tall ? WH : WW, vh = tall ? WW : WH; k = Math.min(W / vw, H / vh); ox = (W - vw * k) / 2; oy = (H - vh * k) / 2; us = Math.max(1, 0.72 / k); paintGround();
  }
  const ro = new ResizeObserver(size); ro.observe($('stage'));

  // ---------- 地形：畫一次存起來 ----------
  function paintGround() {
    ground.width = cv.width; ground.height = cv.height; const q = ground.getContext('2d'); q.setTransform(dpr, 0, 0, dpr, 0, 0); q.fillStyle = '#6b4436'; q.fillRect(0, 0, W, H); q.translate(ox, oy); q.scale(k, k);
    const vw = tall ? WH : WW, vh = tall ? WW : WH, L = -ox / k, T = -oy / k; let s = 77; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 60; i++) { const x = L + rnd() * (vw - 2 * L), y = T + rnd() * (vh - 2 * T); q.fillStyle = i % 2 ? '#77503f55' : '#5a372c55'; q.beginPath(); q.ellipse(x, y, 40 + rnd() * 90, 16 + rnd() * 30, rnd(), 0, 7); q.fill(); }
    q.save(); q.beginPath(); q.roundRect(0, 0, vw, vh, 16); q.fillStyle = '#c4905f'; q.fill(); q.clip();
    for (let i = 0; i < 90; i++) { const x = rnd() * vw, y = rnd() * vh, r = 30 + rnd() * 100; q.fillStyle = ['#cf9d6b66', '#b9834f55', '#d7aa7866', '#b47b4c44'][i % 4]; q.beginPath(); q.ellipse(x, y, r, r * (0.3 + rnd() * 0.4), rnd() * 3, 0, 7); q.fill(); }
    for (let i = 0; i < 16; i++) { const x = rnd() * vw, y = rnd() * vh, r = 7 + rnd() * 17; A.el(q, x, y, r, r * 0.72, '#a8764a'); A.el(q, x + r * 0.12, y + r * 0.14, r * 0.8, r * 0.54, '#8f5f3c'); A.el(q, x + r * 0.16, y + r * 0.26, r * 0.62, r * 0.36, '#b17d4e'); }
    for (let i = 0; i < 190; i++) { const x = rnd() * vw, y = rnd() * vh, r = 1.2 + rnd() * 2.6; A.el(q, x + 1, y + 1.4, r, r * 0.7, '#8a5c3d88'); A.el(q, x, y, r, r * 0.75, i % 3 ? '#dcb585' : '#a4714a'); }
    for (const t of g.sites) { const [x, y] = V(t.x, t.y); q.strokeStyle = '#8f5f3c'; q.lineWidth = 3; q.setLineDash([9, 8]); q.beginPath(); q.roundRect(x - 38, y - 38, 76, 76, 12); q.stroke(); q.setLineDash([]); }
    // 岩台
    const rock = new Set(); for (let i = 0; i < g.block.length; i++) if (g.block[i] === -1) { const x = i % GX, y = (i - x) / GX, [a, b] = V((x + 0.5) * C, (y + 0.5) * C); rock.add(Math.floor(a / C) + ',' + Math.floor(b / C)); }
    const blob = (dx, dy, m, f) => { q.fillStyle = f; q.beginPath(); for (const n of rock) { const [a, b] = n.split(',').map(Number), x = (a + 0.5) * C + dx, y = (b + 0.5) * C + dy, r = 11.5 + ((a * 7 + b * 13) % 5) * 0.7 + m; q.moveTo(x + r, y); q.arc(x, y, r, 0, 7); if (rock.has(a + 1 + ',' + b)) q.rect(x, y - 11 - m, C, 22 + 2 * m); if (rock.has(a + ',' + (b + 1))) q.rect(x - 11 - m, y, 22 + 2 * m, C); } q.fill('nonzero'); };
    blob(12, 15, 1, '#5b362955'); blob(0, 7, 1, '#4d2d26'); blob(0, 3, 1, '#633b30'); blob(0, -5, 0.5, '#c08b66'); blob(0.8, -3.6, -0.6, '#94614c');
    q.fillStyle = '#a5705888'; for (const n of rock) { const [a, b] = n.split(',').map(Number); if ((a * 5 + b * 3) % 4 === 0) { q.beginPath(); q.ellipse((a + 0.4) * C, (b + 0.2) * C, 9, 5, 0.3, 0, 7); q.fill(); } }
    q.restore(); q.strokeStyle = '#4d2d26'; q.lineWidth = 5; q.beginPath(); q.roundRect(-2, -2, vw + 4, vh + 4, 18); q.stroke();
  }

  // ---------- 迷霧 ----------
  const fogC = document.createElement('canvas'), fogA = new Float32Array(GX * GY).fill(1);
  function fog(dt) {
    const p = g.p[0], w = tall ? GY : GX, h = tall ? GX : GY; if (fogC.width !== w || fogC.height !== h) { fogC.width = w; fogC.height = h; } const f = fogC.getContext('2d'), im = f.createImageData(w, h), s = Math.min(1, dt * 6);
    for (let i = 0; i < GX * GY; i++) { const t = g.over || p.vis[i] ? 0 : p.seen[i] ? 0.5 : 0.86; fogA[i] += (t - fogA[i]) * s; const x = i % GX, y = (i - x) / GX, n = (tall ? (GX - 1 - x) * w + y : i) * 4; im.data[n] = 30; im.data[n + 1] = 17; im.data[n + 2] = 30; im.data[n + 3] = fogA[i] * 255; }
    f.putImageData(im, 0, 0); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.save(); c.beginPath(); c.roundRect(0, 0, w * C, h * C, 16); c.clip(); c.drawImage(fogC, 0, 0, w * C, h * C); c.restore();
  }

  // ---------- 畫一格 ----------
  function text(s, x, y, z, f, edge, al = 'center') { c.font = `700 ${Math.max(z, 11 / k)}px "Chakra Petch","Noto Sans TC",sans-serif`; c.textAlign = al; if (edge) { c.strokeStyle = edge; c.lineWidth = 3.5; c.lineJoin = 'round'; c.strokeText(s, x, y); } c.fillStyle = f; c.fillText(s, x, y); }
  function bar(x, y, w, v, f, h = 3.4) { c.fillStyle = '#1e111ecc'; c.fillRect(x - w / 2 - 1, y - 1, w + 2, h + 2); c.fillStyle = f; c.fillRect(x - w / 2, y, w * Math.max(0, Math.min(1, v)), h); }
  const hpCol = v => (v > 0.6 ? '#6fe07a' : v > 0.3 ? '#ffd36b' : '#ff6a5a');
  function drawB(b, ghost) {
    const [x, y] = V(b.x, b.y), w = b.w * C - 3, h = b.h * C - 3; c.save(); c.translate(x, y); const o = { time: clock, ang: VA(b.ang || 0), shot: b.shot || 0 };
    if (ghost) c.globalAlpha = 0.62; else A.el(c, 7, h * 0.42, w * 0.56, h * 0.3, '#3d211c55');
    if (!b.up) { const v = b.t / B[b.k].time; c.globalAlpha = 0.35; A.bld(c, b.k, b.o, w, h, o); c.globalAlpha = 1; c.save(); c.beginPath(); c.rect(-w, h / 2 + 2 - (h + 26) * v, w * 2, h + 40); c.clip(); A.bld(c, b.k, b.o, w, h, o); c.restore(); c.strokeStyle = '#ffd36b'; c.lineWidth = 2; c.setLineDash([5, 5]); c.strokeRect(-w / 2, -h / 2, w, h); c.setLineDash([]); if (!ghost) bar(0, h / 2 + 4, w * 0.8, v, '#ffd36b', 4); }
    else A.bld(c, b.k, b.o, w, h, o);
    c.globalAlpha = 1; if (b.hit > 0) { c.globalAlpha = 0.35; A.box(c, -w / 2, -h / 2 - 6, w, h + 6, '#fff', 6); c.globalAlpha = 1; }
    if (b.up && b.hp < b.max) bar(0, -h / 2 - 13, w * 0.8, b.hp / b.max, hpCol(b.hp / b.max), 4);
    if (ghost && g.t - ghost > 12) text(`${Math.round(g.t - ghost)} 秒前`, 0, 4, 12, '#fff', '#1e111e'); if (!ghost && b.up && B[b.k].base && g.units.some(u => u.hide === b.id)) text(b.o ? '敵方停工' : '工兵躲進來了', 0, h / 2 + 18, 14, '#fff', b.o ? '#1e6a60' : '#a02a30'); if (b.up && B[b.k].base && g.p[b.o].lv.inc) for (let i = 0; i < g.p[b.o].lv.inc; i++) A.el(c, (i - (g.p[b.o].lv.inc - 1) / 2) * 11, h / 2 - 3, 3.6, 3.6, '#7ff5e4'); if (!ghost && b.o === 0 && b.up && b.q && b.q.length) { const it = b.q[0], v = b.qt / it.time; bar(0, h / 2 + 3, w * 0.8, v, '#8fc2ff', 4); }
    c.restore();
  }
  function drawU(u) {
    const [x, y] = V(u.x, u.y); c.save(); c.translate(x, y); const q = us * 1.25;
    if (sel.has(u.id)) { c.strokeStyle = '#eaffc9'; c.lineWidth = 2; c.beginPath(); c.ellipse(0, 2, (u.r + 5) * us, (u.r + 4) * us * 0.86, 0, 0, 7); c.stroke(); }
    A.el(c, 3.5 * us, 4.5 * us, u.r * 1.08 * us, u.r * 0.8 * us, '#3d211c66'); c.save(); c.scale(q, q); c.rotate(VA(u.ang)); if (u.hit > 0 && !still) c.translate(Math.sin(clock * 70) * 1.2, 0);
    A.unit(c, u.k, u.o, { walk: u.walk, shot: u.shot, time: clock, mv: u.mv, load: u.load, dig: u.digging && !u.mv }); c.restore();
    if (u.hp < u.max || sel.has(u.id)) bar(0, (-u.r - 9) * us, 18 * us, u.hp / u.max, u.o ? '#ff8a7a' : hpCol(u.hp / u.max), 3 * us); if (u.ms && u.o === 0) { A.line(c, '#eaffc9', 1.6, 8 * us, -6 * us, 8 * us, -20 * us); A.poly(c, '#eaffc9', 8 * us, -20 * us, 17 * us, -17 * us, 8 * us, -13 * us); } c.restore();
  }
  const pulse = (x, y, r, t, f) => { c.strokeStyle = f; c.lineWidth = 3; c.globalAlpha = 1 - t; c.beginPath(); c.arc(x, y, r * (0.3 + 0.7 * t), 0, 7); c.stroke(); c.globalAlpha = 1; };
  function scene(dt) {
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(ground, 0, 0); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.translate(ox, oy); c.scale(k, k);
    for (const q of g.ore) if (q.left > 0) { const [x, y] = V(q.x, q.y); c.save(); c.translate(x, y + 4); if (q.gold) c.filter = 'none'; A.crystal(c, 1, q.id, q.gold); c.restore(); }
    if (mode) placeHint();
    const p = g.p[0], L = [];
    for (const b of g.blds) if (b.o === 0 || g.over || R.canSee(g, 0, b)) L.push({ y: V(b.x, b.y)[1], f: () => drawB(b) }); if (!g.over) for (const q of p.ghosts.values()) { const b = g.byId.get(q.id); if (!b || !R.canSee(g, 0, b)) L.push({ y: V(q.x, q.y)[1] - 2, f: () => drawB(q, q.seen || 0.01) }); }
    for (const u of g.units) if (!u.hide && (u.o === 0 || g.over || R.sees(g, 0, u.x, u.y))) L.push({ y: V(u.x, u.y)[1] + 8, f: () => drawU(u) });
    for (const u of g.units) if (u.o === 0 && u.task) { const t = u.task, d = B[t.k], [x, y] = V((t.cx + d.w / 2) * C, (t.cy + d.h / 2) * C); L.push({ y, f: () => { c.save(); c.translate(x, y); c.globalAlpha = 0.45; A.bld(c, t.k, 0, d.w * C - 3, d.h * C - 3, {}); c.restore(); } }); }
    L.sort((a, b) => a.y - b.y); for (const q of L) q.f(); effects(); fog(dt); over();
  }
  function effects() {
    for (const s of g.shots) if (R.sees(g, 0, s.x, s.y)) { const [x, y] = V(s.x, s.y), z = Math.sin(Math.min(1, s.t / s.dur) * Math.PI) * 26; A.el(c, x, y, 4, 3, '#3d211c66'); A.el(c, x, y - z, 4.6, 4.6, '#2a1a22'); A.el(c, x - 1, y - z - 1, 2.4, 2.4, '#ffd36b'); }
    for (const f of g.fx) {
      if (!g.over && !R.sees(g, 0, f.x, f.y)) continue; const q = f.t / f.life, [x, y] = V(f.x, f.y); c.globalAlpha = 1 - q;
      if (f.k === 'trace') { const [a, b] = V(f.x2, f.y2); A.line(c, f.o ? '#ffc2a8' : '#e8f6ff', 1.6 * f.w, x + (a - x) * q * 0.6, y + (b - y) * q * 0.6, a, b); A.el(c, x, y, 3.4, 3.4, '#fff3b8'); }
      if (f.k === 'slash') { const [a, b] = V(f.x2, f.y2); A.poly(c, '#fff', a - 7, b, a, b - 3, a + 7, b, a, b + 3); A.poly(c, '#fff', a, b - 7, a + 3, b, a, b + 7, a - 3, b); }
      if (f.k === 'muzzle') A.el(c, x, y, 8 * (1 - q * 0.4), 8 * (1 - q * 0.4), '#ffe38a');
      if (f.k === 'blast') { A.el(c, x, y, f.r * (0.6 + 0.5 * q), f.r * (0.55 + 0.45 * q), '#ff9a3c'); A.el(c, x, y, f.r * 0.6 * (1 - q * 0.5), f.r * 0.55 * (1 - q * 0.5), '#ffe9a0'); }
      if (f.k === 'die') { for (let i = 0; i < 6; i++) { const a = i * 1.05 + f.x, d = q * 15 + 3; A.box(c, x + Math.cos(a) * d - 2.5, y + Math.sin(a) * d - 2.5, 5, 5, i % 2 ? A.TEAM[f.o].m : '#3a3440', 1); } A.el(c, x, y, 9 * (1 - q), 9 * (1 - q), '#ffd98a'); }
      if (f.k === 'boom') { for (let i = 0; i < 12; i++) { const a = i * 0.524, d = q * f.r * 1.5; A.box(c, x + Math.cos(a) * d - 4, y + Math.sin(a) * d - 4, 8, 8, i % 3 ? '#5c5260' : A.TEAM[f.o].m, 2); } A.el(c, x, y, f.r * (1.1 - q * 0.6), f.r * (1 - q * 0.6), '#ff9a3c'); A.el(c, x, y, f.r * 0.6 * (1 - q), f.r * 0.6 * (1 - q), '#fff0b8'); }
      if (f.k === 'ring' && f.o === 0) { c.globalAlpha = 1; pulse(x, y, f.r * 1.4, q, '#eaffc9'); }
      c.globalAlpha = 1;
    }
  }
  function over() { // 迷霧上面的提示
    for (const q of g.p[0].pops) { const t = g.t - q.t, [x, y] = V(q.x, q.y); c.globalAlpha = 1 - t * t; text('+' + q.n, x, y - 10 - t * 20, q.n > 11 ? 16 : 13, q.n > 11 ? '#ffd84a' : '#8ffbec', '#1e111e'); c.globalAlpha = 1; }
    marks = marks.filter(m => clock - m.t < m.life); for (const m of marks) { if (m.path) { c.globalAlpha = Math.min(1, (m.life - clock + m.t) * 2); c.strokeStyle = '#eaffc9'; c.lineWidth = 2.5; c.setLineDash([8, 8]); c.lineDashOffset = -clock * 40; c.beginPath(); m.path.forEach((q, i) => { const [x, y] = V(q[0], q[1]); c[i ? 'lineTo' : 'moveTo'](x, y); }); c.stroke(); c.setLineDash([]); c.globalAlpha = 1; continue; } const [x, y] = V(m.x, m.y); pulse(x, y, m.r, (clock - m.t) / m.life, m.f); if (m.life > 1) pulse(x, y, m.r, ((clock - m.t) * 1.6) % 1, m.f); }
    const r = g.p[0].rally; if (r) { const [x, y] = V(r.x, r.y); A.line(c, '#eaffc9', 2, x, y, x, y - 20); A.poly(c, '#2f7df0', x, y - 20, x + 13, y - 16, x, y - 11); }
    if (press && press.box) { c.fillStyle = '#eaffc922'; c.strokeStyle = '#eaffc9'; c.lineWidth = 1.5; const [a, b] = V(press.x, press.y), [d, e] = V(press.x2, press.y2); c.fillRect(Math.min(a, d), Math.min(b, e), Math.abs(a - d), Math.abs(b - e)); c.strokeRect(Math.min(a, d), Math.min(b, e), Math.abs(a - d), Math.abs(b - e)); }
    if (cardDrag && cardDrag.on && U[cardDrag.k]) { const [x, y] = V(cardDrag.x, cardDrag.y); c.save(); c.translate(x, y); c.strokeStyle = '#eaffc9'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 20, 0, 7); c.stroke(); c.scale(1.5, 1.5); c.rotate(VA(0)); A.unit(c, cardDrag.k, 0, {}); c.restore(); text('練好後派到這裡', x, y - 32, 13, '#fff', '#1e111e'); }
  }
  // ---------- 蓋房子的預覽 ----------
  function snap(kd, x, y) { if (B[kd].base) { const s = g.sites.filter(t => !g.block[R.cellOf(t.x, t.y)]).sort((a, b) => R.hyp(a.x - x, a.y - y) - R.hyp(b.x - x, b.y - y))[0]; return s ? [s.cx, s.cy] : null; } const d = B[kd]; const a = Math.round(x / C - d.w / 2), b = Math.round(y / C - d.h / 2); if (!R.canPlace(g, 0, kd, a, b)) return [a, b]; let best = [a, b], bd = 9; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (i * i + j * j < bd && !R.canPlace(g, 0, kd, a + i, b + j)) { bd = i * i + j * j; best = [a + i, b + j]; } return best; } // 放不下就吸到附近放得下的地方
  function placeHint() {
    const d = B[mode], q = 0.5 + 0.5 * Math.sin(clock * 5);
    if (B[mode].base) for (const s of g.sites) if (!g.block[R.cellOf(s.x, s.y)]) { const [x, y] = V(s.x, s.y); c.globalAlpha = 0.5 + q * 0.4; c.strokeStyle = '#eaffc9'; c.lineWidth = 4; c.beginPath(); c.roundRect(x - 34, y - 34, 68, 68, 10); c.stroke(); c.globalAlpha = 1; }
    if (!d.base && !d.far) { c.fillStyle = '#eaffc91c'; c.beginPath(); for (const b of g.blds) if (b.o === 0 && b.up && B[b.k].base) { const [x, y] = V(b.x, b.y); c.moveTo(x + D.buildRange, y); c.arc(x, y, D.buildRange, 0, 7); } c.fill('nonzero'); }
    if (!mouse || !mouse.on) return; const s = snap(mode, mouse.x, mouse.y); if (!s) return; const e = R.canPlace(g, 0, mode, s[0], s[1]) || (g.p[0].gold < d.cost ? '錢不夠' : null), [x, y] = V((s[0] + d.w / 2) * C, (s[1] + d.h / 2) * C), w = d.w * C, h = d.h * C;
    c.save(); c.translate(x, y); c.fillStyle = e ? '#ff5a4a77' : '#8dff9a66'; c.fillRect(-w / 2, -h / 2, w, h); c.globalAlpha = 0.7; A.bld(c, mode, 0, w - 3, h - 3, {}); c.globalAlpha = 1; if (d.range) { c.strokeStyle = '#eaffc9aa'; c.lineWidth = 1.5; c.beginPath(); c.arc(0, 0, d.range, 0, 7); c.stroke(); } c.restore(); if (e) text(e, x, y - h / 2 - 12, 14, '#fff', '#8a1f1f');
  }

  // ---------- 操作 ----------
  let forced = false, tapAt = { t: -9, x: 0, y: 0, ids: [] }, oneShot = false; // 用兵種鈕選的，派出去就自動取消選取，下一下點地圖就是其他人
  const army = () => g.units.filter(u => u.o === 0 && u.k !== 'wrk' && !u.dead);
  const picked = () => [...sel].filter(i => { const u = g.byId.get(i); return u && !u.dead; }), squad = () => { const l = picked(); return l.length ? l : army().filter(u => !u.ms).map(u => u.id); }; // 沒選＝全軍（派去做別的事的不算）
  let msgT = 0; function toast(s) { $('msg').textContent = s; $('msg').className = 'on'; msgT = 1.8; }
  function tip(k2) { const d = U[k2] || B[k2] || D.ups[k2]; $('tip').textContent = k2 === 'wrk' ? `自己會採礦，每趟帶回 ${Math.round(D.eco.load * (1 + D.ups.inc.gain * g.p[0].lv.inc))}（金礦雙倍）。蓋房子也是他去。` : d ? d.tip : ''; }
  function doTrain(kd, to) { const e = R.train(g, 0, kd, to); if (e) { toast(e); bump(kd, true); } else { snd('ok'); bump(kd); if (to) marks.push({ x: to.x, y: to.y, r: 26, t: clock, life: 0.7, f: '#8fc2ff' }); done.add('train'); } tip(kd); ui(); }
  function bump(id, bad) { const b = $('k-' + id); if (b && b.animate && !still) b.animate(bad ? [{ translate: '-4px' }, { translate: '4px' }, { translate: '0' }] : [{ scale: 0.94 }, { scale: 1 }], 160); }
  function doPlace(x, y) { const kd = mode, s = snap(kd, x, y), e = s ? R.build(g, 0, kd, s[0], s[1]) : '沒有空的礦區了'; if (e) { toast(e); return false; } snd('ok'); mode = null; done.add('build'); toast(`工兵去蓋${B[kd].name}了`); ui(); return true; }
  function command(x, y) {
    const own = picked().length > 0, ids = squad(); if (!ids.length) return false; let e = null, bd = 26;
    for (const q of [...g.units.filter(u => u.o === 1 && R.sees(g, 0, u.x, u.y)), ...g.blds.filter(b => b.o === 1 && R.canSee(g, 0, b))]) { const d = q.b ? Math.max(0, R.gap({ x, y, b: 1 }, q)) : R.hyp(q.x - x, q.y - y) - q.r; if (d < bd * (q.b ? 0.2 : 1)) { bd = Math.max(0.1, d); e = q; } }
    if (e) { R.attack(g, 0, ids, e.id); marks.push({ x: e.x, y: e.y, r: e.r + 16, t: clock, life: 0.7, f: '#ff6a5a' }); } else { R.order(g, 0, ids, x, y); marks.push({ x, y, r: 26, t: clock, life: 0.6, f: '#eaffc9' }); }
    { const l = ids.map(i => g.byId.get(i)), n = l.length, sx = l.reduce((s, u) => s + u.x, 0) / n, sy = l.reduce((s, u) => s + u.y, 0) / n, a = R.freeNear(g, sx, sy), z = R.freeNear(g, x, y), sn = l.every(u => U[u.k].raider) && R.hyp(z.x - a.x, z.y - a.y) > 260 ? 1 : 0; marks = marks.filter(m => !m.path); if (R.hyp(z.x - a.x, z.y - a.y) > 60) marks.push({ path: R.path(g, a.x, a.y, z.x, z.y, sn), t: clock, life: 1.8 }); for (const u of l) { u.ms = own && n < army().length; u.msT = 0; } if (own && oneShot) { sel.clear(); oneShot = false; toast(`${n} 個出發了，其他人原地待命`); } }
    forced = false; done.add('order'); snd('go'); return true;
  }
  function selectAll() { const m = army().filter(u => u.ms); for (const u of m) u.ms = false; sel.clear(); oneShot = false; forced = true; mode = null; if (m.length) toast(`派出去的 ${m.length} 個也算進來了`); snd('sel'); ui(); }
  function pickKind(kd) { mode = null; const l = army().filter(u => u.k === kd); if (!l.length) return toast(`還沒有${U[kd].name}`); if (picked().length === l.length && picked().every(i => g.byId.get(i).k === kd)) sel.clear(); else { sel = new Set(l.map(u => u.id)); oneShot = true; } snd('sel'); tip(kd); ui(); }
  function retreat() { const ids = squad(), h = g.blds.filter(b => b.o === 0 && b.k === 'hq')[0]; if (!ids.length || !h) return toast('沒有部隊'); R.order(g, 0, ids, h.x + 62, h.y, 'move'); marks.push({ x: h.x + 62, y: h.y, r: 34, t: clock, life: 0.7, f: '#ffd36b' }); toast('撤退回基地'); }
  cv.addEventListener('pointerdown', e => { if (!running || auto) return; const p = toWorld(e); mouse = p; if (e.button === 2) { command(p.x, p.y); return; } if (e.button) return; cv.setPointerCapture(e.pointerId); press = { x: p.x, y: p.y, sx: p.sx, sy: p.sy, x2: p.x, y2: p.y, box: false }; });
  cv.addEventListener('pointermove', e => { const p = toWorld(e); mouse = p; if (press) { press.x2 = p.x; press.y2 = p.y; if (!mode && Math.abs(p.sx - press.sx) + Math.abs(p.sy - press.sy) > 12) press.box = true; } });
  cv.addEventListener('pointerleave', () => { if (!press) mouse = null; });
  cv.addEventListener('pointercancel', () => { press = null; });
  cv.addEventListener('pointerup', e => {
    if (!press) return; const q = press, p = toWorld(e); press = null; if (!running) return; if (mode) { doPlace(p.x, p.y); if (e.pointerType !== 'mouse') mouse = null; return; }
    if (q.box) { const a = Math.min(q.x, q.x2), b = Math.max(q.x, q.x2), d = Math.min(q.y, q.y2), f = Math.max(q.y, q.y2), l = army().filter(u => u.x > a - 6 && u.x < b + 6 && u.y > d - 6 && u.y < f + 6); oneShot = false; if (l.length) { sel = new Set(l.map(u => u.id)); snd('sel'); } else sel.clear(); ui(); return; }
    const own = e.pointerType === 'mouse' && !forced && army().map(u => [R.hyp(u.x - p.x, u.y - p.y) - u.r, u]).sort((a, b) => a[0] - b[0])[0]; // 滑鼠點自己的兵＝選那一小隊；剛按過「全軍」就一定是下命令
    const dbl = clock - tapAt.t < 0.35 && R.hyp(tapAt.x - p.x, tapAt.y - p.y) < 25; tapAt = { t: clock, x: p.x, y: p.y, ids: dbl ? tapAt.ids : squad() }; if (dbl && tapAt.ids.length) { R.order(g, 0, tapAt.ids, p.x, p.y, 'move'); marks.push({ x: p.x, y: p.y, r: 34, t: clock, life: 0.7, f: '#ffd36b' }); toast('直接走過去，路上不打'); return; } // 連點兩下＝只走不打
    if (own && own[0] < 3) { const u = own[1]; sel = new Set(army().filter(v => R.hyp(v.x - u.x, v.y - u.y) < 75).map(v => v.id)); snd('sel'); done.add('select'); ui(); return; }
    if (!command(p.x, p.y)) toast('還沒有部隊，先點「槍兵」練兵');
  });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  $('panel').addEventListener('pointerdown', e => { const b = e.target.closest('[data-k]'); if (!b || !running || auto || b.dataset.type === 'up') return; cardDrag = { k: b.dataset.k, type: b.dataset.type, x0: e.clientX, y0: e.clientY, on: false, hold: 0 }; });
  addEventListener('pointermove', e => { if (!cardDrag) return; const p = toWorld(e); if (!cardDrag.on && Math.abs(e.clientX - cardDrag.x0) + Math.abs(e.clientY - cardDrag.y0) > 14) { cardDrag.moved = true; if (cardDrag.type === 'bld') { mode = cardDrag.k; } } cardDrag.on = cardDrag.moved && p.on; cardDrag.x = p.x; cardDrag.y = p.y; if (cardDrag.type === 'bld') mouse = p; });
  addEventListener('pointerup', e => { const q = cardDrag; if (!q) return; cardDrag = null; if (!q.moved) { if (q.rep) dragged = clock; return; } dragged = clock; if (!q.on) { if (q.type === 'bld') mode = null; return; } if (q.type === 'bld') { if (!doPlace(q.x, q.y)) mode = null; if (e.pointerType !== 'mouse') mouse = null; } else if (q.k === 'wrk') doTrain('wrk'); else doTrain(q.k, { x: q.x, y: q.y }); });
  addEventListener('pointercancel', () => { cardDrag = null; });
  function holding(dt) { const q = cardDrag; if (!q || q.moved || q.type !== 'unit') return; if ((q.hold += dt) > 0.4) { q.hold -= 0.16; q.rep = true; dragged = clock; const e = R.train(g, 0, q.k); if (e) { if (!q.told) { q.told = true; toast(e); } } else { snd('ok'); bump(q.k); } ui(); } } // 按住不放＝一直練
  let dragged = -9;
  function press2(kd, type) { if (!running || auto) return; if (type === 'unit') { mode = null; doTrain(kd); } else if (type === 'bld') { if (mode === kd) mode = null; else { const need = B[kd].need; if (need && !R.has(g, 0, need)) return toast(`要先蓋${B[need].name}`); mode = kd; toast(g.p[0].gold < B[kd].cost ? `還差 ${Math.ceil(B[kd].cost - g.p[0].gold)}，先選好位置，錢夠再點` : B[kd].base ? '點一個發亮的礦區' : `點地圖，決定${B[kd].name}蓋在哪`); } tip(kd); ui(); } else { const e = R.upgrade(g, 0, kd); if (e) { toast(e); bump(kd, true); } else { snd('ok'); bump(kd); done.add('up'); } tip(kd); ui(); } }
  const ICON = 92;
  function card(kd, type, key) { const d = U[kd] || B[kd] || D.ups[kd]; return `<button class="card ${type}" id="k-${kd}" data-k="${kd}" data-type="${type}"><i class="prog"></i>${type === 'up' ? '<span class="sub"></span>' : `<canvas width="${ICON * 2}" height="${ICON * 2}"></canvas>`}<span class="nm">${d.name}</span><span class="ct"></span><em></em>${keys ? `<kbd>${key}</kbd>` : ''}</button>`; }
  const KEY = {}; const mk = (l, type, ks) => l.map((kd, i) => { KEY[ks[i].toLowerCase()] = [kd, type]; return card(kd, type, ks[i]); }).join('');
  $('ups').innerHTML = mk(D.cards.ups, 'up', ['U', 'I']); $('units').innerHTML = D.cards.units.map((kd, i) => { const t = U[kd] ? 'unit' : 'bld', q = kd === 'art' ? '4' : String(i + 1); if (kd !== 'art') KEY[q] = [kd, t]; return card(kd, t, q); }).join(''); $('blds').innerHTML = mk(D.cards.blds, 'bld', ['Q', 'W', 'E']);
  $('kinds').innerHTML = ['gun', 'fast', 'art'].map(kd => `<button class="kind" data-kind="${kd}" aria-label="只選${U[kd].name}"><canvas width="72" height="72"></canvas><b>0</b></button>`).join('');
  for (const b of document.querySelectorAll('.kind')) { const q = b.querySelector('canvas').getContext('2d'); q.translate(b.dataset.kind === 'art' ? 30 : 36, 36); q.scale(2.1, 2.1); A.unit(q, b.dataset.kind, 0, {}); b.onclick = () => running && !auto && pickKind(b.dataset.kind); }
  for (const b of document.querySelectorAll('.card')) { const kd = b.dataset.k, x = b.querySelector('canvas'); b.onclick = () => { if (clock - dragged > 0.15) press2(kd, b.dataset.type); }; b.onpointerenter = () => tip(kd); if (!x) continue; const q = x.getContext('2d'); q.translate(ICON, ICON); if (U[kd]) { q.scale(5, 5); q.rotate(-0.6); q.translate(kd === 'art' ? -4 : -1, 0); A.unit(q, kd, 0, {}); } else { const d = B[kd], s = 126 / Math.max(d.w * C, d.h * C); q.translate(0, 14); q.scale(s, s); A.bld(q, kd, 0, d.w * C, d.h * C, { ang: -0.5 }); } }
  $('all').onclick = () => running && !auto && selectAll(); $('back').onclick = () => running && !auto && retreat(); $('feed').onclick = e => { const d = e.target.closest('[data-x]'); if (d && running && !auto && d.className === 'alarm') { sel.clear(); command(+d.dataset.x, +d.dataset.y); toast('全軍趕過去'); } }; $('pause').onclick = () => (running ? pause() : started && !g.over && resume());
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const q = e.key.toLowerCase();
    if (q === ' ' || q === 'p') { if (started && !g.over) { e.preventDefault(); running ? pause() : resume(); } return; } if (!running || auto) return;
    if (q === 'escape') { mode = null; sel.clear(); ui(); } else if (q === 'a') selectAll(); else if (q === 's') retreat(); else if (q === '4') R.has(g, 0, 'lab') ? press2('art', 'unit') : g.blds.some(b => b.o === 0 && b.k === 'lab') ? toast('研究所蓋好就能練砲車') : press2('lab', 'bld'); else if (q === 'u') press2(R.upCost(g, 0, 'inc') == null ? 'atk' : 'inc', 'up'); else if (KEY[q]) press2(...KEY[q]);
  });

  // ---------- 聲音：簡單合成 ----------
  let ac = null, mute = store.get('rts-mute', '0') === '1', lastS = {};
  function snd(kd) { if (mute || !ac) return; const t = ac.currentTime; if (t - (lastS[kd] || 0) < ({ shot: 0.07, boom: 0.12 }[kd] || 0.05)) return; lastS[kd] = t; const o = ac.createOscillator(), a = ac.createGain(), S = { ok: ['triangle', 520, 780, 0.09, 0.08], sel: ['sine', 660, 660, 0.05, 0.06], go: ['triangle', 440, 330, 0.09, 0.07], shot: ['square', 900, 180, 0.05, 0.018], boom: ['sawtooth', 130, 34, 0.32, 0.07], good: ['triangle', 520, 1040, 0.22, 0.08], bad: ['square', 300, 190, 0.3, 0.05] }[kd]; o.type = S[0]; o.frequency.setValueAtTime(S[1], t); o.frequency.exponentialRampToValueAtTime(S[2], t + S[3]); a.gain.setValueAtTime(S[4], t); a.gain.exponentialRampToValueAtTime(0.0005, t + S[3] + 0.05); o.connect(a).connect(ac.destination); o.start(t); o.stop(t + S[3] + 0.08); }
  $('mute').onclick = () => { mute = !mute; store.set('rts-mute', mute ? '1' : '0'); ui(); };

  // ---------- 介面 ----------
  const set = (el, p, v) => { if (el[p] !== v) el[p] = v; }, mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  function ui() {
    const p = g.p[0], inc = R.income(g, 0), wk = R.workers(g, 0), cap = R.mines(g, 0), hid = g.units.some(u => u.o === 0 && u.hide), ov = D.overload;
    set($('gold'), 'textContent', String(Math.floor(p.gold))); set($('rate'), 'textContent', `每秒 +${inc.toFixed(1)}`); set($('rate'), 'className', hid ? 'bad' : g.t - (p.upT || -9) < 1.2 ? 'up' : '');
    set($('wk'), 'textContent', `工兵 ${wk}/${cap}`); set($('wk'), 'className', wk < cap ? 'low' : ''); set($('pop'), 'textContent', `兵力 ${R.pop(g, 0)}/${R.popMax(g, 0)}`); set($('time'), 'textContent', mmss(g.t));
    const ev = g.events.find(e => !e.done), hq = [0, 1].map(o => g.blds.find(b => b.o === o && b.k === 'hq')), pc = o => Math.max(0, Math.ceil((hq[o] ? hq[o].hp / hq[o].max : 0) * 100)); set($('ev'), 'textContent', ev ? (ev.at - g.t < 40 ? `${ev.name}　${Math.ceil(ev.at - g.t)} 秒` : '') : g.t >= ov.at ? `主基地 你 ${pc(0)}%（基地 ${R.hqs(g, 0).filter(b => b.up).length}）　敵 ${pc(1)}%（${R.hqs(g, 1).filter(b => b.up).length}）` : ov.at - g.t < 40 ? `${ov.name}　${Math.ceil(ov.at - g.t)} 秒` : ''); set($('mute'), 'textContent', mute ? '開聲音' : '靜音');
    for (const u of g.units) if (u.ms && u.o === 0) { if (u.ord.t === 'idle' && !u.tgt) { if ((u.msT = (u.msT || 0) + 0.12) > 3) u.ms = false; } else u.msT = 0; }
    const hasLab = R.has(g, 0, 'lab'); if (mode === 'lab' && g.blds.some(b => b.o === 0 && b.k === 'lab')) mode = null; $('k-lab').hidden = hasLab; $('k-art').hidden = !hasLab;
    for (const b of document.querySelectorAll('.card')) {
      const kd = b.dataset.k, t = b.dataset.type; let bad, cost, prog = 0, n = 0, no = '';
      if (t === 'unit') { cost = U[kd].cost; const e = R.canTrain(g, 0, kd); bad = !!e; no = e && e.startsWith('要先') ? e.slice(3) : ''; for (const q of g.blds) if (q.o === 0) q.q.forEach((it, i) => { if (it.k === kd) { n++; if (!i) prog = Math.max(prog, q.qt / it.time); } }); }
      else if (t === 'bld') { cost = B[kd].cost; no = B[kd].need && !R.has(g, 0, B[kd].need) ? B[B[kd].need].name : ''; bad = !!no || p.gold < cost; }
      else { const u = D.ups[kd], lv = p.lv[kd]; b.hidden = (R.upCost(g, 0, 'inc') == null) !== (kd === 'atk'); cost = R.upCost(g, 0, kd); const e = R.canUp(g, 0, kd); bad = !!e; no = e && e.startsWith('要先') ? e.slice(3) : ''; if (p.doing && p.doing.k === kd) prog = p.doing.t / p.doing.time; const w = Math.max(inc / (1 + u.gain * lv), Math.min(wk, cap) * D.eco.rate * 0.8) * u.gain, bk = cost / Math.max(0.1, w), left = ov.at + 30 - g.t; set(b.querySelector('.nm'), 'textContent', u.name); set(b.querySelector('.sub'), 'textContent', cost == null ? '已經滿級' : kd === 'atk' ? '全軍傷害 +10%' : bk > left ? '太晚了，回不了本' : `每秒 +${w.toFixed(1)}，${Math.round(bk)} 秒回本`); set(b.querySelector('em'), 'textContent', lv ? lv + ' 級' : ''); if (cost == null) no = '滿級'; }
      set(b.querySelector('.ct'), 'textContent', no ? (no === '滿級' ? no : '需' + no) : String(cost)); if (t !== 'up') set(b.querySelector('em'), 'textContent', n ? '×' + n : ''); b.querySelector('.prog').style.transform = `scaleX(${prog})`; set(b, 'className', `card ${t}${bad ? ' bad' : ''}${no ? ' lock' : ''}${mode === kd ? ' on' : ''}`);
    }
    const L = army(), pk = picked(), ms = L.filter(u => u.ms).length, cm = {}; for (const i of pk) { const u = g.byId.get(i); cm[u.k] = (cm[u.k] || 0) + 1; }
    set($('all'), 'textContent', ms && !pk.length ? `全軍 ${L.length - ms}+${ms}` : `全軍 ${L.length}`); set($('all'), 'className', pk.length ? 'cmd' : 'cmd on'); for (const b of document.querySelectorAll('.kind')) { const kd = b.dataset.kind, n = L.filter(u => u.k === kd).length; set(b.querySelector('b'), 'textContent', String(n)); set(b, 'className', `kind${n ? '' : ' none'}${cm[kd] ? ' on' : ''}`); }
    if (mode) set($('tip'), 'textContent', B[mode].tip); else if (pk.length) set($('tip'), 'textContent', `只選了 ${Object.entries(cm).map(([q, v]) => `${U[q].name} ${v}`).join('、')}。點地圖派他們去，按「全軍」取消。`); else if ($('tip').textContent.startsWith('只選了')) set($('tip'), 'textContent', '');
    const h = hint(); set($('coach'), 'textContent', h); set($('coach'), 'hidden', !h);
    for (; seenLog < g.log.length; seenLog++) { const l = g.log[seenLog]; if (l.o !== 0) continue; feed.push({ ...l, c: clock }); if (l.k === 'alarm' || l.k === 'lost') { snd('bad'); marks.push({ x: l.x, y: l.y, r: 60, t: clock, life: 2.4, f: '#ff5a4a' }); } if (l.k === 'good' || l.k === 'event') snd('good'); }
    feed = feed.filter(l => clock - l.c < 5).slice(-3); const key = feed.map(l => l.c + l.s).join(); if ($('feed').dataset.k !== key) { $('feed').dataset.k = key; $('feed').innerHTML = feed.map(l => `<div class="${l.k}" ${l.x ? `data-x="${l.x}" data-y="${l.y}"` : ''}>${l.s}</div>`).join(''); }
  }
  const done = new Set();
  let adv = null, advAt = {}; // 看情況的提醒：顯示 7 秒，同一條隔 50 秒
  function hint() {
    if (auto) return auto.why || ''; if (!running) return '';
    const n = { army: 0, gun: 0, fast: 0, art: 0, foe: {}, bar: g.blds.some(b => b.o === 0 && b.k === 'bar') || g.units.some(u => u.o === 0 && u.task), bars: g.blds.filter(b => b.o === 0 && b.k === 'bar').length, bases: g.blds.filter(b => b.o === 0 && B[b.k].base).length + g.units.filter(u => u.o === 0 && u.task && B[u.task.k].base).length };
    for (const u of g.units) { if (u.k === 'wrk') continue; if (u.o === 0) { n.army++; n[u.k]++; } else if (R.sees(g, 0, u.x, u.y)) n.foe[u.k] = (n.foe[u.k] || 0) + 1; } for (const b of g.blds) if (b.o === 0) n.army += b.q.filter(q => q.k !== 'wrk').length;
    if (!done.has('order')) for (const h of D.hints) if (h.when(g, R, n)) return h.text;
    if (adv && g.t - adv.t < 7) return adv.text; if (adv && g.t - adv.t < 11) return ''; if (diff === 'hard' || g.t < 40) return '';
    for (const h of D.advice) if (g.t - (advAt[h.id] ?? -99) > 50 && h.when(g, R, n)) { advAt[h.id] = g.t; adv = { t: g.t, text: h.text }; return h.text; } return '';
  }

  // ---------- 開始／暫停／結算 ----------
  const seg = () => `<div class="seg" id="diffs">${Object.entries(D.diffs).map(([d, v]) => `<button data-d="${d}" class="${d === diff ? 'on' : ''}">${v.name}</button>`).join('')}</div>`;
  function show(html, go) { $('box').innerHTML = html; $('veil').hidden = false; $('veil').scrollTop = 0; for (const b of $('box').querySelectorAll('[data-d]')) b.onclick = () => { diff = b.dataset.d; store.set('rts-diff', diff); for (const x of b.parentNode.children) x.className = x === b ? 'on' : ''; }; $('go').onclick = go; $('go').focus({ preventScroll: true }); }
  function start(seed, d, opt = {}) { g = R.make(seed ?? (Math.random() * 1e9) | 0, d || diff); const first = !opt.auto && store.get('rts-n', '0') === '0' && (d || diff) === 'easy'; if (!opt.auto) store.set('rts-n', '1'); bot = AI ? AI.make(g, 1, { diff: d || diff, style: opt.style || (first ? 'macro' : undefined) }) : null; auto = opt.auto && AI ? AI.make(g, 0, { diff: 'hard', style: opt.auto, talk: true }) : null; sel = new Set(); mode = null; marks = []; feed = []; seenLog = 0; done.clear(); adv = null; advAt = {}; oneShot = false; forced = false; fogA.fill(1); started = true; $('demo').hidden = !auto; paintGround(); resume(); }
  function resume() { $('veil').hidden = true; running = true; last = 0; set($('pause'), 'textContent', '暫停'); if (!ac) try { ac = new AudioContext(); } catch {} }
  function pause() { running = false; show(`<h1>暫停</h1><button class="go" id="go">繼續</button><button class="alt" id="quit">重新開始</button>`, resume); $('quit').onclick = intro; }
  function intro() { running = false; show(D.intro.replace('<!--seg-->', seg()) + `<button class="go" id="go">開始</button>${AI ? '<button class="alt" id="watch">先看電腦打一場</button>' : ''}`, () => start()); if ($('watch')) $('watch').onclick = () => start(D.demoSeed, 'normal', { auto: D.demoStyle || 'macro' }); }
  function chart(key, name) { const a = g.p[0].hist, b = g.p[1].hist, m = Math.max(1, ...a.map(q => q[key]), ...b.map(q => q[key])), P = l => l.map((q, i) => `${(i / Math.max(1, l.length - 1) * 300).toFixed(1)},${(92 - q[key] / m * 84).toFixed(1)}`).join(' '); return `<figure><h2>${name}</h2><svg viewBox="0 0 300 96" class="ch" role="img" aria-label="${name}"><line x1="0" y1="93" x2="300" y2="93"/><polyline points="${P(b)}" class="e"/><polyline points="${P(a)}" class="m"/></svg></figure>`; }
  function reason(win) { // 一句話說為什麼：找出從哪一刻開始拉開
    const a = g.p[0].hist, b = g.p[1].hist, n = Math.min(a.length, b.length), sg = win ? 1 : -1, since = k2 => { let i = n - 1; while (i >= 0 && sg * (a[i][k2] - b[i][k2]) > 0.08 * Math.max(a[i][k2], b[i][k2])) i--; return i + 1 < n - 3 ? a[i + 1].t : null; }, ta = since('army'), ti = since('inc'), idle = a.slice(-14).reduce((s, q) => s + q.gold, 0) / Math.max(1, Math.min(14, n)), nb = o => R.hqs(g, o).filter(q => q.up).length;
    if (g.byTime) return win ? (nb(0) > nb(1) ? '核心過載時你的基地比較多，主基地撐得比他久。' : '核心過載時，你的主基地剩的血比較多。') : nb(0) < nb(1) ? '核心過載時他的基地比較多，掉血慢一半。最後一分鐘多保住一座分基地就會反過來。' : '核心過載時，你的主基地剩的血比較少。';
    if (win) return ta != null && (ti == null || ti >= ta) ? `從 ${mmss(ta)} 開始，你的兵就一直比他多。` : ti != null ? `從 ${mmss(ti)} 開始，你的收入就一直比他高，後面兵越打越多。` : '兵沒有比他多，是抓對時間打進去的。';
    if (idle > 280) return `最後一分鐘你平均還留著 ${Math.round(idle)} 水晶沒花。多蓋兵營，把錢變成兵。`; if (ti != null && (ta == null || ti <= ta)) return `從 ${mmss(ti)} 開始，他的收入就一直比你高。早點補工兵、升級採集、開分基地。`; if (ta != null) return `${mmss(ta)} 之後，你的兵就一直比他少。打輸一仗先撤退，補滿再打。`;
    const m = {}; for (const u of g.units) if (u.o === 1 && u.k !== 'wrk') m[u.k] = (m[u.k] || 0) + U[u.k].cost; const top = Object.keys(m).sort((x, y) => m[y] - m[x])[0], c2 = top && Object.keys(U).find(q => U[q].good && U[q].good.includes(top)); return top ? `他最後主力是${U[top].name}，下次多出${U[c2].name}去剋他。` : '最後那波沒擋住。';
  }
  function ending() { running = false; const win = g.over === 'win', s = g.p[0].stats, e = g.p[1].stats, was = !!auto; auto = null; $('demo').hidden = true; show(`<h1>${was ? '示範結束' : win ? '你贏了' : '基地被攻破了'}</h1><p class="why">${reason(win)}</p><p>${mmss(g.t)} 結束。對手這場是<b>${bot ? bot.label : ''}</b>。</p><div class="two">${chart('inc', '每秒收入')}${chart('army', '兵力')}</div><p class="lg"><b class="m">你</b><b class="e">敵人</b></p><dl><div><dt>採到的水晶</dt><dd>${Math.round(s.mined)} <small>敵 ${Math.round(e.mined)}</small></dd></div><div><dt>損失</dt><dd>${s.lost} <small>敵 ${e.lost}</small></dd></div></dl>${seg()}<button class="go" id="go">${was ? '換我玩' : '再打一場'}</button>`, () => start()); }
  $('fast').onclick = () => { speed = speed === 1 ? 2.5 : 1; $('fast').textContent = speed === 1 ? '快轉' : '正常速度'; }; $('skip').onclick = () => { auto = null; speed = 1; $('demo').hidden = true; intro(); };
  let last = 0, acc = 0, uiT = 0, shotN = 0;
  function frame(now) {
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now; clock += dt;
    if (running) { holding(dt); acc += dt * (auto ? speed : 1); while (acc >= 1 / 30 && !g.over) { acc -= 1 / 30; if (bot) bot.think(1 / 30); if (auto) auto.think(1 / 30); R.step(g, 1 / 30); } for (const f of g.fx) if (!f.heard) { f.heard = 1; if (R.sees(g, 0, f.x, f.y)) snd(f.k === 'boom' || f.k === 'blast' ? 'boom' : 'shot'); } if (g.over) { ui(); scene(dt); ending(); } }
    if (msgT > 0 && (msgT -= dt) <= 0) $('msg').className = ''; if ((uiT -= dt) <= 0) { uiT = 0.12; ui(); }
    if (W) scene(dt); requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden && running && !auto) pause(); });
  window.__rts = { get g() { return g; }, get bot() { return bot; }, get sel() { return sel; }, get mode() { return mode; }, start, ui, scr(x, y) { const r = cv.getBoundingClientRect(), [a, b] = V(x, y); return [r.left + ox + a * k, r.top + oy + b * k]; } }; // 測試用
  size(); ui(); intro(); requestAnimationFrame(frame);
}
