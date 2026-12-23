// カード1枚の見た目。戦闘・報酬・商人・デッキ一覧で共通に使う。
(function (root) {
  'use strict';
  const EOA = root.EOA;
  // 小さな部品を作る道具。文字は必ず文字として入れる。
  EOA.h = function (tag, props = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k in el) el[k] = v;
      else el.setAttribute(k, v);
    }
    el.append(...kids.filter((x) => x !== null && x !== undefined && x !== false));
    return el;
  };
  const h = EOA.h;

  EOA.cardView = function (inst, onclick, mods) {
    const card = EOA.getCard(inst), lines = EOA.describeCard(card, mods);
    const el = h('button', { type: 'button', class: ['card', card.type, card.element || '', inst.up ? 'up' : ''].filter(Boolean).join(' ') },
      h('span', { class: 'cost' }, String(card.cost)),
      h('strong', {}, card.name),
      EOA.ICONS[inst.id]().canvas(),
      h('span', { class: 'text' }, ...lines.map((t) => h('span', {}, t))),
      h('small', {}, EOA.TYPES[card.type] + (card.element ? `・${card.element === 'multi' ? '複数' : EOA.ELEMENTS[card.element].name}` : '')));
    el.setAttribute('aria-label', `${card.name}、コスト${card.cost}、${lines.join('、')}`);
    if (onclick) el.addEventListener('click', onclick);
    return el;
  };

  // レリックの並び。押すと onclick(id)
  EOA.relicBar = (ids, onclick) => ids.map((id) => h('button', { type: 'button', class: 'relic', title: `${EOA.RELICS[id].name}：${EOA.describeRelic(id)}`, 'aria-label': `${EOA.RELICS[id].name}、${EOA.describeRelic(id)}`, onclick: () => onclick(id) }, EOA.ICONS[id]().canvas()));
})(window);
