// レリックと恒久強化が戦闘・冒険に与える補正。効く場面はすべてここの KINDS で決まる。
(function (root) {
  'use strict';
  const EOA = (root.EOA = root.EOA || {});

  // text：説明文。when：効く場面（実際に total() で読む場所）。
  const KINDS = {
    maxHp:         { when: '手に入れたとき',     text: (e) => `最大HP+${e.amount}` },
    openingDraw:   { when: '戦闘開始時',         text: (e) => `戦闘開始時に追加で${e.amount}枚引く` },
    openingWeaken: { when: '戦闘開始時',         text: (e) => `敵の最初の攻撃-${e.amount}` },
    elementDamage: { when: 'ダメージを与えるとき', text: (e) => (e.element ? `${EOA.ELEMENTS[e.element].name}カードと${EOA.ELEMENTS[e.element].name}残響の` : 'すべての') + `ダメージ+${e.amount}` },
    openingEnergy: { when: '戦闘開始時',         text: (e) => `最初のターンのエネルギー+${e.amount}` },
    openingEcho:   { when: '戦闘開始時',         text: (e) => `戦闘開始時に${EOA.ELEMENTS[e.element].name}残響+${e.amount}` },
    threshold:     { when: '残響がたまったとき', text: (e) => `${EOA.ELEMENTS[e.element].name}残響が${EOA.ELEMENTS[e.element].threshold - e.amount}つで発動` },
    triggerBlock:  { when: '残響の発動時',       text: (e) => `${EOA.ELEMENTS[e.element].name}残響が発動するたび${e.amount}ブロック` },
    fusionDamage:  { when: '共鳴したとき',       text: (e) => `共鳴のたびに${e.amount}ダメージ追加` },
    healOnWin:     { when: '戦闘勝利時',         text: (e) => `戦闘に勝つとHP${e.amount}回復` },
    maxEnergy:     { when: '毎ターン',           text: (e) => `毎ターンのエネルギー+${e.amount}` },
    turnDraw:      { when: '毎ターン',           text: (e) => `毎ターン引くカード+${e.amount}枚` },
    turnBlock:     { when: '毎ターン',           text: (e) => `毎ターンのはじめに${e.amount}ブロック` },
    openingBlock:  { when: '戦闘開始時',         text: (e) => `戦闘開始時に${e.amount}ブロック` },
    triggerHeal:   { when: '残響の発動時',       text: (e) => `残響が発動するたびHP${e.amount}回復` },
    echoPower:     { when: '残響の発動時',       text: (e) => `残響と共鳴の効果の数字+${e.amount}` },
    mail:          { when: '攻撃されたとき',     text: (e) => `攻撃を1回受けるたびに${e.amount}ダメージを返す` },
    endure:        { when: '倒れたとき',         text: () => '1戦に1度だけ、倒れるダメージをHP1で耐える' },
    hunter:        { when: 'ダメージを与えるとき', text: (e) => `強敵とボスへのダメージ+${e.amount}` },
    sealDelay:     { when: 'カードを使ったとき', text: (e) => `封印が始まるのが${e.amount}枚遅くなる` },
    triadDamage:   { when: '残響の発動時',       text: (e) => `1ターンに三属性を発動すると${e.amount}ダメージ（1ターン1回）` },
    questGold:     { when: '依頼を達成したとき', text: (e) => `依頼を達成するたび${e.amount}ゴールド追加` },
    goldPercent:   { when: '戦闘報酬',           text: (e) => `戦闘で得るお金+${e.amount}%` },
    foresight:     { when: '敵の行動予告',       text: () => '敵の2回先の行動まで見える' },
  };
  EOA.RELIC_KINDS = KINDS;
  EOA.describeRelic = (id) => EOA.RELICS[id].effects.map((e) => KINDS[e.kind].text(e)).join('。');

  // 持っているレリックの、ある種類の効果の合計。同じレリックは何個あっても1回だけ数える。
  EOA.relicTotal = (relics, kind, element) => {
    let sum = 0;
    for (const id of new Set(relics)) for (const e of EOA.RELICS[id].effects) if (e.kind === kind && (!e.element || e.element === element)) sum += e.amount;
    return sum;
  };

  // mods = { relics, echoBonus }。カードや残響の効果に補正をかけた写しを返す。
  // 画面の説明文と実際の処理の両方がこれを使うので、数字が食い違わない。
  EOA.NO_MODS = { relics: [], echoBonus: 0 };
  EOA.modEffects = (effects, element, isEcho, mods = EOA.NO_MODS) => effects.map((e) => {
    let plus = isEcho && ['damage', 'weaken', 'block'].includes(e.kind) ? mods.echoBonus + EOA.relicTotal(mods.relics, 'echoPower') : 0;
    if (e.kind === 'damage') plus += EOA.relicTotal(mods.relics, 'elementDamage', element);
    return plus && e.kind !== 'echo' ? { ...e, amount: e.amount + plus } : e;
  });
  EOA.modFusion = (key, mods = EOA.NO_MODS) => {
    const extra = EOA.relicTotal(mods.relics, 'fusionDamage');
    return [...EOA.modEffects(EOA.FUSIONS[key].effects, null, true, mods), ...(extra ? [{ kind: 'damage', amount: extra }] : [])];
  };
  EOA.describeEcho = (key, mods) => EOA.describe(EOA.modEffects(EOA.ELEMENTS[key].effects, key, true, mods));
})(typeof window !== 'undefined' ? window : globalThis);
