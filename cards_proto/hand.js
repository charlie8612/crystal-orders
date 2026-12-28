// 一手牌的三步，每一族可以改寫自己要的那幾步；沒寫的照預設走。新種族從這裡接：
//   HAND.race.族的代號 = { deal(C), rest(C, 沒選的), chosen(C, run) }，三個都可以不寫。加一個新檔案、放在 pick.js 後面載入就好（K.race 也要有這一族的名字）。
//
// 1. deal(C)          這一手三張怎麼產生。回傳 1～3 張牌的陣列。預設＝C.base()。可以拿 C.base() 的結果再改，也可以完全自己組。
// 2. rest(C, 沒選的)   選了一張之後、或時間到沒選（C.picked 是 null），剩下的牌怎麼處理。回傳要留到下一手的那幾張（原本第幾格就還在第幾格）。預設＝全部丟掉。
// 3. chosen(C, run)   選了之後發生什麼。run() 是預設做法：付錢、照牌上寫的做；回傳 null＝成功，字串＝做不到的原因。這一步要把它原樣回傳。可以在前後加東西、做兩次、或不做。
//
// C 裡面有：g、P（副官）、X（選牌）、o（哪一邊）、p（這一邊的錢和狀態）；mem 是這一邊自己的小抽屉，整場都在，想記什麼放這裡；
//   C.base()        預設的三張                       C.one(已經有的牌)  照下排的機率再抽一張，不會跟已經有的重複
//   C.saving        正在存錢的那張（deal 要記得放進去，不然等於取消存錢）      C.kept  上一手留下來的（C.base() 已經放好了）
//   C.picked        剛選的那張（rest、chosen 才有）      C.lane  選了哪條路或哪個地點
// 規矩：亂數只用 g.rand()，時間只用 g.t，不然重播會對不上。戰術頁（三分鐘一次）和上排的動作不走這三步。急事（P10）還是可以把留著的牌換成守得住的。
// 養家的「放著會長大」是更早寫的，還在 pick.js 的 GR 那條路，不走這裡。
(function (root) {
  const HAND = { race: {}, of: r => HAND.race[r] || null };
  if (typeof module !== 'undefined') module.exports = HAND; else root.HAND = HAND;
})(this);
