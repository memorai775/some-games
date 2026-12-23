// 画面の切り替え：拠点 → マップ → 戦闘・部屋。進行の中身は js/run.js が持つ。
(function (root) {
  'use strict';
  const EOA = root.EOA, h = EOA.h;
  const $ = (id) => document.getElementById(id);
  const setup = { deck: 'mixed', enemy: 'hobgoblin' };
  let run = null, saved = true, meta = EOA.meta.clean(null);

  const homeScene = EOA.createScene($('home-scene'), true);
  homeScene.reset(null);

  const show = (screen) => {
    $('game').dataset.screen = screen;
    if (screen !== 'battle') EOA.sound.music(screen === 'home' || !run ? 'home' : ['over', 'clear'].includes(run.s.phase) ? '' : 'map' + run.s.floor);
  };
  // 何かが決まるたびに保存してから画面を作り直す
  const store = () => {
    const before = EOA.save.raw();
    EOA.deeds.sync(meta, run); saved = EOA.save.write(meta, run);
    if (EOA.save.raw() !== before) EOA.cloud.changed();
  };
  const commit = () => { store(); go(); };
  // 操作が受け付けられたときだけ進める（二重押しは run 側が false を返す）
  const act = (fn) => () => {
    const floor = run.s.floor;
    if (!fn()) return;
    EOA.sound.play('good'); commit();
    if (run && run.s.floor > floor) floorTitle();
  };
  // 新しい階層の名前を大きく見せる（押せば先に進めるよう、操作はじゃましない）
  let titleTimer = 0;
  function floorTitle() {
    const el = $('floor-title');
    el.querySelector('small').textContent = `第${run.s.floor + 1}階層`; el.querySelector('b').textContent = run.floor.name;
    el.hidden = true; void el.offsetWidth; el.hidden = false;
    clearTimeout(titleTimer); titleTimer = setTimeout(() => { el.hidden = true; }, 2000);
  }

  function go() {
    if (!run) return home();
    const s = run.s;
    $('game').dataset.floor = s.floor;
    $('run-hp').textContent = `${s.hp}/${s.maxHp}`;
    $('run-gold').textContent = s.gold;
    $('run-deck').textContent = `${s.deck.length}枚`;
    $('run-relics').replaceChildren(...EOA.relicBar(s.relics, showDeck));
    questNews();
    if (s.phase === 'map' && s.quest && s.quest.offer) { $('room').replaceChildren(...offerRoom(s)); show('room'); root.scrollTo(0, 0); return; }
    if (s.phase === 'map') return drawMap();
    if (s.phase === 'battle') return fight();
    $('room').replaceChildren(...ROOMS[s.phase](s, s.room));
    show('room'); root.scrollTo(0, 0);
  }

  // ---- 依頼 ----
  const giftIcon = (g) => icon({ gold: 'shop', heal: 'heart', upgrade: 'heavyBlow' }[g.kind] || g.id);
  const giftNote = (g) => (g.kind === 'relic' ? `（${EOA.describeRelic(g.id)}）` : g.kind === 'card' ? `（${EOA.describeCard(EOA.CARDS[g.id], run.mods).join('・')}）` : '');
  // 階層のはじめに、3つから1つ選ぶ
  const offerRoom = (s) => [icon('quest'), title('この階層の依頼'), h('p', {}, '1つだけ受けられる。失敗しても罰はない'),
    ...s.quest.offer.map((o, i) => h('button', { type: 'button', class: 'choice with offer', onclick: act(() => run.chooseQuest(i)) }, giftIcon(o.gift),
      h('span', {}, h('i', {}, EOA.QUESTS[o.id].name), EOA.QUESTS[o.id].text, h('small', {}, h('b', { class: 'gold' }, EOA.describeGift(o.gift)), giftNote(o.gift))))),
    sub('依頼を受けない', act(() => run.chooseQuest(null)))];
  // マップの上に出す、今の依頼の進み具合
  function drawQuest(q) {
    $('quest-bar').hidden = !q || !q.id;
    if (!q || !q.id) return;
    const Q = EOA.QUESTS[q.id];
    $('quest-bar').className = q.done ? 'done' : q.failed ? 'failed' : '';
    $('quest-bar').replaceChildren(icon('quest'), h('span', {}, Q.text, h('small', {}, q.done ? q.note : q.failed ? '条件を満たせなくなった' : `ごほうび：${EOA.describeGift(q.gift)}`)), h('b', {}, q.done ? '達成' : q.failed ? '失敗' : `${q.n}/${Q.goal}`));
  }
  // 依頼や記録の達成を、画面の上に短く知らせる。前に見せた内容と比べて、新しいときだけ出す。
  let known = null, toastTimer = 0;
  const newsKey = () => { const q = run && run.s.quest; return { run: run && run.s.seed, floor: run && run.s.floor, quest: q && q.id ? (q.done ? 'done' : q.failed ? 'failed' : '') : '', ready: EOA.deeds.ready(meta) }; };
  function questNews() {
    const now = newsKey(), old = known, list = []; known = now;
    if (!old || old.run !== now.run) return;
    if (now.quest && old.quest !== now.quest && old.floor === now.floor && !(now.quest === 'done' && run.s.phase === 'reward')) list.push(now.quest === 'done' ? `依頼達成！ ${run.s.quest.note}` : '依頼は失敗した…');
    if (now.ready > old.ready) list.push('深淵の記録を達成！ 拠点で受け取れる');
    if (!list.length) return;
    $('toast').replaceChildren(...list.map((t) => h('span', {}, t))); $('toast').className = now.quest === 'failed' && list.length === 1 ? 'bad' : '';
    $('toast').hidden = true; void $('toast').offsetWidth; $('toast').hidden = false;
    if (!$('toast').className) EOA.sound.play('prize', 2);
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3800);
  }

  // ---- 深淵の記録 ----
  function drawRecord() {
    const order = { ready: 0, going: 1, done: 2 }, ids = Object.keys(EOA.DEEDS), rate = (id) => EOA.deeds.value(meta, EOA.DEEDS[id].key) / EOA.DEEDS[id].goal;
    const st = Object.fromEntries(ids.map((id) => [id, EOA.deeds.state(meta, id)]));
    $('record-count').replaceChildren(`達成 ${ids.filter((id) => st[id] !== 'going').length}／${ids.length}　`, shardText(meta.shards));
    $('record-list').replaceChildren(...ids.sort((a, b) => order[st[a]] - order[st[b]] || rate(b) - rate(a)).map((id) => {
      const d = EOA.DEEDS[id], v = Math.min(d.goal, EOA.deeds.value(meta, d.key)), gift = d.card || d.relic;
      const what = d.card ? `カード「${EOA.CARDS[d.card].name}」：${EOA.describeCard(EOA.CARDS[d.card]).join('・')}` : d.relic ? `レリック「${EOA.RELICS[d.relic].name}」：${EOA.describeRelic(d.relic)}` : '';
      const b = h('button', { type: 'button', id: `deed-${id}`, disabled: st[id] !== 'ready', onclick: () => { if (EOA.deeds.claim(meta, id)) { store(); EOA.sound.play('prize', gift ? 3 : 2); drawRecord(); ($('record-list').querySelector('button:not(:disabled)') || $('record-close')).focus({ preventScroll: true }); } } }, st[id] === 'done' ? '済' : '受け取る');
      return h('div', { class: `deed ${st[id]}` }, icon(gift || 'shard'), h('div', {}, d.name, h('small', {}, d.text(d.goal)), h('div', { class: 'meter' }, h('i', { style: `width:${(v / d.goal) * 100}%` }), h('span', {}, `${v} / ${d.goal}`)),
        h('small', { class: 'gift' }, `欠片${d.shards}`, what ? `＋${what}` : '')), b);
    }));
  }
  $('open-record').addEventListener('click', () => { drawRecord(); $('record').hidden = false; $('record').scrollTop = 0; $('record-close').focus({ preventScroll: true }); });
  $('record-close').addEventListener('click', () => { $('record').hidden = true; home(); });

  // ---- 拠点 ----
  let armed = false;
  function home(notice) {
    armed = false;
    if (run && ['over', 'clear'].includes(run.s.phase)) { run = null; store(); } // 終わった冒険はここで消える
    const going = !!run;
    $('home-shards').replaceChildren(shardText(meta.shards));
    const ready = EOA.deeds.ready(meta); $('record-ready').hidden = !ready; $('record-ready').textContent = ready; $('open-record').setAttribute('aria-label', ready ? `深淵の記録、受け取れるもの${ready}件` : '深淵の記録');
    known = run && newsKey();
    $('continue').hidden = !going;
    $('new-run').textContent = going ? '最初から始める' : '冒険に出る';
    $('new-run').className = going ? 'sub' : 'main';
    const text = notice || (saved ? '' : 'このブラウザでは保存できないため、閉じると進行が消えます');
    $('notice').hidden = !text; $('notice').textContent = text;
    show('home');
    EOA.cloud.atHome();
  }
  $('continue').addEventListener('click', go);
  $('new-run').addEventListener('click', () => {
    if (!$('continue').hidden && !armed) { armed = true; $('new-run').textContent = '今の冒険は消えます。もう一度押すと開始'; return; }
    again();
  });
  $('menu').addEventListener('click', () => { if (!EOA.battleUI.busy) home(); });

  // ---- マップ ----
  function drawMap() {
    drawQuest(run.s.quest);
    const { map, path } = run.s, open = run.available, here = run.here, GAP = 100, rows = run.node('boss').row;
    $('map-title').textContent = `第${run.s.floor + 1}階層 ${run.floor.name}${run.s.path.length ? '' : '　光る場所を選ぼう'}`;
    const H = rows * GAP + 130, x = (n) => ((n.col + 0.5) / EOA.MAP.cols) * 100, y = (n) => H - 60 - n.row * GAP - (n.type === 'boss' ? 5 : 0);
    // 今いる場所からまだ行けるノード
    const reach = new Set(open);
    for (const n of map.nodes) if (reach.has(n.id)) n.next.forEach((id) => reach.add(id));
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    for (const a of map.nodes) for (const id of a.next) {
      const b = run.node(id), l = document.createElementNS(svg.namespaceURI, 'line');
      const at = path.indexOf(a.id), cls = at >= 0 && path[at + 1] === id ? 'done' : a === here && open.includes(id) ? 'open' : '';
      for (const [k, v] of Object.entries({ x1: x(a) + '%', y1: y(a) - 8, x2: x(b) + '%', y2: y(b) - 8, class: cls })) l.setAttribute(k, v);
      if (!cls && !(reach.has(a.id) && reach.has(id))) l.style.opacity = 0.35;
      svg.append(l);
    }
    const nodes = map.nodes.map((n) => {
      const name = EOA.NODE_TYPES[n.type].name, done = path.includes(n.id), can = open.includes(n.id);
      const state = done ? 'done' : can ? 'open' : reach.has(n.id) ? '' : 'gone';
      const el = h('button', { type: 'button', class: `node ${n.type} ${state} ${n === here ? 'here' : ''}`, disabled: !can, onclick: act(() => run.enter(n.id)) },
        h('span', {}, EOA.ICONS[n.type]().canvas()), done ? '通過' : name);
      el.setAttribute('aria-label', `${name}（${done ? '通過ずみ' : can ? '選べる' : '選べない'}）`);
      el.style.left = x(n) + '%'; el.style.top = y(n) + 'px';
      return el;
    });
    $('map-body').style.height = H + 'px';
    $('map-body').replaceChildren(svg, ...nodes);
    show('map');
    const box = $('map-scroll'), row = here ? here.row + 1 : 0;
    box.scrollTop = H - 60 - row * GAP - box.clientHeight * 0.6;
  }

  // ---- 戦闘 ----
  function fight() {
    show('battle');
    EOA.sound.music(run.here.type === 'boss' ? (run.s.floor === EOA.FLOORS.length - 1 ? 'finale' : 'boss') : 'battle' + run.s.floor);
    EOA.battleUI.start({
      ...run.battleOptions(), theme: run.floor.theme,
      onSettle: (b) => { run.finishBattle(b.phase === 'won', b.player.hp, { ...b.stats, turns: b.turn }); EOA.meta.settle(meta, run); store(); },
      onDone: () => { go(); if (run.s.phase === 'clear') EOA.sound.play('clear'); },
    });
    if (!meta.settings.guided) EOA.tutorial.start(() => { meta.settings.guided = true; store(); });
  }

  // ---- 部屋 ----
  const icon = (name) => EOA.ICONS[name]().canvas();
  const title = (t) => h('h2', {}, t);
  const main = (t, onclick) => h('button', { type: 'button', class: 'main', onclick }, t);
  const sub = (t, onclick) => h('button', { type: 'button', class: 'sub', onclick }, t);
  const choice = (label, note, onclick, disabled = false) => h('button', { type: 'button', class: 'choice', onclick, disabled }, label, h('small', {}, note));
  const cards = (list, take) => h('div', { class: 'cards' }, ...list.map((id, i) => EOA.cardView({ id }, act(() => take(i)), run.mods)));
  const stats = (s) => h('dl', { class: 'stats' }, ...[['到達', `${s.floor + 1}階層 ${s.path.length}/${run.node('boss').row + 1}`], ['倒した敵', s.kills], ['獲得した欠片', s.room.shards]].map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, String(v)))));
  const again = () => { run = EOA.Run.create(undefined, meta); known = null; commit(); };
  const relicChoice = (id, note, onclick, disabled = false) => h('button', { type: 'button', class: 'choice with', onclick, disabled }, icon(id), h('span', {}, EOA.RELICS[id].name + note, h('small', {}, EOA.describeRelic(id))));
  const relicGot = (id) => h('p', {}, 'レリック「', h('b', { class: 'gold' }, EOA.RELICS[id].name), `」を手に入れた：${EOA.describeRelic(id)}`);

  const ROOMS = {
    reward: (s, r) => [title(run.here.type === 'boss' ? `第${s.floor + 1}階層 踏破！` : '勝利の報酬'), run.here.type === 'boss' ? h('p', {}, `次は「${EOA.FLOORS[s.floor + 1].name}」。下りるときにHPが${run.floorHeal}回復し、祝福で最大HP+${EOA.BLESSING.maxHp}・残響の効果+${EOA.BLESSING.echoBonus}`) : '', h('p', { class: 'gold' }, `${r.gold}ゴールドを手に入れた`), r.relic ? relicGot(r.relic) : '', s.quest && s.quest.done && s.quest.at === s.steps ? h('p', { class: 'quest-got' }, `依頼「${EOA.QUESTS[s.quest.id].name}」達成！ ${s.quest.note}`) : '', h('p', {}, 'デッキに加えるカードを1枚選ぼう'), cards(r.cards, (i) => run.takeReward(i)), sub('カードを受け取らない', act(() => run.takeReward(null)))],
    chest: (s, r) => [icon('chest'), title('宝箱'), h('p', {}, 'どれか1つだけ持っていける'), r.relic ? relicChoice(r.relic, '（レリック）', act(() => run.takeChest('relic'))) : '', cards(r.cards, (i) => run.takeChest(i)), choice('お金を取る', `${r.gold}ゴールドを得る`, act(() => run.takeChest('gold')))],
    shop: (s, r) => {
      const E = EOA.ECONOMY;
      const why = r.removed ? 'この店ではもう使った' : s.deck.length <= E.minDeck ? `${E.minDeck}枚より少なくはできない` : s.gold < E.removePrice ? 'お金が足りない' : 'デッキから1枚選んで取り除く';
      return [title('商人'), h('p', {}, `「見ていくかい」 所持金 `, h('b', { class: 'gold' }, `${s.gold}ゴールド`)),
        h('div', { class: 'cards four' }, ...r.cards.map((c, i) => {
          const card = EOA.cardView({ id: c.id }, act(() => run.buy(i)), run.mods), ng = c.sold || c.price > s.gold;
          card.disabled = ng; card.setAttribute('aria-disabled', String(ng));
          return h('div', { class: 'item' }, card, h('span', { class: ng ? '' : 'gold' }, c.sold ? '売り切れ' : `${c.price}ゴールド`));
        })),
        r.relic ? relicChoice(r.relic.id, r.relic.sold ? '（売り切れ）' : `（${r.relic.price}ゴールド）`, act(() => run.buyRelic()), r.relic.sold || r.relic.price > s.gold) : '',
        run.pullPrice === null ? h('p', { class: 'note' }, 'ガチャは引き終わった') : choice(`ガチャを回す（${run.pullPrice}ゴールド）`, `あと${EOA.GACHA.shop.prices.length - run.pulls}回${run.pullSure ? '・次はレア以上が確定！' : `・${EOA.GACHA.shop.sureAt}回目はレア以上が確定`}`, () => { if (run.pull()) { store(); spin(run.s.room.prize); } }, run.pullPrice > s.gold),
        run.pullPrice === null ? '' : odds('shop', run.pullSure),
        choice(`カードを取り除く（${E.removePrice}ゴールド）`, why, () => openDeck('取り除くカードを選ぶ', s.deck, '取り除く', (uid) => run.removeCard(uid)), !run.canRemove),
        main('店を出る', act(() => run.leave()))];
    },
    rest: (s) => {
      const list = s.deck.filter((c) => !c.up);
      return [icon('rest'), title('休憩所'), h('p', {}, 'どちらか1つを選ぼう'),
        choice('休む', `HPを${run.restAmount}回復（${s.hp} → ${s.hp + run.restAmount}）`, act(() => run.rest())),
        choice('カードを鍛える', list.length ? '1枚を選んで強化する' : '強化できるカードがない', () => openDeck('強化する（強化後の姿）', list.map((c) => ({ ...c, up: true })), '強化する', (uid) => run.upgrade(uid)), !list.length)];
    },
    event: (s, r) => {
      const ev = EOA.EVENTS[r.event];
      if (r.result) return [icon('event'), title(ev.name), ...r.result.map((t) => h('p', {}, t)), main('先へ進む', act(() => run.leave()))];
      return [icon(ev.options.some((o) => o.effects.some((e) => e.kind === 'gacha')) ? 'gacha' : 'event'), title(ev.name), h('p', {}, ev.text), ...ev.options.map((o, i) => {
        const can = run.canChoose(i);
        return choice(o.label, (EOA.describeRun(o.effects).join('、') || '何も起こらない') + (can ? '' : '（今は選べない）'), () => { if (!run.choose(i)) return; store(); if (r.prize) spin(r.prize); else go(); }, !can);
      }), ...ev.options.flatMap((o) => o.effects.filter((e) => e.kind === 'gacha').map((e) => odds(e.table)))];
    },
    over: (s, r) => [title('力尽きた…'), h('p', {}, `${EOA.ENEMIES[r.enemy].name}に敗れた。集めたカード・レリック・お金は消えたが、欠片は残った。`), stats(s), main('拠点へ戻る', () => home()), sub('すぐにもう一度挑む', again)],
    clear: (s, r) => [icon('boss'), title('深淵を制した！'), h('p', {}, `${EOA.ENEMIES[r.enemy].name}は砕け散り、深淵に静けさが戻った。残りHP ${s.hp}`), stats(s), main('拠点へ戻る', () => home()), sub('すぐにもう一度挑む', again)],
  };

  // ---- ガチャ ----
  const odds = (table, sure) => h('p', { class: 'odds' }, '出る確率：', ...EOA.gachaOdds(EOA.GACHA[table].prizes, sure).map((o) => h('span', { class: 't' + o.tier }, `${o.text} ${o.percent}%`)));
  // 結果はもう決まって保存ずみ。ここは見せるだけ。
  let spinning = 0;
  function spin(prize) {
    const pool = ['shop', 'heart', 'strike', 'inferno', 'resonance', 'eye', 'ring', 'blizzard', 'elite'], box = $('gacha-box');
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    $('gacha').className = 'spin'; $('gacha-rank').textContent = '…'; $('gacha-text').textContent = ''; $('gacha-ok').textContent = 'とばす';
    $('gacha').hidden = false; $('gacha-ok').focus();
    const reveal = () => {
      clearTimeout(spinning); spinning = 0;
      $('gacha').className = 't' + prize.tier;
      box.replaceChildren(icon(prize.icon));
      $('gacha-rank').textContent = ['はずれ…', '当たり', 'レア！', '大当たり！！'][prize.tier];
      $('gacha-text').textContent = prize.text; EOA.sound.play('prize', prize.tier); $('gacha-ok').textContent = '受け取る';
    };
    let n = 0;
    const tick = () => { box.replaceChildren(icon(pool[n % pool.length])); EOA.sound.play('tick', n); n += 1; spinning = n > 16 || still ? setTimeout(reveal, 200) : setTimeout(tick, 60 + n * 8); };
    tick();
    $('gacha-ok').onclick = () => { if (spinning) reveal(); else { $('gacha').hidden = true; go(); } };
  }

  // ---- デッキ一覧（見る・選ぶ） ----
  let picked = null, onPick = null;
  function openDeck(text, list, ok, fn) {
    picked = null; onPick = fn || null;
    $('deck-title').textContent = text;
    $('deck-relics').replaceChildren(...(fn ? [] : run.s.relics.map((id) => h('p', {}, icon(id), h('span', {}, h('b', { class: 'gold' }, EOA.RELICS[id].name), ` ${EOA.describeRelic(id)}`)))));
    $('deck-ok').hidden = !fn; $('deck-ok').disabled = true; $('deck-ok').textContent = ok || '';
    const order = Object.keys(EOA.CARDS), sorted = [...list].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    $('deck-cards').replaceChildren(...sorted.map((c) => EOA.cardView(c, (ev) => {
      if (!fn) return;
      picked = c.uid; $('deck-ok').disabled = false;
      for (const e of $('deck-cards').children) e.classList.toggle('picked', e === ev.currentTarget);
    }, run.mods)));
    $('deck').hidden = false; $('deck-scroll').scrollTop = 0; $('deck-close').focus();
  }
  const closeDeck = () => { $('deck').hidden = true; onPick = null; };
  $('deck-close').addEventListener('click', closeDeck);
  $('deck-ok').addEventListener('click', () => { const fn = onPick, uid = picked; if (!fn || uid === null) return; closeDeck(); if (fn(uid)) commit(); });
  function showDeck() { openDeck(`持ち物（デッキ${run.s.deck.length}枚）`, run.s.deck); }
  $('open-deck').addEventListener('click', showDeck);

  // ---- 深淵の祭壇 ----
  function shardText(n) { return h('span', { class: 'shards' }, `深淵の欠片 ${n}`); }
  function drawAltar() {
    $('altar-shards').replaceChildren(shardText(meta.shards));
    $('altar-list').replaceChildren(...Object.entries(EOA.UPGRADES).map(([key, u]) => {
      const lv = meta.upgrades[key], max = u.costs.length, cost = EOA.meta.cost(meta, key), now = EOA.meta.value(meta, key);
      const b = h('button', { type: 'button', id: `buy-${key}`, disabled: cost === null || cost > meta.shards, onclick: () => { if (EOA.meta.buy(meta, key)) { store(); drawAltar(); } } }, cost === null ? '最大' : `欠片 ${cost}`);
      b.setAttribute('aria-label', cost === null ? `${u.name}は最大` : `${u.name}を強化、欠片${cost}`);
      return h('div', { class: 'upgrade' }, icon(key), h('div', {}, u.name + ' ', h('span', { class: 'pips' }, '◆'.repeat(lv) + '◇'.repeat(max - lv)),
        h('small', {}, `今：${lv ? u.text(now) : 'なし'}`), cost === null ? '' : h('small', {}, `次：${u.text(now + u.step)}`)), b);
    }));
  }
  $('open-altar').addEventListener('click', () => { drawAltar(); $('altar').hidden = false; $('altar-close').focus({ preventScroll: true }); });
  $('altar-close').addEventListener('click', () => { $('altar').hidden = true; home(); });

  // ---- 設定とセーブ情報 ----
  let eraseArmed = false;
  function drawSettings() {
    eraseArmed = false;
    $('guide-again').textContent = meta.settings.guided ? '遊び方をもう一度見る' : '次の戦闘のはじめに説明が出ます';
    $('erase').textContent = 'セーブデータをすべて消す';
    drawCloud();
    $('fast').checked = meta.settings.fast; $('fast-state').textContent = meta.settings.fast ? 'オン' : 'オフ';
    EOA.battleUI.fast = meta.settings.fast;
    EOA.sound.set(meta.settings);
    for (const k of ['music', 'sound']) { $(k).value = meta.settings[k]; $(k + '-state').textContent = meta.settings[k] || '消音'; }
    const info = [['冒険した回数', meta.record.runs], ['クリア', meta.record.clears], ['冒険の途中', run ? 'あり' : 'なし'], ['セーブ', saved ? '正常' : '使えない']];
    $('save-info').replaceChildren(...info.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, String(v)))));
  }
  $('open-settings').addEventListener('click', () => { EOA.cloud.load(); drawSettings(); $('settings').hidden = false; $('settings-close').focus({ preventScroll: true }); });
  $('settings-close').addEventListener('click', () => { $('settings').hidden = true; home(); });
  $('fast').addEventListener('change', () => { meta.settings.fast = $('fast').checked; store(); drawSettings(); });
  for (const k of ['music', 'sound']) $(k).addEventListener('input', () => { meta.settings[k] = Number($(k).value); store(); drawSettings(); if (k === 'sound') EOA.sound.play('good'); });
  $('guide-again').addEventListener('click', () => { meta.settings.guided = false; store(); $('guide-again').textContent = '次の戦闘のはじめに説明が出ます'; });
  $('erase').addEventListener('click', () => {
    if (!eraseArmed) { eraseArmed = true; $('erase').textContent = EOA.cloud.user ? 'ネットのセーブも消えます。もう一度押すと消去' : '欠片も強化も消えます。もう一度押すと消去'; return; }
    EOA.save.erase(); meta = EOA.meta.clean(null); run = null; EOA.cloud.forget();
    if (EOA.cloud.user) store(); // 空になったことをネットにも伝える
    drawSettings();
  });

  // ---- お試しバトル（冒険の保存には影響しない） ----
  function option(box, name, key, label, note) {
    box.append(h('label', {}, h('input', { type: 'radio', name, value: key, id: `${name}-${key}`, checked: setup[name] === key }), label, h('small', {}, note)));
  }
  for (const [key, d] of Object.entries(EOA.DECKS)) {
    const count = {};
    for (const id of d.cards) count[id] = (count[id] || 0) + 1;
    option($('decks'), 'deck', key, `${d.name}デッキ`, Object.entries(count).map(([id, n]) => EOA.CARDS[id].name + (n > 1 ? `×${n}` : '')).join('　'));
  }
  EOA.FLOORS.forEach((f, i) => { // 階層ごとに見出しをつけて並べる
    $('enemies').append(h('h3', {}, `第${i + 1}階層 ${f.name}`));
    for (const [key, e] of Object.entries(EOA.ENEMIES)) if (e.floor === i) option($('enemies'), 'enemy', key, e.name, `HP ${e.hp}${e.rage ? '・ボス' : ''}`);
  });

  function trial() {
    $('result').hidden = $('setup').hidden = true;
    const e = EOA.ENEMIES[setup.enemy];
    show('battle'); EOA.sound.music(setup.enemy === 'origin' ? 'finale' : e.rage ? 'boss' : 'battle' + e.floor);
    EOA.battleUI.start({
      enemy: setup.enemy, theme: EOA.FLOORS[e.floor].theme, deck: EOA.DECKS[setup.deck].cards,
      onDone: (b) => {
        const won = b.phase === 'won';
        $('result').className = won ? 'won' : 'lost';
        $('result-title').textContent = won ? '勝利' : '敗北';
        $('result-text').textContent = won ? `${b.turn}ターンで${b.enemy.name}を倒した。残りHP ${b.player.hp}` : `${b.turn}ターン目に力尽きた。`;
        $('result').hidden = false; $('again').focus();
      },
    });
  }
  $('open-setup').addEventListener('click', () => { $('setup').hidden = false; $(`deck-${setup.deck}`).focus(); });
  $('close-setup').addEventListener('click', () => { $('setup').hidden = $('result').hidden = true; home(); });
  $('change').addEventListener('click', () => { $('result').hidden = true; $('setup').hidden = false; });
  $('again').addEventListener('click', () => { if (!$('result').hidden) trial(); });
  $('setup').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const f = new FormData($('setup'));
    setup.deck = f.get('deck'); setup.enemy = f.get('enemy');
    trial();
  });

  // ---- ネットへの保存 ----
  const CLOUD_TEXT = { load: '準備しています…', out: 'ログインしていません', sync: 'ネットに保存しています…', ok: 'ネットにも保存ずみ', wait: 'まだネットに送れていません（この端末には保存ずみ）', ask: '別の端末のセーブと内容が違います', old: '新しい版のセーブがあります。ページを読み込み直してください' };
  let removeArmed = false;
  function drawCloud() {
    const c = EOA.cloud, on = !!c.user;
    $('cloud').hidden = !c.enabled();
    if (!c.enabled()) return;
    removeArmed = false; $('cloud-remove').textContent = 'ネットのセーブを消す';
    $('save-note').textContent = on ? '自動で、この端末とネットの両方に保存されます' : '自動で保存されます。データはこのブラウザの中だけにあります';
    $('cloud-state').textContent = CLOUD_TEXT[c.state] + (on && c.user.email ? `　${c.user.email}` : '');
    $('cloud-state').className = c.state;
    const error = on && c.state === 'wait' && c.error.startsWith('HTTP') ? `ネットに保存できませんでした（${c.error}）` : on && c.state === 'wait' && !/[ぁ-ん]/.test(c.error) ? '' : c.error;
    $('cloud-error').hidden = !error; $('cloud-error').textContent = error;
    const main = !on ? 'Googleでログイン' : c.state === 'ask' ? 'どちらを使うか選ぶ' : c.state === 'wait' ? '今すぐ送る' : '';
    $('cloud-main').hidden = !main; $('cloud-main').textContent = main; $('cloud-main').disabled = c.state === 'load';
    $('cloud-note').hidden = on; $('cloud-more').hidden = !on;
  }
  const summary = (d) => {
    const s = d.run && d.run.s;
    return [`冒険${d.meta.record.runs}回・クリア${d.meta.record.clears}回`, `欠片${d.meta.shards}・強化${Object.values(d.meta.upgrades).reduce((a, b) => a + b, 0)}段階`, s ? `冒険の途中（第${s.floor + 1}階層）` : '冒険の途中ではない'];
  };
  function drawChoice() {
    const c = EOA.cloud.choice, was = $('choose-save').hidden;
    $('choose-save').hidden = !c;
    if (!c || !was) return;
    $('choose-text').textContent = c.remote ? 'この端末とネットで内容が違います' : 'この端末には、別のアカウントで遊んだセーブがあります';
    const row = (name, lines, which) => h('button', { type: 'button', class: 'choice', onclick: () => EOA.cloud.choose(which) }, h('span', {}, name, ...lines.map((t) => h('small', {}, t))));
    const at = c.remote && new Date(c.remote.version);
    $('choose-list').replaceChildren(row('この端末のセーブ', summary(c.local), 'local'),
      c.remote ? row('ネットのセーブ', [...summary(c.found), `最後の保存：${at.toLocaleString('ja-JP', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`], 'remote') : row('はじめから', ['新しいセーブを作る'], 'remote'));
    $('choose-list').querySelector('button').focus({ preventScroll: true });
  }
  $('choose-later').addEventListener('click', () => EOA.cloud.choose('later'));
  $('cloud-main').addEventListener('click', () => { if (!EOA.cloud.user) EOA.cloud.login(); else EOA.cloud.resume(); });
  $('cloud-out').addEventListener('click', () => EOA.cloud.logout());
  $('cloud-remove').addEventListener('click', () => {
    if (!removeArmed) { removeArmed = true; $('cloud-remove').textContent = 'もう一度押すと消去'; return; }
    EOA.cloud.remove();
  });
  // 起動してすぐは、別の端末の続きがないか確かめ終わるまで少しだけ待ってもらう
  let checking = false;
  const waitHome = (on) => { checking = on; for (const id of ['continue', 'new-run']) $(id).disabled = on; $('home-check').hidden = !on; };
  const boot = () => {
    const loaded = EOA.save.read();
    run = loaded.run; meta = loaded.meta; known = null;
    EOA.battleUI.fast = meta.settings.fast; EOA.sound.set(meta.settings);
    return loaded;
  };

  // ---- 起動 ----
  const loaded = boot();
  if (run || meta.record.runs) store(); // 古い形式から移した内容をすぐ保存する
  if (run && ['over', 'clear'].includes(run.s.phase)) go(); // 結果画面の途中で閉じたとき
  else home(loaded.problem ? `前の冒険を読み込めなかったため、新しく始めます（${loaded.problem}）` : '');
  const inSettings = () => !$('settings').hidden;
  const started = EOA.cloud.start({
    raw: () => EOA.save.raw() || EOA.save.pack(meta, run),
    // 拠点にいるときだけ差しかえる（戦闘や報酬の途中では変えない）
    canReplace: () => $('game').dataset.screen === 'home' && $('setup').hidden && $('altar').hidden && $('record').hidden,
    replace: (raw) => {
      EOA.save.put(raw || EOA.save.pack(EOA.meta.clean(null), null)); boot();
      home(raw ? 'ネットのセーブを読み込みました' : ''); if (inSettings()) drawSettings();
    },
    update: () => { if (inSettings()) drawCloud(); drawChoice(); if (checking && ['out', 'ok', 'wait', 'ask', 'old'].includes(EOA.cloud.state)) waitHome(false); },
    conflict: () => { $('toast').replaceChildren(h('span', {}, '別の端末のセーブが見つかった。拠点に戻ると選べる')); $('toast').className = 'bad'; $('toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, 5000); },
  });
  if (EOA.cloud.enabled() && EOA.cloud.linked()) { waitHome(true); started.then(() => waitHome(false)); setTimeout(() => waitHome(false), 5000); }
})(window);
