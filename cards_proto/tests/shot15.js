// 每種狀態擺出來、拍照、再真的按下去看發生什麼。node shot15.js <p|q|d|n|s> <輸出資料夾> [只跑哪幾個，逗號]
const { C, note, end, open } = require(__dirname + '/lib.js'), fs = require('fs'); const [m = 'p', OUT = 'out', only] = process.argv.slice(2); fs.mkdirSync(OUT, { recursive: true });
const SZ = { p: [390, 844], q: [360, 640], d: [1280, 800], n: [1024, 700], s: [844, 390] }[m];
const S = require('./states15.js');
(async () => { const T = await open({ phone: m === 'p' || m === 'q' || m === 's', w: SZ[0], h: SZ[1], dpr: m === 'd' || m === 'n' ? 1 : 2 }), { E, tick, p } = T; await S.prep(T);
  for (const [n, st] of Object.entries(S.list)) { if (only && !only.split(',').includes(n)) continue; const ok = await S.set(T, n); if (!ok) { console.log(n, '擺不出來'); continue; }
    const see = await S.see(T); await p.screenshot({ path: `${OUT}/${m}_${n}.png` }); const act = []; for (let i = 0; i < 3; i++) { await S.set(T, n); act.push(await S.press(T, i)); }
    console.log(`${n}\n` + [0, 1, 2].map(i => `   ${i + 1} ${see[i]}  =>  ${act[i]}`).join('\n')); }
  await T.close(); end(); })();
