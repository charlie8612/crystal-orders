// 電腦對手：跟玩家用同一套指令、同一套視野，不偷看。也能代打我方（示範和平衡測試）。
(function (root) {
  const R = typeof module !== 'undefined' ? require('./sim.js') : root.RTS, D = R.D, U = D.units, B = D.blds, { C, hyp } = R;
  function make(g, o, opt = {}) {
    const Q = { ...D.diffs[opt.diff || g.diff], ...(opt.mod || {}) }, names = Object.keys(D.styles), sk = opt.style || names[Math.floor(g.rand() * names.length)], S = D.styles[sk], p = g.p[o], me = { style: sk, label: S.name, why: '', state: 'home', known: {}, log: [] };
    if (Q.inc && !opt.talk) p.inc = Q.inc;
    let t = 0.5 + g.rand() * 0.5, step = 0, scout = null, scoutT = S.scout ?? 60, wave = 0, raidT = 0, gatherT = 0, atkT = 0, defT = -99, whyT = -99;
    const foe = 1 - o, dir = o ? -1 : 1, enemyMain = g.sites.find(s => s.main && s.side === foe), home = g.sites.find(s => s.main && s.side === o);
    const mine = () => g.blds.filter(b => b.o === o && !b.dead), cnt = k => mine().filter(b => b.k === k).length + g.units.filter(u => u.o === o && u.task && u.task.k === k).length;
    const army = () => g.units.filter(u => u.o === o && u.k !== 'wrk' && !u.dead), val = l => l.reduce((s, u) => s + U[u.k].cost * (0.35 + 0.65 * u.hp / u.max), 0);
    const told = new Set(), say = (w, hold = 3.2) => { if (hold < 4) { if (told.has(w)) return; told.add(w); } if (g.t - whyT < 2 && hold < 4) return; me.why = w; whyT = g.t; me.log.push([Math.round(g.t), w]); };
    const seenFoes = () => g.units.filter(u => u.o === foe && !u.dead && R.sees(g, o, u.x, u.y));
    const raidN = S.raid || Q.raid || 0, isRaid = u => raidN && U[u.k].raider, front = () => { const h = mine().filter(b => B[b.k].base && b.up).sort((a, b) => dir * (b.x - a.x))[0] || home; const q = { x: h.x + dir * 78, y: h.y + (g.H0 - h.y) * 0.15 }; return R.freeNear(g, q.x, q.y); };
    g.H0 = R.H / 2;
    function spot(k) { // 找一塊能蓋的地
      const d = B[k]; if (k === 'exp') { const s = g.sites.filter(q => R.canPlace(g, o, 'exp', q.cx, q.cy) === null && !danger(q.x, q.y) && !(Q.noGold && q.gold)).sort((a, b) => hyp(a.x - home.x, a.y - home.y) - hyp(b.x - home.x, b.y - home.y))[0]; return s && s.side !== foe ? [s.cx, s.cy] : null; }
      const hs = mine().filter(b => B[b.k].base), h = d.hit ? hs[hs.length - 1] || home : hs[0] || home; let best = null, bs = 1e9; const fx = h.x + dir * (d.hit ? 62 : 85), fy = h.y + (d.hit ? (R.H / 2 - h.y) * 0.12 : 0);
      for (let i = 0; i < 90; i++) { const cx = Math.round(fx / C - d.w / 2 + (g.rand() - 0.5) * 13), cy = Math.round(fy / C - d.h / 2 + (g.rand() - 0.5) * 15); if (R.canPlace(g, o, k, cx, cy)) continue; const s = hyp((cx + d.w / 2) * C - fx, (cy + d.h / 2) * C - fy); if (s < bs) { bs = s; best = [cx, cy]; } }
      return best;
    }
    const danger = (x, y) => seenFoes().some(u => u.k !== 'wrk' && hyp(u.x - x, u.y - y) < 170);
    function buildIt(k, w) { if (p.gold < B[k].cost) return 'wait'; if (B[k].need && !R.has(g, o, B[k].need)) return 'no'; const s = spot(k); if (!s) return 'no'; const e = R.build(g, o, k, s[0], s[1]); if (!e) say(w || (k === 'exp' && cnt('exp') > 1 ? '再開一個礦區，收入又會往上跳' : `蓋${B[k].name}。${B[k].tip}`)); return e ? 'no' : 'ok'; }
    function counterPick(list) { // 看過敵人出什麼，就多出剋制的
      let best = list[0], bs = -1e9; const total = Object.values(me.known).reduce((a, b) => a + b, 0) || 1, have = {}; for (const u of army()) have[u.k] = (have[u.k] || 0) + U[u.k].cost; const sum = Object.values(have).reduce((a, b) => a + b, 0) || 1;
      for (const [k, w] of list) { if (R.canTrain(g, o, k) && R.canTrain(g, o, k) !== '錢不夠') continue; let s = w - (have[k] || 0) / sum; if (g.t > 60) for (const e in me.known) { const f = me.known[e] / total * Q.adapt; if (U[k].good && U[k].good.includes(e)) s += 0.7 * f; if (U[e].good && U[e].good.includes(k)) s -= 0.55 * f; } if (s > bs) { bs = s; best = [k, w]; } }
      return best[0];
    }
    me.think = dt => {
      if (g.over || (t -= dt) > 0) return; t = Q.think * (0.8 + g.rand() * 0.4);
      const A = army(), main = A.filter(u => !isRaid(u) && u.id !== scout), V = val(main), foes = seenFoes(), own = mine(), hqs = own.filter(b => B[b.k].base && b.up); if (!hqs.length) return;
      for (const e in me.known) me.known[e] *= 0.985; const now = {}; for (const u of foes) if (u.k !== 'wrk') now[u.k] = (now[u.k] || 0) + U[u.k].cost; for (const k in now) me.known[k] = Math.max(me.known[k] || 0, now[k]);
      // ---- 經濟 ----
      const nb = cnt('exp') + 1, W = R.workers(g, o), cap = R.mines(g, o), wantW = Math.min(cap + (nb > hqs.length ? 2 : 0), S.workers(g.t));
      if (W < wantW && !(W >= 8 && V < 100 && g.t > 34 && g.t < 100) && hqs.some(b => b.q.length < 1)) { if (!R.train(g, o, 'wrk')) say(W < 7 ? '先練工兵。人越多，錢進來越快' : '礦區還有空位，再補工兵'); }
      // ---- 有敵人打來：全軍回防 ----
      const near = foes.filter(u => u.k !== 'wrk' && own.some(b => hyp(b.x - u.x, b.y - u.y) < 200));
      if (near.length) {
        if (!me.def || g.t - me.def.t > Q.react * 2.5) { const c = near.slice().sort((x, y) => val(near.filter(u => hyp(u.x - y.x, u.y - y.y) < 130)) - val(near.filter(u => hyp(u.x - x.x, u.y - x.y) < 130)))[0]; me.def = { t: g.t, x: c.x, y: c.y, go: g.t + Q.react * 0.5 }; }
        const c = me.def, e = val(near), cl = A.slice().sort((x, y) => hyp(x.x - c.x, x.y - c.y) - hyp(y.x - c.x, y.y - c.y)); if (g.t >= c.go && !c.sent) { c.sent = true; let n = 0; const send = []; for (const u of cl) { if (n > e * 1.3) break; if (me.state === 'attack' && hyp(u.x - c.x, u.y - c.y) > 420 && e < 260) continue; send.push(u.id); n += U[u.k].cost; } me.threat = e; if (send.length) { R.order(g, o, send, c.x, c.y); if (send.length > A.length * 0.6 && me.state !== 'home') me.state = 'home'; say(send.length > 3 ? '敵人打過來了，全部拉回去擋' : '敵人靠近，派幾隻去處理，其他人不動', send.length > 3 ? 5 : 3); } }
      } else if (me.def && g.t - me.def.t > 4) { me.def = null; if (Q.flee > 0.5) me.counter = g.t; } // 擋下來了，趁對方沒兵反打
      // ---- 照開局順序蓋 ----
      let save = false; const st = S.order[step], did = k => S.order.slice(0, step).some(q => q[0] === k);
      if (did('bar') && !cnt('bar')) { if (buildIt('bar', '兵營被拆了，馬上重蓋') === 'wait') save = true; } // 重要的房子被拆要補
      else if (did('lab') && !cnt('lab') && p.gold > B.lab.cost && !near.length) buildIt('lab', '研究所被拆了，重蓋');
      else if (st) {
        const [k, cond, w] = st, ok = !cond || cond({ t: g.t, W, V, hqs: hqs.length, foe: me.threat || 0, foeExp: [...p.ghosts.values()].some(b => b.k === 'exp') });
        if (D.ups[k]) { const e = R.canUp(g, o, k); if (e === '已經滿級' || p.lv[k] >= (Q.maxUp || 9) || (p.doing && p.doing.k === k)) step++; else if (ok) { if (!e) { R.upgrade(g, o, k); say(w || (p.lv[k] === 1 ? `${D.ups[k].name}。${D.ups[k].tip}` : `採集升到 ${p.lv[k]} 級，收入又多 25%`), 5); step++; } else if (e === '錢不夠') save = true; } }
        else if (ok) { const r = buildIt(k, w); if (r === 'ok') step++; else if (r === 'wait') save = !near.length; else if (g.t - (me.failT ??= g.t) > 14) { step++; me.failT = null; } if (r !== 'no') me.failT = null; }
      } else { // 開局打完：有錢就繼續升級、擴張、補兵營
        const extra = p.gold > 260;
        if (!p.doing && p.lv.inc < (Q.maxUp || 9) && R.upCost(g, o, 'inc') && p.gold > R.upCost(g, o, 'inc') + 60) { R.upgrade(g, o, 'inc'); say('錢夠，升級採礦'); } else if (extra && !R.upCost(g, o, 'inc') && !R.canUp(g, o, 'atk')) { R.upgrade(g, o, 'atk'); say('採集滿了，換升級武器，每一發更痛', 5); }
        if (p.gold > B.exp.cost && W > cap - 3 && nb < (Q.maxHq || 3) && nb === hqs.length) buildIt('exp', '再開一個礦區');
        const mk = Object.keys(B).filter(k => B[k].makes && !B[k].base && R.has(g, o, k)).sort((a, b) => cnt(a) - cnt(b))[0]; if (mk && p.gold > B[mk].cost + 160 && own.filter(b => B[b.k].makes && !B[b.k].base).length < 5) buildIt(mk, '錢有剩，多蓋一座一起練兵');
        if (extra && cnt('tur') < hqs.length && g.rand() < 0.3) buildIt('tur');
      }
      if (near.length && val(near) > val(A) * 0.8 && g.t < 170 && p.gold > B.tur.cost && cnt('tur') < (g.t < 120 ? 1 : 2)) buildIt('tur', '擋不住，先蓋砲塔');
      // ---- 練兵 ----
      if (!save || near.length || p.gold > 330) { let n = 0; const mixes = S.mix(g.t); while (n++ < 3) { const k = counterPick(mixes); if (!k || p.gold < U[k].cost + (save && !near.length ? 150 : 0)) break; const m = R.maker(g, o, k); if (!m || m.q.length >= (p.gold > 300 ? 3 : 2) || R.train(g, o, k)) break; if (g.t < 200) say(`練${U[k].name}。${U[k].tip}`); } }
      // ---- 偵察 ----
      if (scout && !g.byId.has(scout)) scout = null;
      if (!scout && g.t > scoutT && A.length > 1 && !near.length) { const u = A.slice().sort((a, b) => U[b.k].spd - U[a.k].spd)[0]; scout = u.id; scoutT = g.t + 75; me.scoutLeg = 0; const s = g.sites.filter(q => q.side === foe && !q.main)[0] || enemyMain; R.order(g, o, [scout], s.x, s.y, 'move'); say(`派一個${U[u.k].name}去偵察，看他蓋了什麼`, 5); }
      else if (scout) { const u = g.byId.get(scout); if (u.ord.t === 'idle') { if (me.scoutLeg++ === 0) R.order(g, o, [scout], enemyMain.x - dir * 90, enemyMain.y, 'move'); else { const f = front(); R.order(g, o, [scout], f.x, f.y, 'move'); scout = null; } } }
      // ---- 偷襲工兵 ----
      const rd = A.filter(u => isRaid(u) && u.id !== scout);
      if (raidN && rd.length >= raidN && !near.length && g.t > raidT) { raidT = g.t + 22; const gs = [...p.ghosts.values()].filter(q => B[q.k].base), hq = gs.length ? gs[Math.floor(g.rand() * gs.length)] : enemyMain, s = g.sites.find(q => q.cx === hq.cx && q.cy === hq.cy) || enemyMain, q = s.ore.find(z => z.left > 0) || s; R.order(g, o, rd.map(u => u.id), q.x, q.y); say(`${rd.length} 台突襲車繞過去打工兵`, 5); }
      // ---- 進攻 ----
      if (near.length) return; const W0 = S.waves[Math.min(wave, S.waves.length - 1)].slice(); W0[0] = Math.max(W0[0], Q.first); if (Q.first > 100 && wave === 0) W0[1] *= 0.8; const zz = 0, towers = [...p.ghosts.values()].filter(q => q.k === 'tur' && q.up).length, known = Object.values(me.known).reduce((a, b) => a + b, 0) + towers * (main.some(u => u.k === 'art') ? 70 : 130), f = front(); // 看到碉堡就算進對方戰力
      if (me.state === 'home') {
        for (const u of main) if (u.ord.t === 'idle' && hyp(u.x - f.x, u.y - f.y) > 90) R.order(g, o, [u.id], f.x + (g.rand() - 0.5) * 50, f.y + (g.rand() - 0.5) * 60);
        if ((g.t > W0[0] && V > W0[1] && V > known * Q.bold) || (me.counter && g.t - me.counter < 6 && g.t > 50 && V > 260 && V > known * 1.5) || V > 1500 || (R.pop(g, o) >= R.popMax(g, o) * 0.9 && V > 500 || g.t > 260 && V > 500)) { me.state = 'gather'; gatherT = g.t; me.tgt = target(); const q = stage(me.tgt); R.order(g, o, main.map(u => u.id), q.x, q.y); say('兵夠多了。先在半路集合，再一起打過去', 5); }
      } else if (me.state === 'gather') {
        const q = stage(me.tgt), n = main.filter(u => hyp(u.x - q.x, u.y - q.y) < 110).length; if (n > main.length * 0.7 || g.t - gatherT > 16) { me.state = 'attack'; atkT = g.t; me.v0 = V; wave++; me.party = Q.maxSend ? new Set(main.slice(0, Q.maxSend).map(u => u.id)) : null; push(main); say(me.tgt.k === 'exp' ? '目標是他的分基地：先斷他的錢' : '集合好了，一起上', 5); }
      } else {
        const fr = main.length ? main.reduce((a, u) => (hyp(u.x - me.tgt.x, u.y - me.tgt.y) < hyp(a.x - me.tgt.x, a.y - me.tgt.y) ? u : a)) : null, loc = fr ? foes.filter(u => u.k !== 'wrk' && hyp(u.x - fr.x, u.y - fr.y) < 230) : [], ev = val(loc) + g.blds.filter(b => b.o === foe && B[b.k].hit && b.up && fr && hyp(b.x - fr.x, b.y - fr.y) < 210).reduce((n, b) => n + (b.k === 'hq' ? (me.tgt.k === 'exp' ? 0 : 160) : 100), 0), mv = fr ? val(main.filter(u => hyp(u.x - fr.x, u.y - fr.y) < 230)) : 0;
        if (!main.length || (mv < ev * (g.t < 120 && Q.flee > 0.5 && me.tgt.k !== 'exp' ? 0.8 : Q.flee) && g.t - atkT > 4)) { me.state = 'home'; if (main.length) { R.order(g, o, main.map(u => u.id), f.x, f.y, 'move'); say('對面兵比較多，先退回來，不要白白送掉', 5); } }
        else { me.tgt = target(fr); push(main.filter(u => u.ord.t === 'idle' || g.rand() < 0.25)); }
      }
    };
    const stage = q => { const a = hqFront(), m = { x: a.x + (q.x - a.x) * 0.45, y: a.y + (q.y - a.y) * 0.45 }; return R.freeNear(g, m.x, m.y); }, hqFront = () => mine().filter(b => B[b.k].base).sort((a, b) => dir * (b.x - a.x))[0] || home;
    function target(from) { const a = from || hqFront(), gs = [...p.ghosts.values()].filter(q => g.byId.has(q.id) || !R.sees(g, o, q.x, q.y)), pri = gs.map(q => [hyp(q.x - a.x, q.y - a.y) + (q.k === 'exp' ? -260 : q.k === 'hq' ? (g.t < 170 ? 160 : -140) : B[q.k].hit ? 40 : 0), q]).sort((x, y) => x[0] - y[0])[0]; return pri ? pri[1] : enemyMain; }
    function push(l) { if (me.party) l = l.filter(u => me.party.has(u.id)); if (!l.length) return; const q = me.tgt; if (g.byId.has(q.id) && hyp(q.x - l[0].x, q.y - l[0].y) < 240) R.attack(g, o, l.map(u => u.id), q.id); else R.order(g, o, l.map(u => u.id), q.x, q.y); }
    return me;
  }
  const api = { make }; if (typeof module !== 'undefined') module.exports = api; else root.AI = api;
})(this);
