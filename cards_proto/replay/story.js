// 時間軸上的大事：新牌出手、煙火炸開、房子被扛走……從遊戲自己的訊息（g.log）和牌的紀錄抓，改成旁觀者看得懂的一句話。
// 每一件：{ k 種類, c 哪張牌, o 哪一邊, t 第幾秒, x, y, s 一句話, v 鏡頭多想看（1–9） }
const S = ['藍方', '紅方'], ME = [ // [訊息長怎樣, 哪張牌, 誰做的（0 收到訊息的人、1 對面）, 說成什麼, 鏡頭多想看, 種類]
  [/^大哥來了/, 'bigbro', 0, (a) => `${a}請大哥來了`, 5], [/^大哥坐下了/, 'bigbro', 0, (a) => `${a}欠太久沒還，大哥坐下不打了`, 5],
  [/^他的兵飛過來了/, 'bungee', 1, (a) => `${a}用橡皮繩把兵彈過去，10 秒後會彈回來`, 6],
  [/^打開了：(\d+) 號/, 'chest', 0, (a, b, m) => `${a}打開箱子，跳出 ${m[1]} 號大布熊`, 6], [/^箱子被打開了/, 'chest', 0, (a) => `${a}的箱子被打破了`, 5],
  [/^他撒錢，(\d+) 個/, 'coins', 1, (a, b, m) => `${a}撒錢，${m[1]} 個${b}的兵蹲下去撿`, 5],
  [/^叮咚！(\d+) 個/, 'doorbell', 0, (a, b, m) => `${a}按門鈴，${m[1]} 個${b}的人跑去看`, 4], [/^沒人來/, 'doorbell', 0, (a) => `${a}按門鈴，沒人理他`, 3],
  [/^單挑：你的(.+)對他的(.+)$/, 'duel', 0, (a, b, m) => `單挑：${a}的${m[1]}對${b}的${m[2]}`, 5], [/^單挑贏了/, 'duel', 0, (a, b) => `${a}單挑贏了，${b}往後退`, 4],
  [/^煙火三秒後/, 'firework', 0, (a) => `${a}放了一車煙火，推到誰家就炸誰家`, 4], [/^煙火往我們家來了，派 (\d+)/, 'firework', 0, (a, b, m) => `${a}派 ${m[1]} 個人把煙火推回去`, 4], [/^煙火燒完/, 'firework', 0, () => '煙火燒完了，誰都沒炸到', 2, 'fizz'], [/^煙火在他家炸開了/, 'firework', 0, (a, b) => `煙火在${b}家炸開`, 8, 'boom'],
  [/^他要把(.+)搬走/, 'moveout', 1, (a, b, m) => `${a}派人去搬${b}的${m[1]}`, 3], [/^(.+)被他扛走了/, 'moveout', 1, (a, b, m) => `${a}把${b}的${m[1]}扛走了`, 6, 'lift'], [/^(.+)(到家了|放在這裡)，現在是你的/, 'moveout', 0, (a, b, m) => `${m[1]}變成${a}的了`, 5], [/^(.+)搶回來了/, 'moveout', 0, (a, b, m) => `${a}把${m[1]}搶回來了`, 5],
  [/^他滾了一顆大球/, 'snowball', 1, (a) => `${a}滾出一顆大球`, 5], [/^大球撞上他的(.+)$/, 'snowball', 0, (a, b, m) => `大球撞上${b}的${m[1]}`, 6],
  [/^老塔長到最高了/, 'oldtower', 0, (a) => `${a}的老塔長到最高了`, 3],
], PLAY = { c_boulder: ['hot', () => '丟出大石頭，擋住路', 5], c_refund: ['hot', () => '退貨：把剛搬回來的東西丟回去砸人', 6], c_temps: ['', n => `叫來 ${(/×(\d+)/.exec(n) || [0, 6])[1]} 個臨時工`, 3], c_strongman: ['', () => '練出大力士', 2], c_oldtower: ['', () => '蓋老塔，會自己長高', 2], c_chest: ['', () => '放下壓箱寶，花錢它就變大', 3] };
module.exports = function story(g, A) {
  const out = [], seen = [0, 0], threw = new WeakSet(), used = new Set(); let at = 0, tossed = [0, 0]; const add = e => { const p = out.filter(q => q.s === e.s).pop(); if (p && e.t - p.t < 8) return; out.push({ ...e, t: Math.round(e.t * 10) / 10, x: Math.round(e.x), y: Math.round(e.y) }); }, tail = (id, o) => { const L = ((g.dk.by[id] || {}).L || []).filter(q => q.o === undefined || q.o === o), q = L[L.length - 1]; return q && q.x != null ? q : null; };
  return { out, used, step() {
    for (; at < g.log.length; at++) { const l = g.log[at]; for (const [re, c, w, say, v, k] of ME) { const m = re.exec(l.s); if (!m) continue; const o = w ? 1 - l.o : l.o; if (c === 'moveout' && !v) break; add({ k: k || 'card', c, o: k === 'fizz' ? -1 : o, t: g.t, x: l.x ?? 1080, y: l.y ?? 660, s: say(S[o], S[1 - o], m), v }); break; } }
    for (const o of [0, 1]) for (const L = A[o].X.log; seen[o] < L.length; seen[o]++) { const l = L[seen[o]], q = PLAY[l.id]; if (/^c_/.test(l.id) && l.id !== 'c_open') used.add(l.id.slice(2)); if (!q || (q[0] && l.kind !== q[0])) continue; const id = l.id.slice(2), b = g.blds.filter(z => z.k === id && z.o === o).pop(), p = tail(id, o) || (id === 'temps' && g.dk.by.temps && g.dk.by.temps.pop) || b || g.p[o].home; add({ k: 'card', c: id, o, t: g.t, x: p.x, y: p.y, s: S[o] + q[1](l.name), v: q[2] }); }
    for (const u of g.units) if (u.k === 'strongman' && u.throwT > 0 && !threw.has(u)) { threw.add(u); if (tossed[u.o]++ < 2) add({ k: 'card', c: 'strongman', o: u.o, t: g.t, x: u.x, y: u.y, s: `${S[u.o]}的大力士把敵人抓起來丟`, v: 5 }); }
  } };
};
