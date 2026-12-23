// 保存と読み込み（LocalStorage）。形を変えたら VERSION を上げ、MIGRATE に変換を足す。
(function (root) {
  'use strict';
  const EOA = (root.EOA = root.EOA || {});
  const KEY = 'echoes-of-the-abyss.save', VERSION = 3;
  const MIGRATE = {
    // 1 → 2（Phase 4）：レリックと、冒険をまたいで残る meta を追加。終わっていた冒険の欠片もここで渡す。
    1: (data) => {
      const meta = EOA.meta.clean(null), run = data.run ? { ...data.run, relics: [], echoBonus: 0 } : null;
      if (run && ['over', 'clear'].includes(run.phase)) { run.room = { ...run.room, shards: EOA.meta.shardsFor(run) }; EOA.meta.settle(meta, { s: run }); }
      return { version: 2, meta, run };
    },
    // 2 → 3（Phase 5）：階層を追加。途中の冒険は第1階層の続きになる。
    2: (data) => ({ ...data, version: 3, run: data.run ? { ...data.run, floor: 0, steps: data.run.path.length } : null }),
  };

  EOA.save = {
    KEY, VERSION,
    // 欠片と冒険を1回でまとめて書く（片方だけ保存されることがない）。保存できたら true。
    write(meta, run) {
      return EOA.save.put(EOA.save.pack(meta, run));
    },
    pack: (meta, run) => JSON.stringify({ version: VERSION, meta, run: run ? run.s : null }),
    put(raw) { try { if (raw === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, raw); return true; } catch { return false; } },
    raw() { try { return localStorage.getItem(KEY); } catch { return null; } },
    // 文字から { meta, run, problem, newer } を作る。何も書きかえない。
    parse(raw) {
      const none = (problem = null) => ({ meta: EOA.meta.clean(null), run: null, problem });
      if (!raw) return none();
      try {
        let data = JSON.parse(raw);
        if (data && data.version > VERSION) return { ...none('対応していないバージョン'), newer: true };
        while (data && data.version < VERSION && MIGRATE[data.version]) data = MIGRATE[data.version](data);
        if (!data || data.version !== VERSION) return none('対応していないバージョン');
        const problem = data.run === null ? null : EOA.Run.check(data.run);
        return { meta: EOA.meta.clean(data.meta), run: data.run && !problem ? new EOA.Run(data.run) : null, problem };
      } catch { return none('データが壊れている'); }
    },
    // まだ何もしていないセーブか（設定だけ変えたものも含む）
    blank(raw) {
      const { meta: m, run, problem } = EOA.save.parse(raw);
      return !run && !problem && !m.shards && !m.record.runs && !m.claimed.length && !m.tally.kills && !Object.values(m.upgrades).some(Boolean);
    },
    // { meta, run, problem }。冒険だけ壊れていたら欠片と強化は守る。元データは .broken に残す。
    read() {
      const raw = EOA.save.raw(), out = EOA.save.parse(raw);
      if (out.problem) {
        try { localStorage.setItem(KEY + '.broken', raw); } catch { /* 残せなくても続ける */ }
        EOA.save.write(out.meta, null);
      }
      return out;
    },
    erase() { try { localStorage.removeItem(KEY); localStorage.removeItem(KEY + '.broken'); } catch { /* 使えない環境 */ } },
  };
})(typeof window !== 'undefined' ? window : globalThis);
