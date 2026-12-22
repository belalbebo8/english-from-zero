/* ---------------------------------------------------------------
   Analytics bridge. Every event is queued on the phone first
   (localStorage efz-events) and only leaves the device when the
   phone is online and a service is connected here.

   Connected now: GoatCounter (free plan, no cookies, ~3 KB).
   Other option, if it is ever wanted:
     window.EFZ_ANALYTICS = { provider: 'ga4', id: 'G-XXXXXXXXXX' };

   Events sent (event name in the dashboard):
     app_open            فتح التطبيق
     lesson_open-<n>     فتح درس
     mode-<mode>-<n>     الطريقة المستخدمة
     lesson_complete-<n> إتمام درس
     test_start          بداية الاختبار
     test_done           نتيجة الاختبار
     mistakes_open       فتح أخطائي
   --------------------------------------------------------------- */
window.EFZ_ANALYTICS = window.EFZ_ANALYTICS || { provider: 'goatcounter', id: 'englishfromzero' };

(function () {
  var cfg = window.EFZ_ANALYTICS;
  if (!cfg.provider || !cfg.id) return;

  var started = false;
  var queue = [];

  /* his own phone is tagged once (open the app with ?me=1, or sign in with his Google
     account). Those opens are counted on their own path, so they never mix with other
     people's numbers. Nothing changes on screen. */
  var OWNER_KEY = 'efz-owner';
  function isOwner() {
    try {
      if (/(^|[?&])me=1(&|$)/.test(location.search || '')) {
        localStorage.setItem(OWNER_KEY, '1');
        try { history.replaceState(history.state, '', location.pathname + (location.hash || '')); } catch (e) {}
      }
      return localStorage.getItem(OWNER_KEY) === '1';
    } catch (e) { return false; }
  }

  function flush() {
    if (!(window.goatcounter && typeof window.goatcounter.count === 'function')) return;
    while (queue.length) {
      var e = queue.shift();
      try { window.goatcounter.count(e); } catch (err) {}
    }
  }

  function boot() {
    if (started) return;
    started = true;
    if (cfg.provider === 'ga4') {
      var g = document.createElement('script');
      g.async = true;
      g.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(cfg.id);
      document.head.appendChild(g);
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag('js', new Date());
      window.gtag('config', cfg.id, { send_page_view: true, anonymize_ip: true });
    } else if (cfg.provider === 'goatcounter') {
      var s = document.createElement('script');
      s.async = true;
      s.src = 'https://gc.zgo.at/count.js';
      s.setAttribute('data-goatcounter', 'https://' + cfg.id + '.goatcounter.com/count');
      s.onload = flush;
      document.head.appendChild(s);
    }
  }

  function gcEvent(name, title) {
    var payload = { path: name, title: title || name, event: true };
    if (window.goatcounter && typeof window.goatcounter.count === 'function') {
      try { window.goatcounter.count(payload); } catch (e) {}
    } else {
      queue.push(payload);
      if (queue.length > 200) queue.shift();
    }
  }

  function label(ev) {
    var p = ev.p || {}, n = ev.n;
    switch (n) {
      case 'app_open': return isOwner() ? ['app_open-owner', 'فتح التطبيق (جهاز بلال)'] : ['app_open', 'فتح التطبيق'];
      case 'lesson_open': return ['lesson_open-' + p.lesson, 'فتح الدرس ' + p.lesson];
      case 'mode_use': return ['mode-' + p.mode + '-' + p.lesson, 'الطريقة: ' + p.mode + ' (درس ' + p.lesson + ')'];
      case 'lesson_complete': return ['lesson_complete-' + p.lesson, 'خلّص الدرس ' + p.lesson + ' (' + p.mode + ')'];
      case 'test_start': return ['test_start', 'بداية الاختبار'];
      case 'test_done': return ['test_done', 'نتيجة الاختبار: ' + p.pct + '% — ' + p.level];
      case 'mistakes_open': return ['mistakes_open', 'فتح أخطائي (' + p.count + ')'];
      default: return [n, n];
    }
  }

  window.efzSend = function (ev) {
    if (!navigator.onLine) return;
    boot();
    var name = ev.n, p = ev.p || {};
    if (cfg.provider === 'ga4') {
      if (!window.gtag) return;
      window.gtag('event', name, { event_category: 'app', lesson: p.lesson, mode: p.mode, pct: p.pct, level: p.level });
    } else if (cfg.provider === 'goatcounter') {
      var l = label(ev);
      gcEvent(l[0], l[1]);
    }
  };
})();
