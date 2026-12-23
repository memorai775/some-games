// ネットへの保存。端末のセーブ（save.js）が本体で、ここはその写しを本人だけの場所に預ける。
// 別の端末で進んだセーブを知らないうちに上書きしないよう、「前に見た版のままなら書く」という条件をつけて送る。
(function (root) {
  'use strict';
  const EOA = (root.EOA = root.EOA || {});
  const LINK = EOA.save.KEY + '.cloud', KEEP = EOA.save.KEY + '.before-cloud', WAIT = 2000;
  const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const put = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* 使えない環境 */ } };

  // どの保存先とつながっているか。uid：預けた人、base：最後に見た版、dirty：まだ送っていない変更がある、sent：最後に送った印
  const readLink = () => { try { const l = JSON.parse(get(LINK)); return l && typeof l.uid === 'string' ? l : null; } catch { return null; } };
  const setLink = (l) => put(LINK, l && JSON.stringify(l));

  // 2つのセーブをどう扱うか。'push' 端末→ネット、'pull' ネット→端末、'same' そのまま、'ask' 本人に選んでもらう
  function decide({ uid, link, local, localBlank, remote }) {
    const mine = link && link.uid === uid;
    if (!remote) return mine || !link || localBlank ? 'push' : 'ask'; // 別の人のセーブは勝手に預けない
    if (mine && (link.base === remote.version || (link.sent && link.sent === remote.by))) return link.dirty ? 'push' : 'same';
    if (local === remote.data) return 'same';
    if (localBlank || (mine && !link.dirty)) return 'pull';
    return 'ask';
  }

  const cloud = (EOA.cloud = {
    decide, readLink, LINK, KEEP,
    state: 'off',   // off 使えない / load 準備中 / out ログインしていない / sync 通信中 / ok 保存ずみ / wait 送れていない / ask 選び待ち / old ページが古い
    user: null, choice: null, error: '',
    enabled: () => { const c = EOA.CLOUD; return !!(c && c.apiKey && c.projectId && root.location && c.hosts.includes(root.location.hostname)); },
    linked: () => { const l = readLink(); return !!l && !l.out; },
  });

  let hooks = null, sdk = null, timer = 0, running = null, again = false, snoozed = false;
  const set = (state, error = '') => { cloud.state = state; cloud.error = error; hooks.update(); };

  // ---- 通信（Firestore の REST） ----
  const base = () => `projects/${EOA.CLOUD.projectId}/databases/(default)/documents`, doc = () => `${base()}/abyss/${cloud.user.uid}`;
  async function call(method, where, body) {
    const token = await cloud.user.getIdToken(), text = body && JSON.stringify(body);
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 12000);
    try {
      const r = await fetch(`${EOA.CLOUD.api || 'https://firestore.googleapis.com'}/v1/${where}`, { method, headers: { Authorization: `Bearer ${token}`, ...(text ? { 'Content-Type': 'application/json' } : {}) }, body: text, signal: stop.signal, keepalive: !!text && text.length < 20000 });
      return { status: r.status, json: await r.json().catch(() => ({})) };
    } finally { clearTimeout(t); }
  }
  const fail = (r) => { throw new Error(`HTTP ${r.status}`); };
  async function fetchRemote() {
    const r = await call('GET', doc());
    if (r.status === 404) return null;
    if (r.status !== 200) fail(r);
    const f = r.json.fields || {};
    return { data: f.data ? f.data.stringValue : '', by: f.by ? f.by.stringValue : '', version: r.json.updateTime };
  }
  // 送る。ほかの端末が先に書いていたら false。
  async function push(version) {
    const uid = cloud.user.uid, data = hooks.raw(), old = readLink(), sent = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    setLink({ uid, base: version, dirty: true, sent }); // 返事が届かなくても、次に自分の書き込みだと分かるように先に残す
    const r = await call('POST', `${base()}:commit`, { writes: [{ update: { name: doc(), fields: { data: { stringValue: data }, by: { stringValue: sent } } }, currentDocument: version ? { updateTime: version } : { exists: false } }] });
    const status = r.json.error && r.json.error.status;
    if (r.status === 409 || status === 'FAILED_PRECONDITION' || status === 'NOT_FOUND') { setLink({ uid, base: version, dirty: true, sent: old && old.uid === uid ? old.sent : '' }); return false; }
    if (r.status !== 200) fail(r);
    setLink({ uid, base: r.json.writeResults[0].updateTime, dirty: hooks.raw() !== data, sent });
    return true;
  }

  async function round() {
    const user = cloud.user, remote = await fetchRemote();
    if (cloud.user !== user) return;
    const local = hooks.raw(), found = remote && EOA.save.parse(remote.data);
    if (found && found.newer) return set('old');
    // ネット側が読めないほど壊れていたら、端末のセーブを守る
    const act = found && found.problem && !found.meta.record.runs ? 'push' : decide({ uid: user.uid, link: readLink(), local, localBlank: EOA.save.blank(local), remote });
    const seen = () => setLink({ uid: user.uid, base: remote.version, dirty: false, sent: remote.by });
    if (act === 'same') { seen(); return set('ok'); }
    if (act === 'push') { if (await push(remote && remote.version)) return set(readLink().dirty ? 'wait' : 'ok'); again = true; return; }
    if (!hooks.canReplace()) { if (act === 'ask' && cloud.state !== 'ask') hooks.conflict(); cloud.choice = null; return set('ask'); } // 冒険の途中では差しかえない
    if (act === 'pull') { put(KEEP, local); seen(); cloud.state = 'sync'; hooks.replace(remote.data); return set('ok'); }
    cloud.choice = { remote, found, local: EOA.save.parse(local) };
    set('ask');
  }

  // 見比べて、必要なら送る・受け取る。同時に2つは走らせない。
  cloud.sync = () => {
    if (!cloud.user || cloud.choice) return Promise.resolve();
    clearTimeout(timer); timer = 0;
    if (running) { again = true; return running; }
    if (cloud.state !== 'ask') set('sync');
    running = (async () => {
      let n = 0;
      do { again = false; try { await round(); } catch (e) { if (cloud.user) set('wait', String(e && e.message)); break; } } while (again && ++n < 4 && cloud.user);
      if (cloud.state === 'sync') set(cloud.user ? 'wait' : 'out');
      running = null;
      if (cloud.user && cloud.state === 'wait' && !cloud.error) later();
    })();
    return running;
  };
  const later = (ms = WAIT) => { if (cloud.user && !timer) timer = setTimeout(() => { timer = 0; cloud.sync(); }, ms); };

  // 端末のセーブが変わったら呼ばれる
  cloud.changed = () => {
    const l = readLink();
    if (!l) return;
    setLink({ ...l, dirty: true });
    if (cloud.user && !cloud.choice && cloud.state !== 'old' && !(cloud.state === 'ask')) { if (cloud.state === 'ok') set('wait'); later(); }
  };
  // 拠点に戻ったとき：保留にしていた選択があれば出す
  cloud.atHome = () => { if (cloud.state === 'ask' && !cloud.choice && !snoozed) cloud.sync(); };

  // 'local' この端末を残す / 'remote' ネットを残す / 'later' あとで
  cloud.choose = async (which) => {
    const c = cloud.choice;
    if (!c) return;
    cloud.choice = null;
    if (which === 'later') { snoozed = true; return set('ask'); }
    const uid = cloud.user.uid;
    if (which === 'remote') {
      put(KEEP, hooks.raw());
      setLink({ uid, base: c.remote ? c.remote.version : null, dirty: !c.remote, sent: c.remote ? c.remote.by : '' });
      cloud.state = 'sync';
      hooks.replace(c.remote ? c.remote.data : null);
      if (c.remote) return set('ok');
    } else {
      if (c.remote) put(KEEP, c.remote.data);
      setLink({ uid, base: c.remote ? c.remote.version : null, dirty: true, sent: '' });
    }
    set('sync');
    return cloud.sync();
  };
  cloud.resume = () => { snoozed = false; return cloud.sync(); };

  // ---- ログイン ----
  const script = (src) => new Promise((ok, ng) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); ng(new Error('読み込めない')); }; document.head.append(s); });
  // ログインの部品は大きいので、必要になってから読む
  cloud.load = () => {
    if (!cloud.enabled()) return Promise.resolve();
    if (!sdk) {
      set('load');
      sdk = (async () => {
        if (!root.firebase) await script('vendor/firebase-app-compat.js');
        if (!root.firebase.auth) await script('vendor/firebase-auth-compat.js');
        const { apiKey, authDomain, projectId, authEmulator } = EOA.CLOUD;
        if (!root.firebase.apps.length) { root.firebase.initializeApp({ apiKey, authDomain, projectId }); if (authEmulator) root.firebase.auth().useEmulator(authEmulator, { disableWarnings: true }); }
        root.firebase.auth().languageCode = 'ja';
        await new Promise((first) => root.firebase.auth().onAuthStateChanged((u) => {
          cloud.user = u; cloud.choice = null; snoozed = false;
          if (!u) { clearTimeout(timer); timer = 0; set('out', cloud.linked() ? 'ログインが切れました。もう一度ログインすると続きから保存します' : ''); return first(); }
          const l = readLink(); if (l && l.out) setLink({ ...l, out: false });
          cloud.sync().then(first);
        }));
      })().catch(() => { sdk = null; set(cloud.linked() ? 'wait' : 'out', '通信できませんでした。電波のよい所でもう一度開いてください'); });
    }
    return sdk;
  };
  const WHY = {
    'auth/popup-closed-by-user': '', 'auth/cancelled-popup-request': '', 'auth/user-cancelled': '',
    'auth/popup-blocked': 'ログインの画面が止められました。ポップアップを許可するか、SafariやChromeで開いてください',
    'auth/network-request-failed': '通信できませんでした。電波のよい所でもう一度試してください',
    'auth/unauthorized-domain': 'この場所からはログインできません（Firebaseの「承認済みドメイン」に未登録）',
    'auth/operation-not-supported-in-this-environment': 'このアプリの中ではログインできません。SafariやChromeで開いてください',
  };
  // 押した直後に画面を開かないと止められるので、load がすんでから呼ぶ
  cloud.login = async () => {
    if (!root.firebase || !root.firebase.auth) return cloud.load();
    const provider = new root.firebase.auth.GoogleAuthProvider(); provider.setCustomParameters({ prompt: 'select_account' });
    try { await root.firebase.auth().signInWithPopup(provider); } catch (e) { if (!cloud.user) set('out', WHY[e.code] ?? `ログインできませんでした（${e.code || '原因不明'}）`); }
  };
  // 端末のセーブは残し、送るのをやめる。送れていない分は先に送る。
  cloud.logout = async () => {
    if (readLink() && readLink().dirty && cloud.state !== 'ask') await cloud.sync();
    const l = readLink(); if (l) setLink({ ...l, out: true });
    await root.firebase.auth().signOut();
  };
  // ネットのセーブと登録を消す。端末のセーブは残る。
  cloud.remove = async () => {
    if (running) await running;
    const user = cloud.user;
    try { const r = await call('DELETE', doc()); if (r.status !== 200) fail(r); } catch { set('wait', '消せませんでした。電波のよい所でもう一度試してください'); return false; }
    clearTimeout(timer); timer = 0; setLink(null);
    try { await user.delete(); } catch { await root.firebase.auth().signOut(); } // 前のログインから時間がたつと登録は消せないので、ログアウトだけする
    return true;
  };
  cloud.forget = () => { if (!cloud.user) setLink(null); };

  // h：{ raw, replace, canReplace, update, conflict }
  cloud.start = (h) => {
    hooks = h;
    if (!cloud.enabled()) return Promise.resolve();
    cloud.state = 'out';
    root.document.addEventListener('visibilitychange', () => {
      if (!cloud.user) return;
      const l = readLink();
      if (root.document.visibilityState === 'hidden') { if (l && l.dirty && cloud.state === 'wait') cloud.sync(); } else if (cloud.state !== 'ask') cloud.sync();
    });
    root.addEventListener('online', () => { if (cloud.user) { if (cloud.state === 'wait') cloud.sync(); } else if (cloud.linked()) cloud.load(); });
    return cloud.linked() ? cloud.load() : Promise.resolve();
  };
})(typeof window !== 'undefined' ? window : globalThis);
