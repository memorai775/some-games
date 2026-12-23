// 死にゲー（ボス戦）：敵キャラの見た目・動き・攻撃と、ステージの進行（灯火・霧の門・ボス）
// 敵は game.js の fighters に混ぜて使う。ダメージ処理・弾・効果は game.js から ctx で受け取る。
(function (DA) {
'use strict';

const TAU = Math.PI * 2;
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return d; };
const ease = k => k < 0 ? 0 : k > 1 ? 1 : k * k * (3 - 2 * k);

// ======================================================================
// 敵の種類
// 攻撃：wind（構え）→ act（攻撃が当たる時間）→ rec（隙）。reach は届く距離、arc は届く角度（度）
// ======================================================================
const DEFS = {
  soldier: {
    name: '朽ちた兵士', color: '#cfc6ad', coins: 45, weapon: { name: '錆びた剣', color: '#8a6a4a' },
    hp: 150, radius: 0.42, height: 1.85, mass: 1, walk: 2.0, run: 4.4, accel: 9, turn: 6,
    poise: 70, staggerT: 0.7, parryStun: 1.7, riposteMul: 3, sight: 15, hear: 5, leash: 32, knockMul: 0.6, gunMul: 0.55,
    attacks: {
      slash:  { wind: 0.55, act: 0.16, rec: 0.55, reach: 2.3, arc: 110, dmg: 22, lunge: 3.5, track: 5, pose: 'sweepR', next: 'slash2', chain: 0.5 },
      slash2: { wind: 0.32, act: 0.16, rec: 0.75, reach: 2.3, arc: 110, dmg: 20, lunge: 3, track: 4, pose: 'sweepL' },
      thrust: { wind: 0.75, act: 0.18, rec: 0.85, reach: 3.3, arc: 34, dmg: 28, lunge: 7.5, track: 3.5, pose: 'thrust' },
      bash:   { wind: 0.4, act: 0.14, rec: 0.6, reach: 1.9, arc: 70, dmg: 8, lunge: 4, track: 6, pose: 'bash', guardBreak: true },
    },
  },
  hound: {
    name: '骨の猟犬', color: '#d3c9b0', coins: 25, weapon: { name: '牙', color: '#d3c9b0' },
    hp: 75, radius: 0.5, height: 1.05, mass: 0.7, walk: 3, run: 7.6, accel: 8, turn: 8,
    poise: 30, staggerT: 0.6, parryStun: 1.3, riposteMul: 3, sight: 18, hear: 7, leash: 36, knockMul: 1.2, gunMul: 0.55,
    attacks: {
      lunge: { wind: 0.5, act: 0.38, rec: 0.7, reach: 1.4, arc: 360, dmg: 18, track: 6, pose: 'lunge', body: true, speed: 12 },
      bite:  { wind: 0.3, act: 0.14, rec: 0.45, reach: 1.6, arc: 70, dmg: 12, lunge: 3, track: 7, pose: 'bite' },
    },
  },
  archer: {
    name: '朽ちた射手', color: '#c9c0a6', coins: 35, weapon: { name: '朽ちた弓', color: '#6a5238' },
    hp: 90, radius: 0.42, height: 1.85, mass: 1, walk: 0, run: 0, accel: 8, turn: 5,
    poise: 40, staggerT: 0.8, parryStun: 1.4, riposteMul: 3, sight: 34, hear: 6, leash: 999, knockMul: 0.3, gunMul: 0.55, stationary: true,
    attacks: {
      shoot: { wind: 1.1, act: 0.1, rec: 0.9, reach: 40, arc: 360, dmg: 26, track: 4, pose: 'draw', arrow: true },
      swipe: { wind: 0.4, act: 0.14, rec: 0.6, reach: 2.0, arc: 90, dmg: 12, lunge: 0, track: 6, pose: 'sweepR' },
    },
  },
  boss: {
    name: '灰の守護者', color: '#3a3a3e', coins: 800, weapon: { name: '灰の大剣', color: '#ff6a2a' },
    hp: 1400, radius: 1.0, height: 3.4, mass: 30, walk: 2.4, run: 5.6, accel: 5, turn: 1.9,
    poise: 190, staggerT: 1.6, parryStun: 2.2, riposteMul: 2.5, sight: 0, hear: 0, leash: 999, knockMul: 0.04, gunMul: 0.3, boss: true,
    attacks: {
      sweep:  { wind: 0.9, act: 0.22, rec: 0.9, reach: 5.2, arc: 170, dmg: 40, lunge: 2.5, track: 2.2, pose: 'sweepR', h: 2.6, next: 'sweep2', chain2: 0.7 },
      sweep2: { wind: 0.5, act: 0.22, rec: 1.0, reach: 5.2, arc: 170, dmg: 38, lunge: 2.5, track: 2.4, pose: 'sweepL', h: 2.6 },
      slam:   { wind: 1.1, act: 0.12, rec: 1.25, reach: 4.8, arc: 50, dmg: 55, lunge: 1.5, track: 2.6, pose: 'slam', h: 2.6, unparryable: true, impact: { r: 2.6, dmg: 20 }, ring2: true },
      charge: { wind: 0.85, act: 0.62, rec: 1.0, reach: 1.9, arc: 360, dmg: 45, track: 3, pose: 'charge', body: true, speed: 16, unparryable: true, h: 2.6 },
      leap:   { wind: 0.7, act: 0.95, rec: 1.4, reach: 0, arc: 0, dmg: 0, track: 3, pose: 'leap', leap: true, unparryable: true, impact: { r: 4.2, dmg: 50 } },
      stomp:  { wind: 0.5, act: 0.1, rec: 0.7, reach: 0, arc: 0, dmg: 0, track: 0, pose: 'stomp', unparryable: true, impact: { r: 3.2, dmg: 18, self: true } },
      whirl:  { wind: 0.8, act: 0.45, rec: 1.1, reach: 5.0, arc: 360, dmg: 35, track: 1.5, pose: 'whirl', h: 2.6, unparryable: true, phase2: true },
    },
  },
};
// 灯火での強化：コインで上げる。値段はレベルごとに上がる
const UPGRADES = {
  hp:    { name: '体力', desc: '最大体力 +12', max: 10, cost: l => 60 + l * 40, apply: P => { P.maxHp += 12; P.hp += 12; } },
  st:    { name: 'スタミナ', desc: '最大スタミナ +10', max: 10, cost: l => 60 + l * 40, apply: P => { P.staminaMax += 10; P.stamina = P.staminaMax; } },
  atk:   { name: '攻撃力', desc: '与えるダメージ +6%', max: 10, cost: l => 80 + l * 50, apply: P => { P.dmgMul += 0.06; } },
  flask: { name: '回復薬', desc: '回復薬の数 +1', max: 3, cost: l => 150 + l * 150, apply: P => { P.flaskMax += 1; P.flasks += 1; } },
};
const ARROW = { speed: 42, range: 60, dmg: 26, headMul: 1.3, color: 0x9a8a70, arrow: true, name: '矢' };

// ======================================================================
// 見た目
// ======================================================================
function M(color, o) { return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.85, metalness: 0 }, o || {})); }
const geoCache = {};
function cyl(rt, rb, len, mat, x = 0, y = 0, z = 0, seg = 8) {
  const k = 'c' + rt + '_' + rb + '_' + len + '_' + seg;
  const m = new THREE.Mesh(geoCache[k] || (geoCache[k] = new THREE.CylinderGeometry(rt, rb, len, seg)), mat);
  m.position.set(x, y, z); return m;
}
function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const k = 'b' + w + '_' + h + '_' + d;
  const m = new THREE.Mesh(geoCache[k] || (geoCache[k] = new THREE.BoxGeometry(w, h, d)), mat);
  m.position.set(x, y, z); return m;
}
function ball(r, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const k = 's' + r;
  const m = new THREE.Mesh(geoCache[k] || (geoCache[k] = new THREE.SphereGeometry(r, 10, 8)), mat);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz); return m;
}
// 裂けた布（ぼろぼろの端）
let clothTex = null;
function tornTexture() {
  if (clothTex) return clothTex;
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, 64, 128);
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 64; i += 4) { const h = 10 + Math.random() * 40; x.fillRect(i, 128 - h, 4, h); }
  for (let i = 0; i < 9; i++) { x.beginPath(); x.arc(Math.random() * 64, 20 + Math.random() * 80, 2 + Math.random() * 5, 0, TAU); x.fill(); }
  clothTex = new THREE.CanvasTexture(c);
  return clothTex;
}
function cloth(w, h, color) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ color, roughness: 1, side: THREE.DoubleSide, alphaMap: tornTexture(), alphaTest: 0.5, transparent: false }));
  m.geometry.translate(0, -h / 2, 0); // 上端を軸にして揺らす
  return m;
}

// 人型（骸骨の兵士・射手、ボス）。関節：腰・胴・頭・肩→ひじ→手・股関節→ひざ
// 手の先の武器は「前腕と直角に -Z 向き」が基準。wX で前腕まわりに回す
function buildHumanoid(kind) {
  const g = new THREE.Group();
  const body = new THREE.Group(); g.add(body);
  const boss = kind === 'boss';
  const bone = M(0xcfc6ad, { roughness: 0.92 });
  const boneDark = M(0x8d8572, { roughness: 1 });
  const sock = new THREE.MeshBasicMaterial({ color: 0x0a0806 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: boss ? 0xff7a2a : 0xff8a3a });
  const iron = M(0x3a3a3e, { metalness: 0.7, roughness: 0.42 });
  const ironHi = M(0x55555a, { metalness: 0.75, roughness: 0.35 });
  const rust = M(0x6e4a32, { metalness: 0.45, roughness: 0.75 });
  const clothC = kind === 'archer' ? 0x2b2a24 : boss ? 0x2a1c17 : 0x3b3029;
  const glow = M(0x2a2a2e, { metalness: 0.8, roughness: 0.3, emissive: new THREE.Color(boss ? 0xff5a1a : 0xff7a2a), emissiveIntensity: 0 });
  const mats = [bone, boneDark, iron, ironHi, rust, glow];
  const limbMat = boss ? iron : bone;

  const hips = new THREE.Group(); hips.position.y = 0.95; body.add(hips);
  const torso = new THREE.Group(); torso.position.y = 1.04; body.add(torso);
  const head = new THREE.Group(); head.position.y = 0.6; torso.add(head);

  if (!boss) {
    // 骨盤・背骨・あばら
    hips.add(box(0.24, 0.08, 0.12, bone), box(0.08, 0.1, 0.06, boneDark, 0, -0.06, 0));
    for (const sx of [-1, 1]) { const w = box(0.1, 0.12, 0.03, bone, sx * 0.11, 0.04, 0); w.rotation.z = sx * 0.4; hips.add(w); }
    torso.add(cyl(0.024, 0.028, 0.52, boneDark, 0, 0.26, 0.04));
    for (let i = 0; i < 4; i++) {
      const r = 0.13 - Math.abs(i - 1.5) * 0.012;
      const rib = new THREE.Mesh(new THREE.TorusGeometry(r, 0.013, 5, 14, Math.PI * 1.55), bone);
      rib.rotation.set(Math.PI / 2, 0, Math.PI * 1.22); rib.scale.set(1.1, 0.8, 1);
      rib.position.set(0, 0.2 + i * 0.065, 0.0);
      torso.add(rib);
    }
    torso.add(box(0.03, 0.2, 0.02, bone, 0, 0.32, -0.11)); // 胸骨
    { const cl = cyl(0.014, 0.014, 0.42, bone, 0, 0.45, -0.02); cl.rotation.z = Math.PI / 2; torso.add(cl); } // 鎖骨
    torso.add(cyl(0.02, 0.02, 0.12, boneDark, 0, 0.53, 0.02));
    // 頭蓋骨：眼窩の奥に残り火の目
    head.add(ball(0.11, bone, 0, 0.08, 0, 0.95, 1.05, 1.12));
    head.add(box(0.1, 0.035, 0.09, bone, 0, -0.03, -0.04));
    for (const sx of [-1, 1]) { head.add(ball(0.03, sock, sx * 0.042, 0.085, -0.088)); head.add(ball(0.013, eyeMat, sx * 0.042, 0.085, -0.103)); }
    head.add(box(0.03, 0.02, 0.02, sock, 0, 0.04, -0.11));
  } else {
    // 大騎士：黒い鎧・錆の縁取り・角のある兜・ぼろぼろのマント
    hips.add(box(0.36, 0.16, 0.24, iron), box(0.4, 0.06, 0.27, rust, 0, 0.07, 0));
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + Math.PI / 4; const p = box(0.16, 0.24, 0.03, ironHi, Math.sin(a) * 0.17, -0.12, Math.cos(a) * 0.13); p.rotation.y = a; p.rotation.x = 0.15; hips.add(p); }
    torso.add(box(0.32, 0.2, 0.22, iron, 0, 0.1, 0));
    torso.add(box(0.48, 0.34, 0.3, iron, 0, 0.36, 0));
    torso.add(box(0.4, 0.26, 0.05, ironHi, 0, 0.37, -0.16));
    torso.add(box(0.06, 0.24, 0.02, rust, 0, 0.37, -0.19));
    torso.add(box(0.3, 0.1, 0.26, ironHi, 0, 0.55, 0)); // 首当て
    head.add(cyl(0.12, 0.13, 0.22, iron, 0, 0.06, 0, 12));
    head.add(ball(0.12, iron, 0, 0.17, 0, 1, 0.6, 1));
    head.add(box(0.15, 0.016, 0.02, eyeMat, 0, 0.08, -0.125)); // 兜のすき間から光る目
    head.add(box(0.02, 0.1, 0.02, eyeMat, 0, 0.02, -0.125));
    for (const sx of [-1, 1]) {
      const h1 = cyl(0.035, 0.012, 0.3, boneDark, sx * 0.18, 0.2, 0); h1.rotation.z = -sx * 1.0; head.add(h1);
      const h2 = cyl(0.012, 0.004, 0.18, boneDark, sx * 0.3, 0.33, 0); h2.rotation.z = -sx * 0.3; head.add(h2);
    }
  }
  // 腕
  const arms = [];
  for (const sx of [1, -1]) {
    const sh = new THREE.Group(); sh.rotation.order = 'YXZ';
    sh.position.set(sx * (boss ? 0.29 : 0.21), 0.45, 0);
    if (boss) {
      sh.add(ball(0.13, ironHi, sx * 0.03, 0.03, 0, 1.4, 0.9, 1.25));
      for (let i = 0; i < 3; i++) { const sp = cyl(0.025, 0.002, 0.14, boneDark, sx * (0.06 + i * 0.04), 0.13, -0.05 + i * 0.05); sp.rotation.z = -sx * 0.5; sh.add(sp); }
      sh.add(cyl(0.07, 0.06, 0.28, iron, 0, -0.14, 0));
    } else {
      sh.add(ball(0.035, bone), cyl(0.026, 0.022, 0.28, limbMat, 0, -0.14, 0));
      if (kind === 'soldier' && sx < 0) sh.add(ball(0.08, rust, -0.02, 0.02, 0, 1.2, 0.7, 1.1)); // 左肩の錆びた肩当て
    }
    const elbow = new THREE.Group(); elbow.position.y = -0.28;
    if (boss) { elbow.add(ball(0.065, ironHi), cyl(0.06, 0.055, 0.25, iron, 0, -0.125, 0), box(0.1, 0.11, 0.11, ironHi, 0, -0.27, 0)); }
    else { elbow.add(ball(0.028, boneDark), cyl(0.012, 0.012, 0.25, bone, 0.015, -0.125, 0), cyl(0.011, 0.011, 0.25, bone, -0.015, -0.125, 0), box(0.05, 0.06, 0.03, bone, 0, -0.28, 0)); }
    const hand = new THREE.Group(); hand.position.y = -0.29; elbow.add(hand);
    sh.add(elbow);
    sh.userData = { elbow, hand };
    torso.add(sh); arms.push(sh);
  }
  // 脚
  const legs = [], knees = [];
  for (const sx of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(sx * (boss ? 0.12 : 0.09), 0.93, 0);
    const knee = new THREE.Group(); knee.position.y = -0.44;
    if (boss) {
      hip.add(cyl(0.11, 0.09, 0.44, iron, 0, -0.22, 0), box(0.2, 0.26, 0.2, ironHi, 0, -0.14, -0.02));
      knee.add(ball(0.08, ironHi, 0, 0, -0.03), cyl(0.08, 0.065, 0.42, iron, 0, -0.21, 0), box(0.14, 0.1, 0.3, ironHi, 0, -0.45, -0.05));
    } else {
      hip.add(cyl(0.032, 0.026, 0.44, bone, 0, -0.22, 0));
      knee.add(ball(0.036, boneDark), cyl(0.026, 0.02, 0.42, bone, 0, -0.21, 0), box(0.07, 0.03, 0.15, bone, 0, -0.44, -0.04));
      if (kind === 'soldier') knee.add(box(0.07, 0.16, 0.05, rust, 0, -0.12, -0.03)); // すね当て
    }
    hip.add(knee); body.add(hip); legs.push(hip); knees.push(knee);
  }
  const u = { body, torso, head, hips, legs, knees, armR: arms[0], armL: arms[1], mats, glow, eyeMat, capes: [] };

  // 装備
  if (kind === 'soldier') {
    head.add((() => { const h = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 8, 0, TAU, 0, Math.PI / 2), rust); h.position.y = 0.1; h.scale.set(1, 0.95, 1.1); return h; })());
    head.add(box(0.025, 0.1, 0.02, rust, 0, 0.08, -0.13));
    torso.add(box(0.2, 0.22, 0.04, rust, -0.07, 0.36, -0.13)); // 割れた胸当て
    const tab = cloth(0.26, 0.55, clothC); tab.position.set(0, 0.02, -0.08); hips.add(tab); u.capes.push(tab);
    // 錆びた直剣
    const sword = new THREE.Group();
    sword.add(cyl(0.016, 0.016, 0.16, boneDark, 0, 0, 0).rotateX(Math.PI / 2));
    sword.add(box(0.2, 0.025, 0.03, rust, 0, 0, -0.09));
    const blade = box(0.055, 0.012, 0.85, glow, 0, 0, -0.52); sword.add(blade);
    sword.add(box(0.02, 0.014, 0.6, rust, 0.01, 0.002, -0.45));
    u.armR.userData.hand.add(sword); u.weapon = sword;
    // 朽ちた丸盾（左手）
    const sh = new THREE.Group();
    const wood = M(0x4a3626, { roughness: 1 });
    // 盾の面は前腕の向き（手の -Y）を向く。前腕を前に出すと正面を守る
    const disc = cyl(0.3, 0.3, 0.04, wood, 0, 0, 0, 14); sh.add(disc);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.018, 5, 18), rust); rim.rotation.x = Math.PI / 2; sh.add(rim);
    sh.add(ball(0.06, rust, 0, -0.03, 0, 1, 0.6, 1));
    for (let i = 0; i < 3; i++) sh.add(box(0.5 - Math.abs(i - 1) * 0.18, 0.045, 0.012, M(0x3a2a1c), 0, -0.002, (i - 1) * 0.14));
    sh.position.set(0, 0.06, 0);
    u.armL.userData.hand.add(sh); u.shield = sh; mats.push(wood);
  } else if (kind === 'archer') {
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8, 0, TAU, 0, Math.PI * 0.62), M(clothC, { roughness: 1 }));
    hood.position.set(0, 0.08, 0.02); hood.scale.set(1, 1.15, 1.15); head.add(hood);
    const cape = cloth(0.42, 0.95, clothC); cape.position.set(0, 0.52, 0.12); torso.add(cape); u.capes.push(cape);
    const quiver = cyl(0.05, 0.045, 0.45, M(0x4a3626), 0.1, 0.32, 0.13); quiver.rotation.z = -0.3; torso.add(quiver);
    for (let i = 0; i < 4; i++) { const a = cyl(0.006, 0.006, 0.2, boneDark, 0.06 + i * 0.015, 0.62, 0.13); a.rotation.z = -0.3; torso.add(a); }
    // 弓（左手）：手の -Y が前。上下の腕木と弦。弦の真ん中は引くと手前（+Y）に動く
    const bow = new THREE.Group();
    const wood = M(0x5a4430, { roughness: 0.9 });
    for (const sz of [-1, 1]) { const limb = cyl(0.014, 0.008, 0.62, wood, 0, 0.08, sz * 0.3); limb.rotation.x = Math.PI / 2 - sz * 0.25; bow.add(limb); }
    bow.add(box(0.03, 0.03, 0.1, wood));
    const strMat = new THREE.MeshBasicMaterial({ color: 0xbcb4a0 });
    const s1 = cyl(0.003, 0.003, 1, strMat), s2 = cyl(0.003, 0.003, 1, strMat);
    bow.add(s1, s2);
    const arrow = new THREE.Group();
    arrow.add(cyl(0.006, 0.006, 0.7, boneDark, 0, 0, 0).rotateZ(0), box(0.02, 0.05, 0.003, bone, 0, 0.3, 0));
    const tip = cyl(0.0, 0.016, 0.05, glow, 0, -0.37, 0); arrow.add(tip);
    bow.add(arrow);
    u.armL.userData.hand.add(bow);
    u.bow = { g: bow, s1, s2, arrow, tipTop: new THREE.Vector3(0, 0.22, 0.58), tipBot: new THREE.Vector3(0, 0.22, -0.58) };
    mats.push(wood);
  } else if (boss) {
    // 大剣：黒い刀身に灰と残り火のひび
    const sword = new THREE.Group();
    sword.add(cyl(0.022, 0.022, 0.3, rust, 0, 0, 0.08).rotateX(Math.PI / 2));
    sword.add(box(0.38, 0.05, 0.05, ironHi, 0, 0, -0.08));
    sword.add(box(0.11, 0.022, 1.55, glow, 0, 0, -0.9));
    const crack = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.026, 1.3), new THREE.MeshBasicMaterial({ color: 0xff6a2a, transparent: true, opacity: 0.25 }));
    crack.position.set(0, 0, -0.85); sword.add(crack);
    u.armR.userData.hand.add(sword); u.weapon = sword; u.crack = crack;
    for (const sx of [-1, 0, 1]) { const c = cloth(0.26, 1.05, clothC); c.position.set(sx * 0.17, 0.52, 0.17); torso.add(c); u.capes.push(c); }
  }
  if (boss) body.scale.setScalar(1.85);
  g.userData = u;
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// 四つ足の骨の猟犬
function buildHound() {
  const g = new THREE.Group();
  const body = new THREE.Group(); body.position.y = 0.6; g.add(body);
  const bone = M(0xd3c9b0, { roughness: 0.92 }), dark = M(0x8d8572, { roughness: 1 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff8a3a });
  const glow = M(0x8d8572, { emissive: new THREE.Color(0xff7a2a), emissiveIntensity: 0 });
  for (let i = 0; i < 7; i++) { const z = -0.4 + i * 0.14; body.add(box(0.06, 0.07, 0.09, dark, 0, 0.05 + Math.sin(i / 6 * Math.PI) * 0.05, z)); body.add(box(0.015, 0.07, 0.02, bone, 0, 0.12 + Math.sin(i / 6 * Math.PI) * 0.05, z)); }
  for (let i = 0; i < 4; i++) {
    const r = 0.17 - Math.abs(i - 1.2) * 0.02;
    const rib = new THREE.Mesh(new THREE.TorusGeometry(r, 0.012, 5, 14, Math.PI * 1.5), bone);
    rib.rotation.z = -Math.PI * 0.25 - Math.PI / 2; rib.position.set(0, -0.05, -0.28 + i * 0.1); rib.scale.set(0.8, 1, 1);
    body.add(rib);
  }
  body.add(box(0.2, 0.08, 0.14, bone, 0, 0.02, 0.44));
  const neck = new THREE.Group(); neck.position.set(0, 0.06, -0.44); body.add(neck);
  for (let i = 0; i < 3; i++) neck.add(box(0.05, 0.05, 0.08, dark, 0, i * 0.04, -i * 0.07));
  const head = new THREE.Group(); head.position.set(0, 0.12, -0.24); neck.add(head);
  head.add(box(0.15, 0.12, 0.17, bone), box(0.09, 0.06, 0.2, bone, 0, -0.02, -0.17));
  for (const sx of [-1, 1]) { head.add(box(0.035, 0.035, 0.02, new THREE.MeshBasicMaterial({ color: 0x0a0806 }), sx * 0.045, 0.02, -0.085)); head.add(ball(0.012, eyeMat, sx * 0.045, 0.02, -0.095)); head.add(box(0.03, 0.06, 0.02, bone, sx * 0.055, 0.09, 0.03)); }
  for (let i = 0; i < 4; i++) head.add(box(0.012, 0.025, 0.012, bone, (i % 2 ? 1 : -1) * 0.03, -0.06, -0.12 - (i >> 1) * 0.08));
  const jaw = new THREE.Group(); jaw.position.set(0, -0.05, 0.02); head.add(jaw);
  jaw.add(box(0.08, 0.03, 0.26, bone, 0, -0.01, -0.13));
  for (let i = 0; i < 3; i++) jaw.add(box(0.01, 0.02, 0.01, bone, (i % 2 ? 1 : -1) * 0.025, 0.015, -0.1 - i * 0.07));
  const legs = [];
  for (const [x, z, rear] of [[-0.12, -0.32, 0], [0.12, -0.32, 0], [-0.13, 0.42, 1], [0.13, 0.42, 1]]) {
    const hip = new THREE.Group(); hip.position.set(x, 0, z); body.add(hip);
    hip.add(ball(0.035, dark), cyl(0.024, 0.02, 0.3, bone, 0, -0.15, 0));
    const knee = new THREE.Group(); knee.position.y = -0.3; hip.add(knee);
    knee.add(ball(0.025, dark), cyl(0.017, 0.014, 0.3, bone, 0, -0.15, 0), box(0.05, 0.025, 0.08, bone, 0, -0.3, -0.02));
    legs.push({ hip, knee, rear });
  }
  const tail = []; let par = body;
  for (let i = 0; i < 5; i++) { const t = new THREE.Group(); t.position.set(0, i ? 0 : 0.04, i ? 0.08 : 0.52); t.add(box(0.03 - i * 0.004, 0.03 - i * 0.004, 0.07, dark, 0, 0, 0.035)); par.add(t); tail.push(t); par = t; }
  g.userData = { body, neck, head, jaw, legs, tail, mats: [bone, dark, glow], glow, eyeMat, capes: [] };
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

function buildView(e) {
  const mesh = e.kind === 'hound' ? buildHound() : buildHumanoid(e.kind);
  return { mesh, tag: null, flash: 0, cur: null, deadK: 0 };
}

// ======================================================================
// 動き（ポーズ）
// ======================================================================
// 人型の姿勢：数値の組で表し、目標へなめらかに近づける
const H0 = { hy: 0, tx: 0, ty: 0, tz: 0, hx: 0, rX: 0.3, rY: 0, rZ: 0.08, rE: 0.9, lX: 0.3, lY: 0, lZ: -0.1, lE: 0.5, wX: -0.25, kB: 0.1, legS: 0, bx: 0 };
const POSES = {
  // [構えの終わり, 攻撃の終わり]
  sweepR: [{ rX: 1.3, rY: -1.4, rE: 0.3, wX: -1.5, ty: -0.55, tx: 0.05, kB: 0.35, hy: -0.06, legS: 0.25, lX: 0.6, lY: 0.4 }, { rX: 1.25, rY: 1.25, rE: 0.2, wX: -1.5, ty: 0.6, tx: -0.18, kB: 0.4, hy: -0.08, legS: 0.35, lX: 0.4, lY: -0.3 }],
  sweepL: [{ rX: 1.3, rY: 1.3, rE: 0.3, wX: -1.5, ty: 0.55, kB: 0.35, hy: -0.06, legS: 0.25 }, { rX: 1.25, rY: -1.3, rE: 0.2, wX: -1.5, ty: -0.6, tx: -0.18, kB: 0.4, hy: -0.08, legS: 0.35 }],
  thrust: [{ rX: -0.25, rE: 1.85, wX: -1.6, ty: -0.6, tx: 0.08, kB: 0.4, hy: -0.08, legS: -0.2, lX: 0.9, lY: -0.2, lE: 0.6 }, { rX: 1.5, rY: 0.1, rE: 0.05, wX: -1.55, ty: 0.35, tx: -0.3, kB: 0.55, hy: -0.12, legS: 0.55, lX: 0.2, lY: 0.3 }],
  bash: [{ lX: 1.0, lY: 0.7, lE: 0.3, ty: 0.5, kB: 0.3, hy: -0.05, rX: 0.2 }, { lX: 1.5, lY: -0.4, lE: 0.1, ty: -0.5, tx: -0.2, kB: 0.45, hy: -0.08, legS: 0.45, rX: 0.3 }],
  slam: [{ rX: 2.95, rY: 0.1, rE: 0.5, wX: 0.25, lX: 2.9, lY: -0.25, lE: 0.5, tx: 0.25, kB: 0.25, hy: -0.04 }, { rX: 0.75, rY: 0.1, rE: 0.1, wX: -1.55, lX: 0.8, lY: -0.35, lE: 0.1, tx: -0.55, kB: 0.7, hy: -0.16, legS: 0.4 }],
  charge: [{ rX: -0.2, rE: 1.8, wX: -1.6, lX: 0.5, lY: -0.6, lE: 1.2, ty: -0.5, tx: -0.15, kB: 0.6, hy: -0.12, legS: -0.3 }, { rX: 1.45, rE: 0.05, wX: -1.55, lX: 1.2, lY: -0.5, lE: 0.6, ty: 0.15, tx: -0.45, kB: 0.5, hy: -0.08, legS: 0.5 }],
  leap: [{ rX: 2.9, rE: 0.4, wX: 0.2, lX: 2.8, lY: -0.3, lE: 0.4, tx: 0.1, kB: 1.1, hy: -0.28 }, { rX: 0.7, rE: 0.1, wX: -1.55, lX: 0.75, lY: -0.35, tx: -0.6, kB: 0.8, hy: -0.2, legS: 0.3 }],
  stomp: [{ kB: 0.2, legS: -0.7, tx: 0.15, rX: 0.6, lX: 0.6 }, { kB: 0.6, legS: 0.3, hy: -0.14, tx: -0.2, rX: 0.4, lX: 0.4 }],
  whirl: [{ rX: 1.35, rY: -1.6, rE: 0.25, wX: -1.5, ty: -1.0, kB: 0.5, hy: -0.1, lX: 1.0, lY: -1.2 }, { rX: 1.35, rY: 1.4, rE: 0.25, wX: -1.5, ty: 1.0, kB: 0.5, hy: -0.1, lX: 1.0, lY: 1.0 }],
  draw: [{ lX: 1.57, lY: -0.15, lE: 0, rX: 1.45, rY: 0.75, rE: 2.3, wX: 0, ty: 0.35, hx: 0 }, { lX: 1.57, lY: -0.15, lE: 0, rX: 1.2, rY: -0.6, rE: 0.6, wX: 0, ty: 0.35 }],
};
const GUARD_POSE = { lX: 1.45, lY: -0.45, lE: 0.15, rX: 0.5, rE: 1.0, kB: 0.35, hy: -0.06, legS: 0.25, tx: -0.08 };
const STAGGER_POSE = { tx: 0.45, tz: 0.15, hx: 0.4, rX: 0.9, rZ: 0.9, rE: 0.3, lX: 0.8, lZ: -0.9, lE: 0.3, kB: 0.5, hy: -0.12, legS: -0.4 };
const ROAR_POSE = { tx: 0.45, hx: 0.6, rX: 1.2, rZ: 1.1, rE: 0.5, wX: -0.5, lX: 1.2, lZ: -1.1, lE: 0.5, kB: 0.6, hy: -0.15, legS: 0.3 };
const BOSS_IDLE = { rX: 0.35, rE: 1.0, wX: -0.55, lX: 0.5, lY: -0.5, lE: 1.1, kB: 0.25, hy: -0.05, legS: 0.2 };
const ARCHER_IDLE = { lX: 0.4, lE: 0.3, rX: 0.2, rE: 0.4 };

function targetPose(e) {
  const t = Object.assign({}, H0, e.kind === 'boss' ? BOSS_IDLE : e.kind === 'archer' ? ARCHER_IDLE : null);
  let rate = 10;
  if (!e.alive) return [t, 6];
  if (e.state === 'stagger') { Object.assign(t, STAGGER_POSE); rate = 14; }
  else if (e.state === 'roar') { Object.assign(t, ROAR_POSE); rate = 5; }
  else if (e.state === 'guard') { Object.assign(t, GUARD_POSE); rate = 16; }
  else if (e.state === 'attack' && e.atk) {
    const A = e.atk, P = POSES[A.pose];
    if (P) {
      const stg = e.stage;
      if (stg === 'wind') { Object.assign(t, P[0]); rate = 3.2 / Math.max(0.2, A.wind * e.windMul); }
      else if (stg === 'act') { Object.assign(t, P[1]); rate = A.pose === 'whirl' ? 6 : 26; }
      else { Object.assign(t, P[1]); rate = e.st - e.tAct < A.rec * 0.45 ? 30 : 5; if (e.st - e.tAct >= A.rec * 0.45) Object.assign(t, e.kind === 'boss' ? BOSS_IDLE : H0); }
    }
  } else if (e.kind === 'soldier' && e.aggro) Object.assign(t, { lX: 1.05, lY: -0.3, lE: 0.3, rX: 0.45, rE: 1.1, kB: 0.25, hy: -0.04 }); // 戦闘中は盾を軽く構える
  else if (e.kind === 'archer' && e.aggro) Object.assign(t, { lX: 1.2, lY: -0.15, lE: 0.2, rX: 0.8, rY: 0.4, rE: 1.2, ty: 0.3 });
  if (e.flinch > 0) { t.tx += 0.25 * e.flinch / 0.25; t.hx += 0.2; }
  return [t, rate];
}

function poseHumanoid(e, dt, time) {
  const v = e.view, u = v.mesh.userData;
  const [t, rate] = targetPose(e);
  if (!v.cur) v.cur = Object.assign({}, t);
  const c = v.cur, k = Math.min(1, rate * dt);
  for (const key in t) c[key] = lerp(c[key], t[key], k);
  const sp = Math.hypot(e.vel.x, e.vel.z), run = Math.min(1, sp / 4.5);
  const breathe = Math.sin(time * 2 + e.id) * 0.008;
  u.hips.position.y = 0.95 + c.hy; u.torso.position.y = 1.04 + c.hy + breathe;
  u.torso.rotation.set(c.tx - 0.12 * run, c.ty, c.tz);
  u.head.rotation.set(c.hx + 0.1 * run, 0, 0);
  for (let i = 0; i < 2; i++) {
    const ph = e.walkT + (i ? Math.PI : 0), s = i ? -1 : 1;
    u.legs[i].rotation.x = Math.sin(ph) * run * 0.7 + c.kB * 0.55 + c.legS * s;
    u.knees[i].rotation.x = -(c.kB + run * (0.2 + 0.7 * Math.max(0, -Math.cos(ph))));
  }
  const arm = (a, x, y, z, el) => { a.rotation.set(x - u.torso.rotation.x, y, z); a.userData.elbow.rotation.x = el; };
  arm(u.armR, c.rX + Math.sin(e.walkT) * run * 0.3, c.rY, c.rZ, c.rE);
  arm(u.armL, c.lX - Math.sin(e.walkT) * run * 0.3, c.lY, c.lZ, c.lE);
  if (u.weapon) u.weapon.rotation.x = c.wX;
  // 布の揺れ
  for (const cp of u.capes) cp.rotation.x = 0.15 + run * 0.5 + Math.sin(time * 3 + e.id) * 0.06;
  // 弓：引くほど弦の真ん中が手前に来る
  if (u.bow) {
    const drawK = e.state === 'attack' && e.atk && e.atk.arrow && e.stage === 'wind' ? ease(e.st / (e.atk.wind * e.windMul)) : 0;
    const B = u.bow, mid = new THREE.Vector3(0, 0.22 + drawK * 0.45, 0);
    for (const [s, tip] of [[B.s1, B.tipTop], [B.s2, B.tipBot]]) {
      s.position.copy(tip).add(mid).multiplyScalar(0.5);
      s.scale.y = tip.distanceTo(mid);
      s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), mid.clone().sub(tip).normalize());
    }
    B.arrow.visible = drawK > 0.05;
    B.arrow.position.set(0, mid.y - 0.36, 0);
  }
}

function poseHound(e, dt, time) {
  const v = e.view, u = v.mesh.userData;
  const sp = Math.hypot(e.vel.x, e.vel.z), run = Math.min(1, sp / 6);
  const A = e.state === 'attack' ? e.atk : null, stg = e.stage;
  let crouch = 0, jawOpen = 0.05, headDip = 0, stretch = 0, tilt = 0;
  if (A && A.pose === 'lunge') { if (stg === 'wind') { crouch = ease(e.st / (A.wind * e.windMul)); jawOpen = 0.3; } else if (stg === 'act') { stretch = 1; jawOpen = 0.7; } else crouch = 0.3; }
  if (A && A.pose === 'bite') { if (stg === 'wind') { headDip = -0.3; jawOpen = 0.6; } else if (stg === 'act') { headDip = 0.4; jawOpen = 0.05; } }
  if (e.state === 'stagger') tilt = 0.4;
  if (!e.aggro && e.alive) headDip = 0.15 + Math.sin(time * 1.3 + e.id) * 0.05; // 地面のにおいを嗅ぐ
  if (!v.cur) v.cur = { crouch: 0, jaw: 0, dip: 0, st: 0, tilt: 0 };
  const c = v.cur, k = Math.min(1, dt * 14);
  c.crouch = lerp(c.crouch, crouch, k); c.jaw = lerp(c.jaw, jawOpen, Math.min(1, dt * 22)); c.dip = lerp(c.dip, headDip, k); c.st = lerp(c.st, stretch, k); c.tilt = lerp(c.tilt, tilt, k);
  const gallop = e.walkT * 0.8;
  u.body.position.y = 0.6 - c.crouch * 0.18 + Math.abs(Math.sin(gallop)) * 0.05 * run + (stg === 'act' && A && A.pose === 'lunge' ? Math.sin(Math.min(1, (e.st - e.tWind) / A.act) * Math.PI) * 0.35 : 0);
  u.body.rotation.x = Math.sin(gallop) * 0.08 * run - c.crouch * 0.12;
  u.body.rotation.z = c.tilt;
  u.neck.rotation.x = -0.25 - c.dip + c.crouch * 0.35;
  u.head.rotation.x = 0.2 + c.dip * 0.5;
  u.jaw.rotation.x = c.jaw;
  for (const L of u.legs) {
    const ph = gallop + (L.rear ? Math.PI * 0.7 : 0) + (L.hip.position.x > 0 ? 0.35 : 0);
    let hx = Math.sin(ph) * 0.7 * run, kx = L.rear ? 0.35 + Math.max(0, Math.cos(ph)) * 0.5 * run : -0.2 - Math.max(0, -Math.cos(ph)) * 0.6 * run;
    hx += L.rear ? c.crouch * -0.6 + c.st * 0.9 : c.crouch * 0.3 - c.st * 1.0;
    kx += L.rear ? c.crouch * 0.9 : -c.crouch * 0.4;
    if (L.rear) { L.hip.rotation.x = hx - 0.35; L.knee.rotation.x = kx + 0.35; } else { L.hip.rotation.x = hx; L.knee.rotation.x = kx; }
  }
  u.tail.forEach((t, i) => { t.rotation.y = Math.sin(time * (e.aggro ? 9 : 3) + i * 0.6) * 0.25; t.rotation.x = -0.15 - (e.aggro ? 0.1 : 0); });
}

// 構えの終わりに武器が光る（赤＝パリィできない攻撃）
function poseGlow(e) {
  const u = e.view.mesh.userData;
  let g = 0;
  if (e.state === 'attack' && e.atk && e.stage === 'wind') g = ease((e.st / (e.atk.wind * e.windMul) - 0.55) / 0.45);
  if (e.state === 'attack' && e.atk && e.stage === 'act') g = 1;
  const red = e.atk && e.atk.unparryable;
  if (u.glow) {
    u.glow.emissive.setHex(red ? 0xff2a10 : 0xff8a3a);
    u.glow.emissiveIntensity = g * 1.6 + (e.phase2 ? 0.6 + Math.sin(e.st * 9) * 0.15 : 0);
  }
  if (u.crack) u.crack.material.opacity = 0.25 + g * 0.6 + (e.phase2 ? 0.4 : 0);
  if (u.eyeMat) u.eyeMat.color.setHex(e.state === 'stagger' ? 0x4a2a1a : e.aggro ? (red && g > 0 ? 0xff3a1a : 0xffa04a) : 0xc86a2a);
}

function pose(e, dt, time) {
  const v = e.view, m = v.mesh;
  if (!e.alive) {
    // 倒れて崩れ、地面に沈んで消える
    v.deadK += dt;
    const k = v.deadK;
    m.visible = k < 3.2;
    if (!m.visible) return;
    if (k < dt * 1.5) m.traverse(o => { if (o.isMesh && o.material) { o.material = o.material.clone(); o.material.transparent = true; } });
    m.rotation.x = lerp(m.rotation.x, e.kind === 'hound' ? 0 : -1.45 * (e.kind === 'boss' ? 0.9 : 1), Math.min(1, dt * 5));
    m.rotation.z = e.kind === 'hound' ? lerp(m.rotation.z, 1.4, Math.min(1, dt * 5)) : 0;
    m.position.y = e.pos.y + (e.kind === 'boss' ? 0.4 : 0.15) - Math.max(0, k - 1.4) * 0.5;
    const op = clamp(1 - (k - 1.6) / 1.5, 0, 1);
    m.traverse(o => { if (o.isMesh && o.material) o.material.opacity = op; });
    return;
  }
  m.visible = true; m.rotation.x = 0; m.rotation.z = 0;
  m.position.copy(e.pos);
  m.rotation.y = e.yaw;
  if (e.kind === 'hound') poseHound(e, dt, time); else poseHumanoid(e, dt, time);
  poseGlow(e);
}

// ======================================================================
// 敵の本体
// ======================================================================
let nextId = 500;
class Enemy {
  constructor(kind, spawn) {
    const D = DEFS[kind];
    this.kind = kind; this.def = D; this.id = nextId++;
    this.name = D.name; this.color = D.color; this.isEnemy = true; this.isBoss = !!D.boss; this.team = 1;
    this.radius = D.radius; this.height = D.height; this.mass = D.mass; this.knockMul = D.knockMul;
    this.weapon = { name: D.weapon.name, color: D.weapon.color, kind: 'melee' }; this.weapons = [this.weapon]; this.slot = 0;
    this.shield = null; this.kills = 0; this.deaths = 0;
    this.home = new THREE.Vector3(spawn.x, spawn.y || 0, spawn.z); this.homeYaw = spawn.yaw || 0;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.reset();
  }
  reset() {
    const D = this.def;
    this.pos.copy(this.home); this.vel.set(0, 0, 0); this.yaw = this.homeYaw; this.pitch = 0;
    this.hp = this.maxHp = D.hp; this.alive = true; this.respawnT = Infinity;
    this.state = 'idle'; this.st = 0; this.atk = null; this.stage = ''; this.atkHit = false;
    this.aggro = false; this.cd = 0.5 + Math.random(); this.poise = D.poise; this.poiseT = 0; this.riposteT = 0; this.flinch = 0;
    this.guard = false; this.guardT = 0; this.guardHits = 0; this.invulnT = 0; this.staggerT = 0; this.parried = false;
    this.onGround = true; this.walkT = Math.random() * 10; this.regenT = 0;
    this.path = null; this.pathT = 0; this.strafe = Math.random() < 0.5 ? 1 : -1; this.strafeT = 0; this.seenSwing = -1;
    this.phase2 = false; this.windMul = 1; this.moveMul = 1; this.leapCd = 4; this.chargeCd = 3; this.recentMoves = [];
    this.leapFrom = null; this.leapTo = null; this.chargeDir = null;
    if (this.view) { this.view.cur = null; this.view.deadK = 0; }
  }
  get eyeY() { return this.pos.y + this.height * 0.86; }
  get parrying() { return false; }
  get guardArc() { return 0.25; }
  guardReduce(kind) { return kind === 'bullet' ? 0.95 : kind === 'wave' ? 0.7 : 0.85; }
}

function los(W, a, ay, b, by) { return W.segHit(a.x, a.y + ay, a.z, b.x, b.y + by, b.z) == null; }

function enter(e, state) { e.state = state; e.st = 0; if (state !== 'guard') e.guard = false; if (state !== 'attack') { e.atk = null; e.stage = ''; } }

function startAttack(e, key, ctx) {
  const A = e.def.attacks[key];
  enter(e, 'attack');
  e.atk = A; e.atkKey = key; e.stage = 'wind'; e.atkHit = false;
  e.tWind = A.wind * e.windMul; e.tAct = e.tWind + A.act;
  e.recentMoves.push(key); if (e.recentMoves.length > 3) e.recentMoves.shift();
  ctx.onEnemyWind(e, A);
}

function wake(e, ctx) {
  if (e.aggro) return;
  e.aggro = true;
  if (e.state === 'idle' || e.state === 'return') enter(e, 'chase');
  ctx.onEnemyWake(e);
}

// 攻撃を受けたとき（game.js の damage から呼ばれる）：体勢値を削り、尽きたらよろける
function onHit(e, amount, attacker, opts, ctx) {
  e.poiseT = 0; e.flinch = 0.25;
  if (!e.aggro && !e.isBoss) wake(e, ctx);
  if (opts.blocked) { // 盾で受けた：何度も受けると崩れる
    e.guardHits++;
    if (e.guardHits >= 3) { e.guardHits = 0; enter(e, 'stagger'); e.staggerT = 1.0; ctx.onGuardBreak(e); }
    return;
  }
  if (e.state === 'roar') return;
  e.poise -= amount * (opts.melee ? 1 : 0.5);
  if (e.poise <= 0) {
    e.poise = e.def.poise;
    if (!(e.state === 'attack' && e.isBoss && e.stage === 'act')) { enter(e, 'stagger'); e.staggerT = e.def.staggerT; ctx.onPoiseBreak(e); }
  }
}

// 移動先への速度（見えていれば直進、見えなければ経路をたどる）
function steer(e, target, speed, ctx, dt) {
  const W = ctx.world;
  let tx = target.x, tz = target.z;
  const see = Math.abs(target.y - e.pos.y) < 1.2 && los(W, e.pos, 0.6, target, 0.6);
  if (!see) {
    e.pathT -= dt;
    if (!e.path || e.pathT <= 0) { e.path = W.findPath(e.pos, target) || []; e.pathT = 0.7; }
    while (e.path.length && Math.hypot(e.path[0].x - e.pos.x, e.path[0].z - e.pos.z) < 0.7) e.path.shift();
    if (e.path.length) { tx = e.path[0].x; tz = e.path[0].z; }
  } else e.path = null;
  const dx = tx - e.pos.x, dz = tz - e.pos.z, d = Math.hypot(dx, dz);
  if (d < 0.05) return [0, 0];
  return [dx / d * speed, dz / d * speed];
}

function turnTo(e, yaw, rate, dt) { const d = angDiff(yaw, e.yaw); e.yaw += clamp(d, -rate * dt, rate * dt); }

// ---- 種類ごとの戦い方（追いかけ中に何をするか） ----
function thinkSoldier(e, P, dist, yawTo, ctx, dt) {
  const D = e.def;
  // プレイヤーが斬りかかってきたら半分くらいの確率で盾を構える
  if (P.swingT >= 0 && P.swingCount !== e.seenSwing && dist < 4.5) {
    e.seenSwing = P.swingCount;
    if (Math.random() < 0.5) { enter(e, 'guard'); e.guard = true; e.guardT = 0; e.guardDur = 0.7 + Math.random() * 0.5; return [0, 0]; }
  }
  if (e.cd <= 0 && Math.abs(angDiff(yawTo, e.yaw)) < 0.6) {
    if (dist < 2.2 && P.guard && P.guardT > 0.5) { startAttack(e, 'bash', ctx); return [0, 0]; }
    if (dist < 2.4) { startAttack(e, Math.random() < 0.75 ? 'slash' : 'bash', ctx); return [0, 0]; }
    if (dist < 4.2 && dist > 2.6 && Math.random() < 0.5) { startAttack(e, 'thrust', ctx); return [0, 0]; }
  }
  // 間合い 3〜6m では横歩きで様子を見る
  e.strafeT -= dt;
  if (e.strafeT <= 0) { e.strafeT = 1 + Math.random() * 1.6; e.strafe = Math.random() < 0.5 ? 1 : -1; e.circle = Math.random() < 0.55 && e.cd > 0; }
  if (dist < 6 && dist > 2.2 && e.circle) {
    const sx = Math.cos(yawTo) * e.strafe, sz = -Math.sin(yawTo) * e.strafe;
    return [sx * D.walk, sz * D.walk];
  }
  return dist > 2.0 ? steer(e, P.pos, dist > 7 ? D.run : D.walk * 1.4, ctx, dt) : [0, 0];
}
function thinkHound(e, P, dist, yawTo, ctx, dt) {
  const D = e.def;
  if (e.cd <= 0 && dist < 6.5 && dist > 2.5 && Math.abs(angDiff(yawTo, e.yaw)) < 0.5 && los(ctx.world, e.pos, 0.5, P.pos, 0.5)) { startAttack(e, 'lunge', ctx); return [0, 0]; }
  if (e.cd <= 0 && dist < 1.8) { startAttack(e, 'bite', ctx); return [0, 0]; }
  // 正面を避けて回り込む
  if (dist < 7 && e.cd > 0) {
    const tang = e.strafe, ang = yawTo + Math.PI + tang * 0.9; // プレイヤーから見て斜め横へ
    const tx = P.pos.x + Math.sin(ang) * -4.5, tz = P.pos.z + Math.cos(ang) * -4.5;
    e.strafeT -= dt; if (e.strafeT <= 0) { e.strafeT = 1.5 + Math.random(); if (Math.random() < 0.4) e.strafe *= -1; }
    return steer(e, new THREE.Vector3(tx, P.pos.y, tz), D.run * 0.85, ctx, dt);
  }
  return steer(e, P.pos, D.run, ctx, dt);
}
function thinkArcher(e, P, dist, yawTo, ctx) {
  if (e.cd <= 0 && dist < 2.4) { startAttack(e, 'swipe', ctx); return [0, 0]; }
  if (e.cd <= 0 && dist < 38 && los(ctx.world, e.pos, 1.5, P.pos, 1.2) && Math.abs(angDiff(yawTo, e.yaw)) < 0.4) startAttack(e, 'shoot', ctx);
  return [0, 0];
}
function thinkBoss(e, P, dist, yawTo, ctx, dt) {
  const D = e.def, facing = Math.abs(angDiff(yawTo, e.yaw));
  e.leapCd -= dt; e.chargeCd -= dt;
  const recent = k => e.recentMoves.filter(m => m === k).length;
  if (e.cd <= 0) {
    if (dist < 4 && facing > 1.9 && Math.random() < 0.7) { startAttack(e, e.phase2 && Math.random() < 0.5 ? 'whirl' : 'stomp', ctx); return [0, 0]; } // 背後に回られたら
    if (dist > 11 && e.leapCd <= 0 && facing < 0.6) { e.leapCd = e.phase2 ? 6 : 9; startAttack(e, 'leap', ctx); return [0, 0]; }
    if (dist > 6 && dist < 15 && e.chargeCd <= 0 && facing < 0.35) { e.chargeCd = e.phase2 ? 4 : 6; startAttack(e, 'charge', ctx); return [0, 0]; }
    if (dist < 5 && facing < 0.8) {
      const opts = [['sweep', 3 - recent('sweep')], ['slam', 2.5 - recent('slam')]];
      if (e.phase2) opts.push(['whirl', 1.6 - recent('whirl')]);
      let sum = opts.reduce((s, o) => s + Math.max(0.2, o[1]), 0), r = Math.random() * sum;
      for (const [k, w] of opts) { r -= Math.max(0.2, w); if (r <= 0) { startAttack(e, k, ctx); return [0, 0]; } }
    }
  }
  if (dist > 3.6) return steer(e, P.pos, (dist > 9 ? D.run : D.walk) * e.moveMul, ctx, dt);
  return [0, 0];
}

// 攻撃の当たり（扇形）
function arcHit(e, A, P, ctx) {
  const dx = P.pos.x - e.pos.x, dz = P.pos.z - e.pos.z, dist = Math.hypot(dx, dz);
  if (dist - DA.FIGHTER.RADIUS > A.reach || Math.abs(P.pos.y - e.pos.y) > (A.h || 1.7)) return false;
  if (A.arc < 360 && dist > 0.8) {
    const ang = Math.abs(angDiff(Math.atan2(-dx, -dz), e.yaw));
    if (ang * 180 / Math.PI > A.arc / 2 + 8) return false;
  }
  return los(ctx.world, e.pos, 1.1, P.pos, 1.1);
}
function hitPlayer(e, A, P, ctx, extra) {
  const dx = P.pos.x - e.pos.x, dz = P.pos.z - e.pos.z, d = Math.max(0.01, Math.hypot(dx, dz));
  const point = new THREE.Vector3(P.pos.x - dx / d * 0.3, P.pos.y + 1.2, P.pos.z - dz / d * 0.3);
  const res = ctx.damage(P, (extra && extra.dmg) || A.dmg, e, Object.assign({ melee: true, point, unparryable: !!A.unparryable, guardBreak: !!A.guardBreak, stagger: e.isBoss ? 0.45 : 0.28, enemyHit: true }, extra || {}));
  if (res === 'hit') { const kn = e.isBoss ? 7 : 3.5; P.vel.x += dx / d * kn; P.vel.z += dz / d * kn; }
  return res;
}
// 範囲攻撃（地面の衝撃）。跳んでいれば当たらない
function aoe(e, cx, cz, r, dmg, ctx) {
  const P = ctx.player;
  ctx.onImpact(e, cx, cz, r);
  if (!P.alive) return;
  const d = Math.hypot(P.pos.x - cx, P.pos.z - cz);
  const gy = ctx.world.groundAt(P.pos.x, P.pos.z, 0.3, P.pos.y + 0.1);
  if (d - DA.FIGHTER.RADIUS > r || P.pos.y - gy > 0.7 || Math.abs(P.pos.y - e.pos.y) > 2.5) return;
  hitPlayer(e, { dmg, unparryable: true }, P, ctx, { dmg, aoe: true });
}

function step(e, dt, ctx) {
  const P = ctx.player, W = ctx.world, D = e.def;
  if (!e.alive) return;
  e.st += dt; e.cd -= dt; e.invulnT -= dt; e.riposteT -= dt; e.flinch = Math.max(0, e.flinch - dt); e.poiseT += dt;
  if (e.poiseT > (e.isBoss ? 4 : 2.5)) e.poise = D.poise;
  if (e.parried) { // パリィされた：大きくよろけ、致命の一撃を受け付ける
    e.parried = false; enter(e, 'stagger'); e.staggerT = D.parryStun; e.riposteT = D.parryStun + 0.15;
  }
  const dx = P.pos.x - e.pos.x, dz = P.pos.z - e.pos.z, dist = Math.hypot(dx, dz);
  const yawTo = Math.atan2(-dx, -dz);
  // 気づく：視界の中で見えている、または近い
  if (!e.aggro && !e.isBoss && P.alive && e.state !== 'return' && dist < D.sight && Math.abs(P.pos.y - e.pos.y) < 6) {
    const front = Math.abs(angDiff(yawTo, e.yaw)) < 1.4 || D.stationary;
    if (dist < D.hear || (front && los(W, e.pos, 1.4, P.pos, 1.4))) wake(e, ctx);
  }
  // 離れすぎたら持ち場へ戻る
  if (e.aggro && !e.isBoss && (!P.alive || Math.hypot(e.pos.x - e.home.x, e.pos.z - e.home.z) > D.leash || Math.hypot(dx, dz) > D.leash + 6) && e.state !== 'attack') {
    e.aggro = false; enter(e, D.stationary ? 'idle' : 'return');
  }
  if (e.isBoss && !P.alive && e.state === 'chase') enter(e, 'idle');

  let wv = [0, 0];
  let turnRate = D.turn * (e.phase2 ? 1.5 : 1), face = e.aggro ? yawTo : e.homeYaw;
  switch (e.state) {
    case 'idle':
      if (!e.aggro) { face = e.homeYaw; turnRate = 2; }
      else enter(e, 'chase');
      break;
    case 'return': {
      wv = steer(e, e.home, D.walk * 1.3, ctx, dt);
      face = Math.atan2(-wv[0], -wv[1]);
      if (Math.hypot(e.pos.x - e.home.x, e.pos.z - e.home.z) < 0.8) { enter(e, 'idle'); e.hp = e.maxHp; }
      break;
    }
    case 'chase': {
      if (!P.alive) { wv = [0, 0]; break; }
      if (e.kind === 'soldier') wv = thinkSoldier(e, P, dist, yawTo, ctx, dt);
      else if (e.kind === 'hound') { wv = thinkHound(e, P, dist, yawTo, ctx, dt); if (e.state === 'chase' && (wv[0] || wv[1]) && dist > 3) face = Math.atan2(-wv[0], -wv[1]); }
      else if (e.kind === 'archer') wv = thinkArcher(e, P, dist, yawTo, ctx);
      else if (e.kind === 'boss') wv = thinkBoss(e, P, dist, yawTo, ctx, dt);
      break;
    }
    case 'guard': {
      e.guardT += dt;
      const sx = Math.cos(yawTo) * e.strafe, sz = -Math.sin(yawTo) * e.strafe;
      wv = [sx * 0.9 - dx / Math.max(dist, 0.1) * (dist < 1.8 ? 1.2 : 0), sz * 0.9 - dz / Math.max(dist, 0.1) * (dist < 1.8 ? 1.2 : 0)];
      if (e.guardT > e.guardDur) { enter(e, 'chase'); if (dist < 2.6 && Math.random() < 0.5) startAttack(e, Math.random() < 0.6 ? 'slash' : 'bash', ctx); }
      break;
    }
    case 'stagger':
      e.staggerT -= dt; turnRate = 0;
      if (e.staggerT <= 0) { enter(e, 'chase'); e.cd = Math.min(e.cd, 0.2); }
      break;
    case 'roar': {
      turnRate = 1;
      if (!e.roared && e.st > 0.7) { e.roared = true; ctx.onRoar(e); const d2 = Math.hypot(dx, dz); if (d2 < 6) { P.vel.x += dx / Math.max(d2, 0.1) * 12; P.vel.z += dz / Math.max(d2, 0.1) * 12; ctx.damage(P, 8, e, { melee: true, unparryable: true, aoe: true }); } }
      if (e.st > 2.3) { e.phase2 = true; e.windMul = 0.8; e.moveMul = 1.25; enter(e, 'chase'); e.cd = 0.3; }
      break;
    }
    case 'attack': stepAttack(e, dt, ctx, P, dist, yawTo); turnRate = 0; wv = e.attackVel || [0, 0]; break;
  }
  // ボス：体力が半分を切ったら咆哮して第2形態へ
  if (e.isBoss && !e.phase2 && e.hp < e.maxHp * 0.5 && e.state !== 'roar' && !(e.state === 'attack' && e.stage === 'act') && !e.leapFrom) { enter(e, 'roar'); e.roared = false; }

  if (turnRate > 0) turnTo(e, face, turnRate, dt);
  physics(e, dt, ctx, wv);
}

function stepAttack(e, dt, ctx, P, dist, yawTo) {
  const A = e.atk;
  e.attackVel = [0, 0];
  const fx = -Math.sin(e.yaw), fz = -Math.cos(e.yaw);
  if (e.st < e.tWind) {
    e.stage = 'wind';
    turnTo(e, yawTo, A.track * (e.phase2 ? 1.25 : 1), dt);
    if (A.arrow) e.pitch = Math.atan2((P.pos.y + 1.2) - e.eyeY, Math.max(1, dist));
    if (A.leap && e.st < 0.1) e.leapFrom = null;
  } else if (e.st < e.tAct) {
    if (e.stage !== 'act') { // 攻撃の瞬間
      e.stage = 'act';
      if (A.leap) { // 目標地点を決めて跳ぶ
        const lead = 0.35;
        e.leapFrom = e.pos.clone();
        e.leapTo = new THREE.Vector3(P.pos.x + P.vel.x * lead, 0, P.pos.z + P.vel.z * lead);
        const back = Math.hypot(e.leapTo.x - e.pos.x, e.leapTo.z - e.pos.z);
        if (back > 2) { e.leapTo.x -= (e.leapTo.x - e.pos.x) / back * 1.2; e.leapTo.z -= (e.leapTo.z - e.pos.z) / back * 1.2; }
        ctx.onLeap(e);
      }
      if (A.body) e.chargeDir = new THREE.Vector3(fx, 0, fz);
      if (A.arrow) {
        const o = new THREE.Vector3(e.pos.x + fx * 0.5, e.eyeY - 0.15, e.pos.z + fz * 0.5);
        const tFly = dist / ARROW.speed;
        const aim = new THREE.Vector3(P.pos.x + P.vel.x * tFly * 0.7, P.pos.y + 1.25, P.pos.z + P.vel.z * tFly * 0.7);
        ctx.spawnArrow(e, o, aim.sub(o).normalize(), ARROW);
      }
      ctx.onEnemyStrike(e, A);
    }
    const k = (e.st - e.tWind) / A.act;
    if (A.lunge) e.attackVel = [fx * A.lunge, fz * A.lunge];
    if (A.body) {
      e.attackVel = [e.chargeDir.x * A.speed, e.chargeDir.z * A.speed];
      if (!e.atkHit && P.alive && Math.hypot(P.pos.x - e.pos.x, P.pos.z - e.pos.z) < e.radius + DA.FIGHTER.RADIUS + 0.45 && Math.abs(P.pos.y - e.pos.y) < (A.h || 1.4)) { e.atkHit = true; hitPlayer(e, A, P, ctx); }
    } else if (A.leap && e.leapFrom) {
      e.pos.x = lerp(e.leapFrom.x, e.leapTo.x, k); e.pos.z = lerp(e.leapFrom.z, e.leapTo.z, k);
      const gy = ctx.world.groundAt(e.pos.x, e.pos.z, 0.5, 20);
      e.pos.y = Math.max(gy, lerp(e.leapFrom.y, gy, k) + Math.sin(k * Math.PI) * 5.5);
      e.vel.set(0, 0, 0);
    } else if (A.reach && !e.atkHit && P.alive && arcHit(e, A, P, ctx)) {
      // 回転斬りは攻撃時間の真ん中で当たる
      if (A.pose !== 'whirl' || k > 0.3) { e.atkHit = true; hitPlayer(e, A, P, ctx); }
    }
  } else {
    if (e.stage === 'act') { // 攻撃の終わり：衝撃
      e.stage = 'rec';
      if (A.leap && e.leapFrom) { e.pos.y = ctx.world.groundAt(e.pos.x, e.pos.z, 0.5, 20); e.leapFrom = null; }
      if (A.impact) {
        const off = A.impact.self ? 0 : A.leap ? 0 : 3.2;
        const cx = e.pos.x + fx * off, cz = e.pos.z + fz * off;
        aoe(e, cx, cz, A.impact.r, A.impact.dmg, ctx);
        if (A.ring2 && e.phase2) ctx.spawnRing(e, cx, cz);
        if (A.leap && e.phase2) ctx.spawnRing(e, cx, cz);
      }
    }
    if (e.st > e.tAct + A.rec) {
      const nx = A.next;
      const chain = e.isBoss ? (e.phase2 ? (A.chain2 || 0) : 0.25) : (A.chain || 0);
      if (nx && Math.random() < chain && dist < A.reach + 2 && P.alive) startAttack(e, nx, ctx);
      else { enter(e, 'chase'); e.cd = e.isBoss ? (e.phase2 ? 0.2 + Math.random() * 0.6 : 0.6 + Math.random() * 1.0) : 0.7 + Math.random() * 1.1; }
    }
  }
}

function physics(e, dt, ctx, wv) {
  const W = ctx.world, D = e.def;
  const forced = e.state === 'attack' && e.atk && e.stage === 'act' && (e.atk.body || e.atk.lunge);
  const k = Math.min(1, (forced ? 20 : e.state === 'stagger' ? 3 : D.accel) * dt);
  e.vel.x += (wv[0] - e.vel.x) * k; e.vel.z += (wv[1] - e.vel.z) * k;
  if (e.leapFrom) { e.walkT += 0; return; }
  const px = e.pos.x, pz = e.pos.z;
  e.pos.x += e.vel.x * dt; e.pos.z += e.vel.z * dt;
  W.pushOut(e.pos, e.radius, e.pos.y);
  if (forced && e.atk.body) { // 突進が壁にぶつかったら止まる
    const moved = Math.hypot(e.pos.x - px, e.pos.z - pz), want = Math.hypot(e.vel.x, e.vel.z) * dt;
    if (want > 0.05 && moved < want * 0.35) { e.st = e.tAct; ctx.onWallHit(e); }
  }
  if (e.isBoss) { const B = DA.SOULS.bossArena; e.pos.x = clamp(e.pos.x, B.minX + 1, B.maxX - 1); e.pos.z = clamp(e.pos.z, B.minZ + 1, B.maxZ - 0.5); }
  e.vel.y -= 20 * dt; e.pos.y += e.vel.y * dt;
  const gy = W.groundAt(e.pos.x, e.pos.z, e.radius * 0.6, e.pos.y);
  if (e.pos.y <= gy) { e.pos.y = gy; e.vel.y = 0; e.onGround = true; }
  else if (e.onGround && e.vel.y <= 0 && e.pos.y - gy < 0.6) { e.pos.y = gy; e.vel.y = 0; }
  else e.onGround = false;
  e.walkT += dt * Math.hypot(e.vel.x, e.vel.z) * (e.kind === 'hound' ? 1.5 : e.isBoss ? 0.9 : 1.6);
}

// ======================================================================
// ステージの進行：灯火（休むと回復・敵が復活）、霧の門、ボス、衝撃の輪
// ======================================================================
const SPAWNS = [
  ['soldier', { x: 0, z: 29, yaw: Math.PI }],
  ['soldier', { x: -10, z: 29, yaw: -Math.PI / 2 }],
  ['hound', { x: 10, z: 30, yaw: Math.PI / 2 }],
  ['soldier', { x: -6, z: 9, yaw: Math.PI }],
  ['soldier', { x: 6, z: 0, yaw: Math.PI * 0.8 }],
  ['hound', { x: -11, z: 13, yaw: Math.PI }],
  ['hound', { x: -13, z: 11, yaw: Math.PI }],
  ['archer', { x: 16.5, y: 3, z: 13, yaw: Math.PI * 0.75 }],
  ['archer', { x: -16.5, y: 2.5, z: 1.5, yaw: -Math.PI * 0.8 }],
  ['boss', { x: 0, z: -42, yaw: Math.PI }],
];

function flameMesh(scale) {
  const g = new THREE.Group();
  const cols = [0xff5a1a, 0xff9a3a, 0xffd27a];
  cols.forEach((c, i) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.16 - i * 0.04, 0.55 - i * 0.12, 7), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.y = 0.25 - i * 0.04; g.add(m);
  });
  g.scale.setScalar(scale);
  return g;
}

function fogTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  const gr = x.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,.8)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(200,205,215,${Math.random() * 0.25})`; x.beginPath(); x.arc(Math.random() * 128, Math.random() * 128, 6 + Math.random() * 18, 0, TAU); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; return t;
}

// 落としたコインの山（金色に光る。明かりを増やすと描き直しで重くなるので光る板で表す）
function coinPile() {
  const g = new THREE.Group();
  const gold = M(0xd8a83a, { metalness: 0.8, roughness: 0.3, emissive: new THREE.Color(0x6a4a10), emissiveIntensity: 0.8 });
  for (let i = 0; i < 9; i++) { const c = cyl(0.09, 0.09, 0.025, gold, (Math.random() - 0.5) * 0.4, 0.02 + i * 0.012, (Math.random() - 0.5) * 0.4, 12); c.rotation.z = (Math.random() - 0.5) * 0.4; g.add(c); }
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const x = cv.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,220,120,1)'); gr.addColorStop(1, 'rgba(255,180,60,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.scale.set(1.6, 1.6, 1); glow.position.y = 0.4; g.add(glow);
  g.userData.glow = glow;
  return g;
}

function start(ctx) {
  const L = DA.SOULS;
  const group = new THREE.Group(); ctx.scene.add(group);
  const lights = []; // {light, base, obj}
  const stoneM = M(0x5c564c), ashM = M(0x2a2522, { roughness: 1 }), ironM = M(0x3a3836, { metalness: 0.6, roughness: 0.5 }), woodM = M(0x3a2c20);
  function addLight(x, y, z, color, intensity, dist, flame) {
    const lt = new THREE.PointLight(color, intensity, dist, 1.6);
    lt.position.set(x, y, z); group.add(lt);
    lights.push({ light: lt, base: intensity, flame, seed: Math.random() * 10 });
    return lt;
  }
  // 灯火：石の輪・灰の山・突き立った剣・炎
  const bonfires = L.bonfires.map(b => {
    const g = new THREE.Group(); g.position.set(b.x, 0, b.z); group.add(g);
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, s = box(0.32, 0.2, 0.24, stoneM, Math.cos(a) * 0.75, 0.1, Math.sin(a) * 0.75); s.rotation.y = -a; g.add(s); }
    const ash = new THREE.Mesh(new THREE.ConeGeometry(0.6, 0.3, 10), ashM); ash.position.y = 0.15; g.add(ash);
    for (let i = 0; i < 5; i++) { const l = cyl(0.04, 0.04, 0.7, woodM, Math.cos(i) * 0.15, 0.3, Math.sin(i) * 0.15); l.rotation.set(Math.cos(i * 2) * 0.9, 0, Math.sin(i * 2) * 0.9); g.add(l); }
    const sw = new THREE.Group(); sw.add(box(0.05, 0.9, 0.012, ironM, 0, 0.45, 0), box(0.22, 0.03, 0.04, ironM, 0, 0.92, 0), cyl(0.018, 0.018, 0.18, woodM, 0, 1.03, 0));
    sw.rotation.z = 0.12; sw.position.y = 0.15; g.add(sw);
    const fl = flameMesh(1.4); fl.position.y = 0.25; g.add(fl);
    addLight(b.x, 1.2, b.z, 0xff8a3a, 1.8, 16, fl);
    return { x: b.x, z: b.z, name: b.name, g, flame: fl };
  });
  // 壁の松明
  for (const t of L.torches) {
    const g = new THREE.Group(); g.position.set(t.x, t.y, t.z); group.add(g);
    const st = cyl(0.04, 0.03, 0.55, woodM, t.face * 0.12, 0, 0); st.rotation.z = t.face * 0.5; g.add(st);
    g.add(box(0.06, 0.12, 0.12, ironM, 0, -0.1, 0));
    const fl = flameMesh(0.7); fl.position.set(t.face * 0.26, 0.22, 0); g.add(fl);
    addLight(t.x + t.face * 0.5, t.y + 0.4, t.z, 0xff8a3a, 1.1, 13, fl);
  }
  // ボスの広間の大きなかがり火
  for (const b of L.braziers) {
    const g = new THREE.Group(); g.position.set(b.x, 0, b.z); group.add(g);
    g.add(cyl(0.12, 0.2, 1.2, ironM, 0, 0.6, 0), cyl(0.6, 0.35, 0.35, ironM, 0, 1.35, 0, 12));
    const fl = flameMesh(2.2); fl.position.y = 1.45; g.add(fl);
    addLight(b.x, 2.6, b.z, 0xff7a2a, 2.0, 30, fl);
  }
  // 霧の門
  const fogTex = fogTexture();
  const G = L.gate;
  const fogMat = new THREE.MeshBasicMaterial({ map: fogTex, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false, color: 0xd8dce6 });
  const fog = new THREE.Group();
  for (let i = 0; i < 3; i++) { const p = new THREE.Mesh(new THREE.PlaneGeometry(G.half * 2, 5), fogMat); p.position.set(0, 2.5, -0.5 + i * 0.5); fog.add(p); }
  fog.position.set(G.x, 0, G.z); group.add(fog);

  const enemies = SPAWNS.map(([k, s]) => new Enemy(k, s));
  const boss = enemies.find(e => e.isBoss);
  const rings = [];

  const run = {
    enemies, boss, bonfires, rings, group,
    checkpoint: 0, lastRest: -1, deaths: 0, time: 0, won: false, wonT: 0,
    coins: 0, earned: 0, lost: null, nearBonfire: -1, levels: { hp: 0, st: 0, atk: 0, flask: 0 },
    // コイン
    addCoins(n) { run.coins += n; run.earned += n; },
    upgradeCost(k) { const U = UPGRADES[k], l = run.levels[k]; return l >= U.max ? Infinity : U.cost(l); },
    buy(k, P) {
      const c = run.upgradeCost(k);
      if (run.coins < c) return false;
      run.coins -= c; run.levels[k]++; UPGRADES[k].apply(P);
      return true;
    },
    // 力尽きた：持っているコインをその場に落とす（前に落としたものは消える）
    dropCoins(P) {
      const old = run.lost ? run.lost.amount : 0;
      if (run.lost) { group.remove(run.lost.mesh); run.lost = null; }
      if (run.coins > 0) {
        const mesh = coinPile();
        mesh.position.set(P.pos.x, P.pos.y, P.pos.z); group.add(mesh);
        run.lost = { x: P.pos.x, y: P.pos.y, z: P.pos.z, amount: run.coins, mesh };
      }
      run.coins = 0;
      return old;
    },
    gateSealed: false, bossSeen: false,
    // 灯火で休む：体力と回復薬が戻り、ボス以外の敵がよみがえる
    rest(i, P, silent) {
      run.checkpoint = i; run.lastRest = i;
      P.hp = P.maxHp; P.flasks = P.flaskMax; P.stamina = P.staminaMax;
      for (const e of enemies) if (!e.isBoss) { e.reset(); ctx.refreshView(e); }
      if (!silent) ctx.onRest(bonfires[i]);
    },
    resetBoss() { boss.reset(); ctx.refreshView(boss); run.gateSealed = false; },
    placePlayer(P) {
      const b = bonfires[run.checkpoint];
      P.pos.set(b.x, 0, b.z + 1.8); P.yaw = 0; P.pitch = 0;
    },
    spawnRing(e, cx, cz) {
      const mesh = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 64), new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      mesh.rotation.x = -Math.PI / 2; mesh.position.set(cx, 0.08, cz); group.add(mesh);
      rings.push({ e, cx, cz, r: 0.5, max: 14, speed: 9, mesh, hit: false });
    },
    update(dt, P) {
      run.time += dt;
      const t = run.time;
      for (const L2 of lights) { L2.light.intensity = L2.base * (0.85 + Math.sin(t * 11 + L2.seed) * 0.08 + Math.sin(t * 23 + L2.seed * 3) * 0.06); if (L2.flame) { L2.flame.scale.y = L2.flame.scale.x * (0.9 + Math.sin(t * 14 + L2.seed) * 0.12); L2.flame.rotation.y += dt * 2; } }
      fogTex.offset.x = (t * 0.05) % 1;
      fogMat.opacity = run.gateSealed ? 0.9 : 0.62 + Math.sin(t * 2) * 0.06;
      if (!P.alive || run.won) return;
      // 灯火：近づくと休む（同じ灯火では、いったん離れてから）
      bonfires.forEach((b, i) => {
        const d = Math.hypot(P.pos.x - b.x, P.pos.z - b.z);
        if (d < 2.3 && run.lastRest !== i) run.rest(i, P);
      });
      run.nearBonfire = bonfires.findIndex(b => Math.hypot(P.pos.x - b.x, P.pos.z - b.z) < 3);
      // 落としたコインを拾う
      if (run.lost) {
        const Lc = run.lost;
        Lc.mesh.rotation.y += dt * 1.5; Lc.mesh.userData.glow.material.opacity = 0.55 + Math.sin(t * 4) * 0.2;
        if (Math.hypot(P.pos.x - Lc.x, P.pos.z - Lc.z) < 1.4 && Math.abs(P.pos.y - Lc.y) < 1.5) {
          run.coins += Lc.amount; group.remove(Lc.mesh); run.lost = null; ctx.onRecover(Lc.amount);
        }
      }
      if (run.lastRest >= 0) { const b = bonfires[run.lastRest]; if (Math.hypot(P.pos.x - b.x, P.pos.z - b.z) > 5) run.lastRest = -1; }
      // 霧の門をくぐったら閉じてボス戦
      if (!run.gateSealed && P.pos.z < G.z - 1.6 && Math.abs(P.pos.x - G.x) < 22) {
        run.gateSealed = true; boss.aggro = true; enter(boss, 'chase'); boss.cd = 1.5;
        ctx.onBossStart(boss, !run.bossSeen); run.bossSeen = true;
      }
      if (run.gateSealed && P.pos.z > G.z - 1.4) { P.pos.z = G.z - 1.4; if (P.vel.z > 0) P.vel.z = 0; } // 霧の壁は戻れない
      // 衝撃の輪：広がる輪に触れると当たる（跳ぶか回避で避けられる）
      for (let i = rings.length - 1; i >= 0; i--) {
        const R = rings[i];
        R.r += R.speed * dt;
        R.mesh.scale.setScalar(R.r);
        R.mesh.material.opacity = 0.85 * (1 - R.r / R.max);
        const d = Math.hypot(P.pos.x - R.cx, P.pos.z - R.cz);
        const gy = ctx.world.groundAt(P.pos.x, P.pos.z, 0.3, P.pos.y + 0.1);
        if (!R.hit && Math.abs(d - R.r) < 0.55 && P.pos.y - gy < 0.45) { R.hit = true; hitPlayer(R.e, { dmg: 26, unparryable: true }, P, ctx, { dmg: 26, aoe: true, unblockable: true }); }
        if (R.r >= R.max) { group.remove(R.mesh); R.mesh.geometry.dispose(); R.mesh.material.dispose(); rings.splice(i, 1); }
      }
      // 第2形態：体から残り火が舞う
      if (boss.alive && boss.phase2 && Math.random() < dt * 30) ctx.ember(boss);
    },
    clearRings() { for (const R of rings) group.remove(R.mesh); rings.length = 0; },
    dispose() { ctx.scene.remove(group); },
  };
  return run;
}

DA.Souls = { DEFS, ARROW, UPGRADES, Enemy, buildView, pose, step, onHit, start, SPAWNS };
})(window.DA);
