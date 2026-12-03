/* Rules for the optional enrichment data (data/enrichment.js): word explanations, lessons, and approved hadith.
   Nothing here is written by us: the data comes from a named source and is dropped unless it meets these rules.
   - lessons: needs at least one item AND a named source.
   - hadith: see E.hadithOk below.
   - wordExp: Arabic explanation per word, needs a named source. */
(function (root) {
  'use strict';
  var E = {};
  var str = function (x) { return typeof x === 'string' && x.trim().length > 0; };

  /* Approved hadith (data/approved-hadith.js, loaded verbatim from data/quran-play-approved-hadith-v2.json). An entry renders ONLY if:
       - sheikh_approved_explanation is exactly true (set by the sheikh's review in the source file, never by this code);
       - the collection is exactly Sahih al-Bukhari or Sahih Muslim;
       - the surah number, hadith number, full text, child explanation and lesson are all present.
     No string is ever edited, trimmed or rewritten here: entries are passed through as the very same objects. */
  E.ALLOWED = ['Sahih al-Bukhari', 'Sahih Muslim'];
  E.hadithOk = function (e) {
    return !!e && typeof e === 'object' && e.sheikh_approved_explanation === true && E.ALLOWED.indexOf(e.hadith_collection) >= 0 &&
      !!e.surah && typeof e.surah.number === 'number' && str(e.hadith_number) && str(e.hadith_full_text) && str(e.child_explanation) && str(e.lesson);
  };
  /* list of entries -> { '112': [entry, ...] } containing only the entries that may be shown */
  E.hadithBySurah = function (list) {
    var out = {};
    (Array.isArray(list) ? list : []).forEach(function (e) { if (E.hadithOk(e)) (out[e.surah.number] = out[e.surah.number] || []).push(e); });
    return out;
  };
  E.lessons = function (l) {
    if (!l || !Array.isArray(l.items) || !str(l.source)) return null;
    var items = l.items.filter(str);
    return items.length ? { items: items, source: l.source } : null;
  };
  E.wordExp = function (e, words) {
    if (!e || !Array.isArray(e.wordExp) || !str(e.wordExpSource)) return null;
    if (e.wordExp.length !== words.length) return null;
    for (var i = 0; i < words.length; i++) if (!Array.isArray(e.wordExp[i]) || e.wordExp[i].length !== words[i].length) return null;
    return { exp: e.wordExp, source: e.wordExpSource };
  };
  /* one surah's enrichment -> safe object */
  E.clean = function (e, words) {
    e = e || {};
    return { lessons: E.lessons(e.lessons), wordExp: E.wordExp(e, words || []) };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = E;
  else root.QPEnrich = E;
})(this);
