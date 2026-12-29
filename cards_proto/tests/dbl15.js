// 存錢開始後一秒內再點同一張：不算取消（真人試玩：新手以為沒按到又按一次）。過了一秒再點才取消。node tests/dbl15.js <p|d>
const { C, note, end, open } = require('./lib.js'), S = require('./states15.js'), m = process.argv[2] || 'p';
(async () => { const T = await open(m === 'p' ? { phone: true, w: 390, h: 844 } : { w: 1280, h: 800 }), { E, tick } = T; await S.prep(T); const want = () => E(() => __c.X.want && __c.X.want.name);
  for (const r of ['吃', '養', '疊']) for (const gap of [.2, .5, .8]) { await S.set(T, '不夠_' + r); const i = await E(() => __c.X.trio.findIndex(q => q && !q.dir && !q.sub && q.cost() > 0)); await T.tap('#o' + i); await tick(.05); const a = await want(); C('點了開始存', !!a, [r, i]); await tick(gap); await T.tap('#o' + i); await tick(.05); C('一秒內再點，還在存', await want() === a, [r, gap, a, await want()]); await tick(1.2); await T.tap('#o' + i); await tick(.05); C('過一會再點，就取消', !(await want()), [r, gap, await want()]); }
  note('三族各點三次'); await T.close(); end(); })();
