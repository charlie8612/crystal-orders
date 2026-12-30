// 副官的大腦（使用者 12-30 定案：玩家不控兵，兵怎麼分、去哪、守或攻都由副官決定）。
// BOSS.think(S, W, mem) → [{ ids, job, to }]，最多四組，每隻兵都在某一組。
//   純函數：只看 S（這一邊看得到的東西，chief.js 的 brief 組出來）、W（數字，DEF 是預設值）、mem（自己的記事本，一開始給 {}）。不碰 g、不用亂數，也不用 Math.pow／exp／sin 這種每台手機算出來會差一點的（重播會對不上）。
//   job：home 守哪座、push 去打哪座、flank 跟 push 同一個目標但從另一邊進（主力開打才切入）、raid 偷工兵打不贏就跑、meet 去迎擊那群兵、wait 停在某點。to：基地 id，或 {x, y}
// 做法：列出十幾種分兵法 → 每一種用同一組公式打分（單位都是「錢」）→ 挑最高的；新的要比現在的高出一截才換。
(function (root) {
  const DEF = {
    look: 75,       // 往後看幾秒：這段時間內走得到、拆得完的才算數
    fade: 22,       // 看過的兵：過幾秒，「還在那裡」的把握剩一半（另一半算進沒看到的，不會憑空少掉）
    near: 430,      // 離基地多近算「在那裡守」
    helpK: 0.8,     // 他在別處、趕得及來救的兵，打幾折（趕不趕得及看 late）
    unAtk: 0.3,     // 沒看到的兵：幾成算正要來打我
    reach: 1250,    // 他的兵離我家多遠以內算威脅（越近越算）
    tur: 75, hq: 60, // 一座碉堡、主基地自己開槍，各抵多少錢的兵
    care: 0.9,      // 死自己一塊錢的兵，算虧多少
    kill: 0.8,      // 殺他一塊錢的兵，算賺多少
    flee: 0.45,     // 打不贏的時候，退掉之前會賠掉幾成；正在交火時轉身走也一樣賠
    touch: 260,     // 離他的兵多近算正在交火
    exp: 420, main: 700, last: 2600, wrk: 45, // 拆掉分基地、主基地、最後一座，各值多少；一隻工兵值多少
    dps: 0.2,       // 一塊錢的兵，每秒拆多少血
    walk: 1.1,      // 路上每一秒扣多少
    late: 16,       // 比別人晚到幾秒，那一場就等於沒他的份（中間照比例；進攻、救家都一樣算）
    lend: 0.7,      // 在外面、但趕得回來救家的人，打幾折
    grow: 8,        // 一座基地每秒練出多少錢的兵（困難對打量的：1 座 11、2 座 15、3 座 23）。他還沒被看到的、我走過去這段路上他又練的、他打過來這段路上我又練的，都用這個
    flank: 1.2,     // 有人從另一邊夾，正面的戰力乘多少（照夾的人佔幾成算）
    draw: 0.45,     // 主力在打的時候，他別座基地的守軍少掉幾成
    bite: 1.5,      // 一台衝車一趟大概咬幾隻工兵
    raidMin: 2, raidMax: 5, // 偷襲隊幾台
    stick: 130, stickR: 0.18, // 換主意要多賺多少才換：固定的加上現在分數的幾成
    calm: 9,        // 剛換過幾秒內，門檻加倍
    least: 4,       // 出門最少幾個人
  };
  const sq = Math.sqrt, hyp = (x, y) => sq(x * x + y * y), clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  // 打一場：我方戰力 a、對方 e。回傳贏的把握 p、我方賠多少 lose、對方賠多少 kill、打完我剩多少 rest、他剩多少 his（人多的一方損失會少很多：平方律）
  function fight(a, e, W) {
    if (a <= 0) return { p: 0, lose: 0, kill: 0, rest: 0, his: Math.max(0, e) }; if (e <= 0) return { p: 1, lose: 0, kill: 0, rest: a, his: 0 };
    const A = a * a, E = e * e, p = (A * A) / (A * A + E * E), win = a > e ? a - sq(A - E) : a, run = a * W.flee;
    return { p, lose: p * win + (1 - p) * Math.min(run, a), kill: p * e + (1 - p) * Math.min(e * 0.5, (A / e) * 0.4), rest: a > e ? sq(A - E) : 0, his: e > a ? sq(E - A) : 0 };
  }

  function think(S, W, mem) {
    W = W || DEF; mem = mem || {}; const U = S.me.filter(u => u.hp > 0); if (!U.length) { mem.plan = null; return []; }
    const price = u => (S.val[u.k] || 50) * (0.35 + 0.65 * u.hp / (u.max || u.hp)), sum = L => { let n = 0; for (const u of L) n += u.v; return n; }, mid = L => { let x = 0, y = 0; for (const u of L) { x += u.x; y += u.y; } return { x: x / L.length, y: y / L.length }; }, far = (a, b) => hyp(a.x - b.x, a.y - b.y);
    for (const u of U) u.v = price(u);
    // ---------- 局勢 ----------
    const mine = S.bases.filter(b => b.o === S.o), his = S.bases.filter(b => b.o !== S.o), hm = mine.find(b => b.main) || mine[0] || mid(U);
    let lost = 0, full = S.unseen || 0; const F = S.foe.map(e => { const v = price({ ...e, max: e.max || e.hp }), k = W.fade / (W.fade + e.age); lost += v * (1 - k); full += v; return { ...e, v: v * k }; }), dark = (S.unseen || 0) + lost, packs = []; for (const e of F.slice().sort((a, b) => b.v - a.v)) { const z = packs.find(z => far(z, e) < 240); if (z) { const v = z.v + e.v; z.x += (e.x - z.x) * e.v / v; z.y += (e.y - z.y) * e.v / v; z.v = v; z.n++; } else packs.push({ x: e.x, y: e.y, v: e.v, n: 1 }); }
    const myV = sum(U), hisN = his.length || 1, was = new Map(); for (const z of S.now) for (const i of z.ids) was.set(i, z);
    // 走過去要幾秒，問過的留著。沒有 k 的（一群兵、一座基地）當每秒走 50
    let ix = 0; for (const l of [U, S.bases, packs]) for (const z of l) z.i = ix++; const N9 = ix + 1, eta = new Map(), at = (u, t) => { let m = eta.get(t); if (!m) eta.set(t, (m = new Float64Array(N9).fill(-1))); let v = m[u.i]; if (v < 0) m[u.i] = v = S.dist(u, t) / (S.spd[u.k] || 50); return v; }, row = t => { for (const u of U) at(u, t); return eta.get(t); }; // row：每個兵去 t 各要幾秒，一整排
    // 他還藏著多少沒被看過的兵：一開始當他跟我一樣多，之後照他有幾座基地一直練，每看到新的就扣掉
    mem.hid = Math.max(0, (mem.hid ?? myV) + W.grow * hisN * (S.t - (mem.ht ?? S.t)) - Math.max(0, full - (mem.full || 0))); if (full) mem.met = 1; else if (!mem.met) mem.hid = Math.max(mem.hid, myV); /* 還沒看過他半個兵：至少跟我一樣多 */ mem.ht = S.t; mem.full = full; const un = dark + mem.hid, hq9 = his.find(b => b.main) || his[0], den = hq9 && un > 0 ? [...packs, { x: hq9.x, y: hq9.y, v: un, i: ix }] : packs; // den：沒看到的當成一群待在他主基地的兵
    // 他在 b 這裡擋得住多少：在那裡的、我 t 秒後走到時他也趕得到的、路上這段時間又練的、沒看到的、碉堡
    const crowd = (p, t) => { let n = 0; for (const z of den) { const d = far(z, p); n += z.v * (d < W.near ? 1 : W.helpK * clamp(1 - (at(z, p) - t) / W.late, 0, 1)); } return n; }, wall = (b, t) => crowd(b, t) + (b.tur || 0) * W.tur + (b.main ? W.hq : 0) + t * W.grow * hisN;
    // 他打得到我哪座、多兇：離得越近越算
    const heat = mine.map(b => { let n = 0; for (const z of packs) n += z.v * clamp((W.reach - far(z, b)) / (W.reach - W.near), 0, 1); return { b, v: n }; }), hot = heat.reduce((m, z) => (z.v > m.v ? z : m), heat[0] || { b: hm, v: 0 });
    // 這群人去 t：七成的人幾秒後到（t）、那時候真的打得到仗的有多少（v）。散在各地的不能當成一起到
    const near9 = new Map(); let mark = 0; const meets = (L, t) => { let o = near9.get(t); if (!o) near9.set(t, (o = U.slice().sort((a, b) => at(a, t) - at(b, t)))); const w9 = eta.get(t) || row(t); mark++; const all = sum(L); for (const u of L) u.g = mark; let n = 0, w = 0, v = 0; for (const u of o) if (u.g === mark) { n += u.v; w = w9[u.i]; if (n >= all * 0.7) break; } for (const u of L) v += u.v * clamp(1 - (w9[u.i] - w) / W.late, 0, 1); return { t: w, v }; }; // 照遠近排一次就好，每種分法共用
    // 側翼貼著上緣或下緣繞過去要幾秒：慢的兵繞路會晚到，等於沒夾到；衝車才繞得贏
    const bend = (u, t) => { const x = (u.x + t.x) / 2, k = y => sq((u.x - x) * (u.x - x) + (u.y - y) * (u.y - y)) + sq((t.x - x) * (t.x - x) + (t.y - y) * (t.y - y)); return Math.max(at(u, t), Math.min(k(S.H * 0.08), k(S.H * 0.92)) / (S.spd[u.k] || 50)); };
    const price9 = (b, n) => (n === 1 ? W.last : b.main ? W.main : W.exp), worth = b => price9(b, hisN) + (b.wrk || 0) * W.wrk * 0.5; // 一座基地值多少：他的、我的同一把尺
    // 我每座基地：哪幾群可能來（v 多少錢、n 幾個、t 幾秒後到）。看到的越近越算；沒看到的當成從他家出發
    const risk = mine.map(b => { const from = [], put = (p, q, c) => { if (q > 0) from.push({ z: p, v: q, n: c, t: at(p, b) }); }; for (const z of packs) { const k = clamp((W.reach - far(z, b)) / (W.reach - W.near), 0, 1); if (k) put(z, z.v * k, z.n * k); } if (hq9) put(hq9, un * W.unAtk, un * W.unAtk / 60); return { b, from, tw: (b.tur || 0) * W.tur + (b.main ? W.hq : 0), h: new Map() }; });
    const aid = (z, T) => { let h = z.h.get(T); if (!h) { z.h.set(T, (h = new Float64Array(U.length))); const w = row(z.b); for (const u of U) h[u.i] = u.v * clamp(1 - (w[u.i] - T) / W.late, 0, 1); } return h; }; // 每個兵 T 秒內趕回 z 算多少戰力：算一次，每種分法共用

    // 正在外面交火的人：這時候叫回家，轉身走會被追著打，每個人大概賠多少
    const flee9 = new Map(); for (const z of packs) { const L = U.filter(u => far(u, z) < W.touch), k = W.flee * Math.min(1, z.v / (sum(L) + 1)); for (const u of L) if (!mine.some(b => far(u, b) < W.near)) flee9.set(u, Math.max(flee9.get(u) || 0, u.v * k)); }
    // ---------- 打分 ----------
    // 一種分法 q：{ key, push:[人], to, flank:[人], raid:[人], rto, meet:[人], pack, home:[人] }
    const score = q => {
      let s = 0, drawn = 0, cut = 0; const outs = []; // outs：出門的人會待在哪
      if (q.push.length) {
        const mp = meets(q.push, q.to), t = mp.t, m = mp.v, f = q.flank.reduce((n, u) => n + u.v * clamp(1 - (bend(u, q.to) - t) / W.late, 0, 1), 0), a = m + f * (1 + (W.flank - 1) * Math.min(1, m / (f + 1))) * (f ? 1 : 0); const e = wall(q.to, t) + Math.min((q.to.hp || 1200) / (a * W.dps + 1), W.look) * W.grow * hisN; /* 拆房子要多久，他就多練多久 */
        const r = fight(a, e, W), left = clamp((W.look - t) * r.rest * W.dps / (q.to.hp || 1200), 0, 1); s += r.p * left * worth(q.to) + r.kill * W.kill - r.lose * W.care - t * W.walk; drawn = Math.min(1, a / (e + 100)); outs.push([q.push, q.to], [q.flank, q.to]);
      }
      if (q.raid.length) { const mr = meets(q.raid, q.rto), n = mr.v, t = mr.t, e = wall(q.rto, t) * (1 - W.draw * drawn), r = fight(n, e * 0.7, W); s += r.p * Math.min(q.rto.wrk == null ? 4 : q.rto.wrk, q.raid.length * W.bite) * W.wrk * (t < W.look ? 1 : 0.3) - (1 - r.p) * n * 0.35 * W.care - t * W.walk * 0.3; outs.push([q.raid, q.rto]); }
      if (q.meet.length) { const mm = meets(q.meet, q.pack), m = mm.v, t = mm.t, e = crowd(q.pack, t), r = fight(m, e, W); s += r.kill * W.kill - r.lose * W.care - t * W.walk; cut = r.p; outs.push([q.meet, q.pack]); }
      if (flee9.size) for (const u of q.home) s -= (flee9.get(u) || 0) * W.care;
      // 家裡會被偷多少：每座都算，他挑最痛的那座打。來得及擋的 = 留守的 + 出門的從目標走得回來的；擋不住就照他剩下的時間拆、咬工兵（跟我去打他用同一套算法）
      // pay：A 錢的兵、N 個人、T 秒後到 z，這段時間我又練出 G 錢的兵，我會虧多少
      const go9 = outs.filter(z => z[0].length).map(([L, to]) => { const by = {}; for (const u of L) by[u.k] = (by[u.k] || 0) + u.v; return { to, by: Object.entries(by) }; }); /* 出門的人：同一種兵一樣快，加在一起算 */
      const pay = (z, A, N, T, G) => { let help = z.tw + G; const h = aid(z, T); for (const u of q.home) help += h[u.i]; for (const { to, by } of go9) { const d = at(to, z.b) * 50; for (const [k, v] of by) help += v * W.lend * clamp(1 - (d / (S.spd[k] || 50) - T) / W.late, 0, 1); }
        const r = fight(help, A, W), free = Math.max(0, W.look - T); return (1 - r.p) * (clamp(free * r.his * W.dps / (z.b.hp || 1200), 0, 1) * price9(z.b, mine.length) + Math.min(z.b.wrk || 0, N * W.bite) * W.wrk) + r.lose * W.care * 0.6 - r.kill * W.kill * 0.6; };
      let worst = 0; const g9 = W.grow * mine.length; for (const z of risk) { let A = 0, N = 0, T = 0; for (const f of z.from) { const v = f.v * (q.meet.length && far(f.z, q.pack) < 240 ? 1 - cut : 1); /* 去迎擊的只擋掉那一群，別群照樣來偷 */ A += v; N += f.n * v / f.v; T += f.t * v; } if (A >= 1) { T /= A; worst = Math.max(worst, pay(z, A, N, T, Math.min(T + (z.b.hp || 1200) / (A * W.dps + 1), W.look) * g9)); } } s -= worst;
      return s;
    };

    // ---------- 列出分法 ----------
    const cars = U.filter(u => u.k === 'fast' && u.hp > u.max * 0.45), carV = cars.slice().sort((a, b) => (((was.get(b.id) || {}).job === 'raid') - ((was.get(a.id) || {}).job === 'raid')) || b.hp / b.max - a.hp / a.max || a.id - b.id), all = [], none = [];
    const tgts = his.slice().map(b => ({ b, c: S.dist(mid(U), b) + wall(b, 25) * 2 - worth(b) * 0.5 })).sort((a, b) => a.c - b.c).slice(0, 3).map(z => z.b), prey = his.filter(b => b.wrk !== 0).map(b => ({ b, c: wall(b, 10) * 2 + S.dist(mid(U), b) * 0.3 - (b.wrk == null ? 4 : b.wrk) * 40 })).sort((a, b) => a.c - b.c).slice(0, 2).map(z => z.b), big = packs.filter(z => z.v > 80 && mine.some(b => far(b, z) < W.reach)).slice(0, 2);
    const line9 = new Map(), split = (skip, k, t, job) => { let o = line9.get(t); if (!o) { const now = u => ((was.get(u.id) || {}).job === job ? 0 : 1e6) + far(u, t) - (u.hp / u.max) * 200, s = new Map(U.map(u => [u, now(u)])); line9.set(t, (o = U.slice().sort((a, b) => s.get(a) - s.get(b) || a.id - b.id))); } const L = skip ? o.filter(u => !skip.has(u)) : o, n = Math.round(L.length * k); return [L.slice(0, n), L.slice(n)]; }; // 原來就在做這件事的先，再來近的、血多的；一個目標只排一次
    const add = (key, o) => { const q = { key, push: none, flank: none, raid: none, meet: none, home: none, ...o }; q.s = score(q); all.push(q); };
    add('home', { home: U }); const R9 = carV.length >= W.raidMin ? carV.slice(0, W.raidMax) : none;
    for (const b of prey) if (R9.length) { const S9 = new Set(R9); add('raid' + b.id, { raid: R9, rto: b, home: U.filter(u => !S9.has(u)) }); }
    for (const b of tgts) for (const k of [1, 0.75, 0.55]) {
      const [G, H] = split(null, k, b, 'push'); if (G.length < W.least) continue; add(`push${b.id}|${k}`, { push: G, to: b, home: H });
      const gc = G.filter(u => u.k === 'fast'), fl = gc.length > 1 ? gc : G.length >= 9 ? G.filter(u => u.k !== 'art').slice(-Math.round(G.length * 0.28)) : none; if (fl.length && G.length - fl.length >= 3) { const S9 = new Set(fl); add(`flank${b.id}|${k}`, { push: G.filter(u => !S9.has(u)), flank: fl, to: b, home: H }); }
      if (R9.length) for (const r of prey) { if (r === b && his.length > 1) continue; const S9 = new Set(R9), [G2, H2] = split(S9, k, b, 'push'); if (G2.length < 3) continue; add(`push${b.id}|${k}|raid${r.id}`, { push: G2, to: b, raid: R9, rto: r, home: H2 }); }
    }
    for (const z of big) for (const k of [1, 0.7]) { const [G, H] = split(null, k, z, 'meet'); add(`meet|${k}`, { meet: G, pack: z, home: H }); }

    // ---------- 挑一個：新的要高出一截 ----------
    let best = all[0]; for (const q of all) if (q.s > best.s) best = q;
    const old = mem.plan && all.filter(q => q.key === mem.plan).sort((a, b) => b.s - a.s)[0]; if (old && best !== old && old.s >= 0 /* 門檻只保護沒在虧的事（在家沒事是 0）；已經在虧就馬上收手 */) { const gap = (W.stick + Math.abs(old.s) * W.stickR) * (S.t - mem.t < W.calm ? 2 : 1); if (best.s < old.s + gap) best = old; }
    if (best.key !== mem.plan) { mem.n = (mem.n || 0) + (mem.plan ? 1 : 0); mem.plan = best.key; mem.t = S.t; } mem.s = best.s; mem.top = all.length;
    const out = [], ids = L => L.map(u => u.id), put = (L, job, to) => { if (L.length) out.push({ ids: ids(L), job, to }); };
    put(best.push, 'push', best.to && best.to.id); put(best.meet, 'meet', best.pack && { x: best.pack.x, y: best.pack.y }); put(best.flank, 'flank', best.to && best.to.id); put(best.raid, 'raid', best.rto && best.rto.id); put(best.home, 'home', hot.v > 60 || !mine.length ? hot.b.id ?? { x: hot.b.x, y: hot.b.y } : (mine.slice().sort((a, b) => (his[0] ? far(a, his[0]) - far(b, his[0]) : 0))[0] || hm).id);
    return out;
  }
  const api = { think, DEF, fight }; if (typeof module !== 'undefined') module.exports = api; else root.BOSS = api;
})(this);
