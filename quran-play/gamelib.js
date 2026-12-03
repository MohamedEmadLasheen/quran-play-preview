/* GAME LIBRARY for Quran Play: a REGISTRY of generic game types that run on ANY surah from its own ayahs and words (no surah-specific code, no hand-written content).
   Pure logic (no DOM, no storage, no network, no text of its own): every item shown to a child is a real ayah, a real word of the surah or the surah's own existing word glosses, never altered, never replaced by a wrong version.
   (That is why there is no "spot the wrong word" game that shows a changed ayah: "odd word out" shows only genuine words, and "complete the ayah" only blanks one.)
   Each game carries a CLASSIFICATION: category (fun | consolidation | review) and level (little: ages 4-8 | older: ages 9-15 | both), and its difficulty and speed adapt to the age band (GL.params).
   New games are added by GL.register(...) here or in another file: no surah is touched. A surah may have a SIGNATURE game and look (GL.signatures, data). Nothing here scores, penalizes or rewards: a wrong answer only asks for another try. */
(function (root) {
  'use strict';
  var L = root.QPLogic || (typeof require !== 'undefined' ? require('./logic.js') : null);
  var Q = root.QPQuestions || (typeof require !== 'undefined' ? require('./questions.js') : null);
  var GL = {}, REG = [];
  GL.CATEGORIES = ['fun', 'consolidation', 'review'];
  GL.LEVELS = ['little', 'older', 'both'];

  /* ---------- the registry ---------- */
  GL.PURPOSES = ['hear', 'recognise', 'order', 'say', 'understand'];
  /* how a game is PLAYED. 'choose' = pick one of N options; a board may hold at most two of those (GL.MAX_CHOOSE). */
  GL.INTERACTIONS = ['choose', 'flip', 'order', 'drag', 'find', 'path', 'reveal', 'say', 'pair', 'recall', 'timed', 'catch', 'storyfind', 'cards', 'activity'];
  GL.MAX_CHOOSE = 2;
  GL.register = function (def) {
    if (!def || typeof def.id !== 'string' || !def.id) throw new Error('a game needs an id');
    if (REG.some(function (g) { return g.id === def.id; })) throw new Error('game ' + def.id + ' is already registered');
    if (typeof def.order !== 'number') throw new Error(def.id + ': order must be a number');
    if (GL.CATEGORIES.indexOf(def.category) < 0) throw new Error(def.id + ': category must be one of ' + GL.CATEGORIES.join(', '));
    if (GL.LEVELS.indexOf(def.level) < 0) throw new Error(def.id + ': level must be one of ' + GL.LEVELS.join(', '));
    if (GL.PURPOSES.indexOf(def.purpose) < 0) throw new Error(def.id + ': purpose must be one of ' + GL.PURPOSES.join(', '));
    if (GL.INTERACTIONS.indexOf(def.interaction) < 0) throw new Error(def.id + ': interaction must be one of ' + GL.INTERACTIONS.join(', '));
    ['nameKey', 'storyKey', 'ideaKey', 'verb', 'look'].forEach(function (k) { if (typeof def[k] !== 'string' || !def[k]) throw new Error(def.id + ': ' + k + ' is needed'); });
    if (typeof def.needs !== 'function' || typeof def.build !== 'function') throw new Error(def.id + ': needs() and build() are needed');
    REG.push(def); REG.sort(function (a, b) { return a.order - b.order; }); return def;
  };
  GL.all = function () { return REG.slice(); };
  GL.get = function (id) { return REG.filter(function (g) { return g.id === id; })[0] || null; };
  /* the band names of the app are 'young' (little ones) and 'older' */
  GL.levelOf = function (band) { return band === 'young' ? 'little' : 'older'; };
  GL.forBand = function (band) { var lv = GL.levelOf(band); return REG.filter(function (g) { return g.level === 'both' || g.level === lv; }); };
  /* age-adapted difficulty and speed */
  GL.params = function (band) {
    return band === 'young' ? { band: 'young', choices: 3, rounds: 4, hintAfter: 1, window: 3, pairs: 3, words: { min: 2, max: 5 }, speed: 'slow', pauseMs: 1100 }
      : { band: 'older', choices: 4, rounds: 6, hintAfter: 2, window: 4, pairs: 4, words: { min: 3, max: 8 }, speed: 'normal', pauseMs: 700 };
  };

  /* ---------- helpers ---------- */
  GL.norm = function (w) {   /* spelling without vowel and recitation marks and with alef variants merged, for COMPARING words only; never shown. Written with code points so this file holds no Arabic script. */
    var out = '', s = String(w), i, c;
    for (i = 0; i < s.length; i++) { c = s.charCodeAt(i); if ((c >= 0x64B && c <= 0x65F) || c === 0x670 || (c >= 0x6D6 && c <= 0x6ED) || c === 0x640) continue; if (c === 0x622 || c === 0x623 || c === 0x625 || c === 0x671) c = 0x627; out += String.fromCharCode(c); }
    return out.replace(/^\s+|\s+$/g, '');   /* a word that carries a pause sign has a trailing space once the sign is dropped */
  };
  function words(t) { return L.splitWords(t); }
  function pick(arr, rnd) { return arr[Math.floor(rnd() * arr.length)]; }
  function uniqueText(ctx, num) { var t = ctx.ayahs[num - 1], n = 0; for (var i = 0; i < ctx.ayahs.length; i++) if (ctx.ayahs[i] === t) n++; return n === 1; }
  function poolTexts(ctx, nums, exclude) {   /* other ayahs: first those of the unit, then the rest of the surah */
    var out = [], seen = {}; exclude = exclude || [];
    function add(k) { var t = ctx.ayahs[k - 1]; if (exclude.indexOf(k) < 0 && !seen[t]) { seen[t] = 1; out.push(t); } }
    nums.forEach(add); for (var k = 1; k <= ctx.ayahs.length; k++) add(k); return out;
  }
  function choicesOf(correct, pool, n, rnd, quran) {
    var pc = L.pickChoices(correct, pool, n, rnd);
    return { choices: pc.choices.map(function (x) { return quran === false ? { text: x } : { text: x, quran: true }; }), answer: pc.answer };
  }
  function shuffled(arr, rnd) { return L.shuffle(arr, rnd); }

  /* ---------- round makers: each returns { kind, prompt, choices, answer, ayah } or null ---------- */
  var MK = {};
  MK.listen = function (ctx, num, P) {
    var c = choicesOf(ctx.ayahs[num - 1], poolTexts(ctx, ctx.nums, [num]), P.choices, ctx.rnd);
    return c.choices.length < 2 ? null : { kind: 'listen', prompt: { labelKey: 'q.listen', audio: num }, choices: c.choices, answer: c.answer, ayah: num };
  };
  MK.next = function (ctx, num, P) {
    if (num >= ctx.ayahs.length || !uniqueText(ctx, num) || ctx.ayahs[num - 1] === ctx.ayahs[num]) return null;
    var c = choicesOf(ctx.ayahs[num], poolTexts(ctx, ctx.nums, [num, num + 1]), P.choices, ctx.rnd);
    return c.choices.length < 2 ? null : { kind: 'next', prompt: { labelKey: 'q.next', text: ctx.ayahs[num - 1], quran: true, audio: num }, choices: c.choices, answer: c.answer, ayah: num };
  };
  MK.missing = function (ctx, num, P) {
    var ws = words(ctx.ayahs[num - 1]); if (ws.length < 3) return null;
    var wi = Math.floor(ctx.rnd() * ws.length), pool = [], pn = {};
    ctx.nums.concat(ctx.nums.length < 3 ? ctx.ayahs.map(function (_, i) { return i + 1; }) : []).forEach(function (k) { words(ctx.ayahs[k - 1]).forEach(function (w) { var k = GL.norm(w); if (k !== GL.norm(ws[wi]) && !pn[k]) { pn[k] = 1; pool.push(w); } }); });   /* no two choices share a spelling (without vowel marks) */
    var c = choicesOf(ws[wi], pool, P.choices, ctx.rnd); if (c.choices.length < 2) return null;
    return { kind: 'missing', prompt: { labelKey: 'q.missing', text: ws.map(function (w, x) { return x === wi ? '____' : w; }).join(' '), full: ctx.ayahs[num - 1], quran: true, audio: num }, choices: c.choices, answer: c.answer, ayah: num };
  };
  /* TWIN AYAHS (mutashabihat, found in the surah's own text, nothing hand-written): two ayahs of the scope open with the same 2+ words and then differ. The round shows this ayah with the first DIFFERING word blanked; the twin's word at that place is always one of the choices, so the child must have this ayah, not its twin, in mind. */
  GL.twinOf = function (ayahs, num) {
    var ws = words(ayahs[num - 1]), nw = ws.map(GL.norm), best = null;
    for (var j = 1; j <= ayahs.length; j++) {
      if (j === num || ayahs[j - 1] === ayahs[num - 1]) continue;
      var tw = words(ayahs[j - 1]), nt = tw.map(GL.norm), k = 0; while (k < nw.length && k < nt.length && nw[k] === nt[k]) k++;
      if (k >= 2 && k < nw.length && k < nt.length && nw[k] !== nt[k] && (!best || k > best.k)) best = { j: j, k: k, other: tw[k] };
    }
    return best;
  };
  MK.twin = function (ctx, num, P) {
    var ws = words(ctx.ayahs[num - 1]), tw = GL.twinOf(ctx.ayahs, num); if (!tw) return null;
    var correct = ws[tw.k], pool = [];
    ctx.ayahs.forEach(function (x) { words(x).forEach(function (w) { var n = GL.norm(w); if (n !== GL.norm(correct) && n !== GL.norm(tw.other) && pool.indexOf(w) < 0) pool.push(w); }); });
    var extra = shuffled(pool, ctx.rnd).slice(0, Math.max(0, P.choices - 2)), all = shuffled([correct, tw.other].concat(extra), ctx.rnd);
    return { kind: 'missing', twin: true, prompt: { labelKey: 'q.twin', text: ws.map(function (w, x) { return x === tw.k ? '____' : w; }).join(' '), full: ctx.ayahs[num - 1], quran: true, audio: num }, choices: all.map(function (w) { return { text: w, quran: true }; }), answer: all.indexOf(correct), ayah: num, twinAyah: tw.j };
  };
  /* FINISH THE AYAH: the ayah is shown without its last word; the choices are the last words of the surah's own ayahs (the real endings), so the child has to know how THIS ayah ends. */
  MK.finish = function (ctx, num, P) {
    var ws = words(ctx.ayahs[num - 1]); if (ws.length < 3) return null;
    var correct = ws[ws.length - 1], key = GL.norm(correct), seen = {}, pool = []; seen[key] = 1;
    ctx.ayahs.forEach(function (x, i) { var w = words(x); if (i + 1 === num || !w.length) return; var e = w[w.length - 1], k = GL.norm(e); if (!seen[k] && k.length >= 2) { seen[k] = 1; pool.push(e); } });
    if (pool.length < P.choices - 1) ctx.ayahs.forEach(function (x) { words(x).forEach(function (w) { var k = GL.norm(w); if (!seen[k] && k.length >= 2 && pool.length < 12) { seen[k] = 1; pool.push(w); } }); });
    var c = choicesOf(correct, pool, P.choices, ctx.rnd); if (c.choices.length < 2) return null;
    return { kind: 'finish', prompt: { labelKey: 'q.finish', text: ws.slice(0, -1).join(' ') + ' ____', full: ctx.ayahs[num - 1], quran: true, audio: num }, choices: c.choices, answer: c.answer, ayah: num };
  };
  MK.first = function (ctx, num, P) {
    var w = words(ctx.ayahs[num - 1])[0], key = GL.norm(w); if (!w) return null;
    for (var k = 1; k <= ctx.ayahs.length; k++) if (k !== num && GL.norm(words(ctx.ayahs[k - 1])[0] || '') === key) return null;   /* another ayah starts the same way: ambiguous */
    var c = choicesOf(ctx.ayahs[num - 1], poolTexts(ctx, ctx.nums, [num]), P.choices, ctx.rnd);
    return c.choices.length < 2 ? null : { kind: 'first', prompt: { labelKey: 'q.first', text: w, quran: true }, choices: c.choices, answer: c.answer, ayah: num };
  };
  MK.odd = function (ctx, num, P) {
    var ws = words(ctx.ayahs[num - 1]), need = P.band === 'young' ? 2 : 3; if (ws.length < need) return null;
    var mine = {}; ws.forEach(function (w) { mine[GL.norm(w)] = 1; });
    var donors = []; ctx.nums.concat(ctx.ayahs.map(function (_, i) { return i + 1; })).forEach(function (k) { if (k !== num) words(ctx.ayahs[k - 1]).forEach(function (w) { if (!mine[GL.norm(w)] && donors.indexOf(w) < 0) donors.push(w); }); });
    if (!donors.length) return null;
    var own = shuffled(ws.filter(function (w, i) { return ws.indexOf(w) === i; }), ctx.rnd).slice(0, need); if (own.length < need) return null;
    var odd = pick(donors, ctx.rnd), all = shuffled(own.concat([odd]), ctx.rnd);
    return { kind: 'odd', prompt: { labelKey: 'q.odd', num: num, audio: num }, choices: all.map(function (w) { return { text: w, quran: true }; }), answer: all.indexOf(odd), ayah: num };
  };
  /* the approved word meanings (kid wording, owner-approved): the row list is handed in as ctx.words, only when the surah's words are approved. A word whose spelling occurs twice with different meanings is left out (ambiguous). */
  GL.usableWords = function (rows) {
    var by = {}; (rows || []).forEach(function (w) { if (w && w.t && w.ar && typeof w.a === 'number') { var k = GL.norm(w.t); (by[k] = by[k] || []).push(w); } });
    var out = []; Object.keys(by).forEach(function (k) { var g = by[k], m = {}; g.forEach(function (w) { m[w.ar] = 1; }); if (Object.keys(m).length === 1 && k.length >= 2) out.push(g[0]); });
    return out.sort(function (x, y) { return x.a - y.a; });
  };
  /* meaning: one real word of the ayah, the choices are the approved kid meanings of words of the same scope (the right one is that word's own meaning; no other choice equals it) */
  MK.meaning = function (ctx, num, P) {
    var all = GL.usableWords(ctx.words).filter(function (w) { return ctx.nums.indexOf(w.a) >= 0; }), mine = all.filter(function (w) { return w.a === num; }); if (!mine.length) return null;
    var w = pick(mine, ctx.rnd), seen = {}, pool = []; seen[w.ar] = 1; all.forEach(function (x) { if (!seen[x.ar]) { seen[x.ar] = 1; pool.push(x.ar); } });
    var c = choicesOf(w.ar, pool, P.choices, ctx.rnd, false); if (c.choices.length < 2) return null;
    return { kind: 'meaning', prompt: { labelKey: 'q.meaning', text: w.t, quran: true, audio: num }, choices: c.choices, answer: c.answer, ayah: num };
  };
  /* short words only for chip layouts (a chip never holds more than three words) and short meanings for cards */
  GL.shortWords = function (rows) { return GL.usableWords(rows).filter(function (w) { return w.t.split(/\s+/).length <= 3 && w.ar.length <= 46; }); };
  /* mgap: the meaning is shown, the child puts the right WORD into the gap (drag or tap); other choices are real words of the same scope */
  MK.mgap = function (ctx, num, P) {
    var all = GL.shortWords(ctx.words).filter(function (w) { return ctx.nums.indexOf(w.a) >= 0; }), mine = all.filter(function (w) { return w.a === num; }); if (!mine.length) return null;
    var w = pick(mine, ctx.rnd), k = GL.norm(w.t), seen = {}, pool = []; seen[k] = 1; all.forEach(function (x) { var y = GL.norm(x.t); if (!seen[y]) { seen[y] = 1; pool.push(x.t); } });
    var c = choicesOf(w.t, pool, P.choices, ctx.rnd); if (c.choices.length < 2) return null;
    return { kind: 'mgap', prompt: { labelKey: 'q.mgap', note: w.ar, text: '____', quran: true, audio: num }, choices: c.choices, answer: c.answer, ayah: num };
  };
  /* memory: word cards and meaning cards, turned over; each word has exactly one meaning card. size pairs, distinct words and meanings */
  GL.mmemRounds = function (ctx) {
    var rows = GL.shortWords(ctx.words).filter(function (w) { return ctx.nums.indexOf(w.a) >= 0; }), c2 = Object.assign({}, ctx, { words: rows });
    return GL.meaningSets(c2, ctx.params.pairs, 1).map(function (set) { return { kind: 'mmem', pairs: set.map(function (w) { return { t: w.t, ar: w.ar, a: w.a }; }) }; });
  };
  /* rounds of the two meaning games below: sets of distinct approved words (distinct spelling AND distinct meaning), each word used once while words last */
  GL.meaningSets = function (ctx, size, count) {
    var all = shuffled(GL.usableWords(ctx.words).filter(function (w) { return ctx.nums.indexOf(w.a) >= 0; }), ctx.rnd), seenM = {}, uniq = []; all.forEach(function (w) { if (!seenM[w.ar]) { seenM[w.ar] = 1; uniq.push(w); } });
    count = Math.min(count, Math.max(1, Math.floor(uniq.length / size)));   /* a word is used once while words last */
    var out = [], k = 0; while (out.length < count && uniq.length >= size) { var set = []; for (var i = 0; i < size; i++) set.push(uniq[(k++) % uniq.length]); if (new Set(set.map(function (w) { return w.t; })).size === size) out.push(set); if (k > uniq.length * 3 + size * count) break; }
    return out;
  };
  GL.mpairsRounds = function (ctx) {
    var size = ctx.params.pairs, sets = GL.meaningSets(ctx, size, ctx.band === 'young' ? 2 : 3);
    return sets.map(function (set) { var idx = set.map(function (_, i) { return i; }), ord = shuffled(idx, ctx.rnd), g = 0; while (ord.every(function (v, i) { return v === i; }) && g++ < 8) ord = shuffled(idx, ctx.rnd); return { kind: 'mpairs', pairs: set.map(function (w) { return { t: w.t, ar: w.ar, a: w.a }; }), order: ord }; });
  };
  /* two ayahs of the unit that share exactly ONE word (exact, compared without vowel marks): which word clasps them together?
     Exactly one option is correct (a word present in BOTH ayahs); every distractor is a real word of the surah that is NOT in both. */
  MK.clasp = function (ctx, a, b, P) {
    var wa = words(ctx.ayahs[a - 1]), wb = words(ctx.ayahs[b - 1]), na = {}, nb = {}; wa.forEach(function (w) { na[GL.norm(w)] = 1; }); wb.forEach(function (w) { nb[GL.norm(w)] = 1; });
    var seenS = {}, shared = wa.filter(function (w) { var k = GL.norm(w); if (!nb[k] || k.length < 2 || seenS[k]) return false; seenS[k] = 1; return true; });
    if (shared.length !== 1) return null;
    var seenD = {}, others = wa.concat(wb).filter(function (w) { var k = GL.norm(w); if ((na[k] && nb[k]) || seenD[k] || !k.length) return false; seenD[k] = 1; return true; });
    var wrong = shuffled(others, ctx.rnd).slice(0, Math.max(1, P.choices - 1)); if (wrong.length < 1) return null;
    var all = shuffled(shared.concat(wrong), ctx.rnd);
    var r = { kind: 'clasp', prompt: { labelKey: 'q.clasp', a: a, b: b, textA: ctx.ayahs[a - 1], textB: ctx.ayahs[b - 1], quran: true, audio: a }, choices: all.map(function (w) { return { text: w, quran: true }; }), answer: all.indexOf(shared[0]), ayah: a, ayah2: b };
    return GL.validateClasp(r, ctx.ayahs) ? r : null;
  };
  /* the rule, checkable from outside: exactly one option is in both shown ayahs, it is the answer, and the rest are words of the surah that are not in both */
  GL.validateClasp = function (r, ayahs) {
    var na = {}, nb = {}, surahWords = {}; words(ayahs[r.prompt.a - 1]).forEach(function (w) { na[GL.norm(w)] = 1; }); words(ayahs[r.prompt.b - 1]).forEach(function (w) { nb[GL.norm(w)] = 1; });
    ayahs.forEach(function (x) { words(x).forEach(function (w) { surahWords[GL.norm(w)] = 1; }); });
    var both = r.choices.map(function (c, i) { var k = GL.norm(c.text); return na[k] && nb[k] ? i : -1; }).filter(function (i) { return i >= 0; });
    return both.length === 1 && both[0] === r.answer && r.choices.every(function (c) { return surahWords[GL.norm(c.text)]; });
  };
  GL.claspPairs = function (ctx) { var out = []; for (var i = 0; i < ctx.nums.length; i++) for (var j = i + 1; j < ctx.nums.length; j++) if (MK.clasp(Object.assign({}, ctx, { rnd: function () { return 0; } }), ctx.nums[i], ctx.nums[j], GL.params('older'))) out.push([ctx.nums[i], ctx.nums[j]]); return out; };

  /* rounds of one kind (or a mix of kinds) over the unit's ayahs, each ayah at most once while ayahs last */
  function rounds(kinds, ctx, count) {
    var P = ctx.params, nums = shuffled(ctx.nums.slice(), ctx.rnd), out = [], t = 0, guard = 0;
    while (out.length < count && guard++ < count * 8 + 20) {
      var kind = kinds[out.length % kinds.length], num = nums[t++ % nums.length], r = MK[kind](ctx, num, P);
      if (r) out.push(r);
    }
    return out;
  }
  GL.rounds = rounds;
  function claspRounds(ctx, count) {
    var P = ctx.params, pairs = shuffled(GL.claspPairs(ctx), ctx.rnd), out = [];
    pairs.forEach(function (p) { if (out.length < count) { var r = MK.clasp(ctx, p[0], p[1], P); if (r) out.push(r); } }); return out;
  }
  function orderWindow(ctx) {
    var w = Math.min(ctx.params.window, ctx.nums.length), starts = [];
    for (var s = 0; s + w <= ctx.nums.length; s++) { var win = ctx.nums.slice(s, s + w), ok = true; for (var a = 0; a < w && ok; a++) for (var b = a + 1; b < w; b++) if (ctx.ayahs[win[a] - 1] === ctx.ayahs[win[b] - 1]) { ok = false; break; } if (ok) starts.push(s); }
    if (w < 2 || !starts.length) return null; var s0 = pick(starts, ctx.rnd); return { from: ctx.nums[s0], to: ctx.nums[s0 + w - 1] };
  }
  function orderWordsAyah(ctx) {
    var W = ctx.params.words, ok = ctx.nums.filter(function (k) { var n = words(ctx.ayahs[k - 1]).length; return n >= W.min && n <= W.max; }); return ok.length ? pick(ok, ctx.rnd) : null;
  }

  /* ---------- the games (generic: they read only ctx) ----------
     ctx: { ayahs: [texts of the WHOLE surah], nums: [absolute ayah numbers of the scope: the unit, the portion or the learned parts], band, params, rnd, surah, lang, review } */
  /* pairs for the match game: a word with its explanation when the surah has one, else an ayah number with its first words. The surah handed in may be CLIPPED to the scope (its first ayah then has number offset + 1). */
  function pairsOf(c, n, rnd) { var cells = Q.pairs(c.surah, c.lang, n, rnd); if (c.offset) cells.forEach(function (x) { if (!x.aq) x.a = String(Number(x.a) + c.offset); }); return cells; }
  function viable(kinds, ctx, min) { var r = rounds(kinds, Object.assign({}, ctx, { params: GL.params(ctx.band), rnd: seeded(7) }), Math.max(min || 2, 2)); return r.length >= (min || 2); }
  function seeded(seed) { return function () { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }; }

  /* match: the same word twice (never blank); distinct words of the scope */
  function matchWords(ctx, n, rnd) {
    var seen = {}, pool = []; ctx.nums.forEach(function (k) { words(ctx.ayahs[k - 1]).forEach(function (w) { var key = GL.norm(w); if (key.length >= 2 && !seen[key]) { seen[key] = 1; pool.push(w); } }); });
    return shuffled(pool, rnd).slice(0, n);
  }
  GL.matchWords = matchWords;
  function orderSpec(c) {
    var wa = orderWordsAyah(c), win = orderWindow(c);
    if (c.band !== 'young' && wa !== null) return { type: 'order', mode: 'words', ayah: wa };
    if (win) return { type: 'order', mode: 'ayahs', from: win.from, to: win.to };
    return wa !== null ? { type: 'order', mode: 'words', ayah: wa } : null;
  }
  function withParams(c, seed) { return Object.assign({}, c, { params: GL.params(c.band), rnd: seeded(seed) }); }
  var CH = function (kinds, extra) { return function (c) { return Object.assign({ type: 'choices', rounds: rounds(kinds, c, c.params.rounds + (extra || 0)) }, kinds === 'race' ? {} : {}); }; };
  /* THE GAME TABLE: one row per game (name, one-line story, one-verb idea, purpose, category, level, look). Other surahs reuse it as it is.
     name/story/idea strings are looked up by key in the UI string files (unreviewed draft strings). */
  /* path / reveal helpers: whole ayahs of the scope, words as they are */
  function pathAyahs(c) { var W = c.params.words; return c.nums.filter(function (k) { var n = words(c.ayahs[k - 1]).length; return n >= 2 && n <= W.max; }); }
  function pathRounds(c) { var cnt = c.band === 'young' ? 2 : 3; return shuffled(pathAyahs(c), c.rnd).slice(0, cnt).map(function (k) { var ws = words(c.ayahs[k - 1]), idx = ws.map(function (_, i) { return i; }), ord = shuffled(idx, c.rnd), guard = 0; while (ord.every(function (v, i) { return v === i; }) && guard++ < 5) ord = shuffled(idx, c.rnd); return { ayah: k, words: ws, stones: ord }; }); }
  /* CATCH THE WORD: a word clip (the sheikh's own recording of ONE word, from the local manifest ctx.clips = {"ayah:position": 1}) plays; the child taps that word inside the shown ayah. Only words that have a clip; the position is the app's own word numbering. */
  GL.catchRounds = function (ctx, count) {
    var W = ctx.params.words, C = ctx.clips || {}, out = [];
    shuffled(ctx.nums.slice(), ctx.rnd).forEach(function (k) {
      if (out.length >= count) return;
      var ws = words(ctx.ayahs[k - 1]); if (ws.length < 3 || ws.length > W.max) return;
      var ps = []; ws.forEach(function (w, i) { if (C[k + ':' + (i + 1)]) ps.push(i + 1); }); if (!ps.length) return;
      var p = pick(ps, ctx.rnd); out.push({ kind: 'catch', prompt: { labelKey: 'q.catch', ayah: k, words: ws, clipAyah: k, clipPos: p }, answer: p - 1, ayah: k });
    });
    return out;
  };
  /* STORY FIND: for a surah whose own text tells a story (ctx.story = { tafsir: {ayah: verbatim Muyassar}, ranges }): the prompt is ONE verbatim Muyassar sentence of an ayah of a story part; the choices are ayahs of the same part. Only short ayahs and short sentences. Nothing is written by us. */
  GL.storyFindRounds = function (ctx, count) {
    var S = ctx.story, P = ctx.params, maxW = P.band === 'young' ? 9 : 14, out = []; if (!S || !S.ranges) return out;
    var usable = function (k) { var t = S.tafsir[k]; return t && t.length <= 190 && words(ctx.ayahs[k - 1] || '').length >= 2 && words(ctx.ayahs[k - 1]).length <= maxW; };
    var parts = shuffled(S.ranges.slice(), ctx.rnd);
    parts.forEach(function (rg) {
      var ks = []; for (var k = rg[0]; k <= rg[1]; k++) if (usable(k)) ks.push(k);
      shuffled(ks, ctx.rnd).forEach(function (k) {
        if (out.length >= count || ks.length < P.choices - 1) return;
        var others = shuffled(ks.filter(function (x) { return x !== k && ctx.ayahs[x - 1] !== ctx.ayahs[k - 1]; }), ctx.rnd).slice(0, P.choices - 1); if (others.length < 2) return;
        var all = shuffled([k].concat(others), ctx.rnd);
        out.push({ kind: 'storyfind', prompt: { labelKey: 'q.storyfind', text: S.tafsir[k] }, choices: all.map(function (x) { return { text: ctx.ayahs[x - 1], ayah: x, quran: true }; }), answer: all.indexOf(k), ayah: k });
      });
    });
    return out.slice(0, count);
  };
  /* AYAH DUEL (ages 9-15, a clock): the same real rounds as the gap games (twin ayahs first, then the ending, then a missing word), for EVERY surah, with no approved word meanings needed. Each ayah may come up again with a different blank. */
  GL.duelRounds = function (ctx, count) {
    var P = ctx.params, nums = shuffled(ctx.nums.slice(), ctx.rnd), out = [], kinds = ['twin', 'finish', 'missing'], guard = 0;
    while (out.length < count && guard < count * 6 && nums.length) {
      var num = nums[guard % nums.length], r = null, j; for (j = 0; j < kinds.length && !r; j++) r = MK[kinds[(guard + j) % kinds.length]](ctx, num, P); guard++;
      if (r) out.push(r);
    }
    return out;
  };
  /* AYAH CARDS (four games, one tap-a-card screen, each its own idea). A card is a whole real ayah of the surah with its own recording. Only ayahs that fit a card (word limit by age band); the rule of each game is checkable from outside (GL.cardsOk). */
  function cardOk(ctx, k) { var n = words(ctx.ayahs[k - 1] || '').length; return n >= 2 && n <= (ctx.params.band === 'young' ? 9 : 14); }
  function cardsOf(ctx, nums) { return nums.map(function (k) { return { text: ctx.ayahs[k - 1], ayah: k, quran: true }; }); }
  function endKey(t) { var w = words(t), n = w.length ? GL.norm(w[w.length - 1]) : ''; return n.length >= 3 ? n.slice(-2) : ''; }
  GL.cardRounds = function (kind, ctx, count) {
    var P = ctx.params, all = ctx.ayahs.map(function (_, i) { return i + 1; }), out = [], fit = ctx.nums.filter(function (k) { return cardOk(ctx, k); }), uniq = function (arr) { var seen = {}; return arr.filter(function (k) { var t = ctx.ayahs[k - 1]; if (seen[t]) return false; seen[t] = 1; return true; }); };
    shuffled(ctx.nums.slice(), ctx.rnd).forEach(function (k) {
      if (out.length >= count) return;
      var r = null;
      if (kind === 'nextdoor') {   /* this ayah is shown; the card is the ayah that FOLLOWS it in the surah */
        if (k >= ctx.ayahs.length || ctx.nums.indexOf(k + 1) < 0 || !cardOk(ctx, k) || !cardOk(ctx, k + 1) || ctx.ayahs[k - 1] === ctx.ayahs[k] || !uniqueText(ctx, k)) return;
        var d = uniq(shuffled(fit.filter(function (x) { return x !== k && x !== k + 1 && ctx.ayahs[x - 1] !== ctx.ayahs[k] && ctx.ayahs[x - 1] !== ctx.ayahs[k - 1]; }), ctx.rnd)).slice(0, P.choices - 1); if (d.length < 2) return;
        var ord = shuffled([k + 1].concat(d), ctx.rnd); r = { kind: 'nextdoor', prompt: { labelKey: 'q.nextdoor', text: ctx.ayahs[k - 1], quran: true, audio: k }, choices: cardsOf(ctx, ord), answer: ord.indexOf(k + 1), ayah: k };
      } else if (kind === 'endings') {   /* this ayah is shown; the card that ends with the same two letters (compared without vowel marks), the others end differently */
        var key = endKey(ctx.ayahs[k - 1]); if (!key || !cardOk(ctx, k) || !uniqueText(ctx, k)) return;
        var same = uniq(all.filter(function (x) { return x !== k && ctx.ayahs[x - 1] !== ctx.ayahs[k - 1] && cardOk(ctx, x) && endKey(ctx.ayahs[x - 1]) === key; })), diff = uniq(all.filter(function (x) { return x !== k && cardOk(ctx, x) && endKey(ctx.ayahs[x - 1]) && endKey(ctx.ayahs[x - 1]) !== key; }));
        if (!same.length || diff.length < 2) return; var m = pick(same, ctx.rnd), o2 = shuffled([m].concat(shuffled(diff, ctx.rnd).slice(0, P.choices - 1)), ctx.rnd);
        r = { kind: 'endings', prompt: { labelKey: 'q.endings', text: ctx.ayahs[k - 1], quran: true, audio: k }, choices: cardsOf(ctx, o2), answer: o2.indexOf(m), ayah: k, endKey: key };
      } else if (kind === 'firstof') {   /* several ayahs, no prompt text: which comes EARLIEST in the surah */
        var pool = uniq(shuffled(fit, ctx.rnd)); if (pool.length < P.choices) return; var set = pool.slice(0, P.choices), low = Math.min.apply(null, set); r = { kind: 'firstof', prompt: { labelKey: 'q.firstof' }, choices: cardsOf(ctx, set), answer: set.indexOf(low), ayah: low };
      } else if (kind === 'biggest') {   /* several ayahs of different length: which has the MOST words */
        var wc = function (x) { return words(ctx.ayahs[x - 1]).length; }, big = uniq(shuffled(ctx.nums.filter(function (x) { return wc(x) >= 2 && wc(x) <= 22; }), ctx.rnd)), got = [], lens = {};
        big.forEach(function (x) { if (got.length < P.choices && !lens[wc(x)]) { lens[wc(x)] = 1; got.push(x); } }); if (got.length < P.choices) return;
        var top = got.slice().sort(function (a, b) { return wc(b) - wc(a); })[0]; r = { kind: 'biggest', prompt: { labelKey: 'q.biggest' }, choices: cardsOf(ctx, got), answer: got.indexOf(top), ayah: top };
      }
      if (r) out.push(r);
    });
    return out;
  };
  /* the rules, checkable from outside */
  GL.cardsOk = function (r, ayahs) {
    var W = function (x) { return words(ayahs[x - 1]).length; }, nums = r.choices.map(function (c) { return c.ayah; }), texts = r.choices.map(function (c) { return c.text; });
    if (new Set(texts).size !== texts.length || !r.choices.every(function (c) { return ayahs[c.ayah - 1] === c.text; })) return false;
    var a = r.choices[r.answer].ayah;
    if (r.kind === 'nextdoor') return a === r.ayah + 1 && nums.indexOf(r.ayah) < 0;
    if (r.kind === 'endings') return endKey(ayahs[a - 1]) === r.endKey && endKey(ayahs[r.ayah - 1]) === r.endKey && r.choices.filter(function (c) { return endKey(c.text) === r.endKey; }).length === 1;
    if (r.kind === 'firstof') return a === Math.min.apply(null, nums);
    if (r.kind === 'biggest') return nums.every(function (x) { return x === a || W(x) < W(a); });
    return false;
  };
  GL.twinAyahs = function (ctx) { return shuffled(ctx.nums.filter(function (k) { return !!GL.twinOf(ctx.ayahs, k); }), ctx.rnd); };
  /* voice and movement activities (activities-data.js: our own numbers and action ids; the Quran words shown come from the surah text at run time; audio = the existing recitation) */
  GL.activityOf = function (c, kind) {
    var A = typeof QP_ACTIVITIES !== 'undefined' ? QP_ACTIVITIES : null, e = A && A.surahs && c.sn ? A.surahs[c.sn] : null; if (!e) return null;
    var inn = function (a) { return c.nums.indexOf(a) >= 0 && !!c.ayahs[a - 1]; };
    if (kind === 'voice') { var v = e.v; return v.a.every(inn) ? { kind: 'voice', p: v.p, ayahs: v.a.slice(), counts: v.a.map(function (a) { return words(c.ayahs[a - 1]).length; }) } : null; }
    var m = e.m;
    if (m.t === 1) { var it = m.i.filter(function (x) { return inn(x.a); }); return it.length ? { kind: 'move', tied: true, steps: it.map(function (x) { return { a: x.a, w: x.w, x: x.x, text: words(c.ayahs[x.a - 1])[x.w - 1] }; }) } : null; }
    return m.a.every(inn) ? { kind: 'move', tied: false, steps: m.a.map(function (a) { return { a: a, x: m.x }; }) } : null;
  };
  GL.TABLE = [
    { id: 'listen', order: 10, category: 'fun', level: 'little', verb: 'listen', purpose: 'hear', look: 'doors', interaction: 'choose', nameKey: 'gl_listen', storyKey: 'gls_listen', ideaKey: 'glh_listen',
      needs: function (c) { return c.ayahs.length >= 2 && viable(['listen'], c, 2); }, build: CH(['listen']) },
    { id: 'catch', order: 15, category: 'fun', level: 'both', verb: 'catch', purpose: 'hear', look: 'catch', interaction: 'catch', nameKey: 'gl_catch', storyKey: 'gls_catch', ideaKey: 'glh_catch',
      needs: function (c) { return GL.catchRounds(Object.assign({}, c, { rnd: seeded(7) }), 1).length >= 1; }, build: function (c) { return { type: 'catch', rounds: GL.catchRounds(c, Math.min(c.params.rounds, 4)) }; } },
    { id: 'storyfind', order: 16, category: 'fun', level: 'both', verb: 'read', purpose: 'understand', look: 'storyfind', interaction: 'storyfind', nameKey: 'gl_storyfind', storyKey: 'gls_storyfind', ideaKey: 'glh_storyfind',
      needs: function (c) { return GL.storyFindRounds(Object.assign({}, c, { rnd: seeded(7) }), 1).length >= 1; }, build: function (c) { return { type: 'storyfind', rounds: GL.storyFindRounds(c, Math.min(c.params.rounds, 4)) }; } },
    { id: 'match', order: 20, category: 'fun', level: 'both', verb: 'find', purpose: 'recognise', look: 'twins', interaction: 'flip', nameKey: 'gl_match', storyKey: 'gls_match', ideaKey: 'glh_match',
      needs: function (c) { return matchWords(c, 3, seeded(3)).length >= 3; }, build: function (c) { return { type: 'pairs', words: matchWords(c, c.params.pairs, c.rnd) }; } },
    { id: 'meaning', order: 25, category: 'fun', level: 'both', verb: 'find', purpose: 'understand', look: 'meaning', interaction: 'choose', nameKey: 'gl_meaning', storyKey: 'gls_meaning', ideaKey: 'glh_meaning',
      needs: function (c) { return !!c.words && GL.usableWords(c.words).filter(function (w) { return c.nums.indexOf(w.a) >= 0; }).length >= 3 && viable(['meaning'], c, 2); }, build: CH(['meaning']) },
    { id: 'mpairs', order: 26, category: 'consolidation', level: 'both', verb: 'find', purpose: 'understand', look: 'mpairs', interaction: 'pair', nameKey: 'gl_mpairs', storyKey: 'gls_mpairs', ideaKey: 'glh_mpairs',
      needs: function (c) { return !!c.words && GL.mpairsRounds(Object.assign({}, c, { rnd: seeded(11) })).length >= 1; }, build: function (c) { return { type: 'mpairs', rounds: GL.mpairsRounds(c) }; } },
    { id: 'mrecall', order: 27, category: 'consolidation', level: 'both', verb: 'say', purpose: 'understand', look: 'mrecall', interaction: 'recall', nameKey: 'gl_mrecall', storyKey: 'gls_mrecall', ideaKey: 'glh_mrecall',
      needs: function (c) { return !!c.words && GL.meaningSets(c, 1, 3).length >= 3; }, build: function (c) { return { type: 'mrecall', rounds: GL.meaningSets(c, 1, c.band === 'young' ? 3 : 5).map(function (s) { return { kind: 'mrecall', t: s[0].t, ar: s[0].ar, a: s[0].a }; }) }; } },
    { id: 'mgap', order: 28, category: 'consolidation', level: 'both', verb: 'drag', purpose: 'understand', look: 'mgap', interaction: 'drag', nameKey: 'gl_mgap', storyKey: 'gls_mgap', ideaKey: 'glh_mgap',
      needs: function (c) { return !!c.words && viable(['mgap'], c, 2); }, build: function (c) { return { type: 'gap', rounds: rounds(['mgap'], c, Math.min(c.params.rounds, 4)) }; } },
    { id: 'mmemory', order: 29, category: 'fun', level: 'both', verb: 'find', purpose: 'understand', look: 'mmemory', interaction: 'flip', nameKey: 'gl_mmemory', storyKey: 'gls_mmemory', ideaKey: 'glh_mmemory',
      needs: function (c) { return !!c.words && GL.mmemRounds(Object.assign({}, c, { rnd: seeded(13) })).length >= 1; }, build: function (c) { return { type: 'mmem', rounds: GL.mmemRounds(c) }; } },
    { id: 'mtimed', order: 85, category: 'fun', level: 'older', verb: 'answer', purpose: 'understand', look: 'mtimed', interaction: 'timed', nameKey: 'gl_mtimed', storyKey: 'gls_mtimed', ideaKey: 'glh_mtimed',
      needs: function (c) { return !!c.words && viable(['meaning', 'mgap'], c, 4); }, build: function (c) { return { type: 'mtimed', seconds: 60, rounds: rounds(['meaning', 'mgap'], c, 14) }; } },
    { id: 'missing', order: 30, category: 'consolidation', level: 'both', verb: 'drag', purpose: 'recognise', look: 'gap', interaction: 'drag', nameKey: 'gl_missing', storyKey: 'gls_missing', ideaKey: 'glh_missing',
      needs: function (c) { return viable(['missing'], c, 1); }, build: function (c) { return { type: 'gap', rounds: rounds(['missing'], c, Math.min(c.params.rounds, 4)) }; } },
    { id: 'twinfix', order: 31, category: 'fun', level: 'both', verb: 'drag', purpose: 'recognise', look: 'twinfix', interaction: 'drag', nameKey: 'gl_twinfix', storyKey: 'gls_twinfix', ideaKey: 'glh_twinfix',
      needs: function (c) { return viable(['twin'], c, 1); }, build: function (c) { return { type: 'gap', rounds: rounds(['twin'], c, Math.min(c.params.rounds, 4)) }; } },
    { id: 'finish', order: 32, category: 'fun', level: 'both', verb: 'drag', purpose: 'recognise', look: 'finish', interaction: 'drag', nameKey: 'gl_finish', storyKey: 'gls_finish', ideaKey: 'glh_finish',
      needs: function (c) { return viable(['finish'], c, 2); }, build: function (c) { return { type: 'gap', rounds: rounds(['finish'], c, Math.min(c.params.rounds, 4)) }; } },
    { id: 'echo', order: 37, category: 'fun', level: 'both', verb: 'say', purpose: 'say', look: 'echo', interaction: 'activity', nameKey: 'gl_echo', storyKey: 'gls_echo', ideaKey: 'glh_echo',
      needs: function (c) { return !!GL.activityOf(c, 'voice'); }, build: function (c) { var a = GL.activityOf(c, 'voice'); return { type: 'activity', kind: 'voice', p: a.p, ayahs: a.ayahs, counts: a.counts }; } },
    { id: 'move', order: 38, category: 'fun', level: 'both', verb: 'move', purpose: 'understand', look: 'move', interaction: 'activity', nameKey: 'gl_move', storyKey: 'gls_move', ideaKey: 'glh_move',
      needs: function (c) { return !!GL.activityOf(c, 'move'); }, build: function (c) { var a = GL.activityOf(c, 'move'); return { type: 'activity', kind: 'move', tied: a.tied, steps: a.steps }; } },
    { id: 'duel', order: 86, category: 'fun', level: 'older', verb: 'answer', purpose: 'recognise', look: 'duel', interaction: 'timed', nameKey: 'gl_duel', storyKey: 'gls_duel', ideaKey: 'glh_duel',
      needs: function (c) { return GL.duelRounds(Object.assign({}, c, { params: GL.params(c.band), rnd: seeded(7) }), 4).length >= 4; }, build: function (c) { return { type: 'mtimed', seconds: 60, rounds: GL.duelRounds(c, 14) }; } },
    { id: 'nextdoor', order: 33, category: 'fun', level: 'both', verb: 'tap', purpose: 'order', look: 'nextdoor', interaction: 'cards', nameKey: 'gl_nextdoor', storyKey: 'gls_nextdoor', ideaKey: 'glh_nextdoor',
      needs: function (c) { return GL.cardRounds('nextdoor', Object.assign({}, c, { params: GL.params(c.band), rnd: seeded(7) }), 1).length >= 1; }, build: function (c) { return { type: 'cards', rounds: GL.cardRounds('nextdoor', c, Math.min(c.params.rounds, 4)) }; } },
    { id: 'endings', order: 34, category: 'fun', level: 'both', verb: 'listen', purpose: 'hear', look: 'endings', interaction: 'cards', nameKey: 'gl_endings', storyKey: 'gls_endings', ideaKey: 'glh_endings',
      needs: function (c) { return GL.cardRounds('endings', Object.assign({}, c, { params: GL.params(c.band), rnd: seeded(7) }), 1).length >= 1; }, build: function (c) { return { type: 'cards', rounds: GL.cardRounds('endings', c, Math.min(c.params.rounds, 4)) }; } },
    { id: 'firstof', order: 35, category: 'fun', level: 'both', verb: 'tap', purpose: 'order', look: 'firstof', interaction: 'cards', nameKey: 'gl_firstof', storyKey: 'gls_firstof', ideaKey: 'glh_firstof',
      needs: function (c) { return GL.cardRounds('firstof', Object.assign({}, c, { params: GL.params(c.band), rnd: seeded(7) }), 1).length >= 1; }, build: function (c) { return { type: 'cards', rounds: GL.cardRounds('firstof', c, Math.min(c.params.rounds, 4)) }; } },
    { id: 'biggest', order: 36, category: 'fun', level: 'both', verb: 'tap', purpose: 'recognise', look: 'biggest', interaction: 'cards', nameKey: 'gl_biggest', storyKey: 'gls_biggest', ideaKey: 'glh_biggest',
      needs: function (c) { return GL.cardRounds('biggest', Object.assign({}, c, { params: GL.params(c.band), rnd: seeded(7) }), 1).length >= 1; }, build: function (c) { return { type: 'cards', rounds: GL.cardRounds('biggest', c, Math.min(c.params.rounds, 4)) }; } },
    { id: 'twinduel', order: 87, category: 'fun', level: 'older', verb: 'answer', purpose: 'recognise', look: 'twinduel', interaction: 'timed', nameKey: 'gl_twinduel', storyKey: 'gls_twinduel', ideaKey: 'glh_twinduel',
      needs: function (c) { return GL.twinAyahs(Object.assign({}, c, { params: GL.params(c.band), rnd: seeded(7) })).length >= 3; }, build: function (c) { var cc = Object.assign({}, c, { params: GL.params(c.band) }); return { type: 'mtimed', seconds: 60, rounds: GL.twinAyahs(cc).slice(0, 14).map(function (k) { return MK.twin(cc, k, cc.params); }).filter(Boolean) }; } },
    { id: 'order', order: 40, category: 'consolidation', level: 'both', verb: 'order', purpose: 'order', look: 'tower', interaction: 'order', nameKey: 'gl_order', storyKey: 'gls_order', ideaKey: 'glh_order',
      needs: function (c) { return !!orderSpec(withParams(c, 5)); }, build: function (c) { return orderSpec(c); } },
    { id: 'odd_word', order: 50, category: 'fun', level: 'older', verb: 'find', purpose: 'recognise', look: 'odd', interaction: 'choose', nameKey: 'gl_odd_word', storyKey: 'gls_odd_word', ideaKey: 'glh_odd_word',
      needs: function (c) { return viable(['odd'], c, 2); }, build: CH(['odd']) },
    { id: 'clasp', order: 60, category: 'fun', level: 'both', verb: 'find', purpose: 'recognise', look: 'clasp', interaction: 'find', nameKey: 'gl_clasp', storyKey: 'gls_clasp', ideaKey: 'glh_clasp',
      needs: function (c) { return GL.claspPairs(c).length >= 1; }, build: function (c) { return { type: 'find', rounds: claspRounds(c, Math.min(c.params.rounds, 3)) }; } },
    { id: 'race', order: 70, category: 'fun', level: 'both', verb: 'tap', purpose: 'order', look: 'race', interaction: 'path', nameKey: 'gl_race', storyKey: 'gls_race', ideaKey: 'glh_race',
      needs: function (c) { return pathAyahs(withParams(c, 6)).length >= 1; }, build: function (c) { return { type: 'path', rounds: pathRounds(c) }; } },
    { id: 'peek', order: 75, category: 'consolidation', level: 'both', verb: 'say', purpose: 'say', look: 'doorpeek', interaction: 'reveal', nameKey: 'gl_peek', storyKey: 'gls_peek', ideaKey: 'glh_peek',
      needs: function (c) { return pathAyahs(withParams(c, 6)).length >= 1; }, build: function (c) { return { type: 'reveal', ayahs: shuffled(pathAyahs(c), c.rnd).slice(0, c.band === 'young' ? 2 : 3).sort(function (a, b) { return a - b; }) }; } },
    { id: 'review_mix', order: 80, category: 'review', level: 'both', verb: 'answer', purpose: 'recognise', look: 'bag', interaction: 'choose', nameKey: 'gl_review_mix', storyKey: 'gls_review_mix', ideaKey: 'glh_review_mix',
      needs: function (c) { return !!c.review && viable(['next', 'missing', 'listen', 'first', 'meaning'], c, 3); }, build: function (c) {
        var spec = { type: 'choices', rounds: rounds(['next', 'missing', 'listen', 'first', 'meaning', 'mgap'], c, c.params.rounds + 2) }, chain = [];   /* the review also plays a round of each meaning game (only with approved words) */
        if (c.words) [['mpairs', 1], ['mmemory', 1], ['mrecall', 3], ['mtimed', 8]].forEach(function (x) {
          var d = GL.get(x[0]); if (!d || (d.level !== 'both' && d.level !== GL.levelOf(c.band))) return; var ok = false; try { ok = !!d.needs(c); } catch (e) { ok = false; } if (!ok) return;
          var sp = d.build(c); if (sp && sp.rounds) sp.rounds = sp.rounds.slice(0, x[1] === 8 ? 8 : x[1]); if (x[0] === 'mtimed') sp.seconds = 45; if (sp && sp.rounds && sp.rounds.length) chain.push({ id: x[0], spec: sp });
        });
        if (chain.length) spec.chain = chain; return spec; } },
    { id: 'say_it', order: 90, category: 'consolidation', level: 'both', verb: 'say', purpose: 'say', look: 'lamp', interaction: 'say', nameKey: 'gl_say_it', storyKey: 'gls_say_it', ideaKey: 'glh_say_it',
      needs: function (c) { return c.nums.length >= 1; }, build: function () { return { type: 'say' }; } }
  ];
  GL.TABLE.forEach(GL.register);
  /* Removed or merged because they collapse into another game on a short surah (a four-ayah surah has too few ayahs to tell them apart):
     "next ayah" (the same pick-an-ayah activity as "listen"; it lives on inside the race and the review mix), "first word" (same again), "order words" (merged into "order": younger ones order ayahs, older ones order the words of one ayah). */
  GL.REMOVED = { next: 'merged into the review bag', first_word: 'merged into the review bag', order_ayahs: 'renamed order', order_words: 'merged into order (older learners)' };

  /* the board for a scope: the games of the age band that can be made from it, in order, with the reason when one cannot */
  GL.board = function (ctx) {
    var base = Object.assign({}, ctx, { params: GL.params(ctx.band) }), list = GL.forBand(ctx.band).map(function (d) { var ok = false; try { ok = !!d.needs(base); } catch (e) { ok = false; } return { def: d, available: ok }; }).filter(function (x) { return x.available; }), chosen = 0;
    return list.filter(function (x) { if (x.def.interaction !== 'choose') return true; chosen++; return chosen <= GL.MAX_CHOOSE; });   /* never more than two choose-one games on a board */
  };
  /* build one session */
  GL.session = function (id, ctx) {
    var d = GL.get(id); if (!d) throw new Error('no such game: ' + id);
    return d.build(Object.assign({}, ctx, { params: GL.params(ctx.band), rnd: ctx.rnd || Math.random }));
  };
  /* a surah may have a SIGNATURE game and look: data, not code. theme names a CSS look (colours and shapes only: no being is ever depicted). */
  GL.signatures = {
    112: { game: 'clasp', theme: 'doors', colours: ['#1f7a6d', '#b5832a', '#6a4c93', '#c0563b'], note: 'plan: content/quran/per-surah-plans/plan-112-al-ikhlas.md (E4 clasp the chain, E5 doors)' }
  };
  /* EVERY surah has its own LOOK (colours, a shape, a pattern and a story motif), computed from its number: colours and shapes only, no being is ever depicted, no text of its own. The story line is a neutral journey frame ("every game lights one <motif>"), never religious content. */
  GL.SHAPES = ['circle', 'diamond', 'arch', 'square', 'pill', 'hexagon', 'tab', 'drop']; GL.PATTERNS = ['dots', 'stripes', 'grid', 'waves', 'bricks', 'rings']; GL.MOTIFS = ['lantern', 'door', 'path', 'bridge', 'key', 'boat', 'ladder', 'gate'];
  function hex(h, s, l) { s /= 100; l /= 100; var a = s * Math.min(l, 1 - l), f = function (n) { var k = (n + h / 30) % 12, c = l - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1))); return ('0' + Math.round(255 * c).toString(16)).slice(-2); }; return '#' + f(0) + f(8) + f(4); }
  GL.lookOf = function (sn) {
    var n = Number(sn); if (!(n >= 1 && n <= 114 && n === Math.floor(n))) return null; var h = (n * 47) % 360;
    return { surah: n, colours: [hex(h, 55, 36), hex((h + 40) % 360, 60, 40), hex((h + 85) % 360, 50, 38), hex((h + 200) % 360, 55, 40)], shape: GL.SHAPES[n % 8], pattern: GL.PATTERNS[n % 6], motif: GL.MOTIFS[(n * 3) % 8] };
  };
  GL.signatureOf = function (sn) { return GL.signatures[String(sn)] || null; };
  /* EVERY surah's FEATURED game: with no hand-made signature, one of the "fun" games the surah can really play is put first on its board and tagged. It is chosen by a fixed rule from the surah number (spread over all the fun games, so neighbouring surahs open with different ideas); it is a rotation, not a claim that the idea fits the surah's meaning. */
  GL.featuredId = function (sn, list) {
    var fun = list.filter(function (x) { return x.def.category === 'fun'; }); if (!fun.length) return null;
    var n = Number(sn); return fun[(n * 7 + Math.floor(n / 3)) % fun.length].def.id;
  };
  GL.featuredFirst = function (sn, list) {
    var id = GL.featuredId(sn, list); if (!id) return list;
    return list.map(function (x, i) { return { x: x, i: i }; }).sort(function (a, b) { return (b.x.def.id === id ? 1 : 0) - (a.x.def.id === id ? 1 : 0) || a.i - b.i; }).map(function (o) { return Object.assign({}, o.x, { featured: o.x.def.id === id }); });
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = GL; else root.QPGameLib = GL;
})(this);
