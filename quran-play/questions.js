/* Question generator: every game draws its questions from the surah data (no hand-written content).
   Pure functions, tested in Node (test-logic.js). Kinds:
   listen, next, missing, num, tf (always available);
   wordMeaning, meaningWord (need word glosses); picture (needs word pictures). */
(function (root) {
  'use strict';
  var L = root.QPLogic || (typeof require !== 'undefined' ? require('./logic.js') : null);
  var Q = {};

  function wordsOf(s) {
    if (s.words) return s.words;
    return s.ayahs.map(function (a) { return L.splitWords(a); });
  }
  /* Arabic word explanations (s.wordExp[ayah][word]) from a named source; English word translations are never used. null when absent. */
  Q.glossOf = function (s) {
    var g = s.wordExp, n = 0, seen = {};
    if (!g) return null;
    g.forEach(function (x) { (x || []).forEach(function (y) { if (y) { n++; seen[y] = 1; } }); });
    /* enough explained words, with enough different explanations, for a fair four-choice question */
    return (n >= 6 && Object.keys(seen).length >= 4) ? g : null;
  };
  Q.available = function (s, lang) {
    var k = ['listen', 'next', 'missing', 'num', 'tf'];
    if (Q.glossOf(s, lang)) k.push('wordMeaning', 'meaningWord');
    if (s.wordPic && s.wordPic.some(function (x) { return x && x.some(Boolean); })) k.push('picture');
    return k;
  };

  function take(arr, n, rnd) { return L.shuffle(arr, rnd).slice(0, n); }
  function build(kind, s, idx, o) {
    var rnd = o.rnd, n = s.ayahs.length, W = wordsOf(s), i, pool, pc, q;
    if (kind === 'listen') {
      pc = L.pickChoices(s.ayahs[idx], s.ayahs, 4, rnd);
      return { kind: kind, prompt: { labelKey: 'q.listen', audio: idx + 1 }, choices: pc.choices.map(function (t) { return { text: t, quran: true }; }), answer: pc.answer, ayah: idx };
    }
    if (kind === 'next') {
      var j = Math.min(idx, n - 2);
      pc = L.pickChoices(s.ayahs[j + 1], s.ayahs.filter(function (_, x) { return x !== j; }), 4, rnd);
      return { kind: kind, prompt: { labelKey: 'q.next', text: s.ayahs[j], quran: true, audio: j + 1 }, choices: pc.choices.map(function (t) { return { text: t, quran: true }; }), answer: pc.answer, ayah: j + 1 };
    }
    if (kind === 'missing') {
      var ws = W[idx], wi = Math.floor(rnd() * ws.length), all = [];
      W.forEach(function (a) { a.forEach(function (w) { all.push(w); }); });
      var shown = ws.map(function (w, x) { return x === wi ? '____' : w; }).join(' ');
      pc = L.pickChoices(ws[wi], all, 4, rnd);
      return { kind: kind, prompt: { labelKey: 'q.missing', text: shown, quran: true, audio: idx + 1 }, choices: pc.choices.map(function (t) { return { text: t, quran: true }; }), answer: pc.answer, ayah: idx };
    }
    if (kind === 'num') {
      var nums = L.range(n).map(function (x) { return String(x + 1); });
      pc = L.pickChoices(String(idx + 1), nums, Math.min(4, n), rnd);
      return { kind: kind, prompt: { labelKey: 'q.num', text: s.ayahs[idx], quran: true, audio: idx + 1 }, choices: pc.choices.map(function (t) { return { text: t }; }), answer: pc.answer, ayah: idx };
    }
    if (kind === 'tf') {
      var truth = rnd() < 0.5, claim = idx + 1;
      if (!truth) { do { claim = 1 + Math.floor(rnd() * n); } while (claim === idx + 1 && n > 1); }
      return { kind: kind, prompt: { labelKey: 'q.tf', num: claim, text: s.ayahs[idx], quran: true, audio: idx + 1 }, choices: [{ key: 'true' }, { key: 'false' }], answer: (claim === idx + 1) ? 0 : 1, ayah: idx };
    }
    /* gloss based kinds */
    var G = o.gloss, cells = [];
    if (kind === 'picture') G = s.wordPic;
    W.forEach(function (a, x) { a.forEach(function (w, y) { var g = G && G[x] && G[x][y]; if (g) cells.push({ w: w, g: g, a: x }); }); });
    if (cells.length < 2) return null;
    var c = cells[Math.floor(rnd() * cells.length)];
    if (kind === 'wordMeaning') {
      pc = L.pickChoices(c.g, cells.map(function (x) { return x.g; }), 4, rnd);
      return { kind: kind, prompt: { labelKey: 'q.wordMeaning', text: c.w, quran: true }, choices: pc.choices.map(function (t) { return { text: t }; }), answer: pc.answer, ayah: c.a };
    }
    if (kind === 'meaningWord') {
      pc = L.pickChoices(c.w, cells.map(function (x) { return x.w; }), 4, rnd);
      return { kind: kind, prompt: { labelKey: 'q.meaningWord', text: c.g }, choices: pc.choices.map(function (t) { return { text: t, quran: true }; }), answer: pc.answer, ayah: c.a };
    }
    if (kind === 'picture') {
      pc = L.pickChoices(c.w, cells.map(function (x) { return x.w; }), 4, rnd);
      return { kind: kind, prompt: { labelKey: 'q.picture', picture: c.g }, choices: pc.choices.map(function (t) { return { text: t, quran: true }; }), answer: pc.answer, ayah: c.a };
    }
    return null;
  }

  /* s: surah data; kinds: wanted kinds (unavailable ones are dropped); opts: {lang, rnd} */
  Q.make = function (s, kinds, count, opts) {
    opts = opts || {}; opts.rnd = opts.rnd || Math.random;
    opts.gloss = Q.glossOf(s, opts.lang);
    var av = Q.available(s, opts.lang);
    var ks = kinds.filter(function (k) { return av.indexOf(k) >= 0; });
    if (!ks.length) ks = ['listen', 'next', 'missing'];
    var n = s.ayahs.length, order = L.shuffle(L.range(n), opts.rnd), out = [], t = 0, guard = 0;
    while (out.length < count && guard++ < count * 6) {
      var kind = ks[out.length % ks.length], idx = order[t++ % n];
      var q = build(kind, s, idx, opts);
      if (q) out.push(q);
    }
    return out;
  };

  /* pairs for memory and matching: word with its gloss, else ayah number with its ayah's first word */
  Q.pairs = function (s, lang, count, rnd) {
    rnd = rnd || Math.random;
    var G = Q.glossOf(s, lang), W = wordsOf(s), cells = [], seen = {};
    if (G) W.forEach(function (a, x) { a.forEach(function (w, y) { var g = G[x] && G[x][y]; if (g && !seen[w] && !seen['g' + g]) { seen[w] = seen['g' + g] = 1; cells.push({ a: w, b: g, aq: true }); } }); });
    if (cells.length >= 3) return take(cells, count, rnd);
    cells = s.ayahs.map(function (t, i) { return { a: String(i + 1), b: W[i][0] + ' ' + (W[i][1] || ''), bq: true }; });
    return take(cells, count, rnd);
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Q;
  else root.QPQuestions = Q;
})(this);
