/* Final-test support: THREE separate result dimensions per surah (recitation, vocabulary, understanding). Pure logic, no DOM.
   Recommendation to stop a strong recall result masking a missing skill; NOT an owner-approved scoring formula.
   - Nothing here grades Quran recitation. The teacher marks evidence. No percentage, no pass, no certificate, no unlock, no completion rule.
   - Results are never combined across dimensions. A dimension with no eligible items is PENDING CONTENT (visible), never skipped into a pass.
   - Old saved records have none of these fields: that means NOT ASSESSED (not zero, not passed).
   - An item is learner/teacher-visible only if it is taught (its taught-content link resolves) and its review status allows it. A source attribution alone is not approval. */
(function (root) {
  'use strict';
  var A = {};
  A.DIMENSIONS = ['recitation', 'vocabulary', 'understanding'];
  A.LEVELS = ['independent', 'with_help', 'not_yet'];   /* what the teacher saw; indices are stored */
  /* review statuses: reviewed (item-level: named reviewer + date), file_flag (the owner's approved file marks the source entry approved; the question's own review is NOT recorded),
     engine (a structural item without question content), fixture (non-scriptural mechanics only), candidate (draft queue, never shown) */
  A.STATUS = ['reviewed', 'file_flag', 'engine', 'fixture', 'candidate'];
  var VISIBLE = { reviewed: 1, file_flag: 1, engine: 1 };

  /* required fields of one item; returns a list of problems (empty = well-formed) */
  A.validate = function (it) {
    var p = [], s = function (x) { return typeof x === 'string' && x.length > 0; };
    if (!it || typeof it !== 'object') return ['not an object'];
    if (!s(it.id)) p.push('id'); if (A.DIMENSIONS.indexOf(it.dimension) < 0) p.push('dimension');
    if (typeof it.surah !== 'number') p.push('surah');
    if (!(it.ayah && typeof it.ayah.from === 'number' && typeof it.ayah.to === 'number' && it.ayah.from >= 1 && it.ayah.to >= it.ayah.from)) p.push('ayah range');
    if (!s(it.objective)) p.push('objective'); if (!s(it.source_ref)) p.push('source_ref');
    if (!(it.taught && s(it.taught.kind) && s(it.taught.key))) p.push('taught-content link');
    if (!(it.rubric && s(it.rubric.kind))) p.push('answer/rubric');
    if (!(it.prompt && (s(it.prompt.text) || s(it.prompt.from)))) p.push('prompt');
    if (!(it.review && A.STATUS.indexOf(it.review.status) >= 0)) p.push('review status');
    if (it.review && it.review.status === 'reviewed' && !(s(it.review.reviewer) && s(it.review.date))) p.push('reviewer and date for a reviewed item');
    return p;
  };
  /* ctx.taught(item) -> true when the content the item is about really is taught in this surah's stages */
  A.eligible = function (it, ctx) {
    ctx = ctx || {};
    if (A.validate(it).length) return false;
    var st = it.review.status;
    if (st === 'fixture') { if (!ctx.fixtures) return false; }
    else if (!VISIBLE[st]) return false;
    return !!(ctx.taught && ctx.taught(it));
  };

  /* the recitation dimension: one structural item per surah. The teacher marks it; the rubric is the teacher's own judgement (no reviewed rubric exists). */
  A.recitationItem = function (sn, ayahCount, from) {
    var f = from || 1, whole = f === 1, id = whole ? 'rec:' + sn : 'rec:' + sn + ':' + f + '-' + ayahCount;
    return { id: id, dimension: 'recitation', surah: sn, ayah: { from: f, to: ayahCount }, objective: 'Recite ' + (whole ? 'the surah' : 'ayahs ' + f + ' to ' + ayahCount) + ' from memory (teacher listens)', source_ref: 'surah ' + sn + ', ayahs ' + f + ' to ' + ayahCount,
      taught: { kind: 'surah', key: String(sn) }, prompt: { text: 'Teacher: ask the child to recite.' }, rubric: { kind: 'teacher_judgement' }, response: 'teacher-marked', review: { status: 'engine' } };
  };
  /* understanding items from the owner's approved hadith file: its own comprehension questions, read at run time (never copied or edited). The answer stays teacher guidance. */
  A.hadithItems = function (sn, entries, ayahCount) {
    var out = [];
    (entries || []).forEach(function (e) {
      var r = e.ayah_range, from = r && typeof r.start === 'number' ? r.start : 1, to = r && typeof r.end === 'number' ? r.end : ayahCount, key = e.hadith_collection + '|' + e.hadith_number;
      (Array.isArray(e.comprehension_questions) ? e.comprehension_questions : []).forEach(function (q, i) {
        if (!q || typeof q.question !== 'string' || !q.question || typeof q.answer !== 'string') return;
        out.push({ id: 'und:' + sn + ':' + key + ':q' + (i + 1), dimension: 'understanding', surah: sn, ayah: { from: from, to: Math.max(from, to) }, objective: 'Understand a meaning explained in the approved hadith explanation linked to this surah',
          source_ref: e.hadith_collection + ' ' + e.hadith_number + ', comprehension_questions[' + i + ']', taught: { kind: 'hadith-step', key: key },
          prompt: { from: 'hadith_question', key: key, index: i }, rubric: { kind: 'source_answer', key: key, index: i }, response: 'teacher-marked',
          review: { status: 'file_flag', note: 'The approved file marks the hadith explanation approved. This question has no item-level review record.' } });
      });
    });
    return out;
  };
  /* source-linked DRAFTS for later batch review. Never learner-visible, never counted: status candidate. The rubric is the source's own entry, read at run time. */
  A.vocabCandidates = function (sn, entries) {
    return entries.map(function (e) {
      return { id: 'voc:' + e.ref, dimension: 'vocabulary', surah: sn, ayah: { from: e.ayah, to: e.ayah }, objective: 'Say what this learned word means in its ayah', source_ref: (e.candidate ? 'QuranEnc arabic_seraj (As-Siraj fi Bayan Gharib al-Quran), entry ' : 'Al-Muyassar fi al-Gharib, entry ') + e.ref,
        taught: { kind: 'lex-entry', key: e.ref }, prompt: { from: 'lex_term', key: e.ref }, rubric: { kind: 'source_gloss', key: e.ref }, response: 'teacher-marked', review: { status: 'candidate' } };
    });
  };
  /* source-linked DRAFT understanding items from the imported ayah explanation rows (QuranEnc arabic_moyassar, key "SN:AYAH"). One open, teacher-marked item per ayah: the child says what the ayah means, the teacher compares with the source's own explanation,
     which is read at run time (nothing is copied, shortened or rewritten here, so no item holds any explanation or Quran text). An ayah whose row is missing or empty gets NO item and is counted in gaps. Status candidate: never learner-visible, never counted, no review recorded. */
  A.understandingCandidates = function (sn, rows, ayahCount) {
    var out = [], gaps = [];
    for (var a = 1; a <= ayahCount; a++) {
      var r = rows && rows[sn + ':' + a], key = sn + ':' + a;
      if (!r || typeof r.tafsir !== 'string' || !r.tafsir.trim()) { gaps.push(a); continue; }
      out.push({ id: 'und:' + sn + ':' + a + ':explain', dimension: 'understanding', surah: sn, ayah: { from: a, to: a }, objective: 'Say in your own words what this ayah means (the teacher compares with the source explanation)',
        source_ref: 'QuranEnc arabic_moyassar (Al-Tafsir al-Muyassar), ' + key, taught: { kind: 'ayah-explanation', key: key }, prompt: { from: 'ayah_meaning', key: key }, rubric: { kind: 'source_explanation', key: key }, response: 'teacher-marked',
        review: { status: 'candidate', note: 'Machine-generated draft (template: explain) from the imported explanation row; read at run time; no item-level review.' }, draft: { template: 'explain', explanation_chars: r.tafsir.length } });
    }
    return { items: out, gaps: gaps };
  };
  /* ---- two more DRAFT understanding templates, from the same explanation rows. Both are template-generated (one rule set, one instance per eligible ayah); none is authored by a person; both are status candidate. Items hold references only. ---- */
  var LET = new RegExp('^[' + String.fromCharCode(0x0621) + '-' + String.fromCharCode(0x064A) + String.fromCharCode(0x064B) + '-' + String.fromCharCode(0x065F) + String.fromCharCode(0x0670) + ']+$'),
      QOPEN = String.fromCharCode(0xFD3F), QCLOSE = String.fromCharCode(0xFD3E);
  function rowText(rows, sn, a) { var r = rows && rows[sn + ':' + a]; return r && typeof r.tafsir === 'string' && r.tafsir.trim() ? r.tafsir : null; }
  A.TOKENS = function (text) { return String(text).split(/\s+/).filter(Boolean); };
  /* MATCH (ayah -> its own explanation among 3 of the SAME surah). A different ayah's explanation is NOT automatically wrong (ayahs can share meaning), so a distractor is accepted only when the data shows no sign of overlap with the right answer or with each other:
     another ayah, not an adjacent one (neighbouring explanations usually continue each other), a comparable length (so length is no cue), and no shared wording by the repo's own overlap rule (lexicon.js L.overlap). Ambiguity cannot be excluded by a rule: every item stays unreviewed. With fewer than two safe distractors the ayah gets NO item (counted). */
  A.matchCandidates = function (sn, rows, ayahCount, L) {
    var out = [], gaps = [], txt = {}, a, b;
    for (a = 1; a <= ayahCount; a++) txt[a] = rowText(rows, sn, a);
    for (a = 1; a <= ayahCount; a++) {
      if (!txt[a]) { gaps.push({ ayah: a, why: 'no explanation row' }); continue; }
      var cands = [];
      for (b = 1; b <= ayahCount; b++) { var d = txt[b]; if (!d || Math.abs(b - a) < 2) continue; var ratio = d.length / txt[a].length; if (ratio < 0.5 || ratio > 2 || L.overlap(d, txt[a])) continue; cands.push(b); }
      var picked = [], start = cands.length ? (a * 7 + sn) % cands.length : 0;
      for (var k = 0; k < cands.length && picked.length < 2; k++) { var c = cands[(start + k) % cands.length]; if (picked.every(function (p) { return !L.overlap(txt[p], txt[c]); })) picked.push(c); }
      if (picked.length < 2) { gaps.push({ ayah: a, why: 'fewer than two safe distractors in this surah' }); continue; }
      var keys = [a, picked[0], picked[1]].map(function (x) { return sn + ':' + x; }), shift = (a + sn) % 3, order = keys.map(function (_, i) { return keys[(i + shift) % 3]; });
      out.push({ id: 'und:' + sn + ':' + a + ':match', dimension: 'understanding', surah: sn, ayah: { from: a, to: a }, objective: 'Pick which of three explanations from this surah belongs to this ayah',
        source_ref: 'QuranEnc arabic_moyassar (Al-Tafsir al-Muyassar), ' + keys.join(', '), taught: { kind: 'ayah-explanation', key: sn + ':' + a }, prompt: { from: 'ayah_to_explanation', key: sn + ':' + a, choices: order },
        rubric: { kind: 'source_explanation_choice', key: sn + ':' + a }, response: 'choice',
        review: { status: 'candidate', note: 'Machine-generated draft (template: match). Distractors chosen by a text-overlap rule; that another explanation also fits cannot be excluded by a rule.' }, draft: { template: 'match', distractors: picked.map(function (x) { return sn + ':' + x; }) } });
    }
    return { items: out, gaps: gaps };
  };
  /* CLOZE (a missing word from the explanation's own text). The blank is one whole word of the row: plain letters only (no punctuation, brackets or digits), not inside a quoted passage (quoted verse text is never blanked), not among the first or last two words, at least 4 letters without marks,
     and occurring once in the row; the longest such word (earliest on a tie). A row with fewer than 6 words, or no such word, gets NO item (counted). The item stores the position, not the word; the answer is read from the row at run time. The teacher marks the child's answer. */
  A.clozeCandidates = function (sn, rows, ayahCount, L) {
    var out = [], gaps = [];
    for (var a = 1; a <= ayahCount; a++) {
      var text = rowText(rows, sn, a); if (!text) { gaps.push({ ayah: a, why: 'no explanation row' }); continue; }
      var tk = A.TOKENS(text); if (tk.length < 6) { gaps.push({ ayah: a, why: 'fewer than 6 words' }); continue; }
      var depth = 0, norm = tk.map(function (w) { return L.norm(w); }), best = -1, bestLen = 0;
      for (var i = 0; i < tk.length; i++) {
        var w = tk[i], inQuote = depth > 0 || w.indexOf(QOPEN) >= 0 || w.indexOf(QCLOSE) >= 0;
        if (w.indexOf(QOPEN) >= 0) depth++; if (w.indexOf(QCLOSE) >= 0 && depth > 0) depth--;
        if (inQuote || i < 2 || i >= tk.length - 2 || !LET.test(w)) continue;
        var n = norm[i].length; if (n < 4 || norm.filter(function (x) { return x === norm[i]; }).length !== 1) continue;
        if (n > bestLen) { best = i; bestLen = n; }
      }
      if (best < 0) { gaps.push({ ayah: a, why: 'no word meets the blank rule' }); continue; }
      out.push({ id: 'und:' + sn + ':' + a + ':cloze', dimension: 'understanding', surah: sn, ayah: { from: a, to: a }, objective: 'Say the missing word in the explanation of this ayah (the teacher marks the answer)',
        source_ref: 'QuranEnc arabic_moyassar (Al-Tafsir al-Muyassar), ' + sn + ':' + a + ', word ' + (best + 1) + ' of ' + tk.length, taught: { kind: 'ayah-explanation', key: sn + ':' + a }, prompt: { from: 'explanation_blank', key: sn + ':' + a, index: best },
        rubric: { kind: 'source_word', key: sn + ':' + a, index: best }, response: 'teacher-marked',
        review: { status: 'candidate', note: 'Machine-generated draft (template: cloze). The blank word is read from the row at run time.' }, draft: { template: 'cloze', word_index: best, word_count: tk.length } });
    }
    return { items: out, gaps: gaps };
  };
  /* TRUE/FALSE: none is generated. A false statement needs a variant that is unambiguously wrong on the evidence of the rows; a mismatched explanation is not that (different ayahs can share meaning), and the rows carry no negations, antonym pairs or attributes to build one from. */
  A.trueFalseCandidates = function () { return { items: [], gaps: [], reason: 'no unambiguous false variant can be evidenced from the explanation rows' }; };
  /* clearly non-scriptural fixtures: they exercise the engine only and never count as real coverage */
  A.fixtureItems = function (sn) {
    return [
      { id: 'fx-voc:' + sn + ':1', dimension: 'vocabulary', surah: sn, ayah: { from: 1, to: 1 }, objective: 'FIXTURE: name an everyday object', source_ref: 'fixture (mechanics only)', taught: { kind: 'fixture', key: 'f1' }, prompt: { text: 'FIXTURE: What is this object?' }, rubric: { kind: 'text', text: 'FIXTURE: a ball' }, response: 'teacher-marked', review: { status: 'fixture' } },
      { id: 'fx-voc:' + sn + ':2', dimension: 'vocabulary', surah: sn, ayah: { from: 1, to: 1 }, objective: 'FIXTURE: name another everyday object', source_ref: 'fixture (mechanics only)', taught: { kind: 'fixture', key: 'f2' }, prompt: { text: 'FIXTURE: What is this other object?' }, rubric: { kind: 'text', text: 'FIXTURE: a cup' }, response: 'teacher-marked', review: { status: 'fixture' } },
      { id: 'fx-und:' + sn + ':1', dimension: 'understanding', surah: sn, ayah: { from: 1, to: 1 }, objective: 'FIXTURE: relate two things in a simple story', source_ref: 'fixture (mechanics only)', taught: { kind: 'fixture', key: 'f3' }, prompt: { text: 'FIXTURE: Why did the character take an umbrella?' }, rubric: { kind: 'text', text: 'FIXTURE: it was raining' }, response: 'teacher-marked', review: { status: 'fixture' } }
    ];
  };

  /* marks: { itemId: [ { t:'2026-11-23', level:0|1|2 }, ... ] }. The LATEST mark counts; earlier ones are kept (retry). */
  A.mark = function (marks, id, level, when) {
    if (A.LEVELS[level] === undefined) throw new Error('unknown level');
    var m = JSON.parse(JSON.stringify(marks || {})); (m[id] = m[id] || []).push({ t: when || new Date().toISOString().slice(0, 10), level: level }); return m;
  };
  A.latest = function (marks, id) { var a = marks && marks[id]; return a && a.length ? a[a.length - 1].level : null; };
  /* one dimension, on its own. State is one of: pending_content (no eligible item), not_assessed (items exist, none marked), in_progress, marked. No score, no pass. */
  A.summarize = function (items, marks, ctx) {
    var el = items.filter(function (it) { return A.eligible(it, ctx); }), c = { independent: 0, with_help: 0, not_yet: 0, unmarked: 0 };
    if (!el.length) return { state: 'pending_content', items: 0, counts: c };
    el.forEach(function (it) { var l = A.latest(marks, it.id); if (l === null) c.unmarked++; else c[A.LEVELS[l]]++; });
    return { state: c.unmarked === el.length ? 'not_assessed' : (c.unmarked ? 'in_progress' : 'marked'), items: el.length, counts: c };
  };
  /* all three, side by side. Deliberately returns NO combined value. */
  A.summaries = function (itemsByDim, marks, ctx) { var o = {}; A.DIMENSIONS.forEach(function (d) { o[d] = A.summarize(itemsByDim[d] || [], marks, ctx); }); return o; };
  /* a saved progress record from before this feature: nothing was assessed in any dimension, whatever else it says */
  A.legacyStatus = function (/* p */) { var o = {}; A.DIMENSIONS.forEach(function (d) { o[d] = { state: 'not_assessed', items: 0, counts: { independent: 0, with_help: 0, not_yet: 0, unmarked: 0 }, legacy: true }; }); return o; };

  /* coverage of one surah, computed from the data: what is REAL (reviewed items) versus engine/fixture only. Used by the preview page and the tests. */
  A.ayahCountOf = function (s) { return (s.ayahs && s.ayahs.length) ? s.ayahs.length : ((s.runtimeText && s.runtimeText.ayahCount) || 0); };   /* a surah record that stores no ayahs (a fixture shape) uses its registered count */
  A.coverage = function (sn, s, hadithEntries, L, V, M) {
    var n = A.ayahCountOf(s), all = L.parse(sn, s), el = all.filter(L.eligible), und = A.hadithItems(sn, hadithEntries, n);
    return { surah: sn, recitation: { engine_items: 1, reviewed_items: 0, note: 'structural item; the teacher marks it; no reviewed rubric exists' },
      vocabulary: { source_entries: el.length, candidate_drafts: el.length, reviewed_items: 0, picture_targets: el.filter(function (e) { return L.visualFor(e, V); }).length },
      understanding: { file_flag_items: und.length, candidate_drafts: M && M.entries ? A.understandingCandidates(sn, M.entries, n).items.length : 0, reviewed_items: 0 } };
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = A; else root.QPAssess = A;
})(this);
