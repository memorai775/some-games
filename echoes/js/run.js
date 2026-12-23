// 1回の冒険（ラン）の進行。状態 s はそのまま保存できる形。画面には触らない。
(function (root) {
  'use strict';
  const EOA = (root.EOA = root.EOA || {});

  // 冒険中の効果。説明文と処理を並べて置く。run は結果の文を返す。
  const RUN_EFFECTS = {
    hp: {
      text: (e) => (e.amount < 0 ? `HPを${-e.amount}失う` : `HPを${e.amount}回復`),
      can: (r, e) => r.s.hp + e.amount > 0,
      run: (r, e) => { const before = r.s.hp; r.s.hp = Math.min(r.s.maxHp, r.s.hp + e.amount); return e.amount < 0 ? `HPを${before - r.s.hp}失った` : `HPが${r.s.hp - before}回復した`; },
    },
    gold: {
      text: (e) => (e.amount < 0 ? `${-e.amount}ゴールド払う` : `${e.amount}ゴールドを得る`), can: (r, e) => r.s.gold + e.amount >= 0,
      run: (r, e) => { r.s.gold += e.amount; return e.amount < 0 ? `${-e.amount}ゴールド払った` : `${e.amount}ゴールドを得た`; },
    },
    gacha: { text: () => 'ガチャを1回引く', can: () => true, run: (r, e) => { r.s.room.prize = r._pull(EOA.GACHA[e.table].prizes); return r.s.room.prize.text; } },
    upgradeRandom: {
      text: () => 'ランダムなカード1枚を強化', can: (r) => r.s.deck.some((c) => !c.up),
      run: (r) => { const c = r._pick(r.s.deck.filter((x) => !x.up)); const old = EOA.getCard(c).name; c.up = true; return `「${old}」が「${EOA.getCard(c).name}」になった`; },
    },
    gainElement: {
      text: (e) => `${EOA.ELEMENTS[e.element].name}属性のカードを1枚得る`, can: () => true,
      run: (r, e) => { const id = r._pick(r._cardIds((c) => c.element === e.element)); r._add(id); return `「${EOA.CARDS[id].name}」をデッキに加えた`; },
    },
    removeCard: {
      text: (e) => `「${EOA.CARDS[e.id].name}」を1枚取り除く`, can: (r, e) => r.s.deck.length > EOA.ECONOMY.minDeck && r.s.deck.some((c) => c.id === e.id),
      run: (r, e) => { const list = r.s.deck.filter((c) => c.id === e.id); const c = list.find((x) => !x.up) || list[0]; r._removeUid(c.uid); return `「${EOA.getCard(c).name}」を取り除いた`; },
    },
  };
  // ガチャの景品。give は受け取った結果 { icon, text } を返す。
  const PRIZES = {
    gold:    { text: (p) => `${p.amount}ゴールド`, give: (r, p) => { r.s.gold += p.amount; return { icon: 'shop', text: `${p.amount}ゴールドが出た` }; } },
    hp:      { text: (p) => (p.amount < 0 ? `呪い（HP${p.amount}）` : `HP${p.amount}回復`), give: (r, p) => { r.s.hp = Math.max(1, Math.min(r.s.maxHp, r.s.hp + p.amount)); return { icon: p.amount < 0 ? 'elite' : 'heart', text: p.amount < 0 ? `呪いだ！ HPを${-p.amount}失った` : `HPが${p.amount}回復する薬だった` }; } },
    card:    { text: (p) => (p.rarity === 'rare' ? 'レアカード' : '普通のカード'), give: (r, p) => { const id = r._pick(r._cardIds((c) => c.rarity === p.rarity)); r._add(id); return { icon: id, text: `${p.rarity === 'rare' ? 'レア' : ''}カード「${EOA.CARDS[id].name}」がデッキに加わった` }; } },
    upgrade: { text: (p) => `ランダムに${p.amount}枚強化`, give: (r, p) => {
      const names = r._upgradeSome(p.amount);
      return { icon: 'heavyBlow', text: names.length ? `「${names.join('」「')}」に強化された` : '強化できるカードがなかった' };
    } },
    relic:   { text: () => 'レリック', give: (r) => { const id = r._newRelic(); r.addRelic(id); return { icon: id, text: `レリック「${EOA.RELICS[id].name}」が出た！` }; } },
  };
  // 画面に出す確率の一覧。sure：レア以上が確定の回
  EOA.gachaOdds = (prizes, sure) => {
    const list = sure ? prizes.filter((p) => p.tier >= 2) : prizes, sum = list.reduce((s, p) => s + p.weight, 0);
    return list.map((p) => ({ tier: p.tier, text: PRIZES[p.kind].text(p), percent: Math.round((p.weight / sum) * 100) }));
  };
  EOA.describeRun = (effects) => effects.map((e) => RUN_EFFECTS[e.kind].text(e));

  const FIGHTS = ['battle', 'elite', 'boss'];
  const PHASES = ['map', 'battle', 'reward', 'chest', 'shop', 'rest', 'event', 'over', 'clear'];

  // 種（数字）から決まった順の乱数を作る。保存しておけば更新しても結果が変わらない。
  EOA.seeded = (seed) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  class Run {
    static create(seed = Math.floor(Math.random() * 2 ** 31), meta = EOA.meta.clean(null)) {
      const hp = EOA.RULES.playerHp + EOA.meta.value(meta, 'vitality');
      const run = new Run({
        seed, step: 0, floor: 0, steps: 0, map: EOA.generateMap(EOA.seeded(seed)), path: [], phase: 'map', room: null,
        hp, maxHp: hp, gold: EOA.ECONOMY.startGold + EOA.meta.value(meta, 'explore'), echoBonus: EOA.meta.value(meta, 'magic'), relics: [], nextUid: EOA.STARTER_DECK.length + 1, kills: 0,
        deck: EOA.STARTER_DECK.map((id, i) => ({ uid: i + 1, id, up: false })),
        unlocked: EOA.deeds.unlocked(meta), quest: null, pending: null,
      });
      if (meta.record.runs) run.s.quest = EOA.quests.offer(run); // 初めての冒険では、依頼は第2階層から
      run.count({ deepest: 1 });
      return run;
    }
    constructor(state) { this.s = state; }

    // 保存データが使えるか。だめなら理由の文字列。
    static check(s) {
      const int = (v, min, max = 1e9) => Number.isInteger(v) && v >= min && v <= max;
      if (!s || typeof s !== 'object') return '中身がない';
      if (EOA.checkMap(s.map)) return EOA.checkMap(s.map);
      if (!PHASES.includes(s.phase)) return '場面が不正';
      if (!int(s.floor, 0, EOA.FLOORS.length - 1) || !int(s.steps, 0)) return '階層が不正';
      if (![[s.seed, -(2 ** 31), 2 ** 32], [s.step, 0], [s.gold, 0], [s.kills, 0], [s.maxHp, 1], [s.hp, s.phase === 'over' ? 0 : 1, s.maxHp], [s.nextUid, 1]].every((a) => int(...a))) return '数値が不正';
      if (!Array.isArray(s.deck) || !s.deck.length || s.deck.some((c) => !c || !Object.hasOwn(EOA.CARDS, c.id) || !int(c.uid, 1, s.nextUid - 1))) return 'デッキが不正';
      if (new Set(s.deck.map((c) => c.uid)).size !== s.deck.length) return 'デッキが不正';
      if (!int(s.echoBonus, 0, 99) || !Array.isArray(s.relics) || s.relics.some((id) => !Object.hasOwn(EOA.RELICS, id)) || new Set(s.relics).size !== s.relics.length) return 'レリックが不正';
      if (!Array.isArray(s.path) || s.path.some((id, i) => { const n = s.map.nodes.find((x) => x.id === id); return !n || n.row !== i || (i > 0 && !s.map.nodes.find((x) => x.id === s.path[i - 1]).next.includes(id)); })) return '道のりが不正';
      // 依頼と解放は、おかしければその項目だけ捨てて冒険は守る
      if (s.quest && !EOA.quests.valid(s.quest)) s.quest = null;
      s.unlocked = Array.isArray(s.unlocked) ? s.unlocked.filter((id) => Object.hasOwn(EOA.CARDS, id) || Object.hasOwn(EOA.RELICS, id)) : [];
      if (s.pending && typeof s.pending !== 'object') s.pending = null;
      if (s.phase === 'map') return null;
      const r = s.room, card = (id) => Object.hasOwn(EOA.CARDS, id), relic = (id) => id == null || Object.hasOwn(EOA.RELICS, id);
      if (!s.path.length || !r || typeof r !== 'object') return '部屋が不正';
      const ok = {
        battle: () => Object.hasOwn(EOA.ENEMIES, r.enemy) && Number.isInteger(r.seed),
        reward: () => relic(r.relic) && int(r.gold, 0) && Array.isArray(r.cards) && r.cards.every(card),
        chest: () => relic(r.relic) && int(r.gold, 0) && Array.isArray(r.cards) && r.cards.every(card),
        shop: () => (r.relic == null || (relic(r.relic.id) && int(r.relic.price, 0))) && Array.isArray(r.cards) && r.cards.every((c) => c && card(c.id) && int(c.price, 0)),
        event: () => Object.hasOwn(EOA.EVENTS, r.event),
        rest: () => true, over: () => int(r.shards, 0) && Object.hasOwn(EOA.ENEMIES, r.enemy), clear: () => int(r.shards, 0) && Object.hasOwn(EOA.ENEMIES, r.enemy),
      }[s.phase]();
      return ok ? null : '部屋が不正';
    }

    node(id) { return this.s.map.nodes.find((n) => n.id === id); }
    get floor() { return EOA.FLOORS[this.s.floor]; }
    get here() { return this.s.path.length ? this.node(this.s.path[this.s.path.length - 1]) : null; }
    // 今選べるノードの番号
    get available() {
      if (this.s.phase !== 'map') return [];
      return this.here ? this.here.next : this.s.map.nodes.filter((n) => n.row === 0).map((n) => n.id);
    }

    enter(id) {
      if (!this.available.includes(id)) return false;
      const s = this.s, n = this.node(id), E = EOA.ECONOMY;
      s.path.push(id); s.steps += 1;
      if (s.quest && s.quest.offer) s.quest = null; // 選ばずに進んだら、受けなかったことにする
      if (FIGHTS.includes(n.type)) {
        const F = this.floor, pool = n.type === 'battle' ? (n.row >= EOA.lateFromRow ? F.late : F.early) : F[n.type];
        s.phase = 'battle';
        s.room = { enemy: this._pick(pool), seed: Math.floor(this._rand() * 2 ** 31) };
      } else {
        s.phase = n.type;
        if (n.type === 'chest') s.room = { relic: this._newRelic(), cards: this._cards(E.chestCards, 1), gold: E.chestGold };
        if (n.type === 'shop') s.room = { cards: this._cards(E.shopCards, 0.35).map((c) => ({ id: c, price: E.price[EOA.CARDS[c].rarity], sold: false })), relic: this._shopRelic(), removed: false };
        if (n.type === 'event') s.room = { event: this._pick(Object.keys(EOA.EVENTS)), result: null };
        if (n.type === 'rest') s.room = {};
      }
      return true;
    }

    // 戦闘に渡す設定
    battleOptions() {
      const s = this.s;
      return { enemy: s.room.enemy, deck: s.deck, hp: s.hp, maxHp: s.maxHp, relics: [...s.relics], echoBonus: s.echoBonus, random: EOA.seeded(s.room.seed) };
    }

    // stats：戦闘中に数えたもの（Battle の stats と turn）
    finishBattle(won, hp, stats = {}) {
      const s = this.s, type = this.here && this.here.type;
      if (s.phase !== 'battle') return false;
      const enemy = s.room.enemy;
      s.hp = won ? hp : 0;
      if (!won) { s.phase = 'over'; s.room = { enemy, shards: EOA.meta.shardsFor(s) }; return true; }
      s.kills += 1;
      const d = { fire: 0, ice: 0, thunder: 0, fusions: 0, seals: 0, lost: 1, maxHit: 0, maxPlays: 0, turns: 99, triad: false, ...stats, type, hp: s.hp / s.maxHp };
      this.count({ kills: 1, elites: type === 'elite' ? 1 : 0, triggers: d.fire + d.ice + d.thunder, fusions: d.fusions, flawless: d.lost === 0 ? 1 : 0, maxHit: d.maxHit }, enemy);
      s.hp = Math.min(s.maxHp, s.hp + EOA.relicTotal(s.relics, 'healOnWin'));
      const last = s.floor === EOA.FLOORS.length - 1;
      if (type === 'boss' && last) { EOA.quests.step(this, 'win', d); s.phase = 'clear'; s.room = { enemy, shards: EOA.meta.shardsFor(s) }; return true; }
      const [min, max] = EOA.ECONOMY.gold[type], base = min + Math.floor(this._rand() * (max - min + 1));
      const relic = type !== 'battle' ? this._newRelic() : null; // 強敵とボスは必ずレリックを落とす
      const extra = (EOA.ENEMIES[enemy].traits || []).filter((t) => t.kind === 'treasure').reduce((n, t) => n + t.amount, 0) + (type !== 'battle' && !relic ? 60 : 0); // 宝持ちの敵・全レリックを集めた後
      const gold = extra + Math.floor((base * (100 + EOA.relicTotal(s.relics, 'goldPercent'))) / 100);
      if (relic) this.addRelic(relic);
      s.gold += gold; // お金はここで1度だけ入る
      s.phase = 'reward';
      s.room = { gold, relic, cards: this._cards(EOA.ECONOMY.rewardCards, EOA.ECONOMY.rareChance[type]) };
      EOA.quests.step(this, 'win', d);
      return true;
    }

    // i：選んだカードの番号。null なら受け取らない。
    takeReward(i) {
      if (this.s.phase !== 'reward' || (i !== null && !this.s.room.cards[i])) return false;
      if (i !== null) this._add(this.s.room.cards[i]);
      return this._leave();
    }
    // i：カードの番号、'gold'、'relic' のどれか
    takeChest(i) {
      if (this.s.phase !== 'chest' || (i === 'relic' ? !this.s.room.relic : i !== 'gold' && !this.s.room.cards[i])) return false;
      if (i === 'gold') this.s.gold += this.s.room.gold;
      else if (i === 'relic') this.addRelic(this.s.room.relic);
      else this._add(this.s.room.cards[i]);
      return this._leave();
    }
    buy(i) {
      const item = this.s.phase === 'shop' && this.s.room.cards[i];
      if (!item || item.sold || item.price > this.s.gold) return false;
      this.s.gold -= item.price; item.sold = true; this._add(item.id); EOA.quests.step(this, 'spend');
      return true;
    }
    buyRelic() {
      const item = this.s.phase === 'shop' && this.s.room.relic;
      if (!item || item.sold || item.price > this.s.gold || !this.addRelic(item.id)) return false;
      this.s.gold -= item.price; item.sold = true; EOA.quests.step(this, 'spend');
      return true;
    }
    // 商人のガチャ。次の値段。引ききったら null。
    get pulls() { return (this.s.phase === 'shop' && this.s.room.pulls) || 0; }
    get pullPrice() { return this.s.phase === 'shop' ? EOA.GACHA.shop.prices[this.pulls] ?? null : null; }
    get pullSure() { return this.pulls + 1 >= EOA.GACHA.shop.sureAt; }
    pull() {
      const price = this.pullPrice;
      if (price === null || price > this.s.gold) return false;
      const sure = this.pullSure;
      this.s.gold -= price; this.s.room.pulls = this.pulls + 1;
      this.s.room.prize = this._pull(EOA.GACHA.shop.prizes, sure); EOA.quests.step(this, 'spend');
      return true;
    }
    _pull(prizes, sure = false) {
      let list = sure ? prizes.filter((p) => p.tier >= 2) : prizes;
      this.count({ pulls: 1 });
      if (!this._relicIds().length) list = list.filter((p) => p.kind !== 'relic');
      let n = this._rand() * list.reduce((s, p) => s + p.weight, 0);
      const p = list.find((q) => (n -= q.weight) < 0) || list[0];
      return { tier: p.tier, ...PRIZES[p.kind].give(this, p) };
    }
    // 持っているものは増えない。手に入れた瞬間の効果もここで1回だけ。
    addRelic(id) {
      const s = this.s;
      if (s.relics.includes(id)) return false;
      s.relics.push(id);
      const hp = EOA.relicTotal([id], 'maxHp');
      s.maxHp += hp; s.hp += hp;
      this.count({ relics: s.relics.length });
      return true;
    }
    get mods() { return { relics: this.s.relics, echoBonus: this.s.echoBonus }; }
    get canRemove() {
      const E = EOA.ECONOMY;
      return this.s.phase === 'shop' && !this.s.room.removed && this.s.gold >= E.removePrice && this.s.deck.length > E.minDeck;
    }
    removeCard(uid) {
      if (!this.canRemove || !this._removeUid(uid)) return false;
      this.s.gold -= EOA.ECONOMY.removePrice; this.s.room.removed = true; EOA.quests.step(this, 'spend');
      return true;
    }
    get restAmount() { return Math.min(this.s.maxHp - this.s.hp, Math.floor(this.s.maxHp * EOA.ECONOMY.restHeal)); }
    rest() {
      if (this.s.phase !== 'rest') return false;
      this.s.hp += this.restAmount; EOA.quests.step(this, 'rest');
      return this._leave();
    }
    upgrade(uid) {
      const c = this.s.deck.find((x) => x.uid === uid);
      if (this.s.phase !== 'rest' || !c || c.up) return false;
      c.up = true; EOA.quests.step(this, 'upgrade');
      return this._leave();
    }
    canChoose(i) {
      const o = this.s.phase === 'event' && this.s.room.result === null && EOA.EVENTS[this.s.room.event].options[i];
      return !!o && o.effects.every((e) => RUN_EFFECTS[e.kind].can(this, e));
    }
    choose(i) {
      if (!this.canChoose(i)) return false;
      const done = EOA.EVENTS[this.s.room.event].options[i].effects.map((e) => RUN_EFFECTS[e.kind].run(this, e));
      this.s.room.result = done.length ? done : ['何も起こらなかった'];
      EOA.quests.step(this, 'event');
      return true;
    }
    leave() {
      if (this.s.phase === 'shop' || (this.s.phase === 'event' && this.s.room.result)) return this._leave();
      return false;
    }

    // まだ持っていないレリックを1つ。全部持っていたら null。
    _newRelic() {
      const list = this._relicIds();
      return list.length ? this._pick(list) : null;
    }
    // 今の冒険で出てよいカードとレリック（解放していないものは出ない）
    _cardIds(ok) { return Object.keys(EOA.CARDS).filter((id) => ok(EOA.CARDS[id]) && this._open(EOA.CARDS[id], id)); }
    _relicIds() { return Object.keys(EOA.RELICS).filter((id) => !this.s.relics.includes(id) && this._open(EOA.RELICS[id], id)); }
    _open(item, id) { return !item.locked || (this.s.unlocked || []).includes(id); }
    // ランダムに n 枚強化し、強化後の名前を返す
    _upgradeSome(n) {
      const names = [];
      for (let i = 0; i < n; i++) { const list = this.s.deck.filter((c) => !c.up); if (!list.length) break; const c = this._pick(list); c.up = true; names.push(EOA.getCard(c).name); }
      return names;
    }
    // 依頼を選ぶ。null なら受けない。
    chooseQuest(i) {
      const q = this.s.quest;
      if (this.s.phase !== 'map' || !q || !q.offer || (i !== null && !q.offer[i])) return false;
      this.s.quest = i === null ? null : { ...q.offer[i], n: 0, done: false, failed: false };
      return true;
    }
    // 深淵の記録のために数える。欠片などと一緒に保存するとき meta へ移る（EOA.deeds.sync）。
    count(add, enemy) {
      const p = (this.s.pending = this.s.pending || {});
      EOA.addTally(p, add);
      if (enemy) p.seen = [...new Set([...(p.seen || []), enemy])];
    }
    _shopRelic() { const id = this._newRelic(); return id && { id, price: EOA.ECONOMY.relicPrice, sold: false }; }
    _leave() {
      const s = this.s, down = this.here.type === 'boss';
      s.phase = 'map'; s.room = null;
      if (down) { // 次の階層へ
        s.floor += 1; s.path = [];
        s.maxHp += EOA.BLESSING.maxHp; s.hp += EOA.BLESSING.maxHp; s.echoBonus = Math.min(99, s.echoBonus + EOA.BLESSING.echoBonus);
        s.hp += this.floorHeal;
        s.map = EOA.generateMap(EOA.seeded(s.seed + s.floor * 7919));
        s.quest = EOA.quests.offer(this); this.count({ deepest: s.floor + 1 });
      }
      return true;
    }
    get floorHeal() { return Math.min(this.s.maxHp - this.s.hp, Math.floor(this.s.maxHp * EOA.ECONOMY.floorHeal)); }
    _add(id) { this.s.deck.push({ uid: this.s.nextUid++, id, up: false }); }
    _removeUid(uid) {
      const i = this.s.deck.findIndex((c) => c.uid === uid);
      if (i < 0) return false;
      this.s.deck.splice(i, 1);
      return true;
    }
    _rand() { return EOA.seeded(this.s.seed ^ Math.imul(++this.s.step, 0x9e3779b1))(); }
    _pick(list) { return list[Math.floor(this._rand() * list.length)]; }
    // 重複なしで n 枚。rare は 0〜1 の確率。
    _cards(n, rare) {
      const out = [], pool = (r) => this._cardIds((c) => c.rarity === r).filter((id) => !out.includes(id));
      while (out.length < n) {
        const want = this._rand() < rare ? 'rare' : 'common', list = pool(want);
        out.push(this._pick(list.length ? list : pool(want === 'rare' ? 'common' : 'rare')));
      }
      return out;
    }
  }
  EOA.Run = Run;
})(typeof window !== 'undefined' ? window : globalThis);
