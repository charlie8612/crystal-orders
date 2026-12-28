// 自動調數字：機器人自己試 cards.js 的數字，最後說「改哪幾個、從多少到多少」。不改任何檔案，只在記憶體裡換。
//   node tune.js                 從頭跑到尾；一次跑一分鐘就停，再打同一行就接著跑（MAX=3600 就一口氣跑一小時）
//   node tune.js list            有哪些數字可以動、現在多少、上下限；牌上寫死的會鎖住
//   node tune.js base [輪數]     只看現在這組數字（一輪＝21 種組合交換位置，共 42 場）
//   node tune.js try 'wrk=100,tur.cost=120' [輪數]   這組跟現在比（同一批種子）
//   node tune.js verify 'wrk=100' [輪數]             同上，用沒看過的種子（VS=2 再換一批）
//   node tune.js report          不跑新的，把目前紀錄印出來
// NW 幾個行程（預設 4）、MAX 幾秒（預設 55）、DIR=別份/cards_proto、LOG=紀錄資料夾、TEXT=1 連牌上寫死的也試（之後要一起改字）、SIZE=0.5 每一步的場數都減半（粗看用）。
// 紀錄一場一行，檔名是程式內容的指紋：程式一改就是新檔，不會把不同版的結果混在一起。
// 步驟：1 量現在 → 2 每場隨機動很多個數字，一起算出每個數字的影響（一次只動一個要多好幾倍場數）→ 3 挑幾組，少量場數淘汰、好的加場 → 4 用沒看過的種子驗證。
if (require('worker_threads').isMainThread) require('v8').setFlagsFromString('--single-threaded-gc'); /* 不然收垃圾會多開好幾條執行緒，超過說好的行程數 */
const { Worker, isMainThread, parentPort } = require('worker_threads'), fs = require('fs'), path = require('path'), ENV = process.env, DIR = path.resolve(ENV.DIR || __dirname), RTS = path.join(DIR, '..', 'rts_proto');

// ---------- 可以動的數字 ----------
// at：在哪裡（好幾個就照比例一起變，第一個是代表）；lo hi：上下限；step：取到多細；txt：牌上或說明上寫死的字，找得到就鎖住
const hit4 = k => ['gun', 'fast', 'art', 'wrk'].map(q => `B.${k}.hit.${q}`), KNOBS = [
  ['wrk', '工兵價錢', '經濟', ['U.wrk.cost'], 75, 105, 5], ['exp', '分基地價錢', '經濟', ['B.exp.cost'], 240, 360, 10], ['inc', '升級採集每級多賺', '經濟', ['D.ups.inc.gain'], 0.15, 0.25, 0.01], ['inc.cost', '升級採集價錢（第一級）', '經濟', ['D.ups.inc.cost'], 130, 220, 5], ['gold', '開場的錢', '經濟', ['D.start.gold'], 350, 550, 25], ['ore', '一塊礦有多少', '經濟', ['D.eco.ore'], 600, 920, 20],
  ['bar', '兵營價錢', '經濟', ['B.bar.cost'], 75, 125, 5], ['exp.t', '分基地要蓋幾秒', '經濟', ['B.exp.time'], 21, 35, 1],
  ['tur', '碉堡價錢', '防守', ['B.tur.cost'], 80, 130, 5], ['tur.hit', '碉堡傷害', '防守', hit4('tur'), 7, 11, 0.5], ['tur.hp', '碉堡血量', '防守', ['B.tur.hp'], 260, 420, 10], ['cover', '碉堡旁少受傷', '防守', ['D.cover.cut'], 0, 0.2, 0.01], ['hq.hit', '主基地傷害', '防守', hit4('hq'), 3, 8, 0.5], ['bell', '敲鐘火力倍數', '防守', ['D.bellUp'], 2, 5, 0.25], ['hide', '一座基地躲幾個工兵', '防守', ['D.shelter'], 3, 8, 1], ['hq.hp', '主基地血量', '防守', ['B.hq.hp'], 5500, 9000, 250],
  ['gun.fast', '槍兵打衝車', '兵', ['U.gun.hit.fast'], 9, 15, 0.5], ['fast.art', '衝車打砲車', '兵', ['U.fast.hit.art'], 28, 44, 1], ['art.gun', '砲車打槍兵', '兵', ['U.art.hit.gun'], 26, 38, 1], ['fast.wrk', '衝車打工兵', '兵', ['U.fast.hit.wrk'], 13, 20.5, 0.5], ['fast.gun', '衝車打槍兵', '兵', ['U.fast.hit.gun'], 10, 14, 0.5], ['dash', '衝刺時受幾成傷', '兵', ['D.dash.hurt'], 0.4, 0.75, 0.05], ['gun.spd', '槍兵速度', '兵', ['U.gun.spd'], 47, 56, 1], ['fast.cost', '衝車價錢', '兵', ['U.fast.cost'], 65, 90, 5], ['art.cost', '砲車價錢', '兵', ['U.art.cost'], 125, 180, 5], ['split.w', '兵種武器每級加幾成', '兵', ['D.split.w'], 0.08, 0.16, 0.01], ['bite', '衝車咬工兵至少幾秒', '兵', ['K.bite'], 3, 7, 0.5],
  ['tech', '研究價錢（第一項）', '科技', ['D.tech.cost'], 120, 190, 5], ['lab', '研究所價錢', '科技', ['B.lab.cost'], 60, 140, 5], ['tech.t', '研究要幾秒', '科技', ['D.ups.stim.time', 'D.ups.siege.time', 'D.ups.drop.time'], 10, 20, 1], ['ship', '一次空投多少錢', '科技', ['D.tech.dropCost'], 20, 80, 5], ['pod', '運輸艇速度', '科技', ['D.tech.podSpd'], 140, 215, 5],
  ['pull.go', '想進攻時多容易發到出擊', '傾向', ['K.mood.pull.go', 'K.mood.pull.poke', 'K.mood.pull.duo'], 1.4, 3, 0.1], ['mood.go', '傾向幾分保證有出擊', '傾向', ['K.mood.go'], 1.2, 2.4, 0.1], ['floor', '最不想要的牌也有幾成機會', '傾向', ['K.mood.floor'], 0.06, 0.25, 0.01],
  ['loot', '打掉工兵搶多少錢', '戰術', ['D.loot'], 15, 40, 5, v => `搶 ${v} 元`], ['greed.gain', '大開礦：開礦省多少', '戰術', ['K.open.greed.gain'], 40, 120, 10, v => `開礦省 ${v}`], ['tech.gain', '科技直上：研究省多少', '戰術', ['K.open.tech.gain'], 25, 90, 5, v => `研究省 ${v}`], ['boom.inc', '加班採礦：多賺幾成', '戰術', ['K.open.boom.buf.inc'], 0.15, 0.4, 0.05, v => `收入 +${Math.round(v * 100)}%`],
  ['rush.gun', '單礦前壓送幾個槍兵', '戰術', { card: 'o_rush', k: 'gun' }, 5, 9, 1, v => `＋${v} 槍兵`], ['wall.tur', '碉堡穩守送幾座', '戰術', { card: 'o_wall', k: 'tur' }, 1, 3, 1, v => `${v} 碉堡`], ['raid.fast', '車隊騷擾送幾台', '戰術', { card: 'o_raid', k: 'fast' }, 3, 6, 1, v => `${v} 台車`], ['greed.wrk', '大開礦送幾個工兵', '戰術', { card: 'o_greed', k: 'wrk' }, 3, 6, 1, v => `＋${v} 工兵`],
  ['pc.inc', '普通電腦的收入', '電腦', ['K.diffs.normal.inc'], 0.88, 1.08, 0.02],
].map(([id, name, group, at, lo, hi, step, txt]) => ({ id, name, group, at, lo, hi, step, txt }));
const byId = Object.fromEntries(KNOBS.map(k => [k.id, k]));

function desk() { // 目前載入的這份遊戲：讀數字、換數字、還原
  const K = require(path.join(DIR, 'cards.js')), D = require(path.join(RTS, 'data.js')), root = { K, D, U: D.units, B: D.blds }, undo = [];
  const spot = p => { const l = p.split('.'), k = l.pop(); return [l.reduce((o, q) => (o == null ? o : o[q]), root), k]; }, first = v => (Array.isArray(v) ? v[0] : v);
  const read = q => { if (q.at.card) { const c = K.C[q.at.card], z = c && c.steps().find(s => s[1] === q.at.k); return z ? z[2] : undefined; } const [o, k] = spot(q.at[0]); return o == null ? undefined : first(o[k]); };
  const base = Object.fromEntries(KNOBS.map(q => [q.id, read(q)])), fit = (q, v) => +(Math.round(v / q.step) * q.step).toFixed(4);
  const reset = () => { while (undo.length) undo.pop()(); };
  const apply = set => { reset(); for (const id in set) { const q = byId[id], v = set[id], v0 = base[id]; if (v0 === undefined) throw Error(`這一版沒有「${q.name}」這個數字`);
    if (q.at.card) { const c = K.C[q.at.card], f = c.steps; undo.push(() => { c.steps = f; }); c.steps = (...a) => f(...a).map(z => (z[1] === q.at.k ? [z[0], z[1], v] : z)); continue; }
    q.at.forEach((p, i) => { const [o, k] = spot(p), old = o[k], by = x => { const y = x * v / v0; return Number.isInteger(x) && x >= 100 ? Math.round(y / 5) * 5 : +y.toFixed(4); }; undo.push(() => { o[k] = old; }); o[k] = Array.isArray(old) ? old.map((x, j) => (j ? by(x) : v)) : i ? by(old) : v; }); } };
  return { K, D, base, apply, reset, fit };
}

// ---------- 打一場（工人） ----------
if (!isMainThread) {
  // 直接用 roles.js、picks.js 裡面的「打一場」：載入時把它們要收信的那個函式攔下來，換好數字再叫它。這樣那兩個檔改了也跟著變，也不用每場重開行程（重開一次多花兩秒多）
  const T = desk(), grab = f => { let h = null; parentPort.on = (e, fn) => { if (e === 'message') h = fn; return parentPort; }; try { require(path.join(DIR, f)); } finally { delete parentPort.on; } if (!h) throw Error(`${f} 的寫法變了，找不到「打一場」`); return m => { let out; parentPort.postMessage = r => { out = r; }; try { h(m); } finally { delete parentPort.postMessage; } if (!out) throw Error(`${f} 沒有馬上回結果`); return out; }; };
  const run = { r: grab('roles.js'), p: grab('picks.js') };
  const kept = r => { // B4：一分鐘內少掉一半以上的工兵，三分鐘後（或結束時）對方是不是還領先。回傳 [發生幾次, 守住幾次]
    if (!r.cur) return null; const z = [0, 0], sum = q => q[0] + q[1] * 90 + q[2] * 300; for (const o of [0, 1]) for (let i = 2; i < r.cur.length; i++) { const was = Math.max(r.cur[i - 1][o][1], r.cur[i - 2][o][1]); if (was < 8 || r.cur[i][o][1] > was / 2) continue; const e = r.cur[i + 6]; z[0]++; if (e ? sum(e[1 - o]) > sum(e[o]) : r.w === 1 - o) z[1]++; break; } return z; };
  parentPort.on('message', j => { T.apply(j.set); const r = run[j.m](j.m === 'r' ? [j.a, j.b, j.s] : [j.s, j.a, j.b, '會想']); T.reset(); parentPort.postMessage(j.m === 'r' ? { w: r.w, t: r.t, x: kept(r) } : { w: r.w ? 0 : 1, t: Math.round(r.t) }); });
} else main();

// ---------- 排場次、紀錄、接著跑 ----------
function main() {
  const T = desk(), src = f => fs.readFileSync(f, 'utf8'), files = ['cards.js', 'roles.js', 'picks.js', 'pick.js', 'plan.js', 'dive.js', 'front.js', 'kite.js', 'hold.js', 'sharp.js', 'foe.js'].map(f => path.join(DIR, f)).concat(['data.js', 'sim.js'].map(f => path.join(RTS, f)));
  const ver = require('crypto').createHash('sha1').update(files.map(src).join('\n')).digest('hex').slice(0, 8), LOG = path.resolve(ENV.LOG || path.join(DIR, '..', 'tune_log')), file = path.join(LOG, (ENV.FAKE ? `fake-${ENV.FAKE}-` : '') + ver + '.jsonl'), SIZE = +(ENV.SIZE || 1), NW = +(ENV.NW || 4), t0 = Date.now(), MAX = 1000 * +(ENV.MAX || 55);
  const words = ['cards.js', 'pick.js', 'game.js', 'index.html'].map(f => (fs.existsSync(path.join(DIR, f)) ? src(path.join(DIR, f)) : '')).join('\n');
  for (const q of KNOBS) { const v = T.base[q.id]; q.v = v; q.lock = v === undefined ? '這一版沒有' : q.txt && !+ENV.TEXT && words.includes(q.txt(v)) ? `牌上寫死「${q.txt(v)}」` : ''; if (v !== undefined) { q.lo = Math.min(q.lo, v); q.hi = Math.max(q.hi, v); } }
  const free = KNOBS.filter(q => !q.lock && q.group !== '電腦') /* 電腦的收入只管「會想的人贏幾成」，跟七種打法無關，最後單獨調：try 'pc.inc=1.02' */, names = roleNames(), pairs = names.flatMap((a, i) => names.slice(i + 1).map(b => [a, b])), styles = Object.keys(T.K.styles);
  function roleNames() { const m = /const ROLES = \{([\s\S]*?)\n\};/.exec(src(path.join(DIR, 'roles.js'))); const l = m ? [...m[1].matchAll(/^\s*(?:\/\*.*?\*\/\s*)?([\p{sc=Han}]+): \{/gmu)].map(q => q[1]) : []; if (l.length < 2) throw Error('roles.js 的寫法變了，找不到打法的名字'); return l; }

  const key = set => Object.keys(set).sort().map(k => `${k}=${set[k]}`).join(','), parse = s => Object.fromEntries((s || '').split(',').filter(Boolean).map(q => { const [k, v] = q.split('='); if (!byId[k.trim()] || !Number.isFinite(+v)) throw Error(`看不懂「${q}」。可以動的：${KNOBS.map(z => z.id).join('、')}`); return [k.trim(), +v]; }));
  const idOf = j => `${j.c}|${j.m}|${j.a}|${j.b}|${j.s}`, done = new Map(); if (fs.existsSync(file)) for (const l of src(file).split('\n')) { let r; try { r = JSON.parse(l); } catch { continue; } /* 停在寫到一半的那行就不算 */ done.set(idOf(r), r); }
  const BANK = { base: 1e6, scan: 2e6, race: 3e6, verify: 9e6 + (+(ENV.VS || 1) - 1) * 1e6 }; // 每個步驟用自己的種子，驗證的那批前面都沒用過
  const roles = (set, bank, from, to) => { const l = []; for (let n = from; n < to; n++) pairs.forEach(([a, b], i) => { const s = BANK[bank] + n * 64 + i; l.push({ m: 'r', c: key(set), a, b, s }, { m: 'r', c: key(set), a: b, b: a, s }); }); return l; }; // 一輪：每種組合左右各一場、同一個種子
  const normal = (set, bank, from, to) => { const l = []; for (let n = from; n < to; n++) styles.forEach((st, i) => l.push({ m: 'p', c: key(set), a: 'normal', b: st, s: BANK[bank] + 5e5 + n * 31 + i * 7 })); return l; }; // 會想的人打普通電腦，五種打法各一場
  let kids = [], speed = [0, 0];
  const stop = () => { for (const k of kids) k.terminate(); kids = []; }; process.on('SIGINT', () => { stop(); console.log('停在這裡，下次會接著跑。'); process.exit(0); }); process.on('SIGTERM', () => { stop(); process.exit(0); });
  function play(jobs) { // 打完還沒打過的；時間到就停。回傳打完沒
    const todo = jobs.filter(j => !done.has(idOf(j))); if (!todo.length) return Promise.resolve(true); if (Date.now() - t0 > MAX) return Promise.resolve(false); fs.mkdirSync(LOG, { recursive: true }); if (ENV.FAKE) { for (const j of todo) { const q = { ...j, ...fake(j) }; done.set(idOf(q), q); } return Promise.resolve(true); }
    if (fs.existsSync(file)) { const s = src(file); if (s && !s.endsWith('\n')) fs.appendFileSync(file, '\n'); } /* 上次停在寫到一半 */
    return new Promise((ok, no) => { const n0 = todo.length; let left = n0, over = false; const t1 = Date.now(), end = v => { if (over) return; over = true; clearTimeout(tm); speed[0] += n0 - left; speed[1] += Date.now() - t1; stop(); ok(v); }, tm = setTimeout(() => end(false), Math.max(0, MAX - (Date.now() - t0))), env = { ...ENV }; delete env.SET; delete env.ROLE;
      for (let i = 0; i < Math.min(NW, todo.length); i++) { const k = new Worker(__filename, { env, resourceLimits: { maxYoungGenerationSizeMb: 64 } }); let j; const next = () => { j = todo.shift(); if (j) k.postMessage({ ...j, set: parse(j.c) }); }; kids.push(k); k.on('message', r => { if (over) return; const q = { m: j.m, c: j.c, a: j.a, b: j.b, s: j.s, ...r }; fs.appendFileSync(file, JSON.stringify(q) + '\n'); done.set(idOf(q), q); if (!--left) end(true); else next(); }).on('error', e => { stop(); no(e); }); next(); } }); }
  // 假造的結果（FAKE=隨便一個字，給 tests/tune.js 用，不打遊戲；FAKE=null… 是「改什麼都沒用」的世界）：第一種打法太弱、工兵越貴他越強；第五種太強、碉堡越弱他越弱；砲車越貴打越久。整條流程要找得回這些
  const TRUE = /^null/.test(ENV.FAKE) ? { win: 0, len: 0 } : { win: 0.1, len: 25 }; function fake(j) { const r = rng(parseInt(require('crypto').createHash('md5').update((ENV.FAKE || '') + idOf(j)).digest('hex').slice(0, 7), 16)), set = parse(j.c), x = id => (id in set ? xOf(byId[id], set[id]) : 0), str = n => (n === names[0] ? TRUE.win * x('wrk') - 0.2 : n === names[4] ? 0.2 + TRUE.win * x('tur.hit') : 0); if (j.m === 'p') return { w: r() < 0.7 ? 0 : 1, t: 330 }; const w = r() < 0.5 + str(j.a) - str(j.b) ? 0 : 1; return { w, t: Math.round(340 + TRUE.len * x('art.cost') + 90 * Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.283 * r())), x: [0, 0] }; }
  const got = jobs => jobs.map(j => done.get(idOf(j))).filter(Boolean);

  // ---------- 打分數（越低越好） ----------
  // B2 的方向：[說法, 應該贏的, 應該輸的]。早打＝第一波在兩分半以前出門的三種
  const EARLY = ['單礦快攻', '二礦前壓', '前壓轉經濟'], WAYS = [['早打剋純發育', EARLY, ['純發育']], ['早打剋科技', EARLY, ['科技空投']], ['碉堡防守剋早打', ['防守反擊'], EARLY], ['經濟、科技剋防守', ['純發育', '科技空投'], ['防守反擊']], ['騷擾剋沒防備', ['多線騷擾'], ['純發育']], ['騷擾怕碉堡', ['防守反擊'], ['多線騷擾']]].map(([n, a, b]) => [n, a.filter(q => names.includes(q)), b.filter(q => names.includes(q))]).filter(q => q[1].length && q[2].length);
  const avg = l => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length), sq = x => x * x, win = (r, a) => (r.w < 0 ? 0.5 : (r.w === 0) === (r.a === a) ? 1 : 0), LONG = [300, 660];
  function stat(L) { // 一批結果 → 各種比率
    const R = L.filter(r => r.m === 'r'), N = L.filter(r => r.m === 'p'), P = {}; for (const [a, b] of pairs) { const l = R.filter(r => (r.a === a && r.b === b) || (r.a === b && r.b === a)); (P[a] ||= {})[b] = l.length ? avg(l.map(r => win(r, a))) : NaN; (P[b] ||= {})[a] = 1 - P[a][b]; P[a][b + '#'] = P[b][a + '#'] = l.length; }
    const k = R.reduce((z, r) => (r.x ? [z[0] + r.x[0], z[1] + r.x[1]] : z), [0, 0]); return { n: R.length, P, len: avg(R.map(r => r.t)), out: avg(R.map(r => (r.t < LONG[0] || r.t > LONG[1] ? 1 : 0))), short: avg(R.map(r => (r.t < LONG[0] ? 1 : 0))), keep: k, pick: N.length ? avg(N.map(r => 1 - r.w)) : NaN, pn: N.length };
  }
  const real = l => { const q = l.filter(v => !Number.isNaN(v)); return q.length ? avg(q) : NaN; }, role = (P, a) => real(names.filter(b => b !== a).map(b => P[a][b])), dir = (P, [, A, B2]) => real(A.flatMap(a => B2.filter(b => b !== a).map(b => P[a][b])));
  function score(z) { // 四個部分，每個 1 分左右＝平均起來踩在邊線上
    const nr = z.n * 2 / names.length, B1 = avg(names.map(a => { const p = role(z.P, a); return (sq(p - 0.5) - (z.n ? p * (1 - p) / Math.max(1, nr - 1) : 0)) / sq(0.15); })) /* 扣掉純粹運氣造成的歪 */, B2 = avg(WAYS.map(w => Math.max(0, 0.55 - dir(z.P, w)) / 0.15)) /* 該贏的至少要五成五，只有四成算 1 分 */, B5 = z.out / 0.3 /* 三成的場次太短或太長算 1 分 */, B6 = Number.isNaN(z.pick) ? 0 : sq(Math.max(0, Math.abs(z.pick - 0.7) - 0.05) / 0.1);
    return { B1, B2, B5, B6, all: 2 * B1 + 2 * B2 + 0.5 * B5 + 0.5 * B6 };
  }

  // ---------- 從一堆「每場動很多個」的結果，算出每個數字各自的影響 ----------
  const xOf = (q, v) => (v > q.v ? (v - q.v) / (q.hi - q.v) : v < q.v ? (v - q.v) / (q.v - q.lo) : 0);
  function solve(rows, n, noise, prior) { // 有先驗的線性迴歸：rows＝[[欄, 值]…, y]；prior＝每一欄事先猜的大小。回傳係數和共變異
    const A = Array.from({ length: n }, (_, i) => { const r = new Float64Array(n * 2); r[i] = noise / sq(prior(i)); r[n + i] = 1; return r; }), g = new Float64Array(n); for (const [c, y] of rows) for (const [i, a] of c) { g[i] += a * y; for (const [j, b] of c) A[i][j] += a * b; }
    for (let i = 0; i < n; i++) { const d = A[i][i]; for (let k = i; k < 2 * n; k++) A[i][k] /= d; for (let j = 0; j < n; j++) { const f = A[j][i]; if (j !== i && f) for (let k = i; k < 2 * n; k++) A[j][k] -= f * A[i][k]; } }
    const V = A.map(r => r.subarray(n)); return { b: V.map(r => r.reduce((s, v, j) => s + v * g[j], 0)), cov: (u, w) => { let s = 0; for (const [i, a] of u) for (const [j, b] of w) s += a * b * V[i][j]; return s * noise; } };
  }
  function model(L) {
    const F = free, nk = F.length, np = pairs.length, nn = names.length, R = L.filter(r => r.m === 'r'), N = L.filter(r => r.m === 'p'), cfg = new Map(), xs = c => { if (!cfg.has(c)) { const s = parse(c); cfg.set(c, F.map((q, i) => [i, q.id in s ? xOf(q, s[q.id]) : 0]).filter(z => z[1])); } return cfg.get(c); }, at = (a, b) => { const i = pairs.findIndex(q => q[0] === a && q[1] === b); return i >= 0 ? [i, 1] : [pairs.findIndex(q => q[0] === b && q[1] === a), -1]; };
    // 勝率：每種組合一個底，加上每種打法對每個數字的敏感度（兩邊相減）
    const rows = R.map(r => { const [i, s] = at(r.a, r.b), a = names.indexOf(r.a), b = names.indexOf(r.b); return [[[i, s], ...xs(r.c).flatMap(([k, x]) => [[np + a * nk + k, x], [np + b * nk + k, -x]])], win(r, r.a) - 0.5]; }), tau = F.map(() => 0.05), M0 = solve(rows, np + nn * nk, 0.21, i => (i < np ? 0.25 : 0.12)); /* 幾乎不縮的版本：印表用，數字比較直白 */ let M; // tau：每個數字「大概有多大影響」，從資料自己估；看不出影響的會縮到接近 0，免得把運氣當成效果
    for (let n = 0; n < 12; n++) { M = solve(rows, np + nn * nk, 0.21, i => (i < np ? 0.25 : tau[(i - np) % nk])); if (n < 11) F.forEach((_, k) => { tau[k] = Math.min(0.12, Math.max(0.004, Math.sqrt(avg(names.map((_, a) => { const i = np + a * nk + k; return sq(M.b[i]) + M.cov([[i, 1]], [[i, 1]]); }))))); }); }
    const line = (l, y, pre, groups, gi, noise, p0, p1) => solve(l.map(r => [[[gi(r), 1], ...xs(r.c).map(([k, x]) => [groups + k, x])], y(r) - pre]), groups + nk, noise, i => (i < groups ? p0 : p1)), mt = avg(R.map(r => r.t)), G = line(R, r => r.t, mt, np, r => at(r.a, r.b)[0], 11000, 90, 20), O = line(R, r => (r.t < LONG[0] || r.t > LONG[1] ? 1 : 0), 0.4, np, r => at(r.a, r.b)[0], 0.21, 0.25, 0.05), Q = N.length ? line(N, r => 1 - r.w, 0.7, styles.length, r => styles.indexOf(r.b), 0.21, 0.2, 0.04) : null;
    const P0 = {}; pairs.forEach(([a, b], i) => { (P0[a] ||= {})[b] = 0.5 + M.b[i]; (P0[b] ||= {})[a] = 0.5 - M.b[i]; }); const m0 = { len: mt + avg(pairs.map((_, i) => G.b[i])), out: 0.4 + avg(pairs.map((_, i) => O.b[i])), pick: Q ? 0.7 + avg(styles.map((_, i) => Q.b[i])) : NaN };
    const pred = set => { const x = F.map((q, k) => [k, q.id in set ? xOf(q, set[q.id]) : 0]).filter(z => z[1]), d = names.map((_, a) => x.reduce((s, [k, v]) => s + v * M.b[np + a * nk + k], 0)), P = {}; names.forEach((a, i) => names.forEach((b, j) => { if (i !== j) (P[a] ||= {})[b] = Math.min(0.98, Math.max(0.02, P0[a][b] + d[i] - d[j])); })); return { n: 0, P, len: m0.len + x.reduce((s, [k, v]) => s + v * G.b[np + k], 0), out: Math.max(0, m0.out + x.reduce((s, [k, v]) => s + v * O.b[np + k], 0)), pick: Q ? m0.pick + x.reduce((s, [k, v]) => s + v * Q.b[styles.length + k], 0) : NaN }; };
    const eff = k => { const v = names.map((_, a) => { const u = names.map((_, b) => [np + b * nk + k, (b === a ? 1 : -1 / (nn - 1)) * 2]); return [u.reduce((s, [i, c]) => s + c * M0.b[i], 0), Math.sqrt(M0.cov(u, u))]; }), one = (Z, i) => [2 * Z.b[i], 2 * Math.sqrt(Z.cov([[i, 1]], [[i, 1]]))]; return { role: v, len: one(G, np + k), out: one(O, np + k), pick: Q ? one(Q, styles.length + k) : [0, 0] }; }; // 從最低調到最高，差多少（±誤差）
    // 某一組自己打過的場次加上模型的預測：自己打得越多越信自己的
    const blend = (set, l) => { const z = pred(set), s = stat(l), mix = (m, p, n, tau, v) => { if (!n || Number.isNaN(p)) return m; const e = v / n; return (m * e + p * tau * tau) / (e + tau * tau); }; for (const a of names) for (const b of names) if (a !== b) z.P[a][b] = mix(z.P[a][b], s.P[a][b], s.P[a][b + '#'], 0.08, 0.21); z.len = mix(z.len, s.len, s.n, 20, 11000); z.out = mix(z.out, s.out, s.n, 0.05, 0.21); if (Q) z.pick = mix(z.pick, s.pick, s.pn, 0.06, 0.21); return z; };
    return { pred, eff, blend, F };
  }
  const COST = 0.08; /* 每多動一個數字要多賺這麼多分才划算 */ function ideas(M, most = 3) { // 列出動 1～3 個數字的所有組合，照預測的分數排
    const s0 = score(M.pred({})).all, lv = M.F.flatMap(q => [...new Set([q.lo, T.fit(q, (q.lo + q.v) / 2), T.fit(q, (q.hi + q.v) / 2), q.hi])].filter(v => v !== q.v).map(v => ({ q, v }))), sc = L => { const set = Object.fromEntries(L.map(z => [z.q.id, z.v])); return { set, k: L.length, s: score(M.pred(set)).all + COST * L.length - s0 }; };
    const one = lv.map(z => ({ L: [z], ...sc([z]) })).sort((a, b) => a.s - b.s), grow = (A, w) => { const seen = new Set(), l = []; for (const a of A.slice(0, w)) for (const z of lv) { if (a.L.some(y => y.q === z.q)) continue; const L = [...a.L, z], id = L.map(y => y.q.id + y.v).sort().join(); if (seen.has(id)) continue; seen.add(id); l.push({ L, ...sc(L) }); } return l.sort((a, b) => a.s - b.s); }, all = [one]; for (let k = 1; k < most; k++) all.push(grow(all[k - 1], 60)); return all;
  }
  const same = (a, b) => { const A = Object.keys(a), n = A.filter(k => k in b).length; return n / Math.max(A.length, Object.keys(b).length); };
  const choose = (all, n, have = []) => { const l = []; for (const [i, g] of [...all].reverse().entries()) { let m = Math.max(1, Math.round(n * [0.5, 0.3, 0.2][i])); for (const q of g) { if (m <= 0 || l.length >= n || q.s >= 0) break; if ([...l, ...have].some(z => same(z.set, q.set) > 0.5)) continue; l.push(q); m--; } } return l; }; // 不要挑一堆幾乎一樣的

  // ---------- 印出來 ----------
  const wide = s => [...String(s)].reduce((a, c) => a + (c.charCodeAt(0) > 255 ? 2 : 1), 0), pad = (s, n) => s + ' '.repeat(Math.max(1, n - wide(s))), lpad = (s, n) => ' '.repeat(Math.max(0, n - wide(s))) + s, pc = v => (Number.isNaN(v) ? '—' : `${Math.round(v * 100)}%`), sg = (v, d = 0) => (v >= 0 ? '+' : '') + v.toFixed(d), mmss = t => `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, '0')}`, say = c => (c ? c.split(',').map(q => { const [k, v] = q.split('='), z = byId[k]; return `${z.name} ${z.v}→${v}`; }).join('、') : '現在這組'), err = (p, n) => Math.sqrt(Math.max(0.01, p * (1 - p)) / Math.max(1, n));
  function table(z, title) {
    console.log(`\n${title}（${z.n} 場）`); if (!z.n) return; console.log(pad('列打欄', 14) + names.map(n => lpad(n.slice(0, 4), 10)).join('') + '    平均      打得贏幾個'); const nr = z.n * 2 / names.length;
    for (const a of names) { const p = role(z.P, a), w = names.filter(b => b !== a && z.P[a][b] > 0.5).length; console.log(pad(a, 14) + names.map(b => lpad(a === b ? '·' : pc(z.P[a][b]), 10)).join('') + lpad(`${pc(p)} ±${Math.round(100 * err(p, nr))}`, 12) + lpad(w, 8) + (p < 0.35 || p > 0.65 ? '  ← 超出 35～65%' : '') + (w < 2 ? '  ← 不到兩個' : '')); }
    console.log('B2 ' + WAYS.map(w => { const p = dir(z.P, w); return `${w[0]} ${pc(p)}${p < 0.5 ? '✗' : ''}`; }).join('　')); const s = score(z); console.log(`B4 得手後守住優勢 ${z.keep[0] ? `${pc(z.keep[1] / z.keep[0])}（${z.keep[0]} 次）` : '—'}　B5 平均 ${mmss(z.len)}，5～11 分鐘內 ${pc(1 - z.out)}（太短 ${pc(z.short)}）　會想的人贏普通電腦 ${pc(z.pick)}${z.pn ? ` ±${Math.round(100 * err(z.pick, z.pn))}（${z.pn} 場）` : ''}`); console.log(`歪的程度（越低越好）${s.all.toFixed(2)}＝ B1 ${s.B1.toFixed(2)}×2 ＋ B2 ${s.B2.toFixed(2)}×2 ＋ B5 ${s.B5.toFixed(2)}×½ ＋ 對電腦 ${s.B6.toFixed(2)}×½`);
  }
  const rounds = L => { const m = new Map(); for (const r of L) { const k = r.m + (r.m === 'r' ? Math.floor((r.s % 1e6) / 64) : Math.floor((r.s % 1e6 - 5e5) / 31)); if (!m.has(k)) m.set(k, []); m.get(k).push(r); } return [...m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(e => e[1]); };
  const rng = s => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  function boot(A, B, n = 400) { // 兩組用同樣的種子：整輪整輪重抽，看分數差的誤差。回傳 [差, 誤差, 變好的機會]
    const a = rounds(A), b = rounds(B), r = rng(7), f = l => score(stat(l)).all, d0 = f(B) - f(A), R1 = a.map((x, i) => i).filter(i => a[i][0].m === 'r'), P1 = a.map((x, i) => i).filter(i => a[i][0].m === 'p'), d = []; if (a.length !== b.length || R1.length < 4) return [d0, NaN, NaN];
    for (let k = 0; k < n; k++) { const ix = [R1, P1].flatMap(l => l.map(() => l[Math.floor(r() * l.length)])); d.push(f(ix.flatMap(i => b[i])) - f(ix.flatMap(i => a[i]))); } const m = avg(d); return [d0, Math.sqrt(avg(d.map(x => sq(x - m)))), d.filter(x => x < 0).length / n];
  }
  function noise(L, pairsOf) { // 同一組數字換種子，誤差多大；同種子前後配對有沒有幫助
    const R = rounds(L.filter(r => r.m === 'r')).filter(l => l.length === pairs.length * 2); if (R.length < 4) return; const sd = avg(names.map(a => { const v = R.map(l => role(stat(l).P, a)), m = avg(v); return v.reduce((s, x) => s + sq(x - m), 0) / (v.length - 1); })), one = Math.sqrt(sd), f = n => Math.round(100 * one / Math.sqrt(n));
    console.log(`\n誤差：同一組數字換種子，一輪（42 場，每種打法 12 場）每種打法的勝率會跳 ±${f(1)}%；4 輪 ±${f(4)}%、10 輪 ±${f(10)}%、20 輪 ±${f(20)}%。`); const need = d => Math.ceil(2 * sd * sq(2 / d)); console.log(`要看得出一種打法差 10%，前後各要 ${need(0.1)} 輪（${need(0.1) * 42} 場）；差 5% 要 ${need(0.05)} 輪（${need(0.05) * 42} 場）。`);
    const y = pairsOf.flatMap(([A, B]) => A.map((r, i) => [r, B[i]]).filter(([r, q]) => r && q && r.m === 'r').map(([r, q]) => [win(r, r.a), win(q, r.a), avg(L.filter(z => z.m === 'r' && ((z.a === r.a && z.b === r.b) || (z.a === r.b && z.b === r.a))).map(z => win(z, r.a)))])); if (y.length > 80) { const c = avg(y.map(q => (q[0] - q[2]) * (q[1] - q[2]))), v = Math.sqrt(avg(y.map(q => sq(q[0] - q[2]))) * avg(y.map(q => sq(q[1] - q[2])))); const k = c / v; console.log(`同種子前後配對：兩邊結果的相關 ${k.toFixed(2)}（${y.length} 對），誤差只少 ${Math.round(100 * (1 - Math.sqrt(1 - Math.max(0, k))))}%。${k < 0.2 ? '數字一動，後面整場就走不一樣了，所以主要還是靠場數。' : ''}`); }
  }
  function effects(M, n) {
    console.log(`\n每個數字的影響（從最低調到最高，差多少；*＝超過兩倍誤差；${n} 場）`); console.log(pad('數字', 30) + lpad('範圍（現在）', 20) + names.map(q => lpad(q.slice(0, 4), 10)).join('') + lpad('時間', 9) + lpad('對電腦', 9) + lpad('分數最多少', 12)); const s0 = score(M.pred({})).all;
    M.F.map((q, k) => { const e = M.eff(k), b = [q.lo, q.hi].map(v => [score(M.pred({ [q.id]: v })).all - s0, v]).sort((x, y) => x[0] - y[0])[0]; return { q, e, b }; }).sort((x, y) => x.b[0] - y.b[0]).forEach(({ q, e, b }) => { const f = ([v, s], u = 100, d = 0) => sg(v * u, d) + (Math.abs(v) > 2 * s ? '*' : ' '); console.log(pad(`${q.name} ${q.id}`, 30) + lpad(`${q.lo}～${q.hi}（${q.v}）`, 20) + e.role.map(v => lpad(f(v), 10)).join('') + lpad(f(e.len, 1) + '秒', 9) + lpad(f(e.pick), 9) + lpad(`${sg(b[0], 2)}（${b[1]}）`, 12)); });
    const e = M.eff(0); console.log(`（勝率誤差約 ±${Math.round(100 * avg(e.role.map(v => v[1])))}、時間 ±${Math.round(e.len[1])} 秒、對電腦 ±${Math.round(100 * e.pick[1])}）`);
  }
  function limit(M) { // 就算全部數字一起調到模型認為最好的，還有哪些是歪的？那些要改規則、牌或副官，不是調數字
    const set = {}; let s = score(M.pred(set)).all; for (let n = 0; n < 4; n++) for (const q of M.F) for (const v of [q.lo, q.v, q.hi]) { const t = { ...set, [q.id]: v }; if (v === q.v) delete t[q.id]; const y = score(M.pred(t)).all; if (y < s - 1e-6) { s = y; if (v === q.v) delete set[q.id]; else set[q.id] = v; } }
    const a = M.pred({}), b = M.pred(set), bad = [...names.map(n => [n, role(a.P, n), role(b.P, n), 0.35, 0.65]), ...WAYS.map(w => [w[0], dir(a.P, w), dir(b.P, w), 0.5, 1])].filter(q => q[1] < q[3] || q[1] > q[4]); console.log(`\n全部 ${M.F.length} 個數字一起調到最好（模型推的，沒真的打；動 ${Object.keys(set).length} 個），現在歪的會變成：`); for (const [n, x, y, lo, hi] of bad) console.log(`  ${pad(n, 18)}${pc(x)} → ${pc(y)}　${y < lo || y > hi ? '✗ 調數字不夠，要改打法、牌或副官' : '調得過來'}`); console.log(`  時間太短或太長 ${pc(a.out)} → ${pc(b.out)}`);
  }
  function compare(c, bank, n, pn) { // 前後各打一樣的場次；一輪一輪排，停在半路也有得比
    const set = parse(c), A = [], B = [], J = []; for (let i = 0; i < Math.max(n, pn); i++) { const [x, y] = [{}, set].map(q => [...(i < n ? roles(q, bank, i, i + 1) : []), ...(i < pn ? normal(q, bank, i, i + 1) : [])]); A.push(...x); B.push(...y); J.push(...x, ...y); }
    return { J, get: () => { const k = A.map((_, i) => i).filter(i => done.has(idOf(A[i])) && done.has(idOf(B[i]))); return [A, B].map(l => k.map(i => done.get(idOf(l[i])))); } }; }
  const verdict = (a, b) => { const [d, e, p] = boot(a, b), x = score(stat(a)), y = score(stat(b)); console.log(`\n前後：歪的程度 ${x.all.toFixed(2)} → ${y.all.toFixed(2)}（差 ${sg(d, 2)} ±${e.toFixed(2)}，變好的機會 ${pc(p)}）。${Number.isNaN(p) ? '場數太少，還看不出來。' : p > 0.95 ? '看得出真的變好。' : p > 0.8 ? '可能有變好，還不能確定：用 VS=2 換一批種子再驗一次。' : p < 0.15 ? '變差了，不要用。' : '看不出差別，不值得改。'}`); return p; };

  // ---------- 整條流程 ----------
  const S = n => Math.max(1, Math.round(n * SIZE)), PLAN = { base: S(12), basePick: S(16), scan: S(1200), scanPick: S(240), race: [[5, S(2), S(2)], [2, S(5), S(4)]], fresh: 1, verify: S(20), verifyPick: S(20) }; /* race：留幾組、打幾輪、對電腦幾輪 */
  function scanJobs() { const l = []; for (let i = 0; i < PLAN.scan + PLAN.scanPick; i++) { const k = i - PLAN.scan, r = rng(k < 0 ? 77001 + i : 990001 + k), set = {}; for (const q of free) { const u = r(), v = u < 1 / 3 ? q.lo : u < 2 / 3 ? q.hi : q.v; if (v !== q.v) set[q.id] = v; } const [a, b] = pairs[Math.floor(i / 2) % pairs.length], s = BANK.scan + Math.floor(i / 2); l.push(k < 0 ? { m: 'r', c: key(set), a: i % 2 ? b : a, b: i % 2 ? a : b, s } : { m: 'p', c: key(set), a: 'normal', b: styles[k % styles.length], s: BANK.scan + 5e5 + k }); } return l; }
  async function auto(only) { // 每一步都從紀錄推得出來，所以停在哪裡都能接著跑
    const step = async (n, jobs) => { const ok = only ? jobs.every(j => done.has(idOf(j))) : await play(jobs), k = got(jobs).length; console.log(`${ok ? '✓' : '…'} ${n} ${k}/${jobs.length} 場`); return ok; }, res = { ok: false };
    const J1 = [...roles({}, 'base', 0, PLAN.base), ...normal({}, 'base', 0, PLAN.basePick)], J2 = scanJobs(); res.J1 = J1; let ok = await step('1 量現在這組', J1); if (!ok) return res; ok = await step('2 隨機動很多個數字', J2); let L = [...got(J1), ...got(J2)]; res.n2 = L.length; if (got(J2).length > 300) res.M = model(L); if (!ok) return res;
    const jobsOf = (set, n, pn) => [...roles(set, 'race', 0, n), ...normal(set, 'race', 0, pn)], seen = new Map(); let list = choose(ideas(res.M), PLAN.race[0][0]); res.race = []; const base = []; res.pairs = [];
    for (const [i, [keep, n, pn]] of PLAN.race.entries()) { if (i) { const M = model([...L, ...[...seen.values()].flatMap(v => got(v)), ...got(base)]); res.M = M; const rank = [...seen.values()].map(v => v.set0).map(set => ({ set, s: score(M.blend(set, got(seen.get(key(set))))).all + COST * Object.keys(set).length })).sort((a, b) => a.s - b.s); list = rank.slice(0, keep); if (i === 1) list.push(...choose(ideas(M), PLAN.fresh, rank)); } /* 第一輪打完重算一次，多補幾組新的 */
      const Jb = jobsOf({}, n, pn), J = [...Jb, ...list.flatMap(q => jobsOf(q.set, n, pn))]; if (!(await step(`3 第 ${i + 1} 輪淘汰（${list.length} 組，各 ${n} 輪）`, J))) return res; base.length = 0; base.push(...Jb); for (const q of list) { const v = jobsOf(q.set, n, pn); v.set0 = q.set; seen.set(key(q.set), v); } }
    const all = [...L, ...[...seen.values()].flatMap(v => got(v)), ...got(base)], M = (res.M = model(all)), sb = score(M.blend({}, got(base))).all; res.pairs = [...seen.values()].map(v => [v.map(j => done.get(idOf({ ...j, c: '' }))), v.map(j => done.get(idOf(j)))]); res.race = [...seen.entries()].map(([c, v]) => ({ c, n: got(v).filter(r => r.m === 'r').length, own: score(stat(got(v))).all - score(stat(got(v.map(j => ({ ...j, c: '' }))))).all, mix: score(M.blend(v.set0, got(v))).all - sb + COST * Object.keys(v.set0).length })).sort((a, b) => a.mix - b.mix);
    const best = res.race.filter(q => q.n >= PLAN.race.at(-1)[1] * pairs.length * 2)[0]; if (!best) { res.ok = true; return res; } res.best = best.c; const v = compare(best.c, 'verify', PLAN.verify, PLAN.verifyPick); ok = await step('4 用沒看過的種子驗證', v.J); [v.a, v.b] = v.get(); if (v.a.length > 100) res.v = v; res.ok = ok; return res;
  }
  function report(r) {
    const L1 = got(r.J1); if (L1.length < r.J1.length) return; table(stat(L1), '現在這組數字'); noise(L1, r.pairs || []); if (r.M) { effects(r.M, r.n2); limit(r.M); } if (r.race && r.race.length) { console.log('\n試過的組合（比現在的分數差多少，越負越好）'); console.log(lpad('自己打的', 10) + lpad('加上模型', 10) + lpad('場數', 7) + '  改什麼'); for (const q of r.race) console.log(lpad(sg(q.own, 2), 10) + lpad(sg(q.mix, 2), 10) + lpad(q.n, 7) + `  ${say(q.c)}　〔${q.c}〕`); }
    if (r.v) { table(stat(r.v.a), '驗證種子・改之前'); table(stat(r.v.b), '驗證種子・改之後'); const p = verdict(r.v.a, r.v.b); if (!r.ok) return console.log(`（驗證還沒打完，先別下結論）正在驗的是：${say(r.best)}　〔${r.best}〕`); console.log(`${p > 0.95 ? '建議改' : '這組還不建議改'}：${say(r.best)}　〔${r.best}〕`); const set = parse(r.best), all = score(r.M.pred(set)).all; for (const [id, v] of Object.entries(set)) { const o = { ...set }; delete o[id]; const d = score(r.M.pred(o)).all - all; console.log(`   ${Array.isArray(byId[id].at) ? byId[id].at.join('、') : byId[id].at.card}：${byId[id].v} → ${v}（模型估：不改這個會少賺 ${d.toFixed(2)} 分${d < 0.12 ? '，可能只是搭便車，先不改也行' : ''}）`); } } else if (r.ok) console.log('\n沒有找到比現在好的組合。');
  }
  const bye = ok => { const s = speed[1] / 1000; console.log(`\n這次打了 ${speed[0]} 場${s > 1 ? `（每秒 ${(speed[0] / s).toFixed(1)} 場）` : ''}，紀錄在 ${file}（共 ${done.size} 場）。${ok ? '' : '還沒跑完：再打同一行就接著跑。'}`); process.exit(0); };
  const [cmd, a1, a2] = process.argv.slice(2);
  (async () => {
    if (cmd === 'list') { let g = ''; for (const q of KNOBS) { if (q.group !== g) console.log(`【${(g = q.group)}】`); console.log('  ' + pad(q.id, 12) + pad(q.name, 28) + pad(`現在 ${q.v}`, 14) + (q.lock ? `鎖住：${q.lock}` : `${q.lo}～${q.hi}`)); } return; }
    if (cmd === 'base') { const n = +(a1 || 6), J = [...roles({}, 'base', 0, n), ...normal({}, 'base', 0, n)], ok = await play(J), L = got(J); table(stat(L), '現在這組數字'); noise(L, []); return bye(ok); }
    if (cmd === 'try' || cmd === 'verify') { const n = +(a2 || (cmd === 'try' ? 6 : PLAN.verify)), c = key(parse(a1)), v = compare(c, cmd === 'try' ? 'race' : 'verify', n, n), ok = await play(v.J), [a, b] = v.get(); if (!a.length) return bye(false); table(stat(a), '改之前'); table(stat(b), `改之後：${say(c)}`); verdict(a, b); return bye(ok); }
    if (cmd === 'selftest') { // 假造一批，看算不算得回真的影響
      const L = scanJobs().map(j => ({ ...j, ...fake(j) })), M = model(L), e = id => M.eff(M.F.findIndex(q => q.id === id)), rest = M.F.filter(q => !['wrk', 'tur.hit'].includes(q.id)).flatMap(q => e(q.id).role); return console.log(JSON.stringify({ n: L.length, real: 2 * TRUE.win, win: e('wrk').role[0], realLen: 2 * TRUE.len, len: e('art.cost').len, wrong: rest.filter(v => Math.abs(v[0]) > 2 * v[1]).length / rest.length }));
    }
    if (cmd && cmd !== 'report') throw Error(`沒有「${cmd}」這個用法，看檔案開頭的說明`);
    const r = await auto(cmd === 'report'); report(r); bye(r.ok);
  })().catch(e => { stop(); console.error(e.message.startsWith('看不懂') || e.message.startsWith('沒有「') ? e.message : e.stack); process.exit(1); });
}
