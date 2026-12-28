// 戰局只在這裡判斷一次（設計文件 P2、P9）。畫面上的戰況、每個按鈕的說明、哪一格發亮，全部看 X.sit，別的地方不准自己另外算，才不會一邊寫「難分難解」一邊寫「佔上風」。
// 三個問題，各一個答案（1 佔上風、0 差不多、-1 他比較強、null 沒在打）：
//   front  主力在外面打得怎樣      home  家裡被打，守得住嗎      go  現在打過去划不划算（0～3 級）
// 遲滯：新的答案要連續成立一小段時間才換；門檻也分「進去」和「出來」，在邊上晃的時候不會一直翻。一下子垮掉的不用等。
// 只有規則在走的時候會更新（look，每 0.4 秒），畫面怎麼問都不會改變它，重播才對得上。數字全在 cards.js 的 K.sit。
(function (root) {
  const node = typeof module !== 'undefined', K = node ? require('./cards.js') : root.CARDS, R = node ? require('../rts_proto/sim.js') : root.RTS, DM = R.D.math || Math, T = K.sit;
  const near = (a, b, r) => R.hyp(a.x - b.x, a.y - b.y) < r, lg = v => DM.log(R.clamp(v, 0.1, 9)), logit = p => { p = R.clamp(p, 0.02, 0.98); return DM.log(p / (1 - p)); };
  function make({ g, P, X, sure, fray }) {
    const p = g.p[P.o], line = () => ({ d: null, t: -99, want: null, wantT: 0, seen: -99, f: null, q: null }), S = { front: line(), home: line(), guard: { ...line(), n: 0 }, go: { lv: 0, want: 0, wantT: 0 }, fray: null, lostT: -99, t: -1 };
    const turn = (z, d, fast) => { // 換答案：剛開始打馬上有答案；之後要連續 T.flip 秒都是新答案才換
      if (z.d == null) { z.d = z.want = d; z.t = z.wantT = g.t; return; } if (d === z.d) { z.want = d; z.wantT = g.t; return; } if (z.want !== d) { z.want = d; z.wantT = g.t; } if (fast || g.t - z.wantT >= T.flip) { z.d = d; z.t = g.t; }
    };
    const mid = L => ({ x: L.reduce((a, u) => a + u.x, 0) / L.length, y: L.reduce((a, u) => a + u.y, 0) / L.length });
    function front() { // 主力在外面：量過 1300 多次，「20 秒後這一仗賺不賺」跟這三件事最有關：眼前的兵比（face）、旁邊幾座碉堡、整體兵力（sure）
      const z = S.front, out = P.out(), FR = S.fray, f = P.fight(), on = !!out.length && (f != null || (FR && FR.out && FR.Z.length > 3)); if (on) { z.seen = g.t; const face = f != null ? P.face() : FR.odds, M = out.filter(u => u.on), c = f == null ? FR : mid(M.length ? M : out), tw = [...p.ghosts.values()].filter(b => b.k === 'tur' && near(b, c, 260)).length, w = T.win; z.f = f ?? FR.odds; z.face = face; z.q = 1 / (1 + DM.exp(-(w[0] + w[1] * lg(face) + w[2] * Math.min(3, tw) + w[3] * logit(sure(out)))));
        const e = z.d, up = z.q > T.hi - (e === 1 ? T.slack : 0) && face > T.face[1] * (e === 1 ? 0.8 : 1), bad = face < T.face[0] * (e === -1 ? 1.25 : 1) || (z.q < T.lo + (e === -1 ? T.slack : 0) && face < T.face[2]); turn(z, up ? 1 : bad ? -1 : 0, face < T.face[0] * 0.6);
      } else if (g.t - z.seen > T.keep[0] || !out.length) { z.d = null; z.f = z.q = null; } // 槍聲停幾秒才算打完
    }
    function home() { // 家裡：守家的跟他打過來的比
      const z = S.home, rz = P.rushOdds && P.rushOdds(), door = P.door(), th = P.threat() || door, cm9 = P.coming(), hb = th || cm9 ? P.hitBase() : null, at = (th && (Math.max(th.n, door ? door.n : 0) >= T.least || z.d != null)) || cm9 ? hb : null, L = hb ? P.team('def').filter(u => !u.tour && !u.post && !u.air) : [], F = hb ? P.foes().filter(u => u.k !== 'wrk' && near(u, hb, 430)) : [], o = F.length ? P.odds(L, F) : cm9 && cm9.v ? R.clamp(L.reduce((a, u) => a + R.D.units[u.k].cost, 0) / cm9.v, 0, 9) : 2; if (rz && rz.F.length) { z.seen = z.hit = g.t; z.at = z.at && P.bases().includes(z.at) ? z.at : P.bases()[0] || null; const o9 = (z.f = P.odds(rz.L, rz.F)), e = z.d; turn(z, o9 > T.odds[1] * (e === 1 ? 0.88 : 1) ? 1 : o9 < T.odds[0] * (e === -1 ? 1.12 : 1) ? -1 : 0, o9 < T.odds[0] * 0.5); } /* 正在衝出去打：看衝的這群人打不打得贏；下面的守不守得住照算 */ else if (at) { z.seen = g.t; z.at = at; z.hit = P.threat() ? g.t : z.hit ?? -99; z.f = o; const e = z.d; turn(z, o > T.odds[1] * (e === 1 ? 0.88 : 1) ? 1 : o < T.odds[0] * (e === -1 ? 1.12 : 1) ? -1 : 0, o < T.odds[0] * 0.5); }
      else if (g.t - z.seen > T.keep[1]) { z.d = null; z.f = null; z.at = null; z.hit = -99; } else if (z.at && !P.bases().includes(z.at)) { z.d = null; z.at = null; }
      { // 守不守得住（下排要不要給救急的牌）：跟上面同一批人、同一把尺，只多算旁邊的碉堡；來一兩個也算。n：第幾波（停 keep 秒以上再來才算下一波）
        const w = S.guard; if (hb) { if (w.d == null) w.n++; w.seen = g.t; const v = F.length ? F.reduce((a, u) => a + R.D.units[u.k].cost * (0.35 + 0.65 * u.hp / u.max), 0) : cm9 ? cm9.v : 0, tw = g.blds.reduce((a, b) => a + (b.o === P.o && b.k === 'tur' && b.up && near(b, hb, 300) ? T.tur * b.hp / b.max : 0), 0); const far9 = L.some(u => u.sal && !near(u, hb, 430)), o9 = far9 ? (F.length ? P.odds(L.filter(u => !u.sal || near(u, hb, 430)), F) : R.clamp(L.reduce((a, u) => a + (u.sal && !near(u, hb, 430) ? 0 : R.D.units[u.k].cost), 0) / Math.max(1, v), 0, 9)) : o; /* 衝出去、人在遠處的不算守家的 */ w.f = v > 0 ? o9 + tw / v : 9; const e = w.d; turn(w, w.f > T.odds[1] * (e === 1 ? 0.88 : 1) ? 1 : w.f < T.odds[0] * (e === -1 ? 1.12 : 1) ? -1 : 0, w.f < T.odds[0] * 0.5); } else if (g.t - w.seen > T.keep[1]) w.d = w.f = null;
      }
    }
    function go() { // 現在打過去：四級，過了線再多一點才換
      const z = S.go, out = P.out(), L = out.length ? out : P.team('def').filter(u => !u.tour && !u.post && !u.air), r = sure(L), b = [K.sure.lo, K.sure.mid, K.sure.hi]; let lv = z.lv; while (lv < 3 && r >= b[lv] + T.edge) lv++; while (lv > 0 && r < b[lv - 1] - T.edge) lv--; if (lv === z.lv) z.want = lv; else if (z.want !== lv) { z.want = lv; z.wantT = g.t; } else if (g.t - z.wantT >= T.flip) z.lv = lv; z.q = r;
    }
    S.look = () => { S.fray = fray(); if (P.lost) { if (P.lost.t !== S.lostT) S.left = P.army().filter(u => !u.air).length; S.lostT = P.lost.t; } front(); home(); go(); S.t = g.t; };
    S.tell = () => (S.front.d == null ? '' : T.say[S.front.d + 1]); // 戰況那行字
    S.who = d => T.who[(d ?? 0) + 1]; // 家裡、出門前用的說法
    S.holds = () => S.guard.d == null || S.guard.d >= 0; // 沒人來、或守得住
    S.away = () => g.t - Math.max(S.lostT, X.lossT ? X.lossT() : -99) < T.sore; // 主力剛被打散：這段時間不催人去做雜事
    S.fresh = () => { const n = P.army().filter(u => !u.air).length - (S.left ?? 0); return S.away() && n >= T.more && S.go.lv > 1 ? n : 0; }; // 剛打輸，但援兵到了幾個、而且現在打過去划算（0＝不算）
    S.agree = q => { if (P.me && T.out9.includes(q.id) && S.away() && !(S.fresh() && !['again', 'dive'].includes(q.id)) /* 躲在外面的騷擾隊等不到援兵 */) return false; const F = S.front.d, H = S.home.d, w = T.way[q.id]; return !w || !((w[0] === 'front' ? F : H) === -w[1]); }; // 這個按鈕能不能發亮：佔上風時不亮「拉回」，撐不住時不亮「壓上」
    return S;
  }
  const api = { make }; if (node) module.exports = api; else root.SIT = api;
})(this);
