// はじめての戦闘での案内。説明する場所を枠で囲み、短い文を1つずつ出す。
(function (root) {
  'use strict';
  const EOA = root.EOA, h = EOA.h;
  const STEPS = [
    ['#hand', 'これが手札', 'カードを押すと使えます。左上の数字は必要なエネルギー。毎ターン5枚配られます。'],
    ['#controls', 'エネルギーは毎ターン3', '使い切ったら「ターン終了」。余ったエネルギーと手札は次のターンに残りません。'],
    ['#intent', '敵の次の行動', '敵が何をするか先に分かります。攻撃が来るなら「ブロック」で防ぎましょう。'],
    ['#echoes', '残響をためよう', '炎・氷・雷のカードで印がたまり、3つになると自動で発動します。押すと効果が見られます。'],
    ['#echoes', '共鳴', '同じターンに2つの属性を発動すると「共鳴」が起きて、さらに強い効果が出ます。'],
    ['#unit-enemy', '敵の特性', '名前の下に「弱点：炎」「トゲ」などの札が出る敵がいます。札を押すと説明が読めます。'],
    [null, 'さあ、深淵へ', '負けても「深淵の欠片」が手に入り、拠点の祭壇で少しずつ強くなれます。'],
  ];
  let box = null;
  function start(done) {
    if (box) return;
    const game = document.getElementById('game');
    let i = 0;
    const ring = h('div', { id: 'guide-ring' });
    const title = h('h2', { id: 'guide-title' }), text = h('p', {}), count = h('small', {});
    const next = h('button', { type: 'button', class: 'main', onclick: () => { i += 1; if (i < STEPS.length) draw(); else end(); } }, '次へ');
    const skip = h('button', { type: 'button', class: 'sub', onclick: () => end() }, 'とばす');
    const panel = h('div', { id: 'guide-panel' }, count, title, text, h('div', { class: 'row' }, skip, next));
    box = h('div', { id: 'guide', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'guide-title' }, ring, panel);
    const key = (ev) => { if (ev.key === 'Escape') end(); };
    function draw() {
      const [target, name, body] = STEPS[i], r = target && document.querySelector(target).getBoundingClientRect();
      count.textContent = `${i + 1}/${STEPS.length}`; title.textContent = name; text.textContent = body;
      next.textContent = i === STEPS.length - 1 ? '戦いを始める' : '次へ'; skip.hidden = i === STEPS.length - 1;
      box.classList.toggle('plain', !r); ring.hidden = !r;
      panel.style.top = panel.style.bottom = panel.style.left = panel.style.width = panel.style.transform = '';
      if (r) {
        Object.assign(ring.style, { left: r.left - 4 + 'px', top: r.top - 4 + 'px', width: r.width + 8 + 'px', height: r.height + 8 + 'px' });
        const below = innerHeight - r.bottom, size = panel.offsetHeight; // 空いている側に出す
        if (Math.max(below, r.top) < size + 20 && r.left > 300) Object.assign(panel.style, { left: '6px', width: Math.min(r.left - 24, 440) + 'px', transform: 'none', top: Math.max(6, (innerHeight - panel.offsetHeight) / 2) + 'px' }); // 上下とも狭ければ左どなり
        else if (below > r.top) panel.style.top = Math.min(r.bottom + 14, innerHeight - size - 6) + 'px'; else panel.style.top = Math.max(6, r.top - 14 - size) + 'px';
      } else panel.style.top = Math.max(6, (innerHeight - panel.offsetHeight) / 2) + 'px';
      next.focus({ preventScroll: true });
    }
    function end() { root.removeEventListener('resize', draw); document.removeEventListener('keydown', key); box.remove(); box = null; game.inert = false; done(); }
    document.body.append(box); game.inert = true;
    root.addEventListener('resize', draw); document.addEventListener('keydown', key);
    draw();
  }
  EOA.tutorial = { start, STEPS };
})(window);
