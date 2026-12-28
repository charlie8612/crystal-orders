// 所有數值都在這裡。距離＝世界單位（一格 20），時間＝秒，錢＝水晶。
(function (root) {
  const T = (wrk, gun, fast, art, bld) => ({ wrk, gun, fast, art, bld }); // 打在誰身上，一下多少血
  const D = {
    C: 20, GX: 50, GY: 31, buildRange: 260, popBase: 40, popExp: 20, popMax: 80,
    start: { gold: 200, workers: 5 },
    eco: { perOre: 2, trip: 4, load: 6, rate: 1.5 }, // 一趟固定 4 秒、帶回 6 → 每個工兵每秒 1.5；金礦雙倍
    units: {
      wrk: { name: '工兵', tip: '自己會採礦，每 4 秒帶回 6。蓋房子也是他去。', cost: 50, time: 5, hp: 40, spd: 60, r: 6, sight: 100, supply: 0 },
      gun: { name: '槍兵', tip: '便宜的主力。剋突襲車，怕砲車。', cost: 50, time: 4, hp: 70, spd: 42, r: 8, range: 110, every: 0.6, hit: T(6, 6, 12, 6, 6), sight: 150, supply: 2, good: ['fast'], pri: {} },
      fast: { name: '突襲車', tip: '跑最快，會自己繞路。剋砲車和工兵，怕槍兵。', cost: 75, time: 6, hp: 180, spd: 78, r: 9, range: 10, every: 0.7, hit: T(24, 12, 12, 36, 6), sight: 150, supply: 3, good: ['art'], raider: true, pri: { art: 200, wrk: 90 } },
      art: { name: '砲車', tip: '射最遠，轟人群和建築。怕突襲車貼近，要有人保護。', cost: 150, time: 12, hp: 170, spd: 30, r: 10, range: 200, min: 40, every: 2.5, hit: T(16, 32, 16, 16, 48), splash: 24, shell: 260, sight: 190, supply: 6, need: 'lab', good: ['gun'], pri: { gun: 60 } },
    },
    blds: {
      hq: { name: '主基地', tip: '被拆掉就輸了。', cost: 0, time: 1, hp: 2400, w: 3, h: 3, sight: 220, base: true, makes: ['wrk'], hit: T(8, 8, 8, 8, 0), range: 160, every: 0.6 },
      exp: { name: '分基地', tip: '多一個礦區可以採，兵力上限 +20。中間的金礦賺雙倍。', cost: 200, time: 20, hp: 1000, w: 3, h: 3, sight: 180, base: true, makes: ['wrk'] },
      bar: { name: '兵營', tip: '練兵的地方。多蓋幾座，就能同時練更多兵。', cost: 100, time: 10, hp: 600, w: 3, h: 3, sight: 120, makes: ['gun', 'fast', 'art'] },
      lab: { name: '研究所', tip: '蓋好以後，這一格就變成砲車。', cost: 150, time: 15, hp: 400, w: 3, h: 3, sight: 120, need: 'bar' },
      tur: { name: '碉堡', tip: '會自動射擊。看得到的地方都能蓋。', cost: 100, time: 8, hp: 450, w: 2, h: 2, sight: 180, hit: T(12, 12, 12, 12, 0), range: 150, every: 0.6, far: true },
    },
    ups: { inc: { name: '升級採集', tip: '工兵每趟帶更多水晶，收入 +25%。按下去馬上生效。', cost: [100, 175, 275, 400], gain: 0.25, time: 0 },
      atk: { name: '升級武器', tip: '所有兵和碉堡的傷害 +10%。按下去馬上生效。', cost: [200, 300, 400, 500], gain: 0.1, time: 0 },
      spd: { name: '升級引擎', tip: '突襲車速度 +12%。', cost: [100, 150, 200], gain: 0.12, time: 0 } }, // 採集升滿後，同一個按鈕變成武器
    cards: { ups: ['inc', 'atk'], units: ['wrk', 'gun', 'fast', 'lab', 'art'], blds: ['bar', 'tur', 'exp'] },
    events: [{ at: 240, gold: 200, pop: 20, name: '補給 +200', text: '補給到了！雙方各 +200，兵力上限 +20（最高 80）' }],
    overload: { at: 300, dps: 32, name: '核心過載', warn: 262, warnText: '5:00 起雙方主基地會自己掉血，基地比較多的掉得慢一半', text: '核心過載！主基地開始掉血，基地多的掉得慢' },
    map: {
      rocks: [[0, 6, 4, 2], [8, 6, 7, 2], [13, 8, 2, 5], [13, 18, 2, 6], [0, 22, 8, 2], [0, 0, 3, 3], [9, 0, 4, 3], [14, 28, 4, 3], [18, 8, 4, 2], [18, 21, 4, 2], [23, 13, 4, 5]],
      sites: [
        { name: '主基地', main: true, hq: [5, 14], ore: [[0, 12], [0, 14], [0, 16], [0, 18]] },
        { name: '分礦', hq: [4, 25], ore: [[0, 25], [0, 27]] },
        { name: '金礦', gold: true, hq: [23, 25], ore: [[23, 30]] },
      ],
      keep: [[8, 13, 8, 5]], rally: [11, 15],                                        // 正門要留路；新兵集合點
      slow: [[15, 10, 22, 11]],                                                      // 突襲車繞路時會避開中央
    },
    styles: {
      rush: { name: '快攻：開場就蓋兵營，一分鐘殺過來', scout: 999, waves: [[36, 300], [80, 450], [130, 700], [190, 1000]], workers: t => (t < 52 ? 6 : t < 85 ? 8 : 16), mix: t => [['gun', 0.8], ['fast', t > 80 ? 0.35 : 0]], order: [['bar'], ['inc', q => q.t > (q.foeExp ? 62 : 50)], ['exp', q => q.t > (q.foeExp ? 80 : 62)], ['bar', q => q.t > 88], ['inc', q => q.t > 105], ['lab', q => q.t > 120], ['bar', q => q.t > 130]] },
      macro: { name: '先擴張：早早開分礦，後面兵很多', scout: 60, waves: [[150, 800], [200, 1200]], workers: t => 18, mix: t => (t < 110 ? [['gun', 0.8], ['fast', 0.15]] : [['gun', 0.5], ['fast', 0.2], ['art', 0.3]]), order: [['bar', q => q.W >= 7], ['exp', q => q.W >= 8], ['inc', q => q.V >= 100], ['tur', q => q.V >= 100], ['bar', q => q.t > 75], ['inc', q => q.t > 80], ['lab', q => q.t > 105], ['bar', q => q.t > 125], ['inc', q => q.t > 130]] },
      tech: { name: '科技：早早蓋研究所，用砲車推過來', scout: 50, waves: [[108, 600], [160, 900], [212, 1200]], workers: t => (t < 50 ? 8 : 16), mix: t => [['gun', 0.55], ['fast', t > 120 ? 0.15 : 0], ['art', 0.35]], order: [['bar', q => q.W >= 6], ['lab', q => q.V >= 50 && q.W >= 7], ['exp', q => q.t > 52 && q.V >= 100], ['inc', q => q.t > 66], ['bar', q => q.t > 90], ['inc', q => q.t > 100], ['bar', q => q.t > 125], ['inc', q => q.t > 135]] },
    },
    diffs: {
      easy: { name: '新手', think: 3, react: 6, inc: 0.8, first: 135, adapt: 0.3, bold: 1.3, flee: 0.35, noGold: true, maxUp: 2, maxSend: 8, desc: '收入八折，135 秒後才會打過來' },
      normal: { name: '普通', think: 1.5, react: 3, inc: 1, first: 36, adapt: 0.8, bold: 1.1, flee: 0.6, desc: '跟你一樣的規則' },
      hard: { name: '困難', think: 0.8, react: 1.5, inc: 1.15, first: 34, adapt: 1, bold: 1.05, flee: 0.6, raid: 2, desc: '收入多 15%，會派突襲車偷你的工兵' },
    },
    hints: [ // 新手第一分鐘：做到就換下一條，後面的先做了，前面的就跳過
      { id: 'wrk', text: '點「工兵」：多一個人採礦，錢來得更快', when: (g, R, n) => R.workers(g, 0) < 7 && !n.bar },
      { id: 'bar', text: '點「兵營」，再點基地旁邊的空地', when: (g, R, n) => !n.bar },
      { id: 'gun', text: '點「槍兵」，練 3 個。按住不放可以連續練', when: (g, R, n) => R.has(g, 0, 'bar') && n.army < 3 && g.t < 150 },
      { id: 'inc', text: '點「升級採集」：每個工兵都多賺 25%', when: (g, R, n) => g.p[0].lv.inc < 1 && n.army > 0 },
      { id: 'order', text: '點地圖任何地方，全軍就走過去打', when: (g, R, n) => n.army >= 3 },
    ],
    advice: [ // 之後看情況提醒，一次一條，同一條隔 50 秒才會再出現
      { id: 'cap', text: '兵力滿了：進攻，或多開一座分基地', when: (g, R, n) => R.pop(g, 0) >= R.popMax(g, 0) - 1 },
      { id: 'rich', text: '錢太多了：再蓋一座兵營，同時練更多兵', when: (g, R, n) => g.p[0].gold > 320 && n.bars < 5 },
      { id: 'exp', text: '點「分基地」，再點發亮的礦區，收入會跳一大段', when: (g, R, n) => g.t > 62 && n.bases < 2 && g.p[0].gold > 90 },
      { id: 'art', text: '他有很多砲車：練突襲車，點突襲車再點砲車', when: (g, R, n) => n.foe.art >= 2 && n.foe.art * 2 >= (n.foe.gun || 0) * 0.6 && n.fast < 3 },
      { id: 'gun', text: '他有很多槍兵：蓋研究所，用砲車轟', when: (g, R, n) => (n.foe.gun || 0) >= 6 && n.art < 1 && g.t > 90 },
      { id: 'fast', text: '他有很多突襲車：多練槍兵', when: (g, R, n) => (n.foe.fast || 0) >= 4 && n.gun < 6 },
      { id: 'scout', text: '還不知道對面在做什麼：派一台突襲車去看看', when: (g, R, n) => g.t > 80 && !g.p[0].ghosts.size && n.fast > 0 },
      { id: 'gold', text: '中間的金礦賺雙倍，兵夠了就去開', when: (g, R, n) => g.t > 130 && n.bases === 2 && n.army > 8 && g.p[0].gold > 180 },
    ],
    intro: '<h1>晶礦戰線</h1><p>採礦、蓋房、練兵，拆掉對面的主基地就贏。一場大約 5 分鐘。</p><ul class="rps"><li><b>槍兵</b> 剋 <b>突襲車</b></li><li><b>突襲車</b> 剋 <b>砲車</b></li><li><b>砲車</b> 剋 <b>槍兵</b></li></ul><p>黑的地方看不到，要派兵去看才知道對面在做什麼。</p><!--seg-->',
    demoSeed: 40, demoStyle: 'macro',
  };
  if (typeof module !== 'undefined') module.exports = D; else root.DATA = D;
})(this);
