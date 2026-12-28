// 造型：全部用向量畫，光從左上來。單位朝右（角度 0）畫，建築朝上畫。
(function (root) {
  const TEAM = [{ m: '#2f7df0', d: '#1b4fa8', l: '#8fc2ff', n: '#dcecff' }, { m: '#e23d4b', d: '#96202f', l: '#ff9a96', n: '#ffe3df' }];
  const STEEL = '#c9ccd6', DARK = '#3a3440', MID = '#8b8896';
  const box = (c, x, y, w, h, f, r = 2) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
  const el = (c, x, y, rx, ry, f) => { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fill(); };
  const poly = (c, f, ...p) => { c.fillStyle = f; c.beginPath(); for (let i = 0; i < p.length; i += 2) c[i ? 'lineTo' : 'moveTo'](p[i], p[i + 1]); c.closePath(); c.fill(); };
  const line = (c, f, w, ...p) => { c.strokeStyle = f; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); for (let i = 0; i < p.length; i += 2) c[i ? 'lineTo' : 'moveTo'](p[i], p[i + 1]); c.stroke(); };

  // ---------- 單位 ----------
  const UNIT = {
    wrk(c, T, o) { // 採礦工兵：黃色小工程車，前面有夾子
      const g = o.dig ? Math.sin(o.time * 14) * 1.6 : 0;
      line(c, DARK, 2.4, 3, -4, 9 + g, -4.5); line(c, DARK, 2.4, 3, 4, 9 + g, 4.5); line(c, STEEL, 2, 9 + g, -4.5, 11 + g, -1.8); line(c, STEEL, 2, 9 + g, 4.5, 11 + g, 1.8);
      box(c, -8, -7.5, 13, 4, DARK, 2); box(c, -8, 3.5, 13, 4, DARK, 2); box(c, -7, -5.5, 12, 11, '#f2b632', 3); box(c, -7, 1, 12, 4.5, '#c98a1b', 3); box(c, -5, -3.5, 5, 7, T.m, 2); el(c, 2.5, -0.5, 2.2, 2.6, '#fff3c9');
      if (o.load) { poly(c, '#7ff5e4', 9, -4, 14, -1, 12, 4, 7, 3); poly(c, '#2fb8a8', 11, 0, 14, -1, 12, 4, 7, 3); }
    },
    gun(c, T, o) { // 步槍兵
      const w = Math.sin(o.walk * 0.5) * 2.4, k = o.shot > 0 ? -1.6 : 0;
      el(c, -1 + w, -4.4, 3.4, 2.4, DARK); el(c, -1 - w, 4.4, 3.4, 2.4, DARK);
      box(c, -7, -3.5, 5, 7, T.d, 2); el(c, 0, 0, 5, 8.2, T.m); el(c, 0.4, 5, 3.8, 3.3, T.d); el(c, 0, -5, 3.8, 3.3, T.l);
      box(c, 1 + k, 2.4, 15, 2.8, DARK, 1); box(c, 3 + k, 1.6, 5, 4.2, MID, 1); el(c, 0.8, 0, 3.9, 3.9, T.n); el(c, 2.6, 0, 1.7, 2.7, DARK);
    },
    arm(c, T, o) { // 重甲兵：厚重機甲，兩隻大盾拳
      const w = Math.sin(o.walk * 0.38) * 2.6, k = o.shot > 0 ? 3.5 : 0;
      box(c, -6 + w, -9.5, 11, 6, DARK, 2); box(c, -6 - w, 3.5, 11, 6, DARK, 2);
      box(c, -9, -8, 16, 16, T.d, 5); box(c, -9, -8, 16, 11, T.m, 5); box(c, -11, -4, 4, 8, MID, 1.5);
      box(c, 0 + k, -13.5, 11, 7, STEEL, 2.5); box(c, 0 - k * 0.4, 6.5, 11, 7, MID, 2.5); box(c, 8 + k, -13.5, 3.5, 7, T.l, 1.5); box(c, 8 - k * 0.4, 6.5, 3.5, 7, T.l, 1.5);
      el(c, 1, -0.5, 4.6, 4.4, T.n); box(c, 2.4, -3, 2.6, 5.4, DARK, 1);
    },
    fast(c, T, o) { // 突襲車：細長浮空摩托
      const f = 5 + Math.sin(o.time * 40) * 2; if (o.mv) poly(c, '#ffd36b', -11, -2.5, -11 - f, 0, -11, 2.5);
      poly(c, T.d, -12, -7, -3, -5, -3, 5, -12, 7, -9, 0); poly(c, T.m, 15, 0, 3, -4.6, -10, -3.6, -10, 3.6, 3, 4.6); poly(c, T.d, 15, 0, 3, 4.6, -10, 3.6, -10, 0.6); poly(c, T.l, 15, 0, 4, -3, 4, -1); el(c, -2, 0, 4, 3.2, DARK); el(c, -2.4, -0.4, 2.7, 2.5, T.n); box(c, 5, -6.8, 7, 1.9, STEEL, 1); box(c, 5, 4.9, 7, 1.9, MID, 1);
    },
    art(c, T, o) { // 攻城砲：履帶加長砲管
      const k = o.shot > 0 ? -4 : 0; box(c, -13, -11, 25, 6.5, DARK, 2.5); box(c, -13, 4.5, 25, 6.5, DARK, 2.5); for (let i = -11; i < 11; i += 4) { box(c, i, -10.4, 1.6, 5.4, '#5d5665', 0.5); box(c, i, 5, 1.6, 5.4, '#5d5665', 0.5); }
      box(c, -12, -6.5, 22, 13, T.d, 3); box(c, -12, -6.5, 22, 8, T.m, 3); box(c, 0 + k, -2.6, 25, 5.2, MID, 1.5); box(c, 0 + k, -2.6, 25, 2.2, STEEL, 1.5); box(c, 20 + k, -3.8, 6, 7.6, DARK, 1.5); el(c, -2, 0, 7.2, 6.6, T.d); el(c, -2.6, -0.8, 6, 5.3, T.m); el(c, -4.2, -1.6, 2.3, 2, T.n);
    },
  };
  function unit(c, k, team, o = {}) { (UNIT[k] || UNIT.gun)(c, TEAM[team], { walk: 0, shot: 0, time: 0, ...o }); }

  // ---------- 建築：w,h 是地面大小（像素），往上長高 ----------
  const slab = (c, w, h, z, top, side, r = 5) => { box(c, -w / 2, -h / 2 - z, w, h + z, side, r); box(c, -w / 2, -h / 2 - z, w, h, top, r); };
  const BLD = {
    hq(c, T, w, h, o) {
      slab(c, w, h, 0, '#5c5260', '#453c49', 9); for (const x of [-1, 1]) for (const y of [-1, 1]) { box(c, x * w * 0.4 - 5, y * h * 0.38 - 7, 10, 11, MID, 3); box(c, x * w * 0.4 - 5, y * h * 0.38 - 7, 10, 4, STEEL, 2); }
      const R = w * 0.38; el(c, 0, 0, R, R * 0.92, '#2e2833'); c.save(); c.translate(0, -5); el(c, 0, 5, R - 2, R * 0.86, T.d); el(c, 0, 0, R - 2, R * 0.86, STEEL); el(c, 0, 0, R - 5, R * 0.86 - 3, T.m); poly(c, T.l, -R + 7, -2, -R * 0.35, -R * 0.68, R * 0.1, -R * 0.72, -R * 0.2, -2);
      el(c, 0, 1, R * 0.42, R * 0.38, T.d); el(c, 0, -2, R * 0.42, R * 0.38, T.n); el(c, 0, -2, R * 0.25, R * 0.22, '#7ff5e4'); c.restore();
      const b = Math.sin((o.time || 0) * 3) > 0; for (const x of [-1, 1]) el(c, x * w * 0.4, -h * 0.38 - 5, 1.8, 1.8, b ? '#fff6b0' : '#8a7a3c');
    },
    exp(c, T, w, h, o) { // 分基地：矮一點的方形採礦站，中間一塊水晶
      slab(c, w, h, 0, '#5c5260', '#453c49', 9); poly(c, T.d, -w * 0.4, 0, 0, -h * 0.4, w * 0.4, 0, 0, h * 0.42); c.save(); c.translate(0, -4); poly(c, T.m, -w * 0.4, 0, 0, -h * 0.4, w * 0.4, 0, 0, h * 0.4); poly(c, T.l, -w * 0.4, 0, 0, -h * 0.4, 0, -h * 0.3, -w * 0.28, 0); el(c, 0, 0, w * 0.2, h * 0.18, '#2e2833'); poly(c, '#7ff5e4', -6, 1, 0, -13, 0, 6); poly(c, '#25a99b', 6, 1, 0, -13, 0, 6); c.restore();
      for (const x of [-1, 1]) for (const y of [-1, 1]) { box(c, x * w * 0.38 - 4, y * h * 0.36 - 5, 8, 9, MID, 2); box(c, x * w * 0.38 - 4, y * h * 0.36 - 5, 8, 4, STEEL, 2); }
    },
    bar(c, T, w, h) {
      slab(c, w, h, 0, '#5c5260', '#453c49', 5); box(c, -w * 0.42, -h * 0.42 - 6, w * 0.84, h * 0.84 + 6, T.d, 5); box(c, -w * 0.42, -h * 0.42 - 6, w * 0.84, h * 0.62, T.m, 5); box(c, -w * 0.42, -h * 0.42 - 6, w * 0.84, 4, T.l, 3);
      for (const x of [-0.26, 0, 0.26]) box(c, x * w - 3, -h * 0.3 - 4, 6, h * 0.36, T.d, 2); box(c, -8, h * 0.2 - 6, 16, h * 0.22 + 5, DARK, 2); box(c, -6, h * 0.2 - 4, 12, 3, '#ffd36b', 1); line(c, STEEL, 2, w * 0.3, -h * 0.4, w * 0.3, -h * 0.4 - 15); el(c, w * 0.3, -h * 0.4 - 16, 2.4, 2.4, '#ffd36b');
    },
    fac(c, T, w, h, o) {
      slab(c, w, h, 0, '#5c5260', '#453c49', 5); box(c, -w * 0.44, -h * 0.4 - 4, w * 0.88, h * 0.82 + 4, '#6f6876', 4); box(c, -w * 0.44, -h * 0.4 - 4, w * 0.88, h * 0.56, STEEL, 4);
      for (let i = 0; i < 3; i++) { const x = -w * 0.4 + i * w * 0.27; poly(c, T.m, x, -h * 0.32, x + w * 0.24, -h * 0.32, x + w * 0.24, h * 0.06, x, h * 0.06); poly(c, T.l, x, -h * 0.32, x + w * 0.24, -h * 0.32, x + w * 0.24, -h * 0.22, x, -h * 0.22); }
      box(c, -13, h * 0.12, 26, h * 0.3, DARK, 2); for (let i = -11; i < 12; i += 6) poly(c, '#ffd36b', i, h * 0.12, i + 3, h * 0.12, i, h * 0.12 + 4, i - 3 < -13 ? -13 : i - 3, h * 0.12 + 4);
      for (const x of [w * 0.3, w * 0.4]) { box(c, x - 4, -h * 0.4 - 16, 7, 18, MID, 2); el(c, x - 0.5, -h * 0.4 - 16, 3.5, 1.8, DARK); }
    },
    lab(c, T, w, h, o) {
      slab(c, w, h, 0, '#5c5260', '#453c49', 6); box(c, -w * 0.4, -h * 0.34, w * 0.8, h * 0.74, '#6f6876', 5); el(c, 0, 0, w * 0.32, h * 0.32, T.d); el(c, 0, -5, w * 0.32, h * 0.3, T.m); el(c, -w * 0.08, -9, w * 0.14, h * 0.12, T.l);
      const a = (o.time || 0) * 0.9; c.save(); c.translate(0, -h * 0.3 - 6); c.rotate(Math.sin(a) * 0.7); poly(c, STEEL, -12, -5, 12, -5, 6, 3, -6, 3); poly(c, MID, 0, -5, 12, -5, 6, 3, 0, 3); line(c, DARK, 1.6, 0, -5, 0, -12); el(c, 0, -13, 2, 2, '#7ff5e4'); c.restore();
    },
    tur(c, T, w, h, o) {
      const R = w * 0.44; el(c, 0, 3, R + 2, R * 0.92 + 1, '#453c49'); el(c, 0, 0, R + 2, R * 0.92, '#6f6876'); for (let i = 0; i < 6; i++) { const a = i * 1.047; el(c, Math.cos(a) * R * 0.84, Math.sin(a) * R * 0.76, 3, 2.7, STEEL); } el(c, 0, -2, R * 0.66, R * 0.6, T.d); el(c, 0, -5, R * 0.66, R * 0.6, T.m);
      c.save(); c.translate(0, -5); c.rotate(o.ang || 0); const k = o.shot > 0 ? -3 : 0; box(c, 2 + k, -5, 17, 3.6, DARK, 1); box(c, 2 + k, 1.4, 17, 3.6, DARK, 1); box(c, -6, -6, 12, 12, T.l, 3); box(c, -6, 0, 12, 6, T.m, 3); el(c, 0, 0, 2.8, 2.8, T.n); c.restore();
    },
  };
  function bld(c, k, team, w, h, o = {}) { (BLD[k] || BLD.bar)(c, TEAM[team], w, h, o); }

  // ---------- 水晶、岩石 ----------
  function crystal(c, frac, seed, gold) { // 2x1 格的一叢水晶，越採越矮
    el(c, 2, 5, 19, 6, '#00000030'); const n = frac > 0.66 ? 5 : frac > 0.33 ? 4 : 3, s = 0.55 + 0.45 * frac;
    for (let i = 0; i < n; i++) { const x = [-12, 10, -3, 5, 15][i] + ((seed * (i + 3)) % 5) - 2, h = [15, 17, 24, 20, 11][i] * s, y = [3, 4, 2, 6, 5][i], w = 5.2; poly(c, gold ? '#ffd84a' : '#7ff5e4', x - w, y, x - w * 0.75, y - h * 0.65, x, y - h, x + 0.5, y + 2); poly(c, gold ? '#d18a14' : '#25a99b', x + w, y - 0.5, x + w * 0.75, y - h * 0.6, x, y - h, x + 0.5, y + 2); poly(c, gold ? '#fff6c4' : '#d8fffa', x - w * 0.75, y - h * 0.65, x, y - h, x - w * 0.2, y - h * 0.5); }
  }
  const api = { unit, bld, crystal, TEAM, box, el, poly, line };
  if (typeof module !== 'undefined') module.exports = api; else root.ART = api;
})(this);
