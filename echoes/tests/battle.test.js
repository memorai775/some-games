// 実行方法（Node.js がある場合のみ）: node tests/battle.test.js
'use strict';
const assert = require('assert');
require('../js/data.js');
require('../js/relics.js');
require('../js/battle.js');
const { Battle, CARDS, STARTER_DECK, DECKS, ELEMENTS, describe, describeCard } = globalThis.EOA, EOA = globalThis.EOA;
// 敵の強さを調整してもルールの計算を確かめられるよう、数字を固定した敵を使う
const REAL = { goblin: globalThis.EOA.ENEMIES.goblin, hobgoblin: globalThis.EOA.ENEMIES.hobgoblin };
const fixed = (name, hp, list) => ({ name, hp, moves: list.map((a) => a.map(([amount, times = 1]) => ({ kind: 'attack', amount, times }))) });
EOA.ENEMIES.goblin = fixed('ゴブリン', 30, [[[7]], [[4, 2]], [[6]], [[12]]]);


let n = 0;
const test = (name, fn) => { fn(); n++; console.log('OK  ' + name); };
const give = (b, id) => { // 指定カードを手札に持ってくる
  let c = b.hand.find((x) => x.id === id);
  if (!c) {
    const i = b.drawPile.findIndex((x) => x.id === id);
    c = b.drawPile[i];
    b.drawPile[i] = b.hand[0];
    b.hand[0] = c;
  }
  return c.uid;
};
// 残響テスト用のかかし（ゲームの敵の調整に影響されない）
globalThis.EOA.ENEMIES.dummy = { name: 'かかし', hp: 90, attacks: [12, 18, 10, 24] };
const total = (b) => b.drawPile.length + b.hand.length + b.discardPile.length + b.usedPile.length;

test('初期状態', () => {
  const b = new Battle();
  assert.deepStrictEqual([b.player.hp, b.player.energy, b.enemy.hp, b.hand.length, b.drawPile.length, total(b)], [80, 3, 30, 5, 5, 10]);
  const count = (id) => STARTER_DECK.filter((x) => x === id).length;
  assert.deepStrictEqual(['strike', 'guard', 'fireStrike', 'focus', 'heavyBlow'].map(count), [4, 3, 1, 1, 1]);
});
test('攻撃カードのダメージと消費エネルギー', () => {
  for (const [id, hp, en] of [['strike', 24, 2], ['fireStrike', 22, 2], ['heavyBlow', 18, 1]]) {
    const b = new Battle(); b.playCard(give(b, id));
    assert.deepStrictEqual([b.enemy.hp, b.player.energy], [hp, en]);
  }
});
test('炎の斬撃で炎残響+1', () => { const b = new Battle(); b.playCard(give(b, 'fireStrike')); assert.strictEqual(b.echoes.fire, 1); });
test('集中で1枚引く', () => { const b = new Battle(); b.playCard(give(b, 'focus')); assert.strictEqual(b.hand.length, 5); assert.strictEqual(total(b), 10); });
test('ブロックが先に減り、余りがHPへ。次のターンで消える', () => {
  const b = new Battle(); b.playCard(give(b, 'guard')); b.endPlayerTurn();
  assert.strictEqual(b.player.block, 5);
  b.enemyAct(); assert.deepStrictEqual([b.player.hp, b.player.block], [78, 0]);
  const c = new Battle(); c.player.block = 20; c.endPlayerTurn(); c.enemyAct();
  assert.deepStrictEqual([c.player.hp, c.player.block], [80, 13]);
  c.startPlayerTurn(); assert.strictEqual(c.player.block, 0);
});
test('同じカードは2度使えない・エネルギー不足は使えない', () => {
  const b = new Battle(); const u = give(b, 'strike');
  assert(b.playCard(u)); assert(!b.playCard(u)); assert.strictEqual(b.enemy.hp, 24);
  const c = new Battle(); c.player.energy = 1; assert(!c.playCard(give(c, 'heavyBlow'))); assert.strictEqual(c.player.energy, 1);
});
test('ターン終了・敵の行動は二重に実行されない', () => {
  const b = new Battle();
  assert(!b.enemyAct()); assert(b.endPlayerTurn()); assert(!b.endPlayerTurn());
  assert(!b.startPlayerTurn()); assert(b.enemyAct()); assert(!b.enemyAct()); assert.strictEqual(b.player.hp, 73);
});
test('勝利・敗北後は何もできない', () => {
  const b = new Battle(); b.enemy.hp = 1; b.playCard(give(b, 'strike'));
  assert.strictEqual(b.phase, 'won'); assert.strictEqual(b.enemy.hp, 0); assert.strictEqual(total(b), 10);
  assert(!b.playCard(b.hand[0].uid)); assert(!b.endPlayerTurn());
  const c = new Battle(); c.player.hp = 1; c.endPlayerTurn(); c.enemyAct();
  assert.strictEqual(c.phase, 'lost'); assert.strictEqual(c.player.hp, 0); assert(!c.startPlayerTurn());
});
test('説明文が効果データと一致', () => assert.deepStrictEqual(describeCard(CARDS.fireStrike), ['8ダメージ', '炎残響+1']));
test('ランダムに5000戦しても枚数・数値が壊れない', () => {
  let won = 0, lost = 0, shuffled = 0;
  for (let g = 0; g < 5000; g++) {
    const b = new Battle(); const lazy = g % 5 === 0;
    for (let s = 0; !b.isOver; s++) {
      assert(s < 1000, '終わらない');
      const ok = b.hand.filter((c) => !b.whyCannotPlay(c.uid));
      if (!lazy && ok.length && Math.random() < 0.85) b.playCard(ok[Math.floor(Math.random() * ok.length)].uid);
      else { b.endPlayerTurn(); b.enemyAct(); b.startPlayerTurn(); }
      assert.strictEqual(total(b), 10);
      assert.strictEqual(new Set([...b.drawPile, ...b.hand, ...b.discardPile].map((c) => c.uid)).size, 10);
      assert([b.player.hp, b.player.block, b.player.energy, b.enemy.hp].every((v) => v >= 0));
      shuffled += b.takeEvents().filter((e) => e.kind === 'reshuffle').length;
    }
    b.phase === 'won' ? won++ : lost++;
  }
  assert(won && lost && shuffled);
  console.log(`    勝ち${won} / 負け${lost} / 山札の切り直し${shuffled}回`);
});

// ---- Phase 2：残響 ----
// 指定カードだけの手札で戦闘を作る
const withHand = (...ids) => {
  const b = new Battle({ enemy: 'dummy', deck: ids });
  b.player.energy = 99;
  while (b.drawPile.length) b.hand.push(b.drawPile.pop());
  b.takeEvents();
  b.play = (id) => assert(b.playCard(b.hand.find((c) => c.id === id).uid), id);
  return b;
};
const triggers = (b) => b.takeEvents().filter((e) => e.kind === 'trigger').map((e) => e.element);

test('炎：3つ目で1回だけ発動し、10ダメージ、0に戻る', () => {
  const b = withHand('ember', 'ember', 'ember');
  b.play('ember'); b.play('ember'); assert.deepStrictEqual([b.enemy.hp, b.echoes.fire, triggers(b)], [84, 2, []]);
  b.play('ember'); assert.deepStrictEqual([b.enemy.hp, b.echoes.fire, triggers(b)], [90 - 9 - 10, 0, ['fire']]);
});
test('氷：敵の次の攻撃だけ-5。予告と実際が一致', () => {
  const b = withHand('iceWall', 'iceWall', 'iceWall');
  for (let i = 0; i < 3; i++) b.play('iceWall');
  assert.deepStrictEqual([b.enemyAttack, b.echoes.ice, triggers(b)], [7, 0, ['ice']]);
  b.player.block = 0; b.endPlayerTurn(); b.enemyAct(); assert.strictEqual(b.player.hp, 73);
  b.startPlayerTurn(); assert.strictEqual(b.enemyAttack, 18);
});
test('氷：重ねても攻撃は0未満にならない', () => {
  const b = withHand('guard'); b.enemy.attackDown = 50; assert.strictEqual(b.enemyAttack, 0);
  b.endPlayerTurn(); b.enemyAct(); assert.strictEqual(b.player.hp, 80);
});
test('雷：6ダメージを2回', () => {
  const b = withHand('flash', 'flash', 'flash');
  for (let i = 0; i < 3; i++) b.play('flash');
  assert.deepStrictEqual([b.enemy.hp, b.echoes.thunder], [78, 0]);
  assert.strictEqual(b.takeEvents().filter((e) => e.kind === 'enemyHit').length, 2);
});
test('+2で3を超えた分は発動後に残る', () => {
  const b = withHand('inferno', 'inferno'); b.play('inferno'); b.play('inferno');
  assert.deepStrictEqual([b.echoes.fire, triggers(b), b.enemy.hp], [1, ['fire'], 90 - 22 - 10]);
});
test('1枚で3属性が発動するとき、炎→氷→雷の順', () => {
  const b = withHand('resonance', 'resonance', 'resonance');
  for (let i = 0; i < 3; i++) b.play('resonance');
  assert.deepStrictEqual(triggers(b), ['fire', 'ice', 'thunder']);
  assert.deepStrictEqual(b.echoes, { fire: 0, ice: 0, thunder: 0 });
});
test('属性どうしは混ざらない・無属性では増えない', () => {
  const b = withHand('ember', 'iceBlade', 'thunderbolt', 'strike');
  for (const id of ['ember', 'iceBlade', 'thunderbolt', 'strike']) b.play(id);
  assert.deepStrictEqual([b.echoes, triggers(b)], [{ fire: 1, ice: 1, thunder: 1 }, []]);
});
test('発動で倒したらそこで止まる・次の戦闘は残響0から', () => {
  const b = withHand('flash', 'flash'); b.echoes.thunder = 2; b.enemy.hp = 5; b.play('flash');
  assert.strictEqual(b.phase, 'won'); assert.strictEqual(b.takeEvents().filter((e) => e.kind === 'enemyHit').length, 1);
  assert.deepStrictEqual(new Battle().echoes, { fire: 0, ice: 0, thunder: 0 });
});
test('全カードの説明文と実際の効果が一致（強化前後とも）', () => {
  for (const id of Object.keys(CARDS)) for (const up of [false, true]) {
    const b = new Battle({ enemy: 'dummy', deck: [{ id, up }, ...Array(12).fill('guard')] });
    b.player.energy = 20;
    const me = (c) => c.id === id && c.up === up;
    if (!b.hand.some(me)) { const i = b.drawPile.findIndex(me); [b.hand[0], b.drawPile[i]] = [b.drawPile[i], b.hand[0]]; }
    const pre = EOA.getCard({ id, up }).effects.some((e) => ['release', 'blockPerEcho'].includes(e.kind)) ? 1 : 0;
    b.echoes.fire = pre; b.triggers = 2; b.turnPlays = 2;
    const hand = b.hand.length, card = EOA.getCard({ id, up }), sum = b.echoSum, top = b.topEcho; b.takeEvents();
    b.playCard(b.hand.find(me).uid);
    const text = describeCard(card).join('/'), num = (re) => { const m = text.match(re); return m ? Number(m[1]) * Number(m[2] || 1) : 0; };
    assert.strictEqual(90 - b.enemy.hp, num(/(?:^|\/)(\d+)ダメージ(?:×(\d+))?/) + num(/全残響を使い1つ(\d+)/) * sum + (num(/発動した回数×(\d+)/) + num(/使用枚数×(\d+)/)) * 2, id);
    assert.strictEqual(b.player.block, num(/(?:^|\/)(\d+)ブロック/) + num(/残響1つに\+(\d+)ブロック/) * sum, id);
    assert.strictEqual(b.hand.length - hand + 1, num(/(\d+)枚引く/), id);
    assert.strictEqual(b.player.energy, 20 - card.cost + num(/エネルギー\+(\d+)/), id);
    assert.strictEqual(80 - b.player.hp, num(/HPを(\d+)失う/), id);
    assert.strictEqual(b.enemy.attackDown, num(/次の攻撃-(\d+)/), id);
    assert.strictEqual(b.usedPile.length, card.once ? 1 : 0, id);
    for (const [k, el] of Object.entries(ELEMENTS)) {
      const aura = new RegExp(`毎ターン${el.name}残響`).test(text); assert.strictEqual(!!b.auras[k], aura, id);
      const gain = !aura && new RegExp(`${el.name}[^/]*残響\\+`).test(text) ? num(/残響\+(\d+)/) : k === top ? num(/一番多い残響\+(\d+)/) : 0, start = k === 'fire' && !/全残響/.test(text) ? pre : 0;
      assert.strictEqual(b.echoes[k], (start + gain) % 3, id);
    }
  }
  assert.strictEqual(Object.keys(CARDS).length, 36);
  assert.deepStrictEqual(Object.values(ELEMENTS).map((e) => describe(e.effects)[0]), ['10ダメージ', '敵の次の攻撃-5', '6ダメージ×2']);
});
const fight = (moves, extra = {}) => { EOA.ENEMIES.t = { name: 't', hp: 100, moves, ...extra }; const b = new Battle({ enemy: 't' }); b.takeEvents(); return b; };
const round = (b) => { b.endPlayerTurn(); b.enemyAct(); b.startPlayerTurn(); };
test('敵の行動：連続攻撃・防御・攻撃力・残響消し・回復。予告と実際が一致', () => {
  const b = fight([[{ kind: 'attack', amount: 4, times: 3 }], [{ kind: 'guard', amount: 8 }], [{ kind: 'power', amount: 3 }, { kind: 'attack', amount: 5 }], [{ kind: 'silence', amount: 1 }, { kind: 'heal', amount: 9 }]]);
  assert.deepStrictEqual([b.intent.attack, b.intent.times], [12, 3]); b.player.block = 5; round(b); assert.strictEqual(b.player.hp, 73);
  assert.deepStrictEqual([b.intent.attack, b.intent.others], [null, ['防御8']]); round(b); assert.strictEqual(b.enemy.block, 8);
  b._hurtEnemy(10); assert.deepStrictEqual([b.enemy.hp, b.enemy.block], [98, 0]);
  round(b); assert.strictEqual(b.player.hp, 65); // 攻撃力+3 は同じ行動の攻撃にも乗る
  b.echoes = { fire: 2, ice: 0, thunder: 1 }; round(b); assert.deepStrictEqual([b.echoes, b.enemy.hp], [{ fire: 1, ice: 0, thunder: 0 }, 100]);
  assert.strictEqual(b.enemyAttack, 21);
});
test('攻撃力を上げてから攻撃する行動も、予告の数字が正しい', () => {
  for (const [id, e] of Object.entries(EOA.ENEMIES)) {
    const b = new Battle({ enemy: id, hp: 9999, maxHp: 9999 });
    for (let i = 0; i < 24; i++) { if (i === 12) b.enemy.hp = 1; const say = b.enemyAttack, hp = b.player.hp, poison = b.player.poison + b.move.filter((x) => x.kind === 'poison').reduce((n, x) => n + x.amount, 0); round(b); assert.strictEqual(hp - b.player.hp, say + poison, `${id} ${i}`); }
    assert(!e.rage || b.enemy.angry, id);
  }
});
test('攻撃ダウンは攻撃しない行動では消えず、連続攻撃では合計から引く', () => {
  const b = fight([[{ kind: 'guard', amount: 1 }], [{ kind: 'attack', amount: 3, times: 3 }]]); b.enemy.attackDown = 4; round(b);
  assert.strictEqual(b.enemyAttack, 5); round(b); assert.deepStrictEqual([b.player.hp, b.enemy.attackDown], [75, 0]);
});
test('HP半分で行動が変わる。出ている予告は守る', () => {
  const b = fight([[{ kind: 'attack', amount: 1 }], [{ kind: 'attack', amount: 2 }]], { rage: { text: '!', moves: [[{ kind: 'attack', amount: 50 }]] } });
  b.enemy.hp = 50; assert.strictEqual(b.enemyAttack, 1); round(b); assert.deepStrictEqual([b.player.hp, b.enemyAttack], [79, 50]); round(b); assert.strictEqual(b.enemyAttack, 50);
});
test('共鳴：同じターンの2属性で1回だけ。ターンをまたぐと起きない', () => {
  const b = withHand('ember', 'iceBlade', 'ember', 'guard', 'guard'); b.echoes.fire = 2; b.play('ember'); b.echoes.ice = 2; b.play('iceBlade');
  const f = () => b.takeEvents().filter((e) => e.kind === 'fusion').map((e) => e.key);
  assert.deepStrictEqual(f(), ['steam']); assert.strictEqual(b.enemy.hp, 90 - 3 - 10 - 6 - 14);
  b.echoes.fire = 2; b.play('ember'); assert.deepStrictEqual(f(), []);
  round(b); b.takeEvents(); b.echoes.ice = 2; b._gainEcho('ice', 1); assert.deepStrictEqual(f(), []);
  const c = withHand('resonance'); c.echoes = { fire: 2, ice: 2, thunder: 2 }; c.play('resonance');
  assert.deepStrictEqual(c.takeEvents().filter((e) => e.kind === 'fusion').map((e) => e.key), ['steam', 'plasma', 'super']); assert.strictEqual(c.enemy.hp, 90 - 10 - 14 - 12 - 15);
});
test('術カード：毎ターン残響が増え、ターン開始時に倒しても正しく勝利', () => {
  const b = withHand('fireAura', ...Array(6).fill('guard')); b.play('fireAura'); assert.strictEqual(b.usedPile.length, 1); round(b); assert.strictEqual(b.echoes.fire, 1);
  b.echoes.fire = 2; b.enemy.hp = 5; round(b); assert.strictEqual(b.phase, 'won'); assert(!b.playCard(b.hand[0].uid));
});
const foe = (traits, relics = [], moves = [[{ kind: 'attack', amount: 10 }]]) => { EOA.ENEMIES.t = { name: 't', hp: 100, moves, traits }; const b = new Battle({ enemy: 't', relics }); b.takeEvents(); return b; };
const card = (b, amount, element = null, times = 1) => b._runAll([{ kind: 'damage', amount, times }], element, true), echoHit = (b, amount, element = null) => b._runAll([{ kind: 'damage', amount }], element);
test('特性：硬い殻・弱点・耐性・霊体・身かわし', () => {
  let b = foe([{ kind: 'armor', amount: 3 }]); card(b, 10); assert.strictEqual(b.enemy.hp, 93); card(b, 2); assert.strictEqual(b.enemy.hp, 92);
  b = foe([{ kind: 'weak', element: 'fire' }, { kind: 'resist', element: 'ice' }]); card(b, 9, 'fire'); assert.strictEqual(b.enemy.hp, 87); card(b, 9, 'ice'); assert.strictEqual(b.enemy.hp, 82); card(b, 9); card(b, 9, 'thunder'); assert.strictEqual(b.enemy.hp, 64);
  b._gainEcho('fire', 3); assert.strictEqual(b.enemy.hp, 49);
  b = foe([{ kind: 'ghost', amount: 15 }]); card(b, 80); assert.strictEqual(b.enemy.hp, 85);
  b = foe([{ kind: 'evade' }]); card(b, 10, null, 3); assert.strictEqual(b.enemy.hp, 80); round(b); card(b, 10); assert.strictEqual(b.enemy.hp, 80); card(b, 10); assert.strictEqual(b.enemy.hp, 70);
});
test('特性：トゲはカードの攻撃だけ・再生・激昂・吸血・城壁・残響喰い', () => {
  let b = foe([{ kind: 'thorns', amount: 3 }]); b.player.block = 4; card(b, 5, null, 2); assert.deepStrictEqual([b.player.block, b.player.hp], [0, 78]); echoHit(b, 5, 'fire'); assert.strictEqual(b.player.hp, 78);
  b = foe([{ kind: 'thorns', amount: 3 }]); b.player.hp = 2; card(b, 5); assert.strictEqual(b.phase, 'lost'); b = foe([{ kind: 'thorns', amount: 3 }]); b.player.hp = 2; b.enemy.hp = 5; card(b, 5); assert.strictEqual(b.phase, 'won');
  b = foe([{ kind: 'regen', amount: 4 }, { kind: 'enrage', amount: 2 }]); card(b, 10); round(b); assert.deepStrictEqual([b.enemy.hp, b.enemyAttack, b.player.hp], [94, 12, 70]);
  b = foe([{ kind: 'drain' }]); card(b, 20); b.player.block = 3; round(b); assert.deepStrictEqual([b.player.hp, b.enemy.hp], [73, 84]); b.player.block = 99; round(b); assert.strictEqual(b.enemy.hp, 84);
  b = foe([{ kind: 'fortress' }], [], [[{ kind: 'guard', amount: 5 }]]); round(b); round(b); assert.strictEqual(b.enemy.block, 10);
  b = foe([{ kind: 'eater', amount: 2 }]); b._gainEcho('ice', 6); assert.strictEqual(b.enemy.power, 2); b._gainEcho('fire', 3); assert.strictEqual(b.enemy.power, 4);
});
test('特性：不死は1度だけ・爆散では倒れない', () => {
  let b = foe([{ kind: 'revive', amount: 40 }]); card(b, 60, null, 3); assert.deepStrictEqual([b.enemy.hp, b.phase], [0, 'won']);
  b = foe([{ kind: 'revive', amount: 40 }]); card(b, 120); assert.deepStrictEqual([b.enemy.hp, b.phase], [40, 'player']); card(b, 40); assert.strictEqual(b.phase, 'won');
  b = foe([{ kind: 'burst', amount: 9 }]); b.player.hp = 5; b.player.block = 2; card(b, 100); assert.deepStrictEqual([b.phase, b.player.hp], ['won', 1]);
});
test('敵の行動：毒・エネルギー減・手札減', () => {
  const b = foe([], [], [[{ kind: 'poison', amount: 3 }], [{ kind: 'chill', amount: 1 }, { kind: 'bind', amount: 1 }], [{ kind: 'guard', amount: 1 }]]);
  round(b); assert.deepStrictEqual([b.player.hp, b.player.poison, b.player.energy, b.hand.length], [77, 2, 3, 5]); round(b); assert.deepStrictEqual([b.player.hp, b.player.energy, b.hand.length], [75, 2, 4]); round(b); assert.deepStrictEqual([b.player.hp, b.player.poison, b.player.energy, b.hand.length], [74, 0, 3, 5]);
  b.player.hp = 1; b.player.poison = 5; b.endPlayerTurn(); b.enemyAct(); assert.strictEqual(b.phase, 'lost'); assert(!b.startPlayerTurn());
});
test('新レリック：炉心・羽根・小盾・錨・種・冠・砥石・トゲの鎧・お守り', () => {
  let b = foe([], ['battery', 'quiver', 'buckler', 'anchor']); assert.deepStrictEqual([b.player.energy, b.hand.length, b.player.block], [4, 6, 23]); round(b); assert.deepStrictEqual([b.player.energy, b.hand.length, b.player.block, b.player.hp], [4, 6, 5, 80]);
  b = foe([], ['leech', 'crown', 'whetstone']); b.player.hp = 50; b._gainEcho('fire', 3); assert.deepStrictEqual([b.player.hp, b.enemy.hp], [51, 85]);
  b = foe([], ['mail'], [[{ kind: 'attack', amount: 2, times: 3 }]]); round(b); assert.strictEqual(b.enemy.hp, 82);
  b = foe([], ['amulet']); b.player.hp = 4; round(b); assert.deepStrictEqual([b.player.hp, b.phase], [1, 'player']); round(b); assert.strictEqual(b.phase, 'enemy' === b.phase ? '' : 'lost');
});
test('集中は0コスト。強化しても手札は増えない（無限に回らない）', () => {
  for (const up of [false, true]) { const c = EOA.getCard({ id: 'focus', up }); assert.strictEqual(c.cost, 0); assert.strictEqual(c.effects.find((e) => e.kind === 'draw').amount, 1); }
});
test('10階層ぶんの敵がすべてあり、階層が進むほど強い', () => {
  assert.strictEqual(EOA.FLOORS.length, 10); assert.strictEqual(EOA.FLOOR_POWER.length, 10); let last = 0;
  for (const [i, f] of EOA.FLOORS.entries()) { for (const id of [...f.early, ...f.late, ...f.elite, ...f.boss]) assert.strictEqual(EOA.ENEMIES[id].floor ?? i, i, id); const hp = EOA.ENEMIES[f.boss[0]].hp; assert(hp > last, f.name); last = hp; assert(EOA.ENEMIES[f.boss[0]].rage); }
  for (const e of Object.values(EOA.ENEMIES)) for (const x of e.traits || []) assert(EOA.describeTrait(x).text && !/undefined|NaN/.test(JSON.stringify(EOA.describeTrait(x))));
});
test('血の契約：HPが足りないと使えない', () => { const b = withHand('bloodPact'); b.player.hp = 3; assert.strictEqual(b.whyCannotPlay(b.hand[0].uid), 'hp'); });
test('新レリック：雷の核・消えない灯・凍てた甲羅・共鳴石・古びた歯車', () => {
  const mk = (relics) => { const b = new Battle({ enemy: 'dummy', relics }); b.takeEvents(); return b; };
  let b = mk(['core']); b._gainEcho('thunder', 2); assert.deepStrictEqual([b.enemy.hp, b.echoes.thunder], [78, 0]); b._gainEcho('fire', 2); assert.strictEqual(b.echoes.fire, 2);
  assert.strictEqual(mk(['candle']).echoes.fire, 2); b = mk(['shell']); b._gainEcho('ice', 3); assert.strictEqual(b.player.block, 6);
  b = mk(['chime']); b._gainEcho('fire', 3); b._gainEcho('ice', 3); assert.strictEqual(b.enemy.hp, 90 - 10 - 14 - 5); b = mk(['gear']); assert.strictEqual(b.player.energy, 4); round(b); assert.strictEqual(b.player.energy, 3);
});
test('データ検査：デッキは10枚、残響の効果に残響を含まない', () => {
  for (const d of Object.values(DECKS)) assert(d.cards.length === 10 && d.cards.every((id) => CARDS[id]));
  for (const e of Object.values(ELEMENTS)) assert(e.effects.every((x) => x.kind !== 'echo'));
});
test('全デッキ×ホブゴブリンで各1000戦しても壊れない', () => {
  for (const [key, d] of Object.entries(DECKS)) {
    let won = 0, turns = 0, trig = 0;
    for (let g = 0; g < 1000; g++) {
      const b = new Battle({ enemy: 'hobgoblin', deck: d.cards });
      for (let s = 0; !b.isOver; s++) {
        assert(s < 2000);
        const ok = b.hand.filter((c) => !b.whyCannotPlay(c.uid));
        if (ok.length) b.playCard(ok[Math.floor(Math.random() * ok.length)].uid);
        else { b.endPlayerTurn(); b.enemyAct(); b.startPlayerTurn(); }
        assert.strictEqual(total(b), 10);
        for (const [k, v] of Object.entries(b.echoes)) assert(v >= 0 && v < ELEMENTS[k].threshold);
        assert([b.player.hp, b.player.block, b.player.energy, b.enemy.hp, b.enemyAttack].every((v) => v >= 0));
        trig += triggers(b).length;
      }
      won += b.phase === 'won'; turns += b.turn;
    }
    console.log(`    ${d.name}：でたらめ操作で勝率${won / 10}%・平均${(turns / 1000).toFixed(1)}ターン・発動${(trig / 1000).toFixed(1)}回`);
  }
});
test('封印：決まった枚数から1枚ごとに手札が封じられ、次のターンに戻る', () => {
  EOA.ENEMIES.sealer = { ...fixed('封じ手', 9999, [[[1]]]), traits: [{ kind: 'seal', amount: 3 }] };
  const b = new Battle({ enemy: 'sealer', deck: Array(12).fill('ember'), random: () => 0 });
  b._draw(4); assert.strictEqual(b.sealLeft, 3);
  b.playCard(b.hand[0].uid); b.playCard(b.hand[0].uid); assert.deepStrictEqual([b.sealLeft, b.sealed.size], [1, 0]);
  b.playCard(b.hand[0].uid); assert.deepStrictEqual([b.sealLeft, b.sealed.size], [0, 1]);
  const [uid] = b.sealed, size = b.hand.length;
  assert.strictEqual(b.whyCannotPlay(uid), 'sealed'); assert(!b.playCard(uid)); assert.strictEqual(b.hand.length, size);
  b.playCard(b.hand.find((c) => !b.sealed.has(c.uid)).uid); assert.strictEqual(b.sealed.size, 2);
  b.endPlayerTurn(); b.enemyAct(); b.startPlayerTurn(); assert.deepStrictEqual([b.sealLeft, b.sealed.size], [3, 0]);
  assert(b.hand.every((c) => !b.whyCannotPlay(c.uid)));
});
test('封印：第6階層から先の全員だけがもち、カードの使い回しが止まる', () => {
  EOA.FLOORS.forEach((f, i) => { for (const id of [...f.early, ...f.late, ...f.elite, ...f.boss]) if (id !== 'goblin') assert.strictEqual(EOA.ENEMIES[id].traits.filter((t) => t.kind === 'seal').length, i >= EOA.SEAL.fromFloor ? 1 : 0, id); });
  const up = (id) => ({ id, up: true }), hp = EOA.ENEMIES.shroom.hp; EOA.ENEMIES.shroom.hp = 1e9;
  for (let s = 0; s < 200; s++) {
    const b = new Battle({ enemy: 'shroom', hp: 300, maxHp: 300, deck: ['resonance', 'resonance', 'focus', 'bloodPact', 'bloodPact'].map(up) });
    let n = 0; for (let c; (c = b.hand.find((x) => !b.whyCannotPlay(x.uid))); n++) b.playCard(c.uid);
    assert(n <= 7 + 5, `${n}枚使えた`);
  }
  EOA.ENEMIES.shroom.hp = hp;
});
test('解呪・解錠の鍵・狩人の牙・三つ星の杖・回復', () => {
  EOA.ENEMIES.sealer = { ...fixed('封じ手', 9999, [[[1]]]), traits: [{ kind: 'seal', amount: 1 }] };
  const b = new Battle({ enemy: 'sealer', deck: [...Array(9).fill('ember')] }); b.hand.push({ uid: 99, id: 'dispel', up: true });
  b.sealed.add(b.hand[0].uid); b.playCard(99); assert.strictEqual(b.sealed.size, 1); assert.strictEqual(b.turnPlays, 1); // 解いたあと、解呪そのものが1枚目になる
  assert.strictEqual(new Battle({ enemy: 'sealer', relics: ['key'] }).sealLeft, 3);
  const hit = (enemy, relics) => { const x = new Battle({ enemy, relics, deck: Array(10).fill('strike') }), h = x.enemy.hp; x.playCard(x.hand[0].uid); return h - x.enemy.hp; };
  EOA.ENEMIES.strongOne = { ...fixed('強者', 500, [[[1]]]), strong: true };
  assert.deepStrictEqual([hit('strongOne', ['fang']), hit('dummy', ['fang'])], [9, 6]);
  const t = new Battle({ enemy: 'strongOne', relics: ['triStar'] }); t.echoes = { fire: 2, ice: 2, thunder: 2 };
  for (const k of ['fire', 'ice', 'thunder']) t._gainEcho(k, 1);
  assert.strictEqual(500 - t.enemy.hp, 10 + 12 + 14 + 15 + 25); assert(t.stats.triad); assert.strictEqual(t.stats.fusions, 3);
  t.echoes.fire = 2; t._gainEcho('fire', 1); assert.strictEqual(500 - t.enemy.hp, 76 + 10); // 1ターン1回だけ
  const p = new Battle({ enemy: 'dummy', hp: 50, deck: Array(8).fill('phoenix') }); p.playCard(p.hand[0].uid); assert.strictEqual(p.player.hp, 56);
});
console.log(`\n全${n}項目 合格`);
