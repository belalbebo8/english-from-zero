(function () {
  'use strict';

  var APP_VER = 'efz-v129';
  var L = window.LESSON;
  var items = L.items;
  var N = items.length;

  /* ---------- course ---------- */
  var COURSE = window.COURSE || { lessons: [], traps: {} };

  /* every audio URL carries the build number: a new build can never be handed an old
     clip from the browser's HTTP cache or from an older service-worker cache */
  (function () {
    function vurl(u) { return u ? (u.indexOf('?') >= 0 ? u : u + '?v=' + APP_VER) : u; }
    function fix(map) {
      if (!map) return;
      Object.keys(map).forEach(function (k) { if (typeof map[k] === 'string') map[k] = vurl(map[k]); });
    }
    var C0 = window.COURSE || {};
    (C0.lessons || []).forEach(function (L2) {
      (L2.items || []).forEach(function (it) { fix(it.audio); });
      (L2.vocab || []).forEach(function (v2) { fix(v2.audio); });
    });
    var V0 = window.VOCAB || {};
    (V0.items || []).forEach(function (it) { fix(it.audio); });
    var Z0 = window.ZERO || {};
    (Z0.letters || []).forEach(function (x) { fix(x.audio); });
    (Z0.words || []).forEach(function (x) { fix(x.audio); });
    (Z0.steps || []).forEach(function (x) { fix(x.audio); });
    var I0 = window.INTRO || {};
    (I0.blocks || []).forEach(function (b) {
      (b.items || []).forEach(function (it) { fix(it.audio); });
      (b.pairs || []).forEach(function (pr) { fix(pr.q_audio); fix(pr.a_audio); });
    });
  })();
  var lessonNo = parseInt(load('efz-lesson') || '1', 10);
  if (!(lessonNo >= 1 && lessonNo <= COURSE.lessons.length)) lessonNo = 1;

  var curLevel = 1;
  function levelOf(no) { var L = COURSE.lessons[no - 1]; return L ? (L.level || 1) : 1; }
  function levelLessons(lv) { return (COURSE.lessons || []).filter(function (L) { return (L.level || 1) === lv; }); }
  function posInLevel(no) { var lv = levelOf(no), c = 0; for (var i = 0; i < no; i++) { if ((COURSE.lessons[i].level || 1) === lv) c++; } return c; }
  var LVL_ORD = ['', 'الأول', 'التاني', 'التالت', 'الرابع', 'الخامس', 'السادس'];
  function lvlName(lv) { return 'المستوى ' + (LVL_ORD[lv] || ar(lv)); }
  function lvlMeta(lv) {
    var ls = COURSE.levels || [];
    for (var i = 0; i < ls.length; i++) { if (ls[i].n === lv) return ls[i]; }
    return null;
  }
  function lvlPassed() {
    try { return JSON.parse(load('efz-lvlpass') || '{}') || {}; } catch (e) { return {}; }
  }
  function setLvlPassed(lv, pct) {
    var o = lvlPassed();
    o[lv] = { pct: pct, at: Date.now() };
    store('efz-lvlpass', JSON.stringify(o));
  }
  function nextInLevel(no) { var lv = levelOf(no); for (var n = no + 1; n <= COURSE.lessons.length; n++) { if (levelOf(n) === lv) return n; } return 0; }
  function lessonLabel(no) { return 'الدرس ' + ar(posInLevel(no)) + (levelOf(no) === 2 ? ' · المستوى التاني' : ''); }
  if (COURSE.lessons.length) { items = COURSE.lessons[lessonNo - 1].items; N = items.length; }
  function lesson() {
    return COURSE.lessons[lessonNo - 1] || { title: '', sub: '', items: items, vocab: [], trap: null };
  }
  function setLesson(no) {
    if (!(no >= 1 && no <= COURSE.lessons.length)) return;
    pauseAll();
    lessonNo = no;
    store('efz-lesson', String(no));
    items = COURSE.lessons[no - 1].items;
    N = items.length;
    state.read.i = 0; state.read.playing = false;
    state.dict.i = 0; state.dict.correct = 0; state.dict.attempts = 0; state.dict.answered = false; state.dict.review = null;
    state.listen.i = 0; state.listen.playing = false;
  }
  function ar(n) { return String(n); }
  function $(id) { return document.getElementById(id); }

  var VOICES = [
    { key: 'aria', name: 'بنت أمريكية', sub: 'American English · female' },
    { key: 'guy',  name: 'راجل أمريكي', sub: 'American English · male' },
    { key: 'ryan', name: 'راجل بريطاني', sub: 'British English · male' }
  ];

  /* ---------- saved voice ---------- */
  function store(key, val) { try { localStorage.setItem(key, val); } catch (e) {} }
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

  function load(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }

  var voice = load('efz-voice');
  if (!VOICES.some(function (v) { return v.key === voice; })) voice = 'aria';
  function voiceName(key) {
    var v = VOICES.filter(function (x) { return x.key === key; })[0];
    return v ? v.name : '';
  }

  /* ---------- screens ---------- */
  var screens = {
    welcome: $('screen-welcome'),
    home: $('screen-home'),
    grammar: $('screen-grammar'),
    read: $('screen-read'),
    dictation: $('screen-dictation'),
    listen: $('screen-listen'),
    intro: $('screen-intro'),
    levels: $('screen-levels'),
    course: $('screen-course'),
    lesson: $('screen-lesson'),
    mistakes: $('screen-mistakes'),
    test: $('screen-test'),
    leveltest: $('screen-leveltest'),
    settings: $('screen-settings'),
    lreview: $('screen-lreview'),
    zero: $('screen-zero'),
    build: $('screen-build'),
    review: $('screen-review'),
    done: $('screen-done'),
    feedback: $('screen-feedback'),
    chat: $('screen-chat'),
    talk: $('screen-talk'),
    login: $('screen-login')
  };
  var current = 'home';

  var SVG_PLAY = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.2v13.6a1 1 0 0 0 1.53.85l10.2-6.8a1 1 0 0 0 0-1.7L9.53 4.35A1 1 0 0 0 8 5.2z"/></svg>';
  var SVG_PAUSE = '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6.8" y="4.8" width="3.8" height="14.4" rx="1.4"/><rect x="13.4" y="4.8" width="3.8" height="14.4" rx="1.4"/></svg>';
  function setIcon(btn, playing) { btn.innerHTML = playing ? SVG_PAUSE : SVG_PLAY; }

  var timers = [];
  function later(fn, ms) {
    var id = setTimeout(function () {
      var k = timers.indexOf(id); if (k > -1) timers.splice(k, 1);
      fn();
    }, ms);
    timers.push(id);
    return id;
  }
  function clearTimers() {
    for (var i = 0; i < timers.length; i++) clearTimeout(timers[i]);
    timers = [];
  }

  function pauseAll() {
    clearTimers();
    cancelAnimationFrame(rafId);
    allAudio().forEach(function (a) {
      try { a.pause(); } catch (e) {}
      try { if (a.currentTime > 0.01) a.currentTime = 0; } catch (e) {}
    });
    state.read.playing = false;
    state.listen.playing = false;
    setIcon($('read-play'), false);
    setIcon($('listen-play'), false);
    $('bars').classList.remove('playing');
  }

  function show(name, opts) {
    if (current === name) return;
    pauseAll();
    Object.keys(screens).forEach(function (k) { screens[k].classList.toggle('is-active', k === name); });
    current = name;
    window.scrollTo(0, 0);
    if (name === 'read') { state.read.i = 0; readRender(); track('mode_use', { mode: 'read', lesson: lessonNo }); }
    if (name === 'dictation') { dictRender(); track('mode_use', { mode: 'dictation', lesson: lessonNo }); }
    if (name === 'listen') { state.listen.i = 0; listenRender(); track('mode_use', { mode: 'listen', lesson: lessonNo }); }
    if (name === 'settings') { renderVoices(); }
    if (name === 'test') { testReset(); }
    if (name === 'intro') { renderIntro(); }
    if (name === 'levels') { renderLevels(); }
    if (name === 'zero') { renderZero(); }
    if (name === 'course') { renderCourse(curLevel); }
    if (name === 'lesson') { renderLesson(); }
    if (name === 'mistakes') { renderMistakes(); }
    if (name === 'grammar') { renderGrammar(); }
    if (name === 'feedback') { fbRender(); }
    if (name === 'chat') { chatReset(); track('mode_use', { mode: 'chat', lesson: lessonNo }); }
    if (name === 'talk') { if (window.EFZTALK) window.EFZTALK.enter(); track('mode_use', { mode: 'talk', lesson: lessonNo }); }
    if (name === 'home') { renderHomeVoice(); renderHome(); }
  }

  /* ---------- audio ---------- */
  var readAudio = new Audio();
  var dictAudio = new Audio();
  var listenAudio = new Audio();
  var sampleAudio = new Audio();
  var testAudio = new Audio();
  var ltAudio = new Audio();
  var introAudio = new Audio();
  var chatAudio = new Audio();   /* the chat pronounces from the lesson's own clips */
  [readAudio, dictAudio, listenAudio, sampleAudio, testAudio, ltAudio].forEach(function (a) {
    a.preload = 'auto';
    a.setAttribute('playsinline', '');
  });

  var state = {
    read: { i: 0, playing: false },
    dict: { i: 0, correct: 0, attempts: 0, answered: false },
    listen: { i: 0, playing: false },
    dictReview: null
  };

  function allAudio() {
    return [readAudio, dictAudio, listenAudio, sampleAudio, testAudio, ltAudio, vocabAudio, mkAudio, introAudio, chatAudio];
  }

  /* ---------- iphone/ipad: the first tap unlocks every player ----------
     safari only lets a clip start from a real tap. the first tap in the app (a lesson
     row, a button) unlocks all the players with a silent 80ms clip, so the sentence that
     starts by itself when the next screen opens is heard without a second tap. */
  var SILENT = 'data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjYyLjEyLjEwMwAAAAAAAAAAAAAA//M0xAAAAANIAAAAAExBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVV//M0xDsAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVV//M0xHYAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//M0xLEAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//M0xMQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//M0xMQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV';
  var audioUnlocked = false, pendingPlay = null;

  function unlockAudio() {
    if (pendingPlay) { var blocked = pendingPlay; pendingPlay = null; play(blocked); }
    if (audioUnlocked) return;
    audioUnlocked = true;
    allAudio().forEach(function (a) {
      if (a.getAttribute('src') || a.currentSrc) return;   /* already carrying a real clip */
      try {
        a.src = SILENT;
        var done = function () {
          a.removeEventListener('ended', done);
          if (a.getAttribute('src') === SILENT) {
            try { a.pause(); a.removeAttribute('src'); a.load(); } catch (e) {}
          }
        };
        a.addEventListener('ended', done);
        var p = a.play();
        /* the cleanup also runs on a timer: a tiny muted clip does not always fire 'ended' */
        if (p && p.catch) p.catch(function () { done(); });
        setTimeout(done, 400);
      } catch (e) {}
    });
  }
  ['pointerdown', 'touchstart', 'keydown'].forEach(function (ev) {
    document.addEventListener(ev, unlockAudio, true);
  });

  var playTok = 0;
  function play(el) {
    /* one owner: every new play cancels the one before it, so a clip that was
       waiting to start can never fire on top of the sentence now on screen */
    var tok = ++playTok;
    allAudio().forEach(function (a) { if (a !== el) { try { a.pause(); } catch (e) {} } });
    try { el.playbackRate = rate; } catch (e) {}
    /* only rewind when there is really something to rewind: seeking a clip that
       just started makes the browser play the first word again */
    try { if (el.ended || el.currentTime > 0.05) el.currentTime = 0; } catch (e) {}
    function start() {
      if (tok !== playTok) return;
      var p = el.play();
      if (p && p.catch) p.catch(function (err) {
        /* iphone/ipad: the browser refused to start without a tap. keep the clip so the
           very next tap anywhere plays it, instead of leaving the screen silent */
        if (err && err.name === 'NotAllowedError') pendingPlay = el;
      });
    }
    if (el.readyState >= 3) { start(); return; }
    el.addEventListener('canplay', start, { once: true });
    start();
  }


  /* =========================================================
     WORD TAP — one word alone, and the karaoke colour follows it
     ========================================================= */
  var wordStop = 0, wordRaf = null;
  function stopWordWatch() { wordStop = 0; cancelAnimationFrame(wordRaf); }
  function watchWord(audio, el) {
    cancelAnimationFrame(wordRaf);
    function tick() {
      if (!wordStop) return;
      paintAt(el, audio);
      if (audio.paused || audio.currentTime >= wordStop) {
        try { audio.pause(); } catch (e) {}
        wordStop = 0;
        cancelAnimationFrame(wordRaf);
        return;
      }
      wordRaf = requestAnimationFrame(tick);
    }
    wordRaf = requestAnimationFrame(tick);
  }
  function playWordOnly(audio, span, el) {
    var s0 = +span.getAttribute('data-s'), e0 = +span.getAttribute('data-e');
    if (!(e0 > s0)) return;
    allAudio().forEach(function (a) { if (a !== audio) { try { a.pause(); } catch (x) {} } });
    try { audio.playbackRate = rate; } catch (x) {}
    try { audio.currentTime = s0 / 1000; } catch (x) {}
    wordStop = e0 / 1000 + 0.05;
    var p = audio.play();
    if (p && p.catch) p.catch(function () {});
    watchWord(audio, el);
  }

  /* =========================================================
     MODE 3 — read: karaoke highlight
     ========================================================= */
  var readWords = [];
  var rafId = null;

  /* real per-word timings come from course.json (ms), so the highlight follows the voice */
  function paintWords(el, it) {
    var words = (it.words && it.words[voice]) || [];
    var toks = it.en.split(' ');
    el.textContent = '';
    if (!words.length || words.length !== toks.length) { el.textContent = it.en; return; }
    toks.forEach(function (t, k) {
      var s = document.createElement('span');
      s.className = 'w';
      s.setAttribute('data-s', words[k].s);
      s.setAttribute('data-e', words[k].e);
      s.textContent = t;
      el.appendChild(s);
      if (k < toks.length - 1) el.appendChild(document.createTextNode(' '));
    });
  }

  function paintAt(el, audio) {
    var ws = el.querySelectorAll('.w');
    if (!ws.length) return;
    var t = audio.currentTime * 1000;
    var idx = -1;
    for (var k = 0; k < ws.length; k++) {
      var s0 = +ws[k].getAttribute('data-s'), e0 = +ws[k].getAttribute('data-e');
      if (t >= s0 && t < e0) { idx = k; break; }
    }
    if (idx === -1) {
      for (var j = 0; j < ws.length; j++) {
        if (t >= +ws[j].getAttribute('data-s')) idx = j;
      }
    }
    for (var k2 = 0; k2 < ws.length; k2++) {
      var w = ws[k2];
      var isNow = (k2 === idx), isDone = (k2 < idx);
      if (w.classList.contains('now') !== isNow) w.classList.toggle('now', isNow);
      if (w.classList.contains('done') !== isDone) w.classList.toggle('done', isDone);
    }
  }

  function readRender() {
    var it = lesson().items[state.read.i];
    $('read-count').textContent = ar(state.read.i + 1) + ' من ' + ar(N);
    $('read-ar').textContent = it.ar;
    paintWords($('read-en'), it);
    readAudio.src = it.audio[voice];
    try { readAudio.currentTime = 0; } catch (e) {}
    $('read-fill').style.width = '0%';
  }

  function readLoop() {
    if (!state.read.playing) return;
    var it = lesson().items[state.read.i];
    var dur = readAudio.duration || (it.dur && it.dur[voice]) || 1;
    $('read-fill').style.width = Math.min(100, (readAudio.currentTime / dur) * 100) + '%';
    paintAt($('read-en'), readAudio);
    rafId = requestAnimationFrame(readLoop);
  }

  function readPlay() {
    if (state.read.playing) {
      readAudio.pause();
      state.read.playing = false;
      setIcon($('read-play'), false);
      return;
    }
    if (readAudio.ended || (readAudio.duration && readAudio.currentTime >= readAudio.duration - 0.04)) {
      try { readAudio.currentTime = 0; } catch (e) {}
    }
    stopWordWatch();
    state.read.playing = true;
    setIcon($('read-play'), true);
    var p = readAudio.play();
    if (p && p.catch) p.catch(function () {});
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(readLoop);
  }

  function readGo(delta) {
    if (delta > 0 && state.read.i >= N - 1) { finishLesson('read'); return; }
    state.read.i = (state.read.i + delta + N) % N;
    readAudio.pause();
    state.read.playing = false;
    setIcon($('read-play'), false);
    readRender();
    later(readPlay, 60);
  }

  readAudio.addEventListener('ended', function () {
    state.read.playing = false;
    setIcon($('read-play'), false);
    $('read-fill').style.width = '100%';
    /* one sentence at a time: nothing starts on its own, the reader moves on */
  });

  $('read-play').addEventListener('click', readPlay);
  $('read-next').addEventListener('click', function () { readGo(1); });
  $('read-prev').addEventListener('click', function () { readGo(-1); });
  $('read-en').addEventListener('click', function (ev) {
    var t = ev.target;
    if (t && t.classList && t.classList.contains('w')) {
      ev.stopPropagation();
      if (state.read.playing) { readAudio.pause(); state.read.playing = false; setIcon($('read-play'), false); }
      playWordOnly(readAudio, t, $('read-en'));
      return;
    }
    stopWordWatch();
    try { readAudio.currentTime = 0; } catch (e) {}
    if (!state.read.playing) readPlay();
  });

  /* =========================================================
     MODE 4 — dictation
     ========================================================= */
  function norm(s) {
    return s.toLowerCase()
      .replace(/[\u2019\u2018]/g, "'")
      .replace(/[.,!?;:"\u201c\u201d']/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  var dictToken = 0;

  function dictRender() {
    var it = lesson().items[state.dict.i];
    $('dict-count').textContent = ar(state.dict.i + 1) + ' من ' + ar(N);
    $('dict-feedback').innerHTML = '';
    var input = $('dict-input');
    input.value = '';
    input.disabled = false;
    $('dict-next').hidden = true;
    $('dict-check').disabled = false;
    state.dict.answered = false;
    dictAudio.src = it.audio[voice];
    dictScore();
    var tk = ++dictToken;
    later(function () { if (current === 'dictation' && tk === dictToken) play(dictAudio); }, 260);
    try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); }
  }

  function dictScore() {
    $('dict-score').textContent = 'صح ' + ar(state.dict.correct) + ' من ' + ar(state.dict.attempts);
  }

  function dictCheck(e) {
    if (e) e.preventDefault();
    if (state.dict.answered) return;
    var it = lesson().items[state.dict.i];
    var input = $('dict-input');
    var v = input.value;
    var fb = $('dict-feedback');
    if (!v.trim()) {
      fb.textContent = 'اكتب إجابتك الأول';
      input.classList.remove('shake');
      void input.offsetWidth;
      input.classList.add('shake');
      try { input.focus(); } catch (e2) { input.focus(); }
      return;
    }

    state.dict.attempts++;

    if (norm(v) === norm(it.en)) {
      if (state.dictReview) { var rk = state.dictReview; state.dictReview = null; noteRight(rk); }
      state.dict.correct++;
      state.dict.answered = true;
      input.disabled = true;
      $('dict-check').disabled = true;
      fb.innerHTML = '<span class="right">صح ✓</span><span class="answer"><b dir="ltr">' + it.en + '</b></span>';
      $('dict-next').hidden = false;
      dictScore();
    } else {
      state.dict.answered = true;
      input.disabled = true;
      $('dict-check').disabled = true;
      state.dictReview = null;
      var rec = noteMistake(lessonNo, it, 'dictation', v);
      fb.innerHTML = '<span class="wrong">غلط ✘</span>' +
        '<span class="answer">الصح:&#160;<b dir="ltr">' + it.en + '</b>&#160;— دوس على زرار الصوت تسمعها تاني</span>' +
        (rec && rec.trap ? trapHTML(rec.trap, it.en) : '');
      $('dict-next').hidden = false;
      dictScore();
    }
  }

  function dictGo(delta) {
    if (delta > 0 && state.dict.i >= N - 1) { finishLesson('dictation'); return; }
    state.dict.i = (state.dict.i + delta + N) % N;
    markLast('dictation', state.dict.i);
    dictRender();
  }

  $('dict-form').addEventListener('submit', dictCheck);
  $('dict-play').addEventListener('click', function () { play(dictAudio); });
  $('dict-next').addEventListener('click', function () { dictGo(1); });

  /* =========================================================
     MODE 2 — listen: audio only, no text
     ========================================================= */
  function listenRender() {
    var dots = $('listen-dots');
    dots.innerHTML = '';
    for (var k = 0; k < N; k++) {
      var d = document.createElement('i');
      if (k === state.listen.i) d.className = 'on';
      dots.appendChild(d);
    }
    listenAudio.src = lesson().items[state.listen.i].audio[voice];
    var lt = $('listen-title'), lc = $('listen-count');
    if (lt) lt.textContent = (COURSE.lessons[lessonNo - 1] || {}).title || '';
    if (lc) lc.textContent = 'جملة ' + ar(state.listen.i + 1) + ' من ' + ar(N);
  }

  function listenPlay() {
    if (state.listen.playing) {
      listenAudio.pause();
      state.listen.playing = false;
      setIcon($('listen-play'), false);
      $('bars').classList.remove('playing');
      return;
    }
    stopWordWatch();
    state.listen.playing = true;
    setIcon($('listen-play'), true);
    $('bars').classList.add('playing');
    var p = listenAudio.play();
    if (p && p.catch) p.catch(function () {});
  }

  function listenGo(delta, keepPlaying) {
    if (delta > 0 && state.listen.i >= N - 1) { finishLesson('listen'); return; }
    state.listen.i = (state.listen.i + delta + N) % N;
    markLast('listen', state.listen.i);
    listenRender();
    if (keepPlaying) {
      state.listen.playing = true;
      setIcon($('listen-play'), true);
      $('bars').classList.add('playing');
      var p = listenAudio.play();
      if (p && p.catch) p.catch(function () {});
    }
  }

  /* one tap plays one sentence: no auto-advance, so the learner always knows
     which sentence is sounding and nothing carries into the next screen */
  listenAudio.addEventListener('ended', function () {
    if (current !== 'listen') return;
    state.listen.playing = false;
    setIcon($('listen-play'), false);
    $('bars').classList.remove('playing');
  });

  $('listen-play').addEventListener('click', listenPlay);
  $('listen-next').addEventListener('click', function () { listenGo(1, state.listen.playing); });
  $('listen-prev').addEventListener('click', function () { listenGo(-1, state.listen.playing); });

  /* =========================================================
     SETTINGS — voice choice
     ========================================================= */
  function renderHomeVoice() {
    $('home-voice').textContent = 'الصوت: ' + voiceName(voice);
  }

  /* ---------- theme: light / dark ---------- */
  var SUN_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"/></svg>';
  var MOON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8.2 8.2 0 1 0 10.5 10.5z"/></svg>';
  function themeNow() { return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'; }
  function renderTheme() {
    var dark = (themeNow() === 'dark');
    var tb = $('theme-btn');
    if (tb) {
      tb.innerHTML = dark ? SUN_SVG : MOON_SVG;
      tb.setAttribute('aria-label', dark ? 'شكل فاتح' : 'شكل غامق');
    }
    var st = $('set-theme');
    if (st) st.textContent = dark ? 'الشكل: غامق' : 'الشكل: فاتح';
  }
  function setTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    store('efz-theme', t);
    /* the browser/status bar follows the theme: dark #170E2C, light #F7F5FC */
    var tm = document.querySelector('meta[name="theme-color"]');
    if (tm) tm.setAttribute('content', t === 'dark' ? '#170E2C' : '#F7F5FC');
    renderTheme();
  }
  function toggleTheme() { setTheme(themeNow() === 'dark' ? 'light' : 'dark'); }

  function renderVoices() {
    var box = $('voice-list');
    box.innerHTML = '';
    VOICES.forEach(function (v) {
      var b = document.createElement('button');
      b.className = 'voice' + (v.key === voice ? ' on' : '');
      b.innerHTML = '<span class="voice-txt"><b>' + v.name + '</b><small>' + v.sub + '</small></span>' +
        '<span class="voice-check" aria-hidden="true">' + (v.key === voice ? '✓' : '') + '</span>';
      b.addEventListener('click', function () {
        if (voice === v.key) { playSample(v.key); return; }
        voice = v.key;
        store('efz-voice', voice);
        renderVoices();
        renderHomeVoice();
        playSample(v.key);
        if (current === 'read') readRender();
      });
      box.appendChild(b);
    });
    var ver = $('app-ver');
    if (ver) ver.textContent = 'نسخة ' + APP_VER;
  }

  function playSample(key) {
    sampleAudio.src = items[0].audio[key];
    play(sampleAudio);
  }


  /* =========================================================
     PLACEMENT TEST
     ========================================================= */
  var T = window.TEST || { levels: [], questions: [], pass: 8 };
  var SEC_ORDER = { reading: 0, listening: 1, writing: 2 };
  var SVG_SPEAKER = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M11 5.5 6.8 9H4a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1h2.8l4.2 3.5a.8.8 0 0 0 1.3-.6V6.1a.8.8 0 0 0-1.3-.6z"/><path d="M15.5 8.5a5 5 0 0 1 0 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

  var tst = { level: 2, stageIdx: 0, qInStage: 0, correct: 0, asked: [], used: {}, cur: null, pending: { ok: null, skipped: false }, view: 'intro' };

  function testReset() {
    tst.view = 'intro';
    testView('intro');
  }

  function testView(name) {
    tst.view = name;
    ['intro', 'q', 'result'].forEach(function (v) {
      $('test-' + v).hidden = (v !== name);
    });
    $('test-confirm').hidden = true;
  }

  /* ---------- placement test: adaptive, 3 stages x 5, 4 levels ---------- */
  var V = window.VOCAB || { items: [], stages: [], bands: [], levels: [] };
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;

  /* iPhone Safari exposes webkitSpeechRecognition but the service behind it is not there,
     so a recording that goes to our backend is the only voice path on iOS. */
  function srWorks() {
    if (!SR) return false;
    if (/iPhone|iPad|iPod/.test(navigator.userAgent || '')) return false;
    return true;
  }
  var srBroken = false;
  var PER_STAGE = (V.perStage || 5);
  var MAX_LEVEL = (V.levels && V.levels.length) ? V.levels[V.levels.length - 1].level : 4;
  var MIC_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';

  function enNorm(s) {
    return (s || '').toString().toLowerCase().replace(/[^a-z' ]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function enWords(s) {
    return enNorm((s || '').toString().replace(/['\u2019]/g, '')).split(' ').filter(Boolean);
  }

  function wordRatio(said, target) {
    var a = enWords(said), b = enWords(target);
    if (!b.length) return 0;
    var prev = [], cur, i, j;
    for (j = 0; j <= b.length; j++) prev[j] = 0;
    for (i = 1; i <= a.length; i++) {
      cur = [0];
      for (j = 1; j <= b.length; j++) {
        cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
      }
      prev = cur;
    }
    return prev[b.length] / b.length;
  }

  function arNorm(s) {
    s = (s || '').toString();
    s = s.replace(/[\u064B-\u0652\u0670\u0640]/g, '');
    s = s.replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
         .replace(/\u0649/g, '\u064A')
         .replace(/\u0624/g, '\u0648')
         .replace(/\u0626/g, '\u064A')
         .replace(/\u0629/g, '\u0647');
    s = s.replace(/[.,!?\u061F\u060C\u061B:;"'()\[\]{}\-\u2013\u2014]/g, ' ');
    s = s.replace(/\s+/g, ' ').trim();
    s = s.split(' ').map(function (w) { return w.replace(/^\u0627\u0644/, ''); }).join(' ');
    return s;
  }

  function lev(a, b) {
    var m = a.length, n = b.length, prev = [], cur, i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur = [i];
      for (j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[n];
  }

  function stageInfo(key) {
    return (V.stages || []).filter(function (s) { return s.key === key; })[0] || { key: key, name: key };
  }

  function levelName(l) {
    var ls = V.levels || [];
    for (var i = 0; i < ls.length; i++) if (ls[i].level === l) return ls[i].name;
    return '';
  }

  function vPlay(w) {
    var src = w.audio && w.audio[voice];
    if (!src) return;
    testAudio.src = src;
    play(testAudio);
  }

  /* pick the next unused sentence for this stage at (or nearest to) the current level */
  function pickItem(stage, level) {
    var order = [], d;
    for (d = 0; d <= MAX_LEVEL; d++) {
      if (level + d <= MAX_LEVEL) order.push(level + d);
      if (d && level - d >= 1) order.push(level - d);
    }
    for (var i = 0; i < order.length; i++) {
      var pool = V.items.filter(function (w) {
        return w.stage === stage && w.level === order[i] && !tst.used[w.id];
      });
      if (pool.length) return pool[Math.floor(Math.random() * pool.length)];
    }
    var rest = V.items.filter(function (w) { return w.stage === stage && !tst.used[w.id]; });
    return rest.length ? rest[0] : null;
  }

  function vStart() {
    track('test_start', {});
    tst.stageIdx = 0;
    tst.level = (V.startLevel || 2);
    tst.qInStage = 0;
    tst.correct = 0;
    tst.asked = [];
    tst.used = {};
    tst.micUsed = false;
    tst.cur = null;
    tst.pending = { ok: null, skipped: false };
    testView('q');
    vNextQuestion();
  }

  function vNextQuestion() {
    var stages = V.stages || [];
    while (tst.qInStage >= PER_STAGE) { tst.stageIdx++; tst.qInStage = 0; }
    if (tst.stageIdx >= stages.length) { vResult(); return; }
    var st = stages[tst.stageIdx];
    var w = pickItem(st.key, tst.level);
    if (!w) { tst.qInStage = PER_STAGE; tst.stageIdx++; vNextQuestion(); return; }
    tst.used[w.id] = true;
    tst.cur = w;
    renderVQ(w, st);
  }

  function renderVQ(w, st) {
    var body = $('q-body');
    var next = $('q-next');
    body.innerHTML = '';
    body.setAttribute('data-qid', w.id);
    body.setAttribute('data-level', String(w.level));
    tst.pending = { ok: null, skipped: false };
    var sbs = $('stage-bar') ? $('stage-bar').children : [];
    for (var si = 0; si < sbs.length; si++) {
      sbs[si].className = 'sb' + (si < tst.stageIdx ? ' done' : (si === tst.stageIdx ? ' on' : ''));
    }
    $('q-section').textContent = st.name;
    $('q-level').textContent = levelName(w.level);
    var qNo = tst.stageIdx * PER_STAGE + tst.qInStage + 1;
    var qAll = V.total || ((V.stages || []).length * PER_STAGE);
    $('test-counter').textContent = 'سؤال ' + qNo + ' من ' + qAll;
    next.disabled = true;
    next.textContent = (tst.stageIdx === (V.stages || []).length - 1 && tst.qInStage === PER_STAGE - 1) ? 'خلص الاختبار' : 'التالي';

    function para(cls, text, dir) {
      var p = document.createElement('p');
      p.className = cls;
      p.textContent = text;
      if (dir) { p.setAttribute('dir', dir); p.setAttribute('lang', dir === 'ltr' ? 'en' : 'ar'); }
      return p;
    }
    function speaker(label) {
      var b = document.createElement('button');
      b.className = 'speaker';
      b.innerHTML = SVG_SPEAKER;
      b.setAttribute('aria-label', label || 'اسمع تاني');
      b.addEventListener('click', function () { vPlay(w); });
      body.appendChild(b);
    }

    if (w.stage === 'dictation' || w.stage === 'meaning') {
      speaker('اسمع الجملة');
      body.appendChild(para('q-ask', st.hint));
    } else {
      body.appendChild(para('q-text', w.en, 'ltr'));
      body.appendChild(para('q-ask', st.hint));
    }

    if (w.stage === 'meaning') {
      var opts = document.createElement('div');
      opts.className = 'q-opts';
      var pool = (V.items || []).filter(function (x) { return x.id !== w.id && x.ar; });
      var picks = [w.ar];
      var guardPick = 0;
      while (picks.length < 4 && pool.length && guardPick < 40) {
        guardPick++;
        var r = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
        if (picks.indexOf(r.ar) === -1) picks.push(r.ar);
      }
      picks.sort(function () { return Math.random() - 0.5; });
      picks.forEach(function (txt) {
        var b = document.createElement('button');
        b.className = 'q-opt';
        b.textContent = txt;
        b.addEventListener('click', function () {
          if (tst.pending.ok !== null) return;
          tst.pending.ok = (txt === w.ar);
          Array.prototype.forEach.call(opts.children, function (c) {
            c.disabled = true;
            if (c.textContent === w.ar) c.classList.add('ok');
            else if (c === b) c.classList.add('bad');
          });
          next.disabled = false;
        });
        opts.appendChild(b);
      });
      body.appendChild(opts);
    }

    if (w.stage === 'pronounce') {
      /* one wording for every microphone problem, so the message is the same on every question */
      var MIC_NO_PERM = 'المايك مرفوض. اسمح للموقع بالمايك من إعدادات المتصفح، وبعدين جرّب تاني.';
      var MIC_NO_DEVICE = 'مفيش ميكروفون متاح. جرّب تاني، أو كمّل من غير النطق.';
      var MIC_NO_NET = 'التسجيل محتاج نت. جرّب تاني، أو كمّل من غير النطق.';
      var MIC_SILENT = 'مسمعناش حاجة. قرّب المايك واتكلم أوضح، وبعدين جرّب تاني.';
      var MIC_UNSUPPORTED = 'المتصفح ده مش بيدعم التسجيل. تقدر تكمّل من غير النطق، والسؤال مش هيتحسب.';

      var status = para('q-ask', '');
      status.id = 'pr-status';
      var mic = document.createElement('button');
      mic.className = 'mic-btn';
      mic.innerHTML = MIC_SVG + '<span>اضغط واتكلم</span>';
      body.appendChild(mic);
      body.appendChild(status);
      body.appendChild(para('q-note', 'مفيش مايك؟ اضغط «مش عارف» تحت.'));

      var micFail = document.createElement('div');
      micFail.className = 'self-assess';
      micFail.hidden = true;
      var again = document.createElement('button');
      again.className = 'btn-primary sm';
      again.textContent = 'جرّب تاني';
      var withoutMic = document.createElement('button');
      withoutMic.className = 'btn-ghost sm';
      withoutMic.textContent = 'كمّل من غير النطق (مش هتتحسب)';
      micFail.appendChild(again);
      micFail.appendChild(withoutMic);
      body.appendChild(micFail);

      function micFailed(msg) {
        mic.hidden = true;
        mic.disabled = false;
        micFail.hidden = false;
        status.textContent = msg;
      }
      again.addEventListener('click', function () {
        micFail.hidden = true;
        status.textContent = '';
        mic.hidden = false;
        startMic();
      });
      /* no self-grading: continuing without speaking leaves the answer uncounted */
      withoutMic.addEventListener('click', function () {
        micFail.hidden = true;
        tst.pending.ok = null;
        status.textContent = 'تمام، كمّلنا من غير نطق. السؤال ده مش هيتحسب.';
        next.disabled = false;
      });

      function startMic() {
          var rec;
          try { rec = new SR(); } catch (e) { srBroken = true; micFailed(MIC_UNSUPPORTED); return; }
          rec.lang = 'en-US';
          rec.interimResults = false;
          rec.maxAlternatives = 3;
          status.textContent = 'بسمعك...';
          mic.disabled = true;
          var done = false;
          var guard = later(function () {
            if (done) return;
            done = true;
            try { rec.abort(); } catch (e) {}
            micFailed(MIC_NO_DEVICE);
          }, 6000);
          rec.onresult = function (ev) {
            done = true;
            clearTimeout(guard);
            tst.micUsed = true;
            var heard = [];
            for (var i = 0; i < ev.results[0].length; i++) heard.push(ev.results[0][i].transcript);
            var ok = false, best = heard[0] || '';
            heard.forEach(function (t) {
              if (wordRatio(t, w.en) >= 0.6) ok = true;
            });
            tst.pending.ok = ok;
            status.textContent = (ok ? 'صح ✓ ' : 'مش مطابق ✘ ') + 'سمعنا: «' + best + '»';
            mic.disabled = false;
            next.disabled = false;
          };
          rec.onerror = function (ev) {
            done = true;
            clearTimeout(guard);
            mic.disabled = false;
            var code = ev && ev.error;
            if (code === 'not-allowed' || code === 'service-not-allowed') {
              micFailed(MIC_NO_PERM);
            } else if (code === 'network') {
              micFailed(MIC_NO_NET);
            } else {
              micFailed(MIC_SILENT);
            }
          };
          rec.onend = function () {
            mic.disabled = false;
            if (!done && tst.pending.ok === null) {
              clearTimeout(guard);
              micFailed(MIC_SILENT);
            }
          };
          try { rec.start(); } catch (e) { srBroken = true; clearTimeout(guard); micFailed(MIC_UNSUPPORTED); }
      }

      /* no working recognition (iPhone Safari, the app webview): record and transcribe */
      function startRecMic() {
        if (!window.EFZREC || !EFZREC.ok()) { micFailed(MIC_UNSUPPORTED); return; }
        mic.disabled = true;
        status.textContent = 'بسمعك...';
        EFZREC.listen(6000).then(function (r) {
          mic.disabled = false;
          if (r && r.limit) { status.textContent = limitText(r.limit); return; }
          if (r && r.err) {
            if (r.err === 'perm') micFailed(MIC_NO_PERM);
            else if (r.err === 'net' || r.err === 'stt') micFailed(MIC_NO_NET);
            else micFailed(MIC_UNSUPPORTED);
            return;
          }
          var heard = String((r && r.text) || '').trim();
          if (!heard) { micFailed(MIC_SILENT); return; }
          tst.micUsed = true;
          var okWord = wordRatio(heard, w.en) >= 0.6;
          tst.pending.ok = okWord;
          status.textContent = (okWord ? 'صح ✓ ' : 'مش مطابق ✘ ') + 'سمعنا: «' + heard + '»';
          next.disabled = false;
        });
      }

      if (srWorks()) {
        mic.addEventListener('click', startMic);
      } else if (window.EFZREC && EFZREC.ok()) {
        mic.addEventListener('click', startRecMic);
      } else {
        micFailed(MIC_UNSUPPORTED);
      }
    } else if (w.stage === 'dictation') {

      var inp = document.createElement('input');
      inp.className = 'q-input';
      inp.type = 'text';
      var isEn = w.stage === 'dictation';
      inp.setAttribute('dir', isEn ? 'ltr' : 'rtl');
      inp.setAttribute('lang', isEn ? 'en' : 'ar');
      inp.setAttribute('autocapitalize', 'off');
      inp.setAttribute('autocorrect', 'off');
      inp.setAttribute('spellcheck', 'false');
      inp.placeholder = isEn ? 'اكتب الجملة' : 'المعنى بالعربي';
      inp.addEventListener('input', function () { next.disabled = inp.value.trim().length === 0; });
      inp.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); if (!next.disabled) vNext(); }
      });
      body.appendChild(inp);
      setTimeout(function () {
        try { inp.focus({ preventScroll: true }); } catch (e) { inp.focus(); }
      }, 220);
    }

    var skip = document.createElement('button');
    skip.className = 'btn-ghost sm q-skip';
    skip.textContent = 'مش عارف';
    skip.addEventListener('click', function () {
      tst.pending.ok = false;
      tst.pending.skipped = true;
      var i2 = document.querySelector('#q-body .q-input');
      if (i2) i2.disabled = true;
      var mc = document.querySelector('#q-body .mic-btn');
      if (mc) mc.hidden = true;
      var sa = document.querySelector('#q-body .self-assess');
      if (sa) sa.hidden = true;
      Array.prototype.forEach.call(document.querySelectorAll('#q-body .q-opt'), function (c) { c.disabled = true; });
      var stt = document.getElementById('pr-status');
      if (stt) stt.textContent = 'مش عارف، عدّيناها.';
      skip.disabled = true;
      next.disabled = false;
    });
    body.appendChild(skip);
  }

  function vNext() {
    var w = tst.cur;
    var ok = false;
    if (w.stage === 'pronounce' || w.stage === 'meaning') {
      ok = tst.pending.ok === true;
    } else {
      var inp = document.querySelector('#q-body .q-input');
      var said = inp ? inp.value : '';
      ok = enNorm(said) === enNorm(w.en);
    }
    var na = (w.stage === 'pronounce' && tst.pending.ok === null);
    if (na) {
      tst.asked.push({ stage: w.stage, level: w.level, na: true });
      tst.qInStage++;
      try { testAudio.pause(); } catch (e) {}
      vNextQuestion();
      return;
    }
    if (ok) tst.correct++;
    tst.asked.push({ stage: w.stage, level: w.level, ok: ok, skipped: !!tst.pending.skipped });
    /* adaptive step: right -> one level up, wrong -> one level down.
       a skipped sentence ("مش عارف") leaves the level where it is, so skipping never drags it down. */
    if (!tst.pending.skipped) {
      tst.level = ok ? Math.min(MAX_LEVEL, w.level + 1) : Math.max(1, w.level - 1);
    }
    tst.qInStage++;
    try { testAudio.pause(); } catch (e) {}
    vNextQuestion();
  }

  function bandOf(pct) {
    var bands = V.bands || [];
    for (var i = 0; i < bands.length; i++) {
      if (pct < bands[i].max) return bands[i];
    }
    return bands[bands.length - 1] || { key: 'hard', name: 'ممتاز', path: '' };
  }

  var STAGE_LABEL = { dictation: 'الكتابة', pronounce: 'النطق', meaning: 'السمع' };

  function vResult() {
    var done = tst.asked.filter(function (a) {
      if (a.na) return false;
      if (a.stage === 'pronounce' && !tst.micUsed) return false;
      return true;
    });
    var total = done.length;
    var maxPts = 0, pts = 0, topLevel = 0;
    done.forEach(function (a) {
      maxPts += a.level;
      if (a.ok) { pts += a.level; if (a.level > topLevel) topLevel = a.level; }
    });
    var pct = maxPts ? Math.round(pts * 100 / maxPts) : 0;
    var correctCount = done.filter(function (a) { return a.ok; }).length;

    var rows = [], weakStage = null, missingStages = [];
    (V.stages || []).forEach(function (s) {
      var inStage = done.filter(function (a) { return a.stage === s.key; }).length;
      var got = done.filter(function (a) { return a.stage === s.key && a.ok; }).length;
      var sp = inStage ? Math.round(got * 100 / inStage) : 0;
      var stageNa = (inStage === 0);
      var sname = STAGE_LABEL[s.key] || s.name;
      rows.push({ name: sname, got: got, total: inStage, na: stageNa });
      if (stageNa) missingStages.push(sname);
      if (inStage && sp < 40 && !weakStage) weakStage = s.name;
    });

    /* band by percentage, then drop one level if any single stage is under 40% */
    var bands = V.bands || [];
    var bi = bands.length - 1;
    for (var i = 0; i < bands.length; i++) { if (pct < bands[i].max) { bi = i; break; } }
    var shown = weakStage ? Math.max(0, bi - 1) : bi;
    var band = bands[shown] || { key: 'expert', name: '', path: '' };

    $('res-pct').textContent = pct + '%' + (missingStages.length ? ' من المراحل المتاحة' : '');
    $('res-line').textContent = 'جبت ' + correctCount + ' من ' + total + ' صح في المراحل اللي عملتها.';

    var html = '';
    rows.forEach(function (r) {
      html += '<div class="res-row"><span>مرحلة ' + r.name + '</span><b>' +
        (r.na ? 'مش متاحة' : (r.got + ' من ' + r.total)) + '</b></div>';
    });
    $('res-rows').innerHTML = '<div class="res-rows">' + html +
      '<div class="res-row total"><span>المجموع</span><b>' + correctCount + ' من ' + total + '</b></div></div>';

    /* every level has a door: the route lands on the first lesson of a level */
    var LV_OF_BAND = { beginner: 1, mid: 2, upper: 3, adv: 4, expert: 5 };
    var startLv = LV_OF_BAND[band.key] || 1;
    var maxLv = 1;
    COURSE.lessons.forEach(function (L2) { if ((L2.level || 1) > maxLv) maxLv = L2.level || 1; });
    /* a near-perfect score lands on the top level of the course, never above it */
    if (band.key === 'expert' && pct >= 95) startLv = maxLv;
    /* levels 5 and 6 rest on speaking: with no spoken answer the route stops at level 4,
       so skipping the whole speaking stage can no longer land anyone on level 6 */
    var spokeAssessed = done.some(function (a) { return a.stage === 'pronounce'; });
    var capLv = spokeAssessed ? maxLv : Math.min(4, maxLv);
    if (startLv > capLv) startLv = capLv;
    var startNo = 1;
    for (var z = 1; z <= COURSE.lessons.length; z++) { if (levelOf(z) === startLv) { startNo = z; break; } }
    $('res-go').textContent = 'المسار: هتبدأ من ' + lvlName(startLv) + '، الدرس ' + ar(startNo) + '.';
    $('res-level').textContent = 'مستواك: ' + lvlName(startLv);

    var note = 'الاختبار بيغطي من الصفر لحد فوق المتقدم. النسبة بالوزن: كل سؤال صح بياخد نقطة على قد مستواه، فالسؤال الأصعب بيساوي أكتر من السهل، وعشان كده ممكن تكون النسبة أقل من عدد اللي جبته صح.';
    var missOther = missingStages.filter(function (n) { return n !== 'النطق'; });
    if (missOther.length) note += ' مرحلة ' + missOther.join(' و') + ' مش متاحة على الجهاز ده، فمتحسبتش في النسبة.';
    if (weakStage) note += ' مرحلة ' + weakStage + ' جبت فيها أقل من 40%، فالمستوى نزل درجة.';
    if (!spokeAssessed) {
      note += ' مرحلة النطق مش متقاسة هنا، فمتحسبتش في النسبة.';
      if (startLv >= 4) note += ' وعشان كده المسار أقصى حاجة بيوصل للمستوى الرابع؛ اعمل الاختبار بالمايك عشان توصل للمستوى الخامس والسادس.';
    }
    $('res-note').textContent = note;

    tst.route = startNo;
    $('res-start').textContent = 'ابدأ الدرس ' + ar(tst.route);
    track('test_done', { pct: pct, level: band.key, lesson: tst.route });

    $('test-counter').textContent = '';
    testView('result');
  }

  function leaveTest() {
    goBack();
  }

  $('test-start').addEventListener('click', vStart);
  $('q-next').addEventListener('click', vNext);
    $('res-start').addEventListener('click', function () {
      setLesson(tst.route || 1);
      history.pushState({ s: 'lesson' }, '', '#lesson');
      show('lesson');
    });
  $('res-again').addEventListener('click', vStart);
  $('test-back').addEventListener('click', function () {
    if (tst.view === 'q') { pauseAll(); $('test-confirm').hidden = false; return; }
    leaveTest();
  });
  $('confirm-exit').addEventListener('click', leaveTest);
  $('confirm-stay').addEventListener('click', function () { $('test-confirm').hidden = true; });
  $('test-confirm').addEventListener('click', function (e) {
    if (e.target === $('test-confirm')) $('test-confirm').hidden = true;
  });


  /* =========================================================
     COURSE · TRAPS · MISTAKES NOTEBOOK · VIDEO · ANALYTICS
     ========================================================= */
  var vocabAudio = new Audio();
  var mkAudio = new Audio();
  [vocabAudio, mkAudio].forEach(function (x) { x.preload = 'auto'; });

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* Arabic prose that carries English words: each English run gets its own isolated box
     with a little padding, so an Arabic letter never sits glued to it (a «و» stuck to
     "screen" reads as "screeng") */
  var EN_RUN = /([A-Za-z][A-Za-z'’.\-]*(?: [A-Za-z][A-Za-z'’.\-]*)*)/;
  /* a rule written as a formula (was / were + the verb + ing) has to be read left to right,
     otherwise the Arabic line direction shows it backwards. Only the formula itself is
     isolated, so the Arabic explanation around it keeps its own direction. */
  var FORMULA_RUN = /((?:[A-Za-z][A-Za-z'’.\-]*(?:[ \t]+[A-Za-z][A-Za-z'’.\-]*)*|[ء-ي]+(?:[ \t]+[ء-ي]+)*)(?:[ \t]*[+\u00b7\/][ \t]*(?:[A-Za-z][A-Za-z'’.\-]*(?:[ \t]+[A-Za-z][A-Za-z'’.\-]*)*|[ء-ي]+(?:[ \t]+[ء-ي]+)*))+)/;
  function enRuns(s) {
    var parts = String(s).split(EN_RUN), out = '';
    for (var i = 0; i < parts.length; i++) {
      out += (i % 2) ? '<bdi class="en">' + esc(parts[i]) + '</bdi>' : esc(parts[i]);
    }
    return out;
  }
  /* Arabic prose with English words in it: every English run is isolated, the Arabic keeps
     the paragraph direction. Isolating a whole formula that mixes Arabic words with
     English ones used to flip the order of the Arabic words, so that is not done here. */
  function escAr(s) { return enRuns(s); }

  /* a short term that mixes the two, like «give me: إديني»: the English part is isolated
     and the Arabic stays in the Arabic flow, so the colon keeps its space and nothing swaps */
  function mixName(s) {
    var t = String(s == null ? '' : s);
    var m = t.match(/^([A-Za-z][A-Za-z0-9'\u2019.\-\/ ]*[:\-\u2013\u2014]?)\s*([\s\S]+)$/);
    if (!m || !/[\u0600-\u06FF]/.test(m[2])) return enRuns(t);
    return '<bdi dir="ltr">' + esc(m[1].replace(/\s+$/, '')) + '</bdi>&#160;' + enRuns(m[2]);
  }

  /* ---------- analytics: local queue, sent only when a service is connected ---------- */
  function track(name, props) {
    var ev = { n: name, p: props || {}, t: Date.now() };
    try {
      var q = JSON.parse(load('efz-events') || '[]');
      q.push(ev);
      if (q.length > 300) q = q.slice(q.length - 300);
      store('efz-events', JSON.stringify(q));
    } catch (e) {}
    if (typeof window.efzSend === 'function') { try { window.efzSend(ev); } catch (e) {} }
  }

  /* ---------- Arabic traps: spot the Egyptian mistake in a wrong answer ---------- */
  var TEEN = { thirteen: 'thirty', thirty: 'thirteen', fourteen: 'forty', forty: 'fourteen',
               fifteen: 'fifty', fifty: 'fifteen', sixteen: 'sixty', sixty: 'sixteen' };

  function editPair(x, y) {
    if (x.length !== y.length) return null;
    var d = -1;
    for (var i = 0; i < x.length; i++) {
      if (x[i] !== y[i]) { if (d >= 0) return null; d = i; }
    }
    return d >= 0 ? [x[d], y[d]] : null;
  }

  var SHORT_LONG = { cheap: 'chip', chip: 'cheap', ship: 'sheep', sheep: 'ship',
                     shirt: 'sheet', sheet: 'shirt' };

  /* verbs that end in -s: dropping that s is not the plural mistake */
  var S_VERBS = ['works', 'gives', 'goes', 'does', 'sits', 'wants', 'needs', 'stops', 'takes',
                 'sends', 'calls', 'gets', 'makes', 'knows', 'lives', 'looks', 'opens', 'comes',
                 'says', 'has', 'is', 'was', 'answers', 'finishes'];

  function trapScore(tw, sw, kind) {
    var n = 0, i, j, p;
    for (i = 0; i < tw.length; i++) {
      for (j = 0; j < sw.length; j++) {
        var x = tw[i], y = sw[j];
        if (kind === 'p_b') { p = editPair(x, y); if (p && ((p[0] === 'p' && p[1] === 'b') || (p[0] === 'b' && p[1] === 'p'))) n++; }
        else if (kind === 'v_f') { p = editPair(x, y); if (p && ((p[0] === 'v' && p[1] === 'f') || (p[0] === 'f' && p[1] === 'v'))) n++; }
        else if (kind === 'th') {
          if (x.indexOf('th') >= 0) {
            var r1 = x.replace('th', 't'), r2 = x.replace('th', 's'), r3 = x.replace('th', 'z'), r4 = x.replace('th', 'd');
            if (y === r1 || y === r2 || y === r3 || y === r4) n++;
          }
        }
        else if (kind === 'plural_s') { if (x.length > 3 && x.charAt(x.length - 1) === 's' && S_VERBS.indexOf(x) < 0 && y === x.slice(0, -1)) n++; }
        else if (kind === 'cheap_ship') {
          if (SHORT_LONG[x] === y) n++;
        }
        else if (kind === 'cluster') { if (/^s[tpkcbmnl]/.test(x) && y === 'i' + x) n++; }
        else if (kind === 'he_she') {
          if ((x === 'he' && y === 'she') || (x === 'she' && y === 'he') ||
              (x === 'his' && y === 'her') || (x === 'her' && y === 'his') ||
              (x === 'brother' && y === 'sister') || (x === 'sister' && y === 'brother')) n++;
        }
        else if (kind === 'ed') { if (x.length > 4 && x.slice(-2) === 'ed' && (y === x.slice(0, -2) || y === x.slice(0, -1))) n++; }
        else if (kind === 'teen_ty') { if (TEEN[x] === y) n++; }
      }
    }
    return n;
  }

  var BE_VERBS = ['am', 'is', 'are', 'was', 'were'];

  /* a missing am/is/are only explains the answer when the rest of the sentence lines up */
  function beMissing(tw, sw) {
    var miss = 0, rest = [], hit = 0;
    tw.forEach(function (w) {
      if (BE_VERBS.indexOf(w) >= 0) { if (sw.indexOf(w) < 0) miss++; }
      else rest.push(w);
    });
    if (!miss || !rest.length) return 0;
    rest.forEach(function (w) { if (sw.indexOf(w) >= 0) hit++; });
    return (hit / rest.length >= 0.6) ? 2 : 0;
  }

  /* the card's own example pairs are the second signal: very -> ferry, stop -> stob, ... */
  function pairHit(tw, sw, key) {
    var t = (COURSE.traps || {})[key];
    if (!t) return 0;
    var n = 0;
    (t.pairs || []).forEach(function (p) {
      var good = enNorm(p[0]).split(' '), bad = enNorm(p[1]).split(' ');
      if (!good.length || good.length !== bad.length) return;
      for (var i = 0; i + good.length <= tw.length; i++) {
        if (tw.slice(i, i + good.length).join(' ') !== good.join(' ')) continue;
        for (var j = 0; j + bad.length <= sw.length; j++) {
          if (sw.slice(j, j + bad.length).join(' ') === bad.join(' ')) { n++; return; }
        }
      }
    });
    return n;
  }

  function detectTrap(target, said) {
    var tw = enWords(target), sw = enWords(said || '');
    if (!sw.length) return null;
    /* if the answer shares almost nothing with the sentence, we cannot name the mistake */
    if (wordRatio(said || '', target) < 0.3) return null;
    var best = null, bestN = 0;
    ['p_b', 'v_f', 'th', 'plural_s', 'missing_be', 'cheap_ship', 'cluster', 'he_she', 'ed', 'teen_ty'].forEach(function (k) {
      var n = (k === 'missing_be') ? beMissing(tw, sw) : Math.max(trapScore(tw, sw, k), pairHit(tw, sw, k));
      if (n > bestN) { bestN = n; best = k; }
    });
    return best;
  }

  function trapHTML(key, sentence) {
    var t = (COURSE.traps || {})[key];
    if (!t) return '';
    /* show only the examples that are actually in this sentence */
    var hay = ' ' + enNorm(sentence || '') + ' ';
    var use = (t.pairs || []).filter(function (p) {
      return hay.indexOf(' ' + enNorm(p[0]) + ' ') >= 0;
    });
    var pairs = use.map(function (p) {
      return '<i><bdi>' + esc(p[0]) + '</bdi> → <bdi>' + esc(p[1]) + '</bdi></i>';
    }).join('');
    return '<span class="trap-note"><b>' + mixName(t.name) + ':</b>&#160;' + escAr(t.why) +
      (pairs ? '<span class="pairs">' + pairs + '</span>' : '') + escAr(t.tip) + '</span>';
  }

  /* ---------- mistakes notebook: count up on a miss, spaced review 1/3/7/21 days, out after 3 right answers ---------- */
  var MK = 'efz-mistakes';
  var DAY = 24 * 60 * 60 * 1000;
  /* spaced review: after the first miss comes back in 1 day, then 3, then 7, then 21 */
  var STEPS = [1, 3, 7, 21];
  var OUT_AFTER = 3;

  function mistakesAll() {
    try { return JSON.parse(load(MK) || '{}'); } catch (e) { return {}; }
  }

  function dueFor(stage) {
    return Date.now() + STEPS[Math.min(stage, STEPS.length - 1)] * DAY;
  }

  /* the lesson a question belongs to, found by the item id */
  function lessonOfItem(it) {
    if (!it || !it.id) return 0;
    var ls = COURSE.lessons || [];
    for (var i = 0; i < ls.length; i++) {
      var list = (ls[i].items || []).concat(ls[i].vocab || []);
      for (var j = 0; j < list.length; j++) {
        if (list[j].id === it.id) return ls[i].id || (i + 1);
      }
    }
    return 0;
  }

  function courseItem(no, id) {
    var L = (COURSE.lessons || [])[no - 1];
    if (!L) return null;
    var list = (L.items || []).concat(L.vocab || []);
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  /* old records had no schedule: give them one instead of deleting anything.
     a record whose lesson or sentence is no longer in the course is dropped, and a record
     whose sentence changed gets the new text, so the notebook never shows a sentence that
     the course does not have */
  function migrate(all) {
    var changed = false;
    Object.keys(all).forEach(function (k) {
      var r = all[k];
      if (!r) { delete all[k]; changed = true; return; }
      var it = courseItem(r.lesson, r.id);
      if (!it) { delete all[k]; changed = true; return; }
      if (it.en !== r.en) { r.en = it.en; r.ar = it.ar; changed = true; }
      if (typeof r.correct !== 'number') { r.correct = 0; changed = true; }
      if (typeof r.stage !== 'number') { r.stage = 0; changed = true; }
      if (!r.due) { r.due = dueFor(r.stage); changed = true; }
    });
    return changed;
  }

  /* nothing leaves the notebook by age any more: it leaves after 3 right answers */
  function purgeOld(all) { return migrate(all); }

  function mistakesSave(o) { store(MK, JSON.stringify(o)); refreshBadge(); }

  function noteMistake(no, it, mode, said) {
    var all = mistakesAll();
    purgeOld(all);
    var k = no + ':' + it.id;
    var now = Date.now();
    var rec = all[k] || { lesson: no, id: it.id, en: it.en, ar: it.ar, count: 0, added: now };
    rec.count = (rec.count || 0) + 1;
    rec.mode = mode;
    rec.wrong = said || '';
    var lt = (COURSE.lessons[no - 1] || {}).trap || null;
    rec.trap = detectTrap(it.en, said) || rec.trap || lt;
    /* a fresh miss puts the sentence back at the start of the schedule */
    rec.correct = 0;
    rec.stage = 0;
    rec.due = dueFor(0);
    all[k] = rec;
    mistakesSave(all);
    return rec;
  }

  function noteRight(k) {
    var all = mistakesAll();
    var rec = all[k];
    if (!rec) return;
    /* three right answers and it leaves; the wrong count stays as it is */
    rec.correct = (rec.correct || 0) + 1;
    if (rec.correct >= OUT_AFTER) { delete all[k]; mistakesSave(all); return; }
    rec.stage = Math.min((rec.stage || 0) + 1, STEPS.length - 1);
    rec.due = dueFor(rec.stage);
    mistakesSave(all);
  }

  function refreshBadge() {
    var all = mistakesAll();
    if (purgeOld(all)) store(MK, JSON.stringify(all));
    var n = mistakesInLevel(curLevel || 1);
    var b = $('mk-count');
    if (!b) return;
    b.textContent = ar(n);
    b.hidden = !n;
  }

  /* ---------- playback speed + replay, in every mode ---------- */
  var RATES = [
    { v: 1, label: 'عادي' },
    { v: 0.8, label: 'بطيء' },
    { v: 0.6, label: 'أبطأ' }
  ];
  var rate = 1;
  (function () {
    var saved = parseFloat(load('efz-rate') || '');
    RATES.forEach(function (r) { if (r.v === saved) rate = r.v; });
  })();

  function applyRate() {
    allAudio().forEach(function (el) { try { el.playbackRate = rate; } catch (e) {} });
    Array.prototype.forEach.call(document.querySelectorAll('.spd'), function (b) {
      var v = parseFloat(b.getAttribute('data-spd'));
      var on = (v === rate);
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  function setRate(v) {
    rate = v;
    store('efz-rate', String(v));
    applyRate();
  }

  /* replay the sentence + pick the speed, right under the player */
  function addTools(screenId, audioEl) {
    var scr = document.getElementById(screenId);
    if (!scr) return;
    var row = document.createElement('div');
    row.className = 'mode-tools';
    var again = document.createElement('button');
    again.className = 'tool-btn';
    again.textContent = 'أعد الجملة';
    again.addEventListener('click', function () { play(audioEl); });
    row.appendChild(again);
    var grp = document.createElement('div');
    grp.className = 'spd-group';
    var lab = document.createElement('span');
    lab.className = 'spd-label';
    lab.textContent = 'السرعة';
    grp.appendChild(lab);
    RATES.forEach(function (r) {
      var b = document.createElement('button');
      b.className = 'spd';
      b.setAttribute('data-spd', String(r.v));
      b.textContent = r.label;
      b.addEventListener('click', function () { setRate(r.v); });
      grp.appendChild(b);
    });
    row.appendChild(grp);
    scr.appendChild(row);
  }

  /* ---------- course + lesson screens ---------- */
  var DONEK = 'efz-done';
  var MODEK = 'efz-mode-done';
  var DAYK = 'efz-days';
  function doneMap() { try { return JSON.parse(load(DONEK) || '{}'); } catch (e) { return {}; } }
  function markDone(n) { var m = doneMap(); m[n] = Date.now(); store(DONEK, JSON.stringify(m)); }

  /* which ways through the lesson you finished: the three are free choice, none required */
  function modeMap() { try { return JSON.parse(load(MODEK) || '{}'); } catch (e) { return {}; } }
  function markMode(no, mode) {
    var m = modeMap();
    m[no] = m[no] || {};
    m[no][mode] = 1;
    store(MODEK, JSON.stringify(m));
  }

  /* ---------- streak: one line per day you finish a lesson ---------- */
  function dayKey(d) { return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function dayInfo() { try { return JSON.parse(load(DAYK) || '{}'); } catch (e) { return {}; } }
  function bumpStreak() {
    var d = dayInfo(), t = dayKey(new Date());
    if (d.last === t) return d;
    var y = new Date();
    y.setDate(y.getDate() - 1);
    d.n = (d.last === dayKey(y)) ? (d.n || 0) + 1 : 1;
    d.last = t;
    d.best = Math.max(d.best || 0, d.n);
    store(DAYK, JSON.stringify(d));
    return d;
  }
  function streakNow() {
    var d = dayInfo();
    if (!d.last) return 0;
    var t = dayKey(new Date()), y = new Date();
    y.setDate(y.getDate() - 1);
    return (d.last === t || d.last === dayKey(y)) ? (d.n || 0) : 0;
  }

  /* ---------- progress + badges ---------- */
  function mainLessons() { return (COURSE.lessons || []).filter(function (L) { return L.kind !== 'bonus'; }); }
  function levelMain(lv) {
    return (COURSE.lessons || []).filter(function (L) { return (L.level || 1) === lv && L.kind !== 'bonus'; });
  }
  function progressOf(list) {
    var dm = doneMap(), n = 0;
    list.forEach(function (L) { if (dm[COURSE.lessons.indexOf(L) + 1]) n++; });
    return { done: n, total: list.length, pct: list.length ? Math.round(n * 100 / list.length) : 0 };
  }
  function badgeList() {
    var out = [], all = progressOf(mainLessons()), s = streakNow(), d = dayInfo();
    if (all.done >= 1) out.push('أول درس');
    if (all.done >= 3) out.push('3 دروس');
    if (all.done >= 7) out.push('7 دروس');
    levelNumbers().forEach(function (lv) {
      var p = progressOf(levelLessons(lv));
      if (p.total && p.done >= p.total) out.push('خلّصت ' + lvlName(lv));
    });
    if (s >= 3 || (d.best || 0) >= 3) out.push('سلسلة 3 أيام');
    if (s >= 7 || (d.best || 0) >= 7) out.push('سلسلة 7 أيام');
    if (load('efz-clean') === '1') out.push('درس من غير غلطة');
    return out;
  }
  /* a number in brackets inside an Arabic line: isolated so the brackets and the
     percent sign keep their order («(80%)», never «(%80)») */
  function pctParen(n) { return '<span class="num-iso">(' + ar(n) + '%)</span>'; }

  function renderHomeProgress() {
    var p = progressOf(COURSE.lessons || []);
    $('hp-label').textContent = p.done
      ? 'خلصت ' + ar(p.done) + ' من ' + ar(p.total) + ' درس'
      : 'لسه مبدأتش، أول درس مستنيك';
    $('hp-pct').textContent = ar(p.pct) + '%';
    $('hp-fill').style.width = p.pct + '%';
    var s = streakNow(), d = dayInfo();
    var line = s >= 2 ? 'سلسلة ' + ar(s) + ' أيام ورا بعض'
      : (s === 1 ? 'بدأت سلسلة النهاردة' : ((d.best || 0) ? 'أطول سلسلة: ' + ar(d.best) + ' أيام' : ''));
    $('hp-streak').textContent = line;
    $('hp-streak').hidden = !line;
    var bs = badgeList(), box = $('home-badges');
    box.innerHTML = '';
    bs.forEach(function (t) {
      var sp = document.createElement('span');
      sp.textContent = t;
      box.appendChild(sp);
    });
    box.hidden = !bs.length;
  }

  function levelNumbers() {
    var lvs = [];
    (COURSE.lessons || []).forEach(function (L) { var lv = L.level || 1; if (lvs.indexOf(lv) < 0) lvs.push(lv); });
    return lvs.sort(function (a, b) { return a - b; });
  }

  function mistakesInLevel(lv) {
    var all = mistakesAll(), n = 0;
    Object.keys(all).forEach(function (k) { var r = all[k]; if (r && levelOf(r.lesson) === lv) n++; });
    return n;
  }

  /* the course is the levels; each level holds its own lessons, grammar and mistakes */
  /* ---------- تمهيد: introduce yourself, and the questions you will be asked ---------- */
  function introPlay(map) {
    var src = map && (map[voice] || map.aria);
    if (!src) return;
    introAudio.src = src;
    play(introAudio);
  }

  function renderIntro() {
    var D = window.INTRO || { lead: '', blocks: [] };
    $('intro-lead').textContent = D.lead || '';
    var total = 0;
    (D.blocks || []).forEach(function (b) { total += (b.items || []).length + (b.pairs || []).length; });
    $('intro-count').textContent = ar(total) + ' جملة';
    var box = $('intro-body');
    box.innerHTML = '';

    function line(en, ar2, map, cls) {
      var b = document.createElement('button');
      b.className = 'intro-line' + (cls ? ' ' + cls : '');
      b.innerHTML = '<span class="il-txt"><b dir="ltr">' + esc(en) + '</b><small>' + esc(ar2) + '</small></span>' +
        '<span class="il-play">' + SVG_SPEAKER + '</span>';
      b.addEventListener('click', function () { introPlay(map); });
      return b;
    }

    (D.blocks || []).forEach(function (b) {
      var h = document.createElement('p');
      h.className = 'set-label';
      h.textContent = b.name;
      box.appendChild(h);
      if (b.hint) {
        var hint = document.createElement('p');
        hint.className = 'intro-hint';
        hint.textContent = b.hint;
        box.appendChild(hint);
      }
      (b.items || []).forEach(function (it) { box.appendChild(line(it.en, it.ar, it.audio)); });
      (b.pairs || []).forEach(function (pr) {
        var wrap = document.createElement('div');
        wrap.className = 'intro-pair';
        wrap.appendChild(line(pr.q_en, pr.q_ar, pr.q_audio, 'q'));
        wrap.appendChild(line(pr.a_en, pr.a_ar, pr.a_audio, 'a'));
        box.appendChild(wrap);
      });
      (b.notes || []).forEach(function (t) {
        var li = document.createElement('p');
        li.className = 'intro-note';
        li.textContent = t;
        box.appendChild(li);
      });
    });
  }

  function renderLevels() {
    var box = $('level-list');
    box.innerHTML = '';
    var lvs = levelNumbers();
    $('levels-count').textContent = ar(lvs.length) + ' مستويات';
    lvs.forEach(function (lv) {
      var p = progressOf(levelLessons(lv));
      /* the same wording as the level page: lessons first, the review named apart */
      var rvN = levelLessons(lv).filter(function (L2) {
        return L2.kind === 'review' || /^مراجعة المستوى/.test(L2.title || '');
      }).length;
      var mainN = p.total - rvN;
      var mk = mistakesInLevel(lv);
      var m = lvlMeta(lv), ps = lvlPassed()[lv];
      var b = document.createElement('button');
      b.className = 'lesson-row level-row' + (ps ? ' done' : '');
      b.innerHTML = '<span class="lesson-num">' + ar(lv) + '</span>' +
        '<span class="lesson-txt"><b>' + lvlName(lv) + (m && m.name ? ' · ' + esc(m.name) : '') +
        (ps ? '<span class="lesson-mark">✓ عدّيت الاختبار</span>' : '') + '</b><small>' +
        (m && m.cefr ? esc(m.cefr) + ' · ' : '') +
        ar(mainN) + ' درس' + (rvN ? ' + ' + (rvN === 1 ? 'مراجعة' : ar(rvN) + ' مراجعة') : '') +
        ' · خلصت ' + ar(p.done) +
        (mk ? ' · ' + ar(mk) + ' غلطة للمراجعة' : '') + '</small></span>' +
        '<span class="level-pct">' + ar(p.pct) + '%</span>' +
        '<span class="lesson-go">›</span>';
      b.addEventListener('click', function () { openCourse(lv); });
      box.appendChild(b);
    });
  }

  /* ---------- lesson zero: alphabet, sounds, reading a word ---------- */
  function zeroPlay(audio) {
    var src = audio && (audio[voice] || audio.aria);
    if (!src) return;
    vocabAudio.src = src;
    play(vocabAudio);
  }

  function renderZero() {
    var Z = window.ZERO || { letters: [], rules: [], steps: [] };
    $('zero-count').textContent = ar((Z.letters || []).length) + ' حرف';
    var body = $('zero-body');
    body.innerHTML = '';

    var h1 = document.createElement('p');
    h1.className = 'pairs-label';
    h1.textContent = 'الحروف وأصواتها';
    body.appendChild(h1);

    var grid = document.createElement('div');
    grid.className = 'zero-grid';
    grid.setAttribute('dir', 'ltr');
    (Z.letters || []).forEach(function (L2) {
      var b2 = document.createElement('button');
      b2.className = 'zero-letter';
      b2.innerHTML = '<b dir="ltr">' + esc(L2.l) + '</b><span dir="ltr">' + esc(L2.w) + '</span><i>' + escAr(L2.ar) + '</i>';
      b2.addEventListener('click', function () { zeroPlay(L2.audio); });
      grid.appendChild(b2);
    });
    body.appendChild(grid);

    var h2 = document.createElement('p');
    h2.className = 'pairs-label';
    h2.textContent = 'قواعد القراءة';
    body.appendChild(h2);

    (Z.rules || []).forEach(function (r, i) {
      var card = document.createElement('div');
      card.className = 'zero-rule';
      card.innerHTML = '<b>' + ar(i + 1) + '. ' + escAr(r.t) + '</b><p>' + escAr(r.d) + '</p>';
      body.appendChild(card);
    });

    var h3 = document.createElement('p');
    h3.className = 'pairs-label';
    h3.textContent = 'اقرا كلمة خطوة خطوة';
    body.appendChild(h3);

    (Z.steps || []).forEach(function (st) {
      var row = document.createElement('button');
      row.className = 'zero-step';
      var parts = (st.parts || []).join(' · ');
      row.innerHTML = '<b dir="ltr">' + esc(st.en) + '</b><span dir="ltr">' + esc(parts) + '</span><i>' + escAr(st.ar) + '</i>';
      row.addEventListener('click', function () { zeroPlay(st.audio); });
      body.appendChild(row);
    });
  }

  /* ---------- level review: the rules and key sentences of one level ---------- */
  function renderReview(lv) {
    var ls = levelLessons(lv);
    $('lr-title').textContent = 'مراجعة ' + lvlName(lv);
    $('lr-count').textContent = ar(ls.length) + ' درس';
    $('lr-lead').textContent = 'ملخص سريع لقواعد المستوى وأهم جمله. ارجع له قبل امتحان المستوى في أي وقت، ودوس على أي جملة تسمعها.';
    var G = COURSE.grammar || {};
    var body = $('lr-body');
    body.innerHTML = '';

    var byEn = {};
    ls.forEach(function (L2) {
      (L2.items || []).forEach(function (it) { if (it.en && !byEn[it.en]) byEn[it.en] = it; });
    });

    var order = [], byRule = {};
    ls.forEach(function (L2) {
      var g = G[L2.grammar];
      if (!g || !g.name) return;
      if (!byRule[L2.grammar]) { byRule[L2.grammar] = { g: g }; order.push(L2.grammar); }
    });

    var h1 = document.createElement('p');
    h1.className = 'pairs-label';
    h1.textContent = 'قواعد المستوى (' + ar(order.length) + ')';
    body.appendChild(h1);

    order.forEach(function (key) {
      var g = byRule[key].g;
      var card = document.createElement('div');
      card.className = 'lr-rule';
      var t = document.createElement('b');
      t.setAttribute('dir', 'auto');
      t.textContent = g.name;
      card.appendChild(t);
      if (g.short) {
        var sh = document.createElement('span');
        sh.className = 'lr-short';
        sh.textContent = g.short;
        card.appendChild(sh);
      }
      var exs = (g.examples || []).filter(function (x) { return byEn[x]; }).slice(0, 3);
      if (exs.length) {
        var box = document.createElement('div');
        box.className = 'pairs-list';
        exs.forEach(function (en) {
          var it = byEn[en];
          var b2 = document.createElement('button');
          b2.className = 'pair';
          b2.setAttribute('dir', 'ltr');
          b2.textContent = en;
          b2.addEventListener('click', function () {
            var src = it.audio[voice] || it.audio.aria;
            if (src) { vocabAudio.src = src; play(vocabAudio); }
          });
          box.appendChild(b2);
        });
        card.appendChild(box);
      }
      body.appendChild(card);
    });

    var h2 = document.createElement('p');
    h2.className = 'pairs-label';
    h2.textContent = 'أهم جمل المستوى';
    body.appendChild(h2);
    var list = document.createElement('div');
    list.className = 'lr-sents';
    ls.forEach(function (L2) {
      var it = (L2.items || [])[0];
      if (!it) return;
      var row = document.createElement('button');
      row.className = 'lr-sent';
      var en = document.createElement('span');
      en.setAttribute('dir', 'ltr');
      en.textContent = it.en;
      var ar2 = document.createElement('b');
      ar2.textContent = it.ar;
      row.appendChild(en);
      row.appendChild(ar2);
      row.addEventListener('click', function () {
        var src = it.audio[voice] || it.audio.aria;
        if (src) { vocabAudio.src = src; play(vocabAudio); }
      });
      list.appendChild(row);
    });
    body.appendChild(list);
  }

  function renderCourse(lv) {
    lv = lv || 1;
    curLevel = lv;
    var box = $('lesson-list');
    box.innerHTML = '';
    var all = levelLessons(lv);
    var mc = all.filter(function (L2) { return L2.kind !== 'review'; }).length;
    var rc = all.length - mc;
    $('course-count').textContent = ar(mc) + ' درس' + (rc ? ' + ' + (rc === 1 ? 'مراجعة' : ar(rc) + ' مراجعة') : '');
    if ($('course-title')) $('course-title').textContent = lvlName(lv);
    var lm = lvlMeta(lv);
    if ($('course-lead')) $('course-lead').textContent = (lm && lm.lead) ? lm.lead : '';
    if ($('course-test-sub')) {
      var lps = lvlPassed()[lv], nq = ltSize(lv);
      $('course-test-sub').textContent = lps
        ? 'خلصته بـ ' + ar(lps.pct) + '% · تقدر تعيده'
        : (ar(nq) + ' سؤال · محتاج ' + ar(ltNeed(nq)) + ' صح عشان المستوى يقفل');
    }
    var lp = progressOf(levelLessons(lv));
    if ($('cp-label')) $('cp-label').textContent = 'خلصت ' + ar(lp.done) + ' من ' + ar(mc) + ' درس في ' + lvlName(lv) + (rc ? ' · والمراجعة لوحدها' : '');
    if ($('cp-pct')) $('cp-pct').textContent = ar(lp.pct) + '%';
    if ($('cp-fill')) $('cp-fill').style.width = lp.pct + '%';
    if ($('course-zero')) $('course-zero').hidden = (lv !== 1);
    var dm = doneMap();
    var here = lessonNo;
    if (!here || dm[here] || levelOf(here) !== lv) {
      here = 0;
      for (var q = 1; q <= COURSE.lessons.length; q++) { if (levelOf(q) === lv && !dm[q]) { here = q; break; } }
    }
    var bonusMarked = false, reviewMarked = false;
    COURSE.lessons.forEach(function (L2, i) {
      var no = i + 1;
      if ((L2.level || 1) !== lv) return;
      if (L2.kind === 'bonus' && !bonusMarked) {
        bonusMarked = true;
        var sep = document.createElement('p');
        sep.className = 'set-label';
        sep.textContent = 'دروس زيادة';
        box.appendChild(sep);
      }
      if (L2.kind === 'review' && !reviewMarked) {
        reviewMarked = true;
        var sepR = document.createElement('p');
        sepR.className = 'set-label';
        sepR.textContent = 'مراجعة المستوى';
        box.appendChild(sepR);
      }
      var isDone = !!dm[no];
      var b = document.createElement('button');
      b.className = 'lesson-row' + (isDone ? ' done' : '');
      b.innerHTML = '<span class="lesson-num">' + ar(posInLevel(no)) + '</span>' +
        '<span class="lesson-txt"><b>' + esc(L2.title) + (isDone ? '<span class="lesson-mark">✓ خلصت</span>' : '') +
        '</b><small>' + esc(L2.sub) + '</small></span>' +
        (no === here && !isDone ? '<span class="lesson-here">كمّل من هنا</span>' : '') +
        '<span class="lesson-go">›</span>';
      b.addEventListener('click', function () {
        setLesson(i + 1);
        show('lesson');
        history.pushState({ s: 'lesson' }, '', '#lesson');
      });
      box.appendChild(b);
    });
  }

  /* the last lesson of a level is a review: every rule of the level in one page */
  function levelRuleIds(lv) {
    var seen = {}, out = [];
    levelLessons(lv).forEach(function (L2) {
      var k = L2.grammar;
      if (k && !seen[k] && (COURSE.grammar || {})[k]) { seen[k] = 1; out.push(k); }
    });
    return out;
  }

  function renderLevelRules(gc, lv, skip) {
    var keys = levelRuleIds(lv).filter(function (k) { return k !== skip; });
    var h = '<b>قواعد ' + esc(lvlName(lv)) + ' في صفحة</b>' +
      '<p class="rules-lead">' + ar(keys.length) + ' قاعدة عدّت عليك في المستوى ده. دوس على أي مثال تسمعه.</p>' +
      '<div class="rule-list">';
    keys.forEach(function (k) {
      var R2 = (COURSE.grammar || {})[k] || {};
      h += '<div class="rule-item"><b>' + mixName(R2.name || '') + '</b>' +
        '<small>' + escAr(R2.tip || R2.why || '') + '</small><div class="g-ex"></div></div>';
    });
    h += '</div>';
    gc.hidden = false;
    gc.innerHTML = h;
    var boxes = gc.querySelectorAll('.rule-item .g-ex');
    keys.forEach(function (k, i) {
      var R2 = (COURSE.grammar || {})[k] || {};
      (R2.examples || []).forEach(function (txt) {
        var eb = document.createElement('button');
        eb.className = 'g-ex-btn';
        eb.setAttribute('dir', 'ltr');
        eb.textContent = txt;
        eb.addEventListener('click', function () { playSentence(txt); });
        if (boxes[i]) boxes[i].appendChild(eb);
      });
    });
  }

  function renderLesson() {
    var L2 = lesson();
    /* a tick on the ways you already finished in this lesson; none of them is required */
    var md = modeMap()[lessonNo] || {};
    Array.prototype.forEach.call(document.querySelectorAll('#screen-lesson .mode[data-mode]'), function (b) {
      var mk = b.querySelector('.mode-done');
      if (md[b.getAttribute('data-mode')]) {
        if (!mk) {
          mk = document.createElement('span');
          mk.className = 'mode-done';
          mk.textContent = '✓';
          b.appendChild(mk);
        }
      } else if (mk) { mk.parentNode.removeChild(mk); }
    });
    $('ls-title').textContent = 'الدرس ' + ar(posInLevel(lessonNo));
    $('ls-num').textContent = ar(posInLevel(lessonNo)) + ' من ' + ar(levelLessons(levelOf(lessonNo)).length);
    $('ls-sub').textContent = L2.title + ' — ' + L2.sub;
    var nl = $('ls-next-lesson');
    if (nl) nl.textContent = nextInLevel(lessonNo) ? 'الدرس اللي بعده' : 'رجوع للكورس';
    var G = (COURSE.grammar || {})[L2.grammar];
    var gc = $('ls-grammar');
    if (L2.kind === 'review') {
      renderLevelRules(gc, levelOf(lessonNo), L2.grammar);
    } else if (G) {
      gc.hidden = false;
      gc.innerHTML = '<b>القاعدة: ' + mixName(G.name) + '</b><p>' + escAr(G.why) + '</p>' +
        '<div class="g-ex"></div><p>' + escAr(G.tip) + '</p>';
      var gex = gc.querySelector('.g-ex');
      (G.examples || []).forEach(function (txt) {
        var eb = document.createElement('button');
        eb.className = 'g-ex-btn';
        eb.setAttribute('dir', 'ltr');
        eb.textContent = txt;
        eb.addEventListener('click', function () { playSentence(txt); });
        gex.appendChild(eb);
      });
    } else { gc.hidden = true; gc.innerHTML = ''; }
    var t = (COURSE.traps || {})[L2.trap];
    var trapEx = [];
    if (t && t.pattern) {
      var rx = null;
      try { rx = new RegExp(t.pattern, 'i'); } catch (e) { rx = null; }
      var pool = (L2.items || []).concat(L2.vocab || []);
      for (var q = 0; q < pool.length && trapEx.length < 5; q++) {
        if (rx && rx.test((pool[q].en || '').replace(/[^A-Za-z ]/g, ''))) trapEx.push(pool[q]);
      }
    }
    $('ls-trap').hidden = !t;
    $('ls-trap').innerHTML = t
      ? '<b>غلطة شائعة عند المصريين: ' + mixName(t.name) + '</b><p>' + escAr(t.why) + '</p>' +
        (trapEx.length ? '<p class="pairs-label">أمثلة على الصوت ده من الدرس</p><div class="pairs-list"></div>' : '') +
        '<p>' + escAr(t.tip) + '</p>'
      : '';
    if (t && trapEx.length) {
      var tbox = $('ls-trap').querySelector('.pairs-list');
      trapEx.forEach(function (it2) {
        var eb2 = document.createElement('button');
        eb2.className = 'pair';
        eb2.setAttribute('dir', 'ltr');
        eb2.textContent = it2.en;
        eb2.addEventListener('click', function () {
          var src2 = it2.audio[voice] || it2.audio.aria;
          if (src2) { vocabAudio.src = src2; play(vocabAudio); }
        });
        tbox.appendChild(eb2);
      });
    }
    var v = $('ls-vocab');
    v.innerHTML = '';
    (L2.vocab || []).forEach(function (w) {
      var b = document.createElement('button');
      b.className = 'vocab-chip';
      b.innerHTML = '<b dir="ltr">' + esc(w.en) + '</b><small>' + esc(w.ar) + '</small>';
      b.addEventListener('click', function () {
        vocabAudio.src = w.audio[voice] || w.audio.aria;
        play(vocabAudio);
      });
      v.appendChild(b);
    });
    track('lesson_open', { lesson: lessonNo });
  }

  /* ---------- lesson finished ---------- */
  var MODE_NAMES = { read: 'صوت وكتابة', listen: 'صوت بس', dictation: 'إملاء', build: 'ركّب الجملة' };

  function showDone(mode) {
    var L2 = lesson();
    markDone(lessonNo);
    markMode(lessonNo, mode);
    if (mode === 'dictation' && state.dict.attempts && state.dict.correct === state.dict.attempts) store('efz-clean', '1');
    var st = bumpStreak();
    var last = !nextInLevel(lessonNo);
    var prog = progressOf(COURSE.lessons || []);
    $('done-bar').textContent = L2.title;
    $('done-title').textContent = 'خلصت الدرس ' + ar(posInLevel(lessonNo)) + ' — ' + L2.title;

    /* the line under the title is the encouragement, and it says what actually happened */
    var enc;
    if (prog.pct >= 100) enc = 'خلّصت الكورس كله. حاجة كبيرة بجد.';
    else if (st.n >= 3) enc = 'سلسلة ' + ar(st.n) + ' أيام ورا بعض. استمر.';
    else if (prog.done === 1) enc = 'أول درس خلص. أحسن حاجة إنك بدأت.';
    else if (last) enc = 'خلصت ' + lvlName(levelOf(lessonNo)) + ' كله.';
    else enc = 'تمام كده، باقي ' + ar(prog.total - prog.done) + ' درس في الكورس.';
    $('done-stats').textContent = enc;

    /* one short result line: what you did in this round, nothing else */
    var one = '';
    if (mode === 'dictation' && state.dict.attempts) one = 'صح ' + ar(state.dict.correct) + ' من ' + ar(state.dict.attempts);
    var bTotal = build.list ? build.list.length - (build.skippedN || 0) : 0;
    if (bTotal > 0) one = (one ? one + ' · ' : '') + 'ركّب الجملة ' + ar(build.ok || 0) + ' من ' + ar(bTotal);
    if (rev.list && rev.list.length) one = (one ? one + ' · ' : '') + 'راجع اللي غلطت فيه ' + ar(rev.ok || 0) + ' من ' + ar(rev.list.length);
    $('done-result').hidden = !one;
    $('done-result').innerHTML = one
      ? '<div class="dr-row"><span>نتيجتك</span><b>' + esc(one) + '</b></div>'
      : '';

    $('done-streak').innerHTML = 'خلّصت ' + ar(prog.done) + ' من ' + ar(prog.total) + ' ' + pctParen(prog.pct) +
      (st.n >= 2 ? ' · سلسلة ' + ar(st.n) + ' أيام' : '');
    $('done-sub').textContent = ar(N) + ' جمل في وضع «' + (MODE_NAMES[mode] || mode) + '».';
    var gL = (COURSE.grammar || {})[L2.grammar], trL = (COURSE.traps || {})[L2.trap];
    var learned = [ar(N) + ' جمل و' + ar((L2.vocab || []).length) + ' كلمة'];
    if (gL) learned.push('قاعدة: ' + gL.name);
    if (trL) learned.push('غلطة شائعة: ' + trL.name);
    var dl = $('done-learned');
    dl.innerHTML = '';
    learned.forEach(function (txt) {
      var sp = document.createElement('span');
      sp.textContent = txt;
      sp.setAttribute('dir', 'auto');
      dl.appendChild(sp);
    });
    $('done-next').textContent = 'الدرس اللي بعده';
    $('done-next').hidden = !!last;
    $('done-next').setAttribute('data-last', last ? '1' : '');
    history.pushState({ s: 'done' }, '', '#done');
    show('done');
  }

  /* =========================================================
     END OF LESSON: build a sentence, then a round on your own mistakes
     ========================================================= */
  var build = { list: [], i: 0, mode: null, tokens: [], placed: [], order: [] };

  function finishLesson(mode) { startBuild(mode); }

  /* six sentences whenever the lesson has six: short ones only fill the gaps */
  function buildPool() {
    var long = [], short = [];
    (items || []).forEach(function (x) {
      (x.en.split(' ').length >= 3 ? long : short).push(x);
    });
    long.sort(function (a, b) { return b.en.split(' ').length - a.en.split(' ').length; });
    short.sort(function (a, b) { return b.en.split(' ').length - a.en.split(' ').length; });
    return long.concat(short);
  }

  function startBuild(mode) {
    build.mode = mode;
    build.i = 0;
    build.ok = 0;
    build.skipped = false;
    build.skippedN = 0;
    build.list = [];
    var pool = buildPool();
    build.list = pool.slice(0, 6);
    if (!build.list.length) { startReviewRound(mode); return; }
    buildRender();
    show('build');
    history.pushState({ s: 'build' }, '', '#build');
  }

  function startBuildMode() {
    var pool = buildPool();
    build.mode = 'build';
    build.i = 0;
    build.ok = 0;
    build.skipped = false;
    build.skippedN = 0;
    build.list = pool.slice(0, 6);
    if (!build.list.length) { show('lesson'); return; }
    buildRender();
    show('build');
    history.pushState({ s: 'build' }, '', '#build');
  }

  /* the full stop belongs to the sentence, not to the last chip in the bank */
  function buildSplit(en) {
    var s = String(en || '');
    var m = s.match(/([.!?\u061F]+)\s*$/);
    var tail = m ? m[1] : '';
    var body = m ? s.slice(0, m.index) : s;
    return { tokens: body.split(/\s+/).filter(Boolean), tail: tail };
  }

  function buildRender() {
    var it = build.list[build.i];
    var parts = buildSplit(it.en);
    build.tokens = parts.tokens;
    build.tail = parts.tail;
    build.placed = [];
    $('build-count').textContent = ar(build.i + 1) + ' من ' + ar(build.list.length);
    $('build-ar').textContent = it.ar;
    $('build-feedback').textContent = '';
    build.order = build.tokens.map(function (t, k) { return k; });
    for (var i = build.order.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = build.order[i]; build.order[i] = build.order[j]; build.order[j] = tmp;
    }
    buildDraw();
  }

  function buildDraw() {
    var toks = build.tokens;
    var slots = $('build-slots');
    slots.innerHTML = '';
    if (!build.placed.length) {
      var ph = document.createElement('span');
      ph.className = 'build-hint';
      ph.textContent = 'دوس على الكلمات بالترتيب';
      slots.appendChild(ph);
    }
    build.placed.forEach(function (k, pos) {
      var b = document.createElement('button');
      b.className = 'chip in';
      b.textContent = toks[k];
      b.addEventListener('click', function () { build.placed.splice(pos, 1); buildDraw(); });
      slots.appendChild(b);
    });
    /* the full stop appears by itself once the sentence is complete */
    if (build.tail && build.placed.length === toks.length) {
      var tl = document.createElement('span');
      tl.className = 'build-tail';
      tl.textContent = build.tail;
      slots.appendChild(tl);
    }
    var pool = $('build-pool');
    pool.innerHTML = '';
    var used = {};
    build.placed.forEach(function (k) { used[k] = 1; });
    build.order.forEach(function (k) {
      var b = document.createElement('button');
      b.className = 'chip' + (used[k] ? ' gone' : '');
      b.textContent = toks[k];
      b.disabled = !!used[k];
      b.addEventListener('click', function () {
        if (build.placed.length >= build.tokens.length) return;
        build.placed.push(k);
        buildDraw();
        buildCheck();
      });
      pool.appendChild(b);
    });
  }

  function buildCheck() {
    if (build.placed.length !== build.tokens.length) return;
    var ok = build.placed.every(function (k, pos) { return k === pos; });
    if (!ok) {
      $('build-feedback').textContent = 'مش بالترتيب ده — دوس على أي كلمة فوق تشيلها وجرّب تاني';
      return;
    }
    $('build-feedback').innerHTML = '<span class="right">صح ✓</span>';
    build.ok = (build.ok || 0) + 1;
    var it = build.list[build.i];
    vocabAudio.src = it.audio[voice] || it.audio.aria;
    play(vocabAudio);
    track('build_done', { lesson: lessonNo });
    later(function () {
      if (build.i + 1 >= build.list.length) { startReviewRound(build.mode); return; }
      build.i++;
      buildRender();
    }, 1200);
  }

  $('build-skip').addEventListener('click', function () {
    /* skip this sentence only: the round carries on to the end */
    build.skipped = true;
    build.skippedN = (build.skippedN || 0) + 1;
    if (build.i + 1 >= build.list.length) { startReviewRound(build.mode); return; }
    build.i++;
    buildRender();
  });

  var rev = { list: [], i: 0, mode: null };
  function startReviewRound(mode) {
    rev.mode = mode;
    var all = mistakesAll();
    var mine = Object.keys(all).map(function (k) { return all[k]; }).filter(function (r) {
      return r && r.lesson === lessonNo && r.en;
    });
    mine.sort(function (a, b) { return (b.count || 1) - (a.count || 1); });
    rev.list = mine;
    rev.i = 0;
    rev.ok = 0;
    if (!rev.list.length) { showDone(mode); return; }
    revRender();
    show('review');
    history.pushState({ s: 'review' }, '', '#review');
  }

  /* the clip of a mistake, carrying the same build tag the lessons use */
  function audioForId(id) {
    var ls = COURSE.lessons || [];
    for (var i = 0; i < ls.length; i++) {
      var its = ls[i].items || [];
      for (var j = 0; j < its.length; j++) {
        if (its[j].id === id) return its[j].audio[voice] || its[j].audio.aria;
      }
    }
    return 'audio/course/' + voice + '/' + id + '.mp3';
  }

  function revRender() {
    var r = rev.list[rev.i];
    $('rev-count').textContent = ar(rev.i + 1) + ' من ' + ar(rev.list.length);
    $('rev-ar').textContent = r.ar || '';
    $('rev-input').value = '';
    $('rev-feedback').textContent = '';
    $('rev-next').hidden = true;
    mkAudio.src = audioForId(r.id);
  }

  $('rev-play').addEventListener('click', function () { play(mkAudio); });
  $('rev-form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var r = rev.list[rev.i];
    var said = $('rev-input').value || '';
    if (!said.trim()) {
      $('rev-feedback').textContent = 'اكتب إجابتك الأول';
      var rin = $('rev-input');
      rin.classList.remove('shake');
      void rin.offsetWidth;
      rin.classList.add('shake');
      try { rin.focus(); } catch (e2) { rin.focus(); }
      return;
    }
    var okNow = (norm(said) === norm(r.en));
    if (okNow) rev.ok = (rev.ok || 0) + 1;
    $('rev-feedback').innerHTML = okNow ? '<span class="right">صح ✓</span>' : 'الصح: ' + esc(r.en);
    $('rev-next').hidden = false;
  });
  $('rev-next').addEventListener('click', function () {
    rev.i++;
    if (rev.i >= rev.list.length) { showDone(rev.mode); return; }
    revRender();
  });

  function openLesson(no) {
    setLesson(no);
    renderLesson();
    show('lesson');
    history.pushState({ s: 'lesson' }, '', '#lesson');
  }

  $('lv-mistakes').addEventListener('click', function () {
    show('mistakes');
    history.pushState({ s: 'mistakes' }, '', '#mistakes');
  });

  function openCourse(lv) {
    renderCourse(lv || levelOf(lessonNo));
    show('course');
    history.pushState({ s: 'course' }, '', '#course');
  }

  $('done-next').addEventListener('click', function () {
    /* course order, not array order: the level's review lesson comes next */
    var nx = nextInLevel(lessonNo);
    if (!nx) { openCourse(levelOf(lessonNo)); return; }
    openLesson(nx);
  });
  $('done-course').addEventListener('click', function () { openCourse(levelOf(lessonNo)); });
  $('ls-next-lesson').addEventListener('click', function () {
    var nx = nextInLevel(lessonNo);
    if (!nx) { openCourse(levelOf(lessonNo)); return; }
    openLesson(nx);
  });

  function renderHome() {
    $('home-lesson').textContent = COURSE.title || 'المستوى الأول';
    var mainN = (COURSE.lessons || []).length;
    $('home-meta').textContent = ar(mainN) + ' درس في ' + ar(levelNumbers().length) + ' مستويات · 5 طرق عرض';
    if ($('grammar-count-sub')) $('grammar-count-sub').textContent = ar(Object.keys(COURSE.grammar || {}).length) + ' قاعدة قصيرة، بأمثلة من الدروس';
    refreshBadge();
    renderHomeProgress();
  }

  function markLast(mode, i) {
    if (i === N - 1) track('lesson_complete', { lesson: lessonNo, mode: mode });
  }

  /* ---------- grammar screen ---------- */
  function playSentence(txt) {
    var ls = COURSE.lessons || [];
    for (var i = 0; i < ls.length; i++) {
      var arr = ls[i].items || [];
      for (var j = 0; j < arr.length; j++) {
        if (arr[j].en === txt) {
          var src = arr[j].audio[voice] || arr[j].audio.aria;
          if (src) { vocabAudio.src = src; play(vocabAudio); }
          return;
        }
      }
    }
  }

  function renderGrammar() {
    var box = $('g-list');
    box.innerHTML = '';
    var G = COURSE.grammar || {};
    var gLv = {};
    (COURSE.lessons || []).forEach(function (L) { if (L.grammar) gLv[L.grammar] = (L.level || 1); });
    var keys = Object.keys(G);
    $('g-count').textContent = ar(keys.length) + ' قاعدة';
    if ($('g-lead')) $('g-lead').textContent = ar(keys.length) + ' قاعدة من كل المستويات، بالترتيب اللي بتظهر بيه في الدروس. كل مثال هنا جملة من درس، دوس عليه تسمعه.';
    if ($('g-title')) $('g-title').textContent = 'القواعد';
    var shownLv = 0;
    keys.forEach(function (k) {
      var g = G[k];
      var lvK = gLv[k] || 1;
      if (lvK !== shownLv) {
        shownLv = lvK;
        var sepLv = document.createElement('p');
        sepLv.className = 'set-label';
        sepLv.textContent = lvlName(lvK);
        box.appendChild(sepLv);
      }
      var d = document.createElement('div');
      d.className = 'g-card';
      d.innerHTML = '<b class="g-name">' + mixName(g.name) + '</b>' +
        '<span class="g-short">' + esc(g.short || '') + '</span>' +
        '<p>' + escAr(g.why) + '</p><div class="g-ex"></div><p class="g-tip">' + escAr(g.tip) + '</p>';
      var ex = d.querySelector('.g-ex');
      (g.examples || []).forEach(function (txt) {
        var b = document.createElement('button');
        b.className = 'g-ex-btn';
        b.setAttribute('dir', 'ltr');
        b.textContent = txt;
        b.addEventListener('click', function () { playSentence(txt); });
        ex.appendChild(b);
      });
      box.appendChild(d);
    });
  }

  /* ---------- mistakes screen ---------- */
  function startReview(k) {
    var r = mistakesAll()[k];
    if (!r) return;
    setLesson(r.lesson);
    var idx = -1;
    for (var i = 0; i < items.length; i++) if (items[i].id === r.id) idx = i;
    if (idx < 0) return;
    state.dict.i = idx;
    state.dictReview = k;
    /* always redraw: show() does nothing when the dictation screen is already the open one,
       and then the counter kept the sentence it had before */
    if (current === 'dictation') dictRender(); else show('dictation');
    history.pushState({ s: 'dictation' }, '', '#dictation');
  }

  function renderMistakes() {
    var all = mistakesAll();
    if (purgeOld(all)) store(MK, JSON.stringify(all));
    var keys = Object.keys(all).filter(function (k) {
      var r = all[k];
      return r && r.lesson;
    }).sort(function (x, y) {
      var a = all[x], b2 = all[y];
      if ((b2.count || 1) !== (a.count || 1)) return (b2.count || 1) - (a.count || 1);
      return (a.added || 0) - (b2.added || 0);
    });
    if ($('mk-title')) $('mk-title').textContent = 'أخطائي';
    var lvSet = {};
    keys.forEach(function (k) { lvSet[levelOf(all[k].lesson)] = 1; });
    $('mk-total').textContent = keys.length ? (ar(keys.length) + (keys.length === 1 ? ' خطأ' : ' أخطاء') + ' في ' + ar(Object.keys(lvSet).length) + ' من 6 مستويات') : '';
    var box = $('mk-list');
    box.innerHTML = '';
    if (!keys.length) {
      box.innerHTML = '<div class="mk-empty"><b>لسه مفيش أخطاء مسجلة</b></div>';
      return;
    }
    keys.forEach(function (k) {
      var r = all[k];
      var t = (COURSE.traps || {})[r.trap];
      var n = r.count || 1;
      var times = n === 1 ? 'غلطت فيها مرة' : (n === 2 ? 'غلطت فيها مرتين' : 'غلطت فيها ' + ar(n) + ' مرات');
      var d = document.createElement('div');
      d.className = 'mk-item';
      var waitDays = Math.max(1, Math.round(((r.due || 0) - Date.now()) / DAY));
      var when = (!r.due || r.due <= Date.now()) ? 'مستحقة للمراجعة دلوقتي'
        : 'المراجعة الجاية بعد ' + ar(waitDays) + (waitDays === 1 ? ' يوم' : ' أيام');
      d.innerHTML = '<div class="mk-top"><span>' + lvlName(levelOf(r.lesson)) + ' · ' + lessonLabel(r.lesson) + '</span>' +
        '<span class="mk-times">' + times + '</span></div>' +
        '<p class="mk-due">' + escAr(when) + ' · صح ' + ar(r.correct || 0) + ' من ' + ar(OUT_AFTER) + '</p>' +
        (r.wrong ? '<p class="mk-wrong">إجابتك: <b dir="ltr">' + esc(r.wrong) + '</b></p>' : '') +
        '<p class="mk-en" dir="ltr">' + esc(r.en) + '</p>' +
        '<p class="mk-ar">' + esc(r.ar) + '</p>' +
        (t ? '<p class="mk-trap"><b>' + mixName(t.name) + ':</b>&#160;' + escAr(t.why) + '</p>' : '');
      var acts = document.createElement('div');
      acts.className = 'mk-actions';
      var b1 = document.createElement('button');
      b1.textContent = 'راجعها';
      b1.addEventListener('click', function () { startReview(k); });
      var b2 = document.createElement('button');
      b2.className = 'ghost';
      b2.textContent = 'اسمعها';
      b2.addEventListener('click', function () {
        mkAudio.src = audioForId(r.id);
        play(mkAudio);
      });
      acts.appendChild(b1);
      acts.appendChild(b2);
      d.appendChild(acts);
      box.appendChild(d);
    });
    track('mistakes_open', { count: keys.length });
  }

  /* =========================================================
     LEVEL TEST: ten questions from the level's own lessons
     ========================================================= */
  var lt = { lv: 1, q: [], i: 0, ok: 0, cur: null, answered: false, missed: [] };
  var LT_PASS_PCT = 80;
  function ltNeed(total) { return Math.ceil(total * LT_PASS_PCT / 100); }

  /* the level exam is ten lesson questions plus one rule question, so the card states
     the number the learner will actually face */
  function ltSize(lv) {
    var n = Math.min(10, ltPool(lv).length);
    var G = COURSE.grammar || {}, has = false;
    levelLessons(lv).forEach(function (L2) {
      if (L2.grammar && G[L2.grammar] && G[L2.grammar].name && (L2.items || []).length) has = true;
    });
    return n + (has ? 1 : 0);
  }
  function ltPool(lv) {
    var out = [], seen = {};
    levelLessons(lv).forEach(function (L2) {
      (L2.items || []).forEach(function (it) {
        if (!it.en || !it.ar || seen[it.en]) return;
        seen[it.en] = 1;
        out.push(it);
      });
    });
    return out;
  }
  function ltShuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function ltPlay() {
    var it = lt.cur;
    if (!it || !it.audio) return;
    var src = it.audio[voice] || it.audio.aria;
    if (!src) return;
    ltAudio.src = src;
    play(ltAudio);
  }
  /* one rule question per level exam: a lesson sentence, and which rule it is using */
  function ltGrammarQ(lv) {
    var G = COURSE.grammar || {};
    var byRule = {};
    levelLessons(lv).forEach(function (L2) {
      var g = L2.grammar;
      if (!g || !G[g] || !G[g].name) return;
      if (!(L2.items || []).length) return;
      (byRule[g] = byRule[g] || []).push(L2);
    });
    var keys = Object.keys(byRule);
    if (!keys.length) return null;
    var key = keys[Math.floor(Math.random() * keys.length)];
    var pickL = byRule[key][Math.floor(Math.random() * byRule[key].length)];
    var it = pickL.items[Math.floor(Math.random() * pickL.items.length)];
    var right = G[key].name;
    /* distractors first from the rules this level itself teaches, then from the rest */
    var same = [], others = [];
    Object.keys(byRule).forEach(function (k) {
      if (k === key) return;
      var nm = G[k].name;
      if (nm && nm !== right) same.push(nm);
    });
    Object.keys(G).forEach(function (k) {
      if (k === key) return;
      var nm = G[k].name;
      if (nm && nm !== right) others.push(nm);
    });
    ltShuffle(same);
    ltShuffle(others);
    var opts = [right];
    same.concat(others).forEach(function (nm) {
      if (opts.length < 4 && opts.indexOf(nm) < 0) opts.push(nm);
    });
    ltShuffle(opts);
    return { kind: 'grammar', it: it, right: right, opts: opts };
  }
  function ltStart(lv) {
    lt.lv = lv;
    var all = ltPool(lv);
    var pool = ltShuffle(all.slice());
    var n = Math.min(10, pool.length);
    lt.q = [];
    for (var k = 0; k < n; k++) {
      lt.q.push({ it: pool[k], kind: (k % 2 === 0) ? 'meaning' : 'heard' });
    }
    var gq = ltGrammarQ(lv);
    if (gq) lt.q.push(gq);
    lt.i = 0;
    lt.ok = 0;
    lt.missed = [];
    $('lt-title').textContent = 'امتحان نهاية ' + lvlName(lv);
    $('lt-lvl').textContent = lvlName(lv);
    $('lt-q').hidden = false;
    $('lt-res').hidden = true;
    track('level_test_start', { level: lv });
    ltRender();
  }
  function ltRender() {
    var q = lt.q[lt.i];
    if (!q) { ltFinish(); return; }
    lt.cur = q.it;
    lt.answered = false;
    var body = $('lt-body');
    body.innerHTML = '';
    $('lt-count').textContent = 'سؤال ' + ar(lt.i + 1) + ' من ' + ar(lt.q.length);
    $('lt-kind').textContent = q.kind === 'meaning' ? 'اسمع واختار المعنى' : 'اسمع واختار الجملة';
    $('lt-next').disabled = true;
    $('lt-next').textContent = (lt.i + 1 === lt.q.length) ? 'خلص الاختبار' : 'التالي';

    if (q.kind === 'grammar') {
      $('lt-kind').textContent = 'سؤال القاعدة';
      var spg = document.createElement('button');
      spg.className = 'speaker';
      spg.innerHTML = SVG_SPEAKER;
      spg.setAttribute('aria-label', 'اسمع الجملة');
      spg.addEventListener('click', ltPlay);
      body.appendChild(spg);
      var qsent = document.createElement('p');
      qsent.className = 'q-sent';
      qsent.setAttribute('dir', 'ltr');
      qsent.setAttribute('lang', 'en');
      qsent.textContent = q.it.en;
      body.appendChild(qsent);
      var askg = document.createElement('p');
      askg.className = 'q-ask';
      askg.textContent = 'الجملة دي بتستخدم أنهي قاعدة؟';
      body.appendChild(askg);
      var og = document.createElement('div');
      og.className = 'q-opts';
      q.opts.forEach(function (nm) {
        var bg = document.createElement('button');
        bg.className = 'q-opt';
        bg.textContent = nm;
        bg.setAttribute('dir', 'auto');
        bg.addEventListener('click', function () {
          if (lt.answered) return;
          lt.answered = true;
          if (nm === q.right) { lt.ok++; } else { lt.missed.push(q.it); }
          Array.prototype.forEach.call(og.children, function (c) {
            c.disabled = true;
            if (c.textContent === q.right) c.classList.add('ok');
            else if (c === bg) c.classList.add('bad');
          });
          $('lt-next').disabled = false;
        });
        og.appendChild(bg);
      });
      body.appendChild(og);
      ltPlay();
      return;
    }
    var sp = document.createElement('button');
    sp.className = 'speaker';
    sp.innerHTML = SVG_SPEAKER;
    sp.setAttribute('aria-label', 'اسمع الجملة');
    sp.addEventListener('click', ltPlay);
    body.appendChild(sp);

    var ask = document.createElement('p');
    ask.className = 'q-ask';
    ask.textContent = q.kind === 'meaning' ? 'اسمع الجملة واختار معناها الصح' : 'اسمع الجملة واختار الكلام اللي سمعته';
    body.appendChild(ask);

    var right = (q.kind === 'meaning') ? q.it.ar : q.it.en;
    var need = (q.kind === 'meaning') ? 4 : 3;
    var rest = ltPool(lt.lv).filter(function (x) { return x.id !== q.it.id; });
    var picks = [right], guard = 0;
    while (picks.length < need && rest.length && guard < 80) {
      guard++;
      var cand = rest[Math.floor(Math.random() * rest.length)];
      var txt = (q.kind === 'meaning') ? cand.ar : cand.en;
      if (picks.indexOf(txt) < 0) picks.push(txt);
    }
    ltShuffle(picks);

    var opts = document.createElement('div');
    opts.className = 'q-opts';
    picks.forEach(function (txt) {
      var b = document.createElement('button');
      b.className = 'q-opt';
      b.textContent = txt;
      if (q.kind === 'heard') { b.setAttribute('dir', 'ltr'); b.setAttribute('lang', 'en'); }
      b.addEventListener('click', function () {
        if (lt.answered) return;
        lt.answered = true;
        if (txt === right) { lt.ok++; } else { lt.missed.push(q.it); }
        Array.prototype.forEach.call(opts.children, function (c) {
          c.disabled = true;
          if (c.textContent === right) c.classList.add('ok');
          else if (c === b) c.classList.add('bad');
        });
        $('lt-next').disabled = false;
      });
      opts.appendChild(b);
    });
    body.appendChild(opts);
    ltPlay();
  }
  function ltNext() {
    if (!lt.answered) return;
    lt.i++;
    try { ltAudio.pause(); } catch (e) {}
    if (lt.i >= lt.q.length) { ltFinish(); return; }
    ltRender();
  }
  function ltFinish() {
    var total = lt.q.length || 1;
    var pct = Math.round(lt.ok * 100 / total);
    var pass = pct >= LT_PASS_PCT;
    if (pass) setLvlPassed(lt.lv, pct);
    $('lt-q').hidden = true;
    $('lt-res').hidden = false;
    $('lt-count').textContent = '';
    $('lt-pct').textContent = ar(pct) + '%';
    $('lt-line').innerHTML = 'جبت ' + ar(lt.ok) + ' من ' + ar(total) + ' صح. ' +
      (pass ? 'المستوى ده خلص خلاص.' : 'محتاج ' + ar(ltNeed(total)) + ' من ' + ar(total) + ' صح ' + pctParen(LT_PASS_PCT) + ' عشان المستوى يتقفل.');
    var rows = '';
    lt.missed.forEach(function (it) {
      /* an exam miss is a miss like any other: it goes to "أخطائي" with the rest */
      var no = lessonOfItem(it);
      if (no) noteMistake(no, it, 'exam', '');
      rows += '<div class="res-row"><span dir="ltr" style="text-align:left">' + esc(it.en) + '</span><b>' + esc(it.ar) + '</b></div>';
    });
    $('lt-rows').innerHTML = rows
      ? '<p class="pairs-label">الجمل اللي فاتتك</p><div class="res-rows">' + rows + '</div>'
      : '<p class="pairs-label">مفيش ولا جملة فاتتك.</p>';
    var lvs = levelNumbers(), nx = null;
    for (var i = 0; i < lvs.length; i++) { if (lvs[i] > lt.lv) { nx = lvs[i]; break; } }
    $('lt-note').textContent = pass
      ? (nx ? 'المستوى اللي بعده مفتوح لك.' : 'ده آخر مستوى موجود دلوقتي.')
      : 'اقرا الجمل اللي فاتتك مرة كمان، وبعدها جرّب تاني.';
    $('lt-again').textContent = pass ? 'أعد الاختبار' : 'جرّب تاني';
    track('level_test_done', { level: lt.lv, pct: pct, pass: pass });
    renderCourse(lt.lv);
  }

  $('lt-next').addEventListener('click', ltNext);
  $('lt-again').addEventListener('click', function () { ltStart(lt.lv); });
  $('lt-back-course').addEventListener('click', function () { openCourse(lt.lv); });
  $('course-test').addEventListener('click', function () {
    ltStart(curLevel);
    show('leveltest');
    history.pushState({ s: 'leveltest' }, '', '#leveltest');
  });

  if ($('leave-yes')) {
    $('leave-yes').addEventListener('click', function () {
      $('leave-confirm').hidden = true;
      var go = leaveNext;
      leaveNext = null;
      if (go) go();
    });
    $('leave-no').addEventListener('click', function () {
      $('leave-confirm').hidden = true;
      leaveNext = null;
    });
  }

  $('course-zero').addEventListener('click', function () {
    renderZero();
    show('zero');
    history.pushState({ s: 'zero' }, '', '#zero');
  });

  $('lv-review').addEventListener('click', function () {
    renderReview(curLevel);
    show('lreview');
    history.pushState({ s: 'lreview' }, '', '#lreview');
  });

  /* ---------- reset progress ---------- */
  $('set-reset').addEventListener('click', function () { $('reset-confirm').hidden = false; });
  $('reset-no').addEventListener('click', function () { $('reset-confirm').hidden = true; });
  $('reset-confirm').addEventListener('click', function (e) {
    if (e.target === $('reset-confirm')) $('reset-confirm').hidden = true;
  });
  $('reset-yes').addEventListener('click', function () {
    ['efz-done', 'efz-mistakes', 'efz-lvlpass', 'efz-events', 'efz-rate', 'efz-clean', 'efz-lesson'].forEach(function (k) {
      try { localStorage.removeItem(k); } catch (e) {}
    });
    lessonNo = 1;
    $('reset-confirm').hidden = true;
    $('set-reset').textContent = 'اتمسح. تقدر تصفّر تاني في أي وقت';
    refreshBadge();
    renderHomeProgress();
    renderLevels();
    renderCourse(curLevel);
    track('progress_reset', {});
  });

  /* ---------- navigation ---------- */
  /* =========================================================
     CHAT — one screen, five questions, spoken answers.
     every reply goes through chatReply(): the backend is
     plugged in there (CHAT_API) and the screen never changes.
     ========================================================= */
  var CHAT_API = 'https://script.google.com/macros/s/AKfycby6D7vvBn93IW8Tdj9QHaB66IN78zbvaAqJwWQIBE8Q8lx6cXkDrY_PcmAntUWBZV3zkA/exec';
  var CHAT_TOTAL = 5;

  var chat = { qs: [], i: 0, right: 0, busy: false, done: false, rec: null, listening: false };

  function chatSr() { return window.SpeechRecognition || window.webkitSpeechRecognition || null; }
  function chatHint(msg) { var h = $('ch-hint'); if (h) h.textContent = msg || ''; }

  /* a bubble: parts are {t:'ar'|'en'|'muted', s:'text'} and are always set as text */
  function chatBubble(who, parts) {
    var d = document.createElement('div');
    d.className = 'bub ' + who;
    (parts || []).forEach(function (part) {
      var el = document.createElement('p');
      if (part.t === 'en') el.className = 'en';
      if (part.t === 'muted') el.className = 'note';
      el.textContent = part.s || '';
      d.appendChild(el);
    });
    var log = $('ch-log');
    log.appendChild(d);
    log.scrollTop = log.scrollHeight;
    return d;
  }

  /* the pronunciation button plays the lesson's own recording, never a browser voice */
  function chatSpeakBtn(host, item) {
    if (!host || !item || !item.audio) return;
    var src = item.audio[voice] || item.audio.aria;
    if (!src) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'say';
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/></svg><span>اسمعها</span>';
    b.addEventListener('click', function () {
      chatAudio.src = src;
      play(chatAudio);
    });
    host.appendChild(b);
  }

  function chatNorm(str) {
    return String(str || '').toLowerCase().replace(/[’`]/g, "'")
      .replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
  }

  /* the local checker: used until the backend exists, and whenever it cannot answer.
     each line carries its own language so an English sentence inside an Arabic answer
     never gets dragged into the wrong direction */
  function chatLocal(a) {
    var want = chatNorm(a.expected), got = chatNorm(a.said);
    if (!got) {
      return {
        ok: false, say: a.expected,
        lines: [{ t: 'ar', s: 'مسعتش حاجة. دوس على المايك تاني وقول الجملة بوضوح.' },
                { t: 'en', s: 'I did not hear anything. Try again.' }]
      };
    }
    if (got === want || got.indexOf(want) >= 0) {
      return {
        ok: true, say: a.expected,
        lines: [{ t: 'ar', s: 'تمام، الجملة طلعت صح.' },
                { t: 'en', s: 'Perfect. Say it once more, a little faster.' }]
      };
    }
    var w = want.split(' '), g = got.split(' ');
    var missing = w.filter(function (x) { return g.indexOf(x) < 0; });
    if (!missing.length) {
      return {
        ok: true, say: a.expected,
        lines: [{ t: 'ar', s: 'نفس الكلمات بس بترتيب مختلف. الترتيب الصح:' },
                { t: 'en', s: a.expected },
                { t: 'en', s: 'Very close. Try it in this order.' }]
      };
    }
    return {
      ok: missing.length <= Math.max(1, Math.floor(w.length / 3)),
      say: a.expected,
      lines: [{ t: 'ar', s: 'الصح كده:' },
              { t: 'en', s: a.expected },
              { t: 'ar', s: 'ناقصك الكلمات دي:' },
              { t: 'en', s: missing.slice(0, 4).join(', ') },
              { t: 'en', s: 'Almost. Say the whole sentence.' }]
    };
  }

  /* the one place the backend lives: same shape for the apps script later */
  function noUpload() { try { return localStorage.getItem('efz-noupload') === '1'; } catch (e) { return false; } }

  function chatReply(a) {
    /* practice with nothing leaving the phone: the sentence is checked here */
    if (noUpload()) { var loc = chatLocal(a); loc.local = true; return Promise.resolve(loc); }
    if (!CHAT_API) return Promise.resolve(chatLocal(a));
    /* a slow or dead backend must never freeze the screen: the local checker answers
       after 20 seconds (a cold apps script takes about 13) and the session carries on */
    var giveUp = new Promise(function (resolve) { setTimeout(function () { resolve(null); }, 25000); });
    var call = fetch(CHAT_API, {
      method: 'POST',
      /* text/plain keeps it a simple request: no preflight to answer on the other side */
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({}, a, who()))
    }).then(function (r) { return r.json(); });
    return Promise.race([call, giveUp]).then(function (j) {
      if (j && j.limit) return { ok: false, say: '', lines: [{ t: 'ar', s: limitText(j.limit) }] };
      if (!j || (!j.lines && !j.fix)) throw new Error('no reply');
      return j;
    }).catch(function () {
      var f = chatLocal(a);
      f.offline = true;
      return f;
    });
  }

  function chatPaintMic() {
    var b = $('ch-mic');
    if (!b) return;
    b.classList.toggle('listening', !!chat.listening);
    b.disabled = !!(chat.busy || chat.done || noUpload());
  }

  function chatReset() {
    chat.qs = []; chat.i = 0; chat.right = 0; chat.busy = false;
    chat.done = false; chat.listening = false; chat.rec = null;
    $('ch-log').innerHTML = '';
    $('ch-live').textContent = '';
    $('ch-input').value = '';
    $('ch-count').textContent = '';
    $('ch-bar').hidden = false;
    var items = (lesson().items || []).filter(function (it) { return it && it.en && it.ar; });
    for (var k = 0; k < CHAT_TOTAL && items.length; k++) chat.qs.push(items[k % items.length]);
    chatPaintMic();
    if (!items.length) { chatHint('الدرس ده مفيهوش جمل للمحادثة.'); return; }
    if (noUpload()) chatHint('وضع من غير رفع: التصحيح بيحصل على الموبايل، مفيش رسايل ولا صوت بيطلعوا للنت. اكتب جملتك تحت.');
    else if (!srWorks() && !(window.EFZREC && EFZREC.ok())) chatHint('المايك مش متاح هنا. اكتب إجابتك في الخانة تحت، وهنكمل عادي.');
    else chatHint('دوس على المايك وقول الجملة بالإنجليزي');
    chatBubble('bot', [{ t: 'ar', s: 'أهلًا. خمس جمل بس، وأنا هصححلك كل واحدة بالمصري، والرد الإنجليزي هيكون بسيط.' }]);
    chatNext();
  }

  function chatNext() {
    if (chat.i >= chat.qs.length) { chatFinish(); return; }
    var it = chat.qs[chat.i];
    $('ch-count').textContent = 'سؤال ' + ar(chat.i + 1) + ' من ' + ar(chat.qs.length);
    if (noUpload()) chatHint('وضع من غير رفع: اكتب الجملة تحت، التصحيح على الموبايل بس.');
    else if (srWorks() || (window.EFZREC && EFZREC.ok())) chatHint('دوس على المايك وقول الجملة بالإنجليزي');
    chatBubble('bot', [{ t: 'ar', s: 'قول الجملة دي بالإنجليزي:' }, { t: 'ar', s: '«' + it.ar + '»' }]);
  }

  function chatSubmit(text) {
    if (chat.busy || chat.done) return;
    var said = String(text || '').trim();
    if (!said) return;
    var it = chat.qs[chat.i];
    if (!it) return;
    chat.busy = true;
    chatPaintMic();
    chatHint('بفكر…');
    chatBubble('me', [{ t: 'en', s: said }]);
    $('ch-input').value = '';
    chatReply({ said: said, expected: it.en, ar: it.ar, q: chat.i + 1, lesson: lesson().title || '' })
      .then(function (res) {
        if (res.ok) chat.right++;
        var lines = res.lines;
        if (!lines) {
          lines = [];
          if (res.fix) lines.push({ t: 'ar', s: res.fix });
          if (res.reply) lines.push({ t: 'en', s: res.reply });
        }
        var b = chatBubble('bot', lines);
        if (res.offline) chatBubble('bot', [{ t: 'muted', s: 'الرد اتأخر شوية، فجاوبت من عندي. جرّب تاني لو حابب.' }]);
        chatSpeakBtn(b, it);
        chat.i++;
        chat.busy = false;
        chatPaintMic();
        chatHint('');
        if (chat.i >= chat.qs.length) chatFinish();
        else chatNext();
      });
  }

  function chatFinish() {
    chat.done = true;
    chatPaintMic();
    chatHint('خلصت الحصة.');
    $('ch-count').textContent = 'خلصت';
    chatBubble('bot', [
      { t: 'ar', s: 'خلصنا: ' + ar(chat.right) + ' من ' + ar(chat.qs.length) + ' صح.' },
      { t: 'ar', s: 'المحادثة دي مفتوحة للكل، من غير اشتراك ولا قفل. تحب تجرب تاني؟' }
    ]);
    /* the answer bar goes away when the session is over: no dead mic, two clear ways out */
    $('ch-bar').hidden = true;
    var wrap = document.createElement('div');
    wrap.className = 'chat-end';
    var again = document.createElement('button');
    again.type = 'button';
    again.className = 'btn-ghost';
    again.textContent = 'جرّب تاني';
    again.addEventListener('click', chatReset);
    var back = document.createElement('button');
    back.type = 'button';
    back.className = 'btn-ghost';
    back.textContent = 'رجوع للدرس';
    back.addEventListener('click', function () { show('lesson'); });
    wrap.appendChild(again);
    wrap.appendChild(back);
    $('ch-log').appendChild(wrap);
    $('ch-log').scrollTop = $('ch-log').scrollHeight;
    track('chat_done', { right: chat.right, total: chat.qs.length, lesson: lessonNo });
  }

  /* voice on phones without speech recognition: record, transcribe on the backend, answer */
  function chatMicRec() {
    if (chat.listening) { try { EFZREC.stop(); } catch (e) {} return; }
    chat.listening = true;
    chatPaintMic();
    chatHint('بسمعك… اتكلم (لحد 6 ثواني)');
    EFZREC.listen(6000).then(function (r) {
      chat.listening = false;
      chatPaintMic();
      if (r && r.limit) { chatHint(limitText(r.limit)); return; }
      if (r && r.err) {
        if (r.err === 'perm') chatHint('المايك مرفوض. اسمح للموقع بالمايك من إعدادات المتصفح، وبعدين جرّب تاني.');
        else if (r.err === 'net' || r.err === 'stt') chatHint('النت قطع التسجيل. جرّب تاني أو اكتب إجابتك.');
        else chatHint('مش قادر أستخدم المايك هنا. اكتب إجابتك في الخانة تحت.');
        return;
      }
      var said = String((r && r.text) || '').trim();
      if (said) { chatSubmit(said); return; }
      chatHint('مسعتش حاجة. قرّب المايك واتكلم أوضح، أو استخدم مايك الكيبورد واكتب.');
    });
  }

  function chatMicTap() {
    if (chat.busy || chat.done) return;
    /* inside the app the mic is the android permission first, then the web recognition */
    if (window.EFZAndroid && typeof window.EFZAndroid.hasMic === 'function' && !window.EFZAndroid.hasMic()) {
      try { window.EFZAndroid.requestMic(); } catch (e) {}
      chatHint('وافق على إذن المايك، وبعدها دوس على المايك تاني');
      return;
    }
    if (!srWorks()) {
      if (window.EFZREC && EFZREC.ok()) { chatMicRec(); return; }
      chatHint('المايك مش شغال في المتصفح ده. افتح الخانة تحت ودوس على أيقونة المايك في الكيبورد واتكلم، والكلام هيتحول نص.');
      try { $('ch-input').focus(); } catch (e) {}
      return;
    }
    var SR = chatSr();
    if (chat.listening && chat.rec) { try { chat.rec.stop(); } catch (e) {} return; }
    var rec = new SR();
    chat.rec = rec;
    rec.lang = 'en-US';
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    var finalText = '';
    rec.onstart = function () { chat.listening = true; chatPaintMic(); chatHint('بسمعك… اتكلم'); };
    rec.onresult = function (ev) {
      var t = '';
      for (var i = ev.resultIndex; i < ev.results.length; i++) t += ev.results[i][0].transcript;
      finalText = t;
      $('ch-live').textContent = t;
    };
    rec.onerror = function (ev) {
      var code = (ev && ev.error) || '';
      if (code === 'not-allowed' || code === 'service-not-allowed') chatHint('المايك مقفول. افتح إذن المايك من إعدادات المتصفح، أو اكتب إجابتك.');
      else if (code === 'no-speech') chatHint('مسعتش صوت. دوس على المايك تاني.');
      else if (code === 'network') chatHint('النت قطع التسجيل. جرّب تاني أو اكتب إجابتك.');
      else if (code === 'aborted') return;
      else chatHint('المايك وقف. جرّب تاني أو اكتب إجابتك.');
    };
    rec.onend = function () {
      chat.listening = false;
      chatPaintMic();
      var said = String(finalText || '').trim();
      $('ch-live').textContent = '';
      if (said) chatSubmit(said);
      else if (!chat.done) chatHint('مسعتش حاجة. جرّب تاني أو اكتب إجابتك.');
    };
    try { rec.start(); } catch (e) {
      /* a recognition that is still closing throws on start: one retry settles it */
      chat.listening = false;
      chatPaintMic();
      later(function () { try { rec.start(); } catch (e2) { chatHint('المايك مش عارف يبدأ. جرّب تاني أو اكتب إجابتك.'); } }, 380);
    }
  }

  if ($('ch-mic')) $('ch-mic').addEventListener('click', chatMicTap);
  if ($('ch-send')) $('ch-send').addEventListener('click', function () { chatSubmit($('ch-input').value); });
  if ($('ch-input')) $('ch-input').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); chatSubmit(this.value); }
  });

  /* the home card that opens the trainer chat straight away */
  var homeChat = $('home-chat');
  if (homeChat) homeChat.addEventListener('click', function () {
    /* the card opens the real conversation; the 5-sentence drill is one tap away inside */
    show('talk');
    history.pushState({ s: 'talk' }, '', '#talk');
  });

  /* the current lesson, so the coach can talk about what the person just studied */
  window.EFZ_LESSON_TITLE = function () {
    try {
      var l = lesson();
      if (!l) return '';
      return [l.en, l.ar].filter(Boolean).join(' / ');
    } catch (e) { return ''; }
  };

  Array.prototype.forEach.call(document.querySelectorAll('[data-go]'), function (btn) {
    btn.addEventListener('click', function () {
      var name = btn.getAttribute('data-go');
      if (name === 'course') { openCourse(+(btn.getAttribute('data-level') || curLevel || 1)); return; }
      if (name === 'build') { startBuildMode(); return; }
      show(name);
      history.pushState({ s: name }, '', '#' + name);
    });
  });

  /* one step up, always: mode -> lesson -> course -> home */
  var PARENT = {
    read: 'lesson', listen: 'lesson', dictation: 'lesson', done: 'lesson',
    lesson: 'course', course: 'levels', levels: 'home', mistakes: 'course', settings: 'home', test: 'home',
    grammar: 'home', intro: 'home', build: 'lesson', review: 'lesson', feedback: 'home',
    leveltest: 'course', lreview: 'course', zero: 'home', login: 'home'
  };
  /* leaving a lesson before the end loses it: ask first */
  var leaveNext = null;
  function lessonUnfinished() {
    if (!lessonNo) return false;
    if (['read', 'listen', 'dictation', 'build', 'review'].indexOf(current) < 0) return false;
    if (doneMap()[lessonNo]) return false;
    var moved = (state.read.i || 0) + (state.dict.i || 0) + (state.listen.i || 0) + (build.i || 0);
    return moved > 0 || current === 'review' || current === 'build';
  }
  function askLeave(then) {
    if (!lessonUnfinished()) { then(); return; }
    leaveNext = then;
    var box = $('leave-confirm');
    if (box) { box.hidden = false; return; }
    then();
  }

  function goBack() {
    askLeave(function () {
    pauseAll();
    var up = PARENT[current] || 'home';
    if (up === 'lesson' && !lessonNo) up = 'course';
    show(up);
    history.replaceState({ s: up }, '', '#' + up);
    });
  }
  Array.prototype.forEach.call(document.querySelectorAll('[data-back]'), function (btn) {
    btn.addEventListener('click', function () { goBack(); });
  });
  /* a home button in every top bar: from a lesson you are three taps from the start */
  Array.prototype.forEach.call(document.querySelectorAll('.bar'), function (bar) {
    if (bar.querySelector('[data-home]')) return;
    var hb = document.createElement('button');
    hb.className = 'icon-btn';
    hb.setAttribute('data-home', '');
    hb.setAttribute('aria-label', 'الرئيسية');
    hb.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z"/></svg>';
    hb.addEventListener('click', function () {
      askLeave(function () {
        pauseAll();
        show('home');
        history.replaceState({ s: 'home' }, '', '#home');
      });
    });
    bar.appendChild(hb);
  });

  /* Back always goes one step up: mode -> lesson -> course -> home. */
  window.addEventListener('popstate', function (e) {
    if (lessonUnfinished()) {
      var here = current;
      history.pushState({ s: here }, '', '#' + here);
      askLeave(function () {
        var up = PARENT[here] || 'lesson';
        if (up === 'lesson' && !lessonNo) up = 'course';
        show(up);
        history.replaceState({ s: up }, '', '#' + up);
      });
      return;
    }
    var name = (e.state && e.state.s) ? e.state.s : 'home';
    if (!screens[name]) name = 'home';
    if (name === 'lesson' && !lessonNo) name = 'course';
    if (name === current) return;
    show(name, { restore: true });
  });

  /* ---------- install prompt ---------- */
  var deferredPrompt = null;
  var installHint = $('install-hint');
  function isStandalone() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      navigator.standalone === true;
  }
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    $('install-btn').hidden = false;
  });
  function showInstallHint() {
    installHint.hidden = false;
    installHint.textContent = 'متصفحك مش بيسأل بنفسه. من قائمة المتصفح (النقط التلاتة فوق) اختار «إضافة إلى الشاشة الرئيسية».';
  }
  /* ---------- feedback: rating + a line, no name, no phone number ---------- */
  var FB_URL = '';
  var FB_ENTRY = { rate: '', text: '' };
  var fbRate = 0;

  function fbRender() {
    fbRate = 0;
    $('fb-text').value = '';
    $('fb-note').textContent = '';
    $('fb-send').disabled = false;
    Array.prototype.forEach.call($('fb-rate').children, function (b) { b.classList.remove('on'); });
  }

  Array.prototype.forEach.call($('fb-rate').children, function (b) {
    b.addEventListener('click', function () {
      fbRate = +b.getAttribute('data-r');
      Array.prototype.forEach.call($('fb-rate').children, function (c) { c.classList.toggle('on', c === b); });
    });
  });

  $('fb-send').addEventListener('click', function () {
    var txt = ($('fb-text').value || '').trim();
    if (!fbRate && !txt) {
      $('fb-note').textContent = 'اختار تقييم أو اكتب سطر، وبعدين ابعت.';
      return;
    }
    var rating = ['', 'مش أوي', 'عادي', 'أوي'][fbRate] || '';
    var msg = 'رأيي في إنجليزي من الصفر' + (rating ? ' — ' + rating : '') + (txt ? ': ' + txt : '');
    track('feedback', { rate: fbRate });
    if (FB_URL) {
      var u = FB_URL + '?usp=pp_url' +
        (FB_ENTRY.rate && rating ? '&' + FB_ENTRY.rate + '=' + encodeURIComponent(rating) : '') +
        (FB_ENTRY.text && txt ? '&' + FB_ENTRY.text + '=' + encodeURIComponent(txt) : '');
      window.open(u, '_blank');
      $('fb-note').textContent = 'اتفتح الفورم في تاب جديد والكلام اللي كتبته جواه. دوس «إرسال» وخلاص.';
      return;
    }
    /* no form: hand the words to the phone's own share sheet, so nothing of yours is in the page */
    if (navigator.share) {
      navigator.share({ text: msg }).then(function () {
        $('fb-note').textContent = 'تمام، اختار تبعت الكلام على فين.';
      }).catch(function () {});
      return;
    }
    try {
      navigator.clipboard.writeText(msg);
      $('fb-note').textContent = 'الكلام اتنسخ. ابعته لبيبو على واتساب أو أي مكان تحبه.';
    } catch (e) {
      $('fb-note').textContent = 'معلش، الإرسال مش متاح على المتصفح ده.';
    }
  });

  $('home-feedback').addEventListener('click', function () {
    show('feedback');
    history.pushState({ s: 'feedback' }, '', '#feedback');
  });
  $('set-feedback').addEventListener('click', function () {
    show('feedback');
    history.pushState({ s: 'feedback' }, '', '#feedback');
  });

  $('install-btn').addEventListener('click', function () {
    if (deferredPrompt) {
      var dp = deferredPrompt;
      deferredPrompt = null;
      try {
        var pr = dp.prompt();
        if (pr && pr.catch) pr.catch(function () { showInstallHint(); });
        return;
      } catch (e) { showInstallHint(); return; }
    }
    showInstallHint();
  });
  if (isStandalone()) { $('install-btn').hidden = true; installHint.hidden = true; }

  /* "ضيفها على الشاشة الرئيسية" is for visitors on the website. Inside the installed app
     (the APK shell or a home-screen app) there is nothing to install, so it goes away and
     the website keeps it. The class rule beats the hidden attribute, so display is set too. */
  function inInstalledApp() {
    if (isStandalone()) return true;
    if (window.EFZAndroid) return true;
    return /EFZApp\//.test(navigator.userAgent || '');
  }
  if (inInstalledApp()) {
    $('install-btn').hidden = true;
    $('install-btn').style.display = 'none';
    installHint.hidden = true;
    installHint.style.display = 'none';
  }

  /* ---------- offline ---------- */
  if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
    var hadSW = !!navigator.serviceWorker.controller;
    var swReloaded = false;
    /* a new version took over: load it once, so nobody keeps reading an old copy */
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (!hadSW || swReloaded) return;
      swReloaded = true;
      location.reload();
    });
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    });
  }

  /* leaving the page (tab hidden, app sent to the background, closing) stops the sound */
  document.addEventListener('visibilitychange', function () { if (document.hidden) pauseAll(); });
  window.addEventListener('pagehide', function () { pauseAll(); });

  addTools('screen-read', readAudio);
  addTools('screen-listen', listenAudio);
  addTools('screen-dictation', dictAudio);
  applyRate();
  renderTheme();
  if ($('theme-btn')) $('theme-btn').addEventListener('click', toggleTheme);
  if ($('set-theme')) $('set-theme').addEventListener('click', toggleTheme);

  setIcon($('read-play'), false);
  setIcon($('listen-play'), false);
  renderHomeVoice();
  renderHome();
  track('app_open', { lesson: lessonNo });

  /* ---------- first run: welcome screen ---------- */
  var CONTENT_VER = 'efz-content-2';
  if (load('efz-content') !== CONTENT_VER) {
    store('efz-content', CONTENT_VER);
    store(MK, '{}');
    store(DONEK, '{}');
    store('efz-lesson', '1');
  }

  function startFromWelcome(target) {
    store('efz-welcomed', '1');
    store('efz-welcome2', '1');
    store('efz-welcome3', '1');
    show(target);
    history.replaceState({ s: target }, '', '#' + target);
  }
  $('w-guest').addEventListener('click', function () { startFromWelcome('home'); });
  $('w-test').addEventListener('click', function () { startFromWelcome('test'); });
  $('w-look').addEventListener('click', function () { startFromWelcome('home'); });
  /* the first screen is a real fork: an account, or this device only */
  var wGoogle = $('w-google');
  if (wGoogle) wGoogle.addEventListener('click', function () {
    var note = $('w-note');
    if (note) note.textContent = '';
    if (window.EFZAuth && window.EFZAuth.ready === true && window.EFZAuth.signIn) {
      window.EFZAuth.signIn();
    } else if (note) {
      note.textContent = 'تسجيل الدخول مش متاح دلوقتي — كمّل كضيف.';
    }
  });
  /* the first screen now asks a question it did not ask before (account or guest), so it
     shows once more for people who already passed it: nothing on the device is touched */
  if (!load('efz-welcomed') || !load('efz-welcome2') || !load('efz-welcome3')) {
    current = 'welcome';
    screens.home.classList.remove('is-active');
    screens.welcome.classList.add('is-active');
    history.replaceState({ s: 'welcome' }, '', '#welcome');
  }

  window.addEventListener('hashchange', function () {
    var h = (location.hash || '').replace('#', '');
    if (screens[h] && h !== current) { show(h); }
  });

  /* other modules (the account screen) reach the router through this */
  window.EFZ_NAV = { show: show, screens: screens, current: function () { return current; } };

  /* ---------- deep link ---------- */
  var hash = (location.hash || '').replace('#', '');
  /* the welcome screen is behind us once it has been answered: coming back to it after a
     sign-in reload would look like the app forgot and would dump the person in the course */
  if (hash === 'welcome' && load('efz-welcomed') && load('efz-welcome2') && load('efz-welcome3')) {
    show('home');
    history.replaceState({ s: 'home' }, '', '#home');
  } else if (screens[hash] && hash !== 'home') {
    show(hash);
    history.replaceState({ s: hash }, '', '#' + hash);
  }
})();
