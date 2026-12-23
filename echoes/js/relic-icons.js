// 陰影つきのアイコン（24×24）。レリックの絵。
(function (root) {
  'use strict';
  const EOA = root.EOA, R = EOA.RAMPS, ICE = ['#14466a', '#2f86b8', '#6cc8ec', '#bff4ff', '#ffffff'], VOLT = ['#5a4a0c', '#a88a1c', '#e8c838', '#fff080', '#ffffff'];
  const icon = (fn) => () => { const a = new EOA.Art(24, 24); fn(a); return a.crop(24, 24); };
  const ring = (a, gem) => { a.ball(12, 15, 8, 8, R.gold).ell(12, 15, 4.6, 4.6, null); a.body([[6, 6], [12, 0], [18, 6], [12, 12]], gem).rect(10, 3, 2, 2, '#fff'); };
  const core = (a, gem) => { a.ball(12, 12, 10.5, 10.5, R.iron).ell(12, 12, 7, 7, '#0b0918').ball(12, 12, 5.6, 5.6, gem).rect(9, 9, 2, 2, '#fff'); for (const [x, y] of [[11, 2], [11, 20], [2, 11], [20, 11]]) a.rect(x, y, 2, 2, '#f0c860'); };
  Object.assign(EOA.ICONS, {
    frostRing: icon((a) => ring(a, ICE)),
    stormRing: icon((a) => ring(a, VOLT)),
    flameCore: icon((a) => core(a, R.lava)),
    iceCore: icon((a) => core(a, ICE)),
    battery: icon((a) => { a.body([[5, 4], [19, 4], [20, 20], [4, 20]], R.iron).rect(3, 2, 18, 3, '#f0c860').rect(3, 19, 18, 3, '#c8922f').rect(7, 6, 10, 12, '#0b0918').ball(12, 12, 4.6, 5.6, R.star).rect(10, 9, 2, 2, '#fff'); }),
    quiver: icon((a) => { a.body([[4, 22], [6, 10], [15, 1], [22, 1], [21, 8], [12, 18]], R.jelly).line(3, 22, 20, 3, '#f0c860').line(9, 14, 8, 10, '#3a2a7a').line(13, 10, 12, 6, '#3a2a7a').line(11, 14, 16, 14, '#3a2a7a').line(15, 9, 20, 9, '#3a2a7a'); }),
    buckler: icon((a) => { a.ball(12, 12, 10.5, 10.5, R.wood).ell(12, 12, 8, 8, '#24140c').ball(12, 12, 7.4, 7.4, R.steel).ball(12, 12, 3, 3, R.gold); for (const [x, y] of [[4, 6], [18, 6], [4, 17], [18, 17]]) a.rect(x, y, 2, 2, '#f0c860'); }),
    anchor: icon((a) => { a.ball(12, 4, 3.6, 3.6, R.iron).ell(12, 4, 1.6, 1.6, null).body([[10, 7], [14, 7], [14, 22], [10, 22]], R.iron).rect(6, 9, 12, 2, '#8e9cc4').tube([[3, 13], [5, 19], [12, 21], [19, 19], [21, 13]], 1.8, 1.8, R.iron).poly([[0, 15], [3, 10], [6, 15]], '#d5def5').poly([[18, 15], [21, 10], [23, 15]], '#5a658f'); }),
    leech: icon((a) => { a.ball(12, 15, 8, 7.5, R.red).tube([[12, 9], [11, 4], [15, 1]], 1.4, 0.8, R.leaf).body([[12, 6], [21, 1], [20, 8], [14, 9]], R.leaf).crack([[7, 13], [11, 16], [9, 20]], '#ff9c84').crack([[17, 12], [14, 16], [16, 20]], '#6a1428').rect(8, 11, 2, 2, '#fff'); }),
    crown: icon((a) => { a.body([[2, 20], [1, 6], [7, 12], [12, 2], [17, 12], [23, 6], [22, 20]], R.gold).rect(3, 17, 18, 3, '#8a5c1c').rect(5, 17, 3, 2, '#ff8a4a').rect(11, 17, 3, 2, '#8fe3ff').rect(17, 17, 3, 2, '#fff080').ball(12, 11, 2.4, 2.4, R.star); }),
    titan: icon((a) => { a.tube([[6, 18], [18, 6]], 2.8, 2.8, R.bone).ball(4, 17, 3.4, 3.4, R.bone).ball(7, 20, 3.4, 3.4, R.bone).ball(17, 4, 3.4, 3.4, R.bone).ball(20, 7, 3.4, 3.4, R.bone).crack([[10, 12], [13, 13], [12, 16]], '#4a4048'); }),
    whetstone: icon((a) => { a.body([[2, 17], [16, 13], [22, 17], [21, 22], [3, 22]], R.black).line(3, 17, 16, 14, '#584e78').body([[3, 12], [18, 1], [22, 1], [21, 5], [7, 15]], R.steel).line(5, 13, 20, 2, '#fff').rect(1, 13, 5, 3, '#6e4628'); for (const [x, y] of [[12, 9], [15, 11], [10, 12]]) a.rect(x, y, 1, 2, '#ffe066'); }),
    mail: icon((a) => { a.body([[5, 5], [19, 5], [20, 14], [17, 22], [7, 22], [4, 14]], R.iron).ell(12, 5, 4, 3, '#0b0918').both((m) => a.ball(m(19), 7, 4, 4, R.iron).poly([[m(17), 5], [m(22), -1], [m(21), 6]], '#d5def5').poly([[m(20), 9], [m(24), 9], [m(20), 12]], '#d5def5'), 12).poly([[10, 14], [12, 9], [14, 14]], '#f0c860').poly([[8, 19], [10, 15], [12, 19]], '#f0c860').poly([[12, 19], [14, 15], [16, 19]], '#c8922f'); }),
    amulet: icon((a) => { a.tube([[3, 1], [6, 9], [12, 12], [18, 9], [21, 1]], 1, 1, R.gold).ball(12, 16, 6.5, 6.5, R.gold).ball(12, 16, 4, 4, R.leaf).rect(10, 14, 2, 2, '#fff').rect(11, 9, 3, 2, '#fff4b8'); }),
  });
})(window);
