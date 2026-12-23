// 冒険が終わっても残るもの：深淵の欠片・恒久強化・記録・設定。
(function (root) {
  'use strict';
  const EOA = (root.EOA = root.EOA || {});
  const int = (v, max = 1e9) => (Number.isInteger(v) && v >= 0 ? Math.min(v, max) : 0);

  EOA.meta = {
    // 足りない・おかしい項目は初期値で補う（ほかの項目は守る）
    clean(m) {
      m = m && typeof m === 'object' ? m : {};
      const up = m.upgrades || {}, rec = m.record || {}, set = m.settings || {};
      return {
        shards: int(m.shards),
        upgrades: Object.fromEntries(Object.entries(EOA.UPGRADES).map(([k, u]) => [k, int(up[k], u.costs.length)])),
        record: { runs: int(rec.runs), clears: int(rec.clears) },
        tally: Object.fromEntries(EOA.TALLY.map((k) => [k, int((m.tally || {})[k])])),
        seen: [...new Set(Array.isArray(m.seen) ? m.seen : [])].filter((id) => Object.hasOwn(EOA.ENEMIES, id)),
        claimed: [...new Set(Array.isArray(m.claimed) ? m.claimed : [])].filter((id) => Object.hasOwn(EOA.DEEDS, id)),
        settings: { fast: set.fast === true, music: Number.isInteger(set.music) ? int(set.music, 100) : 50, sound: Number.isInteger(set.sound) ? int(set.sound, 100) : 70, guided: set.guided === true },
      };
    },
    // 今の強化の効果量
    value: (m, key) => m.upgrades[key] * EOA.UPGRADES[key].step,
    // 次の強化に必要な欠片。上限なら null。
    cost: (m, key) => EOA.UPGRADES[key].costs[m.upgrades[key]] ?? null,
    buy(m, key) {
      const cost = EOA.meta.cost(m, key);
      if (cost === null || cost > m.shards) return false;
      m.shards -= cost; m.upgrades[key] += 1;
      return true;
    },
    // 冒険の結果に応じた欠片の数
    shardsFor(s) {
      const S = EOA.SHARDS;
      return (s.steps ?? s.path.length) * S.perStep + s.kills * S.perKill + (s.floor || 0) * S.perFloor + (s.phase === 'clear' ? S.clear : 0);
    },
    // 終わった冒険の結果を受け取る。1つの冒険につき1回だけ。
    settle(m, run) {
      const s = run.s;
      if (!['over', 'clear'].includes(s.phase) || s.settled) return false;
      s.settled = true;
      m.shards += s.room.shards; m.record.runs += 1;
      if (s.phase === 'clear') m.record.clears += 1;
      return true;
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
