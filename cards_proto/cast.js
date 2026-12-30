// cast.js：導播視角。替玩家決定現在看哪裡：基地被打 → 正在打的 → 剛發生的事 → 沒事就輪流看主力、騷擾隊、每一座基地。
// 只看不改：不碰規則、不用遊戲的亂數、不叫副官做事，所以重播和勝負不受影響。數字都在最上面的 Z。
//
// game.js 只有這幾個地方叫這裡：
//   CAST.mount({...}) 開頭給一次要用的東西；CAST.tick(dt) 每一格、在鏡頭移動之前叫；CAST.at() 現在要對準哪裡（cam.f === 'cast' 的時候）
//   CAST.reset() 新的一場；CAST.tapView() 手指按下時：剛換過畫面的話，回傳換之前的畫面，照那個算點到哪裡
// 開關在暫停選單（game.js 的 pause()）：按一下叫 CAST.toggle()，會記住。CAST.state()：{ on 開關, label 現在看哪裡（畫面上不寫，測試用）, sec 玩家自己看、還有幾秒才接手, f 現在看的是哪一群 }
(function (root) {
'use strict';
const Z = {
  rest: 8,        // 玩家自己動過鏡頭，停幾秒才接手
  own: 20,        // 有主力（X.scene）的時候：停這麼久才回去跟主力；想早點回去，點標題就好
  rest9: 3,       // 主力剛打光：停在原地幾秒讓人看到結果，再回家
  least: 4.1,     // 每個畫面至少幾秒（只有基地剛被打可以插隊）
  calm: 3.05,     // 沒在打的畫面（看家、看路上的隊）：滿這麼久，有人開打就可以走
  glance: 18,     // 同一場一直打：每隔這麼久，回頭看一眼家
  floor: 2.98,    // 看的那隊打光、什麼都看不到了：最少也看滿這麼久，不閃一下就走
  flash: .9,      // 基地被打可以插隊，但剛換過的畫面至少留這麼久，不然像閃一下
  swap: 5.5,      // 好幾邊同時打，約幾秒換一次
  big: 7, small: 4.2, // 決勝負的那邊看久一點、另一邊短一點
  event: 3,       // 剛發生的事看幾秒
  stale: 5,       // 事情過了幾秒就不看了
  gap: 9,         // 兩件「剛發生的事」至少隔幾秒
  idle: { atk: 11.5, har: 10.5, drop: 10, fort: 10, out: 8, home: 10.5 }, // 沒事的時候每個地方看幾秒
  want: { atk: 1.6, har: 1.3, drop: 1.3, fort: .7, out: .8, home: 1 }, // 多久沒看 × 這個，大的先看
  cap: { idle: 5, event: 7, fight: 11, base: 12 }, // 最近一分鐘已經換了這麼多次，這一種就先不換
  lull: 2.2,      // 幾秒沒人掉血＝打完了
  risk: 740, riskB: 500, // 敵人（或他的房子）在這個距離內：再幾秒就會打，先不轉頭看別的
  near: 200, meet: 250, // 掉血的地方多近算同一場；敵人多近算快打起來了
  hurt: 14,       // 一秒多內掉幾滴血才算打起來
  up: .45,        // 手指放開多久才可以換
  word: 1.6,      // 同一個畫面裡，那行字至少停幾秒才換
  after: .95,     // 看的那隊打光了（或打完了）：多停幾秒，讓人看到結果
  last: .3,       // 主基地的血少於這麼多：決戰，鎖住不換
  doomed: 2.5,    // 再幾秒就會打光的小隊：不為了牠切過去
  late: 4.5,      // 開打已經超過 1.4 秒、又只剩這幾秒：趕過去只看得到空地，也不去
  reach: 640,     // 畫面裡什麼都沒了：這個距離內還有東西，就慢慢移過去看，不算換畫面
  tap: .3,        // 剛換過畫面幾秒內按下去：照換之前的畫面算
};
let H = null, on = true; try { on = localStorage.getItem('cards-cast') !== '0'; } catch {}
let cur = null, LL = [], cuts = [], hp = new Map(), spots = [], evs = [], seenAt = {}, scanT = -9, lastG = null, known = null, evT = -99, upT = -99, old = null, label = '', labT = 0, wordT = 0, sid = 0; const down = new Set();
const hyp = Math.hypot;

// ───── 手指：按著、剛放開的時候都不換
if (typeof addEventListener === 'function') { addEventListener('pointerdown', e => { if (!e.isTrusted && !e.pointerId) return; /* 界面自己轉按給舊按鈕的，不是手指 */ down.add(e.pointerId); old9(e); }, true); for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { down.delete(e.pointerId); if (H) upT = H.clock(); }, true); addEventListener('blur', () => down.clear()); addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && !e.buttons && down.size) down.clear(); }, true); for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { tapV = null; }); /* 地圖那邊處理完才清掉 */ }
let tapV = null; const old9 = () => { tapV = H && old && H.clock() - old.t < Z.tap && H.clock() >= old.t ? old : null; };

// ───── 現況
const mineB = g => g.blds.filter(b => b.o === 0 && !b.dead && b.up && H.B[b.k] && H.B[b.k].base), army = u => !u.dead && !u.hide && u.k !== 'wrk' && !u.air;
const main9 = () => { const h = H.P().home; let b = null, d = 1e9; for (const q of mineB(H.g())) { const k = hyp(q.x - h.x, q.y - h.y); if (k < d) { d = k; b = q; } } return b; }, home9 = () => !!(cur && cur.f === 'home' && (cur.kind === 'scene' ? cur.hm : cur.kind !== 'event' && (cur.base ? cur.base === main9() : cur.id === 'home')));
const siteName = (g, b) => { const s = g.sites.find(s => s.cx === b.cx && s.cy === b.cy) || g.sites.slice().sort((p, q) => hyp(p.x - b.x, p.y - b.y) - hyp(q.x - b.x, q.y - b.y))[0]; return s ? (s.main ? '主基地' : s.name || '分礦') : '基地'; };
const road = y => H.roads()[Math.max(0, Math.min(2, Math.floor(y / H.WH * 3)))];
function place(x, y) { const g = H.g(), P = H.P(); for (const b of mineB(g)) if (hyp(b.x - x, b.y - y) < 330) return siteName(g, b); if (hyp(P.away.x - x, P.away.y - y) < 380) return '他家'; for (const s of g.sites) if (!s.main && hyp(s.x - x, s.y - y) < 210) return (s.x > H.WW / 2) === (P.away.x > H.WW / 2) && Math.abs(s.x - P.away.x) < H.WW * .3 ? `他的${s.name || '分礦'}` : s.name || '礦區'; for (const t of P.towers) if (hyp(t.x - x, t.y - y) < 150) return `${road(y)}哨塔`; return road(y); }

// 每 0.12 秒看一次：誰在掉血、誰快碰到敵人、剛發生什麼
function scan(now) {
  const g = H.g(), P = H.P(), R = H.R, t = g.t, U = g.units, seen = u => u.o === 0 || R.sees(g, 0, u.x, u.y), next = new Map();
  for (const s of spots) { const f = Math.exp(-Math.max(0, t - s.at) / 1.1); s.pow *= f; s.loss = (s.loss || 0) * f; s.at = t; }
  const hit = (x, y, n, home, wrk, us) => { let s = spots.find(s => hyp(s.x - x, s.y - y) < Z.near); if (!s) spots.push(s = { id: 'f' + (++sid), x, y, pow: 0, at: t, last: t, on: false, t0: now, home: null }); const k = Math.min(.5, n / (s.pow + n + 30)); s.x += (x - s.x) * k; s.y += (y - s.y) * k; s.pow += n; s.last = t; if (home) s.home = t; if (wrk) s.wrk = t; if (us) s.loss = (s.loss || 0) + n; };
  for (const u of [...U, ...g.blds]) { if (u.o !== 0 && u.o !== 1) continue; if (u.dead) continue; const b = u.w != null && !('sq' in u) && H.B[u.k], h = hp.get(u.id); if (h && u.hp < h.hp - .01 && seen(u)) hit(u.x, u.y, Math.min(h.hp - u.hp, 60), u.o === 0 && (b || u.k === 'wrk'), u.o === 0 && u.k === 'wrk', u.o === 0 && !b && u.k !== 'wrk'); next.set(u.id, { hp: u.hp, x: u.x, y: u.y, o: u.o, w: b || u.k === 'wrk' }); }
  for (const [id, h] of hp) if (!next.has(id) && (h.o === 0 || R.sees(g, 0, h.x, h.y)) && h.hp > 0) hit(h.x, h.y, Math.min(h.hp, 60), h.o === 0 && h.w, false, h.o === 0 && !h.w); hp = next;
  spots = spots.filter(s => t - s.last < Z.lull && t >= s.last); for (const s of spots) { if (!s.on && s.pow > Z.hurt) { s.on = true; s.t0 = now; } const L = U.filter(u => army(u) && hyp(u.x - s.x, u.y - s.y) < 270 && seen(u)); s.v = L.reduce((a, u) => a + H.U[u.k].cost, 0); s.mine = L.filter(u => u.o === 0); s.ttl = s.mine.length && s.loss > 4 ? s.mine.reduce((a, u) => a + u.hp, 0) / (s.loss / 1.1) : 99; if (s.mine.length) s.ttl = Math.min(s.ttl, s.mine.reduce((a, u) => a + u.hp, 0) / (14 * Math.max(.1, L.length - s.mine.length))); /* 對面每隻一秒大約打 14 滴 */ { const mv = s.mine.reduce((a, u) => a + H.U[u.k].cost, 0); s.few = s.mine.length > 0 && s.mine.length < 3 && s.v - mv > 3 * mv; } s.dead = !L.length && !g.blds.some(b => !b.dead && hyp(b.x - s.x, b.y - s.y) < 200 && (b.o === 0 || (b.o === 1 && R.sees(g, 0, b.x, b.y)))) && !U.some(u => u.o === 0 && !u.dead && hyp(u.x - s.x, u.y - s.y) < 200); }
  // 剛發生的事
  const put = (k, x, y, text, id) => { if (now - evT > 1) evs.push({ id: k + (id ?? ''), k, x, y, text, t: now }); }, p = g.p[0], bs = mineB(g), arts = U.filter(u => u.o === 0 && u.k === 'art' && !u.dead), burst = p.burst ? p.burst.t : 0, blo = (p.shelf || []).map(z => !!(z && z.bloom)), sir = P.siren ? P.siren.t0 : 0;
  if (!known) known = { bs: new Set(bs.map(b => b.id)), art: new Set(arts.map(u => u.id)), artT: -99, burst, blo, bloT: -99, sir };
  else { for (const b of bs) if (!known.bs.has(b.id)) { known.bs.add(b.id); put('mine', b.x, b.y, `${siteName(g, b)}・蓋好了`, b.id); }
    for (const u of arts) if (!known.art.has(u.id)) { known.art.add(u.id); if (t - known.artT > 40) put('art', u.x, u.y, `${place(u.x, u.y)}・${H.U.art.name}練好了`); known.artT = t; }
    if (burst !== known.burst) { known.burst = burst; const b = bs[0]; if (b && p.burst) put('cash', b.x + (P.away.x > b.x ? 70 : -70), b.y + 60, `${siteName(g, b)}・收到 ${p.burst.name}`); }
    blo.forEach((z, i) => { if (z && !known.blo[i] && t - known.bloT > 25) { const r = (p.rack || [])[i]; if (r) { known.bloT = t; put('bloom', r.x, r.y, `主基地・${p.shelf[i].name.replace(/\s*[×+].*$/, '')}長到最大`); } } }); known.blo = blo;
    if (sir !== known.sir) { known.sir = sir; const s = P.siren; if (s) put('siren', s.x, s.y, `${road(s.w.y)}哨塔・他的大隊來了`); } }
  evs = evs.filter(e => now - e.t < Z.stale);
}
// 現在打得起來的（最多幾個），分數高的在前
function live(now) {
  const g = H.g(), P = H.P(), R = H.R, L = [], SQ = H.SQ(), bs = mineB(g), nearB = (x, y, d) => bs.filter(b => hyp(b.x - x, b.y - y) < d).sort((a, b) => hyp(a.x - x, a.y - y) - hyp(b.x - x, b.y - y))[0], th = P.threat(), foes = g.units.filter(u => u.o === 1 && army(u) && R.sees(g, 0, u.x, u.y)), late = s => s && !s.done && s.eta < 2.5;
  for (const s of spots) if ((s.on || (s.home && s.pow > 8)) && !s.dead) { const b = nearB(s.x, s.y, 300); if (b && (s.home || (th && hyp(th.x - s.x, th.y - s.y) < 320))) { const o = L.find(z => z.id === 'b' + b.id); if (o) { o.v += s.v; o.t0 = Math.min(o.t0, s.t0); } else L.push({ id: 'b' + b.id, f: 'home', base: b, x: s.x, y: s.y, v: s.v, t0: s.t0, kind: 'base', text: `${siteName(g, b)}・被打了` }); continue; }
    let q = whose(SQ, s.x, s.y, s.mine); if (q && q.f === 'home' && !nearB(s.x, s.y, 480)) q = { ...q, f: 'out', name: '路上的兵' }; L.push({ id: q && q.f ? 'q' + q.f : s.id, f: q ? q.f : null, d: q && q.d, sid: s.id, x: s.x, y: s.y, v: s.v, ttl: s.ttl, few: s.few, t0: s.t0, kind: 'fight', text: `${place(s.x, s.y)}・${q ? q.name + '交戰' : s.wrk && H.g().t - s.wrk < 3 ? '工兵被打' : '開打了'}` }); }
  if (th && (th.v >= 100 || th.n > 2)) { const b = nearB(th.x, th.y, 520); if (b && !L.some(z => z.id === 'b' + b.id)) L.push({ id: 'b' + b.id, f: 'home', base: b, x: th.x, y: th.y, v: th.v, t0: H.first('b' + b.id, now), kind: 'base', text: `${siteName(g, b)}・敵人來了` }); }
  if (late(P.siren)) { const b = nearB(P.siren.x, P.siren.y, 900); if (b && !L.some(z => z.id === 'b' + b.id)) L.push({ id: 'b' + b.id, f: 'home', base: b, x: b.x, y: b.y, v: P.siren.v, t0: H.first('b' + b.id, now), kind: 'soon', text: `${siteName(g, b)}・敵人快到了` }); }
  // 還沒開打、但馬上要碰到的：先切過去，第一槍才看得到
  for (const q of teams(SQ)) { if (q.f === 'home' || L.some(z => z.base && hyp(z.base.x - q.x, z.base.y - q.y) < 420) || L.some(z => z.id === 'q' + q.f && (z.d == null || z.d === q.d))) continue; const e = foes.filter(u => hyp(u.x - q.x, u.y - q.y) < Z.meet + 90 && (u.k === 'art' || hyp(u.x - q.x, u.y - q.y) < Z.meet)).sort((a, b) => hyp(a.x - q.x, a.y - q.y) - hyp(b.x - q.x, b.y - q.y))[0], h = !e && g.blds.find(b => b.o === 1 && !b.dead && hyp(b.x - q.x, b.y - q.y) < 190 && R.sees(g, 0, b.x, b.y)), dive = q.f === 'har' && ['har', 'har2'].some(w => P.G && P.G[w] && P.G[w].st === 'dive'); if (e || h || dive) L.push({ id: 'q' + q.f, f: q.f, d: q.d, x: e ? (q.x + e.x) / 2 : q.x, y: e ? (q.y + e.y) / 2 : q.y, v: q.n * 60, t0: H.first('q' + q.f, now), kind: 'soon', text: `${place(q.x, q.y)}・${q.name}${dive && !e ? '衝進去' : e ? '要開打' : '開始拆'}` }); }
  const m = new Map(), nearC = z => hyp(z.x - cur.tx, z.y - cur.ty); for (const z of L) { const o = m.get(z.id); if (!o) { m.set(z.id, z); continue; } const win = cur && cur.id === z.id ? nearC(z) < nearC(o) : z.v > o.v, a = win ? z : o, b = win ? o : z; m.set(z.id, a); if (b.sid) { b.id = b.sid; b.d = undefined; m.set(b.id, b); } } /* 正在看的那一處留原來的號碼，另一處自己算一場 */ H.keep(m); return (LL = [...m.values()].sort((a, b) => b.v - a.v));
}
const trail = new Map(), going = q => { const P = H.P(), k = q.f + (q.d ?? ''), now = H.g().t, d = hyp(q.x - P.home.x, q.y - P.home.y), a = (trail.get(k) || []).filter(z => now - z[0] < 2.6 && z[0] <= now); if (!a.length || now - a[a.length - 1][0] > .3) a.push([now, d]); trail.set(k, a); return now - a[0][0] > 1.2 && d < a[0][1] - 25 ? '往回走' : q.f === 'har' ? '繞路中' : q.f === 'atk' ? '往前推' : q.f === 'drop' ? '過去' : ''; };
const first = new Map(); // 每一處「從什麼時候開始熱起來」：冷掉三秒以上才重算
const core = (f, s) => { const U = H.g().units.filter(u => u.o === 0 && !u.dead && u.k !== 'wrk' && u.sq && (OWN[u.sq] || u.sq) === f); if (!U.length || U.filter(u => hyp(u.x - s.x, u.y - s.y) < 230).length * 2 > U.length) return s; /* 隊伍拆成兩半時，平均的位置中間沒有人：改看人多的那一半 */ let b = null, bn = -1; for (const u of U) { const M = U.filter(v => hyp(v.x - u.x, v.y - u.y) < 170), n = M.length + (cur && hyp(u.x - cur.tx, u.y - cur.ty) < 260 ? 1.5 : 0); if (n > bn) { bn = n; b = M; } } return { x: b.reduce((a, u) => a + u.x, 0) / b.length, y: b.reduce((a, u) => a + u.y, 0) / b.length }; };
const teams = SQ => { const L = [], add = (f, s, name, d) => { if (s && s.n > 0) { const c = d == null ? core(f, s) : s; L.push({ f, x: c.x, y: c.y, n: s.n, name, d }); } }; add('atk', SQ.main || SQ.coming, '主力'); add('har', SQ.raid, (z => (z && z.men(2).length ? '②' : '主力'))(H.P().T2)); add('har', SQ.raid3, '③', 3); add('fort', SQ.fort, '堡壘'); const D = H.DR(); if (D.length) for (const d of D) add('drop', d, '空投隊', d.id); else add('drop', SQ.drop, '空投隊'); add('home', SQ.home, '守軍'); const o = out(); if (o) L.push(o); return L; };
const out = () => { const g = H.g(), bs = mineB(g), U = g.units.filter(u => u.o === 0 && u.sq === 'def' && army(u) && !bs.some(b => hyp(b.x - u.x, b.y - u.y) < 480)); if (U.length < 2) return null; let b = null; for (const u of U) { const M = U.filter(v => hyp(v.x - u.x, v.y - u.y) < 170), n = M.length + (cur && cur.id === 'qout' && hyp(u.x - cur.tx, u.y - cur.ty) < 260 ? 1.5 : 0); if (!b || n > b.n) b = { n, M }; } if (b.M.length < 2) return null; return { f: 'out', x: b.M.reduce((a, u) => a + u.x, 0) / b.M.length, y: b.M.reduce((a, u) => a + u.y, 0) / b.M.length, n: b.M.length, name: '路上的兵' }; };
const OWN = { def: 'home', atk: 'atk', har: 'har', har2: 'har', drop: 'drop', fort: 'fort' }, whose = (SQ, x, y, mine) => { const T = teams(SQ), m = {}; for (const u of mine || []) if (u.sq) m[OWN[u.sq] || u.sq] = (m[OWN[u.sq] || u.sq] || 0) + 1; const k = Object.keys(m).sort((a, b) => m[b] - m[a])[0], own = k && T.filter(q => q.f === k).sort((a, b) => hyp(a.x - x, a.y - y) - hyp(b.x - x, b.y - y))[0]; if (own) return own; const l = T.map(q => [hyp(q.x - x, q.y - y), q]).sort((a, b) => a[0] - b[0])[0]; return l && l[0] < 330 ? l[1] : null; };
// 沒事的時候可以看的地方
const near9 = q => H.g().units.some(u => u.o === 1 && army(u) && hyp(u.x - q.x, u.y - q.y) < Z.risk && H.R.sees(H.g(), 0, u.x, u.y)); // 只看玩家現在看得到的：鏡頭多停一下也是在洩漏情報
const risky = q => { const g = H.g(), R = H.R; return g.units.some(u => u.o === 1 && army(u) && hyp(u.x - q.x, u.y - q.y) < Z.risk && R.sees(g, 0, u.x, u.y)) || (q.f === 'har' ? Z.riskB + 180 : Z.riskB) > Math.min(...[...g.p[0].ghosts.values(), H.P().away].map(b => (b && b.x != null ? hyp(b.x - q.x, b.y - q.y) : 1e9))); };
function calm() { const g = H.g(), P = H.P(), SQ = H.SQ(), L = [], bs = mineB(g), main = P.home; for (const q of teams(SQ)) if (q.f !== 'home') { if (q.f === 'out' && q.n < 3 && !risky(q)) continue; if (bs.some(b => hyp(b.x - q.x, b.y - q.y) < 260)) continue; /* 還在家門口：看家就看得到 */ L.push({ id: 'q' + q.f, f: q.f, d: q.d, x: q.x, y: q.y, n: q.n, risk: risky(q), soon: near9(q), kind: 'idle', text: `${place(q.x, q.y)}・${q.name}${going(q) === '往回走' ? '往回走' : bs.some(b => hyp(b.x - q.x, b.y - q.y) < 330) ? '出門' : going(q)}` }); }
  for (const b of bs) L.push({ id: 'b' + b.id, f: 'home', base: b, x: b.x, y: b.y, kind: 'idle', text: siteName(g, b) }); if (!bs.length) L.push({ id: 'home', f: 'home', x: main.x, y: main.y, kind: 'idle', text: '家' }); return L; }

const herd = e => { const g = H.g(), L = g.units.filter(u => u.o === 1 && army(u) && hyp(u.x - e.x, u.y - e.y) < 420 && H.R.sees(g, 0, u.x, u.y)); if (!L.length) return null; e.x = L.reduce((a, u) => a + u.x, 0) / L.length; e.y = L.reduce((a, u) => a + u.y, 0) / L.length; return [e.x, e.y]; };
// 畫面裡什麼都沒有（沒有我的、也沒有看得到的敵人）：停一下讓人看到結果就換
const blank = () => { const g = H.g(), on9 = u => !u.dead && !u.hide && (u.o === 0 || (u.o === 1 && H.R.sees(g, 0, u.x, u.y))) && inView(u.x, u.y, .02); return !g.units.some(on9) && !g.blds.some(on9) && !g.units.some(u => u.o === 0 && u.air && inView(u.x, u.y, .02)); };

const nearest = () => { const g = H.g(); let b = null, bd = Z.reach; for (const u of [...g.units, ...g.blds]) { if (u.dead || (u.hide && !(u.o === 0 && u.air)) || !(u.o === 0 || (u.o === 1 && H.R.sees(g, 0, u.x, u.y)))) continue; const d = hyp(u.x - cur.tx, u.y - cur.ty) + (u.k === 'wrk' ? 80 : 0); if (d < bd) { bd = d; b = u; } } return b && [b.x, b.y]; };
const rescue = (L, C) => { const s = [...L, ...C].find(s => s.id === cur.id && (cur.d == null || s.d === cur.d)); if (s) { const q = aim(s); if (hyp(q[0] - cur.tx, q[1] - cur.ty) < Z.reach && fills(...q)) return q; } return nearest(); };
// 切過去以後，畫面裡真的會有東西嗎
const fills = (x, y) => { const g = H.g(), v = H.view(), [a, b] = H.V(x, y), w = .45 * v.cw / v.k, h = .45 * v.ch / v.k, ok = u => { if (u.dead || (u.hide && !(u.o === 0 && u.air)) || !(u.o === 0 || (u.o === 1 && H.R.sees(g, 0, u.x, u.y)))) return false; const [p, q] = H.V(u.x, u.y); return Math.abs(p - a) < w && Math.abs(q - b) < h; }; return g.units.some(ok) || g.blds.some(ok); };

// ───── 對準哪裡：跟著打的地方慢慢走；基地要連敵人那邊一起看
const both = s => { const v = H.view(), [a, b] = H.V(s.x, s.y); let o = null, od = 1e9; for (const z of LL) { if (z === s || z.id === s.id) continue; const [p, q] = H.V(z.x, z.y), dx = Math.abs(p - a) * v.k, dy = Math.abs(q - b) * v.k; if (dx < v.cw * .72 && dy < v.ch * .72 && dx + dy < od) { od = dx + dy; o = z; } } return o; };
function aim(s) {
  if (s.kind === 'event') { if (s.k === 'siren') { const q = herd(s); if (q) return q; } return [s.x, s.y]; } const g = H.g(), SQ = H.SQ(); let x = s.x, y = s.y; if (s.base) { const b = s.base, v = H.view(); if (b === main9()) { const h = H.spot('home'); if (h && hyp(h.x - b.x, h.y - b.y) < 420) return [h.x, h.y]; } /* 看主基地：跟玩家自己按「看家」同一個取景 */ if (s.kind === 'idle') return [b.x + Math.sign(H.P().away.x - b.x) * 60, b.y]; const [ax, ay] = H.V(x, y), [bx, by] = H.V(b.x, b.y), cl = (d, m) => Math.max(-m, Math.min(m, d)); return H.unV(ax + cl((bx - ax) / 2, .27 * v.cw / v.k), ay + cl((by - ay) / 2, .25 * v.ch / v.k)); }
  if (s.kind !== 'idle') { const o = both(s); if (o) return [(x + o.x) / 2, (y + o.y) / 2]; const q = teams(SQ).find(q => q.f === s.f && (s.d == null || q.d === s.d)); if (q && hyp(q.x - x, q.y - y) < 330) { x += (q.x - x) * .35; y += (q.y - y) * .35; } } return [x, y];
}
const inView = (x, y, m = .14) => { const v = H.view(), [a, b] = H.V(x, y), sx = v.ox + a * v.k, sy = v.oy + b * v.k, mx = v.cw * m, my = v.ch * m; return sx > v.l + mx && sx < v.l + v.cw - mx && sy > v.t + my && sy < v.t + v.ch - my && !under(sx, sy); };
const under = (x, y) => { if (!gr || gr.t < 0) return false; const i = Math.floor(y / gr.sy) * gr.nx + Math.floor(x / gr.sx), z = gr.row; return !!gr.on[i] || !!(z && x > z[0] && x < z[2] && y > z[1] && y < z[3]); }; // 壓在按鈕、面板底下的不算看得到
const dist = (x, y) => { const v = H.view(), [a, b] = H.V(x, y); return hyp((a - v.fx) * v.k, (b - v.fy) * v.k); };

// 換到 s。看得到的地方：不算換畫面，慢慢移過去就好；很近：滑過去；遠：直接切
function go(s, now, why) {
  const [x, y] = aim(s), same = cur && cur.id === s.id && cur.d === s.d, seen = inView(x, y, .22), far = dist(x, y) > Math.min(H.view().cw, H.view().ch) * .95; const n = { ...s, tx: x, ty: y, s0: now, why, v0: now };
  if (same) { n.s0 = cur.s0; n.v0 = cur.v0; n.tx = cur.tx; n.ty = cur.ty; } else if (!seen) { cuts.push(now); const v = H.view(); old = { k: v.k, ox: v.ox, oy: v.oy, t: now }; } else if (cur) n.s0 = Math.min(now, cur.s0); /* 本來就在畫面裡：不算新的一格，看了多久接著算 */
  if (!same) { label = s.text; labT = wordT = now; } else word(s.text, now); cur = n; if (!same && !seen && want) { box = want; want = null; } if (!same && !seen && far) H.cut(x, y); H.cam.f = 'cast'; H.cam.to = null; seenAt[s.id + (s.d ?? '')] = now;
}

// 有主力的時候（設計文件 P11）：鏡頭一直看主力。旁邊正在打就往那邊靠一點；換了一批人才算換畫面。只讀 X.scene，鏡頭怎麼動都不會回頭改變主力是誰
const KF = { front: 'atk', home: 'home', raid: 'har', drop: 'drop' };
function scene9(sc, now) {
  const P = H.P(), hm = sc.kind === 'home' && hyp(sc.at.x - P.home.x, sc.at.y - P.home.y) < 430, h = hm && H.spot('home'); let { x, y } = h || sc.at; if (!h) { const s = spots.filter(s => s.on && hyp(s.x - x, s.y - y) < 330).sort((a, b) => b.pow - a.pow)[0]; if (s) { x += (s.x - x) * .4; y += (s.y - y) * .4; } }
  const id = 'm' + sc.id, f = KF[sc.kind] || null; if (cur && cur.id !== id && cur.kind === 'scene' && dist(x, y) < Math.min(H.view().cw, H.view().ch) * .4) cur.id = id; /* 換了編號、人還在同一個地方：畫面不動，不算換 */ if (!cur || cur.id !== id) { const seen = inView(x, y, .22), far = dist(x, y) > Math.min(H.view().cw, H.view().ch) * .95; if (!seen) { cuts.push(now); const v = H.view(); old = { k: v.k, ox: v.ox, oy: v.oy, t: now }; } cur = { id, kind: 'scene', f, hm, x, y, tx: x, ty: y, s0: now, v0: now, why: 'main' }; label = `${sc.where}・${sc.title}`; labT = wordT = now; if (!seen && want) { box = want; want = null; } if (!seen && far) H.cut(x, y); }
  else { cur.f = f; cur.hm = hm; cur.x = x; cur.y = y; const d = hyp(x - cur.tx, y - cur.ty); if (d > 900) cur = null; else if (d > 26) { cur.tx += (x - cur.tx) * .06; cur.ty += (y - cur.ty) * .06; } word(`${sc.where}・${sc.title}`, now); }
  H.cam.f = 'cast'; H.cam.to = null;
}

// 決戰：哪一座主基地快倒了（他的要看得到才算）
let noT = null, lockT = -99, lockO = null; function duel(now) { const g = H.g(), P = H.P(), m = [0, 1].map(o => { const h = o ? P.away : P.home; return g.blds.filter(b => b.o === o && !b.dead && b.up && H.B[b.k].base && hyp(b.x - h.x, b.y - h.y) < 160)[0]; }), ok = o => { const b = m[o]; return b && b.hp < b.max * Z.last && (o === 0 || H.R.sees(g, 0, b.x, b.y)) && (g.over5 || spots.some(s => s.on && hyp(s.x - b.x, s.y - b.y) < 340)); }, L = [0, 1].filter(ok).sort((a, b) => m[a].hp / m[a].max - m[b].hp / m[b].max); if (L.length) { if (!L.includes(lockO)) lockO = L[0]; lockT = now; } if (lockO === null || !m[lockO] || now - lockT > 3) return (lockO = null); const b = m[lockO], s = spots.filter(s => s.on && hyp(s.x - b.x, s.y - b.y) < 340).sort((a, c) => c.pow - a.pow)[0] || b; return { id: lockO ? 'k' + b.id : 'b' + b.id, f: lockO ? null : 'home', base: b, x: s.x, y: s.y, v: 9999, t0: now, kind: 'last', text: lockO ? '他的主基地・快倒了' : '主基地・快倒了' }; }
function tick() {
  if (!H) return; const now = H.clock(), g = H.g(); if (!g || !H.live()) return; if (lastG !== g) reset(); lastG = g;
  if (now - scanT >= .12 || now < scanT) { scanT = now; scan(now); if (!H.hold()) room9(now, H.cam.f != null && !down.size && now - upT > Z.up && now - (H.cam.hand ?? -99) > Z.rest); } if (!on) return; const cam = H.cam, hand = now - (cam.hand ?? -99); cuts = cuts.filter(t => now - t < 60 && t <= now);
  const p11 = !!(H.p11 && H.p11()), sc = (H.scene && H.scene()) || null; if (p11 && hand < Z.own && H.hold() && !cam.all && cam.f !== 'cast') return void (cam.hand = now); /* 玩家自己移過畫面、正在挑地點：挑多久都不算時間，放下去才不會馬上被拉走 */ if (hand < (p11 ? Z.own : Z.rest)) { if (cam.f === 'cast') cam.f = null; cur = null; label = ''; return; } // 玩家自己在看
  if (H.hold() || down.size || now - upT < Z.up) { if (cur && cam.f === 'cast') follow(now, []); return; } // 選地點、看全圖、手指按著：一定不換
  if (p11) { if (sc) noT = null; else { noT ??= now; if (cur && cur.kind === 'scene' && cur.id !== 'm0' && now - noT < Z.rest9) { cam.f = 'cast'; cam.to = null; return; } } return scene9(sc || { id: 0, kind: 'home', at: H.P().home, where: '自己家裡', title: '' }, now); } // 上排在問主力，鏡頭就只跟著主力：別的地方打起來、快倒了，都由標題旁邊那一行說。還沒有主力（或剛打光）就看家
  const end = duel(now); if (end && !(end.id[0] === 'k' && cur && cur.id !== end.id && now - cur.s0 < Z.least && !blank())) { if (!cur || cur.id !== end.id) go(end, now, 'last'); return follow(now, [end]); }
  const L = live(now).filter(s => !((s.ttl < (now - s.t0 > 1.4 ? Z.late : Z.doomed) || s.few) && s.kind === 'fight' && !(cur && cur.id === s.id)) && ((cur && cur.id === s.id) || fills(...aim(s)))); if (!cur) { const f = cam.f, q = f && f !== 'cast' ? [...L, ...calm()].find(s => s.f === f) : null; if (q) { go(q, now, 'adopt'); cur.s0 = cur.v0 = cam.hand ?? now - 99; /* 玩家自己已經看了這麼久 */ } }
  const age = cur ? now - cur.s0 : 99, C = calm(), hotNow = cur && (L.find(s => s.id === cur.id && (cur.d == null || s.d === cur.d)) || (cur.kind !== 'idle' && adopt(L))), blk = cur && blank(), bare = blk ? (cur.bare ??= now) : cur ? (cur.bare = null) : null, save = blk ? rescue(L, C) : null, miss = blk && bare - cur.s0 < .4 /* 一切過去就是空的 */, floor = miss && !save ? Z.flash : Z.floor, there = cur && !blk && (hotNow || (cur.kind === 'event' ? age < Z.event && (cur.k !== 'siren' || herd(cur)) : C.some(s => s.id === cur.id && s.d === cur.d))), gone = cur ? (there ? (cur.gone = null) : (cur.gone ??= now)) : null, alive = cur && (there || now - gone < (miss ? 0 : Z.after) || age < (blk ? floor : Z.least)), room = k => cuts.length < Z.cap[k], quiet = cur && (!hotNow || hotNow.kind === 'soon'), tired = cur && now - cur.v0 > Z.glance && L.length < 2 && !(hotNow && hotNow.base);
  const pick = (l, w) => l.filter(s => s.id !== (cur && cur.id)).map(s => [(now - (seenAt[s.id + (s.d ?? '')] ?? now - 40)) * w(s), s]).sort((a, b) => b[0] - a[0])[0];
  // 一、基地剛被打：可以插隊
  const base = L.find(s => s.kind === 'base' && s.id !== (cur && cur.id) && s.t0 > (seenAt[s.id] ?? -99) - .5); if (base && room('base') && (!cur || (age >= Z.flash && (cur.why !== 'base' || age >= Z.least)))) return go(base, now, 'base');
  if (save && now - bare > (miss ? .1 : Z.after * .7)) cur.to9 = save; if (cur && cur.to9) { const [x, y] = cur.to9; cur.tx += (x - cur.tx) * .1; cur.ty += (y - cur.ty) * .1; if (hyp(x - cur.tx, y - cur.ty) < 30 || age >= Z.floor) cur.to9 = null; else { H.cam.f = 'cast'; H.cam.to = null; return; } } // 空了、又還沒看滿：慢慢移去最近有東西的地方，移到中間才停
  if (cur && alive && (age < (blk ? floor : quiet && L.some(s => s.kind === 'fight' && s.id !== cur.id) ? Z.calm : Z.least) || (gone != null && now - gone < (miss ? 0 : Z.after)))) return follow(now, L);
  // 二、正在打的：只有一邊就看著；好幾邊就輪流，決勝負的那邊久一點
  if (L.length) { const top = L[0].v, turn = hotNow ? (L.length > 1 ? (hotNow.v >= top && top > 1.6 * L[1].v ? Z.big : hotNow.v * 1.6 < top ? Z.small : Z.swap) : 1e9) : 0, fresh = L.find(s => s.id !== (cur && cur.id) && !(hotNow && inView(s.x, s.y, .12)) && s.t0 > (seenAt[s.id + (s.d ?? '')] ?? -99) && now - s.t0 < 2.5); const O = hotNow ? L.filter(s => s === hotNow || !inView(s.x, s.y, .12)) : L; if (hotNow && O.length < 2 && !tired) return follow(now, L); if (O.length > 1 || !hotNow) if (!hotNow || now - cur.v0 >= turn || (fresh && fresh.v > 100)) { const home = L.find(s => s.base && s.id !== (cur && cur.id) && now - (seenAt[s.id] ?? -99) > 2), n = home && !hotNow ? [0, home] : fresh ? [0, fresh] : pick(O, s => 1 + s.v / Math.max(200, top)); if (n && (room('fight') || !alive)) return go(n[1], now, 'fight'); } if (hotNow && !tired) return follow(now, L); }
  // 三、剛發生的事
  const busy = C.some(s => s.risk || s.soon), e = evs.find(e => !e.used && (e.k === 'siren' ? herd(e) : !busy)); if (e && now - evT > Z.gap && (room('event') || inView(e.x, e.y, .2))) { e.used = true; evT = now; return go({ ...e, kind: 'event', f: null, v: 0 }, now, e.k); }
  if (hotNow && !tired) return follow(now, L); if (alive && spots.some(s => !s.on && !s.dead && s.pow > 2)) return follow(now, L); /* 好像有人要打起來：先不要換去看別的 */
  // 四、沒事：按節奏輪流看
  const risk = C.filter(s => s.risk).sort((a, b) => b.n - a.n)[0], me = cur && C.find(s => s.id === cur.id && s.d === cur.d); if (me && !tired && (me.risk || me.soon) && (!risk || me.n * 2 > risk.n || age < Z.swap)) return follow(now, L); if (risk && !(me && me.risk) && (room('fight') || !alive)) return go(risk, now, 'near');
  const stay = cur && alive ? Z.idle[cur.f] || Z.event : 0; if (!alive || age >= stay) { const n = pick(tired && hotNow ? C.filter(s => s.base) : C, s => (Z.want[s.f] || 1) * (s.risk || s.soon ? 1.8 : 1)); if (n && (room('idle') || !alive)) return go(n[1], now, 'idle'); if (!alive && C[0]) return go(C[0], now, 'idle'); }
  follow(now, L);
}
const word = (x, now) => { if (x !== label && now - wordT > Z.word) { label = x; wordT = now; } };
// 同一個畫面裡跟著走：小晃動不理，走遠了才慢慢跟
function follow(now, L) { if (!cur) return; const s = L.find(s => s.id === cur.id && (cur.d == null || s.d === cur.d)) || calm().find(s => s.id === cur.id && s.d === cur.d); if (s && cur.kind !== 'event') { const [x, y] = aim(s); cur.kind = s.kind; cur.x = s.x; cur.y = s.y; cur.base = s.base; word(s.text, now); const lag = hyp(x - cur.tx, y - cur.ty); if (lag > 330) { if (now - cur.s0 >= Z.least && cuts.length < Z.cap.base) { cur.id = null; go(s, now, 'jump'); } else if (cur.id && blank()) { const k = lag < Z.reach * 1.4 ? .12 : 0; cur.tx += (x - cur.tx) * k; cur.ty += (y - cur.ty) * k; } H.cam.f = 'cast'; H.cam.to = null; return; } const free = home9() && s.kind === 'idle' ? .5 /* 看主基地：跟自己按「看家」對到同一點 */ : s.kind === 'idle' ? 6 : 26; if (lag > free) { const k = Math.min(1, .055 * (1 + lag / 160)); cur.tx += (x - cur.tx) * k; cur.ty += (y - cur.ty) * k; } } H.cam.f = 'cast'; H.cam.to = null; seenAt[cur.id + (cur.d ?? '')] = now; }
const adopt = L => { const s = L.find(s => hyp(s.x - cur.x, s.y - cur.y) < 240); if (s) { cur.id = s.id; cur.d = s.d; cur.f = s.f; cur.kind = s.kind; } return s; };
// ───── 沒被蓋住的那一塊：從畫面上現算，版面怎麼改都跟得上
// 界面每秒會量一次「哪些東西蓋在地圖上」（HUD.boxes 讀按鈕、面板、小地圖實際的位置，新東西要列進去），這裡直接用那一份，不另外量（量一次要重新排版，手機上很貴）。再找最划算的長方形：露出來的格子加分、被小面板和部隊鈕蓋住的扣分，命令那一排和小地圖絕對不能壓到
// 大多數時間被蓋住才算蓋住，跳一下就走的不算；命令那一排看過就一直留著。看著同一個地方的時候中心不自己移：算好的先放在 want，換畫面時才用上；只有現在這塊變得差很多才馬上讓
const F = { step: 22, most: 620, warm: .4, slow: 12, in: .5, out: .2, better: 1.1, worse: .6, cost: 1.5, least: .2 }; let gr = null, box = null, want = null, used = null;
const wide9 = (a, z) => (a ? [Math.min(a[0], z[0]), Math.min(a[1], z[1]), Math.max(a[2], z[2]), Math.max(a[3], z[3])] : z);
function room9(now, move) {
  const size = H.size && H.size(); if (!size || size[0] < 40 || size[1] < 40) return; const [w, h] = size, key = size.map(Math.round).join();
  if (!gr || gr.key !== key || now < gr.t0) { if (gr && box && (Math.abs(gr.w / w - 1) > .25 || Math.abs(gr.h / h - 1) > .25)) box = null; const s = Math.max(F.step, Math.sqrt(w * h / F.most)), nx = Math.max(4, Math.round(w / s)), ny = Math.max(4, Math.round(h / s)); gr = { key, w, h, nx, ny, sx: w / nx, sy: h / ny, p: new Float64Array(nx * ny), on: new Uint8Array(nx * ny), t0: now, t: -9, row: null, seen: false, S: null }; want = null; }
  if (now - gr.t0 < F.warm || now - gr.t < 1) return; /* 剛開局、剛轉方向：等界面畫出來 */ const q = H.boxes(); if (!q) return; const first = gr.t < 0, k = first ? 1 : 1 - Math.exp(-(now - gr.t) / F.slow); gr.t = now;
  if (q.row) { gr.row = gr.seen ? wide9(gr.row, q.row) : q.row; gr.seen = true; } else if (!gr.seen) gr.row = [0, h - H.low(), w, h]; /* 還沒出現過任何命令：先用界面說的高度 */
  for (let y = 0, i = 0; y < gr.ny; y++) for (let x = 0; x < gr.nx; x++, i++) { const a = (x + .5) * gr.sx, b = (y + .5) * gr.sy, v = q.L.some(z => a > z[0] - 4 && a < z[2] + 4 && b > z[1] - 4 && b < z[3] + 4) ? 1 : 0; gr.p[i] += (v - gr.p[i]) * k; gr.on[i] = gr.p[i] > (gr.on[i] ? F.out : F.in) ? 1 : 0; }
  if (!move) return; fit9(q.mini); if (want && (!box || box.key !== key || val9(box) < want.v * F.worse)) { box = want; want = null; }
}
const val9 = q => { const { S, nx } = gr, w = nx + 1; return S[q.d * w + q.c] - S[q.b * w + q.c] - S[q.d * w + q.a] + S[q.b * w + q.a]; }; // 這一塊值幾分
function fit9(mini) { // S 是從左上角加到這裡的總分；每一對左右邊界，從上往下找加起來最高的一段
  const { nx, ny, sx, sy, w, h, on, row } = gr, W1 = nx + 1, S = gr.S = new Float64Array(W1 * (ny + 1)), over = (z, x, y) => z && (x + 1) * sx > z[0] + 3 && x * sx < z[2] - 3 && (y + 1) * sy > z[1] + 3 && y * sy < z[3] - 3; let best = null;
  for (let y = 0; y < ny; y++) for (let x = 0, l = 0; x < nx; x++) { l += over(row, x, y) || over(mini, x, y) ? -1e6 : on[y * nx + x] ? -F.cost : 1; S[(y + 1) * W1 + x + 1] = S[y * W1 + x + 1] + l; }
  for (let a = 0; a < nx; a++) for (let c = a + 4; c <= nx; c++) for (let d = 1, b = 0, low = 0; d <= ny; d++) { const v = S[d * W1 + c] - S[d * W1 + a]; if (!best || v - low > best.v) best = { v: v - low, a, b, c, d }; if (v < low) { low = v; b = d; } }
  want = null; if (!best || best.v < nx * ny * F.least) return; /* 幾乎整片被蓋住：照舊 */ if (box && box.key === gr.key && best.v < val9(box) * F.better) return; want = { ...best, key: gr.key, l: Math.round(best.a * sx), t: Math.round(best.b * sy), r: Math.round(w - best.c * sx), bt: Math.round(h - best.d * sy) };
}
function reset() { noT = null; gr = box = want = used = null; cur = null; cuts = []; hp = new Map(); spots = []; evs = []; seenAt = {}; known = null; evT = -99; old = tapV = null; label = ''; first.clear(); trail.clear(); lockT = -99; lockO = null; down.clear(); upT = -99; scanT = -9; }

root.CAST = { Z, mount(h) { H = h; H.first = (id, now) => { const f = first.get(id); if (!f) { first.set(id, { t: now, last: now }); return now; } return f.t; }; H.keep = m => { const now = H.clock(); for (const [id, z] of m) { const f = first.get(id); if (f) { f.last = now; } else first.set(id, { t: z.t0, last: now }); } for (const [id, f] of first) if (now - f.last > 3) first.delete(id); }; return root.CAST; },
  main() { cur = null; upT = -99; }, tick, reset, held: () => [...down], live: () => live(H.clock()), calm, at: () => (cur ? { x: cur.tx, y: cur.ty } : null), group: () => (cur && cur.f !== 'out' ? cur.f : null), tapView: () => tapV, home: home9, free() { const f = H.cam.f; used = f === 'cast' ? (home9() ? null : box) : f ? null : used; return used ? { l: used.l, t: used.t, r: used.r, b: used.bt } : null; } /* 自動鏡頭在看的時候才用；玩家點了某一隊、按看家：照界面的取景。玩家剛接手拖地圖：沿用剛才那塊，畫面才不會在手指下滑動 */, room: () => (box ? [box.l, box.t, box.r, box.bt] : null), get on() { return on; },
  toggle(v) { on = v == null ? !on : !!v; try { localStorage.setItem('cards-cast', on ? '1' : '0'); } catch {} if (H) { if (on) { H.cam.hand = null; upT = H.clock(); } else if (H.cam.f === 'cast') { const f = cur && cur.f; H.cam.f = ['atk', 'har', 'drop', 'fort'].includes(f) ? f : null; /* 看著隊伍就繼續跟著牠，其他的停在原地 */ } } cur = null; label = ''; return on; },
  state() { if (!H) return null; const now = H.clock(), hand = now - (H.cam.hand ?? -99); return { on, label: on && cur ? label : '', wait: on && hand < Z.rest ? 1 - hand / Z.rest : 0, sec: on && hand < Z.rest ? Math.ceil(Z.rest - hand) : 0, f: on && cur ? cur.f : null, age: now - labT }; }, get cur() { return cur; }, now: () => H.clock(), view: () => H.view(), V: (x, y) => H.V(x, y), get cuts() { return cuts; }, get spots() { return spots; }, get evs() { return evs; } };
})(typeof window !== 'undefined' ? window : globalThis);
