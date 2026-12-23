// 分岐マップの生成と検査。画面には触らない。
(function (root) {
  'use strict';
  const EOA = (root.EOA = root.EOA || {});

  const pickWeighted = (weights, rand) => {
    const list = Object.entries(weights);
    let n = rand() * list.reduce((s, [, w]) => s + w, 0);
    for (const [k, w] of list) if ((n -= w) < 0) return k;
    return list[list.length - 1][0];
  };

  // 入口からボスまで「歩いた跡」をそのまま道にするので、行き止まりは生まれない。
  function build(rand) {
    const M = EOA.MAP, nodes = {};
    const at = (row, col) => (nodes[`${row}-${col}`] = nodes[`${row}-${col}`] || { id: `${row}-${col}`, row, col, type: null, next: [] });
    const link = (a, b) => { if (!a.next.includes(b.id)) a.next.push(b.id); };
    let first = -1;
    for (let p = 0; p < M.paths; p++) {
      let col = Math.floor(rand() * M.cols);
      if (p === 1 && col === first) col = (col + 2) % M.cols; // 入口は必ず2つ以上
      if (p === 0) first = col;
      let node = at(0, col);
      for (let row = 1; row < M.rows; row++) {
        let to = Math.min(M.cols - 1, Math.max(0, col + Math.floor(rand() * 3) - 1));
        const other = nodes[`${row - 1}-${to}`];
        if (to !== col && other && other.next.includes(`${row}-${col}`)) to = col; // 道を交差させない
        const next = at(row, to);
        link(node, next); node = next; col = to;
      }
    }
    const boss = { id: 'boss', row: M.rows, col: (M.cols - 1) / 2, type: 'boss', next: [] };
    const list = Object.values(nodes).sort((a, b) => a.row - b.row || a.col - b.col);
    for (const n of list) {
      if (n.row === M.rows - 1) n.next = ['boss'];
      if (M.fixed[n.row]) { n.type = M.fixed[n.row]; continue; }
      const near = list.filter((p) => p.next.includes(n.id)).map((p) => p.type); // 直前の種類
      for (const id of n.next) near.push(M.fixed[nodes[id].row]);                // 直後の固定の種類
      const w = {};
      for (const [k, v] of Object.entries(M.weights)) {
        if (n.row < (M.minRow[k] || 0)) continue;
        if (['elite', 'shop', 'rest'].includes(k) && near.includes(k)) continue;
        w[k] = v;
      }
      n.type = pickWeighted(w, rand);
    }
    return { nodes: [...list, boss] };
  }

  // 問題があれば理由の文字列、なければ null。
  EOA.checkMap = function (map) {
    if (!map || !Array.isArray(map.nodes) || !map.nodes.length) return 'マップがない';
    const by = new Map(map.nodes.map((n) => [n.id, n]));
    if (by.size !== map.nodes.length || !by.has('boss')) return 'ノードの番号が不正';
    for (const n of map.nodes) {
      if (!EOA.NODE_TYPES[n.type] || !Array.isArray(n.next)) return `種類が不正: ${n.id}`;
      if (n.id !== 'boss' && !n.next.length) return `行き止まり: ${n.id}`;
      if (n.next.some((id) => !by.has(id) || by.get(id).row !== n.row + 1)) return `道が不正: ${n.id}`;
      if (n.row > 0 && !map.nodes.some((p) => p.next.includes(n.id))) return `入れない場所: ${n.id}`;
    }
    return null; // 道は必ず1段ずつ上がり、行き止まりがないので、どこからでもボスに着く
  };

  EOA.generateMap = function (rand) {
    for (let i = 0; i < 500; i++) {
      const map = build(rand);
      const ok = Object.entries(EOA.MAP.atLeast).every(([t, n]) => map.nodes.filter((x) => x.type === t).length >= n);
      if (ok && !EOA.checkMap(map)) return map;
    }
    throw new Error('マップを作れませんでした');
  };
})(typeof window !== 'undefined' ? window : globalThis);
