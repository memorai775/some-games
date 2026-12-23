// カード・敵・残響・初期値のデータ。数値の調整はこのファイルだけで行う。
(function (root) {
  'use strict';
  const EOA = (root.EOA = root.EOA || {});

  EOA.RULES = { playerHp: 80, energy: 3, draw: 5 };

  // 残響：threshold に達すると effects が発動し、0 に戻る。
  EOA.ELEMENTS = {
    fire:    { name: '炎', threshold: 3, effects: [{ kind: 'damage', amount: 10 }] },
    ice:     { name: '氷', threshold: 3, effects: [{ kind: 'weaken', amount: 5 }] },
    thunder: { name: '雷', threshold: 3, effects: [{ kind: 'damage', amount: 6, times: 2 }] },
  };

  // 共鳴：同じターンに2つの属性が発動すると起きる追加効果。
  EOA.FUSIONS = {
    steam:  { name: '蒸気爆発', pair: ['fire', 'ice'],    effects: [{ kind: 'damage', amount: 14 }] },
    plasma: { name: '雷火',     pair: ['fire', 'thunder'], effects: [{ kind: 'damage', amount: 5, times: 3 }] },
    super:  { name: '超伝導',   pair: ['ice', 'thunder'],  effects: [{ kind: 'block', amount: 8 }, { kind: 'draw', amount: 1 }] },
  };

  // effects は上から順に実行される。once は1戦に1度だけ使えるカード。説明文は effects から自動で作る（js/battle.js の EFFECTS）。
  const damage = (amount, times = 1) => ({ kind: 'damage', amount, times });
  const block = (amount) => ({ kind: 'block', amount });
  const draw = (amount) => ({ kind: 'draw', amount });
  const aura = (element) => ({ kind: 'aura', element, amount: 1 });
  const x = (kind, amount) => ({ kind, amount });
  const echo = (elements, amount) => ({ kind: 'echo', elements: [].concat(elements), amount });
  EOA.CARDS = {
    // 無属性
    strike:     { name: '斬撃',       cost: 1, type: 'attack', element: null,      effects: [damage(6)],
      rarity: 'basic', up: { effects: [damage(9)] } },
    guard:      { name: '防御',       cost: 1, type: 'skill',  element: null,      effects: [block(5)],
      rarity: 'basic', up: { effects: [block(8)] } },
    focus:      { name: '集中',       cost: 0, type: 'skill',  element: null,      effects: [draw(1)],
      rarity: 'common', up: { effects: [draw(1), block(3)] } }, // 0コストで2枚引けると手札が無限に回るため、強化は守りを足す
    heavyBlow:  { name: '強打',       cost: 2, type: 'attack', element: null,      effects: [damage(12)],
      rarity: 'common', up: { effects: [damage(17)] } },
    // 炎
    ember:      { name: '火の粉',     cost: 0, type: 'attack', element: 'fire',    effects: [damage(3), echo('fire', 1)],
      rarity: 'common', up: { effects: [damage(6), echo('fire', 1)] } },
    fireStrike: { name: '炎の斬撃',   cost: 1, type: 'attack', element: 'fire',    effects: [damage(8), echo('fire', 1)],
      rarity: 'common', up: { effects: [damage(12), echo('fire', 1)] } },
    inferno:    { name: '業火',       cost: 2, type: 'attack', element: 'fire',    effects: [damage(11), echo('fire', 2)],
      rarity: 'rare', up: { effects: [damage(16), echo('fire', 2)] } },
    // 氷
    iceBlade:   { name: '氷の刃',     cost: 1, type: 'attack', element: 'ice',     effects: [damage(6), echo('ice', 1)],
      rarity: 'common', up: { effects: [damage(9), echo('ice', 1)] } },
    iceWall:    { name: '氷の壁',     cost: 1, type: 'skill',  element: 'ice',     effects: [block(6), echo('ice', 1)],
      rarity: 'common', up: { effects: [block(9), echo('ice', 1)] } },
    blizzard:   { name: '吹雪',       cost: 2, type: 'attack', element: 'ice',     effects: [damage(10), echo('ice', 2)],
      rarity: 'rare', up: { effects: [damage(15), echo('ice', 2)] } },
    // 雷
    thunderbolt:{ name: '雷撃',       cost: 1, type: 'attack', element: 'thunder', effects: [damage(3, 2), echo('thunder', 1)],
      rarity: 'common', up: { effects: [damage(5, 2), echo('thunder', 1)] } },
    flash:      { name: '雷光',       cost: 1, type: 'skill',  element: 'thunder', effects: [draw(2), echo('thunder', 1)],
      rarity: 'common', up: { effects: [draw(3), echo('thunder', 1)] } },
    skyfall:    { name: '落雷',       cost: 2, type: 'attack', element: 'thunder', effects: [damage(11), echo('thunder', 2)],
      rarity: 'rare', up: { effects: [damage(16), echo('thunder', 2)] } },
    // 複数属性（左の属性から順に処理）
    resonance:  { name: '三重共鳴',   cost: 1, type: 'skill',  element: 'multi',   effects: [echo(['fire', 'ice', 'thunder'], 1)],
      rarity: 'rare', up: { cost: 0 } },
    // 無属性・残響を操る
    ironWall: { name: '鉄壁', cost: 2, type: 'skill', element: null, effects: [block(14)],
      rarity: 'common', up: { effects: [block(19)] } },
    parry: { name: '見切り', cost: 1, type: 'skill', element: null, effects: [block(4), draw(1)],
      rarity: 'common', up: { effects: [block(7), draw(1)] } },
    bloodPact: { name: '血の契約', cost: 0, type: 'skill', element: null, effects: [x('loseHp', 3), draw(2)],
      rarity: 'common', up: { effects: [x('loseHp', 2), draw(3)] } },
    surge: { name: '魔力充填', cost: 0, type: 'skill', element: null, effects: [x('energy', 1)], once: true,
      rarity: 'common', up: { effects: [x('energy', 2)] } },
    amplify: { name: '増幅', cost: 0, type: 'skill', element: null, effects: [x('boost', 1)],
      rarity: 'common', up: { effects: [x('boost', 2)] } },
    echoShield: { name: '残響の盾', cost: 1, type: 'skill', element: null, effects: [block(4), x('blockPerEcho', 2)],
      rarity: 'common', up: { effects: [block(6), x('blockPerEcho', 3)] } },
    release: { name: '残響解放', cost: 1, type: 'attack', element: null, effects: [x('release', 7)],
      rarity: 'rare', up: { effects: [x('release', 10)] } },
    crescendo: { name: '高鳴り', cost: 1, type: 'attack', element: null, effects: [damage(5), x('perTrigger', 3)],
      rarity: 'rare', up: { effects: [damage(7), x('perTrigger', 5)] } },
    // 炎
    fireWall: { name: '炎の壁', cost: 1, type: 'skill', element: 'fire', effects: [block(6), echo('fire', 1)],
      rarity: 'common', up: { effects: [block(9), echo('fire', 1)] } },
    fireChain: { name: '連火', cost: 2, type: 'attack', element: 'fire', effects: [damage(4, 3), echo('fire', 1)],
      rarity: 'common', up: { effects: [damage(6, 3), echo('fire', 1)] } },
    fireAura: { name: '残り火', cost: 1, type: 'power', element: 'fire', effects: [aura('fire')], once: true,
      rarity: 'rare', up: { cost: 0 } },
    // 氷
    chill: { name: '冷気', cost: 0, type: 'skill', element: 'ice', effects: [x('weaken', 2), echo('ice', 1)],
      rarity: 'common', up: { effects: [x('weaken', 4), echo('ice', 1)] } },
    iceAura: { name: '霜の衣', cost: 1, type: 'power', element: 'ice', effects: [aura('ice')], once: true,
      rarity: 'rare', up: { cost: 0 } },
    // 雷
    spark: { name: '静電気', cost: 0, type: 'attack', element: 'thunder', effects: [damage(2), echo('thunder', 1)],
      rarity: 'common', up: { effects: [damage(5), echo('thunder', 1)] } },
    thunderAura: { name: '帯電', cost: 1, type: 'power', element: 'thunder', effects: [aura('thunder')], once: true,
      rarity: 'rare', up: { cost: 0 } },
    // 複数属性
    prism: { name: '虹の刃', cost: 2, type: 'attack', element: 'multi', effects: [damage(9), echo(['fire', 'ice', 'thunder'], 1)],
      rarity: 'rare', up: { effects: [damage(15), echo(['fire', 'ice', 'thunder'], 1)] } },
  };

  // 深淵の記録（js/quests.js の DEEDS）で解放されるカード。locked のものは、解放するまで出ない。
  Object.assign(EOA.CARDS, {
    iceMirror: { name: '氷鏡', cost: 1, type: 'skill', element: 'ice', locked: true, effects: [block(5), x('weaken', 4), echo('ice', 1)],
      rarity: 'rare', up: { effects: [block(8), x('weaken', 6), echo('ice', 1)] } },
    jinrai: { name: '迅雷', cost: 1, type: 'attack', element: 'thunder', locked: true, effects: [damage(2, 4), echo('thunder', 1)],
      rarity: 'rare', up: { effects: [damage(3, 4), echo('thunder', 1)] } },
    phoenix: { name: '不死鳥', cost: 2, type: 'attack', element: 'fire', locked: true, once: true, effects: [damage(14), x('heal', 6), echo('fire', 2)],
      rarity: 'rare', up: { effects: [damage(20), x('heal', 9), echo('fire', 2)] } },
    conduct: { name: '指揮', cost: 1, type: 'skill', element: null, locked: true, effects: [x('boost', 2), draw(1)],
      rarity: 'rare', up: { effects: [x('boost', 2), draw(1), block(5)] } },
    flurry: { name: '千手', cost: 1, type: 'attack', element: null, locked: true, effects: [damage(4), x('perPlay', 3)],
      rarity: 'rare', up: { effects: [damage(6), x('perPlay', 4)] } },
    dispel: { name: '解呪', cost: 1, type: 'skill', element: null, locked: true, once: true, effects: [x('unseal', 1), block(6), draw(1)],
      rarity: 'rare', up: { cost: 0 } },
  });

  EOA.TYPES = { attack: '攻撃', skill: '技', power: '術' };

  EOA.STARTER_DECK = [
    'strike', 'strike', 'strike', 'strike',
    'guard', 'guard', 'guard',
    'fireStrike', 'focus', 'heavyBlow',
  ];

  // お試しデッキ。Phase 3 で報酬ができるまで、カードと残響を試すためのもの。
  EOA.DECKS = {
    mixed:   { name: '三属性', cards: ['guard', 'guard', 'fireStrike', 'ember', 'iceBlade', 'iceWall', 'thunderbolt', 'flash', 'resonance', 'resonance'] },
    fire:    { name: '炎',     cards: ['strike', 'strike', 'guard', 'guard', 'guard', 'fireStrike', 'fireStrike', 'ember', 'ember', 'inferno'] },
    ice:     { name: '氷',     cards: ['strike', 'strike', 'guard', 'iceBlade', 'iceBlade', 'iceBlade', 'iceWall', 'iceWall', 'iceWall', 'blizzard'] },
    thunder: { name: '雷',     cards: ['strike', 'strike', 'guard', 'guard', 'guard', 'thunderbolt', 'thunderbolt', 'thunderbolt', 'flash', 'skyfall'] },
    echo:    { name: '残響使い', cards: ['guard', 'guard', 'guard', 'ember', 'chill', 'spark', 'amplify', 'resonance', 'release', 'crescendo'] },
    starter: { name: '初期',   cards: EOA.STARTER_DECK },
  };

  // up は強化後に置き換わる項目。inst は { id, up } の形。
  EOA.getCard = (inst) => {
    const c = EOA.CARDS[inst.id];
    return inst.up ? { ...c, ...c.up, name: c.name + '＋' } : c;
  };

  // 敵の行動。種類は js/battle.js の MOVES。[ ] が1ターン分で、上から順に繰り返す。
  // traits：いつも効いている特性（js/battle.js の TRAITS）。
  // rage：HPが半分以下になったら、次の予告から行動が変わり、特性も加わる。
  // ここの数字は「元の強さ」。実際は下の FLOOR_POWER の倍率が掛かる。
  const hit = (amount, times = 1) => ({ kind: 'attack', amount, times });
  const wall = (amount) => ({ kind: 'guard', amount });
  const power = (amount) => ({ kind: 'power', amount });
  const silence = (amount) => ({ kind: 'silence', amount });
  const heal = (amount) => ({ kind: 'heal', amount });
  const poison = (amount) => ({ kind: 'poison', amount });
  const chill = { kind: 'chill', amount: 1 }, bind = { kind: 'bind', amount: 1 }, charge = { kind: 'charge' };
  const t = (kind, amount) => ({ kind, amount });
  const weak = (element) => ({ kind: 'weak', element }), resist = (element) => ({ kind: 'resist', element });
  EOA.ENEMIES = {
    // 第1階層 石の回廊
    goblin:    { name: 'ゴブリン',     hp: 30,  moves: [[hit(7)], [hit(4, 2)], [hit(6)], [hit(12)]] },
    slime:     { name: '深淵スライム', hp: 36,  moves: [[hit(6)], [wall(8)], [hit(11)]], traits: [weak('fire')] },
    skeleton:  { name: '骸骨兵',       hp: 38,  moves: [[hit(5), wall(6)], [hit(5, 2)], [charge], [hit(18)]], traits: [weak('fire')] },
    bigSlime:  { name: '大スライム',   hp: 54,  moves: [[hit(9)], [heal(8), wall(6)], [hit(15)]], traits: [weak('fire'), t('regen', 2)] },
    hobgoblin: { name: 'ホブゴブリン', hp: 70,  moves: [[power(2)], [hit(9)], [hit(5, 2)], [hit(12)]], traits: [t('enrage', 1)] },
    warden:    { name: '深淵の番人',   hp: 115, moves: [[hit(11)], [wall(12), hit(6)], [silence(1), hit(8)], [charge], [hit(22)]], traits: [t('armor', 1)],
      rage: { text: '番人の鎧が砕け、力があふれ出す', moves: [[power(2), hit(9)], [hit(5, 3)], [silence(1), hit(11)], [hit(17)]] } },
    // 第2階層 水晶の洞
    bat:        { name: '洞窟コウモリ', hp: 41,  moves: [[hit(3, 3)], [hit(7)], [hit(4, 3)]], traits: [t('drain')] },
    sprite:     { name: '氷の精',       hp: 44,  moves: [[silence(1), hit(8)], [wall(12)], [chill, hit(9)]], traits: [weak('fire'), resist('ice')] },
    golem:      { name: '水晶ゴーレム', hp: 56,  moves: [[wall(14)], [hit(12)], [wall(8), hit(8)], [charge], [hit(22)]], traits: [t('armor', 2), weak('thunder')] },
    frostBone:  { name: '霜の骸骨兵',   hp: 54,  moves: [[hit(6, 2)], [power(3), wall(8)], [hit(7, 2)], [hit(14)]], traits: [resist('ice'), weak('fire')] },
    redGolem:   { name: '紅晶ゴーレム', hp: 90,  moves: [[power(3), wall(10)], [hit(10)], [hit(6, 2)], [charge], [hit(20)]], traits: [t('thorns', 2), resist('fire')] },
    dragon:     { name: '水晶竜',       hp: 155, moves: [[hit(13)], [wall(15), hit(7)], [hit(5, 3)], [charge], [hit(26)]], traits: [resist('ice'), weak('thunder')],
      rage: { text: '水晶竜の鱗が逆立ち、鋭いトゲになった', moves: [[power(3), heal(10)], [hit(5, 3)], [silence(1), hit(12)], [hit(17)]], traits: [t('thorns', 2)] } },
    // 第3階層 影の礼拝堂
    cultist:    { name: '深淵の信徒',   hp: 56,  moves: [[power(3)], [hit(9)], [silence(1), hit(7)], [hit(11)]], traits: [t('eater', 1)] },
    eyeball:    { name: '彷徨う眼',     hp: 53,  moves: [[silence(2), hit(6)], [hit(5, 3)], [charge], [hit(22)]], traits: [t('evade')] },
    mimic:      { name: 'ミミック',     hp: 70,  moves: [[wall(16)], [hit(7, 2)], [hit(16)], [heal(10), hit(6)]], traits: [t('treasure', 40), t('fortress')] },
    elder:      { name: '信徒の長',     hp: 74,  moves: [[power(3), wall(8)], [hit(5, 3)], [silence(1), hit(10)], [hit(14)]], traits: [t('eater', 1), t('regen', 3)] },
    fallen:     { name: '堕ちた番人',   hp: 112, moves: [[hit(12)], [power(3), wall(14)], [hit(6, 2)], [charge], [hit(22)]], traits: [t('armor', 2), t('enrage', 1)] },
    king:       { name: '残響の王',     hp: 208, moves: [[hit(13)], [silence(1), wall(18)], [hit(6, 3)], [power(2), hit(8)], [charge], [hit(26)]], traits: [t('eater', 1)],
      rage: { text: '王の冠が砕け、三つの残響が暴れだす', moves: [[silence(2), hit(11)], [hit(6, 3)], [power(2), heal(12)], [hit(10, 2)], [hit(21)]], traits: [t('regen', 4)] } },
    // 第4階層 灼熱の大炉
    salamander: { name: '火吹きトカゲ', hp: 38,  moves: [[hit(5, 2)], [hit(10)], [charge], [hit(17)]], traits: [resist('fire'), weak('ice'), t('burst', 8)] },
    magma:      { name: '溶岩だるま',   hp: 46,  moves: [[hit(8)], [wall(8), hit(5)], [hit(13)]], traits: [resist('fire'), weak('ice'), t('thorns', 2)] },
    automaton:  { name: '鉄の兵隊',     hp: 48,  moves: [[wall(10), hit(5)], [hit(4, 3)], [power(2), wall(6)], [hit(14)]], traits: [t('armor', 2), weak('thunder')] },
    executioner:{ name: '炉の処刑人',   hp: 76,  moves: [[hit(10)], [charge], [hit(22)], [hit(6, 2)], [power(2), wall(10)]], traits: [t('enrage', 1), resist('fire')] },
    furnace:    { name: '炉心の巨人',   hp: 128, moves: [[hit(12)], [wall(14), hit(6)], [hit(5, 3)], [charge], [hit(24)]], traits: [resist('fire'), weak('ice'), t('thorns', 2)],
      rage: { text: '巨人の胸の炉が開き、白い炎が噴き出した', moves: [[hit(14)], [hit(6, 3)], [heal(10), wall(10)], [hit(20)]], traits: [t('enrage', 1)] } },
    // 第5階層 沈んだ都
    jelly:      { name: '電気クラゲ',   hp: 38,  moves: [[bind, hit(6)], [hit(3, 4)], [hit(11)]], traits: [resist('thunder'), t('thorns', 2)] },
    angler:     { name: '提灯アンコウ', hp: 46,  moves: [[silence(1), hit(7)], [charge], [hit(19)], [wall(8), hit(6)]], traits: [weak('thunder'), t('evade')] },
    crab:       { name: '甲羅騎士',     hp: 44,  moves: [[wall(12)], [hit(6, 2)], [wall(8), hit(7)], [hit(14)]], traits: [t('fortress'), t('armor', 1), weak('thunder')] },
    merman:     { name: '深海の槍兵',   hp: 76,  moves: [[hit(11)], [hit(5, 3)], [wall(10), power(2)], [charge], [hit(22)]], traits: [t('drain'), weak('thunder')] },
    kraken:     { name: '大海魔',       hp: 130, moves: [[bind, hit(9)], [hit(4, 4)], [wall(12), heal(8)], [chill, hit(11)], [charge], [hit(24)]], traits: [t('regen', 3), weak('thunder')],
      rage: { text: '大海魔が墨を吐き、姿がかすんでいく', moves: [[hit(4, 5)], [bind, hit(13)], [silence(2), wall(12)], [hit(20)]], traits: [t('evade')] } },
    // 第6階層 毒茸の森
    shroom:     { name: '歩き茸',       hp: 40,  moves: [[poison(2), hit(5)], [hit(9)], [heal(8), wall(6)]], traits: [weak('fire'), t('burst', 9)] },
    spider:     { name: '女郎蜘蛛',     hp: 44,  moves: [[bind, poison(2)], [hit(4, 3)], [hit(12)]], traits: [weak('fire'), t('evade')] },
    flytrap:    { name: '人喰い花',     hp: 50,  moves: [[hit(9)], [poison(3), wall(6)], [hit(6, 2)], [hit(14)]], traits: [weak('fire'), t('drain'), t('regen', 2)] },
    mantis:     { name: '鎌虫の王',     hp: 74,  moves: [[hit(6, 2)], [power(2), poison(2)], [hit(5, 3)], [charge], [hit(11, 2)]], traits: [t('evade'), weak('ice')] },
    mycoqueen:  { name: '菌糸の女王',   hp: 128, moves: [[poison(3), hit(6)], [hit(12)], [heal(12), wall(10)], [bind, hit(9)], [hit(5, 3)]], traits: [t('regen', 4), weak('fire')],
      rage: { text: '女王の傘が裂け、毒の胞子が舞い上がる', moves: [[poison(4), hit(8)], [hit(6, 3)], [heal(8), hit(9)], [hit(19)]], traits: [t('eater', 1)] } },
    // 第7階層 忘却の墓所
    ghost:      { name: '嘆きの亡霊',   hp: 38,  moves: [[silence(1), hit(6)], [chill, hit(6)], [hit(13)]], traits: [t('ghost', 15)] },
    hound:      { name: '骨の猟犬',     hp: 34,  moves: [[hit(4, 3)], [hit(10)], [power(2), hit(5)]], traits: [t('revive', 50), weak('fire')] },
    necromancer:{ name: '死霊術師',     hp: 46,  moves: [[poison(2), wall(8)], [silence(1), hit(9)], [heal(10), power(2)], [hit(14)]], traits: [t('eater', 1), t('regen', 2)] },
    dullahan:   { name: '首なし騎士',   hp: 66,  moves: [[hit(11)], [wall(12), power(2)], [hit(6, 2)], [charge], [hit(24)]], traits: [t('armor', 2), t('revive', 30)] },
    lich:       { name: '死王',         hp: 110, moves: [[silence(2), hit(9)], [poison(3), wall(12)], [hit(5, 3)], [chill, hit(11)], [charge], [hit(25)]], traits: [t('revive', 40), resist('ice')],
      rage: { text: '死王の体が透け、墓の底から声が響く', moves: [[silence(3), hit(12)], [hit(6, 3)], [heal(12), poison(3)], [hit(21)]], traits: [t('ghost', 12)] } },
    // 第8階層 時計仕掛けの塔
    beetle:     { name: '歯車虫',       hp: 40,  moves: [[wall(10), hit(5)], [hit(9)], [wall(8), power(1)], [hit(13)]], traits: [t('fortress'), weak('thunder')] },
    doll:       { name: 'からくり人形', hp: 42,  moves: [[hit(3, 4)], [chill, hit(7)], [hit(7, 2)]], traits: [t('evade'), weak('thunder')] },
    mirror:     { name: '鏡の騎士',     hp: 46,  moves: [[wall(10), hit(6)], [hit(12)], [silence(2), wall(8)], [hit(15)]], traits: [t('thorns', 3), t('ghost', 20)] },
    turret:     { name: '砲台巨兵',     hp: 74,  moves: [[charge], [hit(24)], [wall(12), hit(6)], [hit(4, 4)]], traits: [t('armor', 2), weak('thunder')] },
    chronos:    { name: '時の番人',     hp: 128, moves: [[chill, hit(9)], [hit(4, 4)], [bind, wall(14)], [power(2), hit(10)], [charge], [hit(26)]], traits: [t('enrage', 1), resist('thunder')],
      rage: { text: '時計の針が逆に回りはじめた', moves: [[heal(14), chill], [hit(5, 4)], [bind, hit(13)], [hit(22)]], traits: [t('evade')] } },
    // 第9階層 虚空の庭
    shade:      { name: '虚ろな影',     hp: 38,  moves: [[silence(2), hit(8)], [hit(5, 3)], [hit(14)]], traits: [t('evade'), t('ghost', 20)] },
    worm:       { name: '星喰い',       hp: 48,  moves: [[hit(10)], [silence(2), heal(8)], [hit(5, 3)], [charge], [hit(20)]], traits: [t('eater', 1), t('drain')] },
    demon:      { name: '角の悪魔',     hp: 50,  moves: [[power(2), hit(7)], [hit(7, 2)], [wall(10), hit(7)], [hit(16)]], traits: [t('enrage', 1), resist('fire'), weak('ice')] },
    cerberus:   { name: '三つ首の魔犬', hp: 72,  moves: [[hit(5, 3)], [power(2), poison(2)], [hit(6, 3)], [charge], [hit(9, 3)]], traits: [t('drain'), resist('fire')] },
    empress:    { name: '虚空の女帝',   hp: 130, moves: [[silence(2), hit(10)], [bind, hit(10)], [hit(5, 4)], [wall(16), power(2)], [charge], [hit(28)]], traits: [t('eater', 1), t('evade')],
      rage: { text: '女帝の仮面が割れ、虚空が広がっていく', moves: [[chill, silence(3), hit(12)], [hit(6, 4)], [heal(12), power(2)], [hit(24)]], traits: [t('regen', 4)] } },
    // 第10階層 深淵の底
    copy:       { name: '残響の写し身', hp: 42,  moves: [[hit(5, 2), wall(6)], [silence(1), hit(9)], [power(2), wall(8)], [hit(8, 2)]], traits: [t('eater', 1), t('thorns', 2)] },
    manyeye:    { name: '千の眼',       hp: 46,  moves: [[silence(3), hit(7)], [chill, hit(8)], [hit(3, 5)], [hit(16)]], traits: [t('ghost', 15), t('regen', 2)] },
    seraph:     { name: '堕ちた天使',   hp: 48,  moves: [[hit(10)], [heal(10), wall(10)], [hit(5, 3)], [charge], [hit(22)]], traits: [t('armor', 2), t('revive', 30)] },
    doomknight: { name: '終末の騎士',   hp: 76,  moves: [[hit(12)], [wall(14), power(2)], [hit(6, 3)], [charge], [hit(26)]], traits: [t('armor', 2), t('enrage', 1), t('drain')] },
    origin:     { name: '原初の残響',   hp: 145, moves: [[hit(12)], [silence(2), wall(14)], [hit(5, 4)], [poison(3), chill, hit(8)], [bind, power(2), hit(8)], [charge], [hit(28)]], traits: [t('eater', 1), t('armor', 1)],
      rage: { text: '三つの声が一つに重なる。深淵そのものが目を覚ました', moves: [[silence(3), hit(14)], [hit(6, 4)], [heal(14), power(2)], [chill, bind, hit(14)], [hit(28)]], traits: [t('revive', 25), t('regen', 3)] } },
  };

  // ---- 冒険（ラン） ----
  EOA.NODE_TYPES = {
    battle: { name: '戦闘' }, elite: { name: '強敵' }, chest: { name: '宝箱' }, shop: { name: '商人' },
    rest: { name: '休憩所' }, event: { name: 'イベント' }, boss: { name: 'ボス' },
  };

  EOA.MAP = {
    cols: 5, rows: 7, paths: 5,          // rows はボスの手前までの段数
    fixed: { 0: 'battle', 3: 'chest', 6: 'rest' }, // 段ごとに決まっている種類（0 が入口）
    weights: { battle: 45, event: 22, shop: 13, elite: 14, rest: 10 },
    minRow: { elite: 2, rest: 2, shop: 2 },       // この段より前には出ない
    atLeast: { elite: 1, shop: 1, event: 1 },
  };

  // 階層。lateFromRow 段目から late の敵になる。theme は背景（js/scene.js）と音楽に使う。
  EOA.FLOORS = [
    { name: '石の回廊',     theme: 'stone',   early: ['goblin', 'slime'],        late: ['skeleton', 'bigSlime'],  elite: ['hobgoblin'],   boss: ['warden'] },
    { name: '水晶の洞',     theme: 'crystal', early: ['bat', 'sprite'],          late: ['golem', 'frostBone'],    elite: ['redGolem'],    boss: ['dragon'] },
    { name: '影の礼拝堂',   theme: 'abyss',   early: ['cultist', 'eyeball'],     late: ['mimic', 'elder'],        elite: ['fallen'],      boss: ['king'] },
    { name: '灼熱の大炉',   theme: 'forge',   early: ['salamander', 'magma'],    late: ['magma', 'automaton'],    elite: ['executioner'], boss: ['furnace'] },
    { name: '沈んだ都',     theme: 'sunken',  early: ['jelly', 'angler'],        late: ['angler', 'crab'],        elite: ['merman'],      boss: ['kraken'] },
    { name: '毒茸の森',     theme: 'fungal',  early: ['shroom', 'spider'],       late: ['spider', 'flytrap'],     elite: ['mantis'],      boss: ['mycoqueen'] },
    { name: '忘却の墓所',   theme: 'crypt',   early: ['ghost', 'hound'],         late: ['hound', 'necromancer'],  elite: ['dullahan'],    boss: ['lich'] },
    { name: '時計仕掛けの塔', theme: 'clock', early: ['beetle', 'doll'],         late: ['doll', 'mirror'],        elite: ['turret'],      boss: ['chronos'] },
    { name: '虚空の庭',     theme: 'void',    early: ['shade', 'worm'],          late: ['worm', 'demon'],         elite: ['cerberus'],    boss: ['empress'] },
    { name: '深淵の底',     theme: 'origin',  early: ['copy', 'manyeye'],        late: ['manyeye', 'seraph'],     elite: ['doomknight'],  boss: ['origin'] },
  ];
  // 階層ごとの敵の強さ（上の ENEMIES の数字に掛ける倍率）。難しさはここだけで調整できる。
  EOA.FLOOR_POWER = [
    { hp: 1, attack: 1 }, { hp: 1.15, attack: 1.05 }, { hp: 1.25, attack: 1.1 }, { hp: 2.4, attack: 1.6 }, { hp: 3.8, attack: 1.95 },
    { hp: 5.4, attack: 2.3 }, { hp: 7, attack: 2.55 }, { hp: 8.4, attack: 2.7 }, { hp: 9.2, attack: 2.75 }, { hp: 10.8, attack: 2.95 },
  ];
  {
    const grow = (e, k) => (['attack', 'guard', 'heal', 'power', 'armor', 'thorns', 'regen', 'enrage', 'burst', 'poison', 'eater'].includes(e.kind) ? { ...e, amount: Math.max(1, Math.round(e.amount * (['power', 'enrage', 'eater', 'armor', 'thorns', 'poison'].includes(e.kind) ? 1 + (k - 1) * 0.6 : k))) } : e);
    EOA.FLOORS.forEach((f, i) => {
      const P = EOA.FLOOR_POWER[i];
      for (const id of new Set([...f.early, ...f.late, ...f.elite, ...f.boss])) {
        const e = EOA.ENEMIES[id], up = (list) => list.map((x) => grow(x, P.attack));
        e.floor = i; e.hp = Math.round(e.hp * P.hp); e.moves = e.moves.map(up); e.traits = up(e.traits || []);
        if (e.rage) e.rage = { ...e.rage, moves: e.rage.moves.map(up), traits: up(e.rage.traits || []) };
      }
    });
  }
  // 強敵とボスの印（狩人の牙が使う）
  EOA.FLOORS.forEach((f) => { for (const id of [...f.elite, ...f.boss]) EOA.ENEMIES[id].strong = true; });
  // 後半の敵がもつ特性「封印」。1ターンにこの枚数を使うと、そこから1枚ごとに手札が封じられる。
  EOA.SEAL = { fromFloor: 5, battle: 7, elite: 6, boss: 5 }; // fromFloor は 0 が第1階層
  EOA.FLOORS.slice(EOA.SEAL.fromFloor).forEach((f) => {
    for (const [ids, amount] of [[[...f.early, ...f.late], EOA.SEAL.battle], [f.elite, EOA.SEAL.elite], [f.boss, EOA.SEAL.boss]])
      for (const id of new Set(ids)) EOA.ENEMIES[id].traits.unshift({ kind: 'seal', amount });
  });
  EOA.lateFromRow = 2;

  EOA.ECONOMY = {
    startGold: 0,
    gold: { battle: [18, 26], elite: [40, 50], boss: [70, 80] },
    chestCards: 2, relicPrice: 110,
    rewardCards: 3, rareChance: { battle: 0.2, elite: 0.6, boss: 1 },
    floorHeal: 0.5, // 次の階層へ下りるときの回復
    chestGold: 60,
    shopCards: 4, price: { common: 50, rare: 80 }, removePrice: 50, minDeck: 5,
    restHeal: 0.3, // 最大HPに対する割合
  };

  // ---- レリック（effects の種類と効く場面は js/relics.js の KINDS） ----
  EOA.RELICS = {
    ring:  { name: '古代の指輪',   effects: [{ kind: 'elementDamage', element: 'fire', amount: 2 }] },
    tome:  { name: '魔導書',       effects: [{ kind: 'openingDraw', amount: 2 }] },
    heart: { name: '竜の心臓',     effects: [{ kind: 'maxHp', amount: 12 }] },
    cloak: { name: '盗賊のマント', effects: [{ kind: 'goldPercent', amount: 50 }] },
    eye:   { name: '深淵の眼',     effects: [{ kind: 'foresight', amount: 1 }, { kind: 'openingWeaken', amount: 4 }] },
    core:  { name: '雷の核',       effects: [{ kind: 'threshold', element: 'thunder', amount: 1 }] },
    candle:{ name: '消えない灯',   effects: [{ kind: 'openingEcho', element: 'fire', amount: 2 }] },
    shell: { name: '凍てた甲羅',   effects: [{ kind: 'triggerBlock', element: 'ice', amount: 6 }] },
    chime: { name: '共鳴石',       effects: [{ kind: 'fusionDamage', amount: 5 }] },
    gear:  { name: '古びた歯車',   effects: [{ kind: 'openingEnergy', amount: 1 }] },
    cup:   { name: '血の杯',       effects: [{ kind: 'healOnWin', amount: 4 }] },
    frostRing: { name: '霜の指輪',   effects: [{ kind: 'elementDamage', element: 'ice', amount: 3 }] },
    stormRing: { name: '嵐の指輪',   effects: [{ kind: 'elementDamage', element: 'thunder', amount: 2 }] },
    flameCore: { name: '炎の核',     effects: [{ kind: 'threshold', element: 'fire', amount: 1 }] },
    iceCore:   { name: '氷の核',     effects: [{ kind: 'threshold', element: 'ice', amount: 1 }] },
    battery:   { name: '深淵の炉心', effects: [{ kind: 'maxEnergy', amount: 1 }] },
    quiver:    { name: '予言の羽根', effects: [{ kind: 'turnDraw', amount: 1 }] },
    buckler:   { name: '守りの小盾', effects: [{ kind: 'turnBlock', amount: 5 }] },
    anchor:    { name: '沈んだ錨',   effects: [{ kind: 'openingBlock', amount: 18 }] },
    leech:     { name: '脈打つ種',   effects: [{ kind: 'triggerHeal', amount: 1 }] },
    crown:     { name: '残響の冠',   effects: [{ kind: 'echoPower', amount: 3 }] },
    titan:     { name: '巨人の骨',   effects: [{ kind: 'maxHp', amount: 25 }] },
    whetstone: { name: '黒い砥石',   effects: [{ kind: 'elementDamage', amount: 2 }] },
    mail:      { name: 'トゲの鎧',   effects: [{ kind: 'mail', amount: 6 }] },
    amulet:    { name: '不死のお守り', effects: [{ kind: 'endure', amount: 1 }] },
    // 深淵の記録で解放
    fang:      { name: '狩人の牙',   locked: true, effects: [{ kind: 'hunter', amount: 3 }] },
    key:       { name: '解錠の鍵',   locked: true, effects: [{ kind: 'sealDelay', amount: 2 }] },
    triStar:   { name: '三つ星の杖', locked: true, effects: [{ kind: 'triadDamage', amount: 25 }] },
    badge:     { name: '探索者の印', locked: true, effects: [{ kind: 'questGold', amount: 40 }] },
  };

  // ---- ガチャ ----
  // weight は出やすさ。tier：0 はずれ / 1 普通 / 2 レア / 3 大当たり
  EOA.GACHA = {
    shop: { name: '商人のガチャ', prices: [25, 35, 50], sureAt: 3, prizes: [ // sureAt 回目はレア以上が確定
      { kind: 'gold', amount: 10, weight: 20, tier: 0 },
      { kind: 'hp', amount: 10, weight: 18, tier: 1 },
      { kind: 'card', rarity: 'common', weight: 26, tier: 1 },
      { kind: 'upgrade', amount: 1, weight: 12, tier: 1 },
      { kind: 'card', rarity: 'rare', weight: 16, tier: 2 },
      { kind: 'relic', weight: 8, tier: 3 } ] },
    abyss: { name: '深淵のガチャ', prizes: [
      { kind: 'hp', amount: -10, weight: 28, tier: 0 },
      { kind: 'gold', amount: 70, weight: 22, tier: 1 },
      { kind: 'upgrade', amount: 2, weight: 16, tier: 2 },
      { kind: 'card', rarity: 'rare', weight: 18, tier: 2 },
      { kind: 'relic', weight: 16, tier: 3 } ] },
  };

  // ---- 恒久強化。costs の数が上限の段階になる ----
  EOA.UPGRADES = {
    vitality: { name: '生命力', step: 4,  costs: [8, 14, 22, 32, 44, 58, 74, 92, 112, 134], text: (v) => `最大HP+${v}` },
    explore:  { name: '探索術', step: 15, costs: [8, 16, 28],         text: (v) => `開始時のお金+${v}` },
    magic:    { name: '魔力',   step: 1,  costs: [16, 32, 50, 75, 105],text: (v) => `残響の効果の数字+${v}` },
  };
  EOA.SHARDS = { perStep: 1, perKill: 1, perFloor: 8, clear: 60 };
  // 階層のボスを倒すたびに、その冒険の間だけ強くなる
  EOA.BLESSING = { maxHp: 8, echoBonus: 1 };

  // effects の種類は js/run.js の RUN_EFFECTS。
  EOA.EVENTS = {
    altar: { name: '古い祭壇', text: '血の跡が残る祭壇が、かすかに脈打っている。', options: [
      { label: '血を捧げる', effects: [{ kind: 'hp', amount: -8 }, { kind: 'upgradeRandom' }] },
      { label: '立ち去る', effects: [] } ] },
    traveler: { name: '旅人の荷物', text: '持ち主のいない荷物が、壁ぎわに置かれている。', options: [
      { label: '財布を拾う', effects: [{ kind: 'gold', amount: 30 }] },
      { label: '食料をもらう', effects: [{ kind: 'hp', amount: 12 }] } ] },
    spring: { name: '残響の泉', text: '水面から三つの声が響く。どの声に耳を傾けよう。', options: [
      { label: '炎の声', effects: [{ kind: 'gainElement', element: 'fire' }] },
      { label: '氷の声', effects: [{ kind: 'gainElement', element: 'ice' }] },
      { label: '雷の声', effects: [{ kind: 'gainElement', element: 'thunder' }] } ] },
    machine: { name: '深淵のガチャ', text: '骨でできた機械が口を開けている。血を入れると、何かが転がり出るらしい。', options: [
      { label: '血を入れて回す', effects: [{ kind: 'hp', amount: -5 }, { kind: 'gacha', table: 'abyss' }] },
      { label: '近づかない', effects: [] } ] },
    peddler: { name: '怪しい露店', text: '「一回だけだよ。何が出ても恨みっこなしだ」', options: [
      { label: 'ガチャを回す', effects: [{ kind: 'gold', amount: -20 }, { kind: 'gacha', table: 'shop' }] },
      { label: 'やめておく', effects: [] } ] },
    shadow: { name: '影の取引', text: '影が手を差し出した。「古い技を置いていけ。身軽にしてやろう」', options: [
      { label: '取引する', effects: [{ kind: 'hp', amount: -5 }, { kind: 'removeCard', id: 'strike' }] },
      { label: '断る', effects: [] } ] },
  };
})(typeof window !== 'undefined' ? window : globalThis);
