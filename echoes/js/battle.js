// 戦闘のルール。画面には一切触らない（画面は js/ui.js）。
(function (root) {
  'use strict';
  const EOA = (root.EOA = root.EOA || {});
  const names = (keys) => keys.map((k) => EOA.ELEMENTS[k].name).join('・');

  // カードや残響の効果。「説明文」と「処理」を並べて置き、食い違いを防ぐ。
  const EFFECTS = {
    damage: {
      text: (e) => `${e.amount}ダメージ` + (e.times > 1 ? `×${e.times}` : ''),
      run: (b, e) => { for (let i = 0; i < (e.times || 1) && !b.isOver; i++) b._hurtEnemy(e.amount); },
    },
    block:        { text: (e) => `${e.amount}ブロック`,             run: (b, e) => b._gainBlock(e.amount) },
    draw:         { text: (e) => `${e.amount}枚引く`,               run: (b, e) => b._draw(e.amount) },
    weaken:       { text: (e) => `敵の次の攻撃-${e.amount}`,        run: (b, e) => b._weakenEnemy(e.amount) },
    echo:         { text: (e) => `${names(e.elements)}残響+${e.amount}`, run: (b, e) => { for (const k of e.elements) b._gainEcho(k, e.amount); } },
    boost:        { text: (e) => `一番多い残響+${e.amount}`,        run: (b, e) => b._gainEcho(b.topEcho, e.amount) },
    release:      { text: (e) => `全残響を使い1つ${e.amount}ダメージ`, run: (b, e) => b._release(e.amount) },
    blockPerEcho: { text: (e) => `残響1つに+${e.amount}ブロック`, run: (b, e) => { if (b.echoSum) b._gainBlock(e.amount * b.echoSum); } },
    perTrigger:   { text: (e) => `発動した回数×${e.amount}ダメージ`, run: (b, e) => { if (b.triggers) b._hurtEnemy(e.amount * b.triggers); } },
    energy:       { text: (e) => `エネルギー+${e.amount}`,          run: (b, e) => { b.player.energy += e.amount; b.events.push({ kind: 'energy', amount: e.amount }); } },
    loseHp:       { text: (e) => `HPを${e.amount}失う`,             run: (b, e) => { b.player.hp = Math.max(1, b.player.hp - e.amount); b.events.push({ kind: 'loseHp', amount: e.amount }); } },
    heal:         { text: (e) => `HPを${e.amount}回復`,             run: (b, e) => b._heal(e.amount) },
    perPlay:      { text: (e) => `使用枚数×${e.amount}ダメージ`, run: (b, e) => { if (b.turnPlays) b._hurtEnemy(e.amount * b.turnPlays); } },
    unseal:       { text: () => '封印をすべて解く',                 run: (b) => { b.sealed.clear(); b.turnPlays = 0; b.events.push({ kind: 'unseal' }); } },
    aura:         { text: (e) => `毎ターン${names([e.element])}残響+${e.amount}`, run: (b, e) => { b.auras[e.element] = (b.auras[e.element] || 0) + e.amount; b.events.push({ kind: 'aura', element: e.element }); } },
  };
  EOA.describe = (effects) => effects.map((e) => EFFECTS[e.kind].text(e));
  EOA.describeCard = (card, mods) => [...EOA.describe(EOA.modEffects(card.effects, card.element, false, mods)), ...(card.once && card.type !== 'power' ? ['1戦に1度だけ'] : [])];

  // 敵の行動。1ターンの行動は、これらを並べたもの。
  const MOVES = {
    attack:  { text: (e, b) => `攻撃${b._attackTotal([e], false)}` + (e.times > 1 ? `（${e.times}回）` : ''), run: (b, e) => b._enemyAttack(e) },
    guard:   { text: (e) => `防御${e.amount}`,         run: (b, e) => { b.enemy.block += e.amount; b.events.push({ kind: 'enemyGuard', amount: e.amount }); } },
    power:   { text: (e) => `攻撃力+${e.amount}`,      run: (b, e) => { b.enemy.power += e.amount; b.events.push({ kind: 'enemyPower', amount: e.amount }); } },
    silence: { text: (e) => `残響を各${e.amount}消す`, run: (b, e) => { for (const k in b.echoes) b.echoes[k] = Math.max(0, b.echoes[k] - e.amount); b.events.push({ kind: 'silence', amount: e.amount }); } },
    heal:    { text: (e) => `HP${e.amount}回復`,       run: (b, e) => { const n = Math.min(e.amount, b.enemy.maxHp - b.enemy.hp); b.enemy.hp += n; b.events.push({ kind: 'enemyHeal', amount: n, hp: b.enemy.hp }); } },
    poison:  { text: (e) => `毒${e.amount}`,           run: (b, e) => { b.player.poison += e.amount; b.events.push({ kind: 'poison', amount: e.amount }); } },
    chill:   { text: (e) => `次のターンのエネルギー-${e.amount}`, run: (b, e) => { b.player.energyDown += e.amount; b.events.push({ kind: 'chill', amount: e.amount }); } },
    bind:    { text: (e) => `次のターンの手札-${e.amount}`, run: (b, e) => { b.player.drawDown += e.amount; b.events.push({ kind: 'bind', amount: e.amount }); } },
    charge:  { text: () => '大技の構え',               run: (b) => b.events.push({ kind: 'charge' }) },
  };

  // 敵の特性。いつも効いている性質で、画面では敵のHPの下に出る。
  const TRAITS = {
    armor:    { name: (t) => `硬い殻${t.amount}`,   text: (t) => `1回ごとに受けるダメージを${t.amount}減らす（最低1）` },
    thorns:   { name: (t) => `トゲ${t.amount}`,     text: (t) => `カードの攻撃を1回受けるたびに${t.amount}ダメージを返す（ブロックで防げる）` },
    regen:    { name: (t) => `再生${t.amount}`,     text: (t) => `毎ターンの終わりにHPが${t.amount}回復する` },
    enrage:   { name: (t) => `激昂${t.amount}`,     text: (t) => `毎ターンの終わりに攻撃力が${t.amount}上がる。早めに倒そう` },
    weak:     { name: (t) => `弱点：${names([t.element])}`, text: (t) => `${names([t.element])}カードと${names([t.element])}残響のダメージが1.5倍になる` },
    resist:   { name: (t) => `耐性：${names([t.element])}`, text: (t) => `${names([t.element])}カードと${names([t.element])}残響のダメージが半分になる` },
    evade:    { name: () => '身かわし',             text: () => '毎ターン、最初に受けるダメージを1回だけかわす。弱い攻撃から当てよう' },
    drain:    { name: () => '吸血',                 text: () => '攻撃で減らしたHPの半分だけ回復する。ブロックで防ごう' },
    ghost:    { name: () => '霊体',                 text: (t) => `1回に受けるダメージは最大HPの${t.amount}%まで。手数で攻めよう` },
    fortress: { name: () => '城壁',                 text: () => '防御がターンをまたいでも消えない' },
    eater:    { name: (t) => `残響喰い${t.amount}`, text: (t) => `残響が発動すると攻撃力が${t.amount}上がる（1ターンに属性ごと1回まで）` },
    revive:   { name: () => '不死',                 text: (t) => `倒れても一度だけ、最大HPの${t.amount}%でよみがえる` },
    burst:    { name: (t) => `爆散${t.amount}`,     text: (t) => `倒した瞬間に${t.amount}ダメージを受ける（ブロックで防げる。これで倒れることはない）` },
    seal:     { name: (t) => `封印${t.amount}`,     text: (t) => `1ターンにカードを${t.amount}枚使うと、そこから1枚使うたびに手札の1枚が封印される。封印されたカードはそのターン使えない` },
    treasure: { name: () => '宝持ち',               text: (t) => `倒すと${t.amount}ゴールド多く手に入る` },
  };
  EOA.describeTrait = (t) => ({ name: TRAITS[t.kind].name(t), text: TRAITS[t.kind].text(t) });

  // phase: 'player'（操作できる） → 'enemy'（敵の行動） → 'player' … / 'won' / 'lost'
  class Battle {
    constructor(opts = {}) {
      this.random = opts.random || Math.random;
      this.mods = { relics: opts.relics || [], echoBonus: opts.echoBonus || 0 };
      const def = EOA.ENEMIES[opts.enemy || 'goblin'];
      const moves = def.moves || def.attacks.map((amount) => [{ kind: 'attack', amount }]);
      this.player = { hp: opts.hp || EOA.RULES.playerHp, maxHp: opts.maxHp || EOA.RULES.playerHp, block: 0, energy: 0, maxEnergy: EOA.RULES.energy + EOA.relicTotal(this.mods.relics, 'maxEnergy'), poison: 0, energyDown: 0, drawDown: 0, endured: false };
      this.strong = !!def.strong;
      this.enemy = { name: def.name, hp: def.hp, maxHp: def.hp, block: 0, power: 0, attackDown: 0, moves, step: -1, rage: def.rage || null, angry: false, traits: (def.traits || []).slice(), dodged: false, revived: false };
      this.echoes = Object.fromEntries(Object.keys(EOA.ELEMENTS).map((k) => [k, 0])); // 戦闘ごとに 0 から
      this.auras = {};
      this.triggers = 0;          // この戦闘で残響が発動した回数
      this.turnTriggers = [];     // このターンに発動した属性
      this.turnFusions = [];      // このターンに起きた共鳴
      this.turnPlays = 0;         // このターンに使った枚数
      this.sealed = new Set();    // 封印されて、このターン使えないカードの uid
      this.turn = 0;
      // 依頼と記録のために数えておくもの
      this.stats = { fire: 0, ice: 0, thunder: 0, fusions: 0, seals: 0, lost: 0, maxHit: 0, maxPlays: 0, triad: false };
      this.phase = 'enemy';
      this.events = [];
      // uid は1枚ごとの番号。同じ名前のカードを区別するために使う。
      this.drawPile = this._shuffle((opts.deck || EOA.STARTER_DECK).map((c, i) => (typeof c === 'string' ? { uid: i + 1, id: c, up: false } : { uid: i + 1, id: c.id, up: !!c.up })));
      this.hand = [];
      this.discardPile = [];
      this.usedPile = [];         // 1戦に1度だけのカードの行き先
      this.startPlayerTurn();
      // 戦闘開始時のレリック
      const { relics } = this.mods, total = (kind, el) => EOA.relicTotal(relics, kind, el);
      this.enemy.attackDown += total('openingWeaken');
      this.player.energy += total('openingEnergy');
      if (total('openingBlock')) this._gainBlock(total('openingBlock'));
      for (const k of Object.keys(this.echoes)) if (total('openingEcho', k)) this._gainEcho(k, total('openingEcho', k));
      this._draw(total('openingDraw'));
    }

    get isOver() { return this.phase === 'won' || this.phase === 'lost'; }
    get echoSum() { return Object.values(this.echoes).reduce((a, b) => a + b, 0); }
    // 一番多い残響。同じなら炎→氷→雷の順。
    get topEcho() { return Object.keys(this.echoes).reduce((a, b) => (this.echoes[b] > this.echoes[a] ? b : a)); }
    // 発動に必要な数。レリックで減ることがある。
    threshold(key) { return Math.max(1, EOA.ELEMENTS[key].threshold - EOA.relicTotal(this.mods.relics, 'threshold', key)); }

    // 敵の特性の強さ。なければ 0。
    trait(kind, element) { return this.enemy.traits.filter((t) => t.kind === kind && (!element || t.element === element)).reduce((s, t) => s + (t.amount || 1), 0); }

    // 封印が始まるまでの残り枚数。0なら始まっている。特性がなければ null。
    get sealLeft() { const n = this.trait('seal'); return n ? Math.max(0, n + EOA.relicTotal(this.mods.relics, 'sealDelay') - this.turnPlays) : null; }

    // ---- 敵の予告。実際の行動と同じ計算を使う ----
    get move() { return this.enemy.moves[this.enemy.step % this.enemy.moves.length]; }
    get enemyAttack() { return this._attackTotal(this.move, true); }
    get intent() { return this._intent(this.move, true); }
    // 深淵の眼があるときだけ、次の次の予定。なければ null。
    get later() { return EOA.relicTotal(this.mods.relics, 'foresight') ? this.enemy.moves[(this.enemy.step + 1) % this.enemy.moves.length] : null; }
    get laterAttack() { return this.later && this._attackTotal(this.later, false); }
    get laterText() { return this.later && this.later.map((e) => MOVES[e.kind].text(e, this)).join('・'); }
    // 1ターン分を頭の中で動かして合計する（同じ行動の中の攻撃力アップも数える）
    _attackTotal(move, down) {
      let total = 0, power = this.enemy.power, less = down ? this.enemy.attackDown : 0;
      for (const e of move) {
        if (e.kind === 'power') power += e.amount;
        if (e.kind === 'attack') { total += this._hits(e, power, less).reduce((x, y) => x + y, 0); less = 0; }
      }
      return total;
    }
    _intent(move, down) {
      const atk = move.filter((e) => e.kind === 'attack');
      return { attack: atk.length ? this._attackTotal(move, down) : null, times: atk.reduce((s, e) => s + (e.times || 1), 0), others: move.filter((e) => e.kind !== 'attack').map((e) => MOVES[e.kind].text(e, this)) };
    }
    // 1回ごとのダメージ。攻撃ダウンは先頭の攻撃から順に差し引く。
    _hits(e, power, less) {
      return Array.from({ length: e.times || 1 }, () => { const full = e.amount + power, cut = Math.min(full, less); less -= cut; return full - cut; });
    }

    // 使えない理由を返す。使えるなら null。
    whyCannotPlay(uid) {
      if (this.phase !== 'player') return 'phase';
      const inst = this.hand.find((c) => c.uid === uid);
      if (!inst) return 'notInHand';
      if (this.sealed.has(uid)) return 'sealed';
      const card = EOA.getCard(inst);
      if (card.cost > this.player.energy) return 'energy';
      if (card.effects.some((e) => e.kind === 'loseHp' && e.amount >= this.player.hp)) return 'hp';
      return null;
    }

    playCard(uid) {
      if (this.whyCannotPlay(uid)) return false;
      const inst = this.hand.splice(this.hand.findIndex((c) => c.uid === uid), 1)[0];
      const card = EOA.getCard(inst);
      this.player.energy -= card.cost;
      this._runAll(EOA.modEffects(card.effects, card.element, false, this.mods), card.element, true);
      // 効果のあとで捨て札へ送る（引くカードが自分自身を引かないように）。
      (card.once ? this.usedPile : this.discardPile).push(inst);
      this.turnPlays += 1; this.stats.maxPlays = Math.max(this.stats.maxPlays, this.turnPlays);
      if (this.sealLeft === 0) this._sealCard();
      return true;
    }

    // ターン終了は 3 段階。画面側は間に演出を挟みながら順番に呼ぶ。
    endPlayerTurn() {
      if (this.phase !== 'player') return false;
      this.phase = 'enemy';
      this.discardPile.push(...this.hand);
      this.hand = [];
      this.sealed.clear(); this.turnPlays = 0;
      return true;
    }

    enemyAct() {
      if (this.phase !== 'enemy' || this.acted) return false;
      this.acted = true;
      if (!this.trait('fortress')) this.enemy.block = 0; // 前のターンの防御はここで切れる
      for (const e of this.move) { if (this.isOver) break; MOVES[e.kind].run(this, e); }
      if (!this.isOver) this._enemyTurnEnd();
      return true;
    }

    startPlayerTurn() {
      if (this.phase !== 'enemy' || (this.turn > 0 && !this.acted)) return false;
      this.acted = false;
      this.turn += 1;
      this.phase = 'player';
      this.turnTriggers = []; this.turnFusions = [];
      this.player.block = 0; // ブロックは敵の攻撃を受け終わったここで消える
      this.player.energy = Math.max(0, this.player.maxEnergy - this.player.energyDown); this.player.energyDown = 0;
      this.enemy.dodged = false;
      // 予告を出す前にだけ行動を切り替えるので、出ている予告は必ず守られる。
      const en = this.enemy;
      if (en.rage && !en.angry && en.hp * 2 <= en.maxHp) {
        en.angry = true; en.moves = en.rage.moves; en.step = 0;
        if (en.rage.traits) en.traits.push(...en.rage.traits);
        this.events.push({ kind: 'rage', text: en.rage.text });
      } else en.step += 1;
      this._draw(Math.max(1, EOA.RULES.draw + EOA.relicTotal(this.mods.relics, 'turnDraw') - this.player.drawDown)); this.player.drawDown = 0;
      if (EOA.relicTotal(this.mods.relics, 'turnBlock')) this._gainBlock(EOA.relicTotal(this.mods.relics, 'turnBlock'));
      for (const [k, n] of Object.entries(this.auras)) if (!this.isOver) this._gainEcho(k, n);
      return true;
    }

    // 画面側が演出用の出来事を受け取る。受け取った分は消える。
    takeEvents() { return this.events.splice(0); }

    // element と byCard は、敵の弱点・耐性・トゲの判定に使う。残響が途中で発動しても元に戻す。
    _runAll(effects, element = null, byCard = false) {
      const before = this.source;
      for (const e of effects) { if (this.isOver) break; this.source = { element, byCard }; EFFECTS[e.kind].run(this, e); }
      this.source = before;
    }
    // 敵の特性を通したあとのダメージ
    damageTo(amount, element) {
      if (amount > 0 && this.strong) amount += EOA.relicTotal(this.mods.relics, 'hunter');
      if (element && this.trait('weak', element)) amount = Math.floor(amount * 1.5);
      if (element && this.trait('resist', element)) amount = Math.ceil(amount / 2);
      amount = Math.max(Math.min(1, amount), amount - this.trait('armor'));
      const cap = this.trait('ghost');
      return cap ? Math.min(amount, Math.ceil((this.enemy.maxHp * cap) / 100)) : amount;
    }
    // 敵の番の終わり：毒・再生・激昂
    _enemyTurnEnd() {
      const p = this.player, en = this.enemy;
      if (p.poison) {
        this._loseHp(p.poison); this.events.push({ kind: 'poisonHit', amount: p.poison, hp: p.hp }); p.poison -= 1;
        if (this.isOver) return;
      }
      if (this.trait('regen') && en.hp < en.maxHp) MOVES.heal.run(this, { amount: this.trait('regen') });
      if (this.trait('enrage')) MOVES.power.run(this, { amount: this.trait('enrage') });
    }
    // HPを減らす。0になったら敗北（お守りがあれば1戦に1度だけ耐える）。
    _loseHp(amount) {
      const p = this.player, lost = Math.min(p.hp, amount);
      p.hp -= lost; this.stats.lost += lost;
      if (p.hp > 0) return lost;
      if (EOA.relicTotal(this.mods.relics, 'endure') && !p.endured) { p.endured = true; p.hp = 1; this.events.push({ kind: 'endure' }); } else this.phase = 'lost';
      return lost;
    }
    _hurtEnemy(amount) {
      const en = this.enemy, { element, byCard } = this.source || {};
      if (this.trait('evade') && !en.dodged) { en.dodged = true; this.events.push({ kind: 'dodge' }); return; }
      const mark = element && this.trait('weak', element) ? 'weak' : element && this.trait('resist', element) ? 'resist' : '';
      amount = this.damageTo(amount, element);
      this.stats.maxHit = Math.max(this.stats.maxHit, amount);
      const blocked = Math.min(en.block, amount);
      en.block -= blocked;
      en.hp = Math.max(0, en.hp - (amount - blocked));
      this.events.push({ kind: 'enemyHit', amount: amount - blocked, blocked, hp: en.hp, block: en.block, mark });
      if (en.hp === 0) {
        if (this.trait('revive') && !en.revived) {
          en.revived = true; en.block = 0; en.hp = Math.ceil((en.maxHp * this.trait('revive')) / 100);
          en.traits = en.traits.filter((t) => t.kind !== 'revive');
          this.events.push({ kind: 'revive', hp: en.hp });
        } else {
          this.phase = 'won';
          const boom = this.trait('burst'), p = this.player;
          if (boom) { const cut = Math.min(p.block, boom), lost = Math.min(p.hp - 1, boom - cut); p.block -= cut; p.hp -= lost; this.stats.lost += lost; this.events.push({ kind: 'burst', amount: boom, blocked: cut, lost, hp: p.hp }); }
          return;
        }
      }
      if (byCard && this.trait('thorns')) this._hitPlayer(this.trait('thorns'), true);
    }
    _hitPlayer(amount, thorns = false) {
      const p = this.player, blocked = Math.min(p.block, amount);
      p.block -= blocked;
      const at = this.events.length, lost = this._loseHp(amount - blocked);
      this.events.splice(at, 0, { kind: 'playerHit', amount, blocked, lost, hp: p.hp, thorns }); // 耐えた演出より先に見せる
      return lost;
    }
    _enemyAttack(e) {
      const hits = this._hits(e, this.enemy.power, this.enemy.attackDown), en = this.enemy;
      en.attackDown = 0; // 氷の効果は1回の攻撃行動で消える
      let lost = 0;
      for (const amount of hits) {
        if (this.isOver) break;
        lost += this._hitPlayer(amount);
        const back = EOA.relicTotal(this.mods.relics, 'mail');
        if (back && !this.isOver) this._runAll([{ kind: 'damage', amount: back }]);
      }
      if (lost && this.trait('drain') && !this.isOver && en.hp < en.maxHp) MOVES.heal.run(this, { amount: Math.ceil(lost / 2) });
    }
    _heal(amount) {
      const p = this.player, n = Math.min(amount, p.maxHp - p.hp);
      if (n > 0) { p.hp += n; this.events.push({ kind: 'playerHeal', amount: n }); }
    }
    _gainBlock(amount) {
      this.player.block += amount;
      this.events.push({ kind: 'block', amount });
    }
    _gainEcho(element, amount) {
      // 1ずつ増やし、必要な数に達した瞬間に発動して 0 に戻す。残りはそのあとに加える。
      for (let i = 0; i < amount && !this.isOver; i++) {
        this.echoes[element] += 1;
        this.events.push({ kind: 'echo', element, value: this.echoes[element] });
        if (this.echoes[element] < this.threshold(element)) continue;
        this.echoes[element] = 0; // 先に 0 に戻すので、同じ残響で二重に発動しない
        this.triggers += 1; this.stats[element] += 1;
        this.events.push({ kind: 'trigger', element });
        this._runAll(EOA.modEffects(EOA.ELEMENTS[element].effects, element, true, this.mods), element);
        if (this.isOver) return;
        this._heal(EOA.relicTotal(this.mods.relics, 'triggerHeal'));
        if (this.trait('eater') && !this.turnTriggers.includes(element)) MOVES.power.run(this, { amount: this.trait('eater') });
        const guard = EOA.relicTotal(this.mods.relics, 'triggerBlock', element);
        if (guard && !this.isOver) this._gainBlock(guard);
        this._fuse(element);
      }
    }
    // 共鳴：同じターンに違う属性が発動すると起きる。組み合わせごとに1ターン1回。
    _fuse(element) {
      if (!this.turnTriggers.includes(element)) {
        this.turnTriggers.push(element);
        if (this.turnTriggers.length === 3) {
          this.stats.triad = true;
          const star = EOA.relicTotal(this.mods.relics, 'triadDamage');
          if (star && !this.isOver) { this.events.push({ kind: 'triad' }); this._runAll([{ kind: 'damage', amount: star }]); }
        }
      }
      for (const [key, f] of Object.entries(EOA.FUSIONS)) {
        if (this.isOver || this.turnFusions.includes(key) || !f.pair.includes(element) || !f.pair.every((k) => this.turnTriggers.includes(k))) continue;
        this.turnFusions.push(key); this.stats.fusions += 1;
        this.events.push({ kind: 'fusion', key });
        this._runAll(EOA.modFusion(key, this.mods));
      }
    }
    // 手札の1枚を封じる。今使えるカードから選び、なければほかのカードから選ぶ。
    _sealCard() {
      if (this.isOver) return;
      const open = this.hand.filter((c) => !this.sealed.has(c.uid)), usable = open.filter((c) => !this.whyCannotPlay(c.uid)), from = usable.length ? usable : open;
      if (!from.length) return;
      const { uid } = from[Math.floor(this.random() * from.length)];
      this.sealed.add(uid); this.stats.seals += 1;
      this.events.push({ kind: 'seal', uid });
    }
    _release(amount) {
      const n = this.echoSum;
      for (const k in this.echoes) this.echoes[k] = 0;
      this.events.push({ kind: 'release', amount: n });
      if (n) this._hurtEnemy(n * amount);
    }
    _weakenEnemy(amount) {
      this.enemy.attackDown += amount;
      this.events.push({ kind: 'weaken', amount });
    }
    _draw(n) {
      let drawn = 0;
      for (; drawn < n; drawn++) {
        if (!this.drawPile.length) {
          if (!this.discardPile.length) break;
          this.drawPile = this._shuffle(this.discardPile);
          this.discardPile = [];
          this.events.push({ kind: 'reshuffle' });
        }
        this.hand.push(this.drawPile.pop());
      }
      if (n) this.events.push({ kind: 'draw', amount: drawn });
    }
    _shuffle(list) {
      const a = list.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    }
  }
  EOA.Battle = Battle;
})(typeof window !== 'undefined' ? window : globalThis);
