/* Every spoken line of Quran Play, in one place: fully vowelled Arabic (tashkeel) and English.
   The app shows these lines in the character's speech bubble and plays a recording when one exists
   (audio/praise/<lang>-<id>.mp3, audio/guide/<lang>-<id>.mp3). With no recording it stays silent.
   VOICE-SCRIPT.md is generated from this file (node make-voice-script.js). Second-person Arabic lines are masculine
   by default; a native reader should confirm all lines and may record feminine variants as <lang>-<id>-f.mp3.
   No Quranic text appears here. */
window.QP_VOICE = {
  praise: {
    correct: [
      { ar: 'مَا شَاءَ اللّٰهُ، أَحْسَنْتَ!', en: 'Well done!' },
      { ar: 'بَارَكَ اللّٰهُ فِيكَ!', en: 'Great job!' },
      { ar: 'مُمْتَازٌ!', en: 'Excellent!' },
      { ar: 'أَحْسَنْتَ يَا بَطَلُ!', en: 'You did it, champion!' }
    ],
    retry: [
      { ar: 'حَاوِلْ مَرَّةً أُخْرَى.', en: 'Try again.' },
      { ar: 'قَرِيبٌ جِدًّا، حَاوِلْ مَرَّةً أُخْرَى.', en: 'Very close! Try once more.' },
      { ar: 'لَا بَأْسَ، حَاوِلْ مِنْ جَدِيدٍ.', en: 'That is okay, try again.' }
    ],
    finish: [
      { ar: 'مَا شَاءَ اللّٰهُ، أَكْمَلْتَ الْمُهِمَّةَ!', en: 'Wonderful, you finished!' },
      { ar: 'عَمَلٌ رَائِعٌ!', en: 'Amazing work!' }
    ]
  },
  guide: {
    welcome: { ar: 'أَهْلًا بِكَ! هَيَّا نَتَعَلَّمْ سُورَةً جَمِيلَةً مَعًا.', en: 'Welcome! Let us learn a beautiful surah together.' },
    path:    { ar: 'هَذِهِ رِحْلَتُكَ. أَكْمِلْ كُلَّ مَرْحَلَةٍ لِتَفْتَحَ الَّتِي بَعْدَهَا.', en: 'This is your journey. Finish each stage to open the next.' },
    s1: { ar: 'اِسْتَمِعْ إِلَى الشَّيْخِ، آيَةً بَعْدَ آيَةٍ.', en: 'Listen to the sheikh, one ayah at a time.' },
    s2: { ar: 'هَيَّا نَتَعَلَّمْ مَعَانِيَ الْكَلِمَاتِ.', en: 'Let us learn what the words mean.' },
    s3: { ar: 'هَيَّا نَفْهَمِ السُّورَةَ بِكَلِمَاتٍ بَسِيطَةٍ.', en: 'Let us understand the surah in simple words.' },
    s4: { ar: 'الْآنَ نَحْفَظُ. أَخْفِ الْكَلِمَاتِ، وَقُلِ الْآيَةَ مِنْ ذَاكِرَتِكَ.', en: 'Now we memorize. Hide the words and say the ayah from memory.' },
    s5: { ar: 'هَيَّا نَلْعَبْ لِنُثَبِّتَ الْحِفْظَ.', en: 'Let us play to make it stick.' },
    s6: { ar: 'حَانَ وَقْتُ الِاخْتِبَارِ! أَنْتَ قَادِرٌ عَلَى ذَلِكَ.', en: 'Time for the final test! You can do it.' },
    locked: { ar: 'أَكْمِلِ الْمَرْحَلَةَ السَّابِقَةَ أَوَّلًا.', en: 'Finish the stage before this one first.' },
    cert: { ar: 'مَا شَاءَ اللّٰهُ! حَصَلْتَ عَلَى الشَّارَةِ.', en: 'Wonderful! You earned your badge.' }
  }
};
