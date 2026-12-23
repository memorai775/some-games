// 敵のドット絵を平塗りで描く道具。色は [ベタの色, 右側の影の色, 左上の明るい面（なくてもよい）] の組で渡す。
(function (root) {
  'use strict';
  const EOA = root.EOA;
  // 5色の組（暗→明）を渡されたら、真ん中の3色だけ使う
  const flat = (p) => (p.length === 5 ? [p[2], p[1]] : p);
  const PAD = 50; // はみ出しても切れないように、広めの紙に描いて最後に余白を切り落とす
  class Art extends EOA.Px {
    constructor(w, h) { super(w + PAD * 2, h + PAD * 2); }
    set(x, y, c) { super.set(Math.round(x) + PAD, Math.round(y) + PAD, c); }
    poly(pts, c) { this._inside(pts, (x, y) => this.set(x, y, c)); return this; }
    _inside(pts, fn) {
      const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
      for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x++) {
        let inside = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const [xi, yi] = pts[i], [xj, yj] = pts[j], py = y + 0.5, px = x + 0.5;
          if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
        }
        if (inside) fn(x, y);
      }
    }
    // 円・卵形。右下に三日月形の影がつく。
    ball(cx, cy, rx, ry, pal) {
      const [c, dark, light] = flat(pal);
      for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        const nx = (x - cx) / rx, ny = (y - cy) / ry;
        if (nx * nx + ny * ny > 1) continue;
        const shade = (nx + 0.42) ** 2 + (ny + 0.16) ** 2 > 1, shine = light && ((nx + 0.36) / 0.42) ** 2 + ((ny + 0.4) / 0.36) ** 2 < 1;
        this.set(x, y, shade ? dark : shine ? light : c);
      }
      return this;
    }
    // 自由な形。横幅の k の位置から右を影の色にする。
    body(pts, pal, k = 0.6) {
      const [c, dark] = flat(pal), xs = pts.map((q) => q[0]), a = Math.min(...xs), cut = a + (Math.max(...xs) - a) * k;
      this._inside(pts, (x, y) => this.set(x, y, x > cut ? dark : c));
      return this;
    }
    // 腕・尾・触手など、太さの変わる管。path の点をなめらかに通る。右下側が影。
    tube(path, r0, r1, pal) {
      const [c, dark] = flat(pal), P = [path[0], ...path, path[path.length - 1]], N = path.length - 1, at = [];
      for (let s = 0; s < N; s++) for (let k = 0, n = Math.ceil(Math.hypot(P[s + 2][0] - P[s + 1][0], P[s + 2][1] - P[s + 1][1]) * 1.6) + 2; k <= n; k++) {
        const t = k / n, [p, q, u, v] = [P[s], P[s + 1], P[s + 2], P[s + 3]];
        const f = (i) => 0.5 * (2 * q[i] + (u[i] - p[i]) * t + (2 * p[i] - 5 * q[i] + 4 * u[i] - v[i]) * t * t + (3 * q[i] - p[i] - 3 * u[i] + v[i]) * t ** 3);
        at.push([f(0), f(1), Math.max(0.6, r0 + ((r1 - r0) * (s + t)) / N)]);
      }
      const disc = (x0, y0, r, color) => { for (let y = Math.floor(y0 - r); y <= y0 + r; y++) for (let x = Math.floor(x0 - r); x <= x0 + r; x++) if ((x - x0) ** 2 + (y - y0) ** 2 <= r * r) this.set(x, y, color); };
      for (const [x, y, r] of at) disc(x, y, r, dark);
      for (const [x, y, r] of at) if (r > 1.6) disc(x - r * 0.26, y - r * 0.22, r * 0.74, c); else disc(x, y, r, c);
      return this;
    }
    line(x0, y0, x1, y1, c, w = 1) {
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1;
      for (let i = 0; i <= n; i++) this.rect(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), w, w, c);
      return this;
    }
    // 左右対称に描く。fn(m) の m は x を左右それぞれの位置に直す関数。
    both(fn, axis = (this.w - 1) / 2) { fn((x) => 2 * axis - x, -1); fn((x) => x, 1); return this; }
    // 光る目。暗いふち・光・ハイライト
    eye(x, y, w, h, c, hi = '#ffffff') { return this.rect(x - 1, y - 1, w + 2, h + 2, '#0b0612').rect(x, y, w, h, c).rect(x, y, Math.max(1, w >> 1), Math.max(1, h >> 1), hi); }
    crack(list, c, glow) { for (let i = 1; i < list.length; i++) { if (glow) { this.line(list[i - 1][0], list[i - 1][1] + 1, list[i][0], list[i][1] + 1, glow); } this.line(...list[i - 1], ...list[i], c); } return this; }
    // 決まった大きさのまま切り出す（アイコン用）
    crop(w, h) {
      const p = new EOA.Px(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) p.set(x, y, this.d[(y + PAD) * this.w + x + PAD]);
      return p.outline('#0b0918');
    }
    // 余白を切り落とし、ふちを付けて仕上げる。lift は地面から浮く高さ。
    done(lift = 0) {
      let x0 = this.w, x1 = 0, y0 = this.h, y1 = 0;
      this.d.forEach((c, i) => { if (c) { const x = i % this.w, y = Math.floor(i / this.w); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } });
      const p = new EOA.Px(x1 - x0 + 3, y1 - y0 + 3);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const c = this.d[y * this.w + x]; if (c) p.set(x - x0 + 1, y - y0 + 1, c); }
      p.lift = lift;
      return p.outline('#0b0918');
    }
  }
  EOA.Art = Art;

  // 色の並び（暗→明）
  EOA.RAMPS = {
    bone: ['#4a4048', '#7d7068', '#b3a68c', '#e0d6b8', '#fffbe6'], iron: ['#1c2036', '#343b5c', '#5a658f', '#8e9cc4', '#d5def5'], steel: ['#22303f', '#40566e', '#6f8ca6', '#a9c6da', '#eefaff'],
    gold: ['#4a2e10', '#8a5c1c', '#c8922f', '#f0c860', '#fff4b8'], red: ['#2e0a18', '#6a1428', '#a8263a', '#e05050', '#ff9c84'], crimson: ['#20060f', '#4a0e20', '#7c1c34', '#b03a4a', '#e07a78'],
    lava: ['#5a0f10', '#b02a14', '#ee6a1c', '#ffb43a', '#fff6b0'], rock: ['#1a1218', '#34242a', '#523a3c', '#7a5a52', '#a88672'], ember: ['#3a1410', '#722818', '#b04a22', '#e07c38', '#ffc070'],
    sea: ['#0a2036', '#14466a', '#2880a0', '#5cc0c8', '#c8fff0'], deep: ['#0c1430', '#1c2c60', '#3450a0', '#6488d8', '#b0d8ff'], jelly: ['#3a2a7a', '#6450c0', '#9a88f0', '#ccc4ff', '#ffffff'],
    shell: ['#401a28', '#7a3040', '#b8524e', '#e88a68', '#ffd0a0'], leaf: ['#0e2a1a', '#1e5230', '#3c8444', '#78b850', '#ccec80'], moss: ['#1a2614', '#35481e', '#5c7430', '#90a448', '#d0d880'],
    toxic: ['#241038', '#4e2068', '#86389a', '#c060c0', '#ffa8e8'], cap: ['#3e0c24', '#80183a', '#c8344a', '#f07060', '#ffc0a0'], cream: ['#5a4a4a', '#94806c', '#ccb894', '#f0e4c0', '#fffdf0'],
    ghost: ['#2c4468', '#4e7ca0', '#84b8d0', '#c0ecf0', '#ffffff'], cloth: ['#100c20', '#221c40', '#383066', '#584e90', '#8c84c4'], shroud: ['#0a1418', '#182c34', '#2c4c54', '#4c7678', '#8cb4a8'],
    brass: ['#3a2210', '#6e4a1c', '#a87a34', '#dcb05c', '#fff0b0'], copper: ['#38160e', '#70341e', '#a85c38', '#d89060', '#ffd4a8'], porcelain: ['#6a6078', '#a498b0', '#d8d0dc', '#f4f0f4', '#ffffff'],
    void: ['#07040f', '#160c2c', '#2c1854', '#502c8c', '#8c58d8'], star: ['#1a0a38', '#44187c', '#8434cc', '#cc74ff', '#ffe0ff'], demon: ['#280818', '#5a1030', '#942044', '#cc4058', '#ff8c80'],
    fur: ['#120c16', '#28202e', '#443848', '#6c5c6c', '#a4949c'], wing: ['#30324a', '#5c6284', '#98a0c0', '#d0d8ec', '#ffffff'], black: ['#050308', '#0e0a18', '#1c162c', '#322a4a', '#584e78'],
    hero: ['#0e1434', '#1e2a64', '#34489a', '#5a78cc', '#9cc0f8'], wood: ['#24140c', '#442818', '#6e4628', '#9c6c40', '#cca470'], skin: ['#1e3a1c', '#3a6428', '#64943a', '#98c454', '#d8ec90'],
  };
})(window);
