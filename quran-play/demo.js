/* DEMO FIXTURE ONLY. Latin placeholder words so the app and its tests can run before the real text is fetched.
   This is NOT Quran. Run fetch_quran.py to replace it with the real text (see RUN-ME.md). */
(function () {
  'use strict';
  function mk(sn, nameEn, count) {
    var a = [], W = [], ge = [], me = [], ta = [], gh = [], sa = [], i, j;
    for (i = 1; i <= count; i++) {
      var ws = ['demo', 'ayah', String(i), 'word-a', 'word-b', 'word-c', 'word-d'];
      a.push(ws.join(' ')); W.push(ws);
      ge.push(ws.map(function (w) { return 'DEMO explanation of ' + w; }));
      me.push('DEMO translation ' + i); ta.push('DEMO explanation ' + i); gh.push('DEMO hard words ' + i); sa.push('DEMO long explanation ' + i + new Array(30).join(' more words'));
    }
    return { name_ar: 'DEMO ' + sn, name_en: nameEn, ayahs: a, words: W, wordExp: ge, tafsirAr: ta, gharib: gh, saadi: sa };
  }
  /* DEMO hadith (Latin placeholders, not hadith): lets the screens and tests run before the real approved file is built. */
  window.QURAN_DEMO_HADITH = [
    { entry_number: 'D1', surah: { number: 114, name: 'DEMO' }, ayah_range: null, hadith_collection: 'Sahih al-Bukhari', hadith_number: '1', reference_url: 'https://example.invalid/demo-1',
      hadith_full_text: 'DEMO FULL HADITH TEXT ' + new Array(120).join('long line of demo text '), child_explanation: 'DEMO child explanation told as a story.\n\nDEMO second paragraph.', lesson: 'DEMO lesson.',
      comprehension_questions: [{ question: 'DEMO question one?', answer: 'DEMO short answer one.' }, { question: 'DEMO question two?', answer: 'DEMO short answer two.' }], has_story: true, sheikh_approved_explanation: true },
    { entry_number: 'D2', surah: { number: 114, name: 'DEMO' }, ayah_range: { start: 1, end: 2 }, hadith_collection: 'Sahih Muslim', hadith_number: '2a', reference_url: 'https://example.invalid/demo-2',
      hadith_full_text: 'DEMO SHORT HADITH TEXT', child_explanation: 'DEMO plain explanation, no story.', lesson: 'DEMO lesson two.',
      comprehension_questions: [{ question: 'DEMO question?', answer: 'DEMO answer.' }], has_story: false, sheikh_approved_explanation: true }
  ];
  window.QURAN_DEMO = {
    demo: true, rtl: false, source: 'DEMO fixture (not Quran)', audio: null,
    sources: { wordExp: 'DEMO', gharib: 'DEMO', saadi: 'DEMO', tafsirAr: 'DEMO' },
    surahs: { '114': mk(114, 'An-Nas', 6), '113': mk(113, 'Al-Falaq', 5), '112': mk(112, 'Al-Ikhlas', 4) }
  };
})();
