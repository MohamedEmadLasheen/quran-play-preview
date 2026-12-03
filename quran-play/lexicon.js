/* Lexical entries for word learning, read from the source's OWN word entries. Nothing is written, shortened or rewritten here.
   Source: Al-Muyassar fi al-Gharib (data key `gharib`, per ayah). The source separates its entries with a blank line and marks each as  (open)term(close): meaning.
   An entry is eligible only when its term is SHORTER than the ayah (at most two words). A term that is the whole ayah is an ayah paraphrase, not a word entry, and is never used.
   The ayah explanation (Al-Muyassar tafsir, QuranEnc) is never turned into entries. Whole-ayah audio is never word audio: WORD_AUDIO stays false until real word recordings exist. */
(function (root) {
  'use strict';
  var L = {}, OPEN = String.fromCharCode(0xFD3F), CLOSE = String.fromCharCode(0xFD3E);
  L.WORD_AUDIO = false;
  L.MAX_TERM_WORDS = 2;
  L.MAX_GLOSS = 70;   /* characters: only short entries are used in matching */
  function words(s) { return String(s).split(/\s+/).filter(Boolean); }
  /* surah data -> [{ ref:'96:4#1', sn, ayah, seg, term, gloss, termWords, ayahWords }] (all entries, eligible or not) */
  L.parse = function (sn, s) {
    var out = [];
    (s.gharib || []).forEach(function (x, i) {
      if (typeof x !== 'string') return;
      var seg = 0, aw = (s.words && s.words[i]) ? s.words[i].length : words((s.ayahs || [])[i] || '').length;
      x.split('\n\n').forEach(function (p) {
        var a = p.indexOf(OPEN), b = p.indexOf(CLOSE); if (a !== 0 || b < 0) return;
        var rest = p.slice(b + 1), m = /^\s*[:：]\s*/.exec(rest); if (!m) return;
        seg++; var term = p.slice(1, b), gloss = rest.slice(m[0].length);
        out.push({ ref: sn + ':' + (i + 1) + '#' + seg, sn: Number(sn), ayah: i + 1, seg: seg, term: term, gloss: gloss, termWords: words(term).length, ayahWords: aw });
      });
    });
    return out;
  };
  L.eligible = function (e) { return e.termWords >= 1 && e.termWords <= L.MAX_TERM_WORDS && e.termWords < e.ayahWords && e.gloss.length > 0; };
  L.forAyah = function (all, ayah) { return all.filter(function (e) { return e.ayah === ayah && L.eligible(e); }); };
  /* a visual is attached only when a reviewed-pending data entry names this exact entry AND the lengths still match the source text (so changed data drops the picture instead of mis-illustrating it) */
  L.visualFor = function (e, V) {
    var v = V && V[e.ref]; if (!v || v.term_len !== e.term.length || v.gloss_len !== e.gloss.length) return null; return v;
  };
  /* a small deterministic set for matching: short entries, one per distinct gloss, entries with a picture first, then in reading order */
  L.matchSet = function (all, V, n) {
    var seen = {}, pool = all.filter(function (e) { return L.eligible(e) && e.gloss.length <= L.MAX_GLOSS && !seen[e.gloss] && (seen[e.gloss] = 1); });
    var withPic = pool.filter(function (e) { return L.visualFor(e, V); }), rest = pool.filter(function (e) { return !L.visualFor(e, V); });
    return withPic.concat(rest).slice(0, n || 3).sort(function (a, b) { return a.ayah - b.ayah || a.seg - b.seg; });
  };
  /* ---- rounds: one target word per round with a SMALL set of meaning choices, all taken from existing entries of the same surah (nothing is invented). ----
     A distractor is skipped when the structured data shows overlap with the target: same word text, same ayah (same context), or overlapping wording (one meaning contained in the other, or most words shared).
     That rule cannot know whether another meaning is ALSO plausible for the word, so every round stays pending review and a teacher-led reveal is always offered. With no safe distractor, the round is teacher-led. */
  var MARKS = new RegExp('[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]', 'g');
  function norm(s) { return String(s).replace(MARKS, '').replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627').replace(/\u0649/g, '\u064A').replace(/[.,;:!?\u061F\u060C"'()]/g, ' ').replace(/\s+/g, ' ').trim(); }
  L.norm = norm;
  L.overlap = function (a, b) {
    var x = norm(a), y = norm(b); if (!x || !y) return true; if (x === y || x.indexOf(y) >= 0 || y.indexOf(x) >= 0) return true;
    var tx = x.split(' '), ty = y.split(' '), set = {}, inter = 0; tx.forEach(function (w) { set[w] = 1; }); ty.forEach(function (w) { if (set[w]) { inter++; delete set[w]; } });
    return inter / (tx.length + ty.length - inter) >= 0.34;
  };
  L.roundsFor = function (targets, pool, o) {
    o = o || {}; var max = o.maxChoices || 3;
    return targets.map(function (t, ti) {
      var cands = pool.filter(function (e) { return e.ref !== t.ref && e.ayah !== t.ayah && e.term !== t.term && !L.overlap(e.gloss, t.gloss) && !L.overlap(e.term, t.term); });
      var picked = [], start = cands.length ? (ti * 3 + t.ayah) % cands.length : 0;
      for (var k = 0; k < cands.length && picked.length < max - 1; k++) {
        var c = cands[(start + k) % cands.length]; if (picked.every(function (p) { return !L.overlap(p.gloss, c.gloss); })) picked.push(c);
      }
      var teacherLed = picked.length < 1;
      return { target: t, distractors: picked, teacherLed: teacherLed, why: teacherLed ? 'too few distinct choices remain' : null };
    });
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = L; else root.QPLex = L;
})(this);
