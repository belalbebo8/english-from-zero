/**
 * English From Zero - chat backend.
 * The Gemini key lives in Script Properties (GEMINI_KEY), never in this file.
 */
var MODEL = 'gemini-3.5-flash';
var MODELS_OK = ['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-3-flash-lite', 'gemini-flash-latest'];

var SYS = [
  'انت مدرس انجليزي مصري بترد على طالب مبتدئ في تطبيق تعليمي.',
  'هيوصلك: said (اللي الطالب قاله) و expected (الجملة الصح) و ar (معنى الجملة بالمصري).',
  'ردك JSON بس بالشكل ده بالظبط:',
  'الحقول المطلوبة: ok و lines و say. كل عنصر في lines فيه t (ar أو en) و s (النص). say هو الجملة الانجليزية الصح.',
  'قواعد:',
  '- عربي مصري عامي بسيط وقصير ودافي، من غير فصحى ومن غير ايموجي ومن غير كلام غريب.',
  '- سطر انجليزي واحد بس، بسيط جدا (A1)، جملة كاملة بنقطة.',
  '- لو قالها صح: سطر عربي يطمنه وسطر انجليزي تشجيع قصير.',
  '- لو فيها غلط: السطر العربي يقول التصحيح في جملة واحدة، والسطر الانجليزي هو الجملة الصح كاملة.',
  '- ممنوع اكتر من 3 سطور، وممنوع اي حاجة برة JSON.'
].join('\n');

function doGet() {
  return json({ ready: true, model: MODEL });
}

/* keeps the script warm so the first answer of a session is not slow */
function warm() { return 'ok'; }

function doPost(e) {
  var body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) {}
  var said = cut(body.said), expected = cut(body.expected), ar = cut(body.ar);
  if (!expected) return json({ error: 'bad request' });
  var model = MODELS_OK.indexOf(body.model) >= 0 ? body.model : MODEL;
  var key = PropertiesService.getScriptProperties().getProperty('GEMINI_KEY');
  if (!key) return json({ error: 'no key' });

  var cache = CacheService.getScriptCache();
  var ck = 'r' + Utilities.base64EncodeWebSafe(
    Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, model + '|' + said + '|' + expected)
  ).slice(0, 80);
  var hit = cache.get(ck);
  if (hit) { try { return json(JSON.parse(hit)); } catch (e2) {} }

  var last = null;
  for (var attempt = 0; attempt < 2; attempt++) {
    try {
      var out = askGemini(key, model, said, expected, ar);
      cache.put(ck, JSON.stringify(out), 21600);
      return json(out);
    } catch (err) {
      last = err;
      if (String(err).indexOf('429') < 0) break;
      Utilities.sleep(1500);
    }
  }
  return json({ error: String(last) });
}

function cut(v) { return String(v == null ? '' : v).slice(0, 300); }

function askGemini(key, model, said, expected, ar) {
  var payload = {
    system_instruction: { parts: [{ text: SYS }] },
    contents: [{ role: 'user', parts: [{ text: JSON.stringify({ said: said, expected: expected, ar: ar }) }] }],
    generationConfig: {
      temperature: 0.6,
      maxOutputTokens: 300,
      responseMimeType: 'application/json',
      thinkingConfig: { thinkingBudget: 0 }
    }
  };
  var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + encodeURIComponent(key);
  var res = UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', payload: JSON.stringify(payload), muteHttpExceptions: true });
  var data = JSON.parse(res.getContentText());
  if (!data.candidates || !data.candidates[0] || !data.candidates[0].content) {
    throw new Error('gemini ' + res.getResponseCode() + ' ' + cut(res.getContentText()));
  }
  var parts = data.candidates[0].content.parts;
  var txt = '';
  for (var i = 0; i < parts.length; i++) { if (parts[i] && parts[i].text) txt += parts[i].text; }
  var j = JSON.parse(txt);
  var lines = [];
  var src = j.lines || [];
  for (var k = 0; k < src.length && lines.length < 4; k++) {
    var s = cut(src[k] && src[k].s);
    if (s) lines.push({ t: (src[k] && src[k].t === 'en') ? 'en' : 'ar', s: s });
  }
  if (!lines.length) throw new Error('empty reply');
  return { ok: !!j.ok, lines: lines, say: cut(j.say || expected) };
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
