/* Google sign-in and per-user progress, on Firebase (free Spark plan).
 *
 * Loaded after app.js. While firebase-config.js still holds its placeholders the whole
 * feature stays invisible and the app behaves exactly as it does today: no chip, no
 * screen, no network, no SDK download.
 *
 * Local storage stays the source of truth for the running app. Signing in merges what is
 * on the device with what is in the user's Firestore document, writes the union back to
 * both, and from then on every change is mirrored to the document.
 */
(function () {
  'use strict';

  var CFG = window.EFZ_FIREBASE || {};
  var READY = !!window.EFZ_FIREBASE_READY;
  var SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';

  /* the keys that carry a learner's progress; device settings stay on the device */
  var SYNC = ['efz-done', 'efz-mode-done', 'efz-mistakes', 'efz-lvlpass', 'efz-days', 'efz-rate', 'efz-clean', 'efz-lesson'];
  var GUEST = 'efz-guest-backup';   /* the guest profile, kept while someone is signed in */
  var RELOADED = 'efz-auth-reloaded';

  var auth = null, db = null, user = null, docRef = null, sdk = null;
  var applying = false, pushTimer = 0, started = false, lastError = '';

  function $(id) { return document.getElementById(id); }
  function raw(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function setRaw(k, v) {
    try {
      if (v === null || v === undefined) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    } catch (e) {}
  }
  function jget(k) { try { return JSON.parse(raw(k) || 'null'); } catch (e) { return null; } }
  function isObj(v) { return v && typeof v === 'object' && !Array.isArray(v); }

  /* ---------- the merge: local and remote, per key, by shape ---------- */

  function mergeDone(a, b) {
    var out = {};
    [a || {}, b || {}].forEach(function (m) {
      Object.keys(m).forEach(function (k) {
        var v = m[k];
        if (!(k in out)) { out[k] = v; return; }
        /* keep the earliest finish: the day the lesson was first done */
        var x = Number(out[k]) || 0, y = Number(v) || 0;
        out[k] = (x && y) ? Math.min(x, y) : (x || y);
      });
    });
    return out;
  }

  function mergeModes(a, b) {
    var out = {};
    [a || {}, b || {}].forEach(function (m) {
      Object.keys(m).forEach(function (k) {
        var src = isObj(m[k]) ? m[k] : {};
        out[k] = out[k] || {};
        Object.keys(src).forEach(function (mode) { out[k][mode] = 1; });
      });
    });
    return out;
  }

  function mergeMistakes(a, b) {
    var out = {};
    [a || {}, b || {}].forEach(function (m) {
      Object.keys(m).forEach(function (k) {
        var r = m[k];
        if (!isObj(r)) return;
        var cur = out[k];
        if (!cur) { out[k] = r; return; }
        var newer = (Number(r.added) || 0) >= (Number(cur.added) || 0) ? r : cur;
        var older = newer === r ? cur : r;
        out[k] = {
          lesson: newer.lesson || older.lesson,
          id: newer.id || older.id,
          en: newer.en || older.en,
          ar: newer.ar || older.ar,
          mode: newer.mode || older.mode,
          wrong: newer.wrong || older.wrong,
          trap: newer.trap || older.trap,
          added: newer.added || older.added,
          count: Math.max(Number(cur.count) || 0, Number(r.count) || 0),
          correct: Math.max(Number(cur.correct) || 0, Number(r.correct) || 0),
          stage: Math.max(Number(cur.stage) || 0, Number(r.stage) || 0),
          /* the sooner review wins, so a merge can only bring a word back sooner */
          due: Math.min(Number(cur.due) || Infinity, Number(r.due) || Infinity) || undefined
        };
        if (out[k].due === undefined) delete out[k].due;
      });
    });
    return out;
  }

  function mergeLevels(a, b) {
    var out = {};
    [a || {}, b || {}].forEach(function (m) {
      Object.keys(m).forEach(function (k) {
        var x = m[k] || {}, cur = out[k];
        if (!cur) { out[k] = { pct: Number(x.pct) || 0, at: Number(x.at) || 0 }; return; }
        var best = (Number(x.pct) || 0) > (Number(cur.pct) || 0) ? x : cur;
        out[k] = { pct: Number(best.pct) || 0, at: Math.min(Number(cur.at) || Infinity, Number(x.at) || Infinity) };
        if (!isFinite(out[k].at)) out[k].at = 0;
      });
    });
    return out;
  }

  function dayTime(s) {
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(s || ''));
    return m ? new Date(+m[1], +m[2] - 1, +m[3]).getTime() : 0;
  }

  function mergeDays(a, b) {
    var x = isObj(a) ? a : {}, y = isObj(b) ? b : {};
    if (!x.last && !y.last) return { n: Math.max(x.n || 0, y.n || 0), best: Math.max(x.best || 0, y.best || 0) };
    var newer = dayTime(y.last) > dayTime(x.last) ? y : x;
    return {
      n: Math.max(x.n || 0, y.n || 0),
      best: Math.max(x.best || 0, y.best || 0),
      last: newer.last
    };
  }

  function mergeValue(key, a, b) {
    if (a === null || a === undefined) return b;
    if (b === null || b === undefined) return a;
    switch (key) {
      case 'efz-done': return JSON.stringify(mergeDone(a, b));
      case 'efz-mode-done': return JSON.stringify(mergeModes(a, b));
      case 'efz-mistakes': return JSON.stringify(mergeMistakes(a, b));
      case 'efz-lvlpass': return JSON.stringify(mergeLevels(a, b));
      case 'efz-days': return JSON.stringify(mergeDays(a, b));
      case 'efz-rate': return String(Math.max(Number(a) || 0, Number(b) || 0));
      case 'efz-clean': return (String(a) === '1' || String(b) === '1') ? '1' : a;
      case 'efz-lesson': return String(Math.max(Number(a) || 0, Number(b) || 0) || a);
      default: return a;
    }
  }

  /* raw strings in, raw strings out, so nothing here depends on how app.js serialises */
  function mergeProgress(local, remote) {
    var out = {};
    SYNC.forEach(function (k) {
      var a = local ? local[k] : null, b = remote ? remote[k] : null;
      if (a === null || a === undefined) { if (b !== null && b !== undefined) out[k] = b; return; }
      if (b === null || b === undefined) { out[k] = a; return; }
      var pa, pb;
      try { pa = JSON.parse(a); } catch (e) { pa = a; }
      try { pb = JSON.parse(b); } catch (e) { pb = b; }
      out[k] = mergeValue(k, pa, pb);
    });
    return out;
  }

  function snapshot() {
    var out = {};
    SYNC.forEach(function (k) { var v = raw(k); if (v !== null) out[k] = v; });
    return out;
  }

  function applySnapshot(obj) {
    applying = true;
    SYNC.forEach(function (k) { setRaw(k, obj && k in obj ? obj[k] : null); });
    applying = false;
  }

  /* ---------- mirror local changes to the document ---------- */

  function schedulePush() {
    if (!user || !docRef || applying) return;
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(pushNow, 1200);
  }

  function pushNow() {
    if (!user || !docRef || !sdk) return;
    var data = snapshot();
    var payload = { app: 'efz', updatedAt: sdk.fs.serverTimestamp(), progress: {} };
    SYNC.forEach(function (k) {
      /* a key the learner cleared (reset) is removed on the server too */
      payload.progress[k] = (k in data) ? data[k] : sdk.fs.deleteField();
    });
    return sdk.fs.setDoc(docRef, payload, { merge: true }).then(function () {
      lastError = '';
    }).catch(function (e) {
      lastError = (e && (e.code || e.message)) || 'error';
      status('مش قادر يحفظ دلوقتي — جرّب تاني');
    });
  }

  /* every write app.js makes goes through here as well */
  function watchWrites() {
    var setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      setItem.apply(this, arguments);
      if (this !== window.localStorage) return;
      if (applying) return;
      if (SYNC.indexOf(k) >= 0) schedulePush();
    };
  }

  /* ---------- firebase ---------- */

  function loadSdk() {
    if (sdk) return Promise.resolve(sdk);
    return Promise.all([
      import(SDK + 'firebase-app.js'),
      import(SDK + 'firebase-auth.js'),
      import(SDK + 'firebase-firestore.js')
    ]).then(function (m) {
      sdk = { app: m[0], auth: m[1], fs: m[2] };
      return sdk;
    });
  }

  function start() {
    if (started) return Promise.resolve();
    started = true;
    return loadSdk().then(function (s) {
      var app = s.app.initializeApp(CFG);
      auth = s.auth.getAuth(app);
      db = s.fs.getFirestore(app);
      s.auth.onAuthStateChanged(auth, function (u) {
        user = u || null;
        /* the app asks the backend for the day's allowance under this id */
        try {
          if (user) {
            localStorage.setItem('efz-uid', String(user.uid || ''));
            localStorage.setItem('efz-uname', String(user.email || ''));
          } else {
            localStorage.removeItem('efz-uid');
            localStorage.removeItem('efz-uname');
          }
        } catch (e) {}
        /* his own account marks this device, so his opens are counted apart from everyone else's */
        try { if (user && String(user.email || '').toLowerCase() === 'belalbebo825@gmail.com') localStorage.setItem('efz-owner', '1'); } catch (e) {}
        docRef = user ? s.fs.doc(db, 'users', user.uid) : null;
        paint();
        if (user) return afterSignIn();
      });
      return s.auth.getRedirectResult(auth).catch(function () {});
    }).catch(function (e) {
      started = false;
      status('مش قادر أوصل لجوجل — اتأكد من النت وجرّب تاني');
    });
  }

  /* first thing after a sign-in: pull the document, merge it with this device, save both */
  function afterSignIn() {
    if (!docRef || !sdk) return;
    /* the first screen is behind us now: an account is connected */
    try {
      localStorage.setItem('efz-welcomed', '1');
      localStorage.setItem('efz-welcome2', '1');
      localStorage.setItem('efz-welcome3', '1');
    } catch (e) {}
    /* the profile that was on this device before any account touched it, so signing out
       can put the device back the way it was */
    if (raw(GUEST) === null) setRaw(GUEST, JSON.stringify(snapshot()));
    sdk.fs.getDoc(docRef).then(function (snap) {
      var remote = (snap.exists() && snap.data() && snap.data().progress) || null;
      var merged = mergeProgress(snapshot(), remote);
      var changed = false;
      SYNC.forEach(function (k) {
        var before = raw(k), after = k in merged ? merged[k] : null;
        if (before !== after) changed = true;
      });
      applySnapshot(merged);
      pushNow();
      if (changed && !sessionStorage.getItem(RELOADED)) {
        sessionStorage.setItem(RELOADED, '1');
        /* come back to the app's first screen, not to the account screen and not to
           whatever was open before the sign-in */
        try { history.replaceState(null, '', location.pathname + location.search + '#home'); } catch (e) {}
        location.reload();
        return;
      }
      /* signed in: always land on the first screen so the person can look around */
      if (window.EFZ_NAV && window.EFZ_NAV.show) {
        window.EFZ_NAV.show('home');
        try { history.replaceState({ s: 'home' }, '', '#home'); } catch (e) {}
      }
    }).catch(function (e) {
      lastError = 'signin-read: ' + ((e && (e.code || e.message)) || 'error');
      status('دخلت، بس مش قادر أجيب تقدمك دلوقتي');
    });
  }

  function signIn() {
    status('');
    /* inside the Android app the Google page refuses to run in an embedded webview, so
       the app signs in natively and hands the id token back through nativeToken() */
    if (window.EFZAndroid && typeof window.EFZAndroid.googleSignIn === 'function') {
      var started = false;
      try { started = window.EFZAndroid.googleSignIn() === true; } catch (e) { started = false; }
      /* the app hands the token back through nativeToken(); if it cannot run the flow we
         carry on with the web one instead of leaving the button dead */
      if (started) return;
    }
    /* an app built before the native sign-in existed has no way to sign in from inside its
       own webview: Google refuses its page there. point at the new build instead of opening
       a window that cannot work. */
    if (!window.EFZAndroid && /EFZApp\//.test(navigator.userAgent || '')) {
      status('تسجيل الدخول محتاج نسخة أحدث من التطبيق — نزّلها من صفحة التحميل: english-from-zero.surge.sh/get');
      return;
    }
    webSignIn();
  }

  /* iphone/ipad: safari there cannot read the result of the redirect way, so that is
     never used as the fallback - the person is pointed at the browser instead */
  function isIOS() {
    var ua = navigator.userAgent || '';
    if (/iPhone|iPad|iPod/.test(ua)) return true;
    return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  }

  /* the normal web flow: a popup, opened straight from the tap.
     nothing is awaited before it, because safari drops the tap on the way and then
     blocks the window */
  function webSignIn() {
    status('');
    if (!auth || !sdk) {
      /* the first second after opening the app: the sdk is still on its way */
      status('بنجهّز الدخول… دوس على زرار جوجل تاني بعد لحظة');
      start();
      return;
    }
    var provider = new sdk.auth.GoogleAuthProvider();
    sdk.auth.signInWithPopup(auth, provider).catch(function (e) {
      var code = (e && e.code) || '';
      /* a newer attempt superseded this one, or the window was closed */
      if (code === 'auth/cancelled-popup-request' || code === 'auth/popup-closed-by-user') return;
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        if (isIOS()) {
          status(navigator.standalone
            ? 'سجّل الدخول من سفاري نفسه (مش من الشاشة الرئيسية) — بعدها التطبيق بيلاقي حسابك'
            : 'سفاري منع النافذة — دوس على زرار جوجل تاني');
          return;
        }
        /* android and desktop: the redirect way still reads its own result there */
        return sdk.auth.signInWithRedirect(auth, provider);
      }
      lastError = 'signin: ' + code;
      status('الدخول مشتغلش — جرّب تاني');
    });
    if (isIOS()) {
      setTimeout(function () {
        if (!user) status('لو النافذة قعدت من غير ما ترجع، افتح الموقع في سفاري وسجّل الدخول من هناك');
      }, 25000);
    }
  }

  /* wipe what the server holds about this account, then leave the device as it was.
     no reload: the account screen stays put so the person sees the confirmation. */
  function deleteMyData() {
    if (!user || !docRef || !sdk) return;
    status('بيمسح بياناتك...');
    if (pushTimer) { clearTimeout(pushTimer); pushTimer = 0; }
    var backup = jget(GUEST);
    return sdk.fs.deleteDoc(docRef).then(function () {
      return sdk.auth.signOut(auth).then(function () {
        applySnapshot(backup || {});
        sessionStorage.removeItem(RELOADED);
        paint();
        status('اتمسحت بياناتك من السيرفر.');
      });
    }).catch(function (e) {
      lastError = 'delete: ' + ((e && (e.code || e.message)) || 'error');
      status('مش قادر أمسح دلوقتي — جرّب تاني');
    });
  }

  /* the app calls this with the id token it got from Google */
  function nativeToken(idToken) {
    if (!idToken) { status('الدخول مشتغلش — جرّب تاني'); return Promise.resolve(); }
    return start().then(function () {
      var cred = sdk.auth.GoogleAuthProvider.credential(idToken);
      return sdk.auth.signInWithCredential(auth, cred);
    }).catch(function () { status('الدخول مشتغلش — جرّب تاني'); });
  }

  function signOutNow() {
    if (!auth) return;
    /* the guest profile comes back when the account leaves this device */
    var backup = jget(GUEST);
    if (pushTimer) { clearTimeout(pushTimer); pushNow(); }
    sdk.auth.signOut(auth).then(function () {
      applySnapshot(backup || {});
      sessionStorage.removeItem(RELOADED);
      location.reload();
    });
  }

  /* ---------- the screen ---------- */

  function status(msg) {
    var el = $('login-note');
    if (el) el.textContent = msg || '';
    /* the welcome screen carries the same message: that is where sign-in now starts */
    var wn = $('w-note');
    if (wn) wn.textContent = msg || '';
  }

  function paint() {
    var chip = $('account-chip');
    if (chip) {
      chip.hidden = !READY;
      var name = user && user.displayName ? String(user.displayName).split(' ')[0] : '';
      chip.textContent = user ? (name || 'حسابك') : 'الحساب';
      chip.classList.toggle('on', !!user);
    }
    var wacc = $('w-account');
    if (wacc) wacc.hidden = !READY || !!user;
    var ctas = document.querySelectorAll('.account-cta');
    for (var ci = 0; ci < ctas.length; ci++) ctas[ci].hidden = !READY || !!user;
    var out = $('login-out'), inn = $('login-in');    if (out && inn) {
      out.hidden = !user;
      inn.hidden = !!user;
      if (user) {
        var who = $('login-who');
        if (who) who.textContent = user.displayName || user.email || '';
      }
    }
  }

  function openLogin() {
    if (!READY) return;
    if (window.EFZ_NAV && window.EFZ_NAV.show) window.EFZ_NAV.show('login');
    paint();
    start();
  }

  function wire() {
    /* the account screen is reachable by hash like any other, but with no config yet it
       must not be a dead end */
    if (!READY) {
      if (location.hash === '#login' && window.EFZ_NAV) window.EFZ_NAV.show('home');
      return;
    }
    var chip = $('account-chip');
    if (chip) chip.addEventListener('click', openLogin);
    var ctas = document.querySelectorAll('.account-cta');
    for (var ci = 0; ci < ctas.length; ci++) ctas[ci].addEventListener('click', openLogin);
    if ($('w-account')) $('w-account').addEventListener('click', openLogin);
    if ($('login-google')) $('login-google').addEventListener('click', signIn);
    if ($('login-skip')) $('login-skip').addEventListener('click', function () {
      if (window.EFZ_NAV && window.EFZ_NAV.show) window.EFZ_NAV.show('home');
    });
    if ($('login-out-btn')) $('login-out-btn').addEventListener('click', signOutNow);
    if ($('login-delete')) $('login-delete').addEventListener('click', function () {
      var box = $('delete-confirm');
      if (box) box.hidden = false;
    });
    if ($('delete-no')) $('delete-no').addEventListener('click', function () {
      var box = $('delete-confirm');
      if (box) box.hidden = true;
    });
    if ($('delete-yes')) $('delete-yes').addEventListener('click', function () {
      var box = $('delete-confirm');
      if (box) box.hidden = true;
      deleteMyData();
    });
    watchWrites();
    paint();
    /* another device may have moved on while this one was in the background */
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState !== 'visible' || !user || !docRef || !sdk) return;
      sdk.fs.getDoc(docRef).then(function (snap) {
        var remote = (snap.exists() && snap.data() && snap.data().progress) || null;
        if (!remote) return;
        var merged = mergeProgress(snapshot(), remote);
        var changed = false;
        SYNC.forEach(function (k) { if (raw(k) !== (k in merged ? merged[k] : null)) changed = true; });
        if (!changed) return;
        /* take the other device's progress in, but never reload under a lesson in progress */
        applySnapshot(merged);
        pushNow();
      }).catch(function () {});
    });
    start();
  }

  /* kept for testing the merge on its own */
  window.EFZAuth = {
    ready: READY,
    merge: mergeProgress,
    snapshot: snapshot,
    signIn: signIn,
    signOut: signOutNow,
    nativeToken: nativeToken,
    nativeFailed: function () { webSignIn(); },
    open: openLogin,
    push: pushNow,
    state: function () { return { user: !!user, docRef: !!docRef, db: !!db, sdk: !!sdk, lastError: lastError }; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
})();
