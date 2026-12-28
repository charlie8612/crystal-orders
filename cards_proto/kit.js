// 開場帶哪 8 張、特別牌第一次出現時教一次。只有畫面；規則在 pool.js，資料在 cards.js。
//
// 換畫面的人看這裡：這一版新加的東西（X＝pick.js 的 make() 回傳的那個；X 上原本的欄位和方法都還在、意思不變）
//   X.hot[i].cls      這格算哪一類：'atk' 進攻、'def' 防守、'side' 分兵、'aid' 支援、'card' 特別牌自己的動作。中文名在 K.pool.name[cls]
//   X.hot[i].line     上排的出擊、騷擾也是用同一種格式（name／art／line／cost／v／t0），平常沒開打也會有；格子仍可能是 null，離開後先空 1.2 秒
//   X.hot[i].cost()   上排大多不用錢；大於 0 時牌面要寫出來（養家的出擊會用到）
//   X.hit(i) === 'aim'  上排的出擊、騷擾按了要再選路或選地點：X.aim 有東西、選項畫在下排，選的時候一樣呼叫 X.choose(第幾個)，-1 取消
//   X.touch(i)        手指按住、滑鼠停在上排第 i 格時呼叫（按著就一直叫，一次管 0.9 秒）：這段時間那格不換。要重播的話同時 note('t', i)
//   X.trio[i].deck    有值＝特別牌（deck.id 是牌的代號、圖是 'c_' + id）；沒有＝一般牌
//   X.lower.mine(q)   這張是不是開場自己帶的（想在牌上做記號時用）
//   X.lower.odds(q, 情況分數)  這張牌現在的機率拆成四塊 { card, fit, lean, link, p }；X.sees9() 是現在所有候選 { E, F, A, C }，每筆 [情況分數, 牌]
//   X.upper.pool()    上排現在的池子（Map：id → { q, w 多合用, c 類別, sp 是不是特別牌的 }）。除錯和量測用，畫面不需要
//   g.dk.pool         這一場有沒有用新的兩排（沒選種族＝沒有，X.upper、X.touch 就不存在）；g.dk.own[0] 是我帶的 8 張（Set），null＝整族都會來
//   R.make(…, { decks: [我的 8 張, 對手的 8 張] })  開場把牌組交進去；KIT.opt([我的族, 對手的族]) 會幫你組好（我的讀存檔、電腦用預設）
//   K.kits[族]        預設 8 張；K.kitN 張數；K.ops[id] 一般牌 [名字, 圖, 做什麼, 什麼時候用]；K.teach[id] 特別牌 [做什麼, 什麼時候用]
//   KIT.of(族)        玩家現在帶的 8 張；KIT.good(族, 清單) 合不合規矩；KIT.fill(族, 清單) 沒選滿就補滿；KIT.may(族) 可以帶的特別牌；KIT.king(id) 是不是王牌（最多一張）
//   KIT.html()／KIT.draw(族)     開始頁那一塊：先放進去，選了種族再呼叫 draw
//   KIT.ui(g, X, 時鐘, 可不可以操作)  每次更新畫面叫一次：第一次看到的特別牌教三秒（#teach 那塊字，牌上加 data-teach）；KIT.reset() 重新開始時收掉
//   localStorage      'cards-kit' 帶的牌、'cards-taught' 教過的牌；不能存也不會壞，只記到關掉網頁
(function () {
  const K = window.CARDS, DECK = window.DECK, all = DECK.all, mem = {}, store = { get(k) { try { return localStorage.getItem(k) ?? mem[k] ?? null; } catch { return mem[k] ?? null; } }, set(k, v) { mem[k] = v; try { localStorage.setItem(k, v); } catch {} } }; // 不能存（無痕模式）就只記到關掉網頁
  const king = id => !!all[id] && all[id].type === 'king', may = r => DECK.list.filter(c => K.may(r, c)).map(c => c.id), okId = (r, id) => !!K.ops[id] || may(r).includes(id), N = K.kitN;
  const nameOf = id => (all[id] ? all[id].name : K.ops[id][0]), artOf = id => (all[id] ? 'c_' + id : K.ops[id][1]), tell = id => (all[id] ? K.teach[id] : [K.ops[id][2], K.ops[id][3]]), TYPE = { unit: '兵', spell: '魔法', build: '房子', king: '王牌' };
  const good = (r, l) => Array.isArray(l) && l.length === N && new Set(l).size === N && l.every(id => typeof id === 'string' && okId(r, id)) && l.filter(king).length < 2; // 存的東西壞了、改版後牌不見了：用預設
  const load = () => { try { return JSON.parse(store.get('cards-kit') || '{}') || {}; } catch { return {}; } }, of = r => { const l = load()[r]; return (good(r, l) ? l : K.kits[r]).slice(); }, save = (r, l) => { const q = load(); q[r] = l; store.set('cards-kit', JSON.stringify(q)); };
  const fill = (r, l) => { const out = l.slice(); for (const id of [...K.kits[r], ...Object.keys(K.ops), ...may(r)]) if (out.length < N && !out.includes(id) && !(king(id) && out.some(king))) out.push(id); return out; }; // 沒選滿：用預設的補
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'), cell = (id, on, edit) => `<button data-k="${id}" class="${on ? 'on' : ''}${king(id) ? ' king' : ''}"${edit ? ` aria-pressed="${on}"` : ''}><canvas width="96" height="96"></canvas><b>${nameOf(id)}</b></button>`;
  let H = null, seen = null; const paint = box => { if (window.HUD && window.HUD.on) return; for (const b of box.querySelectorAll('[data-k]')) b.firstChild.getContext('2d').drawImage(H.pic(artOf(b.dataset.k)), 0, 0, 96, 96); };
  const saying = id => { const c = all[id], t = tell(id); return `<b>${nameOf(id)}</b>${c ? `<i>${TYPE[c.type]}，${c.cost} 元</i>` : ''}<span>${esc(t[0])}</span><span class="w">用在：${esc(t[1])}</span>`; };
  const KIT = { of, good, fill, may, king, nameOf };
  KIT.opt = pair => ({ decks: [K.kits[pair[0]] ? of(pair[0]) : null, K.kits[pair[1]] ? K.kits[pair[1]].slice() : null] }); // 電腦照同一套規則，帶那一族的預設
  // ---------- 開始頁：選了種族，下面就列出帶哪 8 張；不想選直接按開始 ----------
  KIT.html = () => '<div id="kit"></div>';
  KIT.draw = r => {
    const box = document.getElementById('kit'); if (!box) return; const on = !!K.kits[r], page = document.getElementById('box'); for (const q of page.querySelectorAll('.how:not(.race)')) q.hidden = on; box.hidden = !on; if (!on) return;
    const l = of(r), sp = l.filter(id => all[id]), op = l.filter(id => !all[id]); let cur = null; box.innerHTML = `<div class="kh"><b>帶的牌</b><small>點一下看說明</small><button class="chg">換牌</button></div><div class="kg">${sp.map(id => cell(id)).join('')}</div><p class="ks"></p>`; paint(box);
    const say = id => { cur = id === cur ? null : id; for (const b of box.querySelectorAll('[data-k]')) b.classList.toggle('see', b.dataset.k === cur); box.querySelector('.ks').innerHTML = cur ? saying(cur) : `<span>一般牌：${op.length ? op.map(nameOf).join('、') : '沒帶'}</span><span class="w">練兵、工兵、兵營、掃描人人都有，不用帶</span>`; }; say(null); for (const b of box.querySelectorAll('[data-k]')) b.onclick = () => say(b.dataset.k); box.querySelector('.chg').onclick = () => edit(r);
  };
  // ---------- 換牌頁：一頁看完，點一下加、再點一下拿掉 ----------
  function edit(r) {
    let l = of(r); const own9 = id => (K.lend[r] ? K.kits[r].includes(id) : all[id].race), ids = [...may(r).filter(own9), ...may(r).filter(id => !own9(id))], html = () => `<h1 class="k1">換牌<small></small></h1><div class="kg ed">${ids.map(id => cell(id, l.includes(id), true)).join('')}${Object.keys(K.ops).map(id => cell(id, l.includes(id), true)).join('')}</div><p class="ks"></p><div class="pair"><button class="alt" id="kd">用預設</button><button class="go" id="go">好了</button></div>`;
    H.show(html(), () => { save(r, fill(r, l)); H.back(); }); const box = document.getElementById('box'); paint(box); const ks = box.querySelector('.ks');
    const ui = (msg, id) => { for (const b of box.querySelectorAll('[data-k]')) { const on = l.includes(b.dataset.k); b.className = `${on ? 'on' : ''}${king(b.dataset.k) ? ' king' : ''}${b.dataset.k === id ? ' see' : ''}`; b.setAttribute('aria-pressed', on); } box.querySelector('small').textContent = `${l.length}/${N} 張`; ks.innerHTML = (msg ? `<em>${msg}</em>` : '') + (id ? saying(id) : '<span>點一下加進來，再點一下拿掉</span><span class="w">沒選滿也可以，會用預設的補滿</span>'); }; ui();
    for (const b of box.querySelectorAll('[data-k]')) b.onclick = () => { const id = b.dataset.k; let m = ''; if (l.includes(id)) l = l.filter(q => q !== id); else { const k = king(id) && l.find(king); if (k) { l[l.indexOf(k)] = id; m = `王牌只能帶一張，換掉${nameOf(k)}`; } else if (l.length >= N) m = '滿了，先拿掉一張'; else l.push(id); } H.snd('sel'); ui(m, id); };
    document.getElementById('kd').onclick = () => { l = K.kits[r].slice(); H.snd('sel'); ui('換回預設的 8 張'); };
  }
  // ---------- 教一次：圖＋做什麼＋什麼時候用，看三秒，不擋手指 ----------
  let el = null, now = null; const SHOW = 3, learnt = () => (seen = seen || new Set((store.get('cards-taught') || '').split(',').filter(Boolean)));
  const off = () => { if (now) for (const b of document.querySelectorAll('[data-teach]')) delete b.dataset.teach; now = null; if (el) el.hidden = true; };
  KIT.reset = off; KIT.forget = () => { seen = new Set(); store.set('cards-taught', ''); };
  KIT.ui = (g, X, clock, live) => {
    if (!el) return; if (now && (clock - now.t > SHOW || clock < now.t || g.over || (X.first && !X.open))) off(); if (now) { const i = X.trio ? X.trio.findIndex(q => q && q.deck && q.deck.id === now.id) : -1; for (const k of [0, 1, 2]) { const b = document.getElementById('o' + k); if (k === i && !X.aim) b.dataset.teach = 1; else delete b.dataset.teach; } return; }
    if (!live || !g.deck || !X.trio || X.aim || X.sos || (X.first && !X.open)) return; const q = X.trio.find(q => q && q.deck && K.teach[q.deck.id] && !learnt().has(q.deck.id)); if (!q) return; const id = q.deck.id, t = K.teach[id]; learnt().add(id); store.set('cards-taught', [...learnt()].join()); now = { id, t: clock };
    const c = el.firstChild.getContext('2d'); c.clearRect(0, 0, 128, 128); c.drawImage(H.pic('c_' + id), 0, 0, 128, 128); el.children[1].innerHTML = `<b>新牌：${nameOf(id)}</b><span>${esc(t[0])}</span><span class="w">用在：${esc(t[1])}</span>`; el.hidden = false; KIT.ui(g, X, clock, live);
  };
  KIT.mount = h => {
    H = h; const s = document.createElement('style'); s.textContent = `#kit{margin:0 0 10px}#kit[hidden]{display:none}.kh{display:flex;align-items:center;gap:8px;margin-bottom:6px}.kh b{font-size:16px;font-weight:900}.kh small{font-size:14px;flex:1}.kh button{min-height:44px;padding:0 18px;border-radius:9px;font-weight:900;background:#fff;color:#1b4fa8;box-shadow:inset 0 0 0 2px var(--blue)}.kg{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}.kg button{position:relative;display:grid;justify-items:center;gap:1px;padding:5px 1px 4px;border-radius:9px;background:#fff6;box-shadow:inset 0 0 0 2px #24152233}.kg canvas{width:46px;height:46px}.kg b{font-size:14px;line-height:18px;font-weight:900;white-space:nowrap}.kg .king b{color:#8a5300}.kg .see{background:#fff;box-shadow:inset 0 0 0 3px #241522}.kg.ed{grid-template-columns:repeat(4,minmax(0,1fr))}.kg.ed button{opacity:.62;padding:3px 1px 2px}.kg.ed canvas{width:44px;height:44px}.kg.ed .on{opacity:1;background:#fff;box-shadow:inset 0 0 0 3px #2f7df0}.kg.ed .on::after{content:'';position:absolute;right:5px;top:5px;width:9px;height:15px;border:solid #2f7df0;border-width:0 4px 4px 0;transform:rotate(42deg)}.kg.ed .see{opacity:1}#box .ks{min-height:66px;margin:8px 0 0;font-size:15px;line-height:1.35;word-break:keep-all;overflow-wrap:anywhere}.ks b{font-weight:900;font-size:16px}.ks i{font-style:normal;font-size:14px;margin-left:8px;color:#5a3a1c}.ks span{display:block}.ks .w{color:#5a3a1c}.ks em{font-style:normal;font-weight:900;color:#a3121f;display:block}#box .ed~.ks{min-height:86px}.k1 small{font-size:18px;margin-left:10px}#box h1.k1{font-size:28px;margin-bottom:8px}#box .pair .go,#box .pair .alt{margin:0;height:50px}
#teach{position:absolute;z-index:4;left:50%;translate:-50% 0;top:60px;width:max-content;max-width:min(94%,460px);display:grid;grid-template-columns:64px 1fr;gap:10px;align-items:center;padding:7px 14px 7px 8px;border-radius:12px;background:#fff8ea;color:#241522;box-shadow:0 0 0 4px #ff7ad1,0 5px 0 4px #0005;pointer-events:none;line-height:1.3}#teach[hidden]{display:none}#teach canvas{width:64px;height:64px}#teach b,#teach span{display:block}#teach b{font-weight:900;font-size:17px}#teach span{font-size:15px;font-weight:700;word-break:keep-all;overflow-wrap:anywhere}#teach .w{color:#8a2a63}.op[data-teach]{outline:5px solid #ff7ad1;outline-offset:-1px}@media(max-width:759px){#teach{top:auto;bottom:206px;max-width:calc(100% - 20px)}#teach span{font-size:14px}}
.hc em{font-style:normal}.hc:not(.none) em{display:none}.hc[data-c]:not(.none) em{display:inline-grid;place-items:center;position:absolute;left:4px;top:-9px;height:19px;padding:0 7px;border-radius:7px;font-size:13px;font-weight:900;background:#241522;color:var(--kc,#fff)}.hc[data-c=atk]{--kc:#ff9d6e}.hc[data-c=def]{--kc:#8fc1ff}.hc[data-c=side]{--kc:#d9b0ff}.hc[data-c=aid]{--kc:#d8f58c}.hc[data-c=card]{--kc:#ff9bdc}`; document.head.append(s);
    el = document.createElement('div'); el.id = 'teach'; el.hidden = true; el.setAttribute('role', 'status'); el.innerHTML = '<canvas width="128" height="128"></canvas><div></div>'; document.getElementById('stage').append(el);
  };
  window.KIT = KIT;
})();
