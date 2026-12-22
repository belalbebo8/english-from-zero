/* Recording for phones whose browser has no working speech recognition (iPhone Safari, and
   the app's own webview). Records a short clip, stops by itself when the person goes quiet,
   and sends it to the chat backend to be transcribed (and answered, in the same request).

   iPhone notes, learned the hard way:
   - The loudness meter must never be able to throw a recording away. iOS starts an
     AudioContext suspended, which reads as pure silence. So the meter is only used once the
     context is actually running; if it is suspended or the readings are flat, it is closed
     immediately and the clip simply runs to the time limit and is sent as usual.
   - Only the size of the recorded file is checked (a header with nothing after it means the
     recorder never really started). Everything else is left to the backend.
   */
(function () {
  var API = 'https://script.google.com/macros/s/AKfycby6D7vvBn93IW8Tdj9QHaB66IN78zbvaAqJwWQIBE8Q8lx6cXkDrY_PcmAntUWBZV3zkA/exec';

  var MAX_MS = 10000;      /* longest clip the button records on its own */
  var MIN_BYTES = 1200;    /* below this the file is a container header, not a recording */
  var QUIET_MS = 1500;     /* how long a pause ends the recording, once speech was heard */
  var SPEECH = 0.035;      /* peak that counts as speech */
  var QUIET = 0.015;       /* below this the room is quiet */
  var MIN_SPEECH_MS = 400; /* a cough is not speech: never stop before this much talking */

  var cur = null;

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

  function ok() {
    return !!(window.MediaRecorder && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  }

  function pickMime() {
    var list = ['audio/mp4', 'audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
    if (!window.MediaRecorder || !MediaRecorder.isTypeSupported) return '';
    for (var i = 0; i < list.length; i++) {
      try { if (MediaRecorder.isTypeSupported(list[i])) return list[i]; } catch (e) {}
    }
    return '';
  }

  function toBase64(blob) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () {
        var s = String(r.result || '');
        var c = s.indexOf(',');
        resolve(c >= 0 ? s.slice(c + 1) : s);
      };
      r.onerror = function () { reject(new Error('read')); };
      r.readAsDataURL(blob);
    });
  }

  /* a small, cheap file is quicker to send and quicker to transcribe */
  function recOptions(mime) {
    var o = { audioBitsPerSecond: 32000 };
    if (mime) o.mimeType = mime;
    return o;
  }

  function finish(res, err) {
    var c = cur;
    if (!c) return;
    cur = null;
    try { clearTimeout(c.timer); } catch (e) {}
    try { if (c.raf) cancelAnimationFrame(c.raf); } catch (e) {}
    try { if (c.ctx && c.ctx.close) c.ctx.close(); } catch (e) {}

    var released = false;
    function releaseTracks() {
      if (released) return;
      released = true;
      try { c.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
    }

    if (err) {
      try { c.rec.stop(); } catch (e) {}
      releaseTracks();
      res({ err: err });
      return;
    }

    var delivered = false;
    function deliver() {
      if (delivered) return;
      delivered = true;
      releaseTracks();
      var blob = null;
      try { blob = new Blob(c.chunks, { type: c.mime || 'audio/mp4' }); } catch (e) {}
      if (!blob || blob.size < MIN_BYTES) { res({ err: 'short' }); return; }

      var body = { audio: null, mime: (c.mime || 'audio/mp4').split(';')[0] };
      if (c.opts && c.opts.voice) {
        body.mode = 'voice';
        body.messages = (c.opts.messages || []).slice(-14);
        if (c.opts.context) body.context = c.opts.context;
      }
      toBase64(blob).then(function (b64) {
        body.audio = b64;
        return fetch(API, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(Object.assign(body, who()))
        });
      }).then(function (r) { return r.json(); }).then(function (j) {
        if (j && j.limit) { res({ limit: j.limit }); return; }
        if (j && j.error) { res({ err: 'stt' }); return; }
        res({
          text: String((j && j.text) || '').trim(),
          lines: (j && j.lines) || null,
          say: (j && j.say) || '',
          left: (j && typeof j.left === 'number') ? j.left : null
        });
      }).catch(function () { res({ err: 'net' }); });
    }

    c.rec.onstop = deliver;
    try { c.rec.requestData(); } catch (e) {}
    try { c.rec.stop(); } catch (e) { deliver(); }
    setTimeout(deliver, 1500);
  }

  /* Watches the room while recording. Returns nothing useful: it can only ever end the clip
     early, and only after real speech followed by real quiet. When iOS gives no usable
     reading the context is closed and the time limit is what ends the recording. */
  function armMeter(stream, c, res) {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    var ac;
    try { ac = new AC(); } catch (e) { return; }
    c.ctx = ac;
    try { if (ac.resume) ac.resume(); } catch (e) {}
    var an, buf;
    try {
      var src = ac.createMediaStreamSource(stream);
      an = ac.createAnalyser();
      an.fftSize = 1024;
      src.connect(an);
      buf = new Uint8Array(an.fftSize);
    } catch (e) { try { ac.close(); } catch (e2) {} c.ctx = null; return; }

    var startedAt = Date.now();
    var speechMs = 0, lastLoud = 0, lastSeen = Date.now();
    var tick = function () {
      if (cur !== c) return;
      var now = Date.now();
      var running = false;
      try { running = (ac.state === 'running'); } catch (e) {}
      if (!running) {
        /* suspended (this is what iOS does): the meter cannot help, so stop using it and
           leave the recording alone - the time limit will end it and the clip is sent */
        if (now - startedAt > 600) {
          try { if (c.raf) cancelAnimationFrame(c.raf); } catch (e) {}
          try { ac.close(); } catch (e) {}
          c.ctx = null;
          return;
        }
        c.raf = requestAnimationFrame(tick);
        return;
      }
      var m = 0;
      try {
        an.getByteTimeDomainData(buf);
        for (var i = 0; i < buf.length; i++) {
          var v = Math.abs(buf[i] - 128) / 128;
          if (v > m) m = v;
        }
        lastSeen = now;
      } catch (e) {}
      if (m >= SPEECH) { speechMs += (now - (c.lastTick || now)); lastLoud = now; }
      else if (m >= QUIET) { lastLoud = now; }
      c.lastTick = now;
      if (speechMs >= MIN_SPEECH_MS && now - lastLoud >= QUIET_MS) {
        finish(res, null);
        return;
      }
      c.raf = requestAnimationFrame(tick);
    };
    c.raf = requestAnimationFrame(tick);
  }

  /* Records one clip: ends after QUIET_MS of quiet once the person has spoken, or at the
     time limit, or when EFZREC.stop() is called. Never ends by throwing anything away. */
  function listen(maxMs, opts) {
    return new Promise(function (resolve) {
      if (!ok()) { resolve({ err: 'unsupported' }); return; }
      if (cur) { try { finish(function () {}, null); } catch (e) {} }
      var mime = pickMime();
      navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
        var rec;
        try {
          rec = mime ? new MediaRecorder(stream, recOptions(mime)) : new MediaRecorder(stream, recOptions(''));
        } catch (e) {
          try { rec = new MediaRecorder(stream); } catch (e2) { resolve({ err: 'rec' }); return; }
        }
        var c = {
          rec: rec, stream: stream, chunks: [], mime: rec.mimeType || mime || 'audio/mp4',
          resolve: resolve, timer: null, opts: opts || {}
        };
        cur = c;
        rec.ondataavailable = function (ev) { if (ev && ev.data && ev.data.size) c.chunks.push(ev.data); };
        rec.onerror = function () { finish(resolve, 'rec'); };

        try { rec.start(500); } catch (e) { finish(resolve, 'rec'); return; }
        armMeter(stream, c, resolve);
        c.timer = setTimeout(function () { finish(resolve, null); }, maxMs || MAX_MS);
      }).catch(function (e) {
        var name = (e && (e.name || e.message)) || '';
        resolve({ err: /NotAllowed|Permission/i.test(name) ? 'perm' : 'nodev' });
      });
    });
  }

  function stop() { if (cur) finish(cur.resolve, null); }

  window.EFZREC = { ok: ok, listen: listen, stop: stop };
})();
