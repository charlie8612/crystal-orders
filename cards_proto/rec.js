// 對局紀錄自動回傳（12-29 使用者：「你要讓你看得到才對，不然我們怎麼討論」）
//   內容：種子＋每一次按了什麼（跟「複製這場的紀錄」同一份），再加每 EVERY 秒一張快照：每隻兵在哪、屬於哪一團、標題和三張指揮卡寫什麼。重播偶爾對不上，看某一秒以快照為準。
//   什麼時候送：每 PUSH 秒、暫停、打完、切走分頁。同一場一直蓋同一份。只有正式網址會送；沒有名字、帳號、裝置編號。
//   開關：暫停頁「回傳對局紀錄」，預設開。送不出去就算了，不影響遊戲。
(root => {
  const HOST = 'game.charliecarol.com', EVERY = 3, PUSH = 45, MAX = 420, KEY = 'cards-rec'; let get = null, id = '', cur = null, S = [], last = -99, sent = 0, dirty = false, busy = false, on = true, fails = 0;
  try { on = localStorage.getItem(KEY) !== '0'; } catch {}
  const r = Math.round, live = () => on && (location.hostname === HOST || api.test), api = root.REC9 = { get on() { return on; }, test: null, EVERY };
  api.set = v => { on = !!v; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch {} return on; };
  const shot = ({ g, P, X }) => { const m = X.scene, L = X.scenes || []; return [+g.t.toFixed(1), r(g.p[0].gold), m ? `${m.title}｜${m.where}` : '', L.map(z => z.line).join('／'), X.hot.map(q => (q ? `${q.two ? ['②', '③'][q.two - 2] : ''}${q.name}${q.dim ? '（暗）' : ''}` : '')).join('／'), (X.trio || []).map(q => q && q.id).join('／'), P.T2 ? `${P.T2.n}${P.T2.fill ? '補' : ''}${P.T2.grd ? '守' : ''}${g.p[0].pocket ? ' 副官拿著 ' + g.p[0].pocket.id : ''}` : '', [P.info.def, P.info.atk, P.info.har].map(v => v || '').join('／'),
    g.units.filter(u => !u.o && !u.dead).map(u => [u.id, u.k, u.k === 'wrk' ? '' : `${u.sq || 'def'}${u.t2 || ''}${u.grd ? '=' : ''}${u.on ? '+' : ''}${u.air ? '^' : ''}`, r(u.x), r(u.y), u.ord ? u.ord.t : '', r(u.hp / u.max * 100)]), g.units.filter(u => u.o && !u.dead).map(u => [u.k, r(u.x), r(u.y)]), g.blds.filter(b => !b.dead).map(b => [b.o, b.k, r(b.x), r(b.y), b.up ? 1 : 0])]; };
  const pack = async s => { if (!root.CompressionStream) return [new Blob([s]), 0]; const z = new Blob([s]).stream().pipeThrough(new CompressionStream('gzip')); return [await new Response(z).blob(), 1]; };
  api.flush = async () => { if (!cur || !dirty || busy || !live() || fails > 3) return; busy = true; dirty = false; sent = Date.now(); const { g, code } = cur, key = id; try { const [b, z] = await pack(JSON.stringify({ rec: code(), snap: S })), u = `/rec?id=${key}&z=${z}&t=${r(g.t)}&e=${encodeURIComponent(g.over || '')}&v=${encodeURIComponent((root.CARDS || {}).ver || '')}`; if (api.test) await api.test(u, b); else { const q = await fetch(u, { method: 'POST', body: b, keepalive: b.size < 6e4 }); if (!q.ok) throw 0; } fails = 0; } catch { fails++; dirty = true; } busy = false; };
  api.start = f => { get = f; };
  const beat = () => { try { const c = get && get(); if (!c || !live()) return; if (!cur || cur.g !== c.g) { cur = c; id = `${Date.now()}-${Math.random().toString(36).slice(2, 10).padEnd(8, '0')}`; S = []; last = -99; sent = Date.now(); dirty = false; } cur = c; const g = c.g; if (g.t - last >= EVERY && S.length < MAX) { last = g.t; S.push(shot(c)); dirty = true; } if (dirty && (Date.now() - sent > PUSH * 1e3 || g.over)) api.flush(); } catch {} };
  setInterval(beat, 1000); document.addEventListener('visibilitychange', () => { if (document.hidden) api.flush(); }); api.beat = beat;
})(window);
