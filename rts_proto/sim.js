// 簡化版即時戰略：純規則，不碰畫面。瀏覽器用 window.RTS，node 用 require()。數值都在 data.js。
(function (root) {
  const D = typeof module !== 'undefined' ? require('./data.js') : root.DATA;
  const DM = D.math || Math; // 規則裡的三角函數（軍令會換成每台機器都一樣的版本）
  const { C, GX, GY } = D, W = C * GX, H = C * GY, U = D.units, B = D.blds;
  const idx = (cx, cy) => cy * GX + cx, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), hyp = (x, y) => Math.sqrt(x * x + y * y);
  const cellOf = (x, y) => idx(clamp(Math.floor(x / C), 0, GX - 1), clamp(Math.floor(y / C), 0, GY - 1));
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  const mapOf = f => { const M = D.map, R4 = l => l.map(([x, y, w, h]) => (f ? [x, GY - y - h, w, h] : [x, y, w, h])); return { rocks: R4(M.rocks), keep: R4(M.keep), slow: R4(M.slow), rally: f ? [M.rally[0], GY - 1 - M.rally[1]] : M.rally, sites: M.sites.map(s => ({ ...s, hq: f ? [s.hq[0], GY - s.hq[1] - 3] : s.hq, ore: s.ore.map(([x, y]) => (f ? [x, GY - 1 - y] : [x, y])) })) }; };
  // ---------- 開局 ----------
  function make(seed, diff, race, deck) { // deck：這一場有新牌（deck/index.js），沒給就完全不會用到
    // race：[左邊, 右邊] 的種族（'debt' 借家、'grow' 養家、'haul' 搬家），沒給就是沒有種族
    const g = {
      t: 0, over: null, seed, diff: diff || 'normal', rand: rng(seed), nid: 1, ver: 1,
      block: new Int32Array(GX * GY),       // 0 空地，-1 岩石，-2 水晶，>0 建築編號
      units: [], blds: [], ore: [], shots: [], fx: [], log: [], byId: new Map(), fields: new Map(),
      p: [0, 1].map(o => ({ o, gold: D.start.gold, lv: Object.fromEntries(Object.keys(D.ups).map(k => [k, 0])), doing: null, inc: 1, vis: new Uint8Array(GX * GY), seen: new Uint8Array(GX * GY), ghosts: new Map(), alert: null, stats: { mined: 0, made: 0, lost: 0, kills: 0, spent: 0, killValue: 0 }, hist: [], pops: [] })),
      visT: 0, histT: 0, events: D.events.map(e => ({ ...e, done: false })),
    };
    if (D.race && race && race.some(Boolean)) { g.race = D.race; g.late = { ...D.overload, ...D.race.long.late }; g.packs = []; g.junkT = 0; g.p.forEach((p, o) => { p.race = race[o] || null; const z = D.race[p.race]; if (z && z.start != null) p.gold = z.start; }); }
    if (deck && D.deck) D.deck.open(g, deck);
    g.flip = (seed >>> 3) & 1; g.map = mapOf(g.flip);
    for (const [x, y, w, h] of g.map.rocks) for (const m of [0, 1]) for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) { const a = m ? GX - 1 - x - i : x + i, b = m ? GY - 1 - y - j : y + j; if (a >= 0 && b >= 0 && a < GX && b < GY) g.block[idx(a, b)] = -1; }
    g.sites = [];
    for (const s of g.map.sites) for (const m of [0, 1]) { // 礦區：主基地、分礦、中央礦
      const f = (x, y) => (m ? [GX - x - B.hq.w, GY - y - B.hq.h] : [x, y]), [hx, hy] = f(s.hq[0], s.hq[1]);
      const site = { id: g.sites.length, name: s.name, side: s.gold ? -1 : m, gold: !!s.gold, main: !!s.main, cx: hx, cy: hy, x: (hx + B.hq.w / 2) * C, y: (hy + B.hq.h / 2) * C, ore: [] };
      for (const [ox, oy] of s.ore) { const [a, b] = m ? [GX - 1 - ox - 1, GY - 1 - oy] : [ox, oy]; const q = { id: g.nid++, x: (a + 1) * C, y: (b + 0.5) * C, cx: a, cy: b, left: (D.eco.ore || 1) * (s.gold ? 2 : 1), max: (D.eco.ore || 1) * (s.gold ? 2 : 1), gold: !!s.gold, site: site.id, workers: 0 }; g.ore.push(q); site.ore.push(q); for (let i = 0; i < 2; i++) g.block[idx(a + i, b)] = -2; }
      g.sites.push(site);
    }
    for (const o of [0, 1]) { const s = g.sites.find(q => q.main && q.side === o); addB(g, o, 'hq', s.cx, s.cy, true); for (let i = 0; i < D.start.workers; i++) spawn(g, o, 'wrk', s.x + (o ? -1 : 1) * (40 + (i % 2) * 14), s.y + (i - D.start.workers / 2) * 16); g.p[o].home = s; const [rx, ry] = g.map.rally; g.p[o].rally = { x: (o ? GX - rx - 0.5 : rx + 0.5) * C, y: (o ? GY - ry - 0.5 : ry + 0.5) * C }; }
    if (D.watch && B.post) { g.posts = []; for (const o of [0, 1]) for (const [x, y] of D.watch) { const up = !!g.flip !== (o === 1), cx = o ? GX - 1 - x : x, cy = up ? GY - 1 - y : y, b = { id: g.nid++, b: true, k: 'post', o, cx, cy, w: 1, h: 1, x: (cx + 0.5) * C, y: (cy + 0.5) * C, r: C / 2, hp: B.post.hp, max: B.post.hp, t: 0, up: true, q: [], qt: 0, cd: 0, rally: null, tgt: null, ang: 0 }; g.posts.push(b); g.byId.set(b.id, b); } } // 哨塔：不擋路、不算在 g.blds 裡（特別牌、副官挑目標都不會選到它），但是有血、打得掉
    for (let i = 0; i < GX * GY; i++) if (i % GX < 16) g.p[0].seen[i] = g.p[1].seen[GX * GY - 1 - i] = 1; // 自己家這邊的地形一開始就認得
    vision(g); return g;
  }
  function addB(g, o, k, cx, cy, done) {
    const d = B[k], b = { id: g.nid++, b: true, k, o, cx, cy, w: d.w, h: d.h, x: (cx + d.w / 2) * C, y: (cy + d.h / 2) * C, r: Math.min(d.w, d.h) * C / 2, hp: done ? d.hp : d.hp * 0.2, max: d.hp, t: done ? d.time : 0, up: !!done, q: [], qt: 0, cd: 0, rally: null, tgt: null, ang: o ? Math.PI : 0 };
    for (let i = 0; i < d.w; i++) for (let j = 0; j < d.h; j++) g.block[idx(cx + i, cy + j)] = b.id;
    g.blds.push(b); g.byId.set(b.id, b); g.ver++; g.fields.clear();
    for (const u of g.units) if (inRect(u, b, 6)) unstick(g, u);
    return b;
  }
  function spawn(g, o, k, x, y) {
    const d = U[k], u = { id: g.nid++, k, o, x, y, r: d.r, hp: d.hp, max: d.hp, ang: o ? Math.PI : 0, ord: { t: 'idle' }, tgt: null, cd: g.rand() * 0.3, acq: g.rand() * 0.3, wp: null, wpT: 0, mv: false, walk: 0, hit: 0, born: g.t };
    if (k === 'wrk') Object.assign(u, { job: 'ore', ore: null, load: 0, mt: 0, trip: g.rand() * 2, task: null });
    g.units.push(u); g.byId.set(u.id, u); unstick(g, u); return u;
  }
  const inRect = (u, b, m) => u.x > b.cx * C - m && u.x < (b.cx + b.w) * C + m && u.y > b.cy * C - m && u.y < (b.cy + b.h) * C + m;
  function unstick(g, u) { if (!g.block[cellOf(u.x, u.y)]) return; const q = freeNear(g, u.x, u.y); u.x = q.x; u.y = q.y; u.wp = null; }
  function freeNear(g, x, y) { // 最近的空格中心
    const a = clamp(Math.floor(x / C), 0, GX - 1), b = clamp(Math.floor(y / C), 0, GY - 1); if (!g.block[idx(a, b)]) return { x: clamp(x, 4, W - 4), y: clamp(y, 4, H - 4) };
    let best = null, bd = 1e9; for (let r = 1; r < 14 && !best; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const p = a + i, q = b + j; if (p < 0 || q < 0 || p >= GX || q >= GY || g.block[idx(p, q)]) continue; const cx = (p + 0.5) * C, cy = (q + 0.5) * C, d = hyp(cx - x, cy - y); if (d < bd) { bd = d; best = { x: cx, y: cy }; } }
    return best || { x, y };
  }

  // ---------- 尋路：對每個目的地算一張距離圖，大家共用 ----------
  const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.42], [1, -1, 1.42], [-1, 1, 1.42], [-1, -1, 1.42]];
  const slowMask = [0, 1, 2, 3].map(q => { const o = q & 1, M = mapOf(q >> 1); const m = new Uint8Array(GX * GY), add = (x, y) => { if (x >= 0 && y >= 0 && x < GX && y < GY) m[idx(x, y)] = 1; }; for (const [x, y, w, h] of M.slow) for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) add(x + i, y + j); const n = M.sites[1].hq, nx = o ? n[0] + 1 : GX - n[0] - 2, ny = o ? n[1] + 1 : GY - n[1] - 2; for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) if (i * i + j * j <= 81) add(nx + i, ny + j); return m; });
  const NX = Int8Array.from(NB, q => q[0]), NY = Int8Array.from(NB, q => q[1]), NC = Float64Array.from(NB, q => q[2]), heapV = new Float64Array(GX * GY * 9), heapN = new Int32Array(GX * GY * 9);
  // 找路圖從目的地往外算，算到 at 這一格就先停，之後有人站得更遠再接著算；算到的數字和一次算完一模一樣
  function field(g, c, bid, sneak, at) { // sneak：0 不繞，1 我方繞、2 敵方繞
    const key = (sneak ? 's' + sneak : '') + (bid ? 'b' + bid : c), hit = g.fields.get(key); if (hit) return hit.hn && !(hit.d[at] <= hit.top) ? flood(g, hit, at) : hit.d;
    const N = GX * GY, d = new Float64Array(N).fill(1e9), slow = sneak ? slowMask[g.flip * 2 + sneak - 1] : null, bl = g.block; const F = { d, slow, top: -1, hn: 0, V: [], N: [] };
    if (g.edgeV !== g.ver) { const e = g.edge || (g.edge = new Uint8Array(N)); for (let y = 0, n = 0; y < GY; y++) for (let x = 0; x < GX; x++, n++) e[n] = x === 0 || y === 0 || x === GX - 1 || y === GY - 1 || bl[n - 1] || bl[n + 1] || bl[n - GX] || bl[n + GX] ? 1 : 0; g.edgeV = g.ver; } // 貼著牆的格子走起來貴一點
    if (bid) { for (let i = 0; i < N; i++) if (bl[i] === bid) { d[i] = 0; F.V.push(0); F.N.push(i); } } else { d[c] = 0; F.V.push(0); F.N.push(c); } F.hn = F.V.length;
    if (g.fields.size > 140) g.fields.delete(g.fields.keys().next().value);
    g.fields.set(key, F); return flood(g, F, at);
  }
  function flood(g, F, at) {
    const d = F.d, slow = F.slow, bl = g.block, edge = g.edge; let hn = F.hn, top = F.top; for (let i = 0; i < hn; i++) { heapV[i] = F.V[i]; heapN[i] = F.N[i]; }
    const push = (n, v) => { let i = hn++; while (i) { const p = (i - 1) >> 1; if (heapV[p] <= v) break; heapV[i] = heapV[p]; heapN[i] = heapN[p]; i = p; } heapV[i] = v; heapN[i] = n; };
    while (hn && !(d[at] <= top)) {
      const v = heapV[0], n = heapN[0]; { const lv = heapV[--hn], ln = heapN[hn]; let i = 0; for (;;) { let a = i * 2 + 1; if (a >= hn) break; if (a + 1 < hn && heapV[a + 1] < heapV[a]) a++; if (heapV[a] >= lv) break; heapV[i] = heapV[a]; heapN[i] = heapN[a]; i = a; } heapV[i] = lv; heapN[i] = ln; }
      if (v > d[n]) continue; top = v; const x = n % GX, y = (n - x) / GX;
      for (let q = 0; q < 8; q++) {
        const dx = NX[q], dy = NY[q], a = x + dx, b = y + dy; if (a < 0 || b < 0 || a >= GX || b >= GY) continue; const m = b * GX + a; if (bl[m]) continue; if (q > 3 && (bl[n + dx] || bl[m - dx])) continue;
        const e = v + (slow && slow[m] ? 2.5 : 1) * NC[q] + (edge[m] ? 0.35 : 0); if (e < d[m]) { d[m] = e; push(m, e); }
      }
    }
    F.V.length = F.N.length = hn; for (let i = 0; i < hn; i++) { F.V[i] = heapV[i]; F.N[i] = heapN[i]; } F.hn = hn; F.top = top; return d;
  }
  function clear(g, x0, y0, x1, y1, sneak) { // 直線走得過去嗎（算上身體寬度）
    const dx = x1 - x0, dy = y1 - y0, L = hyp(dx, dy); if (L < 1) return true; const nx = -dy / L * 7, ny = dx / L * 7, n = Math.ceil(L / 8);
    for (let i = 1; i <= n; i++) { const x = x0 + dx * i / n, y = y0 + dy * i / n; if (g.block[cellOf(x, y)] || (sneak && slowMask[g.flip * 2 + sneak - 1][cellOf(x, y)]) || (i < n && (g.block[cellOf(x + nx, y + ny)] || g.block[cellOf(x - nx, y - ny)]))) return false; }
    return true;
  }
  function moveTo(g, u, tx, ty, dt, bid, sneak, cap) { // 回傳是否到了
    const d = hyp(tx - u.x, ty - u.y); if (d < 2) { u.mv = false; return true; }
    if ((u.wpT -= dt) <= 0 || !u.wp) {
      u.wpT = 0.12 + g.rand() * 0.12;
      if (clear(g, u.x, u.y, tx, ty, sneak)) u.wp = { x: tx, y: ty };
      else {
        let n = cellOf(u.x, u.y), best = null; const f = field(g, cellOf(tx, ty), bid, sneak, n);
        for (let s = 0; s < 7; s++) { const x = n % GX, y = (n - x) / GX; let m = -1, v = f[n]; for (const [dx, dy] of NB) { const a = x + dx, b = y + dy; if (a < 0 || b < 0 || a >= GX || b >= GY) continue; const q = idx(a, b); if (g.block[q] || (dx && dy && (g.block[idx(a, y)] || g.block[idx(x, b)]))) continue; if (f[q] < v) { v = f[q]; m = q; } } if (m < 0) break; n = m; const c = { x: (n % GX + 0.5) * C, y: (Math.floor(n / GX) + 0.5) * C }; if (!best || clear(g, u.x, u.y, c.x, c.y, sneak)) best = c; else break; }
        u.wp = best; if (!best) { u.mv = false; return bid ? false : f[cellOf(u.x, u.y)] >= 1e9; }
      }
    }
    const ax = u.wp.x - u.x, ay = u.wp.y - u.y, L = hyp(ax, ay) || 1, v = Math.min(L, Math.min(cap || 999, spdOf(g, u) * (u.dash > g.t ? D.dash.spd : 1)) * dt), fc = D.fence, nx = fc ? clamp(u.x + ax / L * v, fc, W - fc) : u.x + ax / L * v, ny = fc ? clamp(u.y + ay / L * v, fc, H - fc) : u.y + ay / L * v; // fence：不會走到地圖外（有設才生效）
    turn(u, DM.atan2(ay, ax), dt); u.mv = true; u.walk += v;
    if (!g.block[cellOf(nx, ny)]) { u.x = nx; u.y = ny; } else if (!g.block[cellOf(nx, u.y)]) u.x = nx; else if (!g.block[cellOf(u.x, ny)]) u.y = ny; else { u.wp = null; unstick(g, u); }
    if (L <= v + 0.5) u.wp = null;
    return false;
  }
  function turn(u, a, dt) { let d = a - u.ang; while (d > Math.PI) d -= 6.28318; while (d < -Math.PI) d += 6.28318; u.ang += clamp(d, -dt * 12, dt * 12); }

  function path(g, x, y, tx, ty, sneak) { // 畫路線用
    const L = [[x, y]], f = field(g, cellOf(tx, ty), 0, sneak, cellOf(x, y)); let n = cellOf(x, y); for (let s = 0; s < 120 && f[n] > 0; s++) { const a = n % GX, b = (n - a) / GX; let m = -1, v = f[n]; for (const [dx, dy] of NB) { const p = a + dx, q = b + dy; if (p < 0 || q < 0 || p >= GX || q >= GY) continue; const i = idx(p, q); if (g.block[i] || (dx && dy && (g.block[idx(p, b)] || g.block[idx(a, q)]))) continue; if (f[i] < v) { v = f[i]; m = i; } } if (m < 0) break; n = m; L.push([(n % GX + 0.5) * C, (Math.floor(n / GX) + 0.5) * C]); } L.push([tx, ty]); return L;
  }
  // ---------- 視野 ----------
  const bare = (g, b) => !!(D.razeAll && g.noHq && g.noHq[b.o] && B[b.k].base); // 主基地沒了，剩下的基地位置對手都看得到，不用滿地圖找
  function vision(g) {
    for (const p of g.p) {
      p.vis.fill(0);
      const mark = (x, y, r) => { const R = r / C, cx = x / C - 0.5, cy = y / C - 0.5; for (let j = Math.max(0, Math.ceil(cy - R)); j <= Math.min(GY - 1, cy + R); j++) for (let i = Math.max(0, Math.ceil(cx - R)); i <= Math.min(GX - 1, cx + R); i++) if ((i - cx) * (i - cx) + (j - cy) * (j - cy) <= R * R) { const n = idx(i, j); p.vis[n] = 1; p.seen[n] = 1; } };
      for (const u of g.units) if (u.o === p.o) mark(u.x, u.y, U[u.k].sight * (g.dim || 1)); /* dim：關燈（deck/lights.js），平常沒有 */
      for (const b of g.blds) if (b.o === p.o) mark(b.x, b.y, b.up ? b.eye || B[b.k].sight : 70);
      if (p.scans) { p.scans = p.scans.filter(q => q.until > g.t); for (const q of p.scans) mark(q.x, q.y, q.r); } // 掃描
      for (const b of g.blds) if (b.o !== p.o && (seesB(p, b) || bare(g, b))) p.ghosts.set(b.id, { id: b.id, k: b.k, o: b.o, x: b.x, y: b.y, cx: b.cx, cy: b.cy, w: b.w, h: b.h, r: b.r, hp: b.hp, max: b.max, up: b.up, t: b.t, seen: g.t });
      if (g.posts) for (const b of g.posts) if (b.o !== p.o && !b.spot && seesB(p, b)) b.spot = true; // 對方看過這座哨塔了
      for (const [id, q] of p.ghosts) if (!g.byId.has(id) && (seesB(p, q) || bare(g, q))) p.ghosts.delete(id);
    }
  }
  const sees = (g, o, x, y) => !!g.p[o].vis[cellOf(x, y)];
  function seesB(p, b) { for (let i = 0; i < b.w; i++) for (let j = 0; j < b.h; j++) if (p.vis[idx(b.cx + i, b.cy + j)]) return true; return false; }
  const canSee = (g, o, e) => (e.b ? seesB(g.p[o], e) : sees(g, o, e.x, e.y));

  // ---------- 距離與傷害 ----------
  function gap(a, e) { if (!e.b) return hyp(a.x - e.x, a.y - e.y) - e.r - (a.b ? 0 : a.r); const dx = Math.max(e.cx * C - a.x, 0, a.x - (e.cx + e.w) * C), dy = Math.max(e.cy * C - a.y, 0, a.y - (e.cy + e.h) * C); return hyp(dx, dy) - (a.b ? 0 : a.r); }
  const def = e => (e.b ? B[e.k] : U[e.k]);
  const lvl = (g, u, k) => g.p[u.o].lv[k] || 0; // 科技等級，沒有這項科技就是 0
  const bf = (g, o, k) => { const p = g.p[o]; return p.buf && g.t < p.bufT ? p.buf[k] || 0 : 0; }; // 限時戰術的加成，沒有就是 0
  const spdOf = (g, u) => U[u.k].spd * (u.k !== 'wrk' ? 1 + bf(g, u.o, 'spd') : 1) * (U[u.k].raider ? 1 + D.ups.spd.gain * g.p[u.o].lv.spd : 1) * (u.k === 'gun' && lvl(g, u, 'stim') ? D.tech.stimSpd : 1) * (u.pack ? D.race.haul.slow : 1) * (g.deck ? g.deck.pace(g, u) : 1) * (u.gift && u.gift.spd ? u.gift.spd : 1);
  const rangeOf = (g, u) => def(u).range * (u.k === 'art' && lvl(g, u, 'siege') > 1 ? D.tech.longGun : 1) * (u.big ? tall(g, u.o).far[u.big] : 1) * (u.gift && u.gift.far ? u.gift.far : 1); // gift：吃家的本事（eat.js），沒有就照原本的
  // ---------- 三個種族：數字都在 cards.js 的 K.race。這一場沒有人選種族，下面這些完全不會執行 ----------
  const tall = (g, o) => (g.p[o].race === 'raise' ? D.race.raise.tall : D.race.grow); // 養出來的房子高多少：舊的養家、新的養家各一張表
  const cut = (g, p) => (p.race === 'haul' && g.t > D.race.haul.free ? D.race.haul.inc : 1); // 搬家：挖礦的收入打折
  const owed = p => (p.ice || 0) + Math.max(0, -p.gold); // 借家：一共欠多少。平常就是錢變負的；基地被打時欠的先放旁邊（ice），賺到的可以拿來花
  const credit = (g, o) => D.race.debt.per * g.blds.reduce((n, b) => n + (b.o === o && b.up && !b.dead && B[b.k].base && g.sites.some(s => s.cx === b.cx && s.cy === b.cy && s.ore.some(q => q.left > 0)) ? 1 : 0), 0); // 一座還有礦的基地可以欠多少
  const cash = (g, o) => { const p = g.p[o]; return p.race !== 'debt' ? p.gold : p.gold < 0 || p.ice > 0 ? Math.max(0, p.gold) : p.gold + credit(g, o); }; // 現在一次最多付得出多少
  const flags = p => { const n = owed(p); return p.race === 'debt' ? D.race.debt.flag.filter(v => n > v).length : 0; }; // 門口掛幾面紅旗
  const soft = (g, src, e) => { const z = g.race.long; return e.b ? z.bld : e.k === 'wrk' ? z.wrk : src.b ? z.tur : z.unit; }; // 交戰拉長：打在誰身上打幾折
  function nick(g, src, e, n) { // 打到人：手上扛的掉下來；打到房子：借家抵債
    if (!e.b) { if (e.pack) unload(g, e); return; } const p = g.p[src.o];
    if (p.race === 'debt' && owed(p) > 0) { let v = Math.min(owed(p), n * D.race.debt.back); p.stats.back = (p.stats.back || 0) + v; p.backN = (p.backN || 0) + v; if (p.ice > 0) { const a = Math.min(p.ice, v); p.ice -= a; v -= a; } p.gold += v; if (p.backN >= 15) { p.pops.push({ x: e.x, y: e.y, n: Math.round(p.backN), t: g.t, back: true }); p.backN = 0; } }
  }
  function fell(g, e) { // 有兵倒下：身上扛的掉下來；對手是搬家的話，他自己也變成一包
    if (e.pack) unload(g, e); if (e.k !== 'wrk' && g.p[1 - e.o].race === 'haul') lay(g, e.o, U[e.k].cost * D.race.haul.part, e.x, e.y);
  }
  function lay(g, o, v, x, y) { // 地上放一包（o：原主人，-1 是路口的舊貨）。旁邊已經有一包、加起來還扛得動，就疊上去
    const h = D.race.haul, m = o < 0 ? null : g.packs.find(q => !q.by && !q.done && q.o === o && q.v + v <= h.max && hyp(q.x - x, q.y - y) < h.stack); if (m) { m.v += v; m.n++; m.t = g.t; return m; }
    const c = freeNear(g, x, y), q = { id: g.nid++, o, v, n: 1, x: c.x, y: c.y, t: g.t, by: 0 }; g.packs.push(q); return q;
  }
  function scrap(g, b) { b.dead = true; for (let i = 0; i < g.block.length; i++) if (g.block[i] === b.id) g.block[i] = 0; g.ver++; g.fields.clear(); for (const it of b.q) g.p[b.o].gold += it.cost; fx(g, { k: 'boom', x: b.x, y: b.y, r: b.w * C * 0.5, o: b.o, life: 0.9 }); } // 自己拆掉一棟（借家）
  const unload = (g, u) => { const q = g.packs.find(z => z.id === u.pack); u.pack = 0; if (q && q.by === u.id) { q.by = 0; q.t = g.t; q.x = u.x; q.y = u.y; } };
  function grab(g, u, q) { // 抱起來。手上已經有的：疊上去，一次抱一大疊（最多值 load 元）
    const h = D.race.haul; if (q.by || q.done || u.dead || q.o === u.o || hyp(u.x - q.x, u.y - q.y) > h.reach) return false; if (!u.pack) { q.by = u.id; u.pack = q.id; return true; }
    const m = g.packs.find(z => z.id === u.pack); if (!h.load || !m || m === q || m.v + q.v > h.load) return false; m.v += q.v; m.n += q.n; if (q.ks) m.ks = [...(m.ks || []), ...q.ks]; if (m.o < 0) m.o = q.o; q.done = true; return true;
  }
  function meld(g, o, L, x, y) { // 搬家：把幾包收攏到這裡，三秒後變成槍兵。身價不超過包裹的身價；用不到的留在原地
    const z = D.race.haul.meld, c = U.gun.cost, p = g.p[o], room = Math.floor((popMax(g, o) - pop(g, o)) / U.gun.supply), n = Math.min(z.most, room, Math.floor(L.reduce((s, q) => s + q.v, 0) / Math.max(c, z.per))); if (n < z.least) return null; let v = 0, k = 0; const out = [];
    for (const q of L) { if (v >= n * Math.max(c, z.per)) break; v += q.v; k++; if (q.by) { const u = g.byId.get(q.by); if (u) u.pack = 0; q.by = 0; } q.done = true; fx(g, { k: 'meld', x: q.x, y: q.y, x2: x, y2: y, v: q.v, o: q.o, by: o, life: 0.6 }); }
    for (let i = 0; i < n; i++) { const a = i * 2.39996, r = 11 * Math.sqrt(i), s = freeNear(g, x + DM.cos(a) * r, y + DM.sin(a) * r), u = spawn(g, o, 'gun', s.x, s.y); u.raw = g.t + z.time; u.hp = u.max * z.hp; u.sq = 'raw'; u.old = true; out.push(u); }
    g.packs = g.packs.filter(q => !q.done); p.stats.meld = (p.stats.meld || 0) + 1; p.stats.meldN = (p.stats.meldN || 0) + n; p.stats.meldV = (p.stats.meldV || 0) + v; return { n, v, k };
  }
  function stepRace(g) {
    const Z = g.race;
    for (const p of g.p) {
      if (p.race === 'debt') { const z = Z.debt; if (g.tick % 10 === 0) { const hs = g.blds.filter(b => b.o === p.o && B[b.k].base && !b.dead); let n = 0; for (const u of g.units) if (u.o !== p.o && u.k !== 'wrk' && !u.dead && !u.air && hs.some(b => hyp(b.x - u.x, b.y - u.y) < z.near)) n++; if (n >= z.few) p.iceT = g.t + z.calm; if (p.iceT > g.t) { if (p.gold < 0) { p.ice = (p.ice || 0) - p.gold; p.gold = 0; } } else if (p.ice > 0) { p.gold -= p.ice; p.ice = 0; } }
        const n = owed(p), f = flags(p); if (n > 0.5 && !p.owing) { p.owing = true; p.stats.loans = (p.stats.loans || 0) + 1; p.peak = 0; } if (n > (p.peak || 0)) { if (n > z.flag[0] && !(p.peak > z.flag[0])) p.stats.big = (p.stats.big || 0) + 1; p.peak = n; } if (n < 0.5) p.owing = false; if (f > (p.flag || 0)) say(g, 1 - p.o, 'good', `他欠超過 ${z.flag[f - 1]} 元，掛出 ${f} 面紅旗：還完之前不能買兵${g.units.filter(u => u.o !== p.o && !u.dead && u.k !== 'wrk').length > 3 ? '，現在去打' : ''}`, p.home.x, p.home.y); p.flag = f; }
      if ((p.race === 'grow' || p.race === 'raise') && !p.rack) racks(g, p, Z[p.race].rack); if (p.race === 'raise') tread(g, p, Z.raise.stomp);
    }
    if (g.p.some(p => p.race === 'haul')) stepPacks(g, Z.haul);
  }
  function tread(g, p, z) { // 踩苗：敵人的兵在苗旁邊站滿 sec 秒，那棵退一步；整排 every 秒內最多退一步，最小的不會再退。真的退在 raise.js 做
    if (g.tick % 3) return; for (const r of p.rack) { const s = p.shelf && p.shelf[r.i], on = !!s && s.pot && s.sz > 0 && g.units.some(u => u.o !== p.o && u.k !== 'wrk' && !u.dead && !u.air && hyp(u.x - r.x, u.y - r.y) < z.r); r.on = on ? (r.on || 0) + 0.1 : 0; if (r.on >= z.sec - 1e-6 && g.t - (p.trodT ?? -99) >= z.every) { p.trodT = g.t; r.on = 0; p.trod = (p.trod || 0) + 1; (p.stompQ = p.stompQ || []).push(r.i); say(g, p.o, 'warn', '門口的苗被踩，退了一步', r.x, r.y); say(g, 1 - p.o, 'good', '踩到了，他那張牌退了一步', r.x, r.y); } }
  }
  function racks(g, p, z) { // 養家家門口的三個架子：放著手上那三張牌，純裝飾。開場挑好地方就不動；打不到、不擋路，只是不能在上面蓋房子
    const s = p.home, dir = p.o ? -1 : 1; p.rack = []; for (const i of [0, 1, 2]) {
      const cx = Math.round(s.x / C - 0.5) + dir * z.at[0], cy = Math.round(s.y / C - 0.5) + (i - 1) * z.at[1]; let q = null;
      for (let k = 0; k < 7 && !q; k++) for (let a = -k; a <= k && !q; a++) for (let b = -k; b <= k && !q; b++) if (Math.max(Math.abs(a), Math.abs(b)) === k && !canPlace(g, p.o, 'rack', cx + a, cy + b, true)) q = [cx + a, cy + b];
      if (q) p.rack.push({ i, at: q, x: (q[0] + 0.5) * C, y: (q[1] + 0.5) * C });
    }
  }
  function stepPacks(g, h) { // 搬家：地上的包裹、扛著的包裹、路口的舊貨
    const J = h.junk; if (g.t >= g.junkT) { g.junkT = g.t + J.every; const old = g.packs.filter(q => q.o < 0 && !q.done); if (old.length < J.max) { const L = J.at.map(([x, y]) => ({ x: (x + 0.5) * C, y: (y + 0.5) * C })).filter(s => !old.some(q => hyp(q.x - s.x, q.y - s.y) < 90)), s = g.junk0 ? L[Math.floor(g.rand() * L.length)] : L[0]; g.junk0 = true; if (s) lay(g, -1, g.t > J.late ? J.v2 : J.v, s.x, s.y); } }
    for (const q of g.packs) {
      if (q.by) { const u = g.byId.get(q.by); if (!u || u.dead || u.pack !== q.id) { q.by = 0; q.t = g.t; if (u) u.pack = 0; continue; } q.x = u.x; q.y = u.y; const p = g.p[u.o]; if ((g.tick + q.id) % 3 === 0 && g.blds.some(b => b.o === u.o && b.up && !b.dead && B[b.k].base && gap(u, b) < h.near)) { p.gold += q.v; p.stats.haul = (p.stats.haul || 0) + q.v; p.stats.hauls = (p.stats.hauls || 0) + 1; p.pops.push({ x: u.x, y: u.y, n: Math.round(q.v), t: g.t, pack: true }); u.pack = 0; q.done = true; } continue; }
      if (q.o < 0) continue; if (g.t - q.t > h.keep) { q.done = true; continue; }
      if ((g.tick + q.id) % 6 === 0) { const u = g.units.find(e => e.o === q.o && e.k !== 'wrk' && !e.dead && !e.air && !e.pack && hyp(e.x - q.x, e.y - q.y) < h.touch); if (u && !g.units.some(e => e.o !== q.o && e.k !== 'wrk' && !e.dead && !e.air && hyp(e.x - q.x, e.y - q.y) < h.fear)) { const p = g.p[q.o], v = q.v * h.self; p.gold += v; p.stats.took = (p.stats.took || 0) + v; p.pops.push({ x: q.x, y: q.y, n: Math.round(v), t: g.t, pack: true }); q.done = true; } } // 原主人碰到就拿回去（旁邊還有人在打的時候，兩邊都撿不了）
    }
    if (g.packs.some(q => q.done)) g.packs = g.packs.filter(q => !q.done);
  }
  const fx = (g, o) => { o.t = 0; g.fx.push(o); if (g.fx.length > 260) g.fx.shift(); };
  const say = (g, o, k, s, x, y) => g.log.push({ t: g.t, o, k, s, x, y });
  function damage(g, src, e, n) {
    if (e.dead) return; const d = def(e); if (g.race) n *= soft(g, src, e); n *= def(src).hit[e.b ? 'bld' : e.k] * (1 + (D.split ? D.split.w * lvl(g, src, 'w' + (src.b ? 'gun' : src.k)) : D.ups.atk.gain * g.p[src.o].lv.atk)); if (g.deck) n = g.deck.hurt(g, src, e, n); if (!n) return; if (D.split) { if (!e.b) n *= 1 - D.split.a * lvl(g, e, 'a' + e.k); } else if (D.ups.arm && !e.b && e.k !== 'wrk') n *= 1 - D.ups.arm.gain * g.p[e.o].lv.arm; /* split：每種兵各升各的，碉堡吃槍兵的武器 */
    if (!e.b && e.k !== 'wrk') { const c = bf(g, e.o, 'def'); if (c) n *= 1 - c; } if (!src.b) { const c = bf(g, src.o, 'atk'); if (c) n *= 1 + c; }
    if (D.cover && !e.b && e.k !== 'wrk') { if (g.t - (e.covT || -9) > 0.5) { e.covT = g.t; e.cov = g.blds.some(b => b.k === 'tur' && b.o === e.o && b.up && !b.dead && hyp(b.x - e.x, b.y - e.y) < D.cover.r); } if (e.cov) n *= 1 - D.cover.cut; } // 站在自己碉堡旁邊
    if (e.gift && e.gift.tough) n *= e.gift.tough; if (e.dash > g.t) n *= D.dash.hurt; if (D.showGood && !e.b && !src.b && def(src).good && def(src).good.includes(e.k) && g.t - (e.goodT || -9) > 0.9) { e.goodT = g.t; fx(g, { k: 'good', x: e.x, y: e.y, o: src.o, life: 0.7 }); } if (g.race) nick(g, src, e, Math.min(n, e.hp)); e.hp -= n; e.hit = 0.12; e.hurtT = g.t; e.by = src.id;
    const p = g.p[e.o]; if (!p.alert || g.t - p.alert.t > 8 || hyp(p.alert.x - e.x, p.alert.y - e.y) > 220) { if (e.k === 'post') { /* 哨塔自己會示警，不另外叫 */ } else if (e.b || e.k === 'wrk') { say(g, e.o, 'alarm', e.b ? `${d.name}被攻擊` : '工兵被攻擊', e.x, e.y); p.alert = { t: g.t, x: e.x, y: e.y }; } } else p.alert.t = g.t;
    if (e.hp <= 0) {
      e.dead = true; if (g.deck) g.deck.gone(g, e, src); if (g.race && !e.b) fell(g, e); if (e.k === 'wrk') { if (D.panic) for (const w of g.units) if (w.o === e.o && w.k === 'wrk' && !w.dead && !w.task && hyp(w.x - e.x, w.y - e.y) < D.panic) w.fear = Math.max(w.fear || 0, g.t + (D.panicT || 4)); /* 有同伴被打死：附近的工兵馬上去躲 */ const q = g.p[src.o]; q.wk = (q.wk || 0) + 1; q.stats.wk = (q.stats.wk || 0) + 1; if (src.crew) { src.crew.k++; if (D.loot && (src.sq === 'har' || src.sq === 'drop')) src.crew.loot += D.loot; } q.wkT = q.wkT || g.t + 1.2; q.wkX = e.x; q.wkY = e.y; if (D.loot && (src.sq === 'har' || src.sq === 'drop' || src.decoy)) { q.gold += D.loot; q.loot = (q.loot || 0) + D.loot; q.stats.loot = (q.stats.loot || 0) + D.loot; q.pops.push({ x: e.x, y: e.y, n: D.loot, t: g.t }); } } const k = g.p[src.o].stats, v = d.cost || 0; k.kills++; k.killValue += v; if (!e.b && e.k !== 'wrk') { const m = k.by || (k.by = {}); m[e.k] = (m[e.k] || 0) + v; } g.p[e.o].stats.lost += v; fx(g, { k: e.b ? 'boom' : 'die', x: e.x, y: e.y, r: e.b ? e.w * C * 0.7 : e.r, o: e.o, u: e.k, life: e.b ? 0.9 : 0.5 });
      if (e.b) { for (let i = 0; i < g.block.length; i++) if (g.block[i] === e.id) g.block[i] = 0; g.ver++; g.fields.clear(); say(g, e.o, 'lost', e.k === 'post' ? '哨塔被拆了，這條路不會再示警' : `${d.name}被摧毀`, e.x, e.y); say(g, src.o, 'good', e.k === 'post' ? '拆掉他的哨塔，他看不到這條路了' : `摧毀敵方${d.name}`, e.x, e.y); if (D.loseTech && e.k === 'lab') { const q = g.p[e.o], L = Object.keys(D.ups).filter(k => D.ups[k].tech && q.lv[k] > 0); if (L.length) { q.lost = q.lost || {}; for (const k of L) { q.lost[k] = Math.max(q.lost[k] || 0, q.lv[k]); q.lv[k] = 0; } const s = L.map(k => D.ups[k].name).join('、'); say(g, e.o, 'lost', `研究所沒了，失去${s}`, e.x, e.y); say(g, src.o, 'good', `他失去了${s}`, e.x, e.y); } } /* 研究所被拆，在那裡學的科技就沒了；重蓋好會拿回來（12-29 使用者） */ for (const it of e.q) g.p[e.o].gold += it.cost; }
    }
  }
  function fire(g, a, e) {
    const d = def(a), an = DM.atan2(e.y - a.y, e.x - a.x), mx = a.x + DM.cos(an) * (a.b ? 10 : a.r + 4), my = a.y + DM.sin(an) * (a.b ? 10 : a.r + 4);
    a.cd = d.every * (a.gift && a.gift.quick ? a.gift.quick : 1) * (a.k === 'gun' && lvl(g, a, 'stim') ? D.tech.stimRate : 1); a.shot = 0.12; a.ang = an;
    if (d.splash) { const T = hyp(e.x - a.x, e.y - a.y) / (d.shell || 260); g.shots.push({ src: a, o: a.o, x: mx, y: my, x0: mx, y0: my, tx: e.x, ty: e.y, t: 0, dur: T, r: d.splash }); fx(g, { k: 'muzzle', x: mx, y: my, a: an, big: 1, life: 0.16 }); }
    else { damage(g, a, e, 1); if (a.gift && a.gift.splash && !e.b) { const z = a.gift.splash, L = g.units.filter(u => u !== e && u.o !== a.o && !u.dead && !u.hide && !u.air && hyp(u.x - e.x, u.y - e.y) - u.r < z.r).sort((p, q) => hyp(p.x - e.x, p.y - e.y) - hyp(q.x - e.x, q.y - e.y)).slice(0, z.most); for (const u of L) damage(g, a, u, z.part); if (L.length) fx(g, { k: 'blast', x: e.x, y: e.y, r: z.r * 0.7, life: 0.18 }); } /* 吃了重砲：濺到旁邊，不會再濺出去 */ fx(g, { k: d.range < 20 ? 'slash' : 'trace', x: mx, y: my, x2: e.x + (g.rand() - 0.5) * 6, y2: e.y + (g.rand() - 0.5) * 6, a: an, o: a.o, w: d.trace || 1, life: d.range < 20 ? 0.16 : 0.09 }); }
  }
  // 聰明挑目標（D.smart 才有）：這一槍值多少錢 ＝ 打掉的血佔他幾成 × 他的身價；剋的、快死的、大家正在打的優先，打夠死了就換下一個
  function aims(g) { if (g.aimT === g.t) return g.aimM; const m = new Map(); for (const u of g.units) if (!u.dead && u.tgt && u.k !== 'wrk' && !u.air) { const e = g.byId.get(u.tgt); if (e && !e.b && !e.dead && gap(u, e) <= rangeOf(g, u) + 12) { const v = m.get(e.id) || { n: 0, d: 0 }; v.n++; v.d += def(u).hit[e.k]; m.set(e.id, v); } } g.aimT = g.t; return (g.aimM = m); }
  function worth(g, a, e, q, r0, near) {
    const d = def(a), n = d.hit[e.k] || 1, w = D.smart, mine = a.tgt === e.id, A = aims(g).get(e.id), put = A ? A.d - (mine ? n : 0) : 0; let v = n / e.max * (U[e.k].worth || U[e.k].cost || 50) * (1 + (1 - e.hp / e.max) * w.low);
    if (d.splash) { let c = 0; for (const z of near) if (z !== e && hyp(z.x - e.x, z.y - e.y) < d.splash + 8) c++; v *= 1 + c * 0.55; } // 砲車：往人堆裡打
    let s = -w.k * Math.log2(Math.max(0.05, v / 5)); if (put > 0) s += put >= e.hp ? w.over : -w.focus * Math.min(1, put / e.hp * 2); // 別人這一輪就會打死他：換人打
    return s + (q > r0 ? (q - r0) * w.walk + w.out + r0 * w.near : q * w.near) - (mine ? w.stick : 0) - (d.good && d.good.includes(e.k) ? w.good : 0);
  }
  function acquire(g, a, r) { // 挑目標：能打人的優先，再來工兵，最後才是建築
    let best = null, bs = 1e9; const o = a.o, sm = D.smart && undefined !== o && (a.b || a.k !== 'wrk'), r0 = sm ? rangeOf(g, a) : 0, near = sm && def(a).splash ? g.units.filter(e => e.o !== o && !e.dead && !e.hide && e.k !== 'wrk' && gap(a, e) < r + 60) : null;
    for (const e of g.units) if (e.o !== o && !e.dead && !e.hide) { const q = gap(a, e); if (q < r && sees(g, o, e.x, e.y)) { if (q < (def(a).min || -99)) continue; const s = sm && e.k !== 'wrk' ? worth(g, a, e, q, r0, near) - ((def(a).pri && def(a).pri[e.k] && a.k === 'fast') ? def(a).pri[e.k] * 0.5 : 0) : q + (e.k === 'wrk' ? (a.sq === 'har' || a.sq === 'drop' ? -130 : D.prey ?? 90) : 0) - (e.id === a.tgt ? 25 : 0) - ((def(a).pri && def(a).pri[e.k]) || 0) - (a.mic && e.k !== 'wrk' ? (def(a).good.includes(e.k) ? 45 : 0) + (1 - e.hp / e.max) * 35 : 0), s2 = g.deck ? g.deck.aim(g, a, e, s) : s; if (s2 < bs) { bs = s2; best = e; } } }
    if (!a.b && a.sq !== 'har') for (const e of g.blds) if (e.o !== o && !e.dead) { const q = gap(a, e); if (q < r && canSee(g, o, e)) { const s = q + (B[e.k].hit ? (a.b ? 999 : 60) : 200) - (e.id === a.tgt ? 25 : 0); if (s < bs) { bs = s; best = e; } } }
    if (g.posts && !a.b && a.k !== 'wrk' && a.sq !== 'har' && !a.hurry && !(a.sq === 'atk' && !a.on) /* 還在趕去跟主力會合的不停下來拆 */) for (const e of g.posts) if (e.o !== o && !e.dead) { const q = gap(a, e); if (q < r && canSee(g, o, e)) { const s = q + 210 - (e.id === a.tgt ? 25 : 0); if (s < bs) { bs = s; best = e; } } } // 哨塔：路過順手拆，有別的可打就先打別的
    return best;
  }

  // ---------- 隊伍：一起走，不分批送死 ----------
  function pace(g, u) {
    const o = u.ord, G = o.grp; if (!G || G.n < 2) return o.cap;
    if (g.t - G.t > 0.4) { G.t = g.t; const L = []; for (const i of G.ids) { const v = g.byId.get(i); if (v && !v.dead && v.ord.grp === G) L.push(remain(g, v)); } L.sort((a, b) => a - b); G.mid = L.length ? L[L.length >> 1] : 0; }
    const d = remain(g, u) - G.mid; if (G.mid < 90) return 0; return d < -45 ? o.cap * 0.4 : d > 45 ? 0 : o.cap;
  }
  function remain(g, u) { const o = u.ord, f = field(g, cellOf(o.gx, o.gy), 0, o.sneak, cellOf(u.x, u.y))[cellOf(u.x, u.y)]; return f < 1e8 ? f * C : hyp(o.gx - u.x, o.gy - u.y); }
  // ---------- 單兵操作：副官給了 u.mic 的兵才會 ----------
  // 打一下退一步、殘血往後站、砲車不往前擠；mic.out＝整隊邊退邊打，mic.x/y＝往哪裡退
  function wing(g, u, d, range, dt) { // 突襲車：從側面繞進去，先咬砲車和落單、殘血的；快不行了就退到隊伍後面喘一下
    const m = u.mic; if (u.hp < u.max * 0.35 && !u.rest) u.rest = g.t + 7;
    if (u.rest > g.t) { if (u.cd <= 0) { const t = acquire(g, u, range); if (t) { u.tgt = t.id; fire(g, u, t); } } if (hyp(m.x - u.x, m.y - u.y) > 34) moveTo(g, u, m.x, m.y, dt); return true; }
    if (!m.go) return false;
    if ((u.wT = (u.wT || 0) - dt) <= 0) {
      u.wT = 0.25 + g.rand() * 0.1; const own = g.units.filter(v => v.o === u.o && v.k === 'art' && !v.dead && !v.air), L = g.units.filter(e => e.o !== u.o && !e.dead && !e.hide && !e.air && (hyp(e.x - m.cx, e.y - m.cy) < 330 || hyp(e.x - u.x, e.y - u.y) < 140) && sees(g, u.o, e.x, e.y) && !(m.leash && hyp(e.x - m.ax, e.y - m.ay) > m.leash + 40) && !(m.zone && m.zone.some(z => hyp(z.x - e.x, z.y - e.y) < z.r - 10))); let best = null, bs = 1e9;
      for (const e of L) { let s = hyp(e.x - u.x, e.y - u.y) - (1 - e.hp / e.max) * 60 - (e.id === u.wN ? 45 : 0); if (e.k === 'fast' && own.some(v => hyp(v.x - e.x, v.y - e.y) < 170)) s -= 320; /* 先救自己的砲車 */ else if (e.k === 'fast' && hyp(e.x - m.cx, e.y - m.cy) < 190) s -= 130; else if (e.k === 'art') s -= 260 - 34 * L.reduce((n, v) => n + (v.k === 'gun' && hyp(v.x - e.x, v.y - e.y) < 130 ? 1 : 0), 0); /* 護衛太多就先不衝 */ else if (e.k === 'wrk') s += 60; else if (e.k === 'gun') for (const v of L) if (v !== e && v.k === 'gun' && hyp(v.x - e.x, v.y - e.y) < 80) s += 16; if (s < bs) { bs = s; best = e; } } u.wN = best ? best.id : 0;
    }
    const e = u.wN && g.byId.get(u.wN); if (!e || e.dead || e.hide) return false; const q = gap(u, e); u.tgt = e.id;
    if (q <= range) { turn(u, DM.atan2(e.y - u.y, e.x - u.x), dt); if (u.cd <= 0) fire(g, u, e); return true; }
    if (q > 120 && u.arcN !== e.id) { // 還遠：先繞到側面，不從正面撞進去
      if (!u.arc || u.arc.id !== e.id) { u.arc = null; const vx = e.x - m.cx, vy = e.y - m.cy, L = hyp(vx, vy) || 1; for (const s of u.id & 1 ? [1, -1] : [-1, 1]) { const x = e.x - vy / L * s * 125, y = e.y + vx / L * s * 125; if (x > 12 && y > 12 && x < W - 12 && y < H - 12 && !g.block[cellOf(x, y)]) { u.arc = { id: e.id, x, y, t: g.t }; break; } } if (!u.arc) u.arcN = e.id; }
      if (u.arc) { if (hyp(u.arc.x - u.x, u.arc.y - u.y) < 42 || g.t - u.arc.t > 3) { u.arcN = e.id; u.arc = null; } else { moveTo(g, u, u.arc.x, u.arc.y, dt); return true; } }
    }
    const a = e.k === 'fast' && g.units.find(v => v.o === u.o && v.k === 'art' && !v.dead && !v.air && hyp(v.x - e.x, v.y - e.y) < 200); if (a && q > 50) moveTo(g, u, (e.x + a.x) / 2, (e.y + a.y) / 2, dt); /* 攔在他和砲車中間 */ else moveTo(g, u, e.x, e.y, dt); return true;
  }
  function micro(g, u, d, range, dt) {
    if (D.free && u.k === 'fast' && !u.mic.out) return wing(g, u, d, range, dt); const m = u.mic; if ((u.micT = (u.micT || 0) - dt) <= 0) {
      u.micT = 0.12 + g.rand() * 0.06; let id = 0, bs = 1e9; for (const e of g.units) if (e.o !== u.o && !e.dead && !e.hide && !e.air && e.k !== 'wrk') { const s = gap(u, e) - rangeOf(g, e); if (s < bs && sees(g, u.o, e.x, e.y)) { bs = s; id = e.id; } } u.near = id;
    }
    const e = u.near && g.byId.get(u.near), live = e && !e.dead && !e.hide, q = live ? gap(u, e) : 1e9, er = live ? rangeOf(g, e) : 0, weak = u.hp < u.max * 0.4 && !d.bold, hot = m.zone && m.zone.find(z => hyp(z.x - u.x, z.y - u.y) < z.r);
    if (u.cd <= 0 && d.range > 20 && (m.out || weak || hot)) { const t = acquire(g, u, range); if (t) { u.tgt = t.id; fire(g, u, t); } } // 邊退邊打：冷卻好了就回頭開一槍
    let back = m.out || !!hot; if (!back && live) back = u.k === 'art' ? q < 120 && u.cd > 0.2 : d.range > 20 ? (er < range && q < range * 0.9 && u.cd > 0.1) || (weak && q < er + 18 && u.cd > 0.1) : weak && q < 120;
    if (m.adv && !m.out && u.k === 'gun') { back = live && ((er < 40 && q < range * 0.6 && u.cd > 0.1) || (weak && q < er + 18 && u.cd > 0.1)); if (!back && live && m.step && u.cd > 0.12 && q > range * 0.72 && q < range + 40) { moveTo(g, u, e.x, e.y, dt); return true; } } // 往前壓：打一下、往前墊一步
    if (!back) return false; if (hyp(m.x - u.x, m.y - u.y) < 26 && (m.out || !live)) { u.mv = false; return true; }
    let tx = m.x, ty = m.y; if (live && q < 200) { const L = hyp(u.x - e.x, u.y - e.y) || 1, M = hyp(m.x - u.x, m.y - u.y) || 1, ax = clamp(u.x + ((u.x - e.x) / L * 0.6 + (m.x - u.x) / M * 0.6) * 46, 10, W - 10), ay = clamp(u.y + ((u.y - e.y) / L * 0.6 + (m.y - u.y) / M * 0.6) * 46, 10, H - 10); if (!g.block[cellOf(ax, ay)] && clear(g, u.x, u.y, ax, ay)) { tx = ax; ty = ay; } }
    moveTo(g, u, tx, ty, dt); u.step = 0.25; return true;
  }
  // 每隻單獨下令（cmd = { x, y, tgt }）：目標在射程內而且裝填好了就開火，其他時間照 x,y 走；沒有 x 就站著瞄準
  function byCmd(g, u, d, range, dt) {
    const m = u.cmd; let e = m.tgt && g.byId.get(m.tgt); if (e && (e.dead || e.hide || e.air || !canSee(g, u.o, e))) e = null;
    if (e) { const q = gap(u, e); if (q <= range && q >= (d.min || -99)) { turn(u, DM.atan2(e.y - u.y, e.x - u.x), dt); if (u.cd <= 0) fire(g, u, e); } }
    if (m.x != null && hyp(m.x - u.x, m.y - u.y) > 3) moveTo(g, u, clamp(m.x, 8, W - 8), clamp(m.y, 8, H - 8), dt);
  }
  // ---------- 單位 ----------
  function stepUnit(g, u, dt) {
    if (u.hp < u.max && u.k !== 'wrk' && g.t - (u.hurtT || -9) > 3) { const c = bf(g, u.o, 'heal'); if (c) u.hp = Math.min(u.max, u.hp + c * u.max * dt); }
    const d = U[u.k]; u.hit = Math.max(0, u.hit - dt); u.shot = Math.max(0, (u.shot || 0) - dt); u.cd -= dt; u.mv = false;
    if (u.air) return; if (g.deck && g.deck.act(g, u, dt)) return; if (u.raw) { if (g.t < u.raw) return; u.raw = 0; u.hp += (1 - D.race.haul.meld.hp) * u.max; } /* 還在拼：不能動、不能打，打得掉 */ if (u.k === 'wrk') return stepWorker(g, u, dt);
    const o = u.ord, range = rangeOf(g, u); if (u.hp < u.max && lvl(g, u, 'stim') > 1 && g.t - (u.hurtT || -9) > 4) u.hp = Math.min(u.max, u.hp + D.tech.heal * dt);
    if (u.slip && u.cd <= 0 && d.range > 20 && (o.t === 'move' || o.t === 'amove')) { const e = acquire(g, u, range); if (e && !e.b) fire(g, u, e); } // 繞後的步兵邊走邊開槍，不停下來
    if (D.free && !u.slip && o.t === 'move' && u.cd <= 0 && d.range > 20 && !d.min) { const e = acquire(g, u, range); if (e && !e.b) { fire(g, u, e); u.cd *= 1.7; } } // 撤退時邊跑邊回頭開槍，射得比較慢
    if (u.cmd) return byCmd(g, u, d, range, dt); // 每隻單獨下令：打誰、走去哪
    if (u.mic && o.t !== 'move' && micro(g, u, d, range, dt)) return;
    if (o.t !== 'move') {
      if ((u.acq -= dt) <= 0) { u.acq = 0.25 + g.rand() * 0.1; let e = null; if (o.pref) { e = g.byId.get(o.pref); if (!e || e.dead || e.hide) { o.pref = 0; e = null; } else if ((!o.firm && gap(u, e) > range + 120) || !canSee(g, u.o, e)) e = null; else if (o.firm) { if (o.firm < 2 && gap(u, e) > range) { const n = acquire(g, u, range); if (n && !n.b && n.k !== 'wrk') e = n; } } /* firm：認定這個目標。1＝還沒走到之前，射程內有兵就先打；2＝什麼都不管 */ else if (e.b) { const n = acquire(g, u, D.free ? Math.max(range + 80, 220) : range + 10); if (n && !n.b && (D.free || n.k !== 'wrk')) e = n; } }
        const quiet = o.quiet && hyp(o.gx - u.x, o.gy - u.y) > 170; if (quiet) { u.tgt = null; e = null; } if (!quiet) e = e || acquire(g, u, D.free && (u.sq === 'atk' || (u.mic && u.mic.adv)) ? Math.max(range + 70, 190) : Math.max(range + 35, 145)); u.tgt = e ? e.id : null; }
      let e = u.tgt && g.byId.get(u.tgt);
      if (e && u.mic && u.mic.leash && gap(u, e) > range && hyp(e.x - u.mic.ax, e.y - u.mic.ay) > u.mic.leash + range) { e = acquire(g, u, range); u.tgt = e ? e.id : null; u.acq = 0.4; } // 守軍不追出掩護範圍
      if (e && u.mic && u.mic.zone && !e.b && gap(u, e) > range && u.mic.zone.some(z => hyp(e.x - z.x, e.y - z.y) < z.r - range)) { e = acquire(g, u, range); u.tgt = e ? e.id : null; u.acq = 0.4; } // 他躲在碉堡射程深處：站在外面打不到，不要在門口一直進進出出
      if (e && o.t === 'idle' && !o.pref && o.x != null && gap(u, e) > range && hyp(u.x - o.x, u.y - o.y) > 150) { e = null; u.tgt = null; u.acq = 0.8; } // 閒著的兵不會一路追到對面家
      if (e && !e.dead && !e.hide) {
        const q = gap(u, e);
        if (q <= range && q >= (d.min || -99)) { u.ch = 0; turn(u, DM.atan2(e.y - u.y, e.x - u.x), dt); if (u.cd <= 0) fire(g, u, e); return; }
        if (!e.b && !o.pref && (u.ch = (u.ch || 0) + dt) > 4) { u.ch = 0; u.tgt = null; u.acq = 1.6; return; } // 追不到就算了
        if (o.t !== 'hold') { if (e.b) { const px = clamp(u.x, e.cx * C - 8, (e.cx + e.w) * C + 8), py = clamp(u.y, e.cy * C - 8, (e.cy + e.h) * C + 8); moveTo(g, u, px, py, dt, e.id, o.sneak); } else if (d.min && q < d.min) moveTo(g, u, clamp(u.x * 2 - e.x, 8, W - 8), clamp(u.y * 2 - e.y, 8, H - 8), dt); else moveTo(g, u, e.x, e.y, dt); return; }
      }
    }
    if (o.t === 'move' || o.t === 'amove') {
      const near = hyp(o.x - u.x, o.y - u.y);
      if (moveTo(g, u, near > 150 && o.gx != null ? o.gx : o.x, near > 150 && o.gy != null ? o.gy : o.y, dt, 0, o.sneak && near > 130 ? o.sneak : 0, o.t === 'amove' ? pace(g, u) : 0) || (near < 40 && (u.stuck = (u.stuck || 0) + dt) > 1.2)) { u.ord = { t: 'idle', x: u.x, y: u.y, pref: o.pref }; u.stuck = 0; } else if (near >= 40) u.stuck = 0;
    } else if (o.t === 'idle' && !u.tgt && o.x != null && g.p[u.o].alert && g.t - g.p[u.o].alert.t < 1.5 && hyp(g.p[u.o].alert.x - o.x, g.p[u.o].alert.y - o.y) < 260) moveTo(g, u, g.p[u.o].alert.x, g.p[u.o].alert.y, dt); // 附近的自己人被打，自動去救
    else if (o.t === 'idle' && o.x != null && !u.tgt && hyp(o.x - u.x, o.y - u.y) > 26) moveTo(g, u, o.x, o.y, dt); // 打完回原位
  }
  // ---------- 工兵：自己採礦，要蓋房子時派一個去 ----------
  function pickOre(g, u) {
    let best = null, bs = 1e9;
    for (const s of g.sites) { const h = g.blds.find(b => B[b.k].base && b.o === u.o && b.up && b.cx === s.cx && b.cy === s.cy); if (!h) continue; for (const q of s.ore) if (q.left > 0 && !(D.eco.ore && q.workers >= D.eco.perOre) && !(D.digFix && q.noV === g.ver)) { const v = q.workers * 400 + (q.workers >= D.eco.perOre ? 5000 : 0) + hyp(q.x - u.x, q.y - u.y) - (q.gold ? 350 : 0); if (v < bs) { bs = v; best = q; } } }
    return best;
  }
  function digSpot(g, u, q, x, y) { // 站著挖的位置：平常就是原本算的點；那一點在石頭裡（礦貼著地圖邊），改站緊貼著礦、走得到的空格。沒有就回傳 null（D.digFix 才用）
    if (!g.block[cellOf(x, y)]) return { x, y };
    if (q.stV !== g.ver) { q.stV = g.ver; q.st = [[-1, 0], [2, 0], [0, -1], [1, -1], [0, 1], [1, 1]].map(([a, b]) => [q.cx + a, q.cy + b]).filter(([a, b]) => a >= 0 && b >= 0 && a < GX && b < GY && !g.block[idx(a, b)]).map(([a, b]) => ({ x: (a + 0.5) * C, y: (b + 0.5) * C })).filter(s => canReach(g, u, s.x, s.y)); }
    let best = null, bs = 1e9; q.st.forEach((s, i) => { const v = hyp(s.x - x, s.y - y) + ((i + u.id) % 2) * 6; if (v < bs) { bs = v; best = s; } }); return best;
  }
  function stepWorker(g, u, dt) {
    const p = g.p[u.o], near = (e, m) => gap(u, e) < m; u.trip += dt;
    if (!u.task && (g.tick + u.id) % 6 === 0) { const d = u.hide ? D.calm || 200 : D.fear || 80, f = g.units.some(e => e.o !== u.o && e.k !== 'wrk' && !e.dead && !e.air && !(e.landT > g.t - 2.5) && hyp(e.x - u.x, e.y - u.y) < (D.fearArmy && !u.hide && !U[e.k].raider && !e.slip ? D.fearArmy : d)); if (f) { u.fear = g.t + 2; } }
    if (!u.task && p.bell > g.t && hyp(u.x - p.bellX, u.y - p.bellY) < 210) u.fear = Math.max(u.fear || 0, g.t + 0.3); // 敲鐘
    if (!u.task && u.fear > g.t) { if (u.hide) return; const h = hqOf(g, u); if (h && !(D.shelter && g.units.filter(e => e.hide === h.id).length >= D.shelter)) { if (near(h, 5)) { u.hide = h.id; u.digging = false; if (u.load) { const n = u.load * (1 + D.ups.inc.gain * p.lv.inc + (p.incAdd || 0)) * p.inc * (1 + bf(g, u.o, 'inc')) * cut(g, p); p.gold += n; p.stats.mined += n; u.load = 0; } u.job = 'ore'; u.mt = 0; u.trip = 0; } else moveTo(g, u, clamp(u.x, h.cx * C - 4, (h.cx + h.w) * C + 4), clamp(u.y, h.cy * C - 4, (h.cy + h.h) * C + 4), dt, h.id); return; } }
    if (u.hide) { u.hide = 0; }
    if (u.task) { // 去蓋東西
      const k = u.task, x = (k.cx + B[k.k].w / 2) * C, y = (k.cy + B[k.k].h / 2) * C, dd = hyp(Math.max(k.cx * C - u.x, 0, u.x - (k.cx + B[k.k].w) * C), Math.max(k.cy * C - u.y, 0, u.y - (k.cy + B[k.k].h) * C));
      if (dd > 14) { // 走向預定地本身（一定是空地），不走到旁邊的石頭裡
        moveTo(g, u, x, y, dt); if (k.lx == null || hyp(k.lx - u.x, k.ly - u.y) > 6) { k.lx = u.x; k.ly = u.y; k.st = 0; } else k.st += dt;
        if (k.st > 2.5) { k.st = 0; k.tries = (k.tries || 0) + 1; unstick(g, u); u.wp = null; const w = g.units.filter(v => v !== u && v.o === u.o && v.k === 'wrk' && !v.task && !v.dead).sort((a, b) => hyp(a.x - x, a.y - y) - hyp(b.x - x, b.y - y))[0]; if (k.tries > 3 || !canReach(g, u, x, y)) { p.gold += k.cost; u.task = null; say(g, u.o, 'warn', `${B[k.k].name}過不去，錢退回來了`, x, y); } else if (w) { u.task = null; w.task = k; w.wp = null; } }
        return;
      }
      u.task = null; const e = canPlace(g, u.o, k.k, k.cx, k.cy, true); if (e) { p.gold += k.cost; say(g, u.o, 'warn', `${B[k.k].name}蓋不了：${e}`, x, y); return; }
      const b = addB(g, u.o, k.k, k.cx, k.cy); if (k.big != null) { const z = tall(g, u.o), m = z.hp[k.big]; b.big = k.big; b.max *= m; b.hp *= m; b.stout = m; } say(g, u.o, 'info', `${B[k.k].name}開工`, b.x, b.y); return;
    }
    if (u.ore && (u.ore.left <= 0 || ((g.tick + u.id) % 40 === 0 && u.job === 'ore' && u.ore.workers > D.eco.perOre))) { u.ore.workers--; u.ore = null; }
    if (u.ore && (g.tick + u.id) % 30 === 0) { const s = g.sites[u.ore.site]; if (!g.blds.some(b => b.o === u.o && B[b.k].base && b.up && !b.dead && b.cx === s.cx && b.cy === s.cy)) { u.ore.workers--; u.ore = null; if (u.job === 'ore') u.mt = 0; } } // 基地沒了，換別的礦
    if (!u.ore) { u.ore = pickOre(g, u); if (u.ore) u.ore.workers++; else if (!(D.digFix && u.load && u.job === 'home')) /* 手上還揹著：先交回家 */ { if (D.digFix) u.digging = false; /* 礦挖完了：不再做挖的動作 */ const h = hqOf(g, u); if (h && !near(h, 40)) moveTo(g, u, h.x, h.y, dt, h.id); return; } }
    if (u.job === 'ore') {
      const q = u.ore, dx = clamp(u.x, q.cx * C, (q.cx + 2) * C), dy = clamp(u.y, q.cy * C, (q.cy + 1) * C);
      const off = hyp(u.x - dx, u.y - dy); if (off > u.r + 5) { const s = g.sites[q.site], a = DM.atan2(s.y - q.y, s.x - q.x), side = u.id % 2 ? 9 : -9; let sx = q.x + DM.cos(a) * 21 + DM.sin(a) * side, sy = q.y + DM.sin(a) * 17 - DM.cos(a) * side; if (D.digFix) { const z = digSpot(g, u, q, sx, sy); if (!z) { q.noV = g.ver; q.workers--; u.ore = null; return; } sx = z.x; sy = z.y; } if (!(D.digFix && off < u.r + 16 && (q.stV === g.ver || (cellOf(u.x, u.y) === cellOf(sx, sy) && !clear(g, u.x, u.y, sx, sy))))) /* 已經到了礦旁邊那一格、再過去就卡住：差一點點也挖得到 */ { moveTo(g, u, sx, sy, dt); return; } }
      turn(u, DM.atan2(q.y - u.y, q.x - u.x), dt); u.digging = true;
      const hh = hqOf(g, u), back = hh ? Math.max(0, gap(u, hh) - 6) / U.wrk.spd : 1; // 挖到剛好來得及在一趟 4 秒內回到基地，收入才不受遠近影響
      if ((u.mt += dt) >= 0.6 && u.trip + back >= D.eco.trip) { u.mt = 0; u.digging = false; u.load = D.eco.load * (q.gold ? 2 : 1); u.job = 'home'; if (D.eco.ore) dig(g, u, q); }
      return;
    }
    const h = hqOf(g, u); if (!h) return;
    if (near(h, 7)) { const n = u.load * (1 + D.ups.inc.gain * p.lv.inc + (p.incAdd || 0)) * p.inc * (1 + bf(g, u.o, 'inc')) * cut(g, p); p.gold += n; p.stats.mined += n; u.load = 0; u.job = 'ore'; u.trip = clamp(u.trip - D.eco.trip, 0, 1.2);  p.pops.push({ x: u.x, y: u.y, n: Math.round(n), t: g.t }); return; }
    moveTo(g, u, clamp(u.x, h.cx * C - 4, (h.cx + h.w) * C + 4), clamp(u.y, h.cy * C - 4, (h.cy + h.h) * C + 4), dt, h.id);
  }
  function dig(g, u, q) { // 礦會挖完：空了就從地圖上消失，工兵自己換去別的礦
    if (q.left <= 0) return; q.left = Math.max(0, q.left - u.load); if (q.left > 0) return; for (let i = 0; i < 2; i++) if (g.block[idx(q.cx + i, q.cy)] === -2) g.block[idx(q.cx + i, q.cy)] = 0; g.ver++; g.fields.clear();
    const s = g.sites[q.site]; if (s.ore.every(z => z.left <= 0)) say(g, u.o, 'dry', `${s.name}挖完了，${mines(g, u.o) > 0 ? '工兵換去別的礦' : '沒有別的礦可以挖'}`, s.x, s.y);
  }
  const canReach = (g, u, x, y) => field(g, cellOf(x, y), 0, 0, cellOf(u.x, u.y))[cellOf(u.x, u.y)] < 1e9;
  function staff(g, b) { // 新基地蓋好：多出來的工兵自動過去；金礦的話，直接從普通礦調人
    const s = g.sites.find(q => q.cx === b.cx && q.cy === b.cy); if (!s) return; const live = s.ore.filter(q => q.left > 0); let n = live.reduce((k, q) => k + Math.max(0, D.eco.perOre - q.workers), 0);
    const L = g.units.filter(u => u.o === b.o && u.k === 'wrk' && !u.task && !u.dead && u.ore && u.ore.site !== s.id && !u.ore.gold).sort((x, y) => (y.ore.workers > D.eco.perOre) - (x.ore.workers > D.eco.perOre) || hyp(x.x - s.x, x.y - s.y) - hyp(y.x - s.x, y.y - s.y));
    for (const u of L) { if (n <= 0) break; if (!s.gold && u.ore.workers <= D.eco.perOre) break; u.ore.workers--; u.ore = live.find(q => q.workers < D.eco.perOre); u.ore.workers++; u.mt = 0; n--; }
  }
  function hqOf(g, u) { let b = null, bd = 1e9; for (const h of g.blds) if (B[h.k].base && h.o === u.o && h.up && !h.dead) { const d = hyp(h.x - (u.ore ? u.ore.x : u.x), h.y - (u.ore ? u.ore.y : u.y)); if (d < bd) { bd = d; b = h; } } return b; }

  function separate(g) { // 互相推開，不疊在一起
    const L = g.units; for (let i = 0; i < L.length; i++) { const a = L[i]; if (a.k === 'wrk' || a.air || a.fly || a.held) continue; for (let j = i + 1; j < L.length; j++) { const b = L[j]; if (b.k === 'wrk' || b.air || b.fly || b.held) continue; const dx = b.x - a.x, dy = b.y - a.y, m = a.r + b.r + 1; if (dx > m || dx < -m || dy > m || dy < -m) continue; const d = hyp(dx, dy); if (d >= m) continue; const n = d || 1, k = (m - d) * (D.free && a.o === b.o && (a.k === 'fast') !== (b.k === 'fast') ? 0.08 : 0.35), /* 車子可以從自己人中間穿過去 */ wa = b.mv === a.mv ? 0.5 : a.mv ? 0.35 : 0.65, ux = d ? dx / n : 1, uy = d ? dy / n : 0; push(g, a, -ux * k * wa * 2, -uy * k * wa * 2); push(g, b, ux * k * (1 - wa) * 2, uy * k * (1 - wa) * 2); } }
  }
  function push(g, u, dx, dy) { const x = clamp(u.x + dx, 6, W - 6), y = clamp(u.y + dy, 6, H - 6); if (!g.block[cellOf(x, y)]) { u.x = x; u.y = y; } }

  // ---------- 建築 ----------
  function stepBld(g, b, dt) {
    const d = B[b.k], p = g.p[b.o]; b.hit = Math.max(0, (b.hit || 0) - dt); b.shot = Math.max(0, (b.shot || 0) - dt);
    if (!b.up) { b.t += dt; b.hp = Math.min(b.max, b.hp + d.hp * (b.stout || 1) * 0.8 * dt / d.time); if (b.t >= d.time) { b.up = true; say(g, b.o, 'good', `${d.name}完工`, b.x, b.y); fx(g, { k: 'ring', x: b.x, y: b.y, r: b.w * C * 0.8, o: b.o, life: 0.6 }); if (d.base) staff(g, b); const q = g.p[b.o]; if (b.k === 'lab' && q.lost) { const L = Object.keys(q.lost); for (const k of L) q.lv[k] = Math.max(q.lv[k], q.lost[k]); q.lost = null; say(g, b.o, 'good', `拿回${L.map(k => D.ups[k].name).join('、')}`, b.x, b.y); } } return; }
    if (d.hit) { b.cd -= D.bell && d.base ? dt * ((d.quiet ? 0 : 1) + D.bell * (b.men || 0) * (g.p[b.o].bell > g.t ? D.bellUp : 1)) : dt; if ((b.acq = (b.acq || 0) - dt) <= 0) { b.acq = 0.25; if (D.bell && d.base) { b.men = 0; for (const u of g.units) if (u.hide === b.id && !u.dead) b.men++; } /* 躲進來的工兵幫忙開火 */ const e = acquire(g, b, d.range * (b.far || 1) * (b.big ? tall(g, b.o).far[b.big] : 1)); b.tgt = e ? e.id : null; } const e = b.tgt && g.byId.get(b.tgt); if (e && !e.dead && gap(b, e) <= d.range * (b.far || 1) * (b.big ? tall(g, b.o).far[b.big] : 1)) { b.ang = DM.atan2(e.y - b.y, e.x - b.x); if (b.cd <= 0) fire(g, b, e); } }
    if (b.q.length) { const it = b.q[0]; b.qt += dt * (1 + bf(g, b.o, 'train')) * (b.big ? tall(g, b.o).train[b.big] : 1); if (b.qt >= it.time) { b.qt = 0; b.q.shift(); const a = b.o ? -1 : 1; if (it.mix) { muster(g, b, it, a); return; } const u = spawn(g, b.o, it.k, b.x + a * (b.w * C / 2 + 10), b.y + (g.rand() - 0.5) * b.h * C * 0.7); p.stats.made++; if (it.k !== 'wrk') { const to = it.to || b.rally || p.rally; if (it.to) u.ms = true; if (it.tag) { u.sq = it.tag; u.pid = it.pid; } if (to) { const n = g.units.reduce((s, v) => s + (v.o === b.o && v !== u && v.k !== 'wrk' && v.ord.x != null && hyp(v.ord.x - to.x, v.ord.y - to.y) < 110), 0), a = n * 2.39996, r = 15 * Math.sqrt(n), q = freeNear(g, to.x + DM.cos(a) * r, to.y + DM.sin(a) * r), z = clear(g, to.x, to.y, q.x, q.y) ? q : to; order(g, b.o, [u.id], z.x, z.y); } /* 集合時散開站 */ else u.ord = { t: 'idle', x: u.x + a * 24, y: u.y }; } } }
  }

  function muster(g, b, it, a) { // 一整隊同時走出來：排成一塊，再一起往集合點走
    if (it.out) { const z = g.byId.get(it.out); if (z && !z.dead && z.up) b = z; else it.out = null; } // 有前線堡壘：從那裡出來
    const L = []; let i = 0; for (const [k, n] of it.mix) for (let j = 0; j < n; j++, i++) { const row = i % 6, col = Math.floor(i / 6), q = freeNear(g, b.x + a * (b.w * C / 2 + 14 + col * 17), b.y + (row - 2.5) * 17), u = spawn(g, b.o, k, q.x, q.y); u.sq = it.tag; u.pid = it.pid; if (it.gift) { u.gift = it.gift; if (it.gift.hp) { u.max *= it.gift.hp; u.hp *= it.gift.hp; } } if (it.out) u.fwd = true; L.push(u.id); g.p[b.o].stats.made++; }
    fx(g, { k: 'ring', x: b.x + a * 50, y: b.y, r: 40 + L.length * 2, o: b.o, life: 0.8 }); const to = it.to || g.p[b.o].rally; order(g, b.o, L, to.x, to.y, 'amove', { loud: true }); return L.map(i => g.byId.get(i));
  }

  // ---------- 指令：玩家和電腦用同一套 ----------
  function order(g, o, ids, x, y, how, opt = {}) { // how: amove 邊走邊打（預設）、move 撤退不還手
    const us = ids.map(i => g.byId.get(i)).filter(u => u && !u.b && u.o === o && !u.dead && u.k !== 'wrk'); if (!us.length) return 0;
    const spots = []; const c = freeNear(g, x, y); // 排成一團，不擠在同一點
    for (let i = 0, n = 0; n < us.length && i < 400; i++) { const r = 11 * Math.sqrt(i), a = i * 2.39996, q = { x: clamp(c.x + DM.cos(a) * r, 8, W - 8), y: clamp(c.y + DM.sin(a) * r, 8, H - 8) }; if (g.block[cellOf(q.x, q.y)] || (i && !clear(g, c.x, c.y, q.x, q.y))) continue; if (spots.some(s => hyp(s.x - q.x, s.y - q.y) < 21)) continue; spots.push(q); n++; }
    const vx = c.x - us[0].x, vy = c.y - us[0].y; us.sort((a, b) => (U[a.k].range - U[b.k].range) || a.id - b.id); spots.sort((a, b) => (b.x * vx + b.y * vy) - (a.x * vx + a.y * vy)); // 射程短的站前面
    const cap = how === 'move' || D.free ? 0 : Math.min(...us.map(u => spdOf(g, u))), sneak = (opt.sneak || us.every(u => U[u.k].raider)) && !opt.loud && hyp(vx, vy) > 260 ? o + 1 : 0, grp = cap ? { ids: us.map(u => u.id), n: us.length, t: -9, mid: 0 } : null;
    us.forEach((u, i) => { const s = spots[i] || c; u.ord = { t: how || 'amove', x: s.x, y: s.y, cap, sneak, grp, gx: c.x, gy: c.y, quiet: how !== 'move' && hyp(vx, vy) > 260 && !opt.loud && (sneak > 0 || us.length < 3) }; u.ch = 0; u.tgt = null; u.wp = null; u.acq = 0; u.stuck = 0; }); return us.length;
  }
  function attack(g, o, ids, id, opt) { const e = g.byId.get(id); if (!e) return 0; const n = order(g, o, ids, e.x, e.y, 'amove', opt); for (const i of ids) { const u = g.byId.get(i); if (u && u.ord && u.o === o && u.k !== 'wrk') u.ord.pref = id; } return n; } // 優先打這個，打完或他死了就繼續留在那裡打
  function lift(g, o, ids, x, y) { // 空投：把一隊兵裝上運輸艇，沿地圖邊緣飛過去放下來
    const L = ids.map(i => g.byId.get(i)).filter(u => u && u.o === o && !u.dead && !u.air); if (!L.length) return null; const c = L.reduce((m, u) => ({ x: m.x + u.x / L.length, y: m.y + u.y / L.length }), { x: 0, y: 0 }), q = freeNear(g, x, y), ey = y < H / 2 ? 14 : H - 14;
    const pts = [[c.x, c.y], [c.x + (x - c.x) * 0.3, ey], [c.x + (x - c.x) * 0.85, ey], [q.x, q.y]], pod = { id: g.nid++, o, ids: L.map(u => u.id), pts, i: 0, x: c.x, y: c.y, ang: 0, zap: 0 };
    for (const u of L) { u.air = pod.id; u.hide = -1; u.tgt = null; u.ord = { t: 'idle' }; } (g.pods = g.pods || []).push(pod); return pod;
  }
  function stepPods(g, dt) {
    for (const d of g.pods) {
      const L = d.ids.map(i => g.byId.get(i)).filter(u => u && !u.dead); if (!L.length) { d.done = true; fx(g, { k: 'boom', x: d.x, y: d.y, r: 26, o: d.o, life: 0.9 }); continue; } let v = D.tech.podSpd * dt;
      while (v > 0 && d.i < d.pts.length - 1) { const [tx, ty] = d.pts[d.i + 1], a = tx - d.x, b = ty - d.y, l = hyp(a, b); if (l > 1) d.ang = DM.atan2(b, a); if (l <= v) { d.x = tx; d.y = ty; v -= l; d.i++; } else { d.x += a / l * v; d.y += b / l * v; v = 0; } }
      for (const u of L) { u.x = d.x; u.y = d.y; }
      if ((d.zap -= dt) <= 0) { d.zap = 0.5; for (const b of g.blds) if (b.o !== d.o && b.up && !b.dead && B[b.k].hit && !B[b.k].quiet && hyp(b.x - d.x, b.y - d.y) < B[b.k].range + 25) { const u = L[Math.floor(g.rand() * L.length)]; damage(g, b, u, D.tech.flak); b.ang = DM.atan2(d.y - b.y, d.x - b.x); b.shot = 0.12; fx(g, { k: 'trace', x: b.x, y: b.y, x2: d.x, y2: d.y - 18, a: b.ang, o: b.o, w: 1.6, life: 0.12 }); } }
      if (d.i >= d.pts.length - 1) { d.done = true; const boost = g.p[d.o].lv.drop > 1; L.forEach((u, i) => { const r = 13 * Math.sqrt(i), a = i * 2.39996, q = freeNear(g, d.x + DM.cos(a) * r, d.y + DM.sin(a) * r); u.x = q.x; u.y = q.y; u.air = 0; u.hide = 0; u.landT = g.t; if (boost) u.dash = g.t + 6; u.ord = { t: 'idle', x: u.x, y: u.y }; }); fx(g, { k: 'ring', x: d.x, y: d.y, r: 60, o: d.o, life: 0.8 }); if (sees(g, 1 - d.o, d.x, d.y)) say(g, 1 - d.o, 'alarm', '敵人空投進來了', d.x, d.y); }
    }
    g.pods = g.pods.filter(d => !d.done);
  }
  const hqs = (g, o) => g.blds.filter(b => b.o === o && B[b.k].base);
  const has = (g, o, k) => g.blds.some(b => b.o === o && b.k === k && b.up && !b.dead);
  const maker = (g, o, k) => g.blds.filter(b => b.o === o && b.up && !b.dead && B[b.k].makes && B[b.k].makes.includes(k) && b.q.length < 5).sort((a, b) => a.q.length - b.q.length || a.qt - b.qt)[0];
  const pop = (g, o) => g.units.reduce((s, u) => s + (u.o === o ? U[u.k].supply : 0), 0) + g.blds.reduce((s, b) => s + (b.o === o ? b.q.reduce((n, i) => n + (i.sup ?? U[i.k].supply), 0) : 0), 0);
  const popMax = (g, o) => Math.min(D.popMax, D.popBase + (g.popAdd || 0) + D.popExp * g.blds.filter(b => b.o === o && b.k === 'exp' && b.up).length);
  const workers = (g, o) => g.units.reduce((s, u) => s + (u.o === o && u.k === 'wrk'), 0) + g.blds.reduce((s, b) => s + (b.o === o ? b.q.reduce((n, i) => n + (i.k === 'wrk' ? i.n || 1 : 0), 0) : 0), 0);
  const mines = (g, o, all) => g.sites.reduce((s, q) => s + (g.blds.some(b => b.o === o && B[b.k].base && (b.up || all) && b.cx === q.cx && b.cy === q.cy) ? q.ore.filter(z => z.left > 0).length * D.eco.perOre : 0), 0); // 坐得下幾個工兵
  function canTrain(g, o, k) { const d = U[k]; if (g.over) return '結束了'; if (d.need && !has(g, o, d.need)) return `要先蓋${B[d.need].name}`; const m = maker(g, o, k); if (!m) { const w = Object.keys(B).find(q => B[q].makes && B[q].makes.includes(k)); return has(g, o, w) ? '排隊滿了' : `要先蓋${B[w].name}`; } if (d.supply && pop(g, o) + d.supply > popMax(g, o)) return popMax(g, o) < D.popMax ? '兵力滿了，開分基地可以 +20' : '兵力滿了'; if (k === 'wrk' && workers(g, o) >= mines(g, o, true) + 2) return '礦區坐滿了，去開分基地'; if (cash(g, o) < d.cost) return '錢不夠'; return null; }
  function train(g, o, k, to, tag) { const e = canTrain(g, o, k); if (e) return e; const m = maker(g, o, k), d = U[k]; g.p[o].gold -= d.cost; g.p[o].stats.spent += d.cost; m.q.push({ k, time: d.time, cost: d.cost, to: to || null, tag }); return null; }
  function canPlace(g, o, k, cx, cy, arrive) {
    const d = B[k]; if (cx < 0 || cy < 0 || cx + d.w > GX || cy + d.h > GY) return '超出地圖';
    if (d.need && !has(g, o, d.need)) return `要先蓋${B[d.need].name}`;
    for (let i = 0; i < d.w; i++) for (let j = 0; j < d.h; j++) { const n = idx(cx + i, cy + j); if (g.block[n]) return '這裡被擋住了'; if (!g.p[o].seen[n]) return '還沒探索過'; if (d.far && !arrive && !g.p[o].vis[n]) return '要看得到才能蓋'; }
    if (g.race) for (const p of g.p) if (p.rack) for (const r of p.rack) if (r.at[0] >= cx - 1 && r.at[0] <= cx + d.w && r.at[1] >= cy - 1 && r.at[1] <= cy + d.h) return '離其他建築太近'; /* 養家的架子 */ if (d.base && k === 'hq') return '主基地只有一座'; if (k === 'lab' && !arrive && (g.blds.some(b => b.o === o && b.k === 'lab') || g.units.some(u => u.o === o && u.task && u.task.k === 'lab'))) return '研究所一座就夠了';
    if (d.base) { if (!g.sites.some(s => s.cx === cx && s.cy === cy)) return '基地要蓋在礦區旁'; }
    else {
      for (let i = -1; i <= d.w; i++) for (let j = -1; j <= d.h; j++) { const a = cx + i, b = cy + j; if (a >= 0 && b >= 0 && a < GX && b < GY && (g.block[idx(a, b)] > 0 || g.block[idx(a, b)] === -2)) return '離其他建築太近'; }
      for (const s of g.sites) { if (cx < s.cx + 3 && cx + d.w > s.cx && cy < s.cy + 3 && cy + d.h > s.cy) return '這裡要留給基地'; for (const q of s.ore) if (q.left > 0 && between(s, q, (cx + d.w / 2) * C, (cy + d.h / 2) * C, d.w * C / 2 + 6)) return '會擋到採礦'; }
      if (d.far && g.blds.some(b => b.o !== o && (canSee(g, o, b) || g.p[o].ghosts.has(b.id)) && hyp(b.x - (cx + d.w / 2) * C, b.y - (cy + d.h / 2) * C) < 180)) return '離敵人的建築太近';
      if (!d.far) for (const [x, y, w, h] of g.map.keep) for (const m of [0, 1]) { const a = m ? GX - x - w : x, b = m ? GY - y - h : y; if (cx < a + w && cx + d.w > a && cy < b + h && cy + d.h > b) return '大門口要留路'; }
      if (!d.far && !g.blds.some(b => b.o === o && B[b.k].base && b.up && hyp(b.x - (cx + d.w / 2) * C, b.y - (cy + d.h / 2) * C) < D.buildRange)) return '離自己的基地太遠';
    }
    if (g.units.some(u => u.o !== o && inRect(u, { cx, cy, w: d.w, h: d.h }, 4) && sees(g, o, u.x, u.y))) return '敵人在這裡';
    if (!arrive && g.units.some(u => u.o === o && u.task && u.task.cx < cx + d.w && u.task.cx + B[u.task.k].w > cx && u.task.cy < cy + d.h && u.task.cy + B[u.task.k].h > cy)) return '已經要蓋了';
    return null;
  }
  function between(s, q, x, y, r) { const dx = q.x - s.x, dy = q.y - s.y, t = clamp(((x - s.x) * dx + (y - s.y) * dy) / (dx * dx + dy * dy), 0, 1); return hyp(s.x + dx * t - x, s.y + dy * t - y) < r; }
  function build(g, o, k, cx, cy, blind, paid) { // blind：現在看不到的地方也派人去蓋；paid：副官已經付過錢了
    const d = B[k], e = canPlace(g, o, k, cx, cy, blind); if (e) return e; if (!paid && cash(g, o) < d.cost) return '錢不夠';
    const x = (cx + d.w / 2) * C, y = (cy + d.h / 2) * C, w = g.units.filter(u => u.o === o && u.k === 'wrk' && !u.task && !u.dead).sort((a, b) => hyp(a.x - x, a.y - y) + (a.load ? 40 : 0) + (a.ore && a.ore.gold ? 300 : 0) - hyp(b.x - x, b.y - y) - (b.load ? 40 : 0) - (b.ore && b.ore.gold ? 300 : 0))[0]; if (!w) return '沒有工兵了';
    g.p[o].gold -= d.cost; g.p[o].stats.spent += d.cost; w.task = { k, cx, cy, cost: d.cost }; w.wp = null; return null;
  }
  const techs = p => Object.keys(D.ups).reduce((n, k) => n + (D.ups[k].tech ? Math.max(p.lv[k], (p.lost && p.lost[k]) || 0) : 0), 0), upCost = (g, o, k) => (D.ups[k].tech ? (g.p[o].lv[k] < D.ups[k].max ? Math.round(D.tech.cost[techs(g.p[o])] * (D.ups[k].part || 1)) : undefined) : D.ups[k].cost[g.p[o].lv[k]]); // 科技：學得越多，下一個越貴
  function canUp(g, o, k) { const p = g.p[o], c = upCost(g, o, k), d = D.ups[k]; if (p.doing && (!D.tech || d.time)) return '正在升級'; if (c == null) return '已經滿級'; if (d.need && !has(g, o, d.need)) return `要先蓋${B[d.need].name}`; if (cash(g, o) < c) return '錢不夠'; return null; }
  function upgrade(g, o, k) { const e = canUp(g, o, k); if (e) return e; const p = g.p[o], c = upCost(g, o, k); p.gold -= c; p.stats.spent += c; if (!D.ups[k].time) { p.lv[k]++; p.upT = g.t; say(g, o, 'good', D.ups[k].say ? D.ups[k].say(p.lv[k]) : k === 'inc' ? `採集 ${p.lv[k]} 級，每趟帶回 ${Math.round(D.eco.load * (1 + D.ups.inc.gain * p.lv.inc + (p.incAdd || 0)))}` : k === 'spd' ? `引擎 ${p.lv[k]} 級，突襲車更快` : k === 'arm' ? `護甲 ${p.lv[k]} 級，全軍少受 ${Math.round(D.ups.arm.gain * 100 * p.lv[k])}% 傷害` : `武器 ${p.lv[k]} 級，傷害 +10%`); } else p.doing = { k, t: 0, time: D.ups[k].time }; return null; }
  // 每秒收入估計：算實際在採的工兵
  function income(g, o) { const p = g.p[o]; let n = 0; for (const q of g.ore) if (q.left > 0) { let w = 0; for (const u of g.units) if (u.o === o && u.ore === q && !u.task && !u.hide) w++; n += Math.min(w, D.eco.perOre) * (q.gold ? 2 : 1); } return n * D.eco.rate * (1 + D.ups.inc.gain * p.lv.inc + (p.incAdd || 0)) * p.inc * (1 + bf(g, o, 'inc')) * cut(g, p); }

  function step(g, dt) {
    if (g.over) return; g.t += dt; g.tick = (g.tick || 0) + 1;
    for (const e of g.events) if (!e.done && g.t >= e.at) { e.done = true; for (const p of g.p) p.gold += e.gold; g.popAdd = (g.popAdd || 0) + (e.pop || 0); for (const o of [0, 1]) say(g, o, 'event', e.text); g.eventT = g.t; }
    for (const p of g.p) if (p.doing && (!D.ups[p.doing.k].tech || has(g, p.o, 'lab')) && (p.doing.t += dt) >= p.doing.time) { const d = D.ups[p.doing.k]; p.lv[p.doing.k]++; say(g, p.o, 'good', d.done ? d.done[p.lv[p.doing.k] - 1] : `${d.name}升到 ${p.lv[p.doing.k]} 級`); p.upT = g.t; p.upK = p.doing.k; p.doing = null; }
    for (const u of g.units) if (!u.dead) stepUnit(g, u, dt);
    for (const b of g.blds) if (!b.dead) stepBld(g, b, dt);
    if (g.pods && g.pods.length) stepPods(g, dt); if (g.race) stepRace(g); if (g.deck) g.deck.step(g, dt);
    for (const s of g.shots) { s.t += dt; const q = Math.min(1, s.t / s.dur); s.x = s.x0 + (s.tx - s.x0) * q; s.y = s.y0 + (s.ty - s.y0) * q; if (q >= 1) { s.done = true; const n = 1; for (const e of g.units) if (e.o !== s.o && !e.dead && !e.hide) { const m = hyp(e.x - s.tx, e.y - s.ty) - e.r; if (m < s.r) damage(g, s.src, e, n * (m < s.r * 0.5 ? 1 : 0.6)); } for (const e of g.posts ? g.blds.concat(g.posts) : g.blds) if (e.o !== s.o && !e.dead && gap({ x: s.tx, y: s.ty, b: 1 }, e) < 4) damage(g, s.src, e, n); fx(g, { k: 'blast', x: s.tx, y: s.ty, r: s.r, life: 0.4 }); } }
    g.shots = g.shots.filter(s => !s.done); separate(g);
    if (g.units.some(u => u.dead)) { for (const u of g.units) if (u.dead) { g.byId.delete(u.id); if (u.ore) u.ore.workers--; if (u.task) { g.p[u.o].gold += u.task.cost; say(g, u.o, 'warn', `去蓋${B[u.task.k].name}的工兵被打死了，錢退回來了`, u.x, u.y); } } g.units = g.units.filter(u => !u.dead); }
    if (g.blds.some(b => b.dead)) { for (const b of g.blds) if (b.dead) g.byId.delete(b.id); g.blds = g.blds.filter(b => !b.dead); }
    if (g.posts && g.posts.some(b => b.dead)) { for (const b of g.posts) if (b.dead) g.byId.delete(b.id); g.posts = g.posts.filter(b => !b.dead); }
    if ((g.visT -= dt) <= 0) { g.visT = 0.15; vision(g); }
    for (const f of g.fx) f.t += dt; g.fx = g.fx.filter(f => f.t < f.life);
    for (const p of g.p) if (p.wkT && g.t > p.wkT) { say(g, p.o, 'good', `打掉 ${p.wk} 個工兵，他每秒少賺 ${(p.wk * D.eco.rate * (1 + D.ups.inc.gain * g.p[1 - p.o].lv.inc)).toFixed(1)}${p.loot ? `，搶到 ${p.loot}` : ''}`, p.wkX, p.wkY); p.wk = 0; p.loot = 0; p.wkT = 0; }
    for (const p of g.p) p.pops = p.pops.filter(q => g.t - q.t < 1);
    if ((g.histT -= dt) <= 0) { g.histT = 5; for (const o of [0, 1]) g.p[o].hist.push({ t: Math.round(g.t), inc: income(g, o), army: g.units.reduce((s, u) => s + (u.o === o && u.k !== 'wrk' ? U[u.k].cost : 0), 0), wrk: g.units.reduce((s, u) => s + (u.o === o && u.k === 'wrk'), 0), gold: Math.floor(g.p[o].gold) }); }
    if (D.mend && g.t < (g.late || D.overload).at) for (const b of g.blds) if (B[b.k].base && b.up && !b.dead && b.hp < b.max && g.t - (b.hurtT ?? -99) > D.mend.wait) b.hp = Math.min(b.max, b.hp + b.max * D.mend.rate * dt); // 基地沒人打就自己回血
    (D.razeAll ? judge2 : judge)(g);
  }
  function judge(g) { // 主基地沒了就輸；五分鐘後主基地會自己掉血，不會拖成無限場
    const V = g.late || D.overload, m = [0, 1].map(o => g.blds.find(b => b.o === o && b.k === 'hq'));
    if (g.t >= V.warn && !g.warned) { g.warned = true; for (const o of [0, 1]) say(g, o, 'event', V.warnText); }
    if (g.t >= V.at && m[0] && m[1]) { if (!g.over5) { g.over5 = true; for (const o of [0, 1]) say(g, o, 'alarm', V.text); } const n = [0, 1].map(o => g.blds.filter(b => b.o === o && B[b.k].base && b.up).length); for (const o of [0, 1]) m[o].hp -= V.dps * (n[o] > n[1 - o] ? 0.5 : 1) / 30; if (m[0].hp <= 0 || m[1].hp <= 0) { g.byTime = true; const v = o => m[o].hp + g.p[o].stats.mined / 1e4; g.over = v(0) >= v(1) ? 'win' : 'lose'; } return; }
    if (!m[1]) g.over = 'win'; else if (!m[0]) g.over = 'lose';
  }
  function judge2(g) { // 拆光對面所有基地才算贏（12-29 使用者，D.razeAll）。蓋到一半的也算一座；同時沒有就比誰挖得多
    const V = g.late || D.overload, L = [0, 1].map(o => g.blds.filter(b => b.o === o && B[b.k].base && !b.dead)), gone = g.noHq || (g.noHq = [false, false]);
    for (const o of [0, 1]) if (!gone[o] && L[o].length && !L[o].some(b => b.k === 'hq')) { gone[o] = true; say(g, o, 'event', `主基地沒了，還剩 ${L[o].length} 座基地，守住就還沒輸`); say(g, 1 - o, 'event', `他的主基地倒了，再拆 ${L[o].length} 座就贏`); }
    if (g.t >= V.warn && !g.warned) { g.warned = true; for (const o of [0, 1]) say(g, o, 'event', V.warnText); }
    if (g.t >= V.at) { if (!g.over5) { g.over5 = true; for (const o of [0, 1]) say(g, o, 'alarm', V.text); } for (const o of [0, 1]) for (const b of L[o]) { b.hp -= V.dps * (L[o].length > L[1 - o].length ? 0.5 : 1) / 30; if (b.hp <= 0) { b.dead = true; g.byTime = true; for (let i = 0; i < g.block.length; i++) if (g.block[i] === b.id) g.block[i] = 0; g.ver++; g.fields.clear(); say(g, o, 'lost', `${B[b.k].name}撐不住，倒了`, b.x, b.y); } } }
    const n = L.map(l => l.filter(b => !b.dead).length); if (n[0] && n[1]) return; if (n[0] || n[1]) { g.over = n[0] ? 'win' : 'lose'; return; } g.over = g.p[0].stats.mined >= g.p[1].stats.mined ? 'win' : 'lose';
  }
  const api = { moveTo, unstick, turn, fire, damage, say, fx, rangeOf, meld, scrap, cash, owed, credit, flags, grab, unload, lay, D, C, addB, spawn, arrive: muster, GX, GY, W, H, make, step, order, attack, lift, spdOf, techs, train, canTrain, build, canPlace, upgrade, canUp, upCost, income, has, pop, sees, canSee, gap, freeNear, clear, field, cellOf, hyp, clamp, acquire, maker, popMax, workers, mines, hqs, path };
  if (typeof module !== 'undefined') module.exports = api; else root.RTS = api;
})(this);
