// 最多六顆按鈕（P13，待辦 98）：下排三張、上排三顆，按下去就做，位置由副官挑。這裡只管畫面這一層：放哪裡、為什麼、在地圖上標出來。
// 開關：SIX9.on。關著＝跟以前完全一樣；網址加 ?six=1 打開來看。
// 位置以 q.place = { x, y, where, why } 為準（控制部門給；沒有地點是 null）。還沒有給的，先用現成的地點清單裡副官評最高的那個頂著，字也用清單裡的。
(root => {
  const ASK = new URLSearchParams(location.search), S = root.SIX9 = { on: ASK.get('six') === '1', real: false }, memo = new WeakMap();
  const low = L => L.reduce((m, z, i) => ((z.w ?? 9e9) < (L[m].w ?? 9e9) ? i : m), 0), val = v => (typeof v === 'function' ? v() : v), say = v => String(val(v) || '').split('，')[0];
  // 這張牌會放哪裡。一秒最多重算一次
  S.place = (q, X, t) => { if (!q || q.sub) return null; if ('place' in q) { S.real = true; return val(q.place) || null; } if (!q.dir) return null; const m = memo.get(q); if (m && Math.abs(t - m.t) < 1) return m.p; let p = null;
    try { if (q.pit) { const s = X.spots()[0]; p = s && { x: s.x, y: s.y, where: s.name || '最近的礦', why: '離家最近' }; } else { const L = q.pins ? q.pins() : q.deck ? null : X.lanes(), s = L && L[q.pins ? low(L) : 1], z = s && (s.to || s); if (z && z.x != null) p = { x: z.x, y: z.y, where: String(s.name || say(s.what) || '他那邊'), why: s.name ? say(s.what) || say(s.more) : '走中路' }; } } catch { p = null; } memo.set(q, { t, p }); return p; };
  // 規則那邊還會問「放哪裡」：照副官評最高的那個直接答，不讓玩家看到第二步
  S.done = X => { const a = X.aim; if (!a) return 'none'; let i = 0; if (a.sub === 'tech') i = Math.max(0, [0, 1, 2].findIndex(k => X.labs()[k])); else if (a.pit) i = 0; else i = a.list ? X.best() : 1; X.aimT = -99; return X.choose(i); };
})(window);
