// 錄一批重播：機器人互打 → 每場一個小檔案，加上摘要和重播頁，整個輸出資料夾就能直接發佈。
// node replay/record.js 輸出資料夾        錄 lineup.js 挑好的那幾場（發佈用）
// node replay/record.js 輸出資料夾 場數   臨時抽一批（查問題用）
// 一次錄不完：PART=0-3 只錄第幾場到第幾場，先存進 輸出資料夾_part/；都錄好了用 PART=pack 打包
// 環境變數：SEED 第幾批（預設 1）、NW 幾個執行緒（預設 3）、ONLY=單礦快攻,純發育（只錄跟他們有關的）、V=版本（預設照 cards.js 的 ver，會寫進使用者的標記）、SET='K.x=1'（同 roles.js）
const { Worker, isMainThread, workerData, parentPort } = require('worker_threads'), fs = require('fs'), path = require('path'), { createRequire } = require('module'), ROOT = path.join(__dirname, '..'), ENV = process.env;

// ---------- 借用 roles.js 的打法 ----------
// 不抄一份：那邊改了牌、改了打法，這裡自動跟著變。roles.js 一被載入就會開跑，所以給它一個假的 worker_threads，
// 讓它以為自己是「還沒收到工作的執行緒」，什麼都不會做，再把 ROLES 和 driver 拿出來。只要這兩個名字還在就不會壞；不在的話會直接講清楚。
function roles() {
  const f = path.join(ROOT, 'roles.js'), m = { exports: {} }, real = createRequire(f), fake = { isMainThread: false, workerData: null, parentPort: { on() {}, postMessage() {} }, Worker: class {} };
  new Function('require', 'module', 'exports', '__filename', '__dirname', fs.readFileSync(f, 'utf8') + '\n;module.exports = { ROLES: typeof ROLES === "undefined" ? null : ROLES, driver: typeof driver === "undefined" ? null : driver };')(id => (id === 'worker_threads' ? fake : real(id)), m, m.exports, f, ROOT);
  if (!m.exports.ROLES || !m.exports.driver) throw new Error('roles.js 裡找不到 ROLES 或 driver，錄重播的程式要跟著改'); return m.exports;
}

const PCS = { 普通: 'normal', 困難: 'hard', 新手: 'easy' }, isPC = n => /^電腦/.test(n), PCN = n => { const [, d, st] = n.split('・'); return { diff: PCS[d], style: st, d }; }, seat = (g, P, name, driver) => { if (!isPC(name)) return driver(g, P, name); const q = PCN(name), F = require('../foe.js'), m = F.make(g, P, q); return m; }, WAYN = { rush: '快攻', macro: '開礦', tech: '科技', raid: '騷擾', wall: '防守' }, showN = n => { if (!isPC(n)) return n; const q = PCN(n); return q.d + (WAYN[q.style] || '電腦'); }, kitOf = r => { const K = require('../cards.js'); return K.kits[r] ? K.kits[r].slice() : (K.race.fresh || []).includes(r) ? K.race.kit9.slice() : null; };
const TAPE = require('./tape.js'), { ch, c2 } = TAPE, VER = ENV.V || require('../cards.js').ver /* 跟遊戲同一個版本號，不要另外寫死 */, HALF = 15; // 場上的東西怎麼錄都在 tape.js；HALF：可疑偵測每半秒看一次
function play([a, b, seed, ra, say], peek) {
  const { ROLES, driver } = roles(), K = require('../cards.js'), PL = require('../plan.js'), F = require('../foe.js'), R = require('../../rts_proto/sim.js'), D = R.D, U = D.units, B = D.blds;
  if (R.W !== D.GX * D.C) throw new Error('sim.js 比 cards.js 先載入了，地圖會變成《晶礦戰線》的舊地圖；先 require record.js 就好'); // 載入順序錯了不會報錯，只會錄到不一樣的遊戲
  const g = R.make(seed, 'normal', ra || undefined, ra ? { decks: ra.map(kitOf) } : undefined), P = [PL.make(g, 0), PL.make(g, 1)], who = [a, b], A = [seat(g, P[0], a, driver), seat(g, P[1], b, driver)], odd = require('./odd.js')(g, P, A, R), r1 = v => Math.round(v * 10) / 10, hyp = R.hyp, tape = TAPE.recorder(g, R), tale = require('./story.js')(g, A);
  const words = [], wi = new Map(), W = s => { s = String(s ?? ''); if (!wi.has(s)) { wi.set(s, words.length); words.push(s); } return wi.get(s); }; // 重複的字只存一次

  // ---------- 決定 ----------
  // 事件的時間＝「畫面上看得到它的那 0.1 秒」（每 3 步看一次牌），這樣同一個時間點的重播和遊戲畫面才會一樣
  let step = 0; const now = () => Math.ceil(step / 3) / 10;
  const ev = [[], []], ATK = ['go', 'poke', 'duo'], WHY = ['選戰術', '想出擊', '這種打法愛用', '被打，先救急', '只買得起這張', '現在最划算'];
  A.forEach((q, o) => {
    const X = q.X, role = ROLES[who[o]] || { like: () => ({}), hit: () => 0 }, S = { won: -99, k0: 0, t: 1, done: 0 }, choose = X.choose, hit = X.hit, digs = X.dig; let pend = null; q.S = S;
    const why = c => { const x = { t: g.t, n: P[o].army().length, nb: P[o].bases().length, tur: P[o].count('tur'), won: g.t - S.won < 45 }, like = (role.like(x) || {})[c.id] || 0; if (c.open) return 0; if (ATK.includes(c.id) && role.hit(x) && x.n >= 7) return 1; if ((X.sos || P[o].threat()) && (c.id === 'wall' || U[c.id] || c.id === 'all')) return 3; if (like >= 0.8) return 2; const cash = X.purse(); if (X.trio && X.trio.filter(z => z.cost() <= cash).length === 1 && c.cost() <= cash) return 4; return 5; };
    const where = (c, i) => { try { return c.sub ? ((X.labs()[i] || {}).name || '') : c.pins ? ((c.list || [])[i] || {}).name || '' : typeof i === 'number' ? ['上', '中', '下'][i] + '路' : ''; } catch { return ''; } };
    X.choose = i => {
      const aim = X.aim, c = aim || (i >= 0 && X.old && X.old(i)) || (X.trio || [])[i]; if (!c) return choose(i); const p = pend && pend.c === c ? pend : { c, i, why: aim ? 5 : why(c), hand: (X.trio || []).map(z => W(z.name)), name: W(c.name), slot: X.slotOf ? X.slotOf(c.id) : 0 }, at = aim ? where(c, i) : '', e = choose(i); if (e === 'feed' || e === 'spit') return e; /* 吃家含著、還沒付錢：不算出牌 */
      if (e === 'aim') { pend = p; return e; } if (e === 'none' || e === 'back') return e; pend = null;
      if (c.kind === 'hot') { if (!e) { ev[o].push([now(), 'b', p.slot, p.name, W(at)]); odd.order(o, c.id); } return e; }
      ev[o].push([now(), 'c', p.i, p.name, p.why, e === 'save' ? 1 : e ? 2 : 0, W(e && e !== 'save' ? e : !e && X.ateT === g.t && g.p[o].belly ? '餵了' + g.p[o].belly.filter(b => b.at === g.t).map(b => b.name).join('、') : at)]); if (!e) { S.done = 1; odd.order(o, c.id); } return e;
    };
    X.hit = i => { const c = X.hot[i], n = c && W(c.name), e = hit(i); if (e === 'aim') pend = { c, i, why: 5, hand: [], name: n, slot: i }; else if (!e && c) { ev[o].push([now(), 'b', i, n]); odd.order(o, c.id); } return e; };
    X.dig = s => { const e = digs(s); ev[o].push([now(), 'm', W(`開${s.name}`), e === 'save' ? 1 : 0]); return e; };
  });
  // 玩的時候畫面上的牌：下排（名字、價錢、類別、顏色、正在存錢的是哪張）、上排（每一格的位置、哪張發亮）、開礦鈕。
  // 規則跟 game.js 的 ui()、hotUI()、mineUI() 一樣；那邊改了這邊沒跟上，tests/twin.js 會抓到。
  const arts = {}, deck = [], di = new Map(), NEW9 = q => (q.hole ? `再 ${Math.max(1, q.b.left)} 手` : q.pot ? (q.bloom ? '最大' : ['小', '中', '大'][q.sz] || '') : q.on9 ? `${q.lay + 1} 層` : ''), card = (X, q) => { if (!q) return -1; const l = [W(q.name), q.hole ? 0 : Math.round(q.cost()), W(q.hole ? '肚子裡' : q.open ? '戰術' : X.TAG[q.kind] + (q.pro ? '・加成' : '')), W(X.COL[q.kind]), W(q.art || q.id), W(X.t9 ? NEW9(q) : X.hand && !q.open ? (q.re ? K.race.grow.size[q.sz] : q.pin ? q.big || '' : '') : '')], k = l.join(); if (!di.has(k)) { di.set(k, deck.length); deck.push(l); } return di.get(k); }; // 同一種牌只存一次
  const seenH = ['', ''], seenU = ['', ''], seenK = ['', ''], logN = [0, 0], info = ['', ''], lit = [null, null], slots = [0, 0], brief = [[], []], had = [[], []]; // brief：上次錄牌之後每一步手上的牌；had：最後錄到的那手有哪些
  const glow = (o, X) => { const top = X.hot.filter(q => q && q.v >= 4).sort((a, b) => b.v - a.v)[0], old = X.hot.find(q => q && q.id === lit[o]); if (!top || !old || old.v < 4 || top.v > old.v + 0.5) lit[o] = top ? top.id : null; return X.hot.findIndex(q => q && q.id === lit[o]); }; // 最多一張發亮
  const mineOf = X => { const z = X.pit, l = z ? null : X.spots(); if (z) return [3, Math.round(z.pay), W(z.name)]; if (!l.length) return [0]; const q = X.quote(l[0]); return [X.dry() && !(X.held ? X.held() : X.sos) ? 2 : 1, Math.round(q.base ?? q.pay - q.n * U.wrk.cost)]; }; // 0 沒得開、1 平常、2 礦快挖完在亮、3 存錢中
  function cards() { // 手上的牌、上排、開礦鈕、存夠錢後才執行的、副官現在在做什麼、訊息
    for (const o of [0, 1]) {
      const X = A[o].X, S = A[o].S, put = (...l) => ev[o].push([now(), ...l]);
      for (; logN[o] < X.log.length; logN[o]++) { const l = X.log[logN[o]]; if (l.kind !== 'hot') { const n9 = W(l.name), z = l.pit || had[o].includes(n9) ? null : brief[o].find(T => T.some(q => q && W(q.name) === n9)); /* 錢存夠的那張一發回來、下一步就做掉：那手牌只在 0.03 秒，每 0.1 秒錄一次會漏掉，連那手一起寫進來 */ put('x', n9, Math.round(l.cost || 0), ...(z ? [z.findIndex(q => q && W(q.name) === n9), ...z.map(q => card(X, q))] : [])); if (!l.pit) S.done = 1; if (z) seenH[o] = '!'; /* 下一手就算跟更早那手一樣，也要再寫一次 */ odd.order(o, l.id); } }
      if (X.trio) { const h = X.trio.map(q => card(X, q)), w = X.trio.indexOf(X.want), k = h + '|' + w; slots[1] = Math.max(slots[1], h.length); if (k !== seenH[o]) { seenH[o] = k; S.done = 0; had[o] = X.trio.map(q => W(q.name)); put('h', w, ...h); } } else if (seenH[o]) { seenH[o] = ''; if (!S.done) put('h', -1, ...(X.hand && !X.first ? X.hand.map(q => (q ? card(X, q) : -1)) : [])); } // 選完那一下牌會先收掉：重播留著剛選的那張給你看
      { for (const q of X.hot) if (q) arts[W(q.name)] = q.art || q.id; const u = X.hot.map(q => (q ? W(q.name) : -1)), k = u + '|' + glow(o, X); slots[0] = Math.max(slots[0], u.length); if (k !== seenU[o]) { seenU[o] = k; put('u', X.hot.findIndex(q => q && q.id === lit[o]), ...u); } }
      { const m = mineOf(X), k = m.join(); if (k !== seenK[o]) { seenK[o] = k; put('k', ...m); } }
      const i = P[o].info, k3 = [i.def && '守軍：' + i.def, i.atk && '主力：' + i.atk, i.har && '騷擾隊：' + i.har, i.drop && '空投隊：' + i.drop].filter(Boolean).join('　'); if (k3 !== info[o]) { info[o] = k3; put('i', W(k3)); }
      for (const n of P[o].news) if (n.k === 'warn' || n.k === 'yes') put('n', W(n.s)); brief[o] = [];
    }
  }

  // ---------- 單位、建築 ----------
  const SQ = ['def', 'har', 'atk', 'drop'], shots = [], death = [], stat = [[], []], cam = [], ended = new WeakSet(), sqOf = new Map(), airs = new Map(), drops = []; let camP = null; void SQ;
  const count = () => { for (const o of [0, 1]) { const L = P[o].army(); stat[o].push([Math.round(g.p[o].gold), Math.round(L.reduce((s, u) => s + U[u.k].cost, 0)), L.length, g.units.reduce((s, u) => s + (u.o === o && u.k === 'wrk'), 0), P[o].bases().length, Math.round(A[o].X.mood * 10)]); } }; // 每 2 秒
  function after() { // 每一步之後：誰開了火、誰死了
    odd.step(); tale.step(); for (const l of [g.units, g.blds]) for (const u of l) if (u.shot > 0.119) { let e = u.tgt && g.byId.get(u.tgt); if (!e || (e.hurtT !== g.t && U[u.k] && !U[u.k].splash)) e = g.units.find(z => z.hurtT === g.t && z.by === u.id) || e; if (!u.b) odd.shot(u); shots.push([u.x, u.y, (u.b ? B : U)[u.k].cost, e && !e.b && e.k === 'wrk' ? 1 : 0]); }
    for (const t of tape.tr) { const u = t.u; if (t.end || !u.dead || ended.has(u)) { if (!t.end) { const w = airs.get(u.id); if (u.air) { if (!w) airs.set(u.id, g.t); } else if (w) { airs.delete(u.id); const q = drops.find(z => z.o === u.o && Math.abs(z.b - g.t) < 2); if (q) q.n++; else drops.push({ o: u.o, a: w, b: g.t, n: 1, x: u.x, y: u.y }); } sqOf.set(u.id, u.sq); } continue; } ended.add(u); const k = g.byId.get(u.by); death.push({ t: g.t, o: t.o, k: t.k, x: u.x, y: u.y, v: U[t.k].cost || 0, sq: k ? k.sq : sqOf.get(u.by) || '', bld: k && k.b }); odd.gone(u); }
    for (const q of tape.bl) if (q.b.dead && !ended.has(q.b)) { ended.add(q.b); death.push({ t: g.t, o: q.o, k: q.k, x: q.b.x, y: q.b.y, v: B[q.k].cost, b: 1 }); }
  }
  function look() { // 每秒：打得最兇的地方，鏡頭用
    let best = null, bv = 0; const l = shots.filter((_, i) => i % Math.max(1, Math.floor(shots.length / 60)) === 0); for (const s of l) { let v = 0, x = 0, y = 0, n = 0; for (const z of shots) if (hyp(z[0] - s[0], z[1] - s[1]) < 240) { v += z[2]; x += z[0]; y += z[1]; n++; } if (camP && hyp(s[0] - camP.x, s[1] - camP.y) < 260) v *= 1.5; if (v > bv) { bv = v; best = { x: x / n, y: y / n, v: v / (camP && hyp(s[0] - camP.x, s[1] - camP.y) < 260 ? 1.5 : 1), w: shots.some(z => z[3]) }; } }
    if (best) { camP = best; cam.push([Math.round(best.x / 10), Math.round(best.y / 10), Math.min(9, Math.max(1, Math.round(Math.log2(best.v / 60 + 1) * 1.55)))]); } else { camP = null; cam.push(0); } shots.length = 0;
  }

  tape.start(); count();
  while (!g.over && g.t < 780) { // 順序和 roles.js 的 game() 一樣：同一個種子會打出同一場
    step++; for (const q of A) q.think(1 / 30); for (const q of P) q.tick(1 / 30); if (step % 3 === 0) cards(); for (const o of [0, 1]) if (A[o].X.trio) brief[o].push(A[o].X.trio.slice()); if (step % 3) for (const o of [0, 1]) for (const n of P[o].news) if (n.k === 'warn' || n.k === 'yes') ev[o].push([now(), 'n', W(n.s)]); for (const q of P) q.news = []; R.step(g, 1 / 30); after(); tape.step(); if (peek) peek(g, P, A, tape); // peek：查問題時看現場用
    A.forEach((q, o) => { const S = q.S; if ((S.t -= 1 / 30) <= 0) { S.t = 1; const v = g.p[o].stats.killValue || 0; if (v - S.k0 > 300 && !P[o].out().length) S.won = g.t; S.k0 += (v - S.k0) * 0.05; } }); // 跟 driver 一樣估「剛剛打贏」
    if (step % HALF === 0) odd.tick(); if (step % 30 === 0) look(); if (step % 60 === 0) count();
  }

  // ---------- 值得看的段落 ----------
  const T1 = g.t, hi = [], SIDE = ['藍方', '紅方'], place = (x, y) => { const s = g.sites.slice().sort((p, q) => hyp(p.x - x, p.y - y) - hyp(q.x - x, q.y - y))[0]; return s && hyp(s.x - x, s.y - y) < 330 ? (s.gold ? '金礦' : `${s.side ? '紅' : '藍'}方${s.name}`) : ['上路', '中路', '下路'][y < R.H * 0.32 ? 0 : y > R.H * 0.68 ? 2 : 1]; };
  { const fight = death.filter(d => d.k !== 'wrk' && !d.b), cl = []; for (const d of fight) { const q = cl.find(c => d.t - c.b < 9 && hyp(c.x - d.x, c.y - d.y) < 420); if (q) { q.b = d.t; q.l.push(d); q.x += (d.x - q.x) / q.l.length; q.y += (d.y - q.y) / q.l.length; } else cl.push({ a: d.t, b: d.t, x: d.x, y: d.y, l: [d] }); }
    if (cl[0]) hi.push({ k: 'first', a: cl[0].a - 4, b: Math.min(cl[0].b, cl[0].a + 14), x: cl[0].x, y: cl[0].y, s: `第一次交手，在${place(cl[0].x, cl[0].y)}` });
    for (const c of cl) { const v = [0, 1].map(o => c.l.filter(d => d.o === o).reduce((s, d) => s + d.v, 0)); if (v[0] + v[1] >= 500 && Math.min(...v) >= 100) hi.push({ k: 'war', a: c.a - 4, b: c.b + 1, x: c.x, y: c.y, v: v[0] + v[1], s: `${place(c.x, c.y)}會戰：藍方損失 ${v[0]}，紅方損失 ${v[1]}` }); } }
  { const cl = []; for (const d of death.filter(d => d.k === 'wrk')) { const q = cl.find(c => c.o === d.o && d.t - c.b < 10 && hyp(c.x - d.x, c.y - d.y) < 350); if (q) { q.b = d.t; q.n++; } else cl.push({ o: d.o, a: d.t, b: d.t, x: d.x, y: d.y, n: 1 }); } for (const c of cl) if (c.n >= 3) hi.push({ k: 'raid', a: c.a - 5, b: c.b + 1, x: c.x, y: c.y, v: c.n * 60, s: `${SIDE[1 - c.o]}在${place(c.x, c.y)}打掉 ${c.n} 個工兵` }); }
  for (const q of drops) if (q.n >= 2) hi.push({ k: 'drop', a: q.b - 3, b: q.b + 8, x: q.x, y: q.y, v: 260, s: `${SIDE[q.o]}空投 ${q.n} 個兵` });
  for (const q of tale.out) if (q.k === 'boom' || q.k === 'lift') hi.push({ k: q.k, a: q.t - 5, b: q.t + 3, x: q.x, y: q.y, v: 450, s: q.s, o: q.o });
  for (const d of death) if (d.b && B[d.k].base && d.k !== 'hq') hi.push({ k: 'base', a: d.t - 7, b: d.t + 2, x: d.x, y: d.y, v: 500, s: `${SIDE[d.o]}的${(n => (n.length > 3 ? n.slice(2) : n === '金礦' ? '金礦基地' : '分基地'))(place(d.x, d.y))}被拆掉` });
  { const c = cam[cam.length - 1] || cam[cam.length - 2], q = g.blds.find(b => b.k === 'hq' && b.o === (g.over === 'win' ? 1 : 0)) || P[g.over === 'win' ? 1 : 0].home; hi.push({ k: 'end', a: T1 - 14, b: T1, x: c ? c[0] * 10 : q.x, y: c ? c[1] * 10 : q.y, s: g.byTime ? '時間到，核心過載分勝負' : g.over ? `${SIDE[g.over === 'win' ? 1 : 0]}主基地被拆，結束` : '時間到，沒分出勝負' }); }
  const fix = q => { const e = { ...q, a: Math.max(0, r1(q.a)), b: Math.min(r1(T1), r1(q.b)), x: Math.round(q.x), y: Math.round(q.y) }; for (const k in e) if (typeof e[k] === 'number' && k !== 'a' && k !== 'b') e[k] = Math.round(e[k]); return e; };
  { const look = (a, b, x, y, v) => { for (let i = Math.max(0, Math.floor(a)); i <= Math.min(cam.length - 1, Math.ceil(b)); i++) { const c = cam[i]; if (!c || c[2] < v) cam[i] = [Math.round(x / 10), Math.round(y / 10), v]; } }; for (const q of tale.out) look(q.t - (q.k === 'boom' ? 4 : 0.5), q.t + (q.v >= 5 ? 4 : 2.5), q.x, q.y, q.v); for (const d of death) if (d.b && B[d.k].base) look(d.t - 5, d.t + 2, d.x, d.y, 8); } // 鏡頭：新牌出手、煙火要炸、基地要倒，都會轉過去看（旁邊打得更兇的話還是看打架）
  hi.sort((p, q) => p.a - q.a); const sus = odd.out.filter(q => q.a < T1 - 1).map(q => ({ ...fix(q), u: [...q.u].map(id => tape.byU.get(id)).filter(Boolean).map(z => z.i) })).sort((p, q) => p.a - q.a);

  // ---------- 打包 ----------
  const dif = l => { const z = [0, 0, 0, 0, 0, 0], r = []; for (const q of l) { r.push(q.map((v, i) => v - z[i])); z.splice(0, 6, ...q); } return r.flat(); }; // 只存差多少
  const pack = (k, n) => ev.map(l => l.filter(e => e[1] === k).map(e => c2(Math.round(e[0] * 10)) + ch(e[2] + 1) + Array.from({ length: n }, (_, i) => c2((e[3 + i] ?? -1) + 1)).join('')).join('')); // 牌和上排最常變，壓成字串：時間、存錢或發亮的是第幾格、每一格是哪張（0＝空的）
  const rec = {
    v: VER, f: tape.f + 1, fps: TAPE.FPS, w: D.GX * D.C, h: D.GY * D.C, seed, a: showN(a), b: showN(b), ra: ra || null, say: say || '', win: g.over === 'win' ? 0 : g.over ? 1 : -1, t: r1(T1), late: !!g.byTime, why: WHY, tape: tape.pack(), cam: cam.map(q => q || [0, 0, 0]).flat(), st: stat.map(dif), slots, deck, arts, trio: pack('h', slots[1]), hot: pack('u', slots[0]), ev: ev.map(l => l.filter(e => e[1] !== 'h' && e[1] !== 'u')),
    pins: tale.out.filter(q => q.k !== 'boom' && q.k !== 'lift').map(({ v, ...q }) => q), words, hi: hi.map(fix), sus,
  };
  const war = hi.filter(q => q.k === 'war').length, lead = (() => { let n = 0, s = 0; for (let i = 15; i < stat[0].length; i++) { const v = (stat[0][i][1] - stat[1][i][1]), z = v > 250 ? 1 : v < -250 ? -1 : 0; if (z && z !== s) { if (s) n++; s = z; } } return n; })();
  const kinds = new Set(hi.map(q => q.k)).size, fun = Math.min(4, war) * 1.2 + kinds + lead * 1.5 + Math.min(3, sus.length) * 0.4 - (T1 < 170 ? 2.5 : 0) - (war ? 0 : 2);
  return { a: showN(a), b: showN(b), seed, win: rec.win, t: rec.t, late: rec.late, ra: rec.ra, say: rec.say, used: [...tale.used], fun, json: JSON.stringify(rec), hi: rec.hi.map(({ a, b, k, s, x, y }) => ({ a, b, k, s, x, y })), sus: sus.map(({ u, ...q }) => q) };
}

// ---------- 排場次：每種打法輪流上場，不會全是同一種 ----------
function draw(names, n, seed, only) {
  let s = seed * 7919 + 17; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, all = []; for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) if (!only || only.includes(names[i]) || only.includes(names[j])) all.push([names[i], names[j]]);
  const use = {}, pair = new Map(all.map(p => [p, 0])), jobs = []; while (jobs.length < n && all.length) { const p = all.map(q => [q, pair.get(q) * 50 + ((use[q[0]] || 0) + (use[q[1]] || 0)) * 3 + Math.max(use[q[0]] || 0, use[q[1]] || 0) * 2 + rnd()]).sort((x, y) => x[1] - y[1])[0][0]; pair.set(p, pair.get(p) + 1); for (const k of p) use[k] = (use[k] || 0) + 1; const r = [['debt', 'grow'], ['debt', 'haul'], ['grow', 'haul']][jobs.length % 3]; jobs.push([...(rnd() < 0.5 ? p : [p[1], p[0]]), seed * 1000 + jobs.length * 37 + 5, rnd() < 0.5 ? r : [r[1], r[0]]]); } return jobs;
}
function best(res, n) { // 多打幾場再挑：留有看頭的，但每種打法都要還在
  const l = res.slice(), cnt = k => l.filter(r => r.a === k || r.b === k).length; while (l.length > n) { const w = l.map((r, i) => [r.fun + (Math.min(cnt(r.a), cnt(r.b)) <= 2 ? 6 : 0) - (cnt(r.a) + cnt(r.b)) * 0.25, i]).sort((p, q) => p[0] - q[0])[0][1]; l.splice(w, 1); }
  const out = []; l.sort((p, q) => q.fun - p.fun); while (l.length) { const z = out[out.length - 1], i = l.findIndex(r => !z || ![r.a, r.b].some(k => k === z.a || k === z.b)); out.push(l.splice(Math.max(0, i), 1)[0]); } return out; // 精彩的排前面，相鄰兩場不是同一種打法
}

// 重播頁用的是遊戲自己的檔案（地圖、牌、外皮），照遊戲 index.html 的順序接成一個 kit.js，不另外抄一份。想事情用的（副官、選牌、對手）不帶
const SHIP = ['index.html', 'view.js', 'tape.js'], SKIP = /^(plan|pick|foe|game|demo|demoseed|replay|roles|picks|tune|duel|novice|ui|slots|hud|hand|trio|eat|raise|stack|rope|pool|sit|wit|kit|trio_ui)\.js$/;
function bundle() { const h = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), l = [...h.matchAll(/<script src="([^"?]+)/g)].map(m => m[1]).filter(f => !SKIP.test(f)); for (const f of ['data.js', 'sim.js', 'cards.js', 'skin.js', 'deck/index.js', 'deck/ui.js']) if (!l.includes(f)) throw new Error(`遊戲的 index.html 裡找不到 ${f}，重播頁會少東西`); return l.map(f => `/* ${f} */\n${fs.readFileSync(path.join(ROOT, f), 'utf8')}\n;`).join('\n'); }
// 兵名換成跟畫一致的：跟遊戲打包用的 tools/pack.py 同一張表（順序有關係），只動打包出來的那份。NAMES=0 就不換
const NAMES = [["'槍'], ['fast', '車'], ['art', '砲']", "'射'], ['fast', '衝'], ['art', '砲']"], ["台衝車", "隻衝獸"], ["台砲車", "隻砲獸"], ["台突襲車", "隻衝獸"], ["台車偷", "隻衝獸偷"], ["台車", "隻衝獸"], ["突襲車", "衝獸"], ["衝車", "衝獸"], ["砲車", "砲獸"], ["槍兵", "射手"], ["車隊", "獸群"]], ren = s => (ENV.NAMES === '0' ? s : NAMES.reduce((v, [a, b]) => v.split(a).join(b), s));
function write(dir, res) { // 重播頁一起放進去，整個資料夾就能發佈
  fs.mkdirSync(dir, { recursive: true }); const kit = bundle(), games = res.map((r, i) => { const id = 'm' + String(i + 1).padStart(2, '0'); fs.writeFileSync(path.join(dir, id + '.bin'), require('zlib').gzipSync(ren(r.json), { level: 9 })); /* 壓過的，頁面自己解；十二場才放得進 10 MB */ return { id, a: r.a, b: r.b, win: r.win, t: r.t, late: r.late, seed: r.seed, ra: r.ra, say: r.say, used: r.used, kb: Math.round(r.json.length / 1024), hi: r.hi, sus: r.sus }; });
  fs.writeFileSync(path.join(dir, 'index.json'), ren(JSON.stringify({ v: VER, made: new Date().toISOString(), names: require('./odd.js').NAME, games }))); for (const f of SHIP) fs.writeFileSync(path.join(dir, f), ren(fs.readFileSync(path.join(__dirname, f), 'utf8'))); fs.writeFileSync(path.join(dir, 'kit.js'), ren(kit)); art(dir); return games;
}
// 新畫面的圖：獸和房子照原樣帶；牌面在重播裡只有指甲大，縮到 112 點再帶（沒裝 ffmpeg 就照原樣）。清單裡沒有的（debt_*_o 那幾張沒人用）不帶
function art(dir) {
  const { execFileSync } = require('child_process'), B0 = path.join(ROOT, 'beast'), at = fs.readFileSync(path.join(B0, 'atlas.js'), 'utf8'), F = {}; fs.mkdirSync(path.join(dir, 'beast', 'card'), { recursive: true }); fs.mkdirSync(path.join(dir, 'face'), { recursive: true });
  for (const f of fs.readdirSync(B0)) if (f.endsWith('.webp') && !/^debt_\w+_o(_m)?\.webp$/.test(f)) fs.copyFileSync(path.join(B0, f), path.join(dir, 'beast', f)); void at;
  new Function('window', fs.readFileSync(path.join(ROOT, 'faces.js'), 'utf8'))(F); for (const f of new Set(Object.values(F.FACES))) { const a = path.join(ROOT, f), b = path.join(dir, f); if (!fs.existsSync(a) || fs.existsSync(b)) continue; try { execFileSync('ffmpeg', ['-v', 'error', '-i', a, '-vf', 'scale=112:112:force_original_aspect_ratio=increase', '-c:v', 'libwebp', '-quality', '78', b]); } catch { fs.copyFileSync(a, b); } }
}

if (!isMainThread && workerData === 'record') { if (ENV.SET) { const K = require('../cards.js'), D = require('../../rts_proto/data.js'); eval(ENV.SET); } parentPort.on('message', j => parentPort.postMessage(play(j))); }
else if (!isMainThread || require.main !== module) module.exports = { play, roles, seat, kitOf, showN, draw, best, write, bundle, SHIP };
else {
  const dir = process.argv[2], n = +(process.argv[3] || 14); if (!dir || path.resolve(dir) === __dirname) { console.log('用法：node replay/record.js 輸出資料夾 [場數]（不能直接輸出到 replay/ 自己）'); process.exit(1); }
  const seed = +(ENV.SEED || 1), names = Object.keys(roles().ROLES), line = !process.argv[3] && !ENV.ONLY && !ENV.SEED && fs.existsSync(path.join(__dirname, 'lineup.js')) ? require('./lineup.js') : null, jobs = line ? line.slice() : draw(names, n >= 5 ? Math.ceil(n * 1.25) : n, seed, ENV.ONLY && ENV.ONLY.split(',')), total = jobs.length, res = [], t0 = Date.now(); if (!total) { console.log('沒有符合的打法：' + names.join('、')); process.exit(1); }
  const part = ENV.PART || '', pdir = path.join(dir, '..', path.basename(dir) + '_part'), meta = ({ json, ...q }) => q; if (line && /^\d+-\d+$/.test(part)) { const [x, y] = part.split('-').map(Number); jobs.splice(y + 1); jobs.splice(0, x); }
  if (line && part === 'pack') { const l = line.map(j => { const f = path.join(pdir, j[2] + '.json'); const q = JSON.parse(fs.readFileSync(f)); const g = JSON.parse(q.json); g.say = j[4]; return { ...q, say: j[4], json: JSON.stringify(g) }; }); const games = write(dir, l); console.log(games.map(q => `${q.id} ${q.kb}KB`).join('　')); process.exit(0); } void meta; const total2 = jobs.length;
  const save = () => {
    if (line && part) { fs.mkdirSync(pdir, { recursive: true }); for (const q of res) { fs.writeFileSync(path.join(pdir, q.seed + '.json'), JSON.stringify(q)); console.log(q.seed, q.a, q.b, q.win, q.t, Math.round(q.json.length / 1024) + 'KB'); } console.log(`${res.length} 場，${Math.round((Date.now() - t0) / 1000)} 秒`); process.exit(0); }
    const games = write(dir, line ? line.map(j => res.find(q => q.seed === j[2])) : best(res, n)); // 不刪舊檔：頁面只看 index.json 列出來的場次。這次場數比較少的話，多出來的舊檔會在最後提醒
    const kb = games.reduce((s, q) => s + q.kb, 0), c = {}; for (const q of games) for (const z of q.sus) c[z.k] = (c[z.k] || 0) + 1; const NM = require('./odd.js').NAME, old = fs.readdirSync(dir).filter(f => /^m\d+\.bin$/.test(f) && !games.some(q => q.id + '.bin' === f));
    for (const q of games) console.log(q.id, `${q.a} 對 ${q.b}`.padEnd(16, '　'), q.win < 0 ? '沒分出勝負' : `${[q.a, q.b][q.win]}贏`, `${Math.round(q.t)}s`, `${q.kb}KB`, `重點 ${q.hi.length}`, `可疑 ${q.sus.length}`, q.sus.map(z => NM[z.k] + '@' + Math.round(z.a)).join(' '));
    console.log(`\n${games.length} 場（打了 ${total} 場挑出來的），共 ${kb} KB，最大 ${Math.max(...games.map(q => q.kb))} KB，花了 ${Math.round((Date.now() - t0) / 1000)} 秒。可疑：${Object.entries(c).map(([k, v]) => `${NM[k]} ${v}`).join('、') || '沒有'}`); if (old.length) console.log(`資料夾裡還有上一批的 ${old.join('、')}，發佈時不用帶`); process.exit(0);
  };
  for (let w = 0; w < Math.min(+(ENV.NW || 3), total2); w++) { const k = new Worker(__filename, { workerData: 'record' }), next = () => { const j = jobs.shift(); if (!j) { if (res.length === total2) save(); return; } k.postMessage(j); }; k.on('message', m => { res.push(m); next(); }).on('error', e => { console.error(e.stack || e); process.exit(1); }); next(); }
}
