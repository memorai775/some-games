// Canvas に背景とキャラクターを描く。戦闘のルールは知らない。
(function (root) {
  'use strict';
  const EOA = (root.EOA = root.EOA || {});
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const noise = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };

  // 階層ごとの背景。hue/sat＝元の色をどうずらすか、fire＝かがり火の色、mote＝漂う粒（色、上下の速さ、揺れ幅、大きさ）、props＝置物
  const THEMES = {
    stone:   { hue: 0,    sat: 1,    fire: ['#3f62e8', '#9fe0ff', '#5d7dff'], mote: { colors: ['#6f79b8', '#9fa6d8'], vy: -0.12, sway: 5, size: 1 }, props: 'crystal' },
    crystal: { hue: -45,  sat: 1.15, fire: ['#8a4dff', '#e2ccff', '#9a6dff'], mote: { colors: ['#bff4ff', '#c8b0ff', '#ffffff'], vy: 0.16, sway: 7, size: 1 }, props: 'crystal' },
    abyss:   { hue: 75,   sat: 1.1,  fire: ['#d9442b', '#ffd97c', '#ff5a4a'], mote: { colors: ['#a8263a', '#e07a78'], vy: -0.16, sway: 4, size: 1 }, props: 'candle' },
    forge:   { hue: 118,  sat: 0.95, fire: ['#ee6a1c', '#fff6b0', '#ff7a2a'], mote: { colors: ['#ffb43a', '#ff7a2a', '#fff6b0'], vy: -0.75, sway: 6, size: 2 }, props: 'lava' },
    sunken:  { hue: -62,  sat: 1.2,  fire: ['#14808a', '#c8fff0', '#3cc8c0'], mote: { colors: ['#5cc0c8', '#c8fff0'], vy: -0.42, sway: 4, size: 2, ring: true }, props: 'weed' },
    fungal:  { hue: -135, sat: 0.75, fire: ['#4e9a3c', '#ecffa0', '#8ad850'], mote: { colors: ['#c8ff6a', '#ffa8e8', '#90d050'], vy: -0.18, sway: 12, size: 2 }, props: 'shroom' },
    crypt:   { hue: -25,  sat: 0.4,  fire: ['#148068', '#d0ffe8', '#3cc890'], mote: { colors: ['#8cb4a8', '#a0ffc0'], vy: -0.2, sway: 9, size: 1 }, props: 'grave' },
    clock:   { hue: 142,  sat: 0.75, fire: ['#c8922f', '#fff4b8', '#f0c860'], mote: { colors: ['#dcb05c', '#fff0b0'], vy: 0.1, sway: 5, size: 1 }, props: 'gear' },
    void:    { hue: 32,   sat: 1.4,  fire: ['#8434cc', '#ffe0ff', '#cc74ff'], mote: { colors: ['#ffffff', '#cc74ff', '#8fe3ff'], vy: 0.04, sway: 2, size: 1, blink: true }, props: 'star' },
    origin:  { hue: 100,  sat: 0.5,  fire: ['#a8263a', '#ffffff', '#ff5a6e'], mote: { colors: ['#ff8a4a', '#8fe3ff', '#ffe066'], vy: -0.35, sway: 10, size: 2 }, props: 'ruin' },
  };
  const shift = (hex, t) => {
    if ((!t.hue && t.sat === 1) || hex.length !== 7) return hex;
    let [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
    if (!d || (r > b && r > 0.4)) return hex; // 金色はそのまま
    let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    const s = Math.min(1, (d / (1 - Math.abs(2 * l - 1))) * t.sat); h = (h * 60 + t.hue + 720) % 360;
    const f = (n) => { const k = (n + h / 30) % 12; return Math.round((l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255).toString(16).padStart(2, '0'); };
    return '#' + f(0) + f(8) + f(4);
  };

  // 部屋の両わきの置物
  const PROPS = {
    crystal: (l) => { const a = new EOA.Art(34, 34), r = ['#2c1a6a', '#5a3cc0', '#8f70f0', '#c8b0ff', '#ffffff']; for (const [x, h, d] of l ? [[8, 22, -3], [17, 32, 1], [25, 18, 5]] : [[8, 16, -4], [16, 27, 0], [24, 21, 4]]) a.body([[x - 4, 33], [x + d - 3, 38 - h], [x + d, 33 - h], [x + d + 3, 38 - h], [x + 5, 33]], r); return a.done(); },
    candle: (l) => { const a = new EOA.Art(34, 34); for (const [x, h] of l ? [[6, 12], [15, 20], [25, 9]] : [[7, 9], [17, 15], [26, 19]]) a.body([[x - 3, 33], [x - 3, 33 - h], [x + 3, 33 - h], [x + 4, 33]], EOA.RAMPS.cream).body([[x - 2, 33 - h], [x, 24 - h], [x + 2, 33 - h]], EOA.RAMPS.lava); return a.done(); },
    lava: (l) => { const a = new EOA.Art(40, 34); a.body([[0, 33], [5, 20], [14, 12], [24, 14], [34, 22], [38, 33]], EOA.RAMPS.rock).crack([[14, 14], [18, 21], [12, 27], [15, 33]], '#ffb43a', '#b02a14').crack([[26, 17], [24, 24], [30, 32]], '#ffb43a', '#b02a14'); if (l) a.tube([[30, 26], [32, 8], [26, 2]], 3.4, 3.4, EOA.RAMPS.copper); return a.done(); },
    weed: (l) => { const a = new EOA.Art(36, 44); for (const [x, w, h] of [[8, 5, 30], [16, -5, 42], [24, 5, l ? 26 : 36]]) a.tube([[x, 43], [x + w, 43 - h * 0.35], [x - w * 0.6, 43 - h * 0.7], [x + w, 43 - h]], 2.6, 0.8, EOA.RAMPS.leaf); a.body([[22, 43], [24, 34], [31, 30], [35, 43]], EOA.RAMPS.shell); return a.done(); },
    shroom: (l) => { const a = new EOA.Art(40, 40); for (const [x, y, r, k] of l ? [[12, 14, 12, 'toxic'], [29, 26, 7, 'cap']] : [[27, 12, 11, 'cap'], [10, 24, 8, 'toxic']]) a.body([[x - r * 0.22, y], [x + r * 0.22, y], [x + r * 0.3, 39], [x - r * 0.3, 39]], EOA.RAMPS.cream).body([[x - r, y + 3], [x - r * 0.7, y - r * 0.5], [x, y - r * 0.9], [x + r * 0.7, y - r * 0.5], [x + r, y + 3]], EOA.RAMPS[k]).ell(x - r * 0.3, y - r * 0.2, 2, 1.5, '#fffdf0').ell(x + r * 0.35, y - r * 0.15, 1.5, 1.2, '#fffdf0'); return a.done(); },
    grave: (l) => { const a = new EOA.Art(38, 38); if (l) a.body([[6, 37], [6, 12], [12, 4], [22, 4], [28, 12], [28, 37]], EOA.RAMPS.iron).rect(15, 11, 3, 14, '#1c2036').rect(11, 15, 11, 3, '#1c2036').crack([[26, 12], [21, 20], [24, 28]], '#1c2036'); else a.body([[14, 37], [15, 14], [21, 14], [22, 37]], EOA.RAMPS.iron).body([[6, 16], [30, 16], [30, 22], [6, 22]], EOA.RAMPS.iron).body([[14, 16], [15, 4], [21, 4], [22, 16]], EOA.RAMPS.iron); a.ball(32, 34, 4, 3.6, EOA.RAMPS.bone).dots([[31, 34], [33, 34]], '#160a10'); return a.done(); },
    gear: (l) => { const a = new EOA.Art(44, 44), G = (x, y, r, k) => { for (let i = 0; i < 10; i++) a.ball(x + Math.cos(i * 0.628) * r, y + Math.sin(i * 0.628) * r, r * 0.2, r * 0.2, EOA.RAMPS[k]); a.ball(x, y, r, r, EOA.RAMPS[k]).ell(x, y, r * 0.6, r * 0.6, '#1a1218').ball(x, y, r * 0.3, r * 0.3, EOA.RAMPS[k]); }; if (l) { G(16, 26, 15, 'brass'); G(36, 34, 8, 'iron'); } else { G(28, 28, 13, 'iron'); G(10, 34, 8, 'brass'); } return a.done(); },
    star: (l) => { const a = new EOA.Art(36, 44); for (const [x, y, r] of l ? [[12, 34, 9], [24, 18, 6], [10, 8, 3]] : [[24, 34, 8], [10, 20, 5], [26, 8, 4]]) a.body([[x - r, y], [x - r * 0.4, y - r * 0.6], [x + r * 0.7, y - r * 0.5], [x + r, y + r * 0.1], [x, y + r]], EOA.RAMPS.void).line(x - r * 0.8, y, x + r * 0.7, y - 1, '#cc74ff'); return a.done(); },
    ruin: (l) => { const a = new EOA.Art(40, 48); a.body([[8, 47], [10, l ? 10 : 22], [17, l ? 4 : 26], [24, l ? 12 : 18], [28, 47]], EOA.RAMPS.black).crack([[17, l ? 10 : 28], [14, 32], [20, 40], [16, 47]], l ? '#ff8a4a' : '#8fe3ff', '#322a4a').body([[24, 47], [29, 36], [38, 40], [39, 47]], EOA.RAMPS.black); return a.done(); },
  };

  EOA.createScene = function (cv, fixed = false) {
    const g = cv.getContext('2d');
    const load = (name) => { const p = EOA.SPRITES[name](); return { img: p.canvas(), flash: p.canvas('#ffffff'), lift: p.lift || 0, w: p.w, h: p.h, lunge: 0, hit: 0, dead: 0, side: 0, rage: false }; };
    // 立ち位置（横は画面幅、縦は高さに対する割合）
    const PLACE = { '': [0.27, 0.73, 0.74], short: [0.27, 0.73, 0.66], row: [0.1, 0.87, 0.9] };
    let shape = '';
    let who = {}, W = 0, H = 0, bg = null, floorY = 0, theme = THEMES.stone;

    function paintBackground() {
      bg = document.createElement('canvas'); bg.width = W; bg.height = H;
      const b = bg.getContext('2d'), R = (x, y, w, h, c) => { b.fillStyle = shift(c, theme); b.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
      const mid = Math.round(W / 2);
      // 壁の石
      R(0, 0, W, H, '#17142d');
      const tones = ['#282349', '#2c2750', '#242043', '#312b58'];
      for (let r = 0, y = 0; y < floorY; r++, y += 11) for (let x = -((r % 2) * 11) - 22 + (mid % 22), i = 0; x < W; x += 22, i++) {
        R(x + 1, y + 1, 20, 9, tones[Math.floor(noise(i, r) * 4)]); R(x + 1, y + 1, 20, 1, '#3d366b'); R(x + 1, y + 9, 20, 1, '#1e1a3a');
        if (noise(i + 9, r) > 0.8) R(x + 6, y + 4, 5, 1, '#1a1733');
      }
      // 奥へ続くアーチ
      const aw = Math.min(34, Math.round(W * 0.15));
      for (let y = 6; y < floorY; y++) {
        const t = Math.max(0, 1 - (y - 6) / aw), half = (k) => Math.round(k * Math.sqrt(1 - t * t));
        const o = half(aw + 6), n = y > 12 ? half(aw) : 0;
        R(mid - o, y, o * 2, 1, y % 9 ? '#4a427c' : '#2b2650');
        if (n) { R(mid - n - 1, y, n * 2 + 2, 1, '#8a6425'); R(mid - n, y, n * 2, 1, y > floorY - 14 ? '#1d1c4a' : '#0c0a1c'); }
      }
      for (let i = 0; i < 3; i++) R(mid - aw + 6 + i * 5, floorY - 4 - i * 3, (aw - 6 - i * 5) * 2, 1, '#34418c');
      // 柱と金の飾り
      for (const x of pillars()) {
        R(x - 9, 0, 18, floorY + 2, '#3a3368'); R(x - 9, 0, 3, floorY + 2, '#574d92'); R(x + 5, 0, 4, floorY + 2, '#262148');
        R(x - 12, floorY - 6, 24, 9, '#4a427c'); R(x - 12, floorY - 6, 24, 1, '#7469b3'); R(x - 11, 6, 22, 4, '#e0b354'); R(x - 11, 9, 22, 2, '#8a6425');
        R(x - 4, floorY - 42, 8, 3, '#e0b354'); R(x - 2, floorY - 39, 4, 6, '#8a6425');
      }
      // 床
      R(0, floorY, W, H - floorY, '#221e40'); R(0, floorY, W, 1, '#574d92');
      for (let y = floorY + 1, h = 5, r = 0; y < H; y += h, h += 3, r++) {
        R(0, y, W, 1, '#13102a');
        const tw = 24 + r * 9;
        for (let i = -Math.ceil(W / tw); i < W / tw; i++) {
          const x = mid + i * tw + (r % 2) * tw / 2;
          if (noise(i, r + 40) > 0.55) R(x + 1, y + 1, tw - 1, h - 1, '#29244d');
          R(x, y, 1, h, '#13102a');
        }
      }
      b.imageSmoothingEnabled = false;
      for (const left of [true, false]) { const p = PROPS[theme.props](left); b.drawImage(p.canvas(), Math.round(left ? W * 0.02 - 4 : W * 0.97 - p.w + 4), floorY + 6 - p.h); }
      if (theme.props === 'lava') for (let i = 0; i < 5; i++) { let x = noise(i, 60) * W, y = floorY + 6 + i * (H - floorY) / 6; for (let k = 0; k < 26; k++) { b.fillStyle = k % 5 ? '#b02a14' : '#ffb43a'; b.fillRect(Math.round(x), Math.round(y), 2, 1); x += 1.6; y += (noise(k, i + 61) - 0.45) * 2; } }
      if (theme.props === 'star') for (let i = 0; i < 70; i++) { b.fillStyle = ['#ffffff', '#cc74ff', '#8fe3ff'][i % 3]; b.globalAlpha = 0.3 + noise(i, 71) * 0.6; b.fillRect(Math.round(noise(i, 72) * W), Math.round(noise(i, 73) * floorY), 1, 1); } b.globalAlpha = 1;
    }
    const pillars = () => [Math.round(W * 0.1), Math.round(W * 0.38 - 4), Math.round(W * 0.62 + 4), Math.round(W * 0.9)].filter((_, i) => W > 260 || i === 0 || i === 3);

    function glow(x, y, r, c) { // 段階的な光（ドット絵らしく3段）
      g.fillStyle = c;
      for (const [k, a] of [[1, 0.07], [0.68, 0.08], [0.4, 0.12]]) {
        g.globalAlpha = a;
        for (let j = -Math.round(r * k); j <= r * k; j++) { const w = Math.round(Math.sqrt((r * k) ** 2 - j * j)); g.fillRect(x - w, y + j, w * 2, 1); }
      }
      g.globalAlpha = 1;
    }

    function drawUnit(u, cx, base, dir, tick) {
      const lunge = Math.round(Math.sin(u.lunge * Math.PI) * 16) * dir + Math.round(Math.sin(u.side * Math.PI) * 14);
      const shake = u.hit > 0 ? (tick % 2 ? 2 : -2) : 0;
      const bob = still || u.dead || u.lift ? 0 : Math.floor(tick / 9 + (dir > 0 ? 0 : 1)) % 2;
      const lift = u.lift ? u.lift + (still ? 0 : Math.round(Math.sin(tick / 9) * 2.4)) : 0; // 浮いている敵はふわふわ動く
      g.globalAlpha = 0.5; g.fillStyle = '#07060f';
      for (let j = -3; j <= 3; j++) { const w = Math.round(u.w * (u.lift ? 0.3 : 0.42) * Math.sqrt(1 - (j / 4) ** 2)); g.fillRect(cx - w + lunge, base + j, w * 2, 1); }
      // 息づかい：上半身だけ1ドット下げる
      const cut = Math.round(u.h * 0.7), x = Math.round(cx - u.w / 2 + lunge + shake), y = base - u.h + 1 - lift + Math.round(u.dead * 8);
      // 覚醒したボスは、足もとから赤い火の粉が立ちのぼる
      if (u.rage && !u.dead) for (let i = 0; i < 18; i++) { const k = still ? noise(i, 8) : (tick / 26 + noise(i, 8)) % 1; g.globalAlpha = 1 - k; g.fillStyle = i % 3 ? '#ff3a4e' : '#ffb0a0'; g.fillRect(Math.round(cx + (noise(i, 9) - 0.5) * u.w * 1.1), Math.round(base - k * u.h), 2, k < 0.5 ? 3 : 1); }
      g.globalAlpha = 1 - u.dead;
      const img = u.hit > 0.5 ? u.flash : u.img;
      g.drawImage(img, 0, cut, u.w, u.h - cut, x, y + cut, u.w, u.h - cut);
      g.drawImage(img, 0, 0, u.w, cut, x, y + bob, u.w, cut);
      g.globalAlpha = 1;
    }
    // 空気中を漂う粒（火の粉・泡・胞子など）
    function drawMotes() {
      const m = theme.mote, n = Math.min(26, Math.round(W / 9));
      for (let i = 0; i < n; i++) {
        const t = still ? 0 : tick, y = (((noise(i, 21) * H + t * m.vy * (0.6 + noise(i, 22))) % H) + H) % H, x = noise(i, 23) * W + Math.sin(t / 22 + i) * m.sway, s = m.size > 1 && i % 3 ? 2 : 1;
        g.globalAlpha = m.blink ? 0.25 + 0.6 * Math.abs(Math.sin(t / 14 + i)) : 0.75 - 0.35 * noise(i, 24); g.fillStyle = m.colors[i % m.colors.length];
        g.fillRect(Math.round(x), Math.round(y), s, s);
        if (m.ring && s > 1) g.fillRect(Math.round(x) + 3, Math.round(y) - 3, 1, 1); // 小さな泡を連れている
      }
      g.globalAlpha = 1;
    }

    function resize() {
      const w = cv.clientWidth, h = cv.clientHeight;
      if (!w || !h) return;
      shape = fixed ? '' : h < 230 && w > 600 ? 'row' : h < 300 ? 'short' : ''; // 低い画面では敵が文字に隠れないよう配置を変える
      cv.parentElement.dataset.shape = shape;
      const s = shape === 'short' && h < 285 ? 1 : !fixed && !shape ? Math.max(1, Math.floor(h * 0.0116) / 2) : Math.max(1, Math.round((h / 160) * 2 - 0.3) / 2); // 1ドットを画面の何pxで描くか（0.5刻み。いちばん大きいボスの頭が切れない大きさ）
      W = Math.ceil(w / s); H = Math.ceil(h / s); cv.width = W; cv.height = H;
      cv.style.width = W * s + 'px'; cv.style.height = H * s + 'px';
      floorY = Math.round(H * { '': 0.6, short: 0.54, row: 0.74 }[shape]);
      paintBackground(); draw();
    }

    // 背の高い敵の顔が「次の行動」の枠に隠れるときだけ、枠を動かす（置き場所は style.css の data-tall）
    let placed = '';
    function placeIntent(x, base) {
      if (fixed) return;
      const s = cv.clientWidth / W, stage = cv.parentElement, name = document.getElementById('unit-enemy');
      const tall = shape !== 'row' && (base - who.enemy.h - who.enemy.lift) * s < (shape ? 56 : 84);
      const right = Math.round(stage.clientWidth - (x - who.enemy.w / 2) * s - 6), bottom = stage.clientHeight - name.offsetTop + 2, key = tall ? `${right},${bottom}` : '';
      if (key === placed) return;
      placed = key; stage.toggleAttribute('data-tall', tall); stage.style.setProperty('--ir', right + 'px'); stage.style.setProperty('--ib', bottom + 'px');
    }

    let tick = 0;
    function draw() {
      if (!bg) return;
      g.imageSmoothingEnabled = false;
      g.drawImage(bg, 0, 0);
      for (const [i, x] of pillars().entries()) {
        const y = floorY - 45, f = still ? 0 : Math.floor(tick / 4 + i) % 3;
        glow(x, y, 26 + (f === 1 ? 1 : 0), theme.fire[2]);
        g.fillStyle = theme.fire[0]; g.fillRect(x - 3, y - 3, 6, 6); g.fillRect(x - 2 + (f === 1 ? 1 : 0), y - 6 - f, 3, 4 + f);
        g.fillStyle = theme.fire[1]; g.fillRect(x - 2, y - 1, 4, 4); g.fillRect(x - 1, y - 3, 2, 3); g.fillStyle = '#fff'; g.fillRect(x - 1, y + 1, 2, 2);
      }
      glow(Math.round(W / 2), floorY - 6, 20, theme.fire[2]);
      drawMotes();
      const [px, ex, by] = PLACE[shape], base = Math.round(H * by);
      if (who.player) drawUnit(who.player, Math.round(cv.parentElement.clientWidth * (who.enemy ? px : 0.5) / (cv.clientWidth / W)), base, 1, tick);
      if (who.enemy) { const ex2 = Math.round(Math.min(cv.parentElement.clientWidth * ex / (cv.clientWidth / W), cv.parentElement.clientWidth / (cv.clientWidth / W) - who.enemy.w / 2 + 4)); drawUnit(who.enemy, ex2, base, -1, tick); placeIntent(ex2, base); }
    }

    // 残響が発動したときの演出。敵の上に描く。
    let fx = null;
    function drawFx() {
      if (!fx) return;
      const t = fx.t++, onPlayer = fx.on === 'player', u = who[onPlayer ? 'player' : 'enemy'], cx = Math.round(cv.parentElement.clientWidth * PLACE[shape][onPlayer ? 0 : 1] / (cv.clientWidth / W)), base = Math.round(H * PLACE[shape][2]), end = 16, wide = Math.max(52, u ? u.w * 0.85 : 0), tall = Math.max(58, u ? u.h * 0.9 : 0);
      const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
      g.globalAlpha = t > 11 ? 0.5 : 1;
      if (fx.element === 'fire') for (let i = 0; i < 46; i++) {
        const k = (t / 14 + noise(i, 1)) % 1, x = cx + (noise(i, 2) - 0.5) * wide * (1 - k * 0.5), s = Math.ceil((1 - k) * 7);
        R(x, base - k * tall, s, s, ['#fff0b8', '#ff9b3d', '#ff8a4a', '#d9442b'][Math.floor(k * 4)]);
      }
      if (fx.element === 'ice') for (let i = 0; i < 11; i++) {
        const x = cx - wide / 2 + i * wide / 10, h = Math.round(Math.min(1, t / 5) * tall * (0.24 + noise(i, 3) * 0.4));
        for (let j = 0; j < h; j++) { const w = Math.max(1, Math.round(6 * (1 - j / h))); R(x - w / 2, base + 3 - j, w, 1, i % 2 ? '#84d3f5' : '#bff1ff'); }
      }
      if (fx.element === 'poison') for (let i = 0; i < 16; i++) { const k = (t / 16 + noise(i, 4)) % 1, s = 2 + (i % 3); g.globalAlpha = 1 - k; R(cx + (noise(i, 5) - 0.5) * wide, base - 4 - k * tall * 0.8, s, s, i % 2 ? '#c8ff6a' : '#8a4db8'); }
      if (fx.element === 'light') for (let i = 0; i < 26; i++) { const k = t / 16, a = (i / 26) * Math.PI * 2, r = (1 - k) * wide * 0.8; R(cx + Math.cos(a + k * 2) * r, base - tall / 2 + Math.sin(a + k * 2) * r * 0.8, 3, 3, i % 2 ? '#a0ffc0' : '#ffffff'); }
      if (fx.element === 'dark') for (let i = 0; i < 30; i++) { const k = Math.min(1, t / 14), a = noise(i, 6) * Math.PI * 2, r = k * wide * (0.4 + noise(i, 7) * 0.6); R(cx + Math.cos(a) * r, base - tall / 2 + Math.sin(a) * r * 0.8, 4 - k * 2, 4 - k * 2, i % 3 ? '#ff5a4a' : '#ffd97c'); }
      if (fx.element === 'fusion') { // 広がる光の輪
        const r = 6 + t * 4, cs = [fx.colors[0], '#ffffff', fx.colors[1]];
        cs.forEach((c, k) => { for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; R(cx + Math.cos(a) * (r - k * 5), base - 26 + Math.sin(a) * (r - k * 5) * 0.75, 3, 3, c); } });
      }
      if (fx.element === 'thunder' && t % 8 < 5) {
        const n = t < 8 ? 0 : 1; let x = cx + (n ? 8 : -8);
        for (let y = 0; y < base; y += 5) { const nx = cx + (noise(y, n + 5) - 0.5) * 24; for (let j = 0; j < 5; j++) { const px = x + ((nx - x) * j) / 5; R(px - 2, y + j, 6, 1, '#ffe066'); R(px, y + j, 2, 1, '#ffffff'); } x = nx; }
      }
      g.globalAlpha = 1;
      if (t >= end) fx = null;
    }

    let last = 0;
    function loop(t) {
      requestAnimationFrame(loop);
      if (t - last < 40 || !cv.offsetParent) return; // 約25コマ/秒で十分
      last = t; tick++;
      for (const u of Object.values(who)) {
        u.lunge = Math.max(0, u.lunge - 0.14); u.hit = Math.max(0, u.hit - 0.14); u.side = Math.max(0, u.side - 0.12);
        if (u.dying) u.dead = Math.min(1, u.dead + 0.08);
      }
      draw(); drawFx();
    }
    new ResizeObserver(() => { cv.style.width = cv.style.height = ''; resize(); }).observe(cv.parentElement);
    requestAnimationFrame(loop);

    return {
      reset(enemy, name) { const t = THEMES[name] || THEMES.stone; if (t !== theme) { theme = t; if (bg) paintBackground(); } fx = null; who = enemy ? { player: load('player'), enemy: load(enemy) } : { player: load('player') }; draw(); },
      lunge(k) { if (!still) who[k].lunge = 1; },
      hit(k) { if (!still) who[k].hit = 1; },
      dodge(k) { if (!still) who[k].side = 1; },
      rage() { who.enemy.rage = true; },
      burst(element, colors, on) { if (!still) fx = { element, colors, on, t: 0 }; },
      die(k) { who[k].dying = true; },
    };
  };
})(window);
