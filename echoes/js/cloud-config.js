// ログインとネット保存の接続先（Firebase）。空のままならログインの欄は出ず、今までどおり端末だけに保存する。
// ここの値は「どのプロジェクトか」を示すだけの公開してよいもの。データは firestore.rules が守る。
(function (root) {
  'use strict';
  const EOA = (root.EOA = root.EOA || {});
  EOA.CLOUD = {
    apiKey: 'AIzaSyAx9_lGUS5g4q7M3yE6yeqxbJIUM3KL-Ec',
    authDomain: 'some-games-40f34.firebaseapp.com',
    projectId: 'some-games-40f34',
    hosts: ['memorai775.github.io'], // ログインを出す場所
  };
})(typeof window !== 'undefined' ? window : globalThis);
