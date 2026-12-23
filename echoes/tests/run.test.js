// 実行方法（Node.js がある場合のみ）: node tests/run.test.js
'use strict';
const assert = require('assert');
const store = {};
globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
for (const f of ['data', 'relics', 'battle', 'map', 'quests', 'meta', 'run', 'save', 'cloud']) require(`../js/${f}.js`);
const { Run, Battle, EVENTS, ECONOMY, CARDS, ENEMIES, RELICS, UPGRADES, ELEMENTS, meta, describeCard, describeEcho, checkMap, generateMap, seeded, getCard, save } = globalThis.EOA, EOA = globalThis.EOA;
// 敵の強さを調整してもルールの計算を確かめられるよう、数字を固定した敵を使う
const REAL = { goblin: globalThis.EOA.ENEMIES.goblin, hobgoblin: globalThis.EOA.ENEMIES.hobgoblin };
const fixed = (name, hp, list) => ({ name, hp, moves: list.map((a) => a.map(([amount, times = 1]) => ({ kind: 'attack', amount, times }))) });
Object.assign(ENEMIES, { goblin: fixed('ゴブリン', 30, [[[7]], [[4, 2]], [[6]], [[12]]]), hobgoblin: fixed('ホブゴブリン', 70, [[[10]], [[14]], [[8]], [[18]]]) });


let n = 0;
const test = (name, fn) => { if (process.argv[2] && !name.includes(process.argv[2])) return;  fn(); n++; console.log('OK  ' + name); };
// 指定した種類の部屋に入った直後の状態を作る
const at = (type, seed = 1, floor = 0) => {
  for (; ; seed++) {
    const r = Run.create(seed); r.s.floor = floor; const node = r.s.map.nodes.find((x) => x.type === type && x.row > 0);
    if (!node) continue;
    const back = [node]; // 入口まで道を逆にたどる
    while (back[0].row > 0) back.unshift(r.s.map.nodes.find((p) => p.next.includes(back[0].id)));
    r.s.path = back.slice(0, -1).map((x) => x.id);
    r.s.steps = r.s.path.length; assert(r.enter(node.id)); return r;
  }
};

test('マップ2000個：必ずボスに着ける・行き止まりなし・道が交差しない', () => {
  for (let i = 0; i < 2000; i++) {
    const m = generateMap(seeded(i)); assert.strictEqual(checkMap(m), null);
    const by = Object.fromEntries(m.nodes.map((x) => [x.id, x]));
    const ok = new Set(['boss']); // ボスから逆にたどって全ノードに着くか
    for (const x of [...m.nodes].reverse()) if (x.next.some((id) => ok.has(id))) ok.add(x.id);
    assert.strictEqual(ok.size, m.nodes.length);
    assert(m.nodes.filter((x) => x.row === 0).length >= 2);
    for (const t of ['battle', 'elite', 'chest', 'shop', 'rest', 'event', 'boss']) assert(m.nodes.some((x) => x.type === t), t);
    for (const a of m.nodes) for (const b of m.nodes) if (a.row === b.row && a.row < EOA.MAP.rows - 1 && a.col < b.col)
      for (const p of a.next) for (const q of b.next) assert(by[p].col <= by[q].col, '交差');
  }
});
test('同じ種なら同じマップ', () => assert.deepStrictEqual(Run.create(7).s, Run.create(7).s));
test('つながった場所だけ選べる・二重に攻略できない', () => {
  const r = Run.create(3), [a, b] = r.available;
  assert(!r.enter('boss')); assert(r.enter(a)); assert(!r.enter(a)); assert(!r.enter(b));
  r.finishBattle(true, 70); r.takeReward(null);
  assert(!r.enter(a)); assert(!r.enter(b)); assert.deepStrictEqual(r.available, r.node(a).next);
});
test('戦闘報酬は1度だけ・HPを引き継ぐ', () => {
  const r = at('battle'); assert(r.finishBattle(true, 55)); const g = r.s.gold; assert(g >= 18 && g <= 26);
  assert(!r.finishBattle(true, 55)); assert.strictEqual(r.s.gold, g);
  assert.strictEqual(new Set(r.s.room.cards).size, 3); assert(!r.takeReward(9));
  assert(r.takeReward(0)); assert(!r.takeReward(1)); assert.deepStrictEqual([r.s.deck.length, r.s.hp], [11, 55]);
  const q = at('battle'); q.finishBattle(true, 55); assert(q.takeReward(null)); assert.strictEqual(q.s.deck.length, 10);
});
test('宝箱：レリック・カード・お金のどれか1つ', () => {
  const r = at('chest'); assert(r.takeChest('gold')); assert(!r.takeChest(0)); assert.deepStrictEqual([r.s.gold, r.s.deck.length], [ECONOMY.chestGold, 10]);
  const q = at('chest'); assert(q.takeChest(1)); assert(!q.takeChest('gold')); assert.deepStrictEqual([q.s.gold, q.s.deck.length], [0, 11]);
  const z = at('chest'), id = z.s.room.relic; assert(z.takeChest('relic')); assert(!z.takeChest('relic')); assert.deepStrictEqual([z.s.relics, z.s.gold, z.s.deck.length], [[id], 0, 10]);
});
test('商人：お金不足・二重購入・削除は1回だけ', () => {
  const r = at('shop'); assert(!r.buy(0)); assert(!r.removeCard(1)); r.s.gold = 500; const p = r.s.room.cards[0].price;
  assert(r.buy(0)); assert(!r.buy(0)); assert.strictEqual(r.s.gold, 500 - p);
  assert(!r.removeCard(999)); assert(r.removeCard(1)); assert(!r.removeCard(2)); assert.deepStrictEqual([r.s.gold, r.s.deck.length], [450 - p, 10]);
  assert(r.leave()); assert(!r.buy(1));
});
test('休憩所：回復か強化のどちらか1つ', () => {
  const r = at('rest'); r.s.hp = 40; assert(r.rest()); assert(!r.rest()); assert(!r.upgrade(1)); assert.strictEqual(r.s.hp, 64);
  const f = at('rest'); f.s.hp = 75; f.rest(); assert.strictEqual(f.s.hp, 80);
  const q = at('rest'); assert(q.upgrade(1)); assert(!q.upgrade(2)); assert.strictEqual(q.s.deck.filter((c) => c.up).length, 1);
});
test('イベント：全選択肢が動き、二重に選べない。HP不足なら選べない', () => {
  for (const [id, ev] of Object.entries(EVENTS)) ev.options.forEach((o, i) => {
    const r = at('event'); r.s.room.event = id; r.s.hp = 50; r.s.gold = 50; assert(r.canChoose(i)); assert(!r.leave()); assert(r.choose(i)); assert(!r.choose(i));
    assert.strictEqual(Run.check(r.s), null); assert(r.leave());
  });
  const r = at('event'); r.s.room.event = 'altar'; r.s.hp = 8; assert(!r.choose(0)); assert(r.choose(1));
});
test('強化カード：全種類で名前と中身が変わる', () => {
  for (const id of Object.keys(CARDS)) { const a = getCard({ id }), b = getCard({ id, up: true }); assert(b.name === a.name + '＋'); assert.notDeepStrictEqual([a.cost, a.effects], [b.cost, b.effects]); }
  const b = new Battle({ deck: [{ id: 'strike', up: true }], hp: 33 }); b.playCard(1); assert.deepStrictEqual([b.enemy.hp, b.player.hp], [21, 33]);
});
test('敗北・ボス撃破', () => {
  const r = at('battle'); r.finishBattle(false, 0); assert.deepStrictEqual([r.s.phase, r.s.hp, r.available], ['over', 0, []]);
  const b = at('boss', 1, 9); b.finishBattle(true, 9); assert.strictEqual(b.s.phase, 'clear');
});
test('保存：全場面で読み戻しても同じ。報酬や戦闘の引きも変わらない', () => {
  for (const t of ['battle', 'elite', 'chest', 'shop', 'rest', 'event', 'boss']) {
    const r = at(t); assert(save.write(meta.clean(null), r)); const q = save.read(); assert.deepStrictEqual([q.problem, q.run.s], [null, r.s]);
    if (r.s.phase === 'battle') { assert.deepStrictEqual(new Battle(r.battleOptions()).hand, new Battle(q.run.battleOptions()).hand); r.finishBattle(true, 30); q.run.finishBattle(true, 30); assert.deepStrictEqual(q.run.s, r.s); }
  }
});
test('壊れた・古い保存データでも落ちず、元データを残す', () => {
  const good = () => JSON.parse(JSON.stringify({ version: 3, meta: { shards: 7, upgrades: { vitality: 2 } }, run: at('shop').s }));
  const bad = ['{', 'null', '123', '{}', '{"version":99,"run":null}', '{"version":0}', '{"version":1,"run":{}}', '{"version":3,"meta":null}'];
  for (const f of [(d) => { d.run.hp = 'x'; }, (d) => { d.run.hp = 999; }, (d) => { d.run.deck = []; }, (d) => { d.run.deck[0].id = 'toString'; }, (d) => { d.run.map.nodes.pop(); }, (d) => { d.run.map.nodes[0].next = []; },
    (d) => { d.run.phase = 'zzz'; }, (d) => { d.run.room = null; }, (d) => { d.run.path = ['boss']; }, (d) => { d.run.room.cards = null; }, (d) => { d.run.gold = -5; }, (d) => { delete d.run.seed; }, (d) => { d.run.relics = ['zzz']; }, (d) => { d.run.relics = ['ring', 'ring']; }]) { const d = good(); f(d); bad.push(JSON.stringify(d)); }
  for (const raw of bad) { store[save.KEY] = raw; const r = save.read(); assert(r.run === null && r.problem, raw.slice(0, 40)); assert.strictEqual(store[save.KEY + '.broken'], raw); const again = save.read(); assert(!again.run && !again.problem); assert.deepStrictEqual(again.meta, r.meta); }
  assert.deepStrictEqual([save.read().meta.shards, save.read().meta.upgrades.vitality], [7, 2]); // 冒険が壊れても欠片と強化は残る
});

test('古いセーブ（バージョン1）を引き継ぐ。クリア済みなら欠片も渡す', () => {
  const old = (r) => { const s = JSON.parse(JSON.stringify(r.s)); delete s.relics; delete s.echoBonus; delete s.floor; delete s.steps; if (s.room) { delete s.room.shards; delete s.room.relic; } store[save.KEY] = JSON.stringify({ version: 1, run: s }); return save.read(); };
  for (const t of ['battle', 'chest', 'shop', 'rest', 'event']) { const q = old(at(t)); assert.strictEqual(q.problem, null, t); assert.strictEqual(q.run.s.phase, t); assert.deepStrictEqual(q.run.s.relics, []); if (t === 'chest') { assert(!q.run.takeChest('relic')); assert(q.run.takeChest(0)); } if (t === 'shop') { q.run.s.gold = 999; assert(!q.run.buyRelic()); } }
  const b = at('boss', 1, 9); b.finishBattle(true, 9); b.s.floor = 0; const q = old(b); assert.strictEqual(q.meta.shards, 8 + 1 + 60); assert.strictEqual(q.meta.record.clears, 1); assert(!meta.settle(q.meta, q.run));
  store[save.KEY] = '{"version":1,"run":null}'; assert.strictEqual(save.read().problem, null);
});
test('バージョン2のセーブ：欠片・強化・途中の冒険を引き継ぎ、ボスの後は第2階層へ', () => {
  const r = at('boss'); r.addRelic('ring'); const s = JSON.parse(JSON.stringify(r.s)); delete s.floor; delete s.steps;
  store[save.KEY] = JSON.stringify({ version: 2, meta: { shards: 33, upgrades: { magic: 1 }, record: { runs: 4, clears: 1 }, settings: { fast: true } }, run: s }); // 音量などの新しい設定は初期値になる
  const q = save.read(); assert.strictEqual(q.problem, null); assert.deepStrictEqual([q.meta.shards, q.meta.upgrades.magic, q.meta.record.runs, q.meta.settings.fast, q.run.s.relics], [33, 1, 4, true, ['ring']]);
  assert(q.run.finishBattle(true, 40)); assert(q.run.takeReward(null)); assert.strictEqual(q.run.s.floor, 1);
});
test('設定：音量は0〜100に収め、消音も保つ', () => {
  assert.deepStrictEqual(meta.clean(null).settings, { fast: false, music: 50, sound: 70, guided: false });
  assert.deepStrictEqual(meta.clean({ settings: { fast: true, music: 0, sound: 999, guided: true } }).settings, { fast: true, music: 0, sound: 100, guided: true });
  assert.strictEqual(meta.clean({ settings: { music: 'x' } }).settings.music, 50);
});
test('階層：ボスを倒すとレリックとレアカード、次の階層へ。祝福で強くなり、10階層目でクリア', () => {
  for (let f = 0; f < 9; f++) {
    const r = at('boss', 1, f); assert(EOA.FLOORS[f].boss.includes(r.s.room.enemy)); const old = JSON.stringify(r.s.map); r.finishBattle(true, 20);
    assert.strictEqual(r.s.phase, 'reward'); assert.strictEqual(r.s.relics.length, 1); assert(r.s.room.cards.every((id) => CARDS[id].rarity === 'rare'));
    const hp = r.s.hp, most = r.s.maxHp, echo = r.s.echoBonus; assert(r.takeReward(0)); assert.deepStrictEqual([r.s.maxHp, r.s.echoBonus], [most + 8, echo + 1]); assert.deepStrictEqual([r.s.floor, r.s.path, r.s.hp, r.s.phase], [f + 1, [], Math.min(r.s.maxHp, hp + 8 + Math.floor(r.s.maxHp / 2)), 'map']); assert.notStrictEqual(JSON.stringify(r.s.map), old); assert.strictEqual(Run.check(r.s), null); assert(r.available.length > 1);
  }
  for (let f = 0; f < 10; f++) for (const t of ['battle', 'elite']) assert(EOA.FLOORS[f][t === 'elite' ? 'elite' : 'late'].concat(EOA.FLOORS[f].early).includes(at(t, 1, f).s.room.enemy));
});
test('レリック：同じものは増えず、効果も1回だけ', () => {
  const r = Run.create(1); assert(r.addRelic('heart')); assert(!r.addRelic('heart')); assert.deepStrictEqual([r.s.maxHp, r.s.hp, r.s.relics], [92, 92, ['heart']]);
  const b = new Battle({ enemy: 'hobgoblin', deck: ['ember'], relics: ['ring', 'ring'] }); b.playCard(1); assert.strictEqual(b.enemy.hp, 70 - 5);
});
test('古代の指輪：炎カードと炎残響だけ+2', () => {
  const mods = { relics: ['ring'], echoBonus: 0 }, b = new Battle({ enemy: 'hobgoblin', deck: ['ember', 'thunderbolt', 'strike'], ...mods }); b.player.energy = 9; b.echoes.fire = 2;
  const by = (id) => b.hand.find((c) => c.id === id).uid; b.playCard(by('ember')); assert.strictEqual(b.enemy.hp, 70 - 5 - 12);
  b.playCard(by('thunderbolt')); b.playCard(by('strike')); assert.strictEqual(b.enemy.hp, 53 - 6 - 6);
  assert.deepStrictEqual([describeCard(CARDS.ember, mods)[0], describeCard(CARDS.strike, mods)[0], describeEcho('fire', mods)[0], describeEcho('thunder', mods)[0]], ['5ダメージ', '6ダメージ', '12ダメージ', '6ダメージ×2']);
});
test('魔導書：最初だけ2枚多い。深淵の眼：2回先と最初の攻撃-4。マント：お金1.5倍', () => {
  const b = new Battle({ relics: ['tome', 'eye'] }); assert.deepStrictEqual([b.hand.length, b.enemyAttack, b.laterAttack], [7, 3, 8]);
  b.endPlayerTurn(); b.enemyAct(); b.startPlayerTurn(); assert.deepStrictEqual([b.hand.length, b.enemyAttack, b.laterAttack], [5, 8, 6]);
  assert.strictEqual(new Battle().laterAttack, null);
  const p = at('battle'), q = at('battle'); q.addRelic('cloak'); p.finishBattle(true, 9); q.finishBattle(true, 9); assert.strictEqual(q.s.gold, Math.floor(p.s.gold * 1.5));
});
test('強敵はレリックを落とす。全部持っていても壊れない。商人でも買える', () => {
  const r = at('elite'); r.finishBattle(true, 50); assert.deepStrictEqual(r.s.relics, [r.s.room.relic]);
  const f = at('elite'); Object.keys(RELICS).forEach((id) => f.addRelic(id)); f.finishBattle(true, 50); assert.strictEqual(f.s.room.relic, null); assert.strictEqual(Run.check(f.s), null);
  const s = at('shop'); assert(!s.buyRelic()); s.s.gold = 300; assert(s.buyRelic()); assert(!s.buyRelic()); assert.deepStrictEqual([s.s.gold, s.s.relics.length], [190, 1]);
});
test('ガチャ：値上がり・3回まで・3回目はレア以上・お金不足は引けない・保存後も結果が同じ', () => {
  const tiers = {}; let rel = 0;
  for (let i = 1; i <= 400; i++) {
    const r = at('shop', i * 7); assert(!r.pull()); r.s.gold = 110; const pr = [];
    for (let k = 0; k < 3; k++) { r.s.gold = Math.max(r.s.gold, 50); save.write(meta.clean(null), r); const q = save.read().run; pr.push(r.pullPrice); assert(r.pull()); q.pull(); assert.deepStrictEqual(q.s, r.s); const t = r.s.room.prize.tier; if (k < 2) tiers[t] = (tiers[t] || 0) + 1; else assert(t >= 2); }
    assert.deepStrictEqual(pr, [25, 35, 50]); r.s.gold = 999; assert(!r.pull()); assert.strictEqual(Run.check(r.s), null); rel += r.s.relics.length;
  }
  assert(Math.abs(tiers[3] / 800 - 0.08) < 0.03 && Math.abs(tiers[0] / 800 - 0.2) < 0.05, JSON.stringify(tiers)); assert(rel);
  for (const g of Object.values(EOA.GACHA)) assert(Math.abs(EOA.gachaOdds(g.prizes).reduce((s, o) => s + o.percent, 0) - 100) <= 1);
  const f = at('shop'); Object.keys(RELICS).forEach((id) => f.addRelic(id)); for (let k = 0; k < 3; k++) { f.s.gold = 99; assert(f.pull()); } // 全部持っていても壊れない
});
test('血の杯：勝つと回復', () => { const r = at('battle'); r.addRelic('cup'); r.finishBattle(true, 30); assert.strictEqual(r.s.hp, 34); });
test('恒久強化：欠片が必要・上限あり・次の冒険に反映', () => {
  const m = meta.clean({ shards: 7 }); assert(!meta.buy(m, 'vitality')); m.shards = 8; assert(meta.buy(m, 'vitality')); assert.deepStrictEqual([m.shards, m.upgrades.vitality], [0, 1]);
  m.shards = 9999; for (const [k, u] of Object.entries(UPGRADES)) { while (meta.buy(m, k)); assert.strictEqual(m.upgrades[k], u.costs.length); assert.strictEqual(meta.cost(m, k), null); }
  const r = Run.create(1, m); assert.deepStrictEqual([r.s.hp, r.s.maxHp, r.s.gold, r.s.echoBonus], [120, 120, 45, 5]);
  const b = new Battle({ enemy: 'hobgoblin', deck: ['resonance'], echoBonus: 3 }); b.enemy.moves = [[{ kind: 'attack', amount: 10 }]]; b.echoes = { fire: 2, ice: 2, thunder: 0 }; b.playCard(1); assert.deepStrictEqual([b.enemy.hp, b.enemyAttack], [70 - 13 - 17, 2]); // 残響10+3、蒸気爆発14+3、氷5+3
});
test('死亡：欠片を1回だけ受け取り、冒険は初期化、欠片と強化は残る', () => {
  const m = meta.clean({ shards: 5, upgrades: { vitality: 1 } }), r = at('battle'); r.addRelic('ring'); r.s.gold = 99; assert(!meta.settle(m, r)); r.finishBattle(false, 0);
  assert(meta.settle(m, r)); assert(!meta.settle(m, r)); assert.strictEqual(m.shards, 5 + r.s.steps);
  save.write(m, r); const q = save.read(); assert(!meta.settle(q.meta, q.run)); assert.strictEqual(q.meta.shards, m.shards);
  const n2 = Run.create(2, q.meta); assert.deepStrictEqual([n2.s.relics, n2.s.gold, n2.s.deck.length, n2.s.maxHp], [[], 0, 10, 84]);
});

// 依頼を受けた状態の部屋を作る
const on = (type, id, gift, floor = 0) => { const r = at(type, 1, floor); r.s.quest = { id, gift, n: 0, done: false, failed: false }; return r; };
const GOLD = { kind: 'gold', amount: 50 };
test('依頼：3つから選ぶ・更新しても同じ・初めての冒険は第2階層から', () => {
  assert.strictEqual(Run.create(1).s.quest, null);
  const m = meta.clean({ record: { runs: 1 } });
  for (let seed = 0; seed < 300; seed++) for (const f of [0, 5, 9]) {
    const r = Run.create(seed, m); r.s.floor = f; const a = EOA.quests.offer(r);
    assert.deepStrictEqual(a, EOA.quests.offer(r)); assert(EOA.quests.valid(a));
    assert.strictEqual(new Set(a.offer.map((o) => o.id)).size, 3);
    for (const o of a.offer) { assert(f >= (EOA.QUESTS[o.id].from || 0)); if (f === 9) assert(!EOA.QUESTS[o.id].boss); if (o.gift.kind === 'card') assert(!CARDS[o.gift.id].locked); if (o.gift.kind === 'relic') assert(!RELICS[o.gift.id].locked); }
  }
  const r = Run.create(1, m); assert(r.chooseQuest(1)); assert(!r.chooseQuest(0)); assert.strictEqual(r.s.quest.n, 0); assert.strictEqual(Run.check(r.s), null);
  const q = Run.create(1, m); assert(q.enter(q.available[0])); assert.strictEqual(q.s.quest, null);
});
test('依頼：全種類が達成でき、ごほうびは1回だけ', () => {
  const good = { fire: 9, ice: 9, thunder: 9, fusions: 9, triad: true, lost: 0, maxHit: 99, maxPlays: 9, turns: 1, seals: 0 };
  for (const [id, Q] of Object.entries(EOA.QUESTS)) {
    const r = on('boss', id, GOLD, 5), before = r.s.gold;
    const type = id === 'elite' ? 'elite' : 'boss';
    for (let i = 0; i < 9; i++) for (const k of Object.keys(Q.on).filter((x) => x !== 'rest')) EOA.quests.step(r, k, { ...good, type, hp: 1 });
    assert(r.s.quest.done, id); assert.strictEqual(r.s.gold - before, 50, id); assert.strictEqual(r.s.pending.quests, 1);
  }
});
test('依頼：失敗する条件・実際の部屋での進み方・ごほうびの種類', () => {
  const a = on('rest', 'noRest', GOLD); a.rest(); assert(a.s.quest.failed);
  const b = on('rest', 'train', { kind: 'heal', amount: 25 }); b.s.hp = 40; b.upgrade(1); assert(b.s.quest.done); assert.strictEqual(b.s.hp, 65);
  const c = on('boss', 'healthy', GOLD); c.finishBattle(true, 20); assert(c.s.quest.failed);
  const d = on('boss', 'noSeal', GOLD, 5); d.finishBattle(true, 80, { seals: 1 }); assert(d.s.quest.failed);
  const e = on('shop', 'shopper', GOLD); e.s.gold = 500; e.buy(0); assert.strictEqual(e.s.quest.n, 1); e.pull(); assert(e.s.quest.done);
  const f = on('battle', 'quick', { kind: 'relic', id: 'ring' }); f.addRelic('ring'); f.finishBattle(true, 80, { turns: 3 }); assert(f.s.quest.done); assert.strictEqual(f.s.relics.length, 2);
  const g = on('battle', 'quick', { kind: 'card', id: 'inferno' }); g.finishBattle(true, 80, { turns: 2 }); assert(g.s.deck.some((x) => x.id === 'inferno')); assert.strictEqual(g.s.quest.at, g.s.steps);
  const h = on('battle', 'quick', { kind: 'upgrade', amount: 2 }); h.addRelic('badge'); const gold = h.s.gold; h.finishBattle(true, 80, { turns: 2 }); assert.strictEqual(h.s.deck.filter((x) => x.up).length, 2); assert.strictEqual(h.s.gold - gold - h.s.room.gold, 40);
  const z = on('event', 'curious', GOLD); z.choose(z.canChoose(0) ? 0 : 1); assert.strictEqual(z.s.quest.n, 1); assert.strictEqual(Run.check(z.s), null);
});
test('記録：数えるのは1回だけ・受け取りも1回だけ・解放は次の冒険から', () => {
  const m = meta.clean(null), r = at('battle'); r.finishBattle(true, 80, { lost: 0, fire: 2, ice: 1, fusions: 1, maxHit: 33 });
  EOA.deeds.sync(m, r); EOA.deeds.sync(m, r); assert.deepStrictEqual([m.tally.kills, m.tally.triggers, m.tally.fusions, m.tally.flawless, m.tally.maxHit, m.tally.deepest, m.seen.length], [1, 3, 1, 1, 33, 1, 1]);
  assert(!EOA.deeds.claim(m, 'trigger50')); m.tally.triggers = 50; assert.strictEqual(EOA.deeds.ready(m), 1); assert(EOA.deeds.claim(m, 'trigger50')); assert(!EOA.deeds.claim(m, 'trigger50')); assert.strictEqual(m.shards, 15);
  const before = Run.create(3), after = Run.create(3, m); assert(!before._cardIds(() => true).includes('conduct')); assert(after._cardIds(() => true).includes('conduct')); assert(!after._cardIds(() => true).includes('phoenix'));
  save.write(m, after); const q = save.read(); assert.deepStrictEqual(q.meta, m); assert.deepStrictEqual(q.run.s, after.s);
  const all = meta.clean({ claimed: Object.keys(EOA.DEEDS) }), open = EOA.deeds.unlocked(all), locked = [...Object.entries(CARDS), ...Object.entries(RELICS)].filter(([, x]) => x.locked).map(([id]) => id);
  assert.deepStrictEqual([...open].sort(), [...locked].sort()); // 鍵つきのものは、すべてどれかの記録で解放される
});
test('依頼がない頃のセーブ・壊れた依頼でも、冒険と欠片を守る', () => {
  const r = at('battle'); r.finishBattle(true, 60); const old = JSON.parse(JSON.stringify(r.s)); for (const k of ['quest', 'pending', 'unlocked']) delete old[k];
  store[save.KEY] = JSON.stringify({ version: 3, meta: { shards: 40, upgrades: { vitality: 2 }, record: { runs: 4, clears: 1 } }, run: old });
  const q = save.read(); assert.strictEqual(q.problem, null); assert.deepStrictEqual([q.meta.shards, q.meta.upgrades.vitality, EOA.deeds.state(q.meta, 'clear1')], [40, 2, 'ready']); assert(q.run.takeReward(0));
  assert.strictEqual(Run.check({ ...old, quest: { id: 'nothing' }, unlocked: 5, pending: 'x' }), null);
});

test('ネット保存：どちらのセーブを使うかの判断', () => {
  const d = (o) => EOA.cloud.decide({ uid: 'a', link: null, local: 'L', localBlank: false, remote: { data: 'R', by: 'x', version: '5' }, ...o });
  const link = (o) => ({ uid: 'a', base: '5', dirty: false, sent: '', ...o });
  assert.strictEqual(d({ remote: null }), 'push'); // 初めてのログイン
  assert.strictEqual(d({ localBlank: true }), 'pull'); assert.strictEqual(d({}), 'ask'); assert.strictEqual(d({ local: 'R' }), 'same');
  assert.strictEqual(d({ link: link() }), 'same'); assert.strictEqual(d({ link: link({ dirty: true }) }), 'push');
  assert.strictEqual(d({ link: link({ base: '4' }) }), 'pull'); assert.strictEqual(d({ link: link({ base: '4', dirty: true }) }), 'ask');
  assert.strictEqual(d({ link: link({ base: '4', dirty: true, sent: 'x' }) }), 'push'); // 返事が届かなかった自分の書き込み
  assert.strictEqual(d({ link: link({ uid: 'b' }) }), 'ask'); assert.strictEqual(d({ link: link({ uid: 'b' }), remote: null }), 'ask'); // 別の人のセーブ
  assert(!EOA.cloud.enabled());
});
test('空のセーブの見分け・新しい版は壊れた扱いにせず触らない', () => {
  const pack = (m, r = null) => save.pack(meta.clean(m), r);
  assert(save.blank(null)); assert(save.blank(pack({ settings: { music: 0 } })));
  assert(!save.blank(pack({ shards: 1 }))); assert(!save.blank(pack(null, Run.create(1)))); assert(!save.blank('こわれた'));
  assert(save.parse('{"version":99}').newer); assert.strictEqual(save.parse(pack({ shards: 8 })).meta.shards, 8);
});

// 自動プレイで通す。smart：人が普通に考える程度 / でたらめ
function play(smart, seed, m) {
  const r = Run.create(seed, m); let steps = 0; const i2 = seed;
  const any = (l) => l[Math.floor(Math.random() * l.length)];
  const value = (c, b) => {
    const e = getCard(c).effects, need = Math.max(0, b.enemyAttack - b.player.block); let v = 0;
    for (const x of e) {
      if (x.kind === 'damage') { const el = getCard(c).element, one = b.damageTo(x.amount, el === 'multi' ? null : el); v += one * (x.times || 1) - (b.trait('thorns') ? b.trait('thorns') * (x.times || 1) * 0.6 : 0); }
      if (x.kind === 'block') v += Math.min(x.amount, need) * 1.1;
      if (x.kind === 'draw') v += 3 * x.amount;
      if (x.kind === 'weaken') v += b.enemyAttack ? x.amount : 0;
      if (x.kind === 'energy') v += 4 * x.amount;
      if (x.kind === 'loseHp') v -= b.player.hp > 30 ? x.amount : 20;
      if (x.kind === 'boost') v += b.echoes[b.topEcho] + x.amount >= 3 ? 9 : 3;
      if (x.kind === 'release') v += b.echoSum * x.amount - 4 * b.echoSum;
      if (x.kind === 'blockPerEcho') v += Math.min(x.amount * b.echoSum, need);
      if (x.kind === 'perTrigger') v += x.amount * b.triggers;
      if (x.kind === 'aura') v += b.turn < 4 ? 15 : 2;
      if (x.kind === 'echo') v += x.elements.reduce((s, k) => s + (b.echoes[k] + x.amount >= 3 ? 9 : 3) * x.amount, 0);
    }
    return v / (getCard(c).cost + 0.3);
  };
  while (!['over', 'clear'].includes(r.s.phase)) {
    assert(steps++ < 900); assert.strictEqual(Run.check(r.s), null);
    const s = r.s;
    if (s.phase === 'map') {
      if (s.quest && s.quest.offer) { const like = ['relic', 'card', 'upgrade', 'gold', 'heal']; r.chooseQuest(smart ? s.quest.offer.map((o, i) => [like.indexOf(o.gift.kind), i]).sort((a, b) => a[0] - b[0])[0][1] : 0); }
      const w = { rest: s.hp < s.maxHp * 0.6 ? 9 : 2, chest: 5, event: 5, shop: s.gold >= 50 ? 6 : 1, battle: 4, elite: s.hp > s.maxHp * 0.75 ? 5 : 0, boss: 1 };
      r.enter(smart ? [...r.available].sort((a, b) => w[r.node(b).type] - w[r.node(a).type])[0] : any(r.available));
    } else if (s.phase === 'battle') {
      const b = new Battle(r.battleOptions());
      while (!b.isOver) {
        const ok = b.hand.filter((c) => !b.whyCannotPlay(c.uid));
        if (ok.length) b.playCard((smart ? ok.sort((x, y) => value(y, b) - value(x, b))[0] : any(ok)).uid);
        else { b.endPlayerTurn(); b.enemyAct(); b.startPlayerTurn(); }
      }
      r.finishBattle(b.phase === 'won', b.player.hp, { ...b.stats, turns: b.turn });
    } else if (s.phase === 'reward') {
      // 人が選ぶように：強いカードを優先し、デッキが増えすぎたら断る
      const good = ['fireAura', 'thunderAura', 'iceAura', 'resonance', 'prism', 'inferno', 'skyfall', 'blizzard', 'release', 'flash', 'focus', 'thunderbolt', 'iceWall', 'fireWall', 'fireStrike', 'spark', 'ember', 'chill', 'iceBlade', 'ironWall', 'fireChain', 'echoShield', 'parry', 'surge', 'crescendo'];
      const rank = (id) => (good.includes(id) ? good.indexOf(id) : 99), best = s.room.cards.map((id, i) => [rank(id), i]).sort((a, b) => a[0] - b[0])[0];
      r.takeReward(!smart ? Math.floor(Math.random() * 3) : s.deck.length > 24 && best[0] > 8 ? null : best[1]);
    }
    else if (s.phase === 'chest') r.takeChest(s.room.relic ? 'relic' : 0);
    else if (s.phase === 'shop') { r.buyRelic(); if (i2 % 2) while (r.pull()); if (!smart || s.deck.length < 26) r.s.room.cards.forEach((c, i) => r.buy(i)); r.removeCard((s.deck.find((c) => c.id === 'strike') || s.deck.find((c) => c.id === 'heavyBlow'))?.uid); r.leave(); }
    else if (s.phase === 'rest') { if (s.hp < s.maxHp * 0.6 || !r.upgrade(s.deck.filter((c) => !c.up).pop()?.uid)) r.rest(); }
    else if (s.phase === 'event') { if (!r.choose(0)) r.choose(1); r.leave(); }
  }
  return r.s;
}
Object.assign(ENEMIES, REAL);
test('自動プレイで入口から最後まで（各300回）', () => {
  const full = meta.clean({ upgrades: { vitality: 9, explore: 9, magic: 9 } });
  for (const [label, smart, m] of [['普通に考える・強化なし', true], ['でたらめ・強化なし', false], ['普通に考える・強化最大', true, full]]) {
    let win = 0, shards = 0; const died = {}, reach = Array(10).fill(0);
    for (let i = 0; i < 300; i++) { const s = play(smart, i, m); shards += s.room.shards; reach[s.floor]++; if (s.phase === 'clear') win++; else died[s.room.enemy] = (died[s.room.enemy] || 0) + 1; }
    console.log(`    ${label}：クリア率${(win / 3).toFixed(1)}%・平均の欠片${(shards / 300).toFixed(0)}・終わった階層 ${reach.join('/')}`);
    const top = Object.entries(died).sort((a, b) => b[1] - a[1]).slice(0, 8); console.log('      倒された相手 ' + top.map(([k, v]) => ENEMIES[k].name + v).join('、'));
    if (smart) assert(win > 0, 'クリアできない');
  }
});
console.log(`\n全${n}項目 合格`);
