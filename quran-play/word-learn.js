/* DRAFT word-learning data for "Learn the word" and "Understand": one record per word of the surah, in the stored order of surah.words[ayah][word].
   NO Quranic text is typed here (the word itself is always read from the stored surah). English meanings are SHORT, SIMPLE and ALIGNED by this project's AI agent to the stored Saheeh International ayah text
   (meaningEn): `enSrc` is the exact fragment of that translation the meaning was taken from (a test checks it occurs in the stored ayah meaning). Arabic meanings are in
   ../arabic/quran-play-ui/word-learn-ar.js. EVERY meaning and picture is UNREVIEWED: the owner checks them; qualified review (Q-0003) is still required. */
(function (root) {
  'use strict';
  var NONE_ALLAH = 'No picture on purpose: this is Allah (or points to Him).', NONE_PLAIN = 'No picture on purpose: a small grammar word with nothing safe to draw.';
  var W = {
    '112': [
      [ { en: 'Say', enSrc: 'Say', art: 'say' }, { en: 'He', enSrc: 'He', art: null, why: NONE_ALLAH }, { en: 'Allah', enSrc: 'Allah', art: null, why: NONE_ALLAH }, { en: 'One', enSrc: 'One', art: 'one' } ],
      [ { en: 'Allah', enSrc: 'Allah', art: null, why: NONE_ALLAH }, { en: 'The One everyone turns to', enSrc: 'Eternal Refuge', art: 'samad', symbolOnly: true } ],
      [ { en: 'not', enSrc: 'neither', art: 'not' }, { en: 'has a child', enSrc: 'begets', art: 'begets' }, { en: 'and not', enSrc: 'nor', art: 'not' }, { en: 'is born', enSrc: 'is born', art: 'born' } ],
      [ { en: 'and not', enSrc: 'Nor', art: 'not' }, { en: 'is', enSrc: 'is there', art: null, why: NONE_PLAIN }, { en: 'to Him', enSrc: 'to Him', art: null, why: NONE_ALLAH }, { en: 'anyone equal', enSrc: 'equivalent', art: 'equal' }, { en: 'anyone', enSrc: 'any', art: 'one' } ]
    ]
  };
  /* small meaning groups: where a single word makes no sense alone ({from,to} word indexes inside the ayah) */
  var G = { '112': { '3': [ { from: 0, to: 1, en: 'and there is not', enSrc: 'Nor is there', art: 'not' } ] } };
  root.QURAN_WORD_LEARN = { groups: G, status: 'DRAFT, unreviewed: meanings aligned by an AI agent to the stored Saheeh International wording; pictures drawn in code. The owner checks them.', surahs: W };
})(this);
