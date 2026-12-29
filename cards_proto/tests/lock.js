// 行為鎖：固定種子打完整的對局（三族、照推薦／亂按／不按、特別牌組），一路把場上、錢、手牌、上排、命令算成指紋。
// 搬移、排版、拆檔之後只要差一點就會失敗，印出是哪一場、幾秒、哪一類先不同。只給「行為不變」的整理用；本來就要改行為的，改完重存一份。
//   node lock.js [第幾份/共幾份]              跟 lock_ref.txt 比
//   node lock.js 存                           重新產生參考檔（DIR=別版/cards_proto 可以用別的版本產生）
//   node lock.js 比 <別版/cards_proto> [份]   兩版同時打、不用參考檔，印出精確到哪一格、哪個欄位、兩邊的值
//   ONLY=3 只跑第 3 場；NW=幾件並行（預設 6）
// 跟別支的分工：same.js 只看《晶礦戰線》（sim＋ai）；decksame.js 只看電腦對電腦、不開新牌、關掉看一步、舊三族；這支看現在真的在玩的樣子。
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { fork } = require('child_process'), REF = path.join(__dirname, 'lock_ref.txt'), HZ = 30, SEC = 660;
const RC = ['eat', 'raise', 'stack'], ST = ['macro', 'rush', 'raid', 'tech', 'wall'], DF = ['normal', 'easy', 'hard'], PLAY = ['推薦', '亂按', '不按'];
// 27 場＝玩法 3 × 我的種族 3 × 對手種族 3，用預設的牌；9 場＝隨便帶 8 張牌（現在三族帶得到的特別牌都有上場；另外八張 K.lend 沒開放，跑不到）；3 場＝不選種族
const JOBS = []; PLAY.forEach((how, a) => RC.forEach((r, b) => RC.forEach((e, c) => JOBS.push({ how, race: [r, e], st: (a + b * 2 + c * 3) % 5, df: DF[(a + b + c) % 3] }))));
for (let i = 0; i < 9; i++) JOBS.push({ how: PLAY[i % 2], race: [RC[i % 3], RC[(i + 1 + (i > 4)) % 3]], st: i % 5, df: DF[i % 2], bag: i }); for (let i = 0; i < 3; i++) JOBS.push({ how: PLAY[i], race: null, st: i, df: 'normal' });
JOBS.forEach((j, i) => { j.i = i; j.seed = 15000 + i * 37; j.name = `第 ${i} 場（${j.how}，${j.race ? j.race.join('對') : '不選種族'}${j.bag != null ? '，隨便帶牌' : ''}，${j.df}）`; });

const load = dir => { const q = f => require(path.resolve(dir, f)), K = q('cards.js'), R = require('./load.js').mapOK(q('../rts_proto/sim.js')); q('deck/index.js'); return { K, R, PL: q('plan.js'), PK: q('pick.js'), F: q('foe.js') }; };
// 把一個東西變成可以比的字：兵和建築只留編號，函式不看，最多往下看幾層
const SKIP = new Set(['seen', 'hist', 'g', 'G', 'P', 'X']); function dump(v, n = 5) {
  if (v === null || v === undefined) return null; const t = typeof v; if (t === 'function') return undefined; if (t !== 'object') return t === 'number' && !Number.isFinite(v) ? String(v) : v; if (v.id && v.born !== undefined || (v.id && v.cx !== undefined && v.k)) return '#' + v.id; if (n <= 0) return '…'; if (ArrayBuffer.isView(v)) return v.length;
  if (v instanceof Map) return [...v].map(e => dump(e, n)); if (v instanceof Set || Array.isArray(v)) return [...v].map(e => dump(e, n - 1) ?? null); const o = {}; for (const k of Object.keys(v).sort()) if (!SKIP.has(k)) { const z = dump(v[k], n - 1); if (z !== undefined && z !== null) o[k] = z; } return o;
}
const say = (q, k) => { const v = q[k]; try { return typeof v === 'function' ? v.call(q) : v; } catch (e) { return '壞了 ' + e.message; } }, face = q => q && { id: q.id, kind: q.kind, art: q.art, name: q.name, line: dump(say(q, 'line'), 2), cost: q.cost ? q.cost() : null, v: q.v, sz: q.sz, bloom: q.bloom, lay: q.lay, dim: dump(q.dim, 1), t0: q.t0, slot: q.slot };
// 每一類：名字、怎麼拿。前面的是場上和玩家看得到的；「內部」三類只有整理時才有意義（場上一樣、只有內部不同時會特別講）
const SEE = {
  時鐘和亂數: w => [w.g.t, w.g.over, w.n, w.last], 我的兵: w => men(w, 0), 他的兵: w => men(w, 1), 我的命令: w => ords(w, 0), 他的命令: w => ords(w, 1),
  建築: w => w.g.blds.map(b => [b.id, b.o, b.k, b.x, b.y, b.hp, b.up, b.dead, b.qt, (b.q || []).map(q => [q.k, q.n, q.tag, dump(q.to, 1)])]), 錢和種族: w => w.g.p.map(p => dump(p, 4)),
  我的手牌: w => hand(w.X[0]), 他的手牌: w => hand(w.X[1]), 我的上排: w => [w.X[0].hot.map(face), dump(w.X[0].scene, 3), dump(w.X[0].scenes, 3)], 他的上排: w => [w.X[1].hot.map(face), dump(w.X[1].scene, 3), dump(w.X[1].scenes, 3)], 副官說的話: w => [w.P.map(p => p.info), w.news], 場上其他: w => [w.g.shots && w.g.shots.length, dump(w.g.packs, 3), dump(w.g.junk, 3), w.g.sites.map(s => s.ore.map(q => q.left))],
  內部計畫: w => w.P.map(p => [p.stance, dump(p.plans, 5), dump(p.known, 2)]), 內部隊伍: w => w.P.map(p => dump(p.G, 4)), 內部選牌: w => w.X.map(x => [x.mood, x.left, x.n, x.n2, x.sos, dump(x.t9, 3), dump(x.log, 3)]) };
const men = (w, o) => w.g.units.filter(u => u.o === o).map(u => [u.id, u.k, u.x, u.y, u.hp, u.dead, u.hide, u.air, u.cd]), ords = (w, o) => w.g.units.filter(u => u.o === o).map(u => [u.id, u.sq, dump(u.ord, 2), dump(u.tgt, 1), dump(u.task, 2)]), hand = X => [X.trio && X.trio.map(face), X.want && X.want.name, X.aim && [X.aim.id, dump(X.aim.list, 3)], X.msg, X.open, X.first, X.dealT, X.pit && X.pit.name];
const LAB = Object.keys(SEE);
function world(M, j) {
  const { K, R, PL, PK, F } = M, bag = z => { const all = R.D.deck.list, king = c => c.type === 'king', out = [], n0 = j.bag * 2 + z; for (let i = 0; i < 4; i++) { const c = all[(n0 * 4 + i) % all.length]; if (!(king(c) && out.some(id => king(R.D.deck.all[id])))) out.push(c.id); } return [...out, ...Object.keys(K.ops)].slice(0, K.kitN); };
  const g = R.make(j.seed, 'normal', j.race || undefined, j.race ? { decks: j.bag != null ? [bag(0), bag(1)] : j.race.map(r => (K.kits[r] || K.race.kit9).slice()) } : undefined), w = { g, n: 0, last: 0, news: [] }, r0 = g.rand; g.rand = () => { w.n++; return (w.last = r0()); };
  const P = PL.make(g, 0), E = PL.make(g, 1); let bot = null, me = null, X; if (j.how === '推薦') { P.me = true; me = F.make(g, P, { diff: 'normal', style: ST[(j.st + 1) % 5] }); X = me.X; } else { X = PK.make(g, P); } bot = F.make(g, E, { diff: j.df, style: ST[j.st] }); P.me = true; w.P = [P, E]; w.X = [X, bot.X];
  let r = j.seed * 7919 + 1, next = 1.5; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647, pt = () => ({ x: Math.round(rnd() * R.W), y: Math.round(rnd() * R.H) });
  const call = (o, k, ...a) => (o[k] ? o[k](...a) : null); /* 開礦鈕、拉回這些，之後的版本可能拿掉（P13），沒有就算了 */
  const poke = () => { const d = rnd(), i = Math.floor(rnd() * 3); // 亂按：真人按得到的都按
    if (d < 0.3) { const L = [0, 1, 2].filter(k => X.hot[k] && g.t - X.hot[k].t0 > 0.3); if (L.length) X.hit(L[i % L.length]); } else if (d < 0.36) call(X, 'askMine'); else if (d < 0.4) call(P, 'pull', rnd() < 0.5 ? 'atk' : 'har'); else if (d < 0.42) call(P, 'regroup', pt()); else if (d < 0.44) call(P, 'again'); else if (d < 0.5 && g.deck) R.D.deck.cast(g, P, X, pt()); else if (d < 0.6 && j.race) X.choose(20 + Math.floor(rnd() * 9)); else if (d < 0.66 && X.aim) X.choose(pt()); else if (X.trio || X.aim) X.choose(rnd() < 0.06 ? -1 : i); };
  // 一格的順序跟 replay.js 一樣
  w.step = () => { if (j.how === '亂按' && g.t >= next) { next = g.t + 0.4 + rnd() * 1.4; poke(); } if (me) me.think(1 / HZ); bot.think(1 / HZ); P.tick(1 / HZ); E.tick(1 / HZ); for (const p of w.P) { for (const n of p.news) w.news.push([p.o, n.k, n.s, n.x, n.y]); p.news = []; } R.step(g, 1 / HZ); if (!me) X.tick(1 / HZ); };
  return w;
}
const EACH = 10, OUT = 90; // 每 10 格看一次（1/3 秒），每 90 格（3 秒）寫一組指紋；看到的全部滾進同一個指紋，中間閃過去的也抓得到
function run(M, j) { const w = world(M, j), H = LAB.map(() => crypto.createHash('md5')), out = []; for (let i = 1; !w.g.over && i <= SEC * HZ; i++) { w.step(); if (i % EACH === 0 || w.g.over) { LAB.forEach((k, n) => H[n].update(JSON.stringify(SEE[k](w)))); w.news.length = 0; } if (i % OUT === 0 || w.g.over) out.push(H.map(h => h.copy().digest('base64').slice(0, 3)).join('')); } return { w, line: `${j.i} ${w.g.over || '時間到'} ${w.g.t.toFixed(2)} ${out.join('')}` }; }
const first = (now, ref) => { const [a, b] = [now, ref].map(l => l.split(' ')), W = LAB.length * 3; for (let i = 0; i < Math.max(a[3].length, b[3].length); i += W) { const L = LAB.filter((_, n) => a[3].substr(i + n * 3, 3) !== b[3].substr(i + n * 3, 3)); if (L.length) return { t: (i / W + 1) * OUT / HZ, L }; } return { t: +a[2], L: ['結局 ' + a[1] + '／' + b[1]] }; };
const tell = (j, t, L) => `${j.name}：第 ${(+t).toFixed(2)} 秒開始不同：${L.join('、')}${L.every(k => k.startsWith('內部')) ? '（場上和牌都一樣，只有內部記號不同）' : ''}`;
const where = (a, b, p = '') => { if (a && b && typeof a === 'object' && typeof b === 'object') { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const z = where(a[k], b[k], p + '.' + k); if (z) return z; } return null; } return a === b ? null : `${p}　${JSON.stringify(b)} → ${JSON.stringify(a)}`; };
function pair(A, B, j) { const a = world(A, j), b = world(B, j), see = w => LAB.map(k => JSON.stringify(SEE[k](w))); for (let i = 1; !a.g.over && i <= SEC * HZ; i++) { a.step(); b.step(); if (i % EACH && !a.g.over && a.n === b.n && a.last === b.last) continue; const x = see(a), y = see(b), L = LAB.filter((_, n) => x[n] !== y[n]); if (L.length) return tell(j, a.g.t, L) + L.slice(0, 3).map(k => { const n = LAB.indexOf(k); return `\n     ${k}${where(JSON.parse(x[n]), JSON.parse(y[n]))}（舊 → 新）`; }).join(''); a.news.length = b.news.length = 0; } return null; }

const DIR = path.resolve(process.env.DIR || path.join(__dirname, '..')), argv = process.argv.slice(2), mode = ['存', '比'].includes(argv[0]) ? argv.shift() : '', BASE = mode === '比' ? argv.shift() : '', [pa, pn] = (argv[0] || '1/1').split('/').map(Number);
if (process.send) { const A = load(DIR), B = BASE && load(BASE); process.on('message', i => { if (i === null) return process.exit(0); const t = Date.now(), j = JOBS[i]; let m; try { if (B) m = { i, s: pair(A, B, j) }; else m = { i, line: run(A, j).line }; } catch (e) { m = { i, err: String(e.stack).split('\n').slice(0, 4).join(' ← ') }; } process.send({ ...m, ms: Date.now() - t }); }); }
else { const T = Date.now(), Q = JOBS.filter(j => (process.env.ONLY ? j.i === +process.env.ONLY : j.i % pn === pa - 1)).map(j => j.i), n0 = Q.length, got = {}, bad = [], ref = !mode && Object.fromEntries(fs.readFileSync(REF, 'utf8').trim().split('\n').map(l => [+l.split(' ')[0], l])); let live = 0;
  const end = () => { if (mode === '存') { fs.writeFileSync(process.env.REF || REF, JOBS.filter(j => got[j.i]).map(j => got[j.i]).join('\n') + '\n'); console.log('存好了'); } console.log(`${bad.length ? '✗ 沒過' : '✓ 過'}　行為鎖 ${n0 - bad.length}/${n0} 場一樣，花 ${((Date.now() - T) / 1000).toFixed(0)} 秒`); for (const s of bad) console.log('   ✗', s); process.exitCode = bad.length ? 1 : 0; };
  for (let k = 0; k < Math.min(+process.env.NW || 6, n0); k++) { live++; const c = fork(__filename, process.argv.slice(2), { env: process.env }), go = () => c.send(Q.length ? Q.shift() : null); c.on('message', m => { const j = JOBS[m.i]; if (process.env.V) console.log(m.i, m.ms, 'ms', (m.line || '').split(' ').slice(1, 3).join(' ')); if (m.err) bad.push(j.name + '：程式壞了 ' + m.err); else if (mode === '比') { if (m.s) bad.push(m.s); } else { got[m.i] = m.line; if (ref && ref[m.i] !== m.line) { const f = ref[m.i] ? first(m.line, ref[m.i]) : { t: 0, L: ['參考檔裡沒有這一場'] }; bad.push(tell(j, f.t, f.L)); } } go(); }); c.on('exit', x => { if (x) bad.push(`有一件中斷了（結束碼 ${x}）`); if (!--live) end(); }); go(); } }
