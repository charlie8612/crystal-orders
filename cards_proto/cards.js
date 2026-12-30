// 三選一版的資料：數值調整、三隊兵、每個選項會做的事、開局、科技、電腦的打法。兵種和建築的基本數值在 data.js。
(function (root) {
  const D = typeof module !== 'undefined' ? require('../rts_proto/data.js') : root.DATA, U = D.units, B = D.blds;
  // 大地圖：左右各四個礦、三條路線（上、中、下）。要在 sim.js 之前載入
  D.GX = 108; D.GY = 66; D.map = { // 一次看不完的大地圖：左右各五座礦（轉 180 度對稱）、三條大路、中間有岔路和隘口
    rocks: [[0, 20, 7, 2], [13, 20, 9, 2], [0, 45, 7, 2], [13, 45, 9, 2], [20, 22, 2, 5], [20, 40, 2, 5], [24, 0, 3, 7], [23, 56, 3, 10], [28, 29, 4, 8], [36, 24, 3, 4], [36, 38, 3, 4], [45, 28, 4, 10], [42, 15, 6, 3], [39, 47, 7, 3], [29, 44, 5, 3], [27, 13, 2, 5], [38, 3, 3, 6], [50, 19, 2, 5], [34, 54, 3, 6], [47, 53, 3, 5], [50, 3, 3, 4], [10, 12, 4, 2], [30, 50, 2, 3]],
    sites: [{ name: '主基地', main: true, hq: [5, 31], ore: [[0, 29], [0, 31], [0, 33], [0, 35]] }, { name: '天然礦', hq: [5, 53], ore: [[0, 52], [0, 54], [0, 56]] }, { name: '側翼礦', hq: [9, 5], ore: [[8, 0], [11, 0], [14, 0]] }, { name: '前哨礦', hq: [32, 19], ore: [[31, 14], [34, 14]] }, { name: '金礦', gold: true, hq: [41, 60], ore: [[41, 65], [44, 65]] }],
    keep: [[18, 27, 8, 13]], rally: [19, 32], slow: [[24, 21, 60, 24]],
  };
  Object.assign(D.eco, { load: 8, rate: 2, ore: 760, basic: 4, basicT: 8 }); // 一塊水晶採得到多少（金礦兩倍），挖完就沒了
  D.start.gold = 450; D.start.workers = 6; D.squad = 0; /* 開場沒有守軍 */ Object.assign(D, { buildRange: 9999, popBase: 60, popExp: 30, popMax: 160 });
  { const r = f => (a, b) => Math.round(f(a, b) * 1e10) / 1e10; D.math = { sin: r(Math.sin), cos: r(Math.cos), atan2: r(Math.atan2), exp: r(Math.exp), log: r(Math.log) }; } // 不同瀏覽器算出來的最後一位會不一樣：捨掉，紀錄才能在別台機器上一模一樣重播
  D.showGood = true; D.free = true; /* 每一隻照自己的速度走 */ D.fear = 34; D.fearArmy = 125; D.calm = 130; D.prey = 110; /* 先打兵，再打工兵，最後拆建築 */ D.shelter = 5; D.dash = { spd: 1.45, hurt: 0.55, time: 7 }; // 游擊隊衝刺：快多少、受幾成傷、幾秒
  U.gun.spd = 51; U.fast.spd = 94; U.art.spd = 37; // 地圖大，走快一點
  U.fast.hit.wrk = 17; // 衝車兩砲一個工兵
  // 工兵：衝車貼到 34 才發現、大軍 125 就躲進基地停工，走遠到 130 才敢出來；一座基地只躲得下 5 個，其他的繼續挖
  D.panic = 170; D.panicT = 4; // 有工兵被打死，這個距離內的都去躲幾秒
  D.smart = { k: 36, good: 40, low: 1.6, focus: 8, over: 20, near: 0.8, walk: 0.8, out: 40, stick: 16 }; // 會戰挑目標：k 剋制、low 殘血、focus 集火、over 避免浪費子彈
  D.cover = { r: 110, cut: 0.1 }; // 掩體：碉堡旁邊的兵少受一成傷
  U.fast.name = '衝車'; U.fast.tip = '跑最快，剋砲車和工兵，怕槍兵。';
  D.loot = 25; // 每打掉一個工兵，搶到的錢（主力、騷擾、空投都算）
  D.events = []; // 以前 5:00 兩邊各送 300、8:30 各送 500。使用者 12-29：突然有錢很不合理，拿掉；沒有礦就是沒有錢
  Object.assign(D.overload, { at: 660, warn: 615, warnText: '11:00 起雙方主基地會自己掉血，基地多的掉得慢一半' }); D.ups.inc.cost = [175, 300, 450]; D.ups.inc.gain = 0.2; /* 所有升級最高 3 級 */ D.ups.atk.cost = [250, 400, 600, 800, 1000]; D.ups.arm = { name: '升級護甲', cost: [250, 400, 600, 800], gain: 0.07, time: 0 };
  // 科技：同一種錢，但要花時間、一次只能研究一項，越後面越貴。三條路線各兩級，每一級都多一種「本來做不到的事」
  D.units.art.shell = 300; // 砲彈飛多快（《晶礦戰線》是 260）。260 的時候打出去兵看到就躲開，瞄準時圈內有兩三個、真的打到只剩一個，帶砲來也打不掉碉堡。再快到 320，混編守碉堡會比不蓋還差
  D.tech = { cost: [150, 200, 250, 300, 350, 400], stimSpd: 1.25, stimRate: 0.66, heal: 7, longGun: 1.3, podSpd: 175, flak: 1.6, drop: [5, 8], dropMin: 4 /* 不到這麼多就不飛：一兩個丟過去是白送（12-29 使用者看到只投了一個） */, dropCost: 20 /* 剛好打光一個礦的工兵就好，不是拿來拆主堡的（12-29 使用者；以前 8、12 個，40 元） */ };
  D.split = { w: 0.12, a: 0.08 }; // 每種兵分開升：武器每級傷害 +12%，護甲每級少受 8%，各 3 級封頂
  for (const k of ['gun', 'fast', 'art']) for (const [t, n] of [['w', '武器'], ['a', '護甲']]) D.ups[t + k] = { name: U[k].name + n, cost: [150, 225, 325], time: 0, say: v => `${U[k].name}${n} +${v}${v > 2 ? '，升滿了' : ''}` };
  Object.assign(D.ups, {
    stim: { name: '強化藥劑', tech: true, max: 2, need: 'lab', time: 14, done: ['藥劑完成：槍兵射得更快、跑得更快', '急救完成：全軍沒挨打時會自己回血'] },
    siege: { name: '重砲', tech: true, max: 2, need: 'lab', time: 14, done: ['重砲完成：可以練砲車了', '長砲管完成：砲車射程多三成'] },
    drop: { name: '空投', part: 0.5, /* 科技價錢打幾折 */ tech: true, max: 2, need: 'lab', time: 14, done: ['空投完成：可以把兵直接丟到他後面', '大運輸艇完成：一次載 8 個，落地先衝刺'] },
  });
  // 練兵快一點；主基地自己也會開火，早早衝過來要付出代價
  U.wrk.cost = 90; /* 太便宜的話貪經濟沒有風險 */ U.wrk.time = 6; B.bar.time = 8; B.lab.cost = 100; B.lab.time = 8; B.exp.time = 28; B.exp.cost = 300; B.tur.time = 9; B.tur.hp = 420; B.tur.hit = { wrk: 18, gun: 18, fast: 18, art: 18, bld: 0 }; /* 12-29 使用者：碉堡好爛（以前 340 血、打 9）。兩座能打光 6 個槍兵，對 12 個換 3 個（tools/sim/fort.js） */ B.exp.hp = 1200; B.hq.hp = 2400; D.razeAll = true; D.loseTech = true; D.mend = { wait: 6, rate: 0.012 }; /* 沒被打 wait 秒後，每秒回幾成：一波沒拆掉，八十幾秒就補滿 */ B.hq.tip = '所有基地都被拆光才算輸。'; /* 12-29 使用者：主堡血太多（以前 7000），一波夠多的兵要偷得掉一座；改成拆光所有主堡才贏 */ B.hq.hit = { wrk: 5, gun: 5, fast: 5, art: 5, bld: 0 }; B.bar.hp = 600;
  D.bell = 0.07; D.bellUp = 3.5; Object.assign(B.exp, { hit: B.hq.hit, range: B.hq.range, every: B.hq.every, quiet: true }); // 躲進基地的工兵會一起開火；敲鐘時三倍半。分基地要有工兵躲著才會開火
  D.watch = [[37, 11], [38, 33], [37, 51]]; D.watchR = 230; D.watchN = 8; B.post = { name: '哨塔', hp: 240, w: 1, h: 1, cost: 0, time: 0, sight: 0 }; /* 打得掉，倒了就不再示警、不能重蓋（12-30 使用者）。八個槍兵約三秒 */ // 哨塔：大部隊過半場就示警，小隊抓不到
  Object.assign(U.gun, { cost: 70, worth: 50 }); Object.assign(U.fast, { cost: 110, worth: 75 }); Object.assign(U.art, { cost: 160, worth: 150 }); /* worth：一隻兵自己閃躲、挑誰打的時候算多重（sharp.js 那幾支、sim.js 的 aim），那套是照舊價錢學出來的；只漲價，不能讓牠們變膽小、或變成放著工兵不打 */ // 12-29 使用者：產兵太快，一上去就拆光。一張牌的價錢差不多，隻數少一隻（K.lot），所以一隻比較貴（以前 50、75、150）
  U.wrk.squad = [4, 1.2]; // 一批工兵：基本幾秒、每多一個加幾秒
  const S = {
    def: { id: 'def', name: '保守', color: '#4f9dff', group: '守軍', does: '守住自己的基地，哪裡被打就去哪裡' },
    har: { id: 'har', name: '騷擾', color: '#c98bff', group: '騷擾隊', does: '繞路去打他的工兵，打掉一個搶 25 元，打不過就溜' },
    atk: { id: 'atk', name: '進攻', color: '#ff9d42', group: '主力', does: '走選好的那條路推過去' },
    drop: { id: 'drop', name: '空投', color: '#7ff5e4', group: '空投隊', does: '落地先打工兵，再拆基地' },
  };
  // steps：這個選項會做的事，每一步是 [種類, 對象, 數量]。par：每一步同時開始，不用等前一步
  const C = {
    o_push: { name: '槍車齊練', par: true, steps: () => [['units', 'gun', 3], ['units', 'fast', 1], ['march', '', 1]] },
    o_mass: { name: '爆兵', par: true, steps: () => [['build', 'bar', 1], ['units', 'gun', 3]] },
    o_boom: { name: '加班採礦', par: true, steps: () => [['wrk', 'wrk', 3]] },
    o_drag: { name: '拉扯消耗', par: true, steps: () => [['units', 'gun', 3], ['units', 'fast', 1]] },
    o_creep: { name: '前線紮營', par: true, steps: () => [['build', 'bar', 1], ['build', 'tur', 1], ['units', 'gun', 2]] },
    gun: { name: '槍兵', multi: true, steps: () => [['units', 'gun', K.lot.gun]] },
    fast: { name: '衝車', multi: true, steps: () => [['units', 'fast', K.lot.fast]] },
    art: { name: '砲車', multi: true, steps: () => [['units', 'art', K.lot.art]] },
    wrk: { name: '補工兵', steps: () => [] },                                                        // 幾個由空位決定
    exp: { name: '開礦', par: true, steps: () => [['wrk', 'wrk', 4], ['build', 'exp', 1]] },          // 練工兵和蓋下一座礦是同一件事
    camp: { name: '蓋兵營', steps: () => [['build', 'bar', 1]] },
    wall: { name: '碉堡', steps: () => [['build', 'tur', 2]] },
    fort: { name: '前線堡壘', steps: (st, full) => (full ? [['build', 'tur', 2]] : [['build', 'bar', 1], ['build', 'tur', 1]]) },
    tech: { name: '研究科技', steps: () => [] },                                                     // 研究哪一條由玩家選
    scout: { name: '偵察', steps: st => (st === 'atk' ? [['scan', 'hq', 1]] : [['units', 'gun', 2]]) },
    all: { name: '總動員', steps: () => [] },
    o_greed: { name: '大開礦', par: true, steps: () => [['wrk', 'wrk', 3]] },
    o_raid: { name: '車隊騷擾', par: true, steps: () => [['units', 'fast', 3], ['wrk', 'wrk', 1]] },
    o_rush: { name: '搶先練兵', par: true, steps: () => [['units', 'gun', 5], ['march', '', 1]] },
    o_wall: { name: '碉堡穩守', par: true, steps: () => [['build', 'tur', 2], ['units', 'gun', 2], ['wrk', 'wrk', 1]] },
    o_tech: { name: '科技直上', par: true, steps: () => [] },
    o_full: { name: '戰術', par: true, steps: () => [] }, // 兵力滿的時候用：只做不用人口的部分
  };
  // way：方向，同一手三張一定不同方向。戰術：0:40 第一次，之後每三分鐘選一次。馬上送一點東西，再加 90 秒的加成。m＝傾向（正：進攻、負：發育防守）；need：什麼時候才會出現
  const open = {
    greed: { way: 'eco', m: -1, gain: 50, perk: '90 秒內開礦省 50', slot: 0, kind: 'eco', art: 'exp', name: '大開礦', line: '＋3 工兵，沒有兵', more: '錢最多，怕早打', beat: '他把錢拿去開礦，兵比較少：趁早打過去，或偷他的工兵' },
    raid: { way: 'har', m: 0.7, gain: 1, buf: { spd: 0 }, perk: '90 秒內衝車每隊多 1 台', slot: 0, kind: 'har', art: 'fast', name: '車隊騷擾', line: '＋3 衝車 1 工兵', more: '拖慢他，怕碉堡', beat: '他會一直來偷工兵：礦區放碉堡，多練槍兵' },
    rush: { way: 'atk', m: 1, gain: 1, need: c => c.nb < 2, perk: '90 秒內槍兵每隊多 1 個', slot: 1, kind: 'atk', art: 'go', name: '搶先練兵', line: '＋5 槍兵', more: '兵先多，錢會慢', dir: true, beat: '他先練一大批兵：先守住，他後面會沒錢' },
    wall: { way: 'def', m: -0.7, gain: 1, perk: '90 秒內碉堡多 1 座', slot: 1, kind: 'army', art: 'tur', name: '碉堡穩守', line: '2 碉堡 2 槍兵 1 工兵', more: '擋搶攻，出擊晚', beat: '他把錢蓋成碉堡：前期別硬打，多開礦，再用砲車轟' },
    tech: { way: 'tech', m: -0.2, gain: 50, need: c => c.lab, perk: '90 秒內研究省 50', slot: 2, kind: 'spy', art: 'lab', name: '科技直上', line: '研究一條＋3 槍兵', more: '能力最早，兵少', sub: 'tech', beat: '他把錢花在研究，兵比較少：研究好之前打過去' },
    push: { way: 'atk', m: 1, buf: { spd: 0.15, atk: 0.1 }, need: c => c.nb > 1, perk: '90 秒內部隊跑快 15%、傷害 +10%', kind: 'atk', art: 'go', name: '槍車齊練', line: '＋3 槍兵 1 衝車', more: '這一波跑得快、打得重', dir: true },
    mass: { way: 'army', m: 0.5, buf: { train: 0.4 }, perk: '90 秒內練兵快 40%', kind: 'army', art: 'bar', name: '爆兵', line: '送 1 座兵營＋3 槍兵', more: '兵海，要有錢' },
    boom: { way: 'eco', m: -0.8, buf: { inc: 0.25 }, perk: '90 秒內收入 +25%', kind: 'eco', art: 'inc', name: '加班採礦', line: '＋3 工兵', more: '賺最快，怕騷擾' },
    drag: { way: 'atk', m: 0.4, buf: { def: 0.12, heal: 0.04 }, need: c => c.army > 5, perk: '90 秒內少受 12% 傷害，沒打架會補血', kind: 'atk', art: 'poke', name: '拉扯消耗', line: '＋3 槍兵 1 衝車', more: '適合邊打邊退' },
    creep: { way: 'atk', m: 0.6, buf: { atk: 0.05 }, need: c => !c.fort && c.army > 3, perk: '新兵從前線出來，傷害 +5%', kind: 'atk', art: 'fort', name: '前線紮營', line: '送前線堡壘＋2 槍兵', more: '離他家近，好施壓', dir: true, pins: true },
  };
  const tech = {
    stim: { name: '藥劑', art: 'stim', lv: [['槍兵射快、跑快', '適合早點打'], ['沒挨打就回血', '越打越耐打']] },
    siege: { name: '重砲', art: 'art', lv: [['可以練砲車', '剋槍兵、拆建築'], ['射程多三成', '碉堡打不到你']] },
    drop: { name: '空投', art: 'ship', lv: [['兵丟到他礦區', '載 5 個，怕碉堡'], ['一次載 8 個', '落地先衝刺']] },
  };
  const K = {
    sharp: true, // 每一隻兵下完命令之後，再自己看一步（sharp.js）；false＝整場都用舊的副官
    ver: '0.11', S, C, open, tech,
    pitCrew: 180, pitFlat: true, /* 從頭到尾同一個價錢，斷收入也不降（12-30 使用者） */ pitLean: 8, /* 斷收入這麼多秒，開礦才變特價 */ // 開礦一口價＝基地 300＋180：缺幾個工兵都補滿，價錢不跟著工兵人數跳（12-29 使用者說看不懂為什麼一直變）
    // 打不打得贏（P9）：沒看到的兵也算一份（這時候一般人有多少兵，乘 part），比兵力、誰剋誰、升級、看過的碉堡、到目前誰賺。far：差好幾倍時再加重。賺的機會 mid 以上寫「稍微佔上風」（hi 以上是最有把握的，只用來決定哪一格發亮，字一樣），lo 以下寫「他比較強」，中間是「差不多」。
    // 這些數字是機器人整場對局量出來的；改了兵、副官或平衡，要重跑 tests/claim.js（FIT=1 會重新算一組）
    sure: { part: 0.8, base: 400, grow: 1.4, top: 850, mix: { gun: 0.65, fast: 0.35 }, size: 0.65, far: 2, good: 2.1, up: 0.32, tur: -0.08, score: 0.55, c: -0.16, hi: 0.65, mid: 0.57, lo: 0.42 },
    lot: { gun: 3, fast: 2, art: 2 }, // 一張練兵牌（一隊）幾隻（以前 4、3、2）。只寫在這裡：牌、疊家的倍數、副官算價錢、說明的字都讀它
    off: 0.1, offMax: 0.3,           // 同一種兵一次多練幾隊，每多一隊便宜 10%
    train: { gun: 8, fast: 10, art: 14, all: 0.75 }, batch: 300, perBar: 9, incFast: 80, incSee: 3.4, // perBar：每秒收入每多幾元就建議多一座兵營（以前 13）；incFast：升級採集幾秒內回本就常常發到，incSee 是那時的權重（以前最多 1.8）。 一隻要練幾秒：牌上隻數越多就練越久（以前不管幾隻，一隊都是 7、8、11 秒，疊家和養家一次六隻也一樣快）。all：總動員快多少（幾倍時間）。一座兵營一次只練一隊，整隊一起出來；總動員時每座兵營最多花 batch 元
    pick: { life: 10, read: 6, grace: 0.45, gap: 0.45, sos: 20, most: 6, leave: 4, same: 0.85, flat: 0.6, twice: 0.3, fill: 1.2, firm: 18, small: 0.5, redrop: 9, pity: 1, blank: 1.2, stay: 2, won: 45, chase: 20, flip: 5, hit: 100, stay2: [2, 0.2], bold: 2.4, route: 40, every: 180, last: 90, few: 5, aid: 25, warn: [0.6, 50] }, // flip：同一格意思相反的兩張至少隔幾秒；hit：家裡來了多少錢的兵算被打，牌要換成能守的；blank：上排一張離開後那格空幾秒；stay：至少停幾秒；won：打贏後幾秒內下排都容易給出擊；chase：上排的「趁勝追擊」只給這幾秒；stay2：空投至少留幾個、幾成看家，傾向超過 bold 就不留
    // 三選一：一手牌幾秒（選了、取消、存錢、選地點都不會改）、出事換牌後至少留幾秒看（一手最多一次）、換牌後幾秒內點的算剛才那張、選完隔多久、警報多久才能再換、一次最多幾隊、出擊留幾個守家；route 幾秒後選主路線；工兵少於 few 個時，補一個只要 aid 元
    // 傾向：選一張牌就往進攻（正）或發育防守（負）加分，舊的先打折；分數越高，出擊騷擾越容易發到，越低就越多經濟和碉堡
    // 被砲車轟（待辦 44）：值不值得衝看 dive.js 的 worth()。good 以上寫「划算」，even～good 寫「硬換」，even 以下只給「退出射程」
    // near 多近的人一起去、keep 砲車幾秒沒消息就當作走了、mem 沒看到他走就記得幾秒、wait 挨轟幾秒後副官自己決定（sure 以上去衝，不到就退）、auto 退開之後幾秒再決定一次、time 最多衝幾秒、tidy 砲車沒了再收拾幾秒
    siege: { good: 1, even: 0.6, near: 520, keep: 9, mem: 30, wait: 1.2, auto: 3, sure: 1.1, time: 40, tidy: 6 },
    mood: { keep: 0.85, max: 3, go: 1.8, win: 0.6, give: { gun: 0.7, fast: 0.7, art: 0.7, all: 1, camp: 0.5, fort: 1, go: 0.8, poke: 0.8, duo: 0.8, raid: 0.5, slip: 0.5, drop: 0.5, press: 0.8, join: 0.6, wall: -1, wrk: -0.8, inc: -0.8, exp: -1, tech: -0.3, wgun: 0.4, wfast: 0.4, wart: 0.4, agun: 0.1, afast: 0.1, aart: 0.1, push: 0.8, meet: 0.5, charge: 0.5, trade: 1, dive: 0.5, turn: 0.5, back: -0.8, cede: -0.6, pull: -0.6, save: -0.3, redo: 0.8, focus: 0.8 },
      pull: { go: 2.2, poke: 2, duo: 2, raid: 1.7, slip: 1.7, drop: 1.5, fort: 1.4, press: 1.4, join: 1, gun: 0.3, fast: 0.3, art: 0.3, all: 0.6, camp: 0.2, wgun: 0.4, wfast: 0.4, wart: 0.4, wrk: -0.8, inc: -1.2, tech: -0.4, wall: -1.5 }, cls: [-0.9, 0.2, 1.1],
      // 連動：選了左邊這張，接下來兩手右邊這些比較容易出現（倍率）。沒列到的照常，什麼牌都還是有機會
      next: { camp: { gun: 1.7, fast: 1.7, art: 1.5, all: 2 }, gun: { go: 1.5, poke: 1.5, camp: 1.4, wgun: 1.8 }, fast: { raid: 1.9, duo: 1.6, slip: 1.6, wfast: 1.8 }, art: { poke: 1.8, go: 1.4, wart: 1.8 }, fort: { go: 1.7, poke: 1.7, gun: 1.4, join: 1.4 }, go: { gun: 1.5, fast: 1.4, all: 1.6, slip: 1.8, camp: 1.4 }, poke: { slip: 2, gun: 1.4, fast: 1.4, press: 1.6 }, raid: { go: 1.6, fast: 1.5, exp: 1.2 }, wall: { inc: 1.6, wrk: 1.4, tech: 1.6, art: 1.4 }, inc: { wrk: 1.6, camp: 1.4 }, wrk: { inc: 1.5, wall: 1.3 }, exp: { wall: 1.6, wrk: 1.5, inc: 1.3 }, tech: { gun: 1.4, art: 1.6, drop: 1.8, camp: 1.3 }, drop: { drop: 2.5, go: 1.7, raid: 1.6, poke: 1.6 }, scan: { go: 1.5, raid: 1.5, drop: 1.4 }, all: { go: 2, poke: 1.6, duo: 1.6 } }, chain: 2, floor: 0.12 },
    har: { go: [1.4, 2], r: 190, pass: 230 },    // 騷擾隊繞路時，身邊的敵人多到幾倍就掉頭（前半段、後半段）；r＝看多遠；pass＝換邊時要離敵人多遠
    bite: 4.5,                       // 游擊隊衝到工兵旁邊，至少咬幾秒才考慮撤
    gate: { at: 540, max: 6 },       // 到他門口收攏一次：離目標多近停下來、最多等幾秒
    meet: 700,                       // 進攻時離目標多近才停下來會合（更早就是路上，各走各的）。他家門口的兵和碉堡大約打得到 350，留一倍
    pack: 190, lag: 4,               // 出擊後才練好的兵：湊到多少錢就出發，最多等幾秒
    vow: { bt: 1.5, bd: 20, bn: 0.35, bs: 1.6, /* 往回走就要講：看最近幾秒、往後走幾步算退、前面有幾成的人在退、講完留幾秒 */ near: 620, see: 330, lost: 4, gone: 8, wait: 20, deep: 15 }, // deep：停在他碉堡前面，幾秒內可以按「照樣衝進去」。玩家按的命令做到底（plan.js 的 sally）：離敵人多近的守軍一起衝、多近的敵人算同一場、幾秒看不到人算追丟；靠碉堡守：他走了幾秒算完；按的時候沒有人，最多等幾秒
    duel: { more: 1.35, wait: 0.3, see: 330, tur: 100, fire: 0.6, step: 60, out: 1.3, stare: 2.5, cols: 16, bull: 2, look: 0, fear: { tur: { gun: 0.42, fast: 0.13, art: 0.13 }, base: 0.6 } }, // 正面開打（B3）：比他多幾倍才整隊壓上去；碰到人幾秒後才算（至少過一拍）；算他多少人時看多遠；一座碉堡抵多少錢；幾成的人打得到就不再往前；每半秒往前推幾步；拉扯時他比我多幾倍才拉開；兩邊互看幾秒不開火就要決定壓上或退；開打前排開時一排最多幾個；玩家按了壓上而且比附近的人多幾倍，就邊走邊打不停。look：往前推的隊伍要不要「看一步」（0＝不要，大家照隊形一起往前，不然前後散成兩截）。fear：守家的「看一步」時怕挨打的程度打幾折，靠著碉堡（三種兵分開：射手會往後躲，衝獸和砲獸站定）／只靠基地。1＝照常往後躲，守方會幾乎全贏；太小就跟著對手走出碉堡射程，碉堡等於白蓋，純射手一場都守不住
    scan: 75, allMin: 150, maxBar: 6, maxTur: 6, maxPlans: 6,
    styles: { // 電腦的五種打法：pre 是選路線前愛選什麼、dig 是什麼時候開第二座礦（幾秒後、有幾個兵、幾座碉堡；有好幾種就隨機挑）
      rush: { open: 'rush', name: '單礦前壓', like: { go: 0.6, poke: 0.6, duo: 0.8, gun: 0.6, fast: 0.4, exp: -0.4 }, brave: 0.85, pre: { gun: 1.2, camp: 1.6, wrk: -1, inc: -1 }, dig: [{ at: 75, n: 6 }] },
      macro: { open: 'greed', name: '大開礦', like: { exp: 0.8, inc: 0.8, wrk: 0.6 }, brave: 1.35, pre: { gun: 1.6, camp: 0.6 }, dig: [{ n: 4 }, { n: 4, tur: 1 }, { n: 6 }] },
      tech: { open: 'tech', name: '科技直上', like: { tech: 1.6, drop: 0.8, art: 0.6 }, brave: 1.05, pre: { gun: 0.8, wall: 0.6 }, dig: [{ n: 3, at: 25 }] },
      raid: { open: 'raid', name: '車隊騷擾', like: { raid: 1.6, fast: 0.4 }, brave: 1.1, pre: { fast: 1.2 }, dig: [{ n: 2, at: 15 }] },
      wall: { open: 'wall', name: '碉堡穩守', like: { wall: 0.3, inc: 0.4, exp: 0.4, art: 0.6 }, brave: 1.3, pre: { wall: 1.2, gun: 0.6 }, dig: [{ tur: 2, n: 3 }] },
    },
    diffs: { // 12-29 使用者：電腦跟人用同樣的按鈕、同樣的副官和規則。難度差三件事：收入幾倍（inc，使用者說可以拿來分難度）、想多久、多常按錯。wait：每次選擇之間想幾秒。slip：多常隨便選。calm：幾秒前不會主動打過來。feed：電腦是吃家的時候，幾成的手會想到要餵（沒寫就是每一手都想）
      easy: { name: '新手', wait: [5, 8], slip: 0.45, inc: 0.8, calm: 120, feed: 0.5, desc: '收入八折，想很久，前兩分鐘不會打過來' },
      normal: { name: '普通', wait: [2.4, 4.4], slip: 0.12, inc: 1, calm: 0, desc: '規則和收入跟你一樣，偶爾按錯' },
      hard: { name: '困難', wait: [0.8, 1.6], slip: 0, inc: 1.1, calm: 0, desc: '收入多一成，出手很快' },
    },
  };
  // ---------- 三個種族（設計文件第 7 節「細節」那一列）：要調的數字全在這裡 ----------
  D.blds.rack = { name: '架子', tip: '手上的牌放在這裡養（裝飾，打不到）。', cost: 0, time: 1, hp: 1, w: 1, h: 1, sight: 0 };
  K.race = D.race = {
    names: ['debt', 'grow', 'haul'],
    coat: { eat: 'debt', raise: 'grow', stack: 'haul', rope: 'haul' }, // 新種族穿哪一族的皮：吃家＝饕餮、養家＝草木、疊家＝石龜
    fresh: ['eat', 'raise', 'stack', 'rope'], // 新的三個種族（第四版）：吃家、養家、疊家；撿家沒過關、只留在程式裡（開始頁不出現）。規則在 trio.js、eat.js、raise.js、stack.js、rope.js，電腦怎麼想在 wit.js
    beat: 6,                         // 節拍：離上一次消化或長大不到幾秒，這一手就不再算
    kit9: ['inc', 'tech', 'up', 'wall', 'all'], // 新三族先只用普通的牌（種族牌第二階段才做）
    eat: { id: 'eat', name: '吃家', /* 字在 racetext.js */ color: '#ff9a4d',
      max: 2, hold: 1, more: { gun: [1, 2], fast: [1, 2], art: [0, 1] }, far: 1.38, bite: 62, spd: 1.28, quick: 0.84, splash: { r: 24, part: 0.32, most: 2 }, tough: [0.84, 0.7], // 一隊最多吃幾張（只給畫面看，規則本來就是兩張）；空幾手（以前 2：越餵越沒有工兵和採集可以選，餵比不餵還差）；吃一口、兩口多幾隻；射程幾倍、衝車咬多遠；速度幾倍、出手間隔幾倍；濺多大圈、幾成傷、最多幾個；吃一張／兩張別的，受傷剩幾成
      val: { far: 1.18, spd: 1.14, splash: 1.18, tough: [1.18, 1.4] } }, // 副官估輸贏時，有本事的兵大約值幾倍（量出來的）
    raise: { id: 'raise', name: '養家', /* 字在 racetext.js */ color: '#a6d94f',
      grass: ['gun', 'fast', 'wrk', 'inc'], tree: ['art', 'wall'], size: ['小', '中', '大', '特大'], // 三步的、四步的（只在程式裡這樣叫，畫面上不寫）
      beat: 0, // 養家自己的節拍：離上一次長大不到幾秒，這一手就不長。0＝每選一次都長（字怎麼寫就怎麼做）
      gun: [2, 4, 5], fast: [1, 3, 4], art: [2, 2, 3, 4], artHp0: 0.75, wrk: [0, 1, 1], inc: [0.2, 0.22, 0.25], wall: { n: [2, 2, 3, 3], hp: [0.85, 1, 1.25, 1.25], far: [1, 1, 1.08, 1.08] }, // 每一步的份量
      small: true, // 選不會長的牌（救急、蓋兵營、科技）不算一手：另外兩張不長也不謝。防「一直墊便宜的」
      tall: { hp: [0.85, 1, 1.25, 1.25], far: [1, 1, 1.08, 1.08], train: [1, 1, 1, 1] }, // sim.js 蓋房子用，跟上面 wall 同一組數字
      stomp: { r: 40, sec: 1.5, every: 15 }, rack: { at: [7, 3] } }, // 踩苗：多近、站幾秒、整排幾秒一次；三棵苗離主基地幾格、間隔幾格
    rope: { id: 'rope', name: '撿家', line: '對手沒買的那張，繩子一拉就是你的', how: '右邊那格是對手手上的牌。點了先付一半，他這一手沒買走，東西馬上到你家；他買走了，錢全退。再點一次可以剪斷', beat: '被套住的牌會發亮：不想給就買走。他的錢這時卡在繩子上，正好去打', color: '#5fc6d8',
      down: 0.5, front: 3, least: 4, veil: 1.2 }, // 訂金付幾成（拉到再補另一半）；主力在外面有幾個以上，拉來的兵就從主力旁邊出來（0＝一律從家裡）；繩子至少掛幾秒；右邊那張不見時先蓋幾秒
    stack: { id: 'stack', name: '疊家', /* 字在 racetext.js */ color: '#c79bff',
      kinds: ['gun', 'fast', 'art', 'wrk', 'inc', 'wall'], // 哪些會疊
      mult: [1, 1.3, 1.6], after: 'rest' }, // 連著選第 1、2、3 次，各拿到平常的幾倍；選滿之後：rest＝那種先不出現，要先選一張別的（again＝從第 1 次再來、stay＝一直是最高倍，量過才選 rest）
    wit: { wait: 5, pile: 0.45, beat: { on: 1, least: 250, tur: 2, wall: 1.6, tech: 1.6, art: 1, from: 700, bad: 3, early: 60, inc: 1.2, back: 80 }, taste: { gun: 0.5, fast: -0.4 }, fear: { on: 1, tur: 200, most: 1.2, wall: 1.6, eco: 0.8, dig: 250, near: 150, card: 0 }, stack: { size: 2, later: [0.5, 0.35, 0.1] }, tied: 0.6, belly: 0.8, grown: 0.5, post: 190, // 電腦：對上撿家至少想幾秒；被套住的、他練不出來的、他正在養的，各加幾分；對上吃家主力停在中線後面多遠
      eat: { far: [0.6, 0.55], spd: 0.55, splash: 0.6, tough: 0.4, slot: [0.3, 0.45, 0.6], last: 1.5, good: 2.6, miss: 0.35, two: 0.05, more: 1.5, pull: 0.2 },
      raise: { size: 1.6, wait: 0.7, lost: 0.6, ripe: 0, idle: 0, near: 1.2 }, rope: { now: 0.4, front: 0.9, busy: 0.4, odds: 0.7, wait: 0.5, lock: [0.15, 1.2] } }, // 撿家：到貨不用等值幾分；落空＝晚幾秒才買得到自己那張；錢卡在繩子上
    rich: { at: 600, small: 250, use: 0.7, most: 4, wait: 1.5 }, // 錢超過 at，三張卻都不到 small 元：練兵那張換成一次多練幾隊（花掉手上幾成、最多幾隊、換牌後幾秒才換）
    // 交戰拉長：打在兵、工兵、房子身上的傷害打幾折，tur＝碉堡和基地打兵。有人選種族的場次才用，三族一樣
    long: { unit: 0.5, tur: 0.5, wrk: 1, bld: 0.8, late: { at: 540, warn: 495, dps: 24, warnText: '9:00 起雙方的基地都會自己掉血，基地多的掉得慢一半', text: '基地開始自己掉血，多的那邊掉得慢' } }, // late：打得比較久，所以提早兩分鐘開始掉血、掉得比較快，才不會超過 11 分鐘
    debt: { id: 'debt', name: '借家', line: '錢不夠也能先拿，之後再還', how: '欠著的時候不能再買；去打他的房子可以抵債。欠超過 200，家門口會掛紅旗，他會趁機來打', beat: '他掛紅旗的時候打過去', color: '#ff6b6b',
      start: 250, per: 300,          // 開場的錢；一座還有礦的基地最多欠多少
      flag: [200, 400],              // 欠超過多少掛一面、兩面旗
      back: 0.07,                    // 打他的房子，每一滴血抵多少債
      full: 0.75, deep: 4, crew: 6,  // 練兵牌多半寫「能借多少就多少」（機率）、一張最多幾隊；工兵牌一張最多幾個
      dig: 1.5,                      // 電腦當它的時間過得比較快：早點開礦（只有電腦用）
      sell: 0.8,                     // 拆了賣：拿回幾成
      near: 330, few: 2, calm: 4 },  // 基地旁邊 near 以內有 few 個以上敵兵：先不扣債，走了 calm 秒才恢復
    grow: { id: 'grow', name: '養家', line: '沒選的牌會留著，越放越大', how: '每花 200 元，另外兩張就長大一號；養到特大還不用就會掉', beat: '他家門口的架子看得到牌多大，還小的時候快去打', color: '#a6d94f',
      per: 200, size: ['小', '中', '大', '特大'], // 每花多少錢，另外兩張長一號
      men: [-1, 0, 1, 3],            // 每一號：一隊兵（一批工兵）多幾個
      hp: [0.85, 1, 1.25, 1.5], far: [1, 1, 1.08, 1.16], // 房子一開始就高一點：血幾倍、碉堡射程幾倍
      train: [1, 1, 1.15, 1.3],      // 兵營：練兵快幾倍
      fresh: 1,                      // 開場幾秒內拿到的牌直接是中號
      swap: 15,                      // 最小的幾秒沒人理就免費換
      rack: { at: [7, 3] } }, // 家門口的架子（裝飾）：離主基地幾格、間隔幾格
    haul: { id: 'haul', name: '搬家', line: '打倒的兵，扛回家就換成錢', how: '倒下的敵人會變成一包。會有一個人抱一大疊回家換錢，送完就歸隊；急著用就按「當場拼成兵」。挖礦賺得比別人少一點', beat: '打那個抱一大疊的，整疊都會掉下來', color: '#ffc247',
      inc: 0.88, free: 60,           // 收入打幾折；前幾秒不打折
      part: 0.5, max: 90, stack: 34, // 一包值倒下的兵幾成；疊在一起最多值多少；多近會疊起來
      meld: { per: 100, least: 2, most: 8, near: 430, time: 3, hp: 0.6 }, // 當場拼成兵：幾元拼一個槍兵、最少最多幾個、離主力多近的包裹算數、幾秒拼好、拼好之前的血是幾成
      keep: 40, slow: 0.85, // 幾秒沒人理就消失；扛著走多快
      per: 10, load: 300, sweep: [190, 9], // 幾個兵派一個去扛（至少一個，走回來的路上也算；打進他主基地就一個都不派）；一個人一次最多抱多少錢；抱起第一包後，多近的順便疊上去、最多撿幾秒
      fear: 210, touch: 22, reach: 18, near: 26, far: 900, mine: 90, self: 0.5, // 多近有敵人就不扛；原主人多近算碰到；多近撿得起來；離家多近算到了；離自己人多遠的就不去撿；mine：原主人的兵離多近會順路去碰；self：原主人碰到拿回幾成（全拿回去的話，在自己家打贏他太划算）
      junk: { v: 65, v2: 100, late: 180, every: 26, max: 2, at: [[54, 33], [54, 11], [54, 54]] } }, // 路口的舊貨：值多少、三分鐘後值多少、幾秒一堆、最多幾堆、在哪幾個路口
  };
  // ---------- 兩排牌（設計文件第 7 節「兩排牌各管一件事」）：上排是場上長出來的動作，下排是開場帶來的營運牌。規則在 pool.js，要調的數字全在這裡 ----------
  K.pool = { // 上排：看場上有什麼，就把對應的動作放進池子，抽三個
    // 每個動作算哪一類。三格盡量不同類；開打時「進攻」和「防守」一定各有一張。沒列到的算「支援」，特別牌自己帶來的動作算「特別」
    cls: { atk: ['go', 'press', 'push', 'storm', 'join', 'redo', 'focus', 'trade', 'charge', 'raze', 'meet', 'clash', 'into', 'await'], def: ['back', 'save', 'cede', 'pull', 'duck', 'bell', 'hug', 'fall', 'hback', 'recall', 'rfront'], side: ['turn', 'raid', 'slip', 'duo', 'drop', 'again', 'dive', 'dash', 'poke'], aid: ['newdef', 'newatk', 'meld'] },
    name: { atk: '進攻', def: '防守', side: '分兵', aid: '支援', card: '特別' },
    slot: { raid: 1, slip: 1, duo: 1, drop: 1, poke: 1, bell: 1, more: 0, fw_push: 1 /* 推煙火車是幫忙，不是出兵打：放右格會把進攻擠掉十幾秒 */, /* 急練放左邊（守住）：中間留給敲鐘，右邊留給進攻 */ press: 2, raze: 2, meet: 2,
      mv_drop: 1, mv_go: 1, mv_again: 1, sd_chop: 1, ty_out: 1, ty_go: 1, ty_poke: 1, doll_go: 1, doll_with: 1, fam_esc: 1, tr_load: 1, tr_flee: 1 /* 主力在外面時左邊要留給撤退 */, pt_a: 1, pt_kill: 1 /* 特別牌的雜事放中間，不佔進攻那格 */ }, card9: 8, /* 特別牌的動作不急的話，佔一格最多這麼久就讓一般的命令回來 */ // 固定放哪一格（0 左＝退、1 中＝折衷、2 右＝進攻）；那格有別的就等，不放到別格
    keep9: 2.6, /* 有人在外面叫不回來時，那格原本的牌掛這麼多秒就讓 */ hold: 4,         // 出現之後至少留幾秒，說明的意思也至少這麼久才改。只有玩家按了、真的做不到了、主力打光了才會提早離開
    enter: 0.8,      // 要連續幾秒都在池子裡才拿出來（急的不用等）
    gone: 1.6,       // 真的做不到了：先變淡、寫原因，幾秒後才收
    linger: 60,      // 離開池子但還做得到的，沒有別的可放時最多再留幾秒
    stay9: ['go', 'redo', 'raze', 'raid', 'slip', 'duo', 'drop', 'poke', 'meet'], turn: 20,        // 沒在打的時候，同一格還有別的可選：幾秒輪一張
    again: 25, seen: 0.45, // 幾秒內才看過的那張打幾折（才會輪到別的）
    fill: 0.9, lone: 0.2, // 輪替：合用程度到 fill 才值得換上來；空格到 lone 就放（做得到就給，P12）
    few: 2,          // 剩幾個兵以下又被打，就給救急的
    ring: 5,         // 沒兵又買不起兵的時候，敲過鐘幾秒後可以接著敲（平常要 26 秒；鐘響 14 秒）：這時候只剩這個有用
    errand: ['sd_chop', 'sd_stomp', 'sd_guard', 'ty_poke', 'tr_kill', 'fam_esc', 'doll_eye', 'mv_again', 'stomp'], // 要派兵走開的雜事：正在打、主力剛被打散、正在拆他家的時候不拿出來。新的牌在動作上寫 errand: true 也可以
    swap9: 0.8, /* 換成指揮另一群：舊的那排變暗幾秒就收（每張都已經滿 hold 秒了），新的才接得上 */ sit9: ['clash', 'await'], busy9: 2.6, /* 按完留在原位變暗幾秒，寫正在做什麼；加上換一顆空的 1.2 秒要在四秒內 */ cool: { back: 2.5, hback: 2.5, recall: 2.5, rfront: 2.5, fall: 3, more: 0.5, push: 2.5, pull: 2.5, hug: 3, clash: 3, await: 3 }, // 按過之後幾秒不再出現（沒寫的 5 秒）
    urgent: 4,       // 合用程度到這裡就發亮
    quiet: ['push', 'press', 'storm', 'dash'], // 不主動推薦的，再合用也不發亮（電腦也不會因此去按）：全力壓上在打得贏的時候按，量出來沒有好處
    gap: 0.8, gapWar: 1.4, slow9: 8, late9: 2 /* 倒數比剛才寫的多這麼多秒就要說原因 */, settle: 0.6, /* 說明的意思要連續變了幾秒才改 */ // 比現在這張要緊多少，才換掉它。開打時、上來不到 slow9 秒的，要差到 gapWar：換一次那格就空一秒多，那時候最需要按得到
    fresh: 0.6,      // 換掉後幾秒內按下去不算：同一格換了名字、或整排換成另一群的時候（手是照舊的字按的）
    touch: 0.9,      // 手指碰到的那格，幾秒內不換
    stay: 4,         // 按進攻的時候，家裡超過幾個才叫多的去會合
    home: 3,         // 家裡快沒了：走回去只剩幾秒餘裕，副官就自己帶主力回家
    go: 2.5,         // 電腦：這個動作值幾分以上才按（分數跟下排同一把尺，foe.js 的 rate）
  };
  K.autoCast = { late: 30, back: 60 }; // 特別牌全交給副官（12-29 使用者：法術不要手動放）：買了自己挑時機和位置丟；要選地點的（補貨車停哪、整座搬去哪…）直接用副官最推薦的那個。late：等這麼多秒還沒有好時機，就找個還可以的地方用；back：等這麼多秒都用不上，錢退回來。電腦挑時機用的也是同一套（各牌的 aim2／late）。關掉：K.xCast
  K.hands = typeof location !== 'undefined' && /[?&]hands=1\b/.test(location.search); /* 網址加 ?hands=1 就是手動版（備案） */ // 兵要不要人來控：true＝上排指揮卡、①②③、守家按鈕那一套；false＝全交給副官（使用者 12-30 定案。boss.js 決定誰去哪，chief.js 照著做）
  K.team = { // 兵團（team.js）：① 主力、②③ 從主力分出去的隊
    part: 0.3, min: 2, max: 6, // ② 佔全部的幾成；最少、最多幾個
    lone: 4, // 主力一個都不剩幾秒，側翼就回來當主力
    n3: 20, three: [0.2, 3, 5], wide: 360, // ③：全部有幾個以上才分（14 個就分的話，主力常常只剩 4 個。強弱上 14、20、只分兩團都分不出差別，各 96 場）；佔全部的幾成、最少、最多幾個；跟在主力旁邊多遠
    front: 0.7, art: 0.35, carMax: 12, // 衝車怎麼分由副官看情況（12-29 使用者）：優先去 ② 從側邊切；① 的槍兵和砲車不到他兵力的 front 倍，就留幾台補正面；他的砲車佔 art 以上，留一半在 ① 衝砲車；② 最多 carMax 台
    keep: 3,         // 副官自己分的時候，① 至少留幾個
    home: [0.2, 2, 5, 6], // 「守家」開著：留全部的幾成在家、最少、最多幾個；全部不到第四個數就先不留
    hp: 0.5,         // 血剩幾成以下不去
    rest: 12,        // ② 回來以後休息幾秒再出去
    gap: 8, dive: 1, calm: 3 /* dive：正面打起來幾秒後 ② 就衝。calm：上一趟回來至少躲幾秒 */,          // 隔幾秒才補一次人
  };
  K.main = { // 主力是哪一群（設計文件 P11，sit.js 的 region）
    more: 2, wait: 3, tap: 4, max: 6, // 另一群的人數是現在主力的幾倍、連續幾秒才換人；玩家幾秒內剛按過、正在打的先不換，但最多拖到第幾秒
    quick: 1.5, stick: 15, // 主力在家沒事、外面那群有 more 倍以上：幾秒就換，不等按鈕滿四秒；這樣換過之後幾秒內不換回家裡（外面剩不到 few 個、家裡被打除外）
    calm: 1.5,          // 確定要換群之前這幾秒：不放新的鈕、不改名字，換掉的那排至少看得到這麼久，整排只換一次
    keep: 15,           // 玩家剛按過命令的那群，幾秒內不換（打光了除外）
    few: 3,             // 主力剩不到幾個就可以換人
    trap: [3, 0.35, 900, 10], // 可能被包夾：外面那隊至少幾個、戰力是主力的幾成以上、離多遠以內、幾秒內看到過
    door: 560,          // 離他的基地多近算「在他家門口」
  };
  K.sit = { // 戰局只判斷一次（sit.js）：戰況的字、按鈕的說明、哪一格發亮都看它
    // 主力在外面：公式是量出來的（1300 多次，看 20 秒後賺還是賠）。win：底數、眼前兵比、旁邊每座碉堡（最多算三座）、整體兵力
    win: [-0.42, 0.3, -0.34, 0.69], hi: 0.5, lo: 0.36, // 高於 hi 說佔上風、低於 lo 說快撐不住，中間是難分難解
    face: [0.5, 1.1, 2.5], // 眼前兵比：低於第一個一定是快撐不住；要說佔上風至少要第二個；高於第三個就不說快撐不住
    odds: [0.9, 1.25],     // 家裡：守家的比打過來的，低於第一個說他比較強，高於第二個說稍微佔上風
    tur: 100,              // 守不守得住：旁邊一座滿血的碉堡抵多少元的兵
    least: 3,              // 家裡：來幾個兵以上才算一場仗（一兩個來騷擾的，副官自己會處理，不為了他們換一整排按鈕）
    slack: 0.05, edge: 0.02, flip: 1.2, keep: [5, 9], sore: 25, out9: ['go', 'redo', 'charge', 'again', 'dive', 'raze', 'focus'], more: 3, // out9：剛打輸的 sore 秒內不發亮的（派人出去的）；more：多練好幾個、而且真的比他強，才例外。 slack、edge：翻回去要多過線這麼多；flip：新的答案要連續成立幾秒才換；keep：停火幾秒才算打完（主力、家裡。敵人常常退開幾秒又進來，按鈕不要跟著閃）；sore：主力剛被打散，幾秒內不催人做雜事
    say: ['快撐不住', '難分難解', '佔上風'], who: ['他比較強', '跟他差不多', '稍微佔上風'],
    way: { pull: ['front', -1], push: ['front', 1], join: ['front', 1], focus: ['front', 1], press: ['front', 1], clash: ['home', 1], await: ['home', 1], fall: ['home', -1], cede: ['home', -1], gap: ['front', 1] }, // 哪些按鈕的意思跟戰局有方向：判斷相反時不會發亮
  };
  K.hand = { // 下排：機率＝牌本身 × 情況 × 傾向 × 連貫（pool.js 的 odds）。四個都大於零，所以每張永遠抽得到
    basic: ['gun', 'fast', 'art', 'wrk', 'camp', 'scan'], // 每個人都有、不用帶的：練兵、工兵、兵營、掃描（開礦是獨立的按鈕，出擊在上排）
    // 一、牌本身：基本牌 1；自己帶的一般牌、特別牌比較常來。越多手沒看到，就越容易來（剛看過的先休息）
    base: { basic: 1, own: 1.5, card: 1.9 }, wait: [0.45, 0.85, 1, 1.2, 1.5, 1.9],
    // 二、情況合不合：eco()、force() 和每張牌的 when() 打的分數，取 flat 次方；再怎麼不合也留 low
    flat: 0.7, low: 0.1,
    // 三、傾向：exp(傾向 ÷ 最大值 × 這張牌多偏進攻 × lean)，夾在 floor 和 top 之間。每張牌偏哪邊寫在 pull（正＝進攻、負＝發展；這裡沒寫的看 K.mood.pull），點了加幾分寫在 K.mood.give
    lean: 1.8, floor: 0.12, top: 4, pull: { fort: 0.9, gun: 0.8, fast: 0.9, art: 0.7, all: 1.1, camp: 0.3, wgun: 0.7, wfast: 0.7, wart: 0.7, agun: 0.2, afast: 0.2, aart: 0.2, wrk: -0.9, inc: -1.2, tech: -0.4, wall: -1.3, scan: 0 },
    // 四、連貫：上一張選了什麼，接下來兩手跟它有關的比較容易來，寫在 K.mood.next
    same: 0.55,      // 一手裡已經有同一類（發展、練兵、特別）的，再來一張打幾折
    own: 1,          // 一手裡至少幾張是自己帶的
    card: [2, 2],    // 特別牌：一手最多幾張；連續幾手沒有就一定給一張
  };
  Object.assign(K.mood.give, { clash: 0.6, hug: -0.5, c_temps: 0.6, c_bungee: 0.8, c_truck: 0.6, c_seal: 0.6, c_bigbro: 0.6, c_oldtower: -0.8, c_seed: -0.5, c_tiny: -0.4, c_snowball: 0.7, c_chest: -0.4, c_strongman: 0.5, c_moveout: 0.6, c_doorbell: 0.4, c_family: 0.6, c_patch: 0.5, c_firework: 0.7, c_lights: 0.5, c_doll: 0.4 });
  Object.assign(K.mood.pull, { c_temps: 0.9, c_bungee: 1.2, c_truck: 0.9, c_seal: 1, c_bigbro: 0.7, c_oldtower: -1.1, c_seed: -0.8, c_tiny: -0.6, c_snowball: 0.9, c_chest: -0.6, c_strongman: 0.6, c_moveout: 0.8, c_doorbell: 0.6, c_refund: 0.4, c_family: 0.9, c_patch: 0.7, c_firework: 0.9, c_lights: 0.7, c_doll: 0.6 });
  for (const [a, b] of Object.entries({ inc: { c_oldtower: 1.4, c_tiny: 1.4 }, gun: { c_snowball: 1.4, c_firework: 1.4 }, go: { c_temps: 1.6, c_seal: 1.7, c_snowball: 1.5, c_patch: 1.4, c_strongman: 1.4 }, poke: { c_temps: 1.6, c_coins: 1.5, c_seal: 1.6 }, raid: { c_moveout: 1.5, c_family: 1.4 }, wall: { c_oldtower: 1.4, c_seed: 1.3 }, c_oldtower: { c_seed: 1.5, wall: 1.3 }, c_doorbell: { c_moveout: 2 }, c_moveout: { c_doorbell: 1.6 }, c_seed: { c_oldtower: 1.4 }, c_bigbro: { c_seal: 1.5, c_temps: 1.4 } })) K.mood.next[a] = { ...(K.mood.next[a] || {}), ...b };
  // 開場帶的 8 張：4 張特別牌＋4 張一般牌。王牌（請大哥、小不點、壓箱寶、東拼西湊、全家出動、木頭人）最多一張
  K.kits = {
    debt: ['temps', 'coins', 'seal', 'bigbro', 'inc', 'tech', 'up', 'wall'],
    grow: ['oldtower', 'snowball', 'seed', 'tiny', 'inc', 'tech', 'up', 'wall'],
    haul: ['strongman', 'moveout', 'refund', 'patch', 'inc', 'tech', 'up', 'wall'],
  };
  // 新三族：帶的 4 張特別牌都跟自己的規則有關。吃家：練不出兵的空檔有人頂、吃過的兵去單挑；養家：都是放著會長大的，和擋住來踩苗的路；疊家：人多推得贏、一直送同一種兵上前線
  Object.assign(K.kits, { eat: ['strongman', 'duel', 'coins', 'temps', 'inc', 'tech', 'up', 'wall'], raise: ['oldtower', 'tiny', 'snowball', 'boulder', 'inc', 'tech', 'up', 'wall'], stack: ['firework', 'truck', 'moveout', 'doorbell', 'inc', 'tech', 'up', 'wall'] });
  K.lend = { eat: ['strongman', 'coins', 'temps', 'truck'], raise: ['oldtower', 'tiny', 'snowball', 'strongman'], stack: ['truck', 'moveout', 'doorbell', 'temps'] }; // 新三族可以帶的（共用的五張之外）。貼封條、丟種子、橡皮繩、退貨、東拼西湊、全家出動、壓箱寶、請大哥跟舊種族綁死，不給帶
  K.may = (r, c) => !c.race || c.race === r || (K.lend[r] || []).includes(c.id); // 這一族能不能用這張特別牌
  K.kitN = 8;
  K.ops = { // 可以選的一般牌：[名字, 圖, 一句話, 什麼時候用]
    inc: ['升級採集', 'inc', '每個工兵都挖得比較多', '越早升越划算'], tech: ['研究科技', 'lab', '藥劑、重砲、空投，選一條', '想要砲車或空投就要帶'], up: ['兵種升級', 'wgun', '你最多的那種兵，變痛或變硬', '兵多了之後'], wall: ['碉堡', 'tur', '兩座會打人的塔', '想在家裡守住的時候'], fort: ['前線堡壘', 'fort', '新兵改從半路出來', '一直想打他的時候'], all: ['總動員', 'all', '一次把錢全部換成兵', '存了很多錢的時候'],
  };
  K.teach = { // 特別牌第一次出現時教一次：[做什麼, 什麼時候用]
    temps: ['六個人從最前面冒出來，打 15 秒就下班', '差一口氣就贏、或快守不住的時候'], coins: ['敵人蹲下來撿錢 4 秒，這時打倒他，錢會回來', '被追、或打得難分難解的時候'], seal: ['他的一棟房子停工 12 秒：塔不打、兵營不出兵', '主力走到塔前面的時候'], bigbro: ['一個巨漢，一棒掃一排；欠太久不還他就罷工', '想正面硬打的時候，記得快點還錢'], bungee: ['家裡的兵飛過去打 10 秒，再全部彈回來', '他的兵不在家，想偷一下的時候'], truck: ['車停在哪，新兵就從哪裡跳出來', '想一直打他、不想讓新兵走遠路的時候'],
    oldtower: ['會自己一直長高，越高打得越遠', '沒人來打的時候，越早蓋越好'], snowball: ['從家裡滾過去，越滾越大，撞開一路的人', '要出門打的時候先滾，人跟在後面'], seed: ['40 秒沒人踩，就長成會刺人的樹', '丟在他會走、現在沒人的路上'], tiny: ['睡在家裡一直長大，叫出門就不再長', '越早買越好，夠大了再叫牠出門'], chest: ['你越花錢它越大，打開跳出大布熊', '沒人來打、錢花得快的時候'],
    strongman: ['抓起最前面的敵人，丟進你的人堆', '他有很大隻的站在前面的時候'], moveout: ['六個人把他的塔或兵營扛回家，變成你的', '那座塔旁邊沒人守的時候'], refund: ['把剛搬回家的東西丟回去砸他', '剛扛了很多包、他又擠成一團的時候'], patch: ['打倒誰就裝誰：裝槍兵會射，裝砲車會轟', '快要開打時，讓牠走在前面'], doorbell: ['附近的敵人都跑去看，8 秒後才回來', '想把守塔的人騙走的時候'], family: ['所有工兵衝去搬他的基地，越久搬越多', '他的兵都不在家的時候'],
    boulder: ['3 秒後掉下來，砸人，還擋路 20 秒', '他擠在窄路上的時候'], duel: ['兩邊最壯的一對一，輸的那邊往後退', '你有比他壯的、或要等援軍的時候'], firework: ['人多的那邊推，推到誰家，誰家就炸', '你的兵比他多的時候'], lights: ['全地圖暗 15 秒，看不遠也打不遠', '他有塔或砲車，你想摸過去的時候'], doll: ['沒人看就走過去砸房子，兩個人盯著就不動', '他的兵都出門的時候'],
  };
  D.K = K;
  K.tall = false; K.road = i => (K.tall ? ['左路', '中路', '右路'] : ['上路', '中路', '下路'])[i]; K.roadAt = y => K.road(y < 0.32 ? 0 : y > 0.68 ? 2 : 1); // 路名只從這裡拿：照玩家現在看到的地圖叫。手機直拿地圖轉了 90 度，上路在左邊（K.tall 由畫面設）；y＝在地圖上從上往下的比例
  if (typeof module !== 'undefined') { require('./racetext.js')(K); module.exports = K; } else root.CARDS = K;
})(this);
