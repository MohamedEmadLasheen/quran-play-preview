/* PORTION units for the memorize stage of a LONG surah. Pure logic, no DOM, no text of its own: it only turns ayah NUMBERS into ranges.
   A surah is LONG when it has more than LONG_MAX_AYAHS ayahs OR more than LONG_MAX_WORDS words in the loaded text. A long surah gets portion units and NO whole-surah unit and NO one-button-per-ayah list;
   a short surah keeps the existing units (one per ayah, one per pair, the whole surah).
   Portions come from the per-surah plan where one has a portion table (data: portions-data.js, generated from content/quran/per-surah-plans/ by build_portions.py; those plans are DRAFT and unreviewed),
   otherwise from a conservative default: equal-sized portions of at most DEFAULT_MAX ayahs. A plan whose ranges do not cover the surah exactly is ignored (the default is used). */
(function (root) {
  'use strict';
  var PT = {};
  PT.LONG_MAX_AYAHS = 12;
  PT.LONG_MAX_WORDS = 45;
  PT.DEFAULT_MAX = 7;

  function words(t) { return String(t).trim().split(/\s+/).filter(Boolean).length; }
  PT.wordCount = function (ayahs) { var n = 0; for (var i = 0; i < ayahs.length; i++) n += words(ayahs[i]); return n; };
  PT.isLong = function (ayahs) { return !!ayahs && (ayahs.length > PT.LONG_MAX_AYAHS || PT.wordCount(ayahs) > PT.LONG_MAX_WORDS); };

  /* n ayahs into k = ceil(n / max) portions whose sizes differ by at most one */
  PT.defaultPortions = function (n, max) {
    max = max || PT.DEFAULT_MAX; var k = Math.max(1, Math.ceil(n / max)), base = Math.floor(n / k), extra = n % k, out = [], at = 1;
    for (var i = 0; i < k; i++) { var size = base + (i < extra ? 1 : 0); out.push([at, at + size - 1]); at += size; }
    return out;
  };

  /* ranges must start at 1, be contiguous and end at n */
  PT.validRanges = function (ranges, n) {
    if (!Array.isArray(ranges) || !ranges.length) return false;
    var next = 1;
    for (var i = 0; i < ranges.length; i++) { var r = ranges[i]; if (!Array.isArray(r) || r.length !== 2 || r[0] !== next || r[1] < r[0]) return false; next = r[1] + 1; }
    return next === n + 1;
  };

  /* -> { long, source: 'plan' | 'default' | null, file, portions: [{ key, n, from, to }] } */
  PT.forSurah = function (sn, ayahs, data) {
    var n = ayahs.length;
    if (!PT.isLong(ayahs)) return { long: false, source: null, file: null, portions: [] };
    var e = data && data.surahs && data.surahs[String(sn)], ranges = e && PT.validRanges(e.portions, n) ? e.portions : null, source = ranges ? 'plan' : 'default';
    if (!ranges) ranges = PT.defaultPortions(n);
    return { long: true, source: source, file: ranges === (e && e.portions) ? e.file : null, portions: ranges.map(function (r, i) { return { key: 'q' + (i + 1), n: i + 1, from: r[0], to: r[1] }; }) };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = PT; else root.QPPortions = PT;
})(this);
