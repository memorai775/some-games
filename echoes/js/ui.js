// 画面の表示と操作。状態は Battle が持ち、ここでは見せるだけ。
(function (root) {
  'use strict';
  const EOA = root.EOA;
  const $ = (id) => document.getElementById(id);
  const wait = (ms) => new Promise((r) => setTimeout(r, EOA.battleUI.fast ? ms * 0.45 : ms));
  const scene = EOA.createScene($('scene'));
  const COLORS = { fire: '#ff8a4a', ice: '#8fe3ff', thunder: '#ffe066' };
  let battle = null;
  let options = null;
  let busy = false; // 演出中は true。二重クリックや演出中のターン終了を防ぐ。

  function cardButton(inst) {
    const el = EOA.cardView(inst, null, battle.mods);
    el.dataset.uid = inst.uid;
    el.setAttribute('aria-disabled', String(!!battle.whyCannotPlay(inst.uid)));
    if (battle.sealed.has(inst.uid)) { el.classList.add('sealed'); el.setAttribute('aria-label', `封印中。${el.getAttribute('aria-label')}`); }
    return el;
  }

  function renderEcho(key, value) {
    $('echo-' + key).querySelectorAll('i').forEach((e, i) => e.classList.toggle('on', i < value));
    $('echo-' + key).setAttribute('aria-label', `${EOA.ELEMENTS[key].name}残響 ${value}／${battle.threshold(key)}`);
  }
  function buildPips() {
    for (const key of Object.keys(EOA.ELEMENTS)) {
      const b = $('echo-' + key); b.querySelectorAll('i').forEach((e) => e.remove());
      for (let i = 0; i < battle.threshold(key); i++) b.append(document.createElement('i'));
    }
  }
  const renderEnemyBlock = (n) => { $('enemy-block').hidden = !n; $('enemy-block').querySelector('b').textContent = n; };
  function renderEnemyHp(hp) {
    $('enemy-hp').textContent = `${hp} / ${battle.enemy.maxHp}`;
    $('enemy-bar').style.width = (hp / battle.enemy.maxHp) * 100 + '%';
  }

  // 敵HPと残響は、発動の演出に合わせて showEvents が順番に更新し、最後にここで正しい値にそろえる。
  function renderStepped() {
    renderEnemyHp(battle.enemy.hp);
    for (const k of Object.keys(battle.echoes)) renderEcho(k, battle.echoes[k]);
    renderEnemyBlock(battle.enemy.block);
    const it = battle.intent;
    $('intent-attack').hidden = it.attack === null;
    $('intent-value').textContent = it.attack + (it.times > 1 ? `（${it.times}回）` : '');
    $('intent-down').hidden = !battle.enemy.attackDown || it.attack === null;
    $('intent-down').textContent = `(-${battle.enemy.attackDown})`;
    $('intent-other').textContent = it.others.join('・');
    $('intent-other').hidden = !it.others.length;
    $('intent-later').hidden = battle.laterText === null;
    $('intent-later').textContent = `その次 ${battle.laterText}`;
    $('auras').replaceChildren(...Object.entries(battle.auras).map(([k, n]) => EOA.h('span', { class: k }, EOA.h('i', {}, '毎ターン'), `${EOA.ELEMENTS[k].name}+${n}`)));
    $('intent').hidden = battle.isOver;
    drawTraits(); drawStates();
  }

  // 小さい画面で文字がはみ出すカードだけ、入る大きさまで字を縮める
  function fitCards() {
    for (const e of $('hand').querySelectorAll('.text,strong')) {
      e.style.fontSize = e.style.lineHeight = '';
      let size = parseFloat(getComputedStyle(e).fontSize);
      while (size > 9 && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1)) { size -= 0.5; e.style.fontSize = size + 'px'; e.style.lineHeight = '1.12'; }
    }
  }

  // 封印の札。あと何枚で始まるかを、使うたびに書きかえる。
  function sealChip() {
    const n = battle.sealLeft;
    return EOA.h('span', { class: 'seal' + (n === 0 ? ' on' : n <= 2 ? ' near' : '') }, n ? `封印あと${n}` : '封印中');
  }
  // 敵の特性の札。押すと説明の一覧を開く。
  function drawTraits() {
    const { traits, power } = battle.enemy, chips = traits.map((t) => t.kind === 'seal' ? sealChip() : EOA.h('span', { class: ['weak', 'treasure'].includes(t.kind) ? 'good' : '' }, EOA.describeTrait(t).name));
    if (power) chips.unshift(EOA.h('span', { class: 'up' }, `攻撃力+${power}`));
    $('traits').hidden = !chips.length;
    $('traits').replaceChildren(...chips);
    $('traits').setAttribute('aria-label', `敵の特性：${chips.map((c) => c.textContent).join('、')}。押すと説明`);
  }
  // 自分にかかっている悪い効果
  function drawStates() {
    const p = battle.player, list = [];
    if (p.poison) list.push(`毒${p.poison}`);
    if (p.energyDown) list.push(`次のエネルギー-${p.energyDown}`);
    if (p.drawDown) list.push(`次の手札-${p.drawDown}`);
    $('player-states').replaceChildren(...list.map((t) => EOA.h('span', {}, t)));
  }
  // 説明の一覧を戦場の上に開く。もう一度押すと閉じる。
  function openInfo(title, list) {
    const box = $('trait-info');
    if (!box.hidden && box.firstChild.textContent === title) { box.hidden = true; return; }
    box.replaceChildren(EOA.h('b', {}, title), ...list.map(([name, text]) => EOA.h('span', {}, EOA.h('i', {}, name), text)), EOA.h('small', {}, '押すと閉じる'));
    box.hidden = false; box.scrollTop = 0;
  }
  const openTraits = () => openInfo(`${battle.enemy.name}の特性`, [
    ...(battle.enemy.power ? [[`攻撃力+${battle.enemy.power}`, '攻撃1回ごとのダメージが増えている（予告の数字に入っている）']] : []),
    ...battle.enemy.traits.map((t) => { const d = EOA.describeTrait(t); return [d.name, d.text]; }),
  ]);

  function render() {
    const { player: p, enemy: e } = battle;
    $('turn').textContent = battle.turn;
    $('player-hp').textContent = `${p.hp} / ${p.maxHp}`;
    $('player-bar').style.width = (p.hp / p.maxHp) * 100 + '%';
    $('player-block').hidden = p.block === 0;
    $('player-block').querySelector('b').textContent = p.block;
    $('enemy-name').textContent = e.name;
    $('energy-value').textContent = `${p.energy} / ${p.maxEnergy}`;
    $('count-draw').textContent = battle.drawPile.length;
    $('count-hand').textContent = battle.hand.length;
    $('count-discard').textContent = battle.discardPile.length;
    refreshEnd();
    $('hand').classList.toggle('many', battle.hand.length > 6);
    $('hand').replaceChildren(...battle.hand.map(cardButton));
    fitCards();
  }

  const refreshEnd = () => { $('end-turn').disabled = busy || battle.phase !== 'player'; $('menu').disabled = busy; };
  // 戦闘中の出来事。画面には出さず、読み上げソフトにだけ伝える
  const say = (text) => { $('message').textContent = text; };

  function float(who, text, color, delay = 0, big = false) {
    setTimeout(() => {
      const s = document.createElement('span');
      s.textContent = text; s.className = big ? 'big' : ''; s.style.color = color; s.style.left = who === 'player' ? 'var(--px)' : 'var(--ex)';
      $('floats').append(s);
      setTimeout(() => s.remove(), 900);
    }, delay);
  }

  function banner(text, color) {
    const s = document.createElement('span');
    s.className = 'banner'; s.textContent = text; s.style.color = color;
    $('floats').append(s); setTimeout(() => s.remove(), 1100);
  }

  // 起きたことを順番に見せる。残響が発動したときだけ間を置く。
  const sfx = (key, arg) => EOA.sound.play(key, arg);
  // 大きな一撃で画面を揺らす（動きを減らす設定の人には CSS 側で止める）
  function shake() { const st = $('stage'); st.classList.remove('shake'); void st.offsetWidth; st.classList.add('shake'); }
  const SOUND_OF = { block: 'guard', energy: 'good', aura: 'power', loseHp: 'hurt', enemyGuard: 'guard', enemyPower: 'power', enemyHeal: 'good', silence: 'dark', charge: 'charge', rage: 'rage', release: 'fusion', poison: 'poison', poisonHit: 'poison', chill: 'ice', bind: 'dark', dodge: 'dodge', revive: 'revive', burst: 'bigHit', endure: 'revive', playerHeal: 'good' };

  // 起きたことを順に見せる。何か起きていれば true を返す。
  async function showEvents() {
    const notes = [], events = battle.takeEvents();
    let triggered = false, hits = 0, struck = 0;
    for (const ev of events) {
      if (SOUND_OF[ev.kind]) sfx(SOUND_OF[ev.kind]);
      if (ev.kind === 'trigger') {
        triggered = true; hits = 0;
        const el = EOA.ELEMENTS[ev.element], gauge = $('echo-' + ev.element);
        await wait(350);
        gauge.classList.add('burst'); banner(`${el.name}の残響！`, COLORS[ev.element]); scene.burst(ev.element); sfx(ev.element);
        await wait(450);
        gauge.classList.remove('burst'); renderEcho(ev.element, 0);
        notes.push(`${el.name}の残響が発動（${EOA.describeEcho(ev.element, battle.mods).join('、')}）`);
      }
      if (ev.kind === 'fusion') {
        triggered = true; hits = 0;
        const f = EOA.FUSIONS[ev.key];
        await wait(250);
        banner(`共鳴・${f.name}！`, '#ffffff'); scene.burst('fusion', f.pair.map((k) => COLORS[k])); sfx('fusion'); shake();
        await wait(550);
        notes.push(`共鳴「${f.name}」（${EOA.describe(EOA.modFusion(ev.key, battle.mods)).join('、')}）`);
      }
      if (ev.kind === 'triad') { triggered = true; await wait(250); banner('三つ星！', '#ffffff'); scene.burst('fusion', Object.values(COLORS)); sfx('fusion'); await wait(450); notes.push('三つ星の杖が輝いた'); }
      if (ev.kind === 'unseal') { banner('封印を解いた！', '#ffe066'); sfx('good'); notes.push('封印をすべて解いた'); }
      if (ev.kind === 'weaken') float('enemy', `攻撃-${ev.amount}`, COLORS.ice);
      if (ev.kind === 'release') { for (const k of Object.keys(battle.echoes)) renderEcho(k, 0); notes.push(ev.amount ? `残響を${ev.amount}つ解き放った` : '使える残響がなかった'); }
      if (ev.kind === 'energy') { float('player', `エネルギー+${ev.amount}`, '#79c4ff'); notes.push(`エネルギー+${ev.amount}`); }
      if (ev.kind === 'loseHp') { float('player', `-${ev.amount}`, '#ff8fa2'); notes.push(`HPを${ev.amount}失った`); }
      if (ev.kind === 'aura') notes.push(`これから毎ターン${EOA.ELEMENTS[ev.element].name}残響が増える`);
      if (ev.kind === 'enemyGuard') { renderEnemyBlock(ev.amount); float('enemy', `防御 ${ev.amount}`, '#79c4ff'); notes.push(`${battle.enemy.name}は身を守っている`); await wait(250); }
      if (ev.kind === 'enemyPower') { float('enemy', `攻撃力+${ev.amount}`, '#ff8fa2'); notes.push(`${battle.enemy.name}の攻撃力が${ev.amount}上がった`); await wait(250); }
      if (ev.kind === 'enemyHeal') { renderEnemyHp(ev.hp); float('enemy', `+${ev.amount}`, '#9be37a'); notes.push(`${battle.enemy.name}はHPを${ev.amount}回復した`); await wait(250); }
      if (ev.kind === 'silence') { float('player', '残響が乱れた', '#c49bff'); notes.push(`残響を各${ev.amount}消された`); for (const k of Object.keys(battle.echoes)) renderEcho(k, battle.echoes[k]); await wait(300); }
      if (ev.kind === 'charge') { banner('大技の構え…', '#ff8fa2'); notes.push(`${battle.enemy.name}は力をためている。次に大技が来る！`); await wait(300); }
      if (ev.kind === 'poison') { float('player', `毒 +${ev.amount}`, '#c8ff6a'); scene.burst('poison', null, 'player'); notes.push(`毒を${ev.amount}受けた`); await wait(300); }
      if (ev.kind === 'chill') { float('player', '凍える', COLORS.ice); notes.push(`次のターンのエネルギーが${ev.amount}減る`); await wait(300); }
      if (ev.kind === 'bind') { float('player', 'からみつく', '#c49bff'); notes.push(`次のターンの手札が${ev.amount}枚減る`); await wait(300); }
      if (ev.kind === 'poisonHit') { await wait(300); scene.burst('poison', null, 'player'); scene.hit('player'); float('player', `毒 -${ev.amount}`, '#c8ff6a'); notes.push(`毒で${ev.amount}ダメージ`); await wait(250); }
      if (ev.kind === 'dodge') { if (!triggered) scene.lunge('player'); scene.dodge('enemy'); float('enemy', 'かわした', '#ffffff'); notes.push(`${battle.enemy.name}は攻撃をかわした`); await wait(250); }
      if (ev.kind === 'revive') { triggered = true; await wait(500); banner('よみがえった！', '#a0ffc0'); scene.burst('light'); renderEnemyHp(ev.hp); notes.push(`${battle.enemy.name}は倒れても立ち上がった`); await wait(700); }
      if (ev.kind === 'burst') { await wait(300); scene.burst('dark'); shake(); if (ev.lost) { scene.hit('player'); float('player', `-${ev.lost}`, '#ff8fa2', 0, true); } if (ev.blocked) float('player', `防御 ${ev.blocked}`, '#79c4ff', ev.lost ? 250 : 0); notes.push(`${battle.enemy.name}が爆散し、${ev.amount}ダメージ`); await wait(350); }
      if (ev.kind === 'endure') { banner('踏みとどまった！', '#ffe066'); notes.push('お守りが砕け、HP1で踏みとどまった'); await wait(500); }
      if (ev.kind === 'playerHeal') { float('player', `+${ev.amount}`, '#9be37a', 200); notes.push(`HPを${ev.amount}回復`); }
      if (ev.kind === 'rage') { triggered = true; banner('覚醒', '#ff5a6e'); scene.rage(); shake(); scene.hit('enemy'); notes.push(ev.text); await wait(900); }
      if (ev.kind === 'enemyHit') {
        if (hits++) await wait(180);
        if (!triggered) { scene.lunge('player'); notes.push(`${battle.enemy.name}に${ev.amount}ダメージ`); }
        if (ev.blocked) { renderEnemyBlock(ev.block); float('enemy', `防がれた ${ev.blocked}`, '#79c4ff', ev.amount ? 200 : 0); }
        renderEnemyHp(ev.hp);
        if (ev.mark && ev.amount) float('enemy', ev.mark === 'weak' ? '弱点！' : '耐性', ev.mark === 'weak' ? '#ffe066' : '#9fb4d8', 150);
        if (ev.amount) { const big = ev.amount >= 15; scene.hit('enemy'); float('enemy', `-${ev.amount}`, '#ffd97c', 0, big); sfx(big ? 'bigHit' : 'hit'); if (big) shake(); }
      }
      if (ev.kind === 'playerHit') {
        if (struck++) await wait(260);
        if (!ev.thorns) scene.lunge('enemy');
        if (ev.lost) { const big = ev.lost >= 12; scene.hit('player'); float('player', `-${ev.lost}`, '#ff8fa2', 0, big); sfx(big ? 'bigHit' : 'hurt'); if (big) shake(); } else sfx('guard');
        if (ev.blocked) float('player', `防御 ${ev.blocked}`, '#79c4ff', ev.lost ? 250 : 0);
        notes.push((ev.thorns ? `トゲで${ev.amount}ダメージ` : `${battle.enemy.name}の攻撃${ev.amount}`) + (ev.blocked ? `（${ev.blocked}防いだ）` : ''));
      }
      if (ev.kind === 'block') { float('player', `ブロック+${ev.amount}`, '#79c4ff'); notes.push(`ブロックを${ev.amount}獲得`); }
      if (ev.kind === 'echo') { renderEcho(ev.element, ev.value); sfx('echo', ev.value); await wait(120); }
      if (ev.kind === 'reshuffle') notes.push('捨て札を山札に戻した');
      if (ev.kind === 'draw' && ev.amount < EOA.RULES.draw) notes.push(ev.amount ? `カードを${ev.amount}枚引いた` : '引けるカードがない');
    }
    if (triggered) await wait(350);
    const seal = events.find((ev) => ev.kind === 'seal'), locked = seal && $('hand').querySelector(`[data-uid="${seal.uid}"]`);
    if (locked) { sfx('seal'); locked.classList.add('locking'); if (battle.sealed.size === 1) banner('封印！', '#c49bff'); notes.push(`${EOA.getCard(battle.hand.find((c) => c.uid === seal.uid)).name}が封印された`); await wait(300); }
    renderStepped();
    if (notes.length) say(notes.join('。'));
    return notes.length > 0;
  }

  async function finish() {
    const b = battle;
    busy = true;
    options.onSettle?.(b); // 演出の途中で画面を閉じても結果が残るよう、先に知らせる
    sfx(b.phase === 'won' ? 'win' : 'lose');
    scene.die(b.phase === 'won' ? 'enemy' : 'player');
    await wait(900);
    busy = false;
    options.onDone(b);
  }

  async function playCard(el) {
    if (busy || !el || !battle) return;
    const uid = Number(el.dataset.uid), why = battle.whyCannotPlay(uid);
    if (why) {
      if (why === 'sealed') { sfx('no'); $('trait-info').hidden = true; openInfo('封印', [['このカード', '敵の力で封じられている。次のターンになれば、また使える']]); }
      if (why === 'energy' || why === 'hp') { sfx('no'); say(why === 'hp' ? 'HPが足りない' : 'エネルギーが足りない'); el.classList.remove('no'); void el.offsetWidth; el.classList.add('no'); }
      return;
    }
    busy = true;
    $('end-turn').disabled = true;
    el.classList.add('played'); sfx('card');
    await wait(130);
    battle.playCard(uid);
    render();
    await showEvents();
    busy = false;
    refreshEnd();
    if (battle.isOver) await finish();
  }

  async function endTurn() {
    if (busy || !battle || !battle.endPlayerTurn()) return;
    busy = true;
    sfx('turn'); render(); say(`${battle.enemy.name}の行動`);
    await wait(450);
    battle.enemyAct();
    render(); await showEvents();
    if (battle.isOver) { busy = false; return finish(); }
    await wait(850);
    battle.startPlayerTurn();
    render(); say('あなたのターン');
    await showEvents(); // ここで敵の変化や、毎ターンの残響が起きることがある
    busy = false;
    if (battle.isOver) return finish();
    render();
  }

  // opts：Battle の設定と、onSettle(battle)＝決着した瞬間、onDone(battle)＝決着の演出後
  function start(opts) {
    options = opts;
    battle = new EOA.Battle(opts);
    battle.takeEvents();
    busy = false;
    scene.reset(opts.enemy, opts.theme);
    $('battle-relics').replaceChildren(...EOA.relicBar(battle.mods.relics, (id) => openInfo(EOA.RELICS[id].name, [['効果', EOA.describeRelic(id)]])));
    buildPips(); render(); renderStepped(); $('trait-info').hidden = true;
    $('battle-relics').classList.toggle('many', battle.mods.relics.length > 8);
    say(battle.enemy.traits.length ? `${battle.enemy.name}の特性：${battle.enemy.traits.map((t) => EOA.describeTrait(t).name).join('・')}（札を押すと説明）` : '残響を3つで発動。2属性を同じターンに発動すると共鳴！');
  }

  // 残響ゲージ。押すと効果の説明を出す。
  for (const [key, el] of Object.entries(EOA.ELEMENTS)) {
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'echo-' + key; b.className = key; b.append(el.name);
    b.addEventListener('click', () => openInfo(`${el.name}残響`, [[`${battle.threshold(key)}つで発動`, EOA.describeEcho(key, battle.mods).join('、')]]));
    $('echoes').append(b);
  }

  $('hand').addEventListener('click', (ev) => playCard(ev.target.closest('.card')));
  $('end-turn').addEventListener('click', endTurn);
  root.addEventListener('resize', () => { if (battle && $('hand').offsetParent) fitCards(); });
  $('traits').addEventListener('click', openTraits); $('trait-info').addEventListener('click', () => { $('trait-info').hidden = true; });
  EOA.battleUI = { fast: false, start, fitCards, get busy() { return busy; } };
})(window);
