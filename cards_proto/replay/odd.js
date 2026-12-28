// 可疑偵測：一邊錄一邊看，每 0.5 秒檢查一次。規則寫在設計文件的 D3 D4 D5 D6 D9 P6。寧可少報：門檻都在 T，要改先改這裡。
// 每一段：{ k 種類, o 哪一邊, a 開始秒, b 結束秒, x, y, n 幾個兵, s 給人看的一句話, r 對應規則 }
const T = {
  group: 3, near: 170,          // 幾個以上、彼此多近才算「一群」
  hurt: 2.2, hurtGap: 1.0,      // 連續被打幾秒沒還手；兩次挨打隔多久以內算連續
  still: 26,                    // 這段時間移動不到這麼遠＝站著
  idle: 2.5,                    // 打得到人（在射程內、看得到）卻沒開火幾秒
  turns: 4, turnWin: 30, leg: 70, calm: 330, // 來回走：30 秒內掉頭 4 次、每段至少 70、附近 330 內沒有敵人
  stall: 14, stallN: 5, stallR: 90, // 主力在外面停多久算發呆、幾個兵以上、整團中心移動多少以內算停
  baseHp: 0.1, leaveT: 8, leaveN: 5, far: 480, // 基地在幾秒內掉一成血、另一群兵離它多遠、停多久
  splitN: 6, splitT: 9, splitShare: 0.5,       // 撤退 9 秒後，最大的那一團不到一半＝散掉
  hands: 3,                     // 想出擊最多等幾手
  gold: 700, goldT: 35,         // 錢超過多少、多久幾乎沒花
  drop: 7,                      // 空投落地後幾秒沒事做
  flips: 5, flipWin: 20, flipHot: 0.12, flipN: 8,       // 20 秒內「出去打」和「退回來」的牌互換幾次＝進退反覆（要有四成的兵真的掉頭兩次以上；正在交火、被大軍壓著打的不算）
  feed: 5, feedWin: 20,         // 20 秒內有幾個兵是三三兩兩走進去被打掉的
  apartN: 8, apartT: 4,         // 前線快輸了幾秒、家裡閒著幾個以上沒去
  stuckT: 10,                   // 有目的地卻卡在原地幾秒
  lineN: 9, lineShare: 0.45, lineOut: 10, lineFar: 900, // 幾個以上出擊、撞上人 2 秒後身邊不到幾成；剛編進主力幾秒內的不算（本來就還沒到），後面的離太遠也不算（那是另一隊）
};
const GO = ['go', 'poke', 'duo', 'meet', 'trade', 'push', 'press', 'join', 'turn', 'raze'], BACK = ['back', 'save', 'pull', 'cede']; // 會讓兵往前、往回的命令
const NAME = { hurt: '被打沒還手', idle: '打得到卻站著', pace: '來回走', stall: '主力發呆', leave: '沒去救基地', split: '撤退散掉', giveup: '進攻自己取消', wait: '等不到出擊牌', rich: '錢沒花', lost: '空投沒下一步', flip: '進退反覆', feed: '分批送死', apart: '前線沒人幫', stuck: '卡住', trap: '被圍死', line: '走成一長條' };
const RULE = { hurt: 'D9', idle: 'D9', pace: 'D9', stall: 'D9', leave: 'D4', split: 'D3', giveup: 'D3', wait: 'P6', rich: 'P1', lost: 'D6', flip: 'P2', feed: 'D3', apart: 'D7', stuck: 'D9', trap: 'D9', line: 'D1' };

module.exports = function watch(g, P, A, R) {
  const D = R.D, U = D.units, B = D.blds, hyp = R.hyp, mem = new Map(), out = [], live = new Map(), side = [{ cmds: [], fed: [] }, { cmds: [], fed: [] }], baseHp = new Map(), SIDE = ['藍方', '紅方'];
  const M = u => { let m = mem.get(u.id); if (!m) mem.set(u.id, (m = { shot: g.t, h0: 0, h1: -9, can: 0, pos: [], turns: [], calm: g.t, busy: g.t, seg: null })); return m; };
  const mid = l => ({ x: l.reduce((s, u) => s + u.x, 0) / l.length, y: l.reduce((s, u) => s + u.y, 0) / l.length });
  const clump = (l, r) => { let best = []; for (const u of l) { const q = l.filter(v => hyp(u.x - v.x, u.y - v.y) < r); if (q.length > best.length) best = q; } return best; }; // 靠在一起的最大一群
  // 同一件事連續發生就接成一段；key 用來分開不同的事
  const mark = (k, o, a, l, s, gap = 3) => { const key = k + o, c = mid(l), q = live.get(key); if (q && (g.t - q.b < gap || a <= q.b) && (k === 'flip' || a <= q.b || hyp(q.x - c.x, q.y - c.y) < 500)) { q.b = g.t; for (const u of l) if (u.id) q.u.add(u.id); if (l.length >= q.n) { q.n = l.length; q.x = c.x; q.y = c.y; q.s = s; } return q; } const e = { k, o, a, b: g.t, x: c.x, y: c.y, n: l.length, s, r: RULE[k], u: new Set(l.map(u => u.id).filter(Boolean)) }; // u：是哪幾隻，重播時圈起來
     live.set(key, e); out.push(e); return e; };
  const moved = (m, sec) => { const n = Math.round(sec * 2), p = m.pos, b = p[p.length - 1]; if (p.length <= n) return 999; let d = 0; for (let i = p.length - 1 - n; i < p.length; i++) d = Math.max(d, hyp(p[i][0] - b[0], p[i][1] - b[1])); return d; }; // 這段時間離現在的位置最遠多遠（走過去又走回來不算站著）
  const flips = o => { let n = 0, was = 0; for (const [t, v] of side[o].cmds) if (g.t - t < T.flipWin) { if (was && v !== was) n++; was = v; } return n; };
  const placeOf = b => { const s = g.sites.find(z => z.cx === b.cx && z.cy === b.cy); return s && !s.main ? s.name : '主基地'; };

  // 新牌害的不算可疑：暈倒、被舉起來、在天上飛、蹲著撿錢、被石頭壓著、罷工的大哥、還在拼的兵、去看門鈴、推煙火、搬房子、綁著橡皮繩、單挑中
  const CREW = ['raw', 'cart', 'cord', 'moving'], under = u => u.fly || u.held || u.stun > g.t || u.flat > g.t || u.bow > g.t || u.sit || u.up > g.t || u.raw > g.t || u.rush > g.t || u.lure || u.cord || u.duel || CREW.includes(u.sq), stone = () => !!(g.dk && g.dk.by.boulder && (g.dk.by.boulder.L || []).some(q => q.down));
  const api = {
    out, NAME,
    shot(u) { const m = M(u); m.shot = m.busy = g.t; },                                        // 每次開火時叫
    gone(u) { // 死的時候：身邊一直只有兩三個自己人、對面多很多＝自己走進去送的
      const m = mem.get(u.id); mem.delete(u.id); if (!m || u.k === 'wrk' || !m.mates || m.mates.length < 12) return; const S = side[u.o], foe = g.units.reduce((s, e) => s + (e.o !== u.o && e.k !== 'wrk' && !e.dead && !e.air && hyp(e.x - u.x, e.y - u.y) < 280 ? U[e.k].cost : 0), 0) + g.blds.reduce((s, b) => s + (b.o !== u.o && B[b.k].hit && b.up && !b.dead && hyp(b.x - u.x, b.y - u.y) < 240 ? 110 : 0), 0);
      if (Math.max(...m.mates) <= 3 && foe > 360 && u.sq !== 'har' && u.sq !== 'drop') { S.fed = S.fed.filter(q => g.t - q.t < T.feedWin); S.fed.push({ t: g.t, x: u.x, y: u.y }); const l = S.fed.filter(q => hyp(q.x - u.x, q.y - u.y) < 380); if (l.length >= T.feed && g.t - l[0].t > 5) { const q = mark('feed', u.o, l[0].t - 4, l, '', T.feedWin); q.s = `${SIDE[u.o]} ${q.n} 個兵三三兩兩走進去，一個一個被打掉`; } }
    },
    order(o, id) { const S = side[o], v = GO.includes(id) ? 1 : BACK.includes(id) ? -1 : 0; S.cmd = g.t; if (v) { S.cmds.push([g.t, v]); if (S.cmds.length > 30) S.cmds.shift(); } },              // 玩家（機器人）按了什麼會改變主力的牌
    step() {                                                              // 每一格：只記挨打
      for (const u of g.units) if (u.hurtT === g.t && u.k !== 'wrk') { const m = M(u); if (g.t - m.h1 > T.hurtGap) m.h0 = g.t; m.h1 = g.t; m.busy = g.t; }
    },
    tick() {                                                              // 每 0.5 秒
      const armyAll = g.units.filter(u => u.k !== 'wrk' && !u.dead && !u.air && !u.hide);
      for (const u of armyAll) { // 更新每隻的紀錄
        const m = M(u); m.pos.push([u.x, u.y]); if (m.pos.length > 62) m.pos.shift(); let nd = 1e9; for (const e of armyAll) if (e.o !== u.o) { const d = hyp(e.x - u.x, e.y - u.y); if (d < nd) nd = d; } m.nd = nd; if (m.sq !== u.sq) { m.sq = u.sq; m.sqT = g.t; } { const d = u.ord; if (!((d.t === 'move' || d.t === 'amove') && hyp((d.gx ?? d.x) - u.x, (d.gy ?? d.y) - u.y) > 130)) m.far = g.t; else m.far ??= g.t; } (m.mates ||= []).push(armyAll.reduce((s, v) => s + (v.o === u.o && hyp(v.x - u.x, v.y - u.y) < 220), 0)); if (m.mates.length > 20) m.mates.shift(); if (nd < T.calm || g.t - m.h1 < 3) m.busy = g.t;
        // 掉頭：比較「剛才 1.5 秒往哪走」和「上一段往哪走」
        const p = m.pos, n = p.length; if (n > 4) { const vx = p[n - 1][0] - p[n - 4][0], vy = p[n - 1][1] - p[n - 4][1], L = hyp(vx, vy); if (L > 40) { const s = m.seg; if (!s) m.seg = { vx: vx / L, vy: vy / L, x: p[n - 4][0], y: p[n - 4][1] }; else { const dot = (vx * s.vx + vy * s.vy) / L; if (dot < -0.6) { const leg = hyp(p[n - 4][0] - s.x, p[n - 4][1] - s.y); if (leg > T.leg) { m.turns.push(g.t); (m.rev ||= []).push(g.t); if (m.rev.length > 12) m.rev.shift(); } m.seg = { vx: vx / L, vy: vy / L, x: p[n - 4][0], y: p[n - 4][1] }; } else { s.vx = s.vx * 0.7 + vx / L * 0.3; s.vy = s.vy * 0.7 + vy / L * 0.3; const z = hyp(s.vx, s.vy) || 1; s.vx /= z; s.vy /= z; } } } }
        m.turns = m.turns.filter(t => g.t - t < T.turnWin && t > m.busy);
        // 打得到人嗎：看得到、在射程內、不在最小射程裡
        const r = U[u.k].range * (u.k === 'art' && (g.p[u.o].lv.siege || 0) > 1 ? D.tech.longGun : 1), hit = armyAll.some(e => e.o !== u.o && Math.abs(e.x - u.x) < r + 30 && (q => q < r - 5 && q > (U[u.k].min || -99) + 5)(R.gap(u, e)) && R.sees(g, u.o, e.x, e.y)); if (!hit || g.t - m.shot < 0.6) m.can = g.t; // can：從什麼時候開始「打得到卻沒打」
      }
      for (const o of [0, 1]) {
        const L = armyAll.filter(u => { if (u.o !== o) return false; if (!under(u)) return true; const m = M(u); m.can = m.h0 = m.far = m.busy = g.t; m.pos.length = 0; return false; }), S = side[o], p = P[o], pl = g.p[o], G = p.G, slowK = u => (u.k === 'art' ? 3.2 : 0), run = u => u.ord.t === 'move' || (u.mic && u.mic.out) || u.ret; // run：副官叫他退，不還手是對的
        const O = p.out().filter(u => !u.leg && !u.air && !under(u)); // 正在外面的主力
        { const l = clump(L.filter(u => { const m = M(u); return g.t - m.h1 < T.hurtGap && m.h1 - m.h0 > T.hurt && g.t - Math.max(m.shot, m.h0) > T.hurt + slowK(u) && !run(u) && moved(m, 2) < T.still; }), T.near); if (l.length >= T.group) { const s = Math.min(...l.map(u => M(u).h0)), w = Math.max(s, ...l.map(u => M(u).shot)); const q = mark('hurt', o, w, l, ''); q.s = `${SIDE[o]} ${q.n} 個兵被打了 ${Math.round(q.b - q.a)} 秒沒還手`; } }
        { const l = clump(L.filter(u => { const m = M(u); return g.t - m.can > T.idle + slowK(u) && !run(u) && moved(m, 2) < T.still && g.t - (u.landT || -9) > 3; }), T.near); if (l.length >= T.group) { const q = mark('idle', o, Math.max(...l.map(u => M(u).can)), l, ''); q.s = `${SIDE[o]} ${q.n} 個兵打得到人，卻站了 ${Math.round(q.b - q.a)} 秒沒開火`; } }
        { const l = clump(L.filter(u => M(u).turns.length >= T.turns && g.t - M(u).busy > 12), 260); if (l.length >= T.group && flips(o) < 3) { const q = mark('pace', o, Math.min(...l.map(u => M(u).turns[0])), l, '', 8); q.s = `${SIDE[o]} ${q.n} 個兵附近沒敵人，來回走了 ${Math.max(...l.map(u => M(u).turns.length))} 趟`; } }
        { const n = flips(o), l = L.filter(u => !['har', 'drop'].includes(u.sq)); const H = (S.hot ||= []); H.push(l.length ? l.filter(u => g.t - Math.max(M(u).shot, M(u).h1) < 1).length / l.length : 0); if (H.length > T.flipWin * 2) H.shift(); const cool = H.reduce((s, v) => s + v, 0) / H.length < T.flipHot, c = clump(l, 300), z = c.length ? mid(c) : null, val = q => q.reduce((s, u) => s + U[u.k].cost, 0); if (cool && n >= T.flips && c.length >= T.flipN && c.filter(u => (M(u).rev || []).filter(t => g.t - t < T.flipWin).length >= 2).length >= c.length * 0.4 && val(armyAll.filter(e => e.o !== o && hyp(e.x - z.x, e.y - z.y) < 480)) < val(c) * 1.5) { const q = mark('flip', o, S.cmds.find(z => g.t - z[0] < T.flipWin)[0], c, '', 6); q.top = Math.max(q.top || 0, n); q.s = `${SIDE[o]} ${Math.round(q.b - q.a)} 秒內出去、退回換了 ${q.top} 次，兵來回跑`; } }
        // 前線快輸了，家裡一群兵閒著
        { const f = p.fight(), idle = p.team('def').filter(u => !u.air && !u.ret && mem.has(u.id) && g.t - M(u).busy > 4), out = p.out(), val = l => l.reduce((s, u) => s + U[u.k].cost, 0), ok = f != null && f < 0.7 && out.length >= 4 && idle.length >= T.apartN && val(idle) > val(out) * 0.6 && !p.threat() && !p.coming(); if (!ok) { if (!(S.apart && g.t - S.apartL < 1.6)) S.apart = 0; } else { S.apart = S.apart || g.t; S.apartL = g.t; if (g.t - S.apart > T.apartT) { const q = mark('apart', o, S.apart, out, ''); q.s = `${SIDE[o]}主力 ${out.length} 個在前線快輸了，家裡 ${idle.length} 個兵閒著`; } } }
        // 有地方要去，卻卡在原地
        { const l = L.filter(u => { const m = M(u); return g.t - m.far > T.stuckT && moved(m, T.stuckT) < 12 && g.t - m.busy > T.stuckT && !(u.mic && hyp(u.mic.x - u.x, u.mic.y - u.y) < 40); }); if (l.length) { const q = mark('stuck', o, g.t - T.stuckT, clump(l, 260), ''); q.s = `${SIDE[o]} ${q.n} 個兵卡在原地 ${Math.round(q.b - q.a)} 秒，走不到要去的地方`; } }
        // 四周被建築和石頭堵死：算得出來，不用猜
        if ((S.tr = (S.tr || 0) + 1) % 4 === 0 && !stone()) { const c = R.freeNear(g, R.W / 2, R.H / 2), f = R.field(g, R.cellOf(c.x, c.y)), l = L.filter(u => f[R.cellOf(u.x, u.y)] >= 1e9), q0 = clump(l, 200); if (q0.length) { const q = mark('trap', o, g.t, q0, ''); q.s = `${SIDE[o]} ${q.n} 個兵被建築圍死，${Math.round(q.b - q.a)} 秒出不去`; } }
        // 出擊的隊伍撞上人時，只有前面幾個到
        { const l = O.filter(u => g.t - M(u).sqT > T.lineOut), hit = clump(l.filter(u => g.t - Math.max(M(u).h1, M(u).shot) < 1), 250); if (l.length < T.lineN || !hit.length) { if (!hit.length) S.calm = (S.calm || 0) + 0.5; S.met = 0; } else { if (!S.met) { S.met = S.calm >= 5 ? g.t : -1; S.calm = 0; } if (S.met > 0 && g.t - S.met >= 2) { const c = mid(hit), near = l.filter(u => hyp(u.x - c.x, u.y - c.y) < 270), foe = armyAll.filter(e => e.o !== o && hyp(e.x - c.x, e.y - c.y) < 330); const rest = l.filter(u => !near.includes(u)).map(u => hyp(u.x - c.x, u.y - c.y)).sort((p, q) => p - q); if (near.length >= 3 && rest[rest.length >> 1] < T.lineFar && near.length < l.length * T.lineShare && foe.length > near.length * 1.1 && foe.length >= 5) { const q = mark('line', o, S.met - 3, l, `${SIDE[o]}出擊 ${l.length} 個，撞上 ${foe.length} 個敵人時只有 ${near.length} 個到`); q.x = c.x; q.y = c.y; q.b = g.t + 4; } S.met = -1; } } }
        // 主力停在外面：看整團的中心有沒有前進（兵會在原地走來走去散開，看單隻會漏掉）
        { const l = O.length >= T.stallN ? clump(O, 300) : [], c = l.length ? mid(l) : null, H = (S.cen ||= []), ok = l.length >= T.stallN && l.length >= O.length * 0.6 && l.filter(u => g.t - Math.max(M(u).shot, M(u).h1) < 4).length < l.length * 0.25; if (!ok) H.length = 0; else { H.push([g.t, c.x, c.y]); while (H.length > 1 && hyp(H[0][1] - c.x, H[0][2] - c.y) > T.stallR) H.shift(); if (g.t - H[0][0] > T.stall) { const near = armyAll.filter(e => e.o !== o && hyp(e.x - c.x, e.y - c.y) < 420), val = q => q.reduce((s, u) => s + U[u.k].cost, 0); if (val(near) < val(l) * 0.4) { const q = mark('stall', o, H[0][0], l, '', 6); q.s = `${SIDE[o]}主力 ${q.n} 個兵在外面停了 ${Math.round(q.b - q.a)} 秒，附近沒什麼敵人`; } } } }
        // 基地被拆，另一群兵站著看
        for (const b of g.blds) if (b.o === o && B[b.k].base && b.up && !b.dead) {
          const h = baseHp.get(b.id) || []; h.push(b.hp); if (h.length > T.leaveT * 2) h.shift(); baseHp.set(b.id, h); const foes = armyAll.filter(e => e.o !== o && hyp(e.x - b.x, e.y - b.y) < 260); if (foes.length < 3 || h[0] - b.hp < b.max * T.baseHp || h.length < T.leaveT * 2) continue;
          const val = l => l.reduce((s, u) => s + U[u.k].cost, 0), l = clump(L.filter(u => hyp(u.x - b.x, u.y - b.y) > T.far && moved(M(u), T.leaveT) < T.still * 1.6 && M(u).nd > 300 && g.t - M(u).shot > 5), 260), here = L.filter(u => hyp(u.x - b.x, u.y - b.y) <= T.far); if (l.length >= T.leaveN && val(l) + val(here) > val(foes) * 0.7) { const q = mark('leave', o, g.t - T.leaveT, l, ''); q.x = (mid(l).x + b.x) / 2; q.y = (mid(l).y + b.y) / 2; q.bx = b.x; q.by = b.y; q.s = `${SIDE[o]}的${placeOf(b)}正在被拆，另外 ${q.n} 個兵站著沒去救`; }
        }
        // 出擊結束的那一刻：是誰決定的？之後有沒有散掉？
        const st = G.atk.st, n0 = S.outN || 0; if (S.st === 'attack' && st === 'home' && S.outL) { const l = S.outL.filter(u => !u.dead), told = g.t - (S.cmd ?? -99) < 1.2, seen = l.some(u => M(u).nd < 420) || g.t - Math.max(-99, ...l.map(u => Math.max(M(u).h1, M(u).shot))) < 6; if (l.length >= 4 && !told && !seen && !p.threat() && !p.coming() && !S.once) { const q = mark('giveup', o, g.t - 6, l, `${SIDE[o]} ${l.length} 個兵出擊到一半，沒遇到人也沒人下令，自己變回守軍`); q.b = g.t + 6; } if (l.length >= T.splitN && clump(l, 260).length >= l.length * 0.8) S.ret = { t: g.t, l }; }
        if (S.ret && g.t - S.ret.t >= T.splitT) { const l = S.ret.l.filter(u => !u.dead && !u.air), c = clump(l, 280); if (l.length >= T.splitN && c.length < l.length * T.splitShare && !l.some(u => u.sq === 'atk' || u.sq === 'har' || u.sq === 'drop') && !p.threat()) { const q = mark('split', o, S.ret.t - 1, l, `${SIDE[o]}撤退 ${T.splitT} 秒後，${l.length} 個兵散開，最大的一團只剩 ${c.length} 個`); q.b = g.t + 2; } S.ret = null; }
        S.st = st; S.outL = st === 'attack' ? O.slice() : null; S.outN = O.length; S.once = !!G.atk.once;
        // 空投落地後發呆
        { const l = L.filter(u => u.sq === 'drop' && g.t - (u.landT || g.t) > 3), ok = l.length >= 3 && l.every(u => moved(M(u), 3) < T.still && g.t - M(u).shot > 3); if (!ok) S.drop = 0; else { S.drop = S.drop || g.t - 3; if (g.t - S.drop > T.drop) { const q = mark('lost', o, S.drop, l, ''); q.s = `${SIDE[o]}空投隊 ${q.n} 個兵站著 ${Math.round(q.b - q.a)} 秒沒事做`; } } }
        // 坐在運輸艇上的人被改派走：人還是被載去敵方基地，可是沒有人在指揮
        { const l = g.units.filter(u => u.o === o && u.air && !u.dead && u.k !== 'wrk' && u.sq !== 'drop'); if (l.length >= 3) { const q = mark('lost', o, g.t, l, '', 6); q.s = `${SIDE[o]}空投隊 ${q.n} 個兵在半空中被改派去做別的，還是被載過去`; } }
        // 牌：想出擊卻連續好幾手都沒有出擊牌
        { const w = A[o].wait || 0; if (w && !S.w) S.w0 = g.t; if (w > T.hands) { const h = p.team('def'); if (h.length) { const q = mark('wait', o, S.w0, h, '', 40); q.n = w; q.s = `${SIDE[o]}想出擊，連續 ${w} 手都沒有出擊牌`; } } S.w = w; }
        // 錢：很多卻沒在花（兵力滿了不算、正在存錢等大的不算）
        { const spent = pl.stats.spent, full = R.pop(g, o) > R.popMax(g, o) * 0.93, X = A[o].X, save = (X.want && X.want.cost() > pl.gold) || (X.pit && X.pit.pay > pl.gold); if (pl.gold < T.gold || full || save || spent - (S.sp ?? spent) > 150) { S.g0 = g.t; S.sp = spent; } else if (g.t - S.g0 > T.goldT) { const h = p.bases(); const q = mark('rich', o, S.g0, h.length ? h : [p.home], '', 6); q.n = Math.round(pl.gold); q.s = `${SIDE[o]}有 ${Math.round(pl.gold / 10) * 10} 元，${Math.round(q.b - q.a)} 秒幾乎沒花`; } }
      }
    },
  };
  return api;
};
module.exports.NAME = NAME; module.exports.RULE = RULE; module.exports.T = T;
