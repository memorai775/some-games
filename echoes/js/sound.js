// BGMと効果音。音声ファイルは使わず、すべてこのコードで鳴らす（自作）。
// ブラウザの決まりで、最初に画面を押すまで音は出ない。
(function (root) {
  'use strict';
  const EOA = (root.EOA = root.EOA || {});
  let ctx = null, musicBus, soundBus, noiseBuf, track = null, name = '', step = 0, nextAt = 0, timer = 0;
  const volume = { music: 50, sound: 70 };
  const freq = (note) => 440 * 2 ** ((note - 69) / 12);

  function ready() {
    if (ctx) return true;
    try {
      ctx = new (root.AudioContext || root.webkitAudioContext)();
      const out = ctx.createDynamicsCompressor(); out.connect(ctx.destination);
      musicBus = ctx.createGain(); soundBus = ctx.createGain(); musicBus.connect(out); soundBus.connect(out);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      apply();
      return true;
    } catch { ctx = null; return false; } // 音が使えない環境でも遊べるように
  }
  // 人の耳に合わせて、つまみの値を2乗して音量にする
  function apply() { if (ctx) { musicBus.gain.value = (volume.music / 100) ** 2 * 0.9; soundBus.gain.value = (volume.sound / 100) ** 2; } }

  // 1音。to があれば音程がすべる。
  function tone(bus, at, { note, hz, to, type = 'square', len = 0.15, vol = 0.2 }) {
    const o = ctx.createOscillator(), g = ctx.createGain(), f = hz || freq(note);
    o.type = type; o.frequency.setValueAtTime(f, at);
    if (to) o.frequency.exponentialRampToValueAtTime(to, at + len);
    g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(vol, at + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(g).connect(bus); o.start(at); o.stop(at + len + 0.02);
  }
  function noise(bus, at, { len = 0.15, vol = 0.2, hz = 1200, to, type = 'lowpass' }) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; f.type = type; f.frequency.setValueAtTime(hz, at); if (to) f.frequency.exponentialRampToValueAtTime(to, at + len);
    g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    s.connect(f).connect(g).connect(bus); s.start(at); s.stop(at + len);
  }

  // ---- 効果音 ----
  const T = (at, o) => tone(soundBus, at, o), N = (at, o) => noise(soundBus, at, o);
  const run = (at, notes, gap, o) => notes.forEach((note, i) => T(at + i * gap, { note, ...o }));
  const SOUNDS = {
    button:  (t) => T(t, { note: 76, len: 0.05, vol: 0.07 }),
    card:    (t) => { N(t, { len: 0.09, vol: 0.16, hz: 3000, to: 900, type: 'bandpass' }); T(t, { note: 69, len: 0.05, vol: 0.05 }); },
    no:      (t) => run(t, [48, 45], 0.08, { len: 0.1, vol: 0.12 }),
    turn:    (t) => run(t, [64, 71], 0.07, { type: 'triangle', len: 0.18, vol: 0.18 }),
    hit:     (t) => { N(t, { len: 0.14, vol: 0.4, hz: 2400, to: 300 }); T(t, { hz: 220, to: 70, len: 0.12, vol: 0.22 }); },
    bigHit:  (t) => { N(t, { len: 0.4, vol: 0.6, hz: 3200, to: 120 }); T(t, { hz: 170, to: 32, type: 'triangle', len: 0.4, vol: 0.6 }); },
    hurt:    (t) => { T(t, { hz: 320, to: 60, type: 'sawtooth', len: 0.2, vol: 0.22 }); N(t, { len: 0.16, vol: 0.3, hz: 900 }); },
    guard:   (t) => { run(t, [81, 88], 0.03, { type: 'triangle', len: 0.16, vol: 0.16 }); N(t, { len: 0.05, vol: 0.15, hz: 5000, type: 'highpass' }); },
    echo:    (t, n = 1) => T(t, { note: 69 + n * 4, type: 'triangle', len: 0.22, vol: 0.2 }),
    fire:    (t) => { N(t, { len: 0.5, vol: 0.5, hz: 300, to: 2600 }); T(t, { hz: 90, to: 260, type: 'sawtooth', len: 0.4, vol: 0.14 }); },
    ice:     (t) => { run(t, [88, 93, 96, 100], 0.05, { type: 'sine', len: 0.35, vol: 0.14 }); N(t, { len: 0.2, vol: 0.1, hz: 6000, type: 'highpass' }); },
    thunder: (t) => { for (const d of [0, 0.12]) { N(t + d, { len: 0.18, vol: 0.45, hz: 7000, to: 500 }); T(t + d, { hz: 1200, to: 80, type: 'sawtooth', len: 0.14, vol: 0.16 }); } },
    fusion:  (t) => { run(t, [57, 64, 69, 76, 81], 0.045, { type: 'sawtooth', len: 0.45, vol: 0.11 }); N(t + 0.2, { len: 0.5, vol: 0.45, hz: 4000, to: 200 }); T(t + 0.2, { hz: 200, to: 40, type: 'triangle', len: 0.5, vol: 0.5 }); },
    power:   (t) => T(t, { hz: 110, to: 330, type: 'sawtooth', len: 0.35, vol: 0.13 }),
    dark:    (t) => T(t, { hz: 500, to: 70, type: 'triangle', len: 0.5, vol: 0.3 }),
    seal:    (t) => { for (const d of [0, 0.07, 0.14]) N(t + d, { len: 0.05, vol: 0.28, hz: 4200, type: 'bandpass' }); T(t + 0.16, { hz: 180, to: 60, type: 'triangle', len: 0.22, vol: 0.32 }); },
    charge:  (t) => { T(t, { hz: 60, to: 240, type: 'sawtooth', len: 0.7, vol: 0.18 }); T(t, { hz: 63, to: 250, type: 'sawtooth', len: 0.7, vol: 0.12 }); },
    rage:    (t) => { T(t, { hz: 130, to: 45, type: 'sawtooth', len: 0.9, vol: 0.3 }); N(t, { len: 0.6, vol: 0.4, hz: 700, to: 120 }); },
    good:    (t) => run(t, [72, 76, 79], 0.07, { type: 'triangle', len: 0.2, vol: 0.18 }),
    poison:  (t) => { for (const d of [0, 0.09, 0.2]) T(t + d, { hz: 240 + d * 900, to: 480 + d * 900, type: 'sine', len: 0.1, vol: 0.2 }); T(t, { hz: 150, to: 90, type: 'triangle', len: 0.35, vol: 0.2 }); },
    dodge:   (t) => N(t, { len: 0.2, vol: 0.3, hz: 900, to: 5000, type: 'bandpass' }),
    revive:  (t) => { T(t, { hz: 80, to: 320, type: 'triangle', len: 0.6, vol: 0.35 }); run(t + 0.15, [57, 63, 69, 75], 0.09, { type: 'sine', len: 0.5, vol: 0.16 }); },
    win:     (t) => run(t, [64, 67, 71, 76, 79], 0.1, { len: 0.28, vol: 0.12 }),
    lose:    (t) => run(t, [57, 55, 52, 45], 0.2, { type: 'triangle', len: 0.45, vol: 0.28 }),
    clear:   (t) => { run(t, [60, 64, 67, 72, 76, 79, 84], 0.12, { len: 0.4, vol: 0.12 }); run(t + 0.9, [60, 67, 76], 0, { type: 'triangle', len: 1.4, vol: 0.16 }); },
    tick:    (t, n = 0) => T(t, { note: 72 + (n % 5) * 2, len: 0.05, vol: 0.09 }),
    prize:   (t, tier = 1) => run(t, [[52, 47], [67, 72], [67, 72, 76, 79], [60, 67, 72, 76, 79, 84, 88]][tier], 0.08, { type: tier ? 'square' : 'triangle', len: 0.3, vol: 0.13 }),
  };

  // ---- BGM ----
  // root：基準の音。chords：小節ごとの和音（基準からの半音）。bass / arp / drum：16分音符の並び。
  // lead：8分音符の旋律（基準の2オクターブ上からの半音。. は休み、小節は | で区切る）。
  const TRACKS = {
    home:    { bpm: 66, root: 45, chords: [[0, 7, 15], [-4, 8, 12], [3, 10, 19], [-2, 7, 14]], bass: 'x.......x.......', arp: '0...1...2...1...', drum: '', lead: '0...3.7. | 8...7.3. | 10..7.3. | 2....... | 0...3.7. | 12..10.8. | 7...5.3. | 2.......' },
    map0:    { bpm: 84, root: 43, chords: [[0, 7, 12], [0, 8, 12], [-2, 5, 10], [0, 7, 15]], bass: 'x.....x...x.....', arp: '0.1.2.1.0.1.2.1.', drum: 'k.......h.......', lead: '0..3..5. | 7..5..3. | 2..5..2. | 0.......' },
    map1:    { bpm: 78, root: 47, chords: [[0, 7, 14], [-5, 7, 11], [-4, 8, 15], [-7, 5, 12]], bass: 'x.........x.....', arp: '2.1.0.1.2...1...', drum: '....h.......h...', lead: '14..12..7. | 11...7... | 15..12.8. | 12.......' },
    map2:    { bpm: 70, root: 40, chords: [[0, 6, 12], [1, 8, 13], [0, 7, 15], [-2, 6, 10]], bass: 'x...x.......x...', arp: '0.....1.....2...', drum: 'k.........k.....', lead: '0...6... | 8...7... | 3...... | 1...0...' },
    battle0: { bpm: 132, root: 45, chords: [[0, 7, 12], [0, 7, 15], [-4, 3, 8], [-2, 5, 10]], bass: 'x.xxx.x.x.xxx.x.', arp: '0.2.1.2.0.2.1.2.', drum: 'k...s...k.k.s...', lead: '0.3.7.5. | 3.5.7... | 8.7.3.0. | 2.5.10.. | 12.10.7.. | 7.5.3.5. | 3..0..3. | 2.......' },
    battle1: { bpm: 138, root: 47, chords: [[0, 7, 14], [3, 10, 15], [-2, 5, 14], [-4, 8, 12]], bass: 'x..x..x.x..x..x.', arp: '012.012.012.012.', drum: 'k..hs..hk..hs.h.', lead: '7..14..12. | 10..7.3. | 5..10..14. | 12..8..7. | 14..15..14. | 10.7.10.. | 9..5..2. | 3.......' },
    battle2: { bpm: 126, root: 40, chords: [[0, 7, 12], [1, 8, 13], [0, 6, 12], [-2, 5, 10]], bass: 'x.xx..x.x.xx.xx.', arp: '0.1.2.1.0.1.2.1.', drum: 'k.k.s..kk.k.s.s.', lead: '0..1..0. | 8..7..1. | 6..3..0. | 5..2..-2. | 12..13.12. | 8.7.8... | 6.7.6.3. | 1.......' },
    map3:    { bpm: 88, root: 41, chords: [[0, 7, 12], [1, 8, 13], [0, 7, 15], [-2, 5, 13]], bass: 'x..x....x..x....', arp: '0.....1.0.....2.', drum: 'k...h...k...s...', lead: '0...1... | 3..1.0.. | 7...5... | 3..1....' },
    map4:    { bpm: 72, root: 45, chords: [[0, 7, 14], [5, 12, 17], [-4, 7, 12], [-5, 7, 11]], bass: 'x.......x.......', arp: '0.1.2...2.1.0...', drum: '....h...........', lead: '7...14.. | 12..9... | 11..7... | 5...2...' },
    map5:    { bpm: 92, root: 43, chords: [[0, 6, 12], [3, 9, 15], [-1, 6, 11], [2, 8, 14]], bass: 'x...x...x...x...', arp: '0.2.1...0.2.1...', drum: 'h.......h...h...', lead: '0.3.6... | 9.6.3... | 11.6.5.. | 8...2...' },
    map6:    { bpm: 60, root: 38, chords: [[0, 7, 15], [-4, 8, 15], [-7, 5, 12], [-5, 7, 11]], bass: 'x...............', arp: '0...1...2...1...', drum: 'k...............', lead: '15...14. | 12...8.. | 8...7... | 11......' },
    map7:    { bpm: 96, root: 48, chords: [[0, 7, 12], [-3, 4, 12], [-7, 5, 9], [-5, 7, 11]], bass: 'x...x...x...x...', arp: '012.012.012.012.', drum: 'h...h...h...s...', lead: '12.7.4.7. | 9.4.0.4. | 5.9.12.9. | 11.7.2...' },
    map8:    { bpm: 64, root: 42, chords: [[0, 7, 14], [2, 9, 16], [-3, 6, 13], [-1, 8, 15]], bass: 'x.........x.....', arp: '2...1...0.....1.', drum: '', lead: '14......9 | 16...... | 13...6.. | 15...8..' },
    map9:    { bpm: 58, root: 36, chords: [[0, 7, 12], [1, 7, 13], [0, 6, 12], [-1, 6, 11]], bass: 'x.......x...x...', arp: '0.......1.......', drum: 'k.......k.......', lead: '0....... | 1...7... | 6....... | -1......' },
    battle3: { bpm: 140, root: 41, chords: [[0, 7, 12], [1, 8, 13], [0, 7, 15], [-2, 5, 10]], bass: 'x.x.xxx.x.x.xxx.', arp: '0.0.2.1.0.0.2.1.', drum: 'k.k.s...k.k.s.s.', lead: '0.0.3.1. | 0...7... | 8.7.5.3. | 1.3.0... | 12..10.8. | 7.8.7.5. | 3.5.3.1. | 0.......' },
    battle4: { bpm: 130, root: 45, chords: [[0, 7, 14], [-4, 8, 12], [5, 12, 17], [-5, 7, 11]], bass: 'x...x.x.x...x.x.', arp: '0121012101210121', drum: 'k..hs..hk.khs..h', lead: '14.12.7... | 8.12.15.. | 17..14.12. | 11..7.... | 7.9.11.12. | 14..12.8. | 9.12.17.. | 14.......' },
    battle5: { bpm: 136, root: 43, chords: [[0, 6, 12], [3, 9, 15], [1, 7, 13], [-1, 6, 11]], bass: 'x..xx.x.x..xx.x.', arp: '0.1.2.0.1.2.0.1.', drum: 'k.h.s.h.k.k.s.h.', lead: '0.3.6.3. | 9..6..3. | 7.4.1... | 6.3.-1.. | 12.9.6.9. | 15..12.9. | 13.10.7.. | 11.......' },
    battle6: { bpm: 122, root: 38, chords: [[0, 7, 15], [-4, 3, 12], [-2, 5, 14], [-5, 2, 11]], bass: 'x.xxx.xxx.xxx.xx', arp: '0...2...1...2...', drum: 'k...s.k.k.k.s...', lead: '15..14.12. | 12..8.... | 10..14..17. | 14..11... | 0.3.7.12. | 15.12.8.. | 17.14.10.. | 11.......' },
    battle7: { bpm: 148, root: 48, chords: [[0, 7, 12], [-3, 4, 9], [-4, 3, 8], [-5, 2, 11]], bass: 'x.x.x.x.x.x.x.x.', arp: '0120120120120120', drum: 'k.hhs.hhk.hhs.hh', lead: '12.7.12.7. | 9.4.9.4. | 8.3.8.12. | 11.7.2... | 0.4.7.12. | 9.12.16.. | 15.12.8.. | 14.11.7..' },
    battle8: { bpm: 134, root: 42, chords: [[0, 7, 14], [2, 8, 14], [-3, 6, 9], [1, 7, 13]], bass: 'x..x..x...x..x..', arp: '2.1.0.2.1.0.2.1.', drum: 'k..k..s...k..ks.', lead: '14..9..7. | 14..8..2. | 13..9..6. | 7..13.... | 2.7.9.14. | 16.14.8.. | 18..13.9. | 15.13.7..' },
    battle9: { bpm: 144, root: 36, chords: [[0, 7, 12], [1, 8, 13], [0, 6, 15], [-1, 6, 11]], bass: 'xx.xxx.xxx.xxx.x', arp: '0.2.1.2.0.2.1.2.', drum: 'k.k.s.k.kkk.s.ss', lead: '0..12..7. | 13..8..1. | 15.12.6.. | 11..6..-1. | 12.15.12.7. | 13.16.13.8. | 18.15.12.6. | 11.......' },
    boss:    { bpm: 150, root: 38, chords: [[0, 7, 12], [0, 8, 15], [1, 8, 13], [-2, 5, 14]], bass: 'xxx.xxx.xxx.x.x.', arp: '0212021202120212', drum: 'k.k.s.k.k.k.s.ss', lead: '12..15..12. | 14.12.8... | 13..8..13. | 14.10.5.. | 0.3.7.12. | 15.14.12.. | 13.12.8.5. | 7.......' },
    // 最後のボス：これまでの旋律のかけらが重なる
    finale:  { bpm: 156, root: 36, chords: [[0, 7, 12], [-4, 8, 15], [3, 10, 15], [-2, 5, 14], [0, 7, 15], [1, 8, 17], [-5, 7, 11], [-5, 2, 11]], bass: 'xxx.xxx.xx.xx.xx', arp: '0212021202120212', drum: 'k.kks.k.kkk.s.ss', lead: '12..7..12. | 15..14.12. | 15.17.19.. | 17.14.10.. | 0.3.7.12. | 13.17.20.. | 19.14.11.. | 14.11.7.. | 24..19..15. | 20.15.12.. | 22..19.15. | 21.17.14.. | 12.15.19.24. | 25.20.17.13. | 23.19.14.11. | 7.11.14.19.' },
  };
  // 旋律の文字列 → 8分音符8個×小節
  const parseLead = (text) => text.split('|').flatMap((bar) => { const a = bar.match(/-?\d+|\./g).map((x) => (x === '.' ? null : Number(x))); while (a.length < 8) a.push(null); return a.slice(0, 8); });

  function playStep(t, i, at) {
    const s16 = 15 / t.bpm, k = i % 16, bar = Math.floor(i / 16), chord = t.chords[bar % t.chords.length], loud = t.bpm > 100;
    if (t.bass[k] === 'x') tone(musicBus, at, { note: t.root + chord[0] - (t.root > 44 ? 12 : 0), type: 'triangle', len: loud ? 0.16 : 0.7, vol: 0.34 });
    if (t.arp[k] !== '.') tone(musicBus, at, { note: t.root + 12 + chord[+t.arp[k]], len: loud ? 0.09 : 0.4, vol: 0.05, type: loud ? 'square' : 'triangle' });
    if (k % 2 === 0) { const n = t.notes[(bar * 8 + k / 2) % t.notes.length]; if (n !== null && Math.floor(bar / 8) % 3 !== 2) tone(musicBus, at, { note: t.root + 24 + n, len: s16 * (loud ? 3 : 5), vol: loud ? 0.06 : 0.07, type: loud ? 'square' : 'triangle' }); }
    const d = t.drum[k];
    if (d === 'k') tone(musicBus, at, { hz: 130, to: 42, type: 'sine', len: 0.14, vol: 0.4 });
    if (d === 's') noise(musicBus, at, { len: 0.12, vol: 0.13, hz: 1800, type: 'highpass' });
    if (d === 'h') noise(musicBus, at, { len: 0.04, vol: 0.06, hz: 6000, type: 'highpass' });
  }
  // 少し先の音まで予約しておく（画面の処理が重くてもリズムがずれない）
  function pump() {
    if (!track || !ctx || ctx.state !== 'running') return;
    if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.06;
    while (nextAt < ctx.currentTime + 0.25) { if (volume.music) playStep(track, step, nextAt); step += 1; nextAt += 15 / track.bpm; }
  }

  EOA.sound = {
    TRACKS, SOUNDS,
    set(settings) { volume.music = settings.music; volume.sound = settings.sound; apply(); },
    play(key, arg) { if (ctx && ctx.state === 'running' && volume.sound) SOUNDS[key](ctx.currentTime + 0.005, arg); },
    // 同じ曲なら続ける
    music(key) {
      if (key === name) return;
      name = key; step = 0; nextAt = 0;
      track = TRACKS[key] ? { ...TRACKS[key], notes: parseLead(TRACKS[key].lead) } : null;
    },
    get state() { return { name, step, context: ctx ? ctx.state : 'none' }; },
  };
  if (!root.document) return;
  const wake = () => { if (ready() && ctx.state !== 'running' && !document.hidden) ctx.resume().catch(() => {}); if (!timer) timer = setInterval(pump, 60); };
  for (const type of ['pointerdown', 'pointerup', 'keydown']) document.addEventListener(type, wake, true);
  // 別のタブを見ている間は止める
  document.addEventListener('visibilitychange', () => { if (!ctx) return; (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {}); });
  document.addEventListener('click', (ev) => { if (ev.target.closest('button:not(.card,#end-turn,#gacha-ok)')) EOA.sound.play('button'); });
})(typeof window !== 'undefined' ? window : globalThis);
