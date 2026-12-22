/* "new version" banner: shows only inside the app, and only when the installed build is
   older than the latest one published. Edit LATEST on each release; nothing else here
   needs touching. */
(function () {
  var LATEST = 112;

  var UA = navigator.userAgent || '';
  if (UA.indexOf('EFZApp/') < 0) {
    return; /* the browser on the site: no banner, it is always the newest */
  }

  function currentCode() {
    try {
      if (window.EFZAndroid && typeof window.EFZAndroid.appVersion === 'function') {
        var v = parseInt(String(window.EFZAndroid.appVersion()), 10);
        if (v > 0) {
          return v;
        }
      }
    } catch (e) {}
    var m = UA.match(/EFZApp\/(\d+)/);
    if (m) {
      return parseInt(m[1], 10);
    }
    return 0; /* shells that only say EFZApp/1.0 carry no build number */
  }

  var APK_URL = 'https://english-from-zero.surge.sh/app/efz.apk';
  var GET_URL = 'https://english-from-zero.surge.sh/get/?from=app-update';

  function hasBridge() {
    try {
      return !!(window.EFZAndroid && typeof window.EFZAndroid.openUrl === 'function');
    } catch (e) {
      return false;
    }
  }

  /* old shells (before v111) cannot open the browser or download anything: their webview
     has no bridge for it and no download listener. The only thing that works there is
     handing the person the link to paste into the browser. */
  function sheet() {
    if (document.getElementById('efz-update-sheet')) {
      return;
    }
    var wrap = document.createElement('div');
    wrap.id = 'efz-update-sheet';
    wrap.dir = 'rtl';
    wrap.innerHTML =
      '<div class="efz-sheet-box">' +
      '<b>نزّل النسخة الجديدة من المتصفح</b>' +
      '<p>التنزيل جوه التطبيق مش مدعوم في نسختك الحالية. انسخ اللينك، افتحه في المتصفح، ونزّل. أو اكتب في المتصفح: english-from-zero.surge.sh/get</p>' +
      '<input class="efz-sheet-link" readonly>' +
      '<div class="efz-sheet-actions">' +
      '<button type="button" class="efz-sheet-copy">انسخ اللينك</button>' +
      '<button type="button" class="efz-sheet-close">تمام</button>' +
      '</div>' +
      '<p class="efz-sheet-note"></p>' +
      '</div>';
    document.body.appendChild(wrap);
    var input = wrap.querySelector('.efz-sheet-link');
    input.value = APK_URL;
    var note = wrap.querySelector('.efz-sheet-note');
    wrap.querySelector('.efz-sheet-close').addEventListener('click', function () {
      wrap.parentNode.removeChild(wrap);
    });
    wrap.querySelector('.efz-sheet-copy').addEventListener('click', function () {
      input.focus();
      input.select();
      input.setSelectionRange(0, input.value.length);
      var ok = false;
      try {
        ok = document.execCommand('copy');
      } catch (e) {
        ok = false;
      }
      note.textContent = ok
        ? 'اتنسخ. افتح المتصفح والصقه في شريط العنوان.'
        : 'اتحدد اللينك — اضغط مطوّل عليه وانسخه.';
    });
  }

  function openDownload() {
    if (hasBridge()) {
      try {
        window.EFZAndroid.openUrl(GET_URL);
        return;
      } catch (e) {}
    }
    sheet();
  }

  function show() {
    if (document.getElementById('efz-update')) {
      return;
    }
    var bar = document.createElement('div');
    bar.id = 'efz-update';
    bar.dir = 'rtl';
    var txt = document.createElement('span');
    txt.className = 'efz-update-txt';
    txt.textContent = hasBridge() ? 'فيه نسخة أحدث من التطبيق' : 'نزّل نسخة أحدث من التطبيق';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'efz-update-btn';
    btn.textContent = 'نزّلها';
    btn.addEventListener('click', openDownload);
    bar.appendChild(txt);
    bar.appendChild(btn);
    document.body.appendChild(bar);
  }

  function check() {
    var cur = currentCode();
    if (!cur) {
      return;
    }
    if (LATEST > cur) {
      show();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', check);
  } else {
    check();
  }
})();
