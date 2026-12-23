// クエスト。QUESTS＝階層ごとの依頼（冒険中）、DEEDS＝深淵の記録（ずっと残る）。
// 数字やごほうびの調整はこのファイルだけで行う。
(function (root) {
  'use strict';
  const EOA = (root.EOA = root.EOA || {});

  // ---- 依頼 ----
  // goal：必要な数。on：出来事ごとに進む数を返す（FAIL なら失敗）。gift：ごほうびの種類（下の GIFTS）。
  // from：出はじめる階層（0 が第1階層）。boss：ボスを倒して達成するもの（最後の階層では出さない）。
  const FAIL = -1, yes = (v) => (v ? 1 : 0);
  const echoes = (key) => ({ text: `${EOA.ELEMENTS[key].name}の残響を4回発動させる`, goal: 4, gift: { kind: 'upgrade', amount: 2 }, on: { win: (d) => d[key] } });
  EOA.QUESTS = {
    fusion:   { name: '響き合う力',   text: '共鳴を4回起こす', goal: 4, gift: { kind: 'card' }, on: { win: (d) => d.fusions } },
    triad:    { name: '三つの声',     text: '1ターンに炎・氷・雷の残響をすべて発動させる', goal: 1, from: 1, gift: { kind: 'relic' }, on: { win: (d) => yes(d.triad) } },
    fireEcho: { name: '炎の研究',     ...echoes('fire') },
    iceEcho:  { name: '氷の研究',     ...echoes('ice') },
    boltEcho: { name: '雷の研究',     ...echoes('thunder') },
    elite:    { name: '強敵狩り',     text: '強敵を1体倒す', goal: 1, gift: { kind: 'card' }, on: { win: (d) => yes(d.type === 'elite') } },
    hunt:     { name: '深淵の掃除',   text: '敵を5体倒す', goal: 5, gift: { kind: 'gold', amount: 60 }, on: { win: () => 1 } },
    quick:    { name: '早業',         text: '3ターン以内に戦闘に勝つ', goal: 1, gift: { kind: 'gold', amount: 50 }, on: { win: (d) => yes(d.turns <= 3) } },
    flawless: { name: '無傷の証',     text: '敵からダメージを受けずに戦闘に勝つ', goal: 1, gift: { kind: 'relic' }, on: { win: (d) => yes(d.lost === 0) } },
    bigHit:   { name: '渾身の一撃',   text: '1回で30以上のダメージを与える', goal: 1, from: 1, gift: { kind: 'upgrade', amount: 2 }, on: { win: (d) => yes(d.maxHit >= 30) } },
    combo:    { name: '目にも止まらぬ', text: '1ターンにカードを6枚使う', goal: 1, gift: { kind: 'upgrade', amount: 2 }, on: { win: (d) => yes(d.maxPlays >= 6) } },
    train:    { name: '修練',         text: '休憩所でカードを鍛える', goal: 1, gift: { kind: 'heal', amount: 25 }, on: { upgrade: () => 1 } },
    shopper:  { name: 'お得意さま',   text: '商人で2回お金を使う', goal: 2, gift: { kind: 'gold', amount: 70 }, on: { spend: () => 1 } },
    curious:  { name: '寄り道',       text: 'イベントを2つ見て回る', goal: 2, gift: { kind: 'heal', amount: 30 }, on: { event: () => 1 } },
    noRest:   { name: '眠らぬ旅人',   text: '休憩所で休まずにボスを倒す', goal: 1, boss: true, gift: { kind: 'relic' }, on: { rest: () => FAIL, win: (d) => yes(d.type === 'boss') } },
    healthy:  { name: '余裕の勝利',   text: 'HPを6割以上残してボスを倒す', goal: 1, boss: true, gift: { kind: 'relic' }, on: { win: (d) => (d.type !== 'boss' ? 0 : d.hp >= 0.6 ? 1 : FAIL) } },
    noSeal:   { name: '縛られぬ者',   text: '封印を1度も受けずにボスを倒す', goal: 1, from: 5, boss: true, gift: { kind: 'relic' }, on: { win: (d) => (d.type !== 'boss' ? 0 : d.seals ? FAIL : 1) } },
  };

  // ごほうび。text：受ける前に見せる文。give：渡して、結果の文を返す。カードとレリックは出す時点で決めておく。
  const GIFTS = {
    gold:    { text: (g) => `${g.amount}ゴールド`, give: (r, g) => { r.s.gold += g.amount; return `${g.amount}ゴールドを手に入れた`; } },
    heal:    { text: (g) => `HP${g.amount}回復`, give: (r, g) => { const n = Math.min(g.amount, r.s.maxHp - r.s.hp); r.s.hp += n; return `HPが${n}回復した`; } },
    card:    { text: (g) => `レアカード「${EOA.CARDS[g.id].name}」`, give: (r, g) => { r._add(g.id); return `「${EOA.CARDS[g.id].name}」をデッキに加えた`; } },
    upgrade: { text: (g) => `ランダムに${g.amount}枚強化`, give: (r, g) => { const names = r._upgradeSome(g.amount); return names.length ? `「${names.join('」「')}」に強化された` : GIFTS.gold.give(r, { amount: 50 }); } },
    relic:   { text: (g) => `レリック「${EOA.RELICS[g.id].name}」`, give: (r, g) => {
      const id = r.s.relics.includes(g.id) ? r._newRelic() : g.id; // もう持っていたら別のものになる
      if (!id) return GIFTS.gold.give(r, { amount: 60 });
      r.addRelic(id); return `レリック「${EOA.RELICS[id].name}」を手に入れた`;
    } },
  };
  EOA.describeGift = (g) => GIFTS[g.kind].text(g);

  EOA.quests = {
    // 階層に入ったときの3つ。マップや報酬の乱数とは別の種を使う。
    offer(r) {
      const s = r.s, rand = EOA.seeded((s.seed ^ 0x51ab17) + s.floor * 104729), last = s.floor === EOA.FLOORS.length - 1;
      const pick = (list) => list.splice(Math.floor(rand() * list.length), 1)[0];
      const pool = Object.keys(EOA.QUESTS).filter((id) => { const q = EOA.QUESTS[id]; return s.floor >= (q.from || 0) && !(last && q.boss); });
      const cards = r._cardIds((c) => c.rarity === 'rare'), relics = r._relicIds();
      const offer = [];
      while (offer.length < 3) {
        const id = pick(pool), q = EOA.QUESTS[id];
        // 似たごほうびばかりにならないよう、同じ種類は2つまで
        if (offer.filter((o) => o.gift.kind === q.gift.kind).length >= 2 && pool.length > 3) continue;
        let gift = { ...q.gift };
        if (gift.kind === 'card') gift.id = pick(cards);
        if (gift.kind === 'relic') { if (relics.length) gift.id = pick(relics); else gift = { kind: 'gold', amount: 60 }; }
        offer.push({ id, gift });
      }
      return { offer };
    },
    // 出来事を伝える。進んだり失敗したり達成したりする。
    step(r, type, data) {
      const q = r.s.quest;
      if (!q || !q.id || q.done || q.failed || !EOA.QUESTS[q.id].on[type]) return;
      const n = EOA.QUESTS[q.id].on[type](data);
      if (n === FAIL) { q.failed = true; return; }
      q.n = Math.min(EOA.QUESTS[q.id].goal, q.n + n);
      if (q.n < EOA.QUESTS[q.id].goal) return;
      q.done = true; q.at = r.s.steps;
      const bonus = EOA.relicTotal(r.s.relics, 'questGold');
      q.note = GIFTS[q.gift.kind].give(r, q.gift);
      if (bonus) q.note += `。${GIFTS.gold.give(r, { amount: bonus })}`;
      r.count({ quests: 1 });
    },
    // 保存データが使えるか
    valid(q) {
      const gift = (g) => g && Object.hasOwn(GIFTS, g.kind) && (g.kind === 'card' ? Object.hasOwn(EOA.CARDS, g.id) : g.kind === 'relic' ? Object.hasOwn(EOA.RELICS, g.id) : Number.isInteger(g.amount));
      const one = (o) => o && Object.hasOwn(EOA.QUESTS, o.id) && gift(o.gift);
      return !!q && typeof q === 'object' && (Array.isArray(q.offer) ? q.offer.length > 0 && q.offer.every(one) : one(q) && Number.isInteger(q.n) && q.n >= 0);
    },
  };

  // ---- 深淵の記録 ----
  // key：数える項目（meta.tally）。goal：必要な数。shards：もらえる欠片。card / relic：次の冒険から出るようになるもの。
  const total = () => Object.values(EOA.ENEMIES).filter((e) => e.floor !== undefined).length;
  EOA.DEEDS = {
    kill20:    { name: '駆け出しの狩人', key: 'kills',    goal: 20,  shards: 10, text: (n) => `敵を${n}体倒す` },
    kill150:   { name: '熟練の狩人',     key: 'kills',    goal: 150, shards: 30, card: 'flurry', text: (n) => `敵を${n}体倒す` },
    kill500:   { name: '深淵の天敵',     key: 'kills',    goal: 500, shards: 60, text: (n) => `敵を${n}体倒す` },
    elite5:    { name: '強敵を求めて',   key: 'elites',   goal: 5,   shards: 15, relic: 'fang', text: (n) => `強敵を${n}体倒す` },
    elite30:   { name: '強敵の好敵手',   key: 'elites',   goal: 30,  shards: 40, text: (n) => `強敵を${n}体倒す` },
    deep4:     { name: '影の向こうへ',   key: 'deepest',  goal: 4,   shards: 15, card: 'iceMirror', text: (n) => `第${n}階層にたどり着く` },
    deep6:     { name: '鎖の森',         key: 'deepest',  goal: 6,   shards: 25, card: 'dispel', text: (n) => `第${n}階層にたどり着く` },
    deep8:     { name: '時の番人へ',     key: 'deepest',  goal: 8,   shards: 40, relic: 'key', text: (n) => `第${n}階層にたどり着く` },
    clear1:    { name: '深淵を制した者', key: 'clears',   goal: 1,   shards: 60, relic: 'triStar', text: () => '第10階層のボスを倒す' },
    clear5:    { name: '深淵の主',       key: 'clears',   goal: 5,   shards: 100, text: (n) => `第10階層のボスを${n}回倒す` },
    trigger50: { name: '残響使い',       key: 'triggers', goal: 50,  shards: 15, card: 'conduct', text: (n) => `残響を${n}回発動させる` },
    fusion25:  { name: '共鳴する魂',     key: 'fusions',  goal: 25,  shards: 20, card: 'jinrai', text: (n) => `共鳴を${n}回起こす` },
    fusion200: { name: '三界の調律師',   key: 'fusions',  goal: 200, shards: 60, text: (n) => `共鳴を${n}回起こす` },
    quest3:    { name: '頼れる探索者',   key: 'quests',   goal: 3,   shards: 15, relic: 'badge', text: (n) => `依頼を${n}回達成する` },
    quest20:   { name: '評判の探索者',   key: 'quests',   goal: 20,  shards: 50, card: 'phoenix', text: (n) => `依頼を${n}回達成する` },
    flawless5: { name: '影も踏ませず',   key: 'flawless', goal: 5,   shards: 25, text: (n) => `ダメージを受けずに${n}回勝つ` },
    hit60:     { name: '一撃必殺',       key: 'maxHit',   goal: 60,  shards: 30, text: (n) => `1回で${n}以上のダメージを与える` },
    relic10:   { name: '収集家',         key: 'relics',   goal: 10,  shards: 30, text: (n) => `1回の冒険でレリックを${n}個集める` },
    gacha10:   { name: '運試し',         key: 'pulls',    goal: 10,  shards: 15, text: (n) => `ガチャを${n}回引く` },
    runs10:    { name: '何度でも',       key: 'runs',     goal: 10,  shards: 20, text: (n) => `${n}回冒険する` },
    seen20:    { name: '魔物の観察',     key: 'seen',     goal: 20,  shards: 15, text: (n) => `${n}種類の敵を倒す` },
    seenAll:   { name: '深淵の図鑑',     key: 'seen',     get goal() { return total(); }, shards: 100, text: (n) => `${n}種類の敵をすべて倒す` },
  };
  const MAX = ['deepest', 'maxHit', 'relics']; // 合計ではなく一番大きい数を残す項目
  EOA.TALLY = ['kills', 'elites', 'triggers', 'fusions', 'quests', 'flawless', 'pulls', ...MAX];

  EOA.deeds = {
    value: (m, key) => (key === 'clears' || key === 'runs' ? m.record[key] : key === 'seen' ? m.seen.length : m.tally[key]),
    // state：'ready'（受け取れる）/ 'going' / 'done'
    state(m, id) { return m.claimed.includes(id) ? 'done' : EOA.deeds.value(m, EOA.DEEDS[id].key) >= EOA.DEEDS[id].goal ? 'ready' : 'going'; },
    ready: (m) => Object.keys(EOA.DEEDS).filter((id) => EOA.deeds.state(m, id) === 'ready').length,
    claim(m, id) {
      if (!Object.hasOwn(EOA.DEEDS, id) || EOA.deeds.state(m, id) !== 'ready') return false;
      m.claimed.push(id); m.shards += EOA.DEEDS[id].shards;
      return true;
    },
    // 解放ずみのカードとレリック
    unlocked: (m) => m.claimed.flatMap((id) => [EOA.DEEDS[id].card, EOA.DEEDS[id].relic]).filter(Boolean),
    // 冒険の中で数えた分を受け取る。冒険と同時に保存するので、二重には数えない。
    sync(m, run) {
      const p = run && run.s.pending;
      if (!p) return;
      for (const k of EOA.TALLY) if (p[k]) m.tally[k] = MAX.includes(k) ? Math.max(m.tally[k], p[k]) : m.tally[k] + p[k];
      for (const id of p.seen || []) if (!m.seen.includes(id)) m.seen.push(id);
      run.s.pending = null;
    },
  };
  EOA.addTally = (p, add) => { for (const [k, v] of Object.entries(add)) p[k] = MAX.includes(k) ? Math.max(p[k] || 0, v) : (p[k] || 0) + v; return p; };
})(typeof window !== 'undefined' ? window : globalThis);
