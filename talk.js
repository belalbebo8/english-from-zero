/* Open conversation with the coach: free talk, as long as the person wants, any topic.
   The 5-sentence drill stays on its own screen; this one never ends by itself. */
(function () {
  var API = 'https://script.google.com/macros/s/AKfycby6D7vvBn93IW8Tdj9QHaB66IN78zbvaAqJwWQIBE8Q8lx6cXkDrY_PcmAntUWBZV3zkA/exec';
  var KEEP = 14;

  var st = { msgs: [], busy: false, started: false, listening: false, rec: null };

  /* phrases the chips send: answered here, with no request at all, so they cost nothing */
  var CANNED = {
    "I finished lesson 3. Let's talk about my morning.": [
      { t: 'en', s: 'Nice! Lesson 3 is done.' },
      { t: 'en', s: 'So what did you do this morning?' }
    ],
    "Let's talk about my day.": [
      { t: 'en', s: 'Good idea.' },
      { t: 'en', s: 'Tell me, what did you do today?' }
    ],
    "Let's talk about food and restaurants.": [
      { t: 'en', s: 'I love food talk!' },
      { t: 'en', s: 'What is your favourite food?' }
    ],
    "I don't understand. Say it in a simpler way, please.": [
      { t: 'ar', s: 'مفيش مشكلة، هقولها أبسط.' },
      { t: 'en', s: 'OK. I say it slowly. Listen.' }
    ]
  };

  /* who is asking: the Google account when signed in, otherwise this device */
  function deviceId() {
    var k = 'efz-dev', v = '';
    try { v = localStorage.getItem(k) || ''; } catch (e) {}
    if (!v) {
      v = 'd' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
      try { localStorage.setItem(k, v); } catch (e) {}
    }
    return v;
  }
  function who() {
    var uid = '';
    try { uid = localStorage.getItem('efz-uid') || ''; } catch (e) {}
    return uid ? { uid: uid } : { dev: deviceId() };
  }
  function limitText(l) {
    if (!l) return 'المدرّب مشغول دلوقتي. جرّب تاني بعد شوية.';
    if (l.reason === 'guest') return 'خلصت الـ' + (l.cap || 15) + ' رسالة المجانية بتوع النهاردة. اعمل حساب بجوجل (مجاني) وهيطلعلك ' + 60 + ' رسالة كل يوم.';
    if (l.reason === 'app') return 'حصتك من التطبيق كله خلصت النهاردة. ارجع بكرة وكمّل، تقدمك محفوظ.';
    return 'خلصت ' + (l.cap || 60) + ' رسالة النهاردة. ارجع بكرة وكمّل، تقدمك محفوظ.';
  }

  function $(id) { return document.getElementById(id); }
  function log() { return $('tk-log'); }
  function hint(msg) { var h = $('tk-hint'); if (h) h.textContent = msg || ''; }


  /* shown once, before the first message that actually leaves the phone */
  function needNotice() {
    try { return localStorage.getItem('efz-privacy-ok') !== '1'; } catch (e) { return true; }
  }
  function showNotice(next) {
    var d = bubble('bot', [
      { t: 'ar', s: 'قبل ما نبدأ: كلامك هنا بيتبعت لجوجل (Gemini) عن طريق سيرفر التطبيق عشان المدرّب يرد عليك. جوجل في الخطة المجانية بتستخدم المدخلات لتحسين خدماتها وممكن تراجعها مراجعة بشرية. ولو موديل جوجل وقف أو خلصت حصته، ممكن نفس الرسالة تتبعت لموديل مجاني من Cloudflare (مش بيتدرّب على كلامك ومش بيحتفظ بيه).' },
      { t: 'ar', s: 'متكتبش اسمك الحقيقي ولا رقمك ولا عنوانك، ومتبعتش تسجيل فيه كلام خاص. الردود بتتحفظ على السيرفر 6 ساعات بس ومربوطة بحسابك انت، ومفيش حد تاني بيشوفها. والصوت القصير بيتبعت للتفريغ. التفاصيل في صفحة الخصوصية.' }
    ]);
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'tk-chip';
    b.textContent = 'فهمت، كمّل';
    b.addEventListener('click', function () {
      try { localStorage.setItem('efz-privacy-ok', '1'); } catch (e) {}
      if (d && d.parentNode) d.parentNode.removeChild(d);
      hint('اتكلم أو اكتب أي حاجة بالإنجليزي');
      if (next) next();
    });
    d.appendChild(b);
    hint('اقرا الملاحظة الأول');
  }

  function bubble(who, parts) {
    var d = document.createElement('div');
    d.className = 'bub ' + who;
    (parts || []).forEach(function (p) {
      var el = document.createElement('p');
      if (p.t === 'en') el.className = 'en';
      if (p.t === 'muted') el.className = 'note';
      var s = p.s || '';
      var cut = s.indexOf(':');
      if (p.t !== 'en' && p.t !== 'muted' && cut > -1 && /[A-Za-z]/.test(s.slice(cut))) {
        /* Arabic label + English correction: keep the English part left-to-right
           so the browser does not flip the words around */
        el.textContent = s.slice(0, cut + 1) + ' ';
        var sp = document.createElement('span');
        sp.setAttribute('dir', 'ltr');
        sp.style.unicodeBidi = 'isolate';
        sp.textContent = s.slice(cut + 1).trim();
        el.appendChild(sp);
      } else {
        el.textContent = s;
      }
      d.appendChild(el);
    });
    var host = log();
    host.appendChild(d);
    host.scrollTop = host.scrollHeight;
    return d;
  }

  function typing(on) {
    var host = log();
    var old = document.getElementById('tk-typing');
    if (!on) { if (old) old.parentNode.removeChild(old); return; }
    if (old) return;
    var d = document.createElement('div');
    d.id = 'tk-typing';
    d.className = 'bub bot';
    d.innerHTML = '<p class="note">بيكتب…</p>';
    host.appendChild(d);
    host.scrollTop = host.scrollHeight;
  }

  function paint() {
    var b = $('tk-send'), m = $('tk-mic');
    if (b) b.disabled = st.busy;
    if (m) m.disabled = st.busy;
    if (m) m.classList.toggle('listening', !!st.listening);
  }

  function push(role, text) {
    st.msgs.push({ role: role, text: text });
    if (st.msgs.length > KEEP) st.msgs = st.msgs.slice(st.msgs.length - KEEP);
  }

  function send(text) {
    var said = String(text || '').trim();
    if (!said || st.busy) return;
    /* the notice comes first: nothing is shown as sent until the person has read it */
    if (needNotice()) { showNotice(function () { send(said); }); return; }
    var input = $('tk-input');
    if (input) input.value = '';
    bubble('me', [{ t: 'en', s: said }]);
    push('user', said);
    var canned = CANNED[said];
    if (canned) {
      /* a tapped phrase is answered here: no request, nothing taken from the day's allowance */
      bubble('bot', canned);
      var back = '';
      canned.forEach(function (l) { if (l.t === 'en') back += (back ? ' ' : '') + l.s; });
      push('model', back || canned[0].s);
      hint('من غير ما تاخد من حصتك');
      return;
    }
    ask();
  }

  /* the free model is busy now and then: one quiet retry, then an honest message */
  function askOnce(tries) {
    var ctx = '';
    try { ctx = window.EFZ_LESSON_TITLE ? window.EFZ_LESSON_TITLE() : ''; } catch (e) {}
    return fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({ mode: 'talk', messages: st.msgs, context: ctx ? { lesson: ctx } : null }, who()))
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.limit) return j;
      if ((!j || j.error || !j.lines || !j.lines.length) && tries > 0) {
        return new Promise(function (res) { setTimeout(res, 1800); }).then(function () {
          return askOnce(tries - 1);
        });
      }
      return j;
    });
  }

  function ask() {
    st.busy = true;
    paint();
    typing(true);
    hint('بيفكر…');
    askOnce(1).then(function (j) {
      typing(false);
      st.busy = false;
      paint();
      if (j && j.limit) {
        hint('خلصت رسايل النهاردة');
        limitBubble(j.limit);
        return;
      }
      hint('اتكلم أو اكتب أي حاجة بالإنجليزي');
      if (!j || j.error || !j.lines || !j.lines.length) {
        bubble('bot', [{ t: 'ar', s: 'المدرّب مشغول دلوقتي. جرّب تاني بعد شوية.' }]);
        return;
      }
      bubble('bot', j.lines);
      if (typeof j.left === 'number') hint('فاضل لك ' + j.left + ' رسالة النهاردة');
      var said = '';
      j.lines.forEach(function (l) { if (l.t === 'en') said += (said ? ' ' : '') + l.s; });
      push('model', said || j.lines[0].s);
    }).catch(function () {
      typing(false);
      st.busy = false;
      paint();
      hint('النت قطع. جرّب تاني.');
      bubble('bot', [{ t: 'ar', s: 'النت قطع. جرّب تاني.' }]);
    });
  }

  /* the day's allowance ran out: say it plainly, and point a guest at the account */
  function limitBubble(l) {
    var d = bubble('bot', [{ t: 'ar', s: limitText(l) }]);
    if (l && l.reason === 'guest') {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tk-chip';
      b.textContent = 'سجّل بجوجل';
      b.addEventListener('click', function () {
        try { if (window.EFZ_NAV) window.EFZ_NAV.show('home'); } catch (e) {}
        var cta = document.getElementById('account-cta');
        if (cta) setTimeout(function () { try { cta.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {} }, 350);
      });
      d.appendChild(b);
    }
    var host = log();
    if (host) host.scrollTop = host.scrollHeight;
  }

  /* voice: speech recognition where it works, a recording sent to the backend everywhere
     else (iPhone Safari, the app's webview) */
  function sr() {
    var S = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!S) return null;
    if (/iPhone|iPad|iPod/.test(navigator.userAgent || '')) return null;
    return S;
  }

  function micTap() {
    if (st.busy) return;
    if (needNotice()) { showNotice(null); return; }
    if (st.listening) {
      try { if (st.rec && st.rec.stop) st.rec.stop(); } catch (e) {}
      try { if (window.EFZREC) EFZREC.stop(); } catch (e) {}
      return;
    }
    var S = sr();
    if (S) { listenSr(S); return; }
    if (window.EFZREC && EFZREC.ok()) {
      hint('الرسالة الصوتية بتاخد محاولة واحدة من حصتك');
      listenRec();
      return;
    }
    hint('المايك مش شغال هنا. استخدم مايك الكيبورد واكتب.');
    try { $('tk-input').focus(); } catch (e) {}
  }

  function listenSr(S) {
    var rec;
    try { rec = new S(); } catch (e) { hint('المايك مش عارف يبدأ. اكتب إجابتك.'); return; }
    st.rec = rec;
    rec.lang = 'en-US';
    rec.interimResults = true;
    rec.continuous = false;
    var finalText = '';
    rec.onstart = function () { st.listening = true; paint(); hint('بسمعك… اتكلم'); };
    rec.onresult = function (ev) {
      var t = '';
      for (var i = ev.resultIndex; i < ev.results.length; i++) t += ev.results[i][0].transcript;
      finalText = t;
      var live = $('tk-live');
      if (live) live.textContent = t;
    };
    rec.onerror = function (ev) {
      var c = (ev && ev.error) || '';
      if (c === 'aborted') return;
      if (c === 'not-allowed' || c === 'service-not-allowed') hint('المايك مرفوض. اسمح للموقع بالمايك أو اكتب.');
      else if (c === 'no-speech') hint('مسعتش صوت. جرّب تاني.');
      else hint('المايك وقف. جرّب تاني أو اكتب.');
    };
    rec.onend = function () {
      st.listening = false;
      paint();
      var live = $('tk-live');
      if (live) live.textContent = '';
      var said = String(finalText || '').trim();
      if (said) send(said);
      else if (!st.busy) hint('مسعتش حاجة. جرّب تاني أو اكتب.');
    };
    try { rec.start(); } catch (e) { hint('المايك مش عارف يبدأ. اكتب إجابتك.'); }
  }

  function listenRec() {
    st.listening = true;
    paint();
    hint('بسمعك… اتكلم، وهيقف لوحده لما تسكت');
    var ctx = '';
    try { ctx = window.EFZ_LESSON_TITLE ? window.EFZ_LESSON_TITLE() : ''; } catch (e) {}
    /* one request does the transcribing and the answer, so the wait after he stops is one
       round trip instead of two */
    EFZREC.listen(10000, { voice: true, messages: st.msgs, context: ctx ? { lesson: ctx } : null }).then(function (r) {
      st.listening = false;
      paint();
      if (r && r.limit) {
        hint('خلصت رسايل النهاردة');
        limitBubble(r.limit);
        return;
      }
      if (r && r.err) {
        if (r.err === 'perm') hint('المايك مرفوض. اسمح للموقع بالمايك، أو اكتب.');
        else if (r.err === 'net' || r.err === 'stt') hint('النت قطع التسجيل. جرّب تاني أو اكتب.');
        else if (r.err === 'short') hint('التسجيل مااشتغلش. دوس على المايك واتكلم على طول، أو اكتب.');
        else hint('مش قادر أستخدم المايك هنا. اكتب إجابتك.');
        return;
      }
      var said = String((r && r.text) || '').trim();
      if (!said) { hint('مسعتش حاجة. قرّب المايك واتكلم أوضح، أو استخدم مايك الكيبورد.'); return; }
      bubble('me', [{ t: 'en', s: said }]);
      push('user', said);
      if (r.lines && r.lines.length) {
        bubble('bot', r.lines);
        if (typeof r.left === 'number') hint('فاضل لك ' + r.left + ' رسالة النهاردة');
        var back = '';
        r.lines.forEach(function (l) { if (l.t === 'en') back += (back ? ' ' : '') + l.s; });
        push('model', back || r.lines[0].s);
        return;
      }
      /* the words came back but the answer did not: ask for it the normal way */
      ask();
    });
  }

  function enter() {
    if (!st.started) {
      st.started = true;
      bubble('bot', [
        { t: 'ar', s: 'اتكلم براحتك في أي موضوع. أنا هرد عليك بإنجليزي بسيط، ولو غلطت في حاجة هقولها على طول.' },
        { t: 'en', s: 'Hi! Tell me about your day.' }
      ]);
      push('model', 'Hi! Tell me about your day.');
    }
    paint();
    hint('اتكلم أو اكتب أي حاجة بالإنجليزي');
  }

  function wire() {
    var sendBtn = $('tk-send'), input = $('tk-input'), mic = $('tk-mic');
    if (sendBtn) sendBtn.addEventListener('click', function () { send(input && input.value); });
    if (input) input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); send(this.value); }
    });
    if (mic) mic.addEventListener('click', micTap);
    Array.prototype.forEach.call(document.querySelectorAll('.tk-chip'), function (c) {
      c.addEventListener('click', function () {
        if (c.getAttribute('data-go')) return;
        if (c.getAttribute('data-toggle-noupload')) { toggleNoUpload(c); return; }
        send(c.getAttribute('data-say') || c.textContent);
      });
    });
    paintNoUpload();
  }

  /* practice that never leaves the phone: the drill checks the sentence on the device */
  function noUploadOn() {
    try { return localStorage.getItem('efz-noupload') === '1'; } catch (e) { return false; }
  }
  function paintNoUpload() {
    var c = $('tk-noupload');
    if (!c) return;
    c.textContent = noUploadOn() ? 'من غير رفع ✓' : 'تمرين من غير رفع';
    c.classList.toggle('is-on', noUploadOn());
  }
  function toggleNoUpload(c) {
    var on = !noUploadOn();
    try { if (on) localStorage.setItem('efz-noupload', '1'); else localStorage.removeItem('efz-noupload'); } catch (e) {}
    paintNoUpload();
    if (on) {
      bubble('bot', [
        { t: 'ar', s: 'الوضع ده من غير رفع: افتح «تمرين 5 جمل» وهتلاقي المايك مقفول، والتصحيح بيحصل على الموبايل. مفيش رسايل ولا صوت بيطلعوا للنت.' },
        { t: 'ar', s: 'عايز ترجع للمحادثة الذكية؟ دوس على نفس الزرار تاني.' }
      ]);
      hint('وضع من غير رفع شغّال');
    } else {
      bubble('bot', [{ t: 'ar', s: 'رجعت المحادثة الذكية: الرسايل بتتبعت لجوجل تاني عشان المدرّب يرد.' }]);
      hint('اتكلم أو اكتب أي حاجة بالإنجليزي');
    }
  }

  window.EFZTALK = { enter: enter };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
})();
