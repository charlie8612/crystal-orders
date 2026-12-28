// 外皮「原本」：v0.11 的畫法，從 game.js 原樣搬過來，網址加 ?skin=old 就用這一份。要換外皮看 skin.js 的檔頭，那裡寫了每個函式什麼時候被叫、要畫什麼。
(function (root) {
  const A = root.ART, R = root.RTS, K = root.CARDS, S = K.S, D = R.D, U = D.units, B = D.blds, RACE = K.race, { C, GX, GY, W: WW, H: WH } = R;
  const cvs = () => document.createElement('canvas'), ground = cvs(), back = cvs(), fogM = cvs(), PAD = 26, FONT = '"Chakra Petch","Noto Sans TC",sans-serif';
  let v = null, c = null, gk = 1; // v：game.js 每一格更新的現況；gk：地形圖的解析度，縮放時不用重畫
  const V = (x, y) => v.V(x, y);

  // ---------- 字、條 ----------
  function text(s, x, y, z, f, edge, al = 'center') { c.font = `700 ${Math.max(z, 11 / v.k)}px ${FONT}`; c.textAlign = al; if (edge) { c.strokeStyle = edge; c.lineWidth = 3.5; c.lineJoin = 'round'; c.strokeText(s, x, y); } c.fillStyle = f; c.fillText(s, x, y); }
  function plate(s, x, y, z, f = '#fff') { c.font = `700 ${Math.max(z, 11 / v.k)}px ${FONT}`; const h = Math.max(z, 11 / v.k) * 1.4, w = c.measureText(s).width + h * 0.5; c.fillStyle = '#1b101be6'; c.beginPath(); c.roundRect(x - w / 2, y, w, h, h * 0.2); c.fill(); c.fillStyle = f; c.textAlign = 'center'; c.fillText(s, x, y + h * 0.74); }
  function bar(x, y, w, n, f, h = 3.4) { c.fillStyle = '#1e111ecc'; c.fillRect(x - w / 2 - 1, y - 1, w + 2, h + 2); c.fillStyle = f; c.fillRect(x - w / 2, y, w * Math.max(0, Math.min(1, n)), h); }
  const hpCol = n => (n > 0.6 ? '#6fe07a' : n > 0.3 ? '#ffd36b' : '#ff6a5a');
  const ring = (x, y, r, t, f) => { c.strokeStyle = f; c.lineWidth = 3; c.globalAlpha = 1 - t; c.beginPath(); c.arc(x, y, r * (0.3 + 0.7 * t), 0, 7); c.stroke(); c.globalAlpha = 1; };

  // ---------- 地形：畫一次存起來 ----------
  function size() { gk = Math.min(v.kn * v.dpr, Math.sqrt(9e6 / (v.vw * v.vh))); spr.clear(); }
  function board() {
    const { g, vw, vh, W, H, dpr } = v, cv = c.canvas; let s = 77; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    back.width = cv.width; back.height = cv.height; { const q = back.getContext('2d'); q.scale(dpr, dpr); q.fillStyle = '#2c1b29'; q.fillRect(0, 0, W, H); for (let i = 0; i < 40; i++) { q.fillStyle = i % 2 ? '#38243455' : '#22142055'; /* 地圖外面：明顯比地面暗，才看得出地圖到哪裡 */ q.beginPath(); q.ellipse(rnd() * W, rnd() * H, 40 + rnd() * 90, 16 + rnd() * 30, rnd(), 0, 7); q.fill(); } }
    ground.width = Math.round((vw + PAD * 2) * gk); ground.height = Math.round((vh + PAD * 2) * gk); const q = ground.getContext('2d'); q.scale(gk, gk); q.translate(PAD, PAD);
    q.save(); q.beginPath(); q.roundRect(0, 0, vw, vh, 16); q.fillStyle = '#c4905f'; q.fill(); q.clip();
    for (let i = 0; i < 160; i++) { const x = rnd() * vw, y = rnd() * vh, r = 30 + rnd() * 100; q.fillStyle = ['#cf9d6b66', '#b9834f55', '#d7aa7866', '#b47b4c44'][i % 4]; q.beginPath(); q.ellipse(x, y, r, r * (0.3 + rnd() * 0.4), rnd() * 3, 0, 7); q.fill(); }
    for (let i = 0; i < 30; i++) { const x = rnd() * vw, y = rnd() * vh, r = 7 + rnd() * 17; A.el(q, x, y, r, r * 0.72, '#a8764a'); A.el(q, x + r * 0.12, y + r * 0.14, r * 0.8, r * 0.54, '#8f5f3c'); A.el(q, x + r * 0.16, y + r * 0.26, r * 0.62, r * 0.36, '#b17d4e'); }
    for (let i = 0; i < 360; i++) { const x = rnd() * vw, y = rnd() * vh, r = 1.2 + rnd() * 2.6; A.el(q, x + 1, y + 1.4, r, r * 0.7, '#8a5c3d88'); A.el(q, x, y, r, r * 0.75, i % 3 ? '#dcb585' : '#a4714a'); }
    for (const t of g.sites) { const [x, y] = V(t.x, t.y); q.strokeStyle = '#8f5f3c'; q.lineWidth = 3; q.setLineDash([9, 8]); q.beginPath(); q.roundRect(x - 38, y - 38, 76, 76, 12); q.stroke(); q.setLineDash([]); }
    // 岩台
    const rock = new Set(); for (let i = 0; i < g.block.length; i++) if (g.block[i] === -1) { const x = i % GX, y = (i - x) / GX, [a, b] = V((x + 0.5) * C, (y + 0.5) * C); rock.add(Math.floor(a / C) + ',' + Math.floor(b / C)); }
    const blob = (dx, dy, m, f) => { q.fillStyle = f; q.beginPath(); for (const n of rock) { const [a, b] = n.split(',').map(Number), x = (a + 0.5) * C + dx, y = (b + 0.5) * C + dy, r = 11.5 + ((a * 7 + b * 13) % 5) * 0.7 + m; q.moveTo(x + r, y); q.arc(x, y, r, 0, 7); if (rock.has(a + 1 + ',' + b)) q.rect(x, y - 11 - m, C, 22 + 2 * m); if (rock.has(a + ',' + (b + 1))) q.rect(x - 11 - m, y, 22 + 2 * m, C); } q.fill('nonzero'); };
    blob(12, 15, 1, '#5b362955'); blob(0, 7, 1, '#4d2d26'); blob(0, 3, 1, '#633b30'); blob(0, -5, 0.5, '#c08b66'); blob(0.8, -3.6, -0.6, '#94614c');
    q.fillStyle = '#a5705888'; for (const n of rock) { const [a, b] = n.split(',').map(Number); if ((a * 5 + b * 3) % 4 === 0) { q.beginPath(); q.ellipse((a + 0.4) * C, (b + 0.2) * C, 9, 5, 0.3, 0, 7); q.fill(); } }
    q.restore(); q.strokeStyle = '#4d2d26'; q.lineWidth = 5; q.beginPath(); q.roundRect(-2, -2, vw + 4, vh + 4, 18); q.stroke();
  }
  function floor() {
    const { k, ox, oy, dpr } = v, cv = c.canvas; c.setTransform(1, 0, 0, 1, 0, 0); const s = k * dpr / gk, x0 = (ox - PAD * k) * dpr, y0 = (oy - PAD * k) * dpr; { const yb = Math.max(0, Math.floor(y0 + ground.height * s) - 2); if (x0 > 0 || y0 > 0 || x0 + ground.width * s < cv.width) c.drawImage(back, 0, 0); else if (yb < cv.height) c.drawImage(back, 0, yb, cv.width, cv.height - yb, 0, yb, cv.width, cv.height - yb); /* 只露出下面一條時，只補那一條 */ } const sx = Math.max(0, -x0 / s), sy = Math.max(0, -y0 / s), sw = Math.min(ground.width - sx, cv.width / s), sh = Math.min(ground.height - sy, cv.height / s); if (Math.abs(s - 1) < 0.004) { const X0 = Math.round(x0), Y0 = Math.round(y0), a = Math.max(0, -X0), b = Math.max(0, -Y0), w = Math.min(ground.width - a, cv.width), h = Math.min(ground.height - b, cv.height); c.imageSmoothingEnabled = false; if (w > 0 && h > 0) c.drawImage(ground, a, b, w, h, X0 + a, Y0 + b, w, h); /* 平常視角：不縮放，直接貼 */ } else if (c.imageSmoothingEnabled = true, c.imageSmoothingQuality = 'low', sw > 0 && sh > 0) c.drawImage(ground, sx, sy, sw, sh, x0 + sx * s, y0 + sy * s, sw * s, sh * s);
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.translate(ox, oy); c.scale(k, k);
  }
  // 霧：小圖（game.js 算好）→ 放大成中圖（圓角也做好），一秒 12 次；每格只貼一次
  function fogNew(fogC) { const w = fogC.width, h = fogC.height, z = 8, { ox, oy, k, W, H } = v; if (fogM.width !== w * z || fogM.height !== h * z) { fogM.width = w * z; fogM.height = h * z; } const q = fogM.getContext('2d'); q.clearRect(0, 0, w * z, h * z); q.imageSmoothingEnabled = true; q.imageSmoothingQuality = 'medium'; const a = Math.max(0, Math.floor(-ox / k / C) - 2), b = Math.max(0, Math.floor(-oy / k / C) - 2), aw = Math.min(w - a, Math.ceil(W / k / C) + 5), bh = Math.min(h - b, Math.ceil(H / k / C) + 5); if (aw > 0 && bh > 0) q.drawImage(fogC, a, b, aw, bh, a * z, b * z, aw * z, bh * z); /* 只算看得到的那一塊 */ }
  function fog(fogC) { const w = fogC.width, h = fogC.height, z = 8, { ox, oy, k, W, H } = v; c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'low'; const a = R.clamp(-ox / k, 0, w * C), b = R.clamp(-oy / k, 0, h * C), aw = Math.min(w * C - a, W / k + 2), bh = Math.min(h * C - b, H / k + 2), s = z / C; if (aw > 0 && bh > 0) c.drawImage(fogM, a * s, b * s, aw * s, bh * s, a, b, aw, bh); }

  // ---------- 礦、建築 ----------
  function ore(q, x, y) { c.save(); c.translate(x, y + 4); A.crystal(c, 0.25 + 0.75 * q.left / q.max, q.id, q.gold); c.restore(); }
  function plan(kd, x, y, w, h) { c.save(); c.translate(x, y); c.globalAlpha = 0.45; A.bld(c, kd, 0, w, h, {}); c.restore(); }
  function rack(o, x, y, q) { // 養家的架子：上面放著手上那張牌，牌多大就畫多大
    const { us } = v, s = q ? Math.max(0, q.sz) : 0, w = 17; c.save(); c.translate(x, y); A.el(c, 3, 10, w * 1.1, 7, '#3d211c55'); A.box(c, -w - 2, 0, 2 * w + 4, 13, '#241522', 4); A.box(c, -w, 2, 2 * w, 9, o ? '#e0523f' : '#2f7df0', 3); A.box(c, -w, 2, 2 * w, 3, '#ffffff66', 2);
    if (q) { const r = [11, 15, 19, 23][s]; A.box(c, -r - 2, 3 - 2 * r - 2, 2 * r + 4, 2 * r + 4, '#241522', 5); A.box(c, -r, 3 - 2 * r, 2 * r, 2 * r, s > 2 ? '#ffd84a' : s > 1 ? '#c9f07a' : '#fff4e4', 4); c.imageSmoothingEnabled = true; c.drawImage(pic(q.art), -r + 1, 4 - 2 * r, 2 * r - 2, 2 * r - 2); if (q.sz >= 0) text(RACE.grow.size[s], 0, 4 - 2 * r - 6, 12 * Math.max(1, us * 0.8), s > 2 ? '#ffd84a' : '#fff', '#1e111e'); }
    c.restore();
  }
  function bld(b, x, y, w, h, i) {
    const { clock, k } = v; c.save(); c.translate(x, y); const o = { time: clock, ang: v.VA(b.ang || 0), shot: b.shot || 0 };
    if (i.ghost) c.globalAlpha = 0.62; else A.el(c, 7, h * 0.42, w * 0.56, h * 0.3, '#3d211c55');
    if (!b.up) { const n = i.prog; c.globalAlpha = 0.35; A.bld(c, b.k, b.o, w, h, o); c.globalAlpha = 1; c.save(); c.beginPath(); c.rect(-w, h / 2 + 2 - (h + 26) * n, w * 2, h + 40); c.clip(); A.bld(c, b.k, b.o, w, h, o); c.restore(); c.strokeStyle = '#ffd36b'; c.lineWidth = 2; c.setLineDash([5, 5]); c.strokeRect(-w / 2, -h / 2, w, h); c.setLineDash([]); if (!i.ghost) bar(0, h / 2 + 4, w * 0.8, n, '#ffd36b', 4); }
    else A.bld(c, b.k, b.o, w, h, o);
    c.globalAlpha = 1; if (b.hit > 0) { c.globalAlpha = 0.35; A.box(c, -w / 2, -h / 2 - 6, w, h + 6, '#fff', 6); c.globalAlpha = 1; }
    if (i.big) text(i.big, w / 2 - 4, -h / 2 + 2, 13, b.big > 2 ? '#ffd84a' : '#c9f07a', '#1e111e'); if (b.up && b.hp < b.max) bar(0, -h / 2 - 13, w * 0.8, b.hp / b.max, hpCol(b.hp / b.max), 4);
    if (i.old) text(i.old, 0, 4, 12, '#fff', '#1e111e'); for (let j = 0; j < i.inc; j++) A.el(c, (j - (i.inc - 1) / 2) * 11, h / 2 - 3, 3.6, 3.6, '#7ff5e4'); if (i.train) { bar(0, h / 2 + 3, w * 0.8, i.train.v, '#8fc2ff', 5); if (i.train.say) text(i.train.say, 0, h / 2 + 10 + Math.max(11, 11 / k), 11, '#fff', '#1e111e'); } if (i.camp) text('新兵從這裡出來', 0, -h / 2 - 20, 12, '#ffd36b', '#1e111e');
    c.restore();
  }
  function tower(x, y, hot, far) { // 哨塔：大部隊經過就會叫
    const { k, clock } = v; A.el(c, x + 3, y + 5, 13, 7, '#1b101b66'); for (const s of [-1, 1]) A.line(c, '#1b101b', 4, x + s * 9, y + 5, x + s * 3, y - 24); A.line(c, '#8b7a86', 2, x - 6, y - 6, x + 6, y - 6); A.box(c, x - 9, y - 38, 18, 15, '#1b101b', 3); A.box(c, x - 7, y - 36, 14, 11, hot ? '#e8434e' : '#2f7df0', 2); A.el(c, x, y - 31, 3.4, 3.4, '#fff'); { const z = Math.max(11, 12 / k), t2 = hot ? '哨塔：有大部隊！' : '哨塔'; c.font = `700 ${z}px ${FONT}`; const n = c.measureText(t2).width + 8; if (hot || !far) { c.fillStyle = hot ? '#e8434e' : '#1b101bc8'; c.beginPath(); c.roundRect(x - n / 2, y + 10, n, z * 1.4, 4); c.fill(); c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText(t2, x, y + 10 + z * 1.05); } if (hot) { c.strokeStyle = '#ff8a80aa'; c.lineWidth = 2; c.setLineDash([8, 8]); c.beginPath(); c.arc(x, y, D.watchR, 0, 7); c.stroke(); c.setLineDash([]); } } if (hot) { const t = (clock * 1.5) % 1; c.globalAlpha = 1 - t; c.strokeStyle = '#ff5a4a'; c.lineWidth = 4; c.beginPath(); c.arc(x, y - 31, 14 + t * 60, 0, 7); c.stroke(); c.globalAlpha = 1; }
  }
  function bell(x, y, s, up) { // 躲進基地的工兵在開火
    const { k, clock } = v, z = Math.max(12, 12 / k); if (up) { const t = (clock * 2) % 1; c.globalAlpha = 1 - t; c.strokeStyle = '#ffd36b'; c.lineWidth = 4; c.beginPath(); c.arc(x, y, 40 + t * 40, 0, 7); c.stroke(); c.globalAlpha = 1; } c.font = `700 ${z}px ${FONT}`; const w = c.measureText(s).width + 10, t0 = y - 46 - z; c.fillStyle = up ? '#ffd36b' : '#1b101bd8'; c.beginPath(); c.roundRect(x - w / 2, t0, w, z * 1.45, 4); c.fill(); c.fillStyle = up ? '#241522' : '#ffe9b0'; c.textAlign = 'center'; c.fillText(s, x, t0 + z * 1.08);
  }
  function debt(x, y, n, o) { // 欠太多錢：家門口一面、兩面大紅旗。迷霧蓋不住，兩邊都看得到
    const { us, clock, still } = v, z = us * 1.5; for (let i = 0; i < n; i++) { const a = x + (n > 1 ? (i ? 30 : -30) : 0) * z, b = y - 34, w = still ? 0 : Math.sin(clock * 5 + i) * 3; A.box(c, a - 2.5 * z, b - 44 * z, 5 * z, 56 * z, '#241522', 2); for (const [e, f] of [[2.5, '#241522'], [0, '#ff3b46']]) { c.fillStyle = f; c.beginPath(); c.moveTo(a + (2 - e) * z, b - (44 + e) * z); c.quadraticCurveTo(a + 18 * z, b + (-48 + w - e) * z, a + (36 + e) * z, b - (42 + e) * z); c.lineTo(a + (36 + e) * z, b - (20 - e) * z); c.quadraticCurveTo(a + 18 * z, b + (-26 + w + e) * z, a + (2 - e) * z, b - (20 - e) * z); c.fill(); } text('欠', a + 18 * z, b - 25 * z, 16 * z, '#fff'); } text(o ? '他欠很多錢，去打' : `欠超過 ${RACE.debt.flag[n - 1]}，他會趁機來打`, x, y + 26 * z, 13 * us, '#ffb3b8', '#1e111e');
  }
  const shut = (x, y, o, h) => text(o ? '敵方停工' : '工兵躲起來了', x, y - h / 2 - 20, 15, '#fff', o ? '#1e6a60' : '#a02a30');

  // ---------- 兵：先畫成小貼圖再貼上去，兵多也不卡；同一個動作只畫一次 ----------
  const spr = new Map();
  function unitPic(u, o) {
    const { kn, dpr, tall } = v, res = Math.min(6, Math.max(1, (tall ? 0.6 : 0.72) / kn) * 1.25 * kn * dpr), per = u.k === 'gun' ? 12.566 : 16.535, wk = Math.floor(((o.walk || 0) % per) / per * 8), ph = o.dig ? Math.floor(o.time * 9) % 4 : o.mv && u.k === 'fast' ? Math.floor(o.time * 14) % 3 : 0, id = `${u.k}${u.o}|${u.k === 'gun' || u.k === 'wrk' ? wk : 0}|${o.shot > 0 ? 1 : 0}|${o.load ? 1 : 0}|${o.mv ? 1 : 0}|${o.dig ? 1 : 0}|${ph}`; let p = spr.get(id);
    if (!p) { p = cvs(); const n = Math.ceil(56 * res); p.width = p.height = n; const q = p.getContext('2d'); q.translate(n / 2, n / 2); q.scale(res, res); A.unit(q, u.k, u.o, { ...o, walk: wk * per / 8, time: o.dig ? ph * 0.112 : ph * 0.05 }); if (spr.size > 500) spr.clear(); spr.set(id, p); } return p;
  }
  const sack = (x, y, s, n, own) => { c.save(); c.translate(x, y); c.scale(s, s); A.el(c, 2, 6, 11, 5, '#3d211c66'); A.box(c, -10, -9, 20, 16, '#241522', 4); A.box(c, -8.4, -7.4, 16.8, 12.8, own < 0 ? '#c98f4a' : own ? '#f0917f' : '#7fb0f0', 3); A.box(c, -2, -8, 4, 14, '#ffd84a', 1); A.box(c, -9, -2.6, 18, 3.6, '#ffd84a', 1); c.restore(); }; // 一包：顏色是原主人的（藍＝我掉的、紅＝他掉的、土色＝路口的舊貨）
  function pack(q, x, y, blink) { const { us } = v, s = us * (q.o < 0 ? 1.7 : 0.85 + Math.min(0.75, q.v / 110)); if (blink) return; /* 快消失了：閃 */ sack(x, y, s, q.v, q.o); if (q.o < 0) for (const a of [-1, 1]) sack(x + a * 15 * us, y + 7 * us, us, 0, -1); text(q.o < 0 ? `舊貨 ${Math.round(q.v)}` : String(Math.round(q.v)), x, y - 12 * s, (q.o < 0 ? 14 : 12) * us, '#ffd84a', '#1e111e'); }
  function raw(u, x, y, n) { // 搬家「當場拼成兵」：還沒拼好的是一堆抖動的包裹，上面一條越來越滿的進度；打得掉
    const { us, clock, still, g } = v, j = still ? 0 : Math.sin(clock * 26 + u.id) * 1.3 * n; c.save(); c.translate(x, y); const z = us * 0.95; A.el(c, 0, 5 * us, 15 * us, 8 * us, '#ffd84a44'); sack(-6 * us + j, 3 * us, z, 0, 1 - u.o); sack(7 * us - j, 4 * us, z, 0, 1 - u.o); sack(0, -6 * us - n * 5 * us, z, 0, 1 - u.o);
    if (n > 0.55) { c.globalAlpha = (n - 0.55) * 2; const q = us * 1.25; c.save(); c.scale(q, q); c.rotate(v.VA(u.ang)); c.drawImage(unitPic(u, { walk: 0, shot: 0, time: clock }), -28, -28, 56, 56); c.restore(); c.globalAlpha = 1; } bar(0, -22 * us, 24 * us, n, '#ffd84a', 4 * us); if (u.hp < u.max * RACE.haul.meld.hp - 0.5) bar(0, -28 * us, 24 * us, u.hp / u.max, u.o ? '#ff8a7a' : hpCol(u.hp / u.max), 3 * us); c.restore();
  }
  function rawSign(x, y, r, s, o) { const { us, clock, still } = v; c.save(); c.strokeStyle = o ? '#ff8a7a' : '#ffd84a'; c.lineWidth = 3; c.setLineDash([9, 6]); c.lineDashOffset = still ? 0 : -clock * 24; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); c.restore(); text(s, x, y + r + 12 * us, 14 * us, '#fff', o ? '#a02a30' : '#6a4a00'); } // 正在拼的那一堆：圈起來，寫幾個、還要幾秒
  function unit(u, x, y, i) {
    const { us, clock, still } = v; c.save(); c.translate(x, y); const q = us * 1.25;
    if (i.ring) { c.strokeStyle = i.ring; c.lineWidth = 2.4; c.beginPath(); c.ellipse(0, 2, (u.r + 4) * us, (u.r + 3) * us * 0.86, 0, 0, 7); c.stroke(); } // 腳下的圈＝屬於哪一隊
    if (i.dash) { const a = v.VA(u.ang), dx = Math.cos(a), dy = Math.sin(a); for (const [s, l] of [[-7, 26], [0, 36], [7, 26]]) A.line(c, S.har.color, 2.5 * us, -dx * 11 * us - dy * s * us, -dy * 11 * us + dx * s * us, -dx * l * us - dy * s * us, -dy * l * us + dx * s * us); } // 衝刺拖尾
    A.el(c, 3.5 * us, 4.5 * us, u.r * 1.08 * us, u.r * 0.8 * us, '#3d211c66'); c.save(); c.scale(q, q); c.rotate(v.VA(u.ang)); if (u.hit > 0 && !still) c.translate(Math.sin(clock * 70) * 1.2, 0);
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'low'; c.drawImage(unitPic(u, { walk: u.walk, shot: u.shot, time: clock, mv: u.mv, load: u.load, dig: u.digging && !u.mv }), -28, -28, 56, 56); if (i.stim) { A.el(c, -5.5, 0, 3.6, 3.6, '#241522'); A.el(c, -5.5, 0, 2.6, 2.6, '#c8ff4a'); } c.restore(); if (i.heal) { const z = 4 * us, yy = (-u.r - 14 - (clock * 9 + u.id) % 7) * us; A.box(c, -z / 4 + 8 * us, yy - z, z / 2, z * 2, '#8dff7a', 0); A.box(c, -z + 8 * us, yy - z / 4, z * 2, z / 2, '#8dff7a', 0); }
    if (i.rest) { c.fillStyle = '#1b101bd8'; c.fillRect(-9 * us, (-u.r - 25) * us, 18 * us, 13 * us); text('退', 0, (-u.r - 14.5) * us, 11 * us, '#ffd36b'); } // 殘血的車先退到後排
    if (i.pack) sack(0, (-u.r - 13) * us, us * 0.95, i.pack.v, i.pack.o); // 頭上頂著的東西
    if (u.hp < u.max) bar(0, (-u.r - 9) * us, 18 * us, u.hp / u.max, u.o ? '#ff8a7a' : hpCol(u.hp / u.max), 3 * us); c.restore();
  }
  function pod(d, x, y) { const { us } = v, z = us * 1.5; c.save(); A.el(c, x + 10 * us, y + 24 * us, 26 * us, 13 * us, '#3d211c66'); c.translate(x, y - 14 * us); c.rotate(v.VA(d.ang)); c.scale(z, z); ship(c, d.o); c.restore(); }
  function podGoal(a, b) { c.strokeStyle = '#7ff5e4'; c.lineWidth = 3; c.setLineDash([7, 7]); c.lineDashOffset = v.still ? 0 : -v.clock * 30; c.beginPath(); c.arc(a, b, 34, 0, 7); c.stroke(); c.setLineDash([]); }
  function ship(q, o) { const T = A.TEAM[o]; A.poly(q, T.d, -12, -17, 5, -13, 5, 13, -12, 17); A.box(q, -20, -8, 36, 16, T.m, 7); A.box(q, -20, -8, 36, 6, T.l, 6); A.poly(q, '#3a3440', 9, -5, 17, -3, 17, 3, 9, 5); for (const e of [-1, 1]) { A.box(q, -16, e * 14 - 4, 15, 8, '#8b8896', 3); A.el(q, -18, e * 14, 4, 4, '#ffd36b'); } A.box(q, -14, -3.5, 16, 7, T.n, 2); }

  // ---------- 子彈、爆炸 ----------
  function shot(s, x, y) { const z = Math.sin(Math.min(1, s.t / s.dur) * Math.PI) * 26; A.el(c, x, y, 4, 3, '#3d211c66'); A.el(c, x, y - z, 4.6, 4.6, '#2a1a22'); A.el(c, x - 1, y - z - 1, 2.4, 2.4, '#ffd36b'); }
  function fx(f, x, y, a, b, q) { // q：0 剛開始、1 結束；a, b 打到哪裡
    const { us } = v; c.globalAlpha = 1 - q;
    if (f.k === 'trace') { A.line(c, f.o ? '#ffc2a8' : '#e8f6ff', 1.6 * f.w, x + (a - x) * q * 0.6, y + (b - y) * q * 0.6, a, b); A.el(c, x, y, 3.4, 3.4, '#fff3b8'); }
    if (f.k === 'slash') { A.poly(c, '#fff', a - 7, b, a, b - 3, a + 7, b, a, b + 3); A.poly(c, '#fff', a, b - 7, a + 3, b, a, b + 7, a - 3, b); }
    if (f.k === 'muzzle') A.el(c, x, y, 8 * (1 - q * 0.4), 8 * (1 - q * 0.4), '#ffe38a');
    if (f.k === 'blast') { A.el(c, x, y, f.r * (0.6 + 0.5 * q), f.r * (0.55 + 0.45 * q), '#ff9a3c'); A.el(c, x, y, f.r * 0.6 * (1 - q * 0.5), f.r * 0.55 * (1 - q * 0.5), '#ffe9a0'); }
    if (f.k === 'die') { for (let i = 0; i < 6; i++) { const t = i * 1.05 + f.x, d = q * 15 + 3; A.box(c, x + Math.cos(t) * d - 2.5, y + Math.sin(t) * d - 2.5, 5, 5, i % 2 ? A.TEAM[f.o].m : '#3a3440', 1); } A.el(c, x, y, 9 * (1 - q), 9 * (1 - q), '#ffd98a'); }
    if (f.k === 'boom') { for (let i = 0; i < 12; i++) { const t = i * 0.524, d = q * f.r * 1.5; A.box(c, x + Math.cos(t) * d - 4, y + Math.sin(t) * d - 4, 8, 8, i % 3 ? '#5c5260' : A.TEAM[f.o].m, 2); } A.el(c, x, y, f.r * (1.1 - q * 0.6), f.r * (1 - q * 0.6), '#ff9a3c'); A.el(c, x, y, f.r * 0.6 * (1 - q), f.r * 0.6 * (1 - q), '#fff0b8'); }
    if (f.k === 'good') { const z = 13 * us; for (let i = 0; i < 4; i++) { const t = i * 1.57 + 0.4, d = (7 + q * 12) * us; A.line(c, '#ffe45c', 2.6 * us, x + Math.cos(t) * d * 0.55, y + Math.sin(t) * d * 0.55, x + Math.cos(t) * d, y + Math.sin(t) * d); } text('剋', x + 9 * us, y - (10 + q * 12) * us, z, f.o ? '#ff9a8a' : '#ffe45c', '#1e111e'); }
    if (f.k === 'meld') { const e = 1 - (1 - q) * (1 - q); c.globalAlpha = 1; sack(x + (a - x) * e, y + (b - y) * e - Math.sin(q * Math.PI) * 26 * us, us * (0.85 + Math.min(0.75, f.v / 110)), f.v, f.o); } // 包裹飛過來收攏
    if (f.k === 'ring' && f.o === 0) { c.globalAlpha = 1; ring(x, y, f.r * 1.4, q, '#eaffc9'); }
    c.globalAlpha = 1;
  }

  // ---------- 地圖上的記號 ----------
  function pop(q, x, y, t) { const { us } = v; c.globalAlpha = 1 - t * t; text((q.back ? '抵債 +' : '+') + q.n, x, y - 10 - t * 20, q.pack || q.back ? 20 * Math.max(1, us * 0.9) : q.n > 11 ? 16 : 13, q.n > 11 ? '#ffd84a' : '#8ffbec', '#1e111e'); c.globalAlpha = 1; }
  const trail = L => { c.beginPath(); L.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y)); c.stroke(); };
  function path(L, al) { c.globalAlpha = al; c.strokeStyle = '#eaffc9'; c.lineWidth = 2.5; c.setLineDash([8, 8]); c.lineDashOffset = -v.clock * 40; trail(L); c.setLineDash([]); c.globalAlpha = 1; }
  function route(L, wait) { c.strokeStyle = S.har.color; c.lineWidth = Math.max(2.5, 2.2 / v.k); c.globalAlpha = wait ? 0.55 : 0.9; c.setLineDash([9, 8]); c.lineDashOffset = v.still || wait ? 0 : -v.clock * 34; trail(L); c.setLineDash([]); const [x, y] = L[L.length - 1]; c.beginPath(); c.arc(x, y, 15, 0, 7); c.stroke(); c.globalAlpha = 1; } // 繞後隊要走的路
  function tag(s, x, y, f) { const { us, k } = v, z = Math.max(12, 12 / k); c.font = `700 ${z}px ${FONT}`; const w = c.measureText(s).width + 10, top = y - 30 * us - z; c.fillStyle = '#1b101bd8'; c.beginPath(); c.roundRect(x - w / 2, top, w, z * 1.45, 4); c.fill(); c.fillStyle = f; c.textAlign = 'center'; c.fillText(s, x, top + z * 1.08); }
  function goal(x, y, f) { A.line(c, '#1b101b', 4, x, y, x, y - 26); A.line(c, '#fff', 2, x, y, x, y - 26); A.poly(c, f, x, y - 27, x + 18, y - 21, x, y - 14); }
  function pin(no, name, x, y, f, i, mine) { const { us, still, clock } = v, z = still ? 1 : 1 + Math.sin(clock * 5 + i) * 0.06; ring(x, y, 60 * us, (clock * 0.9 + i * 0.3) % 1, mine ? '#7ff5e4' : f); A.el(c, x, y, 27 * us * z, 27 * us * z, '#241522'); A.el(c, x, y, 22 * us * z, 22 * us * z, f); text(String(no), x, y + 10 * us, 29 * us, '#241522'); plate(name, x, y + 30 * us, 16 * us); }
  const site = (s, x, y) => plate(s, x, y + 26 * v.us, 11 * v.us, '#cdbfc6'); // 全圖：寫出每塊礦的名字
  function spot(kd, x, y) { // 'back' 退到這裡、'pit' 存錢開礦
    const { us, still, clock } = v, back = kd === 'back', r = back ? 30 : 34; if (back) ring(x, y, 70 * us, (clock * 0.9) % 1, '#4f9dff'); c.strokeStyle = back ? '#4f9dff' : '#7ff5e4'; c.lineWidth = 4 * us; c.setLineDash([10 * us, 7 * us]); if (!back) c.lineDashOffset = still ? 0 : -clock * 20; c.beginPath(); c.arc(x, y, r * us, 0, 7); c.stroke(); c.setLineDash([]); if (back) text('退到這裡，點地圖可改', x, y - 42 * us, 16 * us, '#9cc8ff', '#1e111e'); else text('存錢開礦', x, y - 42 * us, 15 * us, '#7ff5e4', '#1e111e');
  }
  function lane(p, no) { // 選路：會動的箭頭。p：起點、彎的地方、終點
    const { us, still, clock } = v, [bx, by] = p[1]; c.lineJoin = c.lineCap = 'round'; for (const [w, f] of [[11, '#241522'], [6, '#ff9d42']]) { c.strokeStyle = f; c.lineWidth = w * us; c.setLineDash(w > 10 ? [] : [16 * us, 11 * us]); c.lineDashOffset = still ? 0 : -clock * 60; c.beginPath(); c.moveTo(...p[0]); c.quadraticCurveTo(...p[1], ...p[2]); c.stroke(); } c.setLineDash([]); { const an = Math.atan2(p[2][1] - by, p[2][0] - bx), z = 17 * us, tip = (r, a) => [p[2][0] + Math.cos(an + a) * r, p[2][1] + Math.sin(an + a) * r]; for (const [e, f] of [[5, '#241522'], [0, '#ff9d42']]) A.poly(c, f, ...tip(z + e * us, 0), ...tip(z + e * us, 2.3), ...tip(z + e * us, -2.3)); }
    const [mx, my] = [(p[0][0] + 2 * bx + p[2][0]) / 4, (p[0][1] + 2 * by + p[2][1]) / 4]; A.el(c, mx, my, 21 * us, 21 * us, '#241522'); A.el(c, mx, my, 17 * us, 17 * us, '#ff9d42'); text(String(no), mx, my + 8 * us, 24 * us, '#241522');
  }
  function edge(px, py, an) { const t = (r, d) => [px + Math.cos(an + d) * r, py + Math.sin(an + d) * r], z = 1 + (v.still ? 0 : Math.sin(v.clock * 9) * 0.1); A.el(c, px, py, 17 * z, 17 * z, '#1b101b'); A.el(c, px, py, 14 * z, 14 * z, '#e8434e'); A.poly(c, '#e8434e', ...t(27, 0), ...t(16, 0.75), ...t(16, -0.75)); c.fillStyle = '#fff'; c.font = '900 17px "Noto Sans TC",sans-serif'; c.textAlign = 'center'; c.fillText('!', px, py + 6); } // 看不到的地方出事：畫面邊緣給一個箭頭

  // ---------- 小地圖 ----------
  const map = {
    base(q, vw, vh) { const { g } = v; q.fillStyle = '#c4905f'; q.fillRect(0, 0, vw, vh); q.fillStyle = '#6b4238'; for (let i = 0; i < GX * GY; i++) if (g.block[i] === -1) { const [x, y] = V((i % GX + 0.5) * C, (Math.floor(i / GX) + 0.5) * C); q.fillRect(x - C / 2 - 1, y - C / 2 - 1, C + 2, C + 2); } },
    edge: '#1b101b', ore: '#7ff5e4', gold: '#ffd84a', junk: '#ffc247', debt: '#ff3b46', tower: '#fff', hot: '#ff4b55', route: S.har.color, foeB: '#ff4b55', myB: '#4f9dff', foe: '#ff4b55', wrk: '#ffe9b0', alarm: '#ff4b55', view: '#fff', of: f => f,
  };

  // ---------- 牌面的圖（184x184） ----------
  const IC = 92, arrow = (q, s) => { for (const [w, f] of [[9, '#241522'], [0, s]]) { q.fillStyle = q.strokeStyle = f; q.lineWidth = w * 2; q.lineJoin = 'round'; q.beginPath(); q.moveTo(58, 0); q.lineTo(6, -46); q.lineTo(6, -20); q.lineTo(-54, -20); q.lineTo(-54, 20); q.lineTo(6, 20); q.lineTo(6, 46); q.closePath(); if (w) q.stroke(); q.fill(); } };
  function icon(q, id) {
    q.translate(IC, IC); if (id === 'eye') { q.scale(1.5, 1.5); q.translate(0, 6); q.fillStyle = '#241522'; q.beginPath(); q.ellipse(0, 0, 44, 27, 0, 0, 7); q.fill(); q.fillStyle = '#fff'; q.beginPath(); q.ellipse(0, 0, 38, 21, 0, 0, 7); q.fill(); A.el(q, 0, 0, 17, 17, '#2f7df0'); A.el(q, 0, 0, 8, 8, '#241522'); A.el(q, -5, -6, 5, 5, '#fff'); return; }
    if (/^l\d/.test(id)) { q.rotate((id[2] === 't' ? -Math.PI / 2 : 0) + (id[1] - 1) * 0.62); arrow(q, '#ff9d42'); return; }
    if (id === 'go' || id === 'back') { q.save(); if (id === 'back') q.scale(-1, 1); else q.rotate(-0.35); arrow(q, id === 'go' ? '#ff9d42' : '#4f9dff'); q.restore(); return; }
    { const m = /^([wa])(gun|fast|art)$/.exec(id); if (m) { // 兵種升級：武器＝兵＋往上的箭頭，護甲＝盾牌前面站著那種兵
      q.save(); if (m[1] === 'a') { q.translate(-12, -2); q.scale(1.12, 1.12); for (const [e, f] of [[6, '#241522'], [0, '#8fb4d8'], [-9, '#dbe8f5']]) { q.fillStyle = f; q.beginPath(); q.moveTo(-34 - e, -36 - e); q.lineTo(34 + e, -36 - e); q.lineTo(34 + e, 4); q.quadraticCurveTo(30 + e, 30 + e, 0, 46 + e * 1.2); q.quadraticCurveTo(-30 - e, 30 + e, -34 - e, 4); q.closePath(); q.fill(); } q.scale(3, 3); q.rotate(-0.6); A.unit(q, m[2], 0, {}); } else { q.translate(-14, 10); q.scale(m[2] === 'art' ? 4 : 4.8, m[2] === 'art' ? 4 : 4.8); q.rotate(-0.6); A.unit(q, m[2], 0, {}); } q.restore(); q.translate(42, -10); q.scale(0.5, 0.5); q.rotate(-Math.PI / 2); arrow(q, '#d8f58c'); return; } }
    if (id === 'inc' || id === 'atk' || id === 'gold' || id === 'spd' || id === 'arm') { q.save(); if (id === 'atk' || id === 'spd') { q.translate(-14, 10); q.scale(5, 5); q.rotate(-0.6); A.unit(q, id === 'spd' ? 'fast' : 'gun', 0, {}); } else if (id === 'arm') { q.translate(-14, 6); for (const [e, f] of [[6, '#241522'], [0, '#8fb4d8'], [-13, '#2f7df0']]) { q.fillStyle = f; q.beginPath(); q.moveTo(-34 - e, -36 - e); q.lineTo(34 + e, -36 - e); q.lineTo(34 + e, 4); q.quadraticCurveTo(30 + e, 30 + e, 0, 46 + e * 1.2); q.quadraticCurveTo(-30 - e, 30 + e, -34 - e, 4); q.closePath(); q.fill(); } } else { q.translate(id === 'gold' ? 0 : -16, 26); q.scale(3, 3); A.crystal(q, 1, 1, id === 'gold'); } q.restore(); if (id === 'gold') return; q.translate(40, -8); q.scale(0.5, 0.5); q.rotate(-Math.PI / 2); arrow(q, '#d8f58c'); return; }
    if (id === 'all') { for (const [kd, x, y, s] of [['art', 26, -20, 3], ['fast', -38, -8, 3], ['gun', 2, 30, 3.4]]) { q.save(); q.translate(x, y + 6); q.scale(s, s); q.rotate(-0.6); A.unit(q, kd, 0, {}); q.restore(); } return; }
    if (id === 'ship') { q.translate(-2, 2); q.scale(3.4, 3.4); q.rotate(-0.5); ship(q, 0); return; }
    if (id === 'stim') { q.save(); q.translate(-20, 16); q.scale(4.6, 4.6); q.rotate(-0.6); A.unit(q, 'gun', 0, {}); q.restore(); q.save(); q.translate(38, -30); q.rotate(0.7); for (const [e, f, l] of [[6, '#241522', 0], [0, '#fff', 0], [-4, '#a6d94f', 14]]) A.box(q, -13 - e, -34 - e + l, 26 + 2 * e, 58 + 2 * e - l, f, 8); A.box(q, -5, -52, 10, 16, '#241522', 2); A.box(q, -4, 26, 8, 20, '#241522', 1); q.restore(); return; }
    if (id === 'fort') { for (const [kd, x, y, s] of [['bar', -26, 6, 1.55], ['tur', 40, 24, 1.7]]) { const d = B[kd]; q.save(); q.translate(x, y); q.scale(s, s); A.bld(q, kd, 0, d.w * C, d.h * C, { ang: -0.5 }); q.restore(); } return; }
    if (id === 'poke') { for (const [x, y, k, s] of [[8, -22, 1, '#ff9d42'], [-8, 24, -1, '#4f9dff']]) { q.save(); q.translate(x, y); q.scale(0.72 * k, 0.72); arrow(q, s); q.restore(); } return; }
    if (id === 'bell') { q.translate(0, -4); q.scale(1.25, 1.25); for (const [e, f] of [[6, '#241522'], [0, '#ffd36b']]) { q.fillStyle = f; q.beginPath(); q.moveTo(-34 - e, 26 + e); q.quadraticCurveTo(-22 - e, 14, -22 - e, -8); q.quadraticCurveTo(-20 - e, -34 - e, 0, -34 - e); q.quadraticCurveTo(20 + e, -34 - e, 22 + e, -8); q.quadraticCurveTo(22 + e, 14, 34 + e, 26 + e); q.closePath(); q.fill(); } A.el(q, 0, 36, 9, 8, '#241522'); A.el(q, 0, 35, 5, 4, '#ffd36b'); A.el(q, 0, -39, 7, 7, '#241522'); q.fillStyle = '#fff6'; q.fillRect(-13, -20, 6, 30); q.lineCap = 'round'; for (const s of [-1, 1]) { q.strokeStyle = '#241522'; q.lineWidth = 6; q.beginPath(); q.arc(0, -4, 48, s > 0 ? -0.5 : Math.PI - 0.5, s > 0 ? 0.5 : Math.PI + 0.5); q.stroke(); } return; }
    if (id === 'split') { q.lineCap = 'round'; for (const [w, f] of [[22, '#241522'], [13, '#2f7df0']]) { q.strokeStyle = q.fillStyle = f; q.lineWidth = w; for (const s of [-1, 1]) { q.beginPath(); q.moveTo(-52, 8); q.quadraticCurveTo(-8, 8, 16, 8 + s * 30); q.stroke(); q.beginPath(); const e = w === 22 ? 6 : 0, x = 34, y = 8 + s * 38; q.moveTo(x + 18 + e, y + s * (10 + e * 0.6)); q.lineTo(x - 18 - e, y + s * (8 + e)); q.lineTo(x + 8 + e * 0.4, y - s * (22 + e)); q.fill(); } } return; }
    if (U[id]) { const m = { gun: [[-26, 16], [24, -14]], fast: [[-22, 14], [24, -14]], art: [[-6, 0]], wrk: [[-24, 18], [22, -16]] }[id], s = id === 'art' ? 5 : 3.7; for (const [x, y] of m) { q.save(); q.translate(x, y); q.scale(s, s); q.rotate(-0.6); A.unit(q, id, 0, {}); q.restore(); } return; }
    const d = B[id], s = 126 / Math.max(d.w * C, d.h * C); q.translate(0, 14); q.scale(s, s); A.bld(q, id, 0, d.w * C, d.h * C, { ang: -0.5 });
  }
  const pics = {}, pic = id => { if (!pics[id]) { const p = cvs(); p.width = p.height = IC * 2; icon(p.getContext('2d'), id); pics[id] = p; } return pics[id]; };

  root.SKINS = root.SKINS || {}; root.SKINS.old = { id: 'old', name: '原本', css: '', mist: { rgb: [30, 17, 30], seen: 0.5, dark: 0.86 }, setup(x) { v = x; c = x.c; }, size, board, floor, fogNew, fog, ore, plan, rack, bld, tower, bell, debt, shut, pack, unit, raw, rawSign, pod, podGoal, shot, fx, pop, path, route, tag, goal, pin, site, spot, lane, edge, ring, map, pic };
})(window);
