// 新牌的架子。瀏覽器用 window.DECK，node 用 require('./deck/index.js')（plan.js 會載）。一張牌一個檔，跟這份放在一起。
//
// 怎麼加一張新牌（全部只有三步）：
//   1. 複製一張同類的：兵 strongman.js／有時限的兵 temps.js／魔法 boulder.js／建築 oldtower.js／王牌 bigbro.js，改成 deck/<英文名>.js。
//   2. 下面 LIST 加上英文名；index.html 裡 <script src="deck/…"> 也加一行（tests/deck.js 會檢查兩邊一樣）。
//   3. 開 index.html?try=<英文名> 試玩：那張牌會一直在下排。?etry=<英文名> 是讓對手一直有。
// 牌檔裡 DECK.add({...}) 可以寫這些，用不到的不用寫：
//   id（＝檔名，也是兵種／建築的代號）name line cost type:'unit'|'spell'|'build'|'king'  race:'debt'|'grow'|'haul'|null（共用）
//   sz:[小,中,大,特大]        養家放大時的數字，用 S.v 拿；沒有種族或別族一律用「中」
//   unit:{…} / bld:{…}        這張牌帶來的新兵種／新建築的數字。like:'gun' ＝別人打他、他被怎麼對待都照槍兵
//   when(S) → 0～2            什麼時候會發到下排，0＝現在不發，1＝平常　　ok(S) → 還能不能按（false 會被換掉）
//   buy(S, at) → null|'原因'  按下去發生什麼。不寫：兵從兵營走出來、魔法收進口袋、建築派工人去蓋
//   cast(S, x, y) → null|'原因'  魔法丟到地圖上　　place(S, pt) → null|'原因'  這裡能不能丟（畫面和電腦都先問）
//   act(g, u, dt, d) → true   這種兵每一步。回傳 true＝這一步我自己處理了；false＝照平常的兵走、打、跟隊
//   drive(g, u, dt) → true    暫時借走別的兵：先設 u.card = 這張牌的 id，每一步就先問這裡（true＝我處理了），用完設回 null。calm:true＝停手類，20 秒共用倒數架子自己管
//   step(g, dt, Z) / hurt(g, src, e, n) → 新的傷害 / gone(g, e, src) / aim(g, a, e, s) → 新的分數（小的先打，Infinity＝不能打）/ pace(g, u) → 速度倍數
//   want(S) → 0～5            電腦現在多想要這張（一般的牌 1～3）　　aim2(S) → {x,y}|null  電腦什麼時候丟、丟在哪；也拿來提示玩家「現在丟正好」
//   hot(S, l)                 這張牌在場上時，改上排的命令：l 是 [分數, 命令] 的清單，可以改分數、改字、或 push 新的（4 分以上會發亮）
//   pin(g, P, X) → 一張牌|null  養家：占住一格手牌、換不掉的那張（牌要寫 pin: true）。pick.js 補空格時先問這個；它不算「有牌可選」
//   mind(S, q, s) → 新的分數  這張牌在場上時，電腦對別張牌的看法怎麼變
//   watch(g, o) → 單位|null    丟出去還在路上的東西：口袋空的時候點那一格，鏡頭就跟著它（watchName：按鈕上的字）
//   ask                       （魔法）選地點時上面那句話，不寫就是「點地圖丟某某」
//   mini(dot, V, px, g, clock)  小地圖上畫一點（只有推煙火在用）
//   pins(S) → [{x,y,name,what,more,w,art}]  不是建築也可以要人選地點（buy 的第二個參數就是選的那個）　　price(S) → 錢  價錢會變的牌
//   hots:{id:{slot,nope}} + acts(S) → [{id,w,name,line,run,can,who}]  上排的免費命令。slot 0 撤退、1 支援、2 進攻；w 4 以上會發亮，電腦也才會按
//     who: () => [兵…]        會派兵的一定要寫：現在按下去，會收到新命令的那些兵（當場算，不改任何東西）。按鈕上的人數＝who().length，run(L) 只對 L 下命令，兩邊同一份。說明裡要寫這個人數就放 \uE002，不要自己數。
//                             空的就不出這顆。不派兵的不要寫。先選地點的（dir）run(at)，名單在 this.men。用 P.march／meet／raze 的，who 寫 DECK.goes(P)
//   team(g) → {n,x,y,fight}|null  這張牌的人自己一隊：左下角多一顆「搬家」按鈕，點了鏡頭跟過去；fight 會亮紅框
//   icon(c, T) unit2(T, u) bld2(T, b) ground(T, g) top(T, g)  怎麼畫：牌面圖、兵、建築、腳下（影子）、最上層。T 是畫圖工具，看 draw.js
// 規矩：亂數只用 g.rand()，而且只能在規則裡用（when/want/aim2/place/line/畫圖都不可以，會讓重播對不上）；時間用 g.t；數學用 DM。
// 這一場的狀態放 DECK.st(g, id)（每場一份，不要放在檔案變數裡）。暈、飛、被抓、閃開、被引開是共用的，用 stun / toss / dodge / lure，不要自己再寫一套。
(function (root) {
  const LIST = ['strongman', 'temps', 'boulder', 'oldtower', 'bigbro', 'bungee', 'truck', 'seal', 'seed', 'tiny', 'coins', 'duel', 'firework', 'snowball', 'chest', 'moveout', 'doorbell', 'refund', 'lights', 'doll', 'family', 'patch'];
  const node = typeof module !== 'undefined', K = node ? require('../cards.js') : root.CARDS, R = node ? require('../../rts_proto/sim.js') : root.RTS, D = R.D, U = D.units, B = D.blds, DM = D.math || Math, { C, W, H, hyp, clamp } = R;
  const all = {}, list = [], hk = { step: [], hurt: [], gone: [], aim: [], pace: [], mind: [], hot: [], team: [], acts: [], pin: [] };
  const COL = { spell: '#ff7ad1', build: '#8fb4d8', king: '#ffd84a' }, TAG = { spell: '魔法', build: '蓋房子', king: '王牌' }, KIND = { unit: 'army', spell: 'spell', build: 'build', king: 'king' };
  const DECK = { LIST, all, list, R, D, K, U, B, DM, C, W, H, hyp, clamp, COL, TAG };

  // ---------- 登記一張牌 ----------
  DECK.add = c => {
    all[c.id] = c; if (c.acts) { const f = c.acts; c.acts = function (S) { return (f.call(this, S) || []).map(DECK.able).filter(q => !q.who || q.who().length); }; } list.push(c); list.sort((a, b) => LIST.indexOf(a.id) - LIST.indexOf(b.id)); c.cid = 'c_' + c.id; // cid：在下排、副官那邊用的代號，跟兵種代號分開
    if (c.unit) { const n = c.unit.n || 1; U[c.id] = { name: c.name, cost: Math.round(c.cost / n), supply: 2, time: 8, r: 8, sight: 190, every: 1, range: 14, good: [], like: 'gun', deck: c, ...c.unit }; K.train[c.id] = U[c.id].time / n; /* 一隻練幾秒 */ }
    if (c.bld) B[c.id] = { ...B.tur, name: c.name, cost: c.cost, like: 'tur', deck: c, ...c.bld };
    if (c.unit && (!c.buy || c.pins)) K.C[c.cid] = { name: c.name, multi: true, steps: () => [['units', c.id, c.unit.n || 1]] }; else if (c.bld) K.C[c.cid] = { name: c.name, multi: true, steps: () => [['build', c.id, 1]] };
    for (const d of [...Object.values(U), ...Object.values(B)]) if (typeof d.hit === 'number') { const v = d.hit; d.hit = { gun: v, fast: v, art: v, wrk: v, bld: v }; } // hit 可以只寫一個數字
    for (const d of [...Object.values(U), ...Object.values(B)]) for (const k in U) if (U[k].deck) { if (d.hit && d.hit[k] == null) d.hit[k] = d.hit[U[k].like]; if (d.pri && d.pri[k] == null && d.pri[U[k].like] != null) d.pri[k] = d.pri[U[k].like]; }
    for (const k in hk) hk[k] = list.filter(q => q[k]);
  };
  // 特別牌的按鈕：人數、按下去派誰，都從 who() 來（說明在最上面）。這裡統一收尾，牌檔不用各寫一次
  const ME9 = '\uE002', here = L => L.filter(u => u && !u.dead); DECK.MEN = ME9;
  DECK.able = q => { if (!q.who) return q; const who = q.who, run = q.run, can = q.can; q.who = () => here(who()); q.can = function () { return (!can || can.call(this)) && this.who().length > 0; }; q.run = function (L) { if (q.dir) { this.men = here((this.men && this.men.length ? this.men : null) || this.who()); return run.call(this, L); } const M = Array.isArray(L) ? here(L) : this.who(); return run.call(this, M); }; return q; };
  DECK.text = q => String((typeof q.line === 'function' ? q.line() : q.line) || '').split(ME9).join(q.who ? q.who().length : ''); // 說明的完整字
  DECK.goes = (P, leave = 0, only) => { const L = P.team('def').filter(u => !u.tour && !u.post).sort((a, b) => (a.fwd ? 1 : 0) - (b.fwd ? 1 : 0) || (a.k === 'gun' ? 0 : 1) - (b.k === 'gun' ? 0 : 1) || a.hp - b.hp); return [...(only ? [] : L.slice(L.length > leave * 3 ? leave : 0)), ...P.team('atk').filter(u => !u.tour)]; }; // plan.js 的 P.march 會叫動的人（P.meet、P.raze 也是走這條）：家裡的，加上本來就在外面的。那邊改了這裡要跟著改，tests/who15.js 會抓
  DECK.join = (...A) => [...new Set(A.flat())];
  DECK.sees = (g, o, e) => R.canSee(g, o, e);

  // ---------- 每一場 ----------
  DECK.open = (g, opt) => { g.deck = DECK; const kit = (opt && opt.decks) || []; g.dk = { by: {}, calm: -99, try: (opt && opt.try) || [], casts: [0, 0], pool: !(opt && opt.pool === false), own: [0, 1].map(o => (kit[o] ? new Set(kit[o]) : null)) }; /* own：兩邊各帶哪 8 張（沒給＝那一族全部都會來）；pool：兩排牌的新規則（pool.js） */ for (const p of g.p) p.pocket = null; }; // sim.js 的 make 第四個參數有給才會呼叫：沒開新牌的場次完全不會進來
  DECK.st = (g, id) => g.dk.by[id] || (g.dk.by[id] = all[id].init ? all[id].init(g) : {});
  DECK.calm = g => g.t - g.dk.calm > 20; DECK.calmed = g => { g.dk.calm = g.t; }; DECK.calmLeft = g => Math.max(0, Math.ceil(20 - (g.t - g.dk.calm))); // 停手類的牌共用 20 秒倒數（兩邊一起算）。牌檔寫 calm: true 就好：還沒數完丟不出去、丟了自動重新數、口袋按鈕會顯示還要幾秒
  DECK.ctx = (g, P, X, sz) => { const o = P.o, p = g.p[o], S = { g, P, X, o, foe: 1 - o, p, T: g.t, sz: p.race === 'grow' ? sz || 0 : 1, get army() { return P.army(); }, get foes() { return P.foes().filter(u => u.k !== 'wrk'); }, get V() { return P.val(P.army()); }, get kn() { return Object.values(P.known).reduce((a, b) => a + b, 0); }, get danger() { return P.threat() || P.coming(); } }; return S; };
  const bind = (c, S) => { S.v = c.sz ? c.sz[S.sz] : undefined; S.c = c; return S; };

  // ---------- 規則：sim.js 只在這幾個地方問一聲 ----------
  // 共用狀態：u.fly 飛在空中、u.held 被誰抓著、u.stun 暈到幾秒、u.dodge 正在閃開
  DECK.act = (g, u, dt) => {
    if (u.fly) { const f = u.fly, q = Math.min(1, (f.t += dt) / f.dur); u.x = f.x0 + (f.x1 - f.x0) * q; u.y = f.y0 + (f.y1 - f.y0) * q; u.z = f.h0 * (1 - q) + f.h * 4 * q * (1 - q); if (q >= 1) { u.fly = null; u.z = 0; R.unstick(g, u); u.wp = null; const c = all[f.by]; if (c && c.land) c.land(g, u, f); } return true; }
    if (u.held) { const h = g.byId.get(u.held); if (h && !h.dead && h.grab && h.grab.id === u.id) return true; u.held = 0; u.z = 0; R.unstick(g, u); } // 抓著他的人倒了：放下來
    if (u.stun > g.t) { u.tgt = null; return true; }
    if (u.card) { const k = all[u.card]; if (k && k.drive && k.drive(g, u, dt)) return true; } // 這隻兵暫時歸某張魔法管（借走）：u.card = 牌的 id，用完設回 null
    if (u.dodge) { const q = u.dodge; if (g.t > q.until || hyp(q.x - u.x, q.y - u.y) < 9) { u.dodge = null; u.wp = null; } else { const d = U[u.k]; if (d.range > 20 && u.cd <= 0) { const e = R.acquire(g, u, R.rangeOf(g, u)); if (e && !e.b) { R.fire(g, u, e); u.cd *= 1.7; } } R.moveTo(g, u, q.x, q.y, dt); return true; } }
    if (u.lure) { const q = u.lure; if (g.t > q.until || g.t - (u.hurtT ?? -99) < 0.5) u.lure = null; else { u.tgt = null; if (hyp(q.x - u.x, q.y - u.y) > 12 && !R.moveTo(g, u, q.x, q.y, dt)) return true; R.turn(u, DM.atan2(q.fy - u.y, q.fx - u.x) + DM.sin(g.t * 3 + u.id) * 0.5, dt); return true; } } // 被引開：走過去、站著東張西望；一被打就醒
    const c = U[u.k].deck; return !!(c && c.act && c.act(g, u, dt, U[u.k]));
  };
  DECK.step = (g, dt) => { for (const c of hk.step) c.step(g, dt, DECK.st(g, c.id)); };
  DECK.hurt = (g, src, e, n) => { for (const c of hk.hurt) n = c.hurt(g, src, e, n); return n; };
  DECK.gone = (g, e, src) => { for (const c of hk.gone) c.gone(g, e, src); };
  DECK.aim = (g, a, e, s) => { for (const c of hk.aim) s = c.aim(g, a, e, s); return s; };
  DECK.pace = (g, u) => { let v = 1; for (const c of hk.pace) v *= c.pace(g, u); return v; };
  // 牌會用到的動作
  DECK.stun = (g, u, sec) => { u.stun = Math.max(u.stun || 0, g.t + sec); u.mv = false; u.wp = null; };
  DECK.toss = (g, u, x, y, o) => { const q = R.freeNear(g, clamp(x, 14, W - 14), clamp(y, 14, H - 14)); u.held = 0; u.dodge = null; u.wp = null; u.mic = null; u.fly = { x0: u.x, y0: u.y, x1: q.x, y1: q.y, t: 0, dur: o.dur || 0.6, h: o.h || 40, h0: u.z || 0, by: o.by, from: o.from }; }; // 丟出去：落地後呼叫那張牌的 land(g, u, f)
  DECK.dodge = (g, u, x, y, sec) => { const q = R.freeNear(g, clamp(x, 14, W - 14), clamp(y, 14, H - 14)); u.dodge = { x: q.x, y: q.y, until: g.t + sec }; u.wp = null; };
  DECK.lure = (g, u, x, y, fx, fy, sec) => { const q = R.freeNear(g, clamp(x, 14, W - 14), clamp(y, 14, H - 14)); u.lure = { x: q.x, y: q.y, fx, fy, until: g.t + sec }; u.wp = null; u.tgt = null; }; // 引開：走到 x,y，看著 fx,fy，幾秒後回去做原本的事
  DECK.men = (g, o, x, y, r) => g.units.filter(u => u.o === o && u.k !== 'wrk' && !u.dead && !u.air && !u.hide && hyp(u.x - x, u.y - y) < r);
  DECK.lent = (g, o) => { for (const u of g.units) if (u.o === o && u.sq === 'atk') { u.back = 0; u.scout = false; } }; // 從主力借走一批人之後一定要叫：剩下的人不能全都還在「跑回去找大家」，不然主力會變成一個人都沒有
  DECK.sum = L => L.reduce((s, u) => s + U[u.k].cost * (0.35 + 0.65 * u.hp / u.max), 0);
  DECK.busy = (g, u) => (u.tgt && u.k !== 'wrk') || u.shot > 0 || g.t - (u.hurtT ?? -99) < 1; // 正在打（副官不會叫他閃）
  DECK.pay = (g, o, n) => { const p = g.p[o]; if (R.cash(g, o) < n) return '錢不夠'; p.gold -= n; p.stats.spent += n; return null; };
  DECK.leave = (g, u) => { u.dead = true; u.left = true; }; // 自己走掉：不算被打倒，不掉包裹
  DECK.say = (g, o, k, s, x, y) => R.say(g, o, k, s, x, y);

  // ---------- 口袋：玩家和電腦同一套 ----------
  DECK.can = (g, P, X, pt) => { const k = g.p[P.o].pocket; if (!k) return '口袋是空的'; const c = all[k.id]; if (c.calm && !DECK.calm(g)) return `剛剛才停過手，再等 ${DECK.calmLeft(g)} 秒`; return (c.place && c.place(bind(c, DECK.ctx(g, P, X, k.sz)), pt)) || null; };
  DECK.cast = (g, P, X, pt) => { const p = g.p[P.o], k = p.pocket, e = g.over ? '結束了' : DECK.can(g, P, X, pt); if (e) return e; const c = all[k.id], e2 = c.cast(bind(c, DECK.ctx(g, P, X, k.sz)), pt.x, pt.y); if (e2) return e2; if (c.calm) DECK.calmed(g); p.pocket = null; g.dk.casts[P.o]++; X.log.push({ t: +g.t.toFixed(2), id: c.cid, name: `丟${c.name}`, kind: 'hot', cost: 0, from: [] }); return null; };
  DECK.hint = (g, P, X) => { const k = g.p[P.o].pocket, c = k && all[k.id]; return c && c.aim2 && !(c.calm && !DECK.calm(g)) ? c.aim2(bind(c, DECK.ctx(g, P, X, k.sz))) : null; }; // 現在丟正好的地方，沒有就是 null
  DECK.rndKit = (r, rand = Math.random) => { const own = K.kits[r]; if (!own) return null; const may = DECK.list.filter(c => K.may(r, c)), out = []; for (let i = may.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [may[i], may[j]] = [may[j], may[i]]; } for (const c of may) { if (out.length >= own.filter(id => all[id]).length) break; if (c.type === 'king' && out.some(id => all[id].type === 'king')) continue; out.push(c.id); } return [...out, ...own.filter(id => !all[id])]; }; // 隨機一副牌：特別牌隨便挑（王牌最多一張），一般牌照那一族的預設。看示範用
  DECK.think = (g, P, X, dt) => { const m = g.dk.th || (g.dk.th = [0, 0]); if ((m[P.o] -= dt) > 0) return; m[P.o] = 0.5; const p = g.p[P.o]; if (!p.pocket || g.over) return; let q = DECK.hint(g, P, X); const me = P.me && !K.xCast, Z = K.autoCast; if (!q && g.t - p.pocket.t > (me ? Z.late : 75) && all[p.pocket.id].late) q = all[p.pocket.id].late(bind(all[p.pocket.id], DECK.ctx(g, P, X, p.pocket.sz))); if (q) { const c = all[p.pocket.id], e = DECK.cast(g, P, X, q); if (!e && me) X.log.pop(); /* 副官丟的，不算玩家按的 */ if (!e && me) DECK.say(g, P.o, 'info', `副官用了「${c.name}」`, q.x, q.y); } if (me && p.pocket && g.t - p.pocket.t > Z.back) { const c = all[p.pocket.id]; p.pocket = null; p.gold += c.cost; p.stats.spent -= c.cost; DECK.say(g, P.o, 'info', `「${c.name}」一直沒有機會用，${c.cost} 元退給你`); } };

  // ---------- 下排的牌 ----------
  const spots = (P, X, c) => X.pins('wall', c.id); // 建築預設的三個地點，跟碉堡一樣
  DECK.q = (g, P, X, c, sz0) => { // 做一張下排的牌，格式跟 pick.js 其他的牌一樣
    const grow = g.p[P.o].race === 'grow' && c.type !== 'king', sz = grow ? sz0 || 0 : 1, S = () => bind(c, DECK.ctx(g, P, X, sz)), men = s => (typeof s.v === 'number' && c.unit ? s.v : (c.unit && c.unit.n) || 1);
    const q = { id: c.cid, deck: c, kind: KIND[c.type], art: c.cid, name: c.type === 'unit' && !c.pins && men(S()) > 1 ? `${c.name} ×${men(S())}` : c.name, line: () => (typeof c.line === 'function' ? c.line(S()) : c.line), cost: () => (c.price ? c.price(S()) : c.cost) };
    if (grow) Object.assign(q, { sz, re: s => DECK.q(g, P, X, c, s) });
    q.ok = () => { if (c.type === 'spell' && g.p[P.o].pocket) return false; if (K.C[c.cid] && c.unit && P.room() < U[c.id].supply * men(S())) return false; if (c.type === 'king' && g.units.some(u => u.o === P.o && u.k === c.id && !u.dead)) return false; return c.ok ? c.ok(S()) : true; };
    if (c.type === 'build' || c.pins) { q.dir = true; q.pins = () => (c.pins ? c.pins(S()) : spots(P, X, c)); q.free = '再選地點'; }
    q.run = at => {
      const s = S(); if (c.buy) return c.buy(s, at);
      if (c.type === 'spell') { const e = DECK.pay(g, P.o, c.cost); if (e) return e; g.p[P.o].pocket = { id: c.id, sz, t: g.t }; if (P.me && !K.xCast) DECK.say(g, P.o, 'info', `「${c.name}」交給副官，他會挑時機用`); return null; }
      if (c.type === 'build') { P.stance = 'def'; return P.play(c.cid, 1, at && at.x != null ? { x: at.x, y: at.y } : null, { pay: c.cost, name: c.name, big: g.p[P.o].race === 'grow' ? sz : undefined }); }
      P.stance = X.now ? X.now() : P.stance; const n = men(s); return P.play(c.cid, 1, null, { list: [...(P.count('bar') ? [] : [['build', 'bar', 1]]), ['units', c.id, n]], pay: c.cost, name: q.name });
    };
    return q;
  };
  // 發牌：平均每 3～4 手出現一張。沒出現就越來越容易出現；不搶正在存的、唯一的兵、工人、付得起的救急
  DECK.dealer = (g, P, X) => {
    const o = P.o, p = g.p[o], tid = g.dk.try[o], rate = [0.12, 0.25, 0.45, 0.75, 1], own = g.dk.own && g.dk.own[o]; let dry = 0; const past = []; Object.assign(X.COL, COL); Object.assign(X.TAG, TAG);
    const soldier = q => (!!U[q.id] && q.id !== 'wrk') || (q.deck && q.deck.type === 'unit'), pool = () => list.filter(c => K.may(p.race, c) && (!own || own.has(c.id))).map(c => { const S = bind(c, DECK.ctx(g, P, X)); let w = c.when ? c.when(S) : 1; if (c.calm && !DECK.calm(g)) w *= 0.3; const lack = (c.price ? c.price(S) : c.cost) - Math.max(0, X.purse()), inc = Math.max(3, R.income(g, o)); if (lack > inc * 30) w = 0; else if (lack > inc * 12) w *= 0.4; /* 要存太久的先不發 */ if (past[past.length - 1] === c.id) w *= 0.25; return [w, c]; }).filter(([w]) => w > 0);
    const draw1 = used => { const l = pool().filter(([, c]) => !used.some(q => q && q.id === c.cid)).map(([w, c]) => [w, DECK.q(g, P, X, c)]).filter(([, q]) => q.ok()); const s = l.reduce((a, b) => a + b[0], 0); if (!l.length) return null; let r = g.rand() * s; const q = (l.find(e => (r -= e[0]) <= 0) || l[l.length - 1])[1]; past.push(q.deck.id); return q; };
    const tried = used => { if (!tid || !all[tid] || used.some(q => q && q.id === 'c_' + tid)) return null; const q = DECK.q(g, P, X, all[tid]); return q.ok() ? q : null; };
    const due = () => g.rand() < rate[Math.min(dry, rate.length - 1)];
    const slot = (out, q, lock) => { // 換掉哪一張：同類最多的、不是唯一的兵、換完還要有一張現在就付得起
      const pay = z => z.cost() <= Math.max(0, X.purse()), n = {}; for (const z of out) if (z) n[z.kind] = (n[z.kind] || 0) + 1; const l = out.map((z, i) => [z, i]).filter(([z, i]) => z && !lock(z) && !z.aid && z.id !== 'wrk' && z.id !== 'sell' && !(soldier(z) && !soldier(q) && out.filter(soldier).length < 2) && (pay(q) || out.some((y, j) => j !== i && y && pay(y)))); if (!l.length) return -1;
      return l.sort((a, b) => (n[b[0].kind] || 0) - (n[a[0].kind] || 0) || (b[0].cost() === 0 ? 0 : 1) - (a[0].cost() === 0 ? 0 : 1) || a[1] - b[1])[0][1]; };
    return {
      hots(SLOT, CAN, NOPE, HIT3) { for (const c of list) for (const k in c.hots || {}) { const h = c.hots[k]; SLOT[k] = h.slot; CAN[k] = q => !q.can || q.can(); NOPE[k] = h.nope || ''; if (h.slot === 2) HIT3[k] = 1; } }, // 上排的格子
      live() { const l = []; for (const c of hk.acts) for (const q of c.acts(bind(c, DECK.ctx(g, P, X))) || []) l.push({ art: c.cid, ...q }); return l; },
      pin: () => { for (const c of hk.pin) { const q = !X.hand.some(z => z && z.pin) && c.pin(g, P, X); if (q) return q; } return null; },
      deal(out, lock) { if (tid) { const q = tried(out); if (q) { const i = out.map((z, j) => j).filter(j => out[j] && !lock(out[j]))[0]; if (i != null) out[i] = q; } return; } if (g.dk.pool) return; /* 新規則：特別牌跟其他牌一起抽（pool.js） */ if (out.some(q => q && q.deck)) { dry = 0; return; } if (out.length < 2 || !due()) { dry++; return; } const q = draw1(out), i = q ? slot(out, q, lock) : -1; if (i < 0) { dry++; return; } out[i] = q; dry = 0; g.dk.dealt = (g.dk.dealt || 0) + 1; }, // 一手三張：最多一張是新牌
      any: () => list.filter(c => K.may(p.race, c) && (!own || own.has(c.id))).map(c => DECK.q(g, P, X, c)).filter(q => q.ok()), // 湊不到三張時：現在用不太到、或還買不起的也拿出來（可以先存錢）
      cards: () => (tid ? [] : pool().map(([w, c]) => [w, DECK.q(g, P, X, c)])), // 新規則：現在發得出來的特別牌和情況分數
      draw(q, oth) { if (tid) return tried(oth); if (g.dk.pool) return null; if (q.aid || q.id === 'wrk' || oth.some(z => z.deck)) return null; if (!due()) { dry++; return null; } const n = draw1(oth); if (!n || (soldier(q) && !soldier(n) && !oth.some(soldier)) || !(n.cost() <= Math.max(0, X.purse()) || oth.some(z => z.cost() <= Math.max(0, X.purse())))) { dry++; return null; } dry = 0; g.dk.dealt = (g.dk.dealt || 0) + 1; return n; }, // 養家：補一張
      tick() { if (!tid || !X.trio || X.aim || (X.first && !X.open)) return; const q = tried([...X.trio, X.want]); if (!q) return; const T = X.hand || X.trio, i = [2, 1, 0].find(j => T[j] && !T[j].pin && T[j] !== X.want); if (i == null) return; if (X.hand) { q.bt = g.t; X.hand[i] = q; X.trio = X.hand.slice(); } else X.trio[i] = q; X.n2++; }, // 試玩：那張牌一直都在
    };
  };
  DECK.place = (g, P, X, q, pt) => { const c = q.deck; if (c.place) return c.place(bind(c, DECK.ctx(g, P, X, q.sz)), pt); return c.bld && [...g.p[P.o].ghosts.values()].some(b => hyp(b.x - pt.x, b.y - pt.y) < 170) ? '離他的建築太近，蓋不起來' : null; };
  // 電腦打分數：新牌自己說值幾分；場上有某張牌時，別張牌的分數也會跟著變
  DECK.rate = (g, P, X, q, s) => { if (q.deck) s = q.deck.want ? q.deck.want(bind(q.deck, DECK.ctx(g, P, X, q.sz))) : 2; for (const c of hk.mind) s = c.mind(bind(c, DECK.ctx(g, P, X)), q, s); return s; };
  DECK.team = g => { for (const c of hk.team) { const q = c.team(g); if (q) return q; } return null; }; // 自己一隊的牌：畫面左下多一顆看鏡頭的按鈕
  DECK.hot = (g, P, X, l) => { for (const c of hk.hot) c.hot(bind(c, DECK.ctx(g, P, X)), l); }; // 上排：pick.js 的 live() 列完之後問一聲
  DECK.make = g => (g.deck ? DECK : null);

  D.deck = DECK; if (node) { module.exports = DECK; for (const id of LIST) require(`./${id}.js`); } else root.DECK = DECK;
})(this);
