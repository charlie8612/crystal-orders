// 測試共用的東西：載入遊戲、擺場景、記過／沒過、開瀏覽器。
// 路徑都從這個資料夾算起；DIR=別份的 cards_proto 可以測別的版本（旁邊要有 rts_proto）。
const path = require('path'), fs = require('fs'), os = require('os');
const DIR = path.resolve(process.env.DIR || path.join(__dirname, '..')), RTS = path.join(DIR, '..', 'rts_proto');

// ---------- 記過／沒過 ----------
const res = { n: 0, ok: 0, bad: new Map(), notes: [] }, short = x => { if (x === undefined) return ''; let s; try { s = JSON.stringify(x); } catch { s = String(x); } return (s || String(x)).slice(0, 260); };
function C(name, v, x) { res.n++; if (v) return res.ok++, true; const b = res.bad.get(name); if (b) b.n++; else res.bad.set(name, { n: 1, x: short(typeof x === 'function' ? x() : x) }); return false; } // 同名的檢查合在一起算，只留第一次的細節
const note = s => res.notes.push(s);
let ended = false; function end(code) {
  if (ended) return; ended = true; const bad = [...res.bad].map(([name, b]) => `${name}${b.n > 1 ? `（${b.n} 次）` : ''}${b.x ? ' ' + b.x : ''}`);
  if (process.env.TEST_JSON) console.log('\n@@' + JSON.stringify({ n: res.n, ok: res.ok, bad, notes: res.notes })); else { for (const s of res.notes) console.log('  ', s); console.log(`${bad.length ? '✗ 沒過' : '✓ 過'}　${res.ok}/${res.n} 項檢查`); for (const s of bad) console.log('   ✗', s); }
  process.exitCode = code ?? (bad.length ? 1 : 0);
}
const crash = e => { C('程式壞了', false, String((e && e.stack) || e).split('\n').slice(0, 4).join(' ← ')); end(1); process.exit(1); };
process.on('uncaughtException', crash); process.on('unhandledRejection', crash);

// ---------- 遊戲（node 裡跑，不開畫面） ----------
let mods = null; function game() {
  if (mods) return mods; const q = f => require(path.join(DIR, f)), K = q('cards.js'); if (process.env.SHARP === '0') K.sharp = false; /* SHARP=0：關掉「看一步」再測，跟以前的副官一樣 */ const R = require('./load.js').mapOK(require(path.join(RTS, 'sim.js'))); /* 地圖不對就直接停，不要量出假數字 */
  return (mods = { K, R, D: R.D, U: R.D.units, B: R.D.blds, PL: q('plan.js'), PK: q('pick.js'), F: q('foe.js') });
}
const wrong = v => typeof v !== 'number' || !Number.isFinite(v);
// 一場：g 遊戲、P 我的副官、E 對手的副官、X 我的牌、bot 電腦（不給 foe 就是不會動的靶子）
function world(seed, o = {}) {
  const { K, R, PL, PK, F } = game(), g = R.make(seed, 'normal', o.race && o.race.map(r => (r === 'none' ? null : r)), o.deck), P = PL.make(g, 0), E = PL.make(g, 1), X = PK.make(g, P), bot = o.foe ? F.make(g, E, { diff: o.diff || 'normal', style: o.foe }) : null, w = { g, P, E, X, bot, seed, news: [] }; if (process.env.ME === '1') P.me = true; /* ME=1：我這邊照真人玩家的規則（按的命令做到底，不用秒數），拿來跑別的測試 */
  w.tick = () => { if (bot) bot.think(1 / 30); P.tick(1 / 30); E.tick(1 / 30); for (const n of P.news) w.news.push(n); P.news = []; E.news = []; R.step(g, 1 / 30); if (!o.deaf) X.tick(1 / 30); for (const i of [0, 1]) { const v = g.p[i].gold; if (!w.sick && (wrong(v) || (v < -0.001 && g.p[i].race !== 'debt'))) { w.sick = true; C('錢永遠是正常的數字，不會是負的', false, { seed, t: +g.t.toFixed(1), 誰: i ? '電腦' : '玩家', 錢: String(v) }); } } };
  w.run = (s, f) => { for (let i = 0, n = Math.round(s * 30); i < n && !g.over; i++) { w.tick(); if (f && f() === false) return; } };
  w.until = (s, f) => { for (let i = 0, n = Math.round(s * 30); i < n && !g.over; i++) { if (f()) return true; w.tick(); } return !!f(); }; // 最多等 s 秒，等到就回傳 true
  w.put = (side, k, n, x, y, sq = side ? 'x' : 'def') => Array.from({ length: n }, (_, i) => { const q = R.freeNear(g, x + (i % 5) * 14, y - 20 + Math.floor(i / 5) * 16), u = R.spawn(g, side, k, q.x, q.y); u.sq = sq; return u; }); // sq 'x'：對手的副官不管這些兵，照我們下的命令走
  w.base = (side, s) => { const b = R.addB(g, side, 'exp', s.cx, s.cy); b.up = true; b.hp = b.max; return b; };
  w.site = (side, name) => g.sites.find(s => (side == null || s.side === side) && s.name === name);
  w.bld = (side, k, x, y) => { const cx = Math.round(x / R.C), cy = Math.round(y / R.C); for (let r = 0; r < 14; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (Math.max(Math.abs(a), Math.abs(b)) === r && !R.canPlace(g, side, k, cx + a, cy + b, true)) { const z = R.addB(g, side, k, cx + a, cy + b); z.up = true; z.hp = z.max; return z; } return null; };
  w.go = (L, x, y, how = 'amove') => R.order(g, L[0] ? L[0].o : 0, L.filter(u => !u.dead).map(u => u.id), x, y, how, { loud: true });
  w.skip = t => { g.t = t; X.due = 1e9; w.run(0.6); }; // 直接跳到第 t 秒，而且不發戰術（測別的東西時省時間）
  // 上排：等這張出現，按下去。回傳按的結果，沒出現回傳 '沒出現'
  w.hot = (id, wait = 8) => { let i = -1; w.until(wait, () => (i = X.hot.findIndex(q => q && q.id === id && g.t - q.t0 > 0.25)) >= 0); return i; };
  w.hit = (id, wait) => { const i = w.hot(id, wait); if (i < 0) return '沒出現'; w.card = X.hot[i]; return X.hit(i); };
  // 下排：一直換牌直到這張出現（ok 可以加條件）。剛換牌的 0.45 秒內點的會算舊的那張，所以都等過了才算。回傳第幾張
  w.find = (f, max = 200, each) => { const is = typeof f === 'string' ? q => q.id === f : f; for (let n = 0; n < max && !g.over; n++) { if (each) each(); if (X.first && !X.open) { if (g.t - X.dealT > 0.5) { if (X.choose(0) === 'aim') { w.run(0.3); X.choose(0); } } } else if (X.trio && !X.aim && g.t - X.dealT > 0.5) { const i = X.trio.findIndex(is); if (i >= 0) return i; if (X.want) X.choose(-1); X.left = 0; } w.run(0.2); } return -1; };
  return w;
}
const mean = (L, f) => (L.length ? L.reduce((a, u) => a + f(u), 0) / L.length : 0), alive = L => L.filter(u => !u.dead), far = (L, p) => mean(alive(L), u => Math.hypot(u.x - p.x, u.y - p.y)), pct = (a, b) => Math.round(100 * a / Math.max(1, b));

// ---------- 瀏覽器 ----------
function chromium() {
  const l = ['playwright-core', process.env.PW].filter(Boolean);
  for (const p of l) try { return require(p).chromium; } catch {} throw new Error('找不到 playwright-core，用 PW=路徑 指定');
}
// o：phone 手機直拿、w/h 大小、real 用真的時間（不然時間要用 tick 推）
async function open(o = {}) {
  if (process.env.SIZE) { const [w, h] = process.env.SIZE.split('x').map(Number); o = { ...o, w, h }; } // SIZE=844x390：同一套測試換別的畫面大小（手機橫放、窄手機）
  const b = await chromium().launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--allow-file-access-from-files', '--mute-audio'] }), ph = !!o.phone, cx = await b.newContext({ viewport: { width: o.w || (ph ? 390 : 1280), height: o.h || (ph ? 760 : 720) }, hasTouch: ph, isMobile: ph, deviceScaleFactor: o.dpr || 1 }), p = await cx.newPage(), er = []; p.on('pageerror', e => er.push(e.message));
  // 新界面：舊名字（#o0、#h1、#mine…）對到畫面上真正看得到、按得到的那個。__N(名字)；UI=old 測舊界面
  await p.addInitScript(() => { window.__N = s => (window.HUD && HUD.on ? HUD.of(s) : document.querySelector(s)); const T = e => (e ? e.textContent.replace(/[\s\u00a0]+/g, '') : ''), Q = (b, s) => T(b.querySelector(s)), cut = (n, a, b) => a === b || (!!b && a.startsWith(b) && (n.getAttribute('aria-label') || '').replace(/[\s\u00a0\u200b\u2060]+/g, '').includes(a.replace(/[\u200b\u2060]/g, ''))); /* 說明放不下就整段整段砍：看得到的要是開頭那幾段，完整的字在 aria-label */
    // 新的牌跟遊戲算出來的字要一樣：名字、標籤、說明、價錢、差多少；上排的名字和說明；開礦；部隊人數
    // 新三族換了樣子的牌：不比舊的字，直接跟規則比（還要幾手、多大、再疊收多少、換牌收多少）。沒問題回傳空字串
    const same9 = (i, o, n) => { const X = __c.X, q = X.old(i) || X.trio && X.trio[i], t = T(n), c = n.classList, amt = z => (z.name.match(/[×+]\s*\d+%?/) || [''])[0].replace(/\s/g, ''), Z = CARDS.race; if (!q || o.classList.contains('hit')) return ''; /* 剛按下去的那張故意先不換 */ const w = !!o.querySelector('.fd9') && !o.querySelector('.fd9').hidden; if (w !== c.contains('has-fd')) return '「餵」該不該有：' + w; if (c.contains('f-belly')) return q.b && t.includes(`再${q.b.left}手`) && n.disabled && n.querySelectorAll('.dots .on').length === q.b.left ? '' : '肚子還要幾手'; if (c.contains('f-food')) return X.mouth && X.mouth.f.includes(q) && t.includes('不用付錢') && t.includes('放回') ? '' : '當食物'; if (c.contains('f-mouth')) { const F = X.foods(q); return F.length && t.includes(X.giftSay(F)) && t.includes(String(q.cost())) ? '' : '吃了會怎樣'; }
      const sq = s => s.replace(/[\s\u00a0]+/g, ''); if (c.contains('f-plant')) { const say = sq(X.sayPot(q)), tail = say.split('，').pop(); return q.pot && t.includes(q.bloom ? '最大了' : Z.raise.size[q.sz]) && c.contains('wilt') === !!q.bloom && (t.includes(tail) || (!q.bloom && t.includes(tail.replace('旁邊再選', '旁邊選')))) && (!o.querySelector('.ct').classList.contains('pay') || t.includes(String(q.cost()))) ? '' : `長到哪 ${[q.sz, q.top, !!q.bloom, q.cost(), !!X.old(i), q.id, __c.g.t.toFixed(2)]}`; } if (c.contains('f-pile')) { const P = X.pile(), get = P ? sq(X.heap()) : '', pay = !o.querySelector('.ct').classList.contains('pay') || t.includes(String(q.cost())); if (/倒/.test(t)) return '還寫著倒掉'; if (!pay) return '價錢'; return q.on9 && P ? (c.contains('on9') && t.includes('再疊一層：之後收' + sq(X.heap(P.n + 1))) ? '' : '再疊一層收多少') : X.falls(q) && get ? (c.contains('cash') && t.includes('馬上收' + get) ? '' : '換牌收多少') : q.lay === 0 && !P && !c.contains('cash') && t.includes('最多再多') && t.includes(amt({ name: X.heapOf(q) })) ? '' : '可以疊到多少'; } return ''; };
    window.__same = () => { if (!(window.HUD && HUD.on)) return []; __c.ui(); const bad = [], no = (w, a, b) => bad.push([w, a, b]); for (let i = 0; i < 3; i++) { const o = document.getElementById('o' + i), n = __N('#o' + i), c = o.classList; if (c.contains('gone')) { if (n) no('牌該收起來', i, T(n)); continue; } if (!n) { no('牌不見了', i, T(o)); continue; } if (c.contains('tip')) continue; if (/f-(belly|food|mouth|plant|pile|foe)/.test(n.className)) { const w = same9(i, o, n); if (w) no('新三族的牌', w, T(n)); if (Q(o, '.nm') !== Q(n, '.nm') && !n.classList.contains('f-belly')) no('.nm', Q(o, '.nm'), Q(n, '.nm')); if (c.contains('want') !== (n.dataset.st === 'save')) no('存錢中', c.contains('want'), n.dataset.st); continue; } for (const [k, z] of [['.nm', '.nm'], ['.ln', '.ln'], ['.tag', '.cat span']]) if (k === '.ln' ? !cut(n, Q(o, k), Q(n, z)) : (k === '.tag' && n.classList.contains('has-fd') ? Q(o, k).split('・')[0] : Q(o, k)) !== Q(n, z)) no(k, Q(o, k), Q(n, z)); const pay = o.querySelector('.ct').classList.contains('pay'), a = (/再\d+秒/.test(Q(n, '.lack')) ? Q(o, '.ct').replace(/差\d+/, '') /* 差多少錢改寫成再幾秒 */ : Q(o, '.ct')).match(/\d+/g) || [], b = Q(n, '.pr'); if (pay || /先還|還差/.test(Q(o, '.ct'))) for (const v of a) if (!b.includes(v)) no('價錢', Q(o, '.ct'), b); if (c.contains('want') !== (n.dataset.st === 'save')) no('存錢中', c.contains('want'), n.dataset.st); }
      const off = /\boff\b/.test(document.getElementById('hot').className); for (let i = 0; i < 3; i++) { const o = document.getElementById('h' + i), n = __N('#h' + i), none = off || o.classList.contains('none'); if (none !== !n) { no('上排', i, [none, T(n)]); continue; } if (none) continue; if (T(o.querySelector('b')) !== T(n.children[1])) no('上排名字', T(o.querySelector('b')), T(n.children[1])); if (!cut(n, T(o.querySelector('span')), Q(n, '.d'))) no('上排說明', T(o.querySelector('span')), Q(n, '.d')); if (o.classList.contains('best') !== n.classList.contains('best')) no('上排發亮', i, n.className); if (o.classList.contains('dim') !== n.classList.contains('dim')) no('上排變淡', i, n.className); }
      { const o = document.getElementById('mine'), n = __N('#mine'); if (o.hidden !== n.hidden) no('開礦', o.hidden, n.hidden); else if (!o.hidden && T(o.querySelector('b')) !== Q(n, 'b')) no('開礦', T(o.querySelector('b')), Q(n, 'b')); } for (const b of document.querySelectorAll('#jump [data-f]')) { const n = __N(`[data-f=${b.dataset.f}]`), a = T(b.querySelector('span')).match(/\d+/g) || []; if (!n) no('部隊鈕', b.dataset.f, null); else if ((T(n.querySelector('.n')).match(/\d+/g) || []).join() !== a.join()) no('部隊人數', a, T(n)); } for (const b of document.querySelectorAll('#jump [data-p]')) { const n = __N(`[data-p=${b.dataset.p}]`); if (!n) no('拉回鈕', b.dataset.p, null); else if (n.disabled !== b.disabled) no('拉回暗著', b.dataset.p, n.disabled); } if (T(__N('#gold')) !== T(document.getElementById('gold')) && Math.abs(+T(__N('#gold')).replace('−', '-') - __c.g.p[0].gold) > 400) no('錢', T(document.getElementById('gold')), T(__N('#gold'))); return bad; }; });
  if (!o.real) await p.clock.install(); await p.goto('file://' + path.join(DIR, 'index.html') + (q => q + (process.env.UI === 'old' ? (q ? '&' : '?') + 'ui=old' : ''))(o.q ?? '?r=none')); if (o.real) await p.waitForTimeout(500); else { await p.clock.pauseAt(new Date(Date.now() + 3000)); await p.clock.runFor(300); }
  const E = (f, a) => p.evaluate(f, a), tick = s => (o.real ? p.waitForTimeout(s * 1000) : p.clock.runFor(s * 1000));
  const at = s => E(s => { const e = __N(s); if (!e || e.hidden || !e.isConnected || getComputedStyle(e).visibility === 'hidden') return null; const r = e.getBoundingClientRect(); return r.width ? [r.left + r.width / 2, r.top + r.height / 2] : null; }, s);
  const click = async (x, y) => { ph ? await p.touchscreen.tap(x, y) : await p.mouse.click(x, y); await tick(0.1); }, tap = async s => { const q = await at(s); if (!q) return false; await click(...q); return true; };
  return { b, cx, p, er, ph, E, tick, at, tap, click, same: async w => { const b = await E(() => __same()); C('新界面寫的跟遊戲算的一樣', !b.length, [w, b.slice(0, 3)]); }, close: async () => { C('頁面沒有錯誤', !er.length, er); await b.close(); } };
}
module.exports = { DIR, RTS, C, note, end, game, world, mean, alive, far, pct, open, crash, chromium };
