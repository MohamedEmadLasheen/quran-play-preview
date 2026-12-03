/* MEMORIZATION CHECK builder: a short, real check that gates a memorize unit (replaces the unchecked "I said it" claim). Pure logic, no DOM, no storage, no text of its own.
   It builds the check ONLY from the ayah texts it is given, using the item kinds that already exist in the app:
     next   the "next ayah" question of questions.js (same shape: prompt {labelKey 'q.next', text, audio}, choices, answer), drawn from the child's own unit;
     order  the "put the ayahs in order" game (games: train): up to four consecutive ayahs of the unit;
     orderWords  the "put the words in order" game, for a unit of a single ayah.
   Rules: a question whose prompt ayah has the same text as another ayah of the surah is NEVER used (the answer would be ambiguous: for example a refrain); an order window never holds two ayahs with the same text;
   when the unit is too small to hold three different wrong choices, they are topped up with other ayahs of the same surah (flagged fromUnitOnly: false); nothing is invented, shortened or changed. */
(function (root) {
  'use strict';
  var L = root.QPLogic || (typeof require !== 'undefined' ? require('./logic.js') : null);
  var MC = {};
  MC.WINDOW = 4;

  function count(arr, x) { var n = 0; for (var i = 0; i < arr.length; i++) if (arr[i] === x) n++; return n; }

  /* unit: { nums: [absolute ayah numbers in order] }; ayahs: texts of the whole surah (index = number - 1); rnd: random function */
  MC.build = function (unit, ayahs, rnd) {
    rnd = rnd || Math.random;
    var nums = (unit && unit.nums || []).filter(function (x) { return x >= 1 && x <= ayahs.length; }), steps = [];
    if (!nums.length) return { steps: [], reason: 'the unit has no ayahs' };
    var text = function (num) { return ayahs[num - 1]; }, uniq = function (num) { return count(ayahs, text(num)) === 1; };
    /* 1. next ayah (needs a unit of two or more ayahs and a prompt that is unique in the surah) */
    if (nums.length >= 2) {
      var cand = []; for (var j = 0; j < nums.length - 1; j++) if (uniq(nums[j]) && text(nums[j]) !== text(nums[j + 1])) cand.push(j);
      if (cand.length) {
        var jj = cand[Math.floor(rnd() * cand.length)], pn = nums[jj], an = nums[jj + 1];
        var pool = nums.filter(function (x) { return x !== pn && x !== an; }).map(text), fromUnitOnly = true;
        if (pool.filter(function (x, i) { return pool.indexOf(x) === i && x !== text(an); }).length < 3) {   /* too few different wrong choices inside the unit: top up from the same surah */
          for (var k = 1; k <= ayahs.length; k++) if (k !== pn && k !== an && nums.indexOf(k) < 0) pool.push(text(k));
          fromUnitOnly = false;
        }
        var pc = L.pickChoices(text(an), pool, 4, rnd);
        steps.push({ type: 'next', kind: 'next', ayah: pn, follower: an, prompt: { labelKey: 'q.next', text: text(pn), quran: true, audio: pn }, choices: pc.choices.map(function (t) { return { text: t, quran: true }; }), answer: pc.answer, fromUnitOnly: fromUnitOnly });
      }
    }
    /* 2. order: a window of consecutive ayahs of the unit with pairwise different texts; a single-ayah unit orders the words of its ayah */
    if (nums.length >= 2) {
      var w = Math.min(MC.WINDOW, nums.length), starts = [];
      for (var s = 0; s + w <= nums.length; s++) { var win = nums.slice(s, s + w), ok = true; for (var a = 0; a < w && ok; a++) for (var b = a + 1; b < w; b++) if (text(win[a]) === text(win[b])) { ok = false; break; } if (ok) starts.push(s); }
      if (starts.length) { var st0 = starts[Math.floor(rnd() * starts.length)]; steps.push({ type: 'order', kind: 'order', from: nums[st0], to: nums[st0 + w - 1], nums: nums.slice(st0, st0 + w) }); }
    }
    if (!steps.some(function (x) { return x.type === 'order'; })) {
      var one = nums.filter(function (x) { return L.splitWords(text(x)).length >= 2; });
      if (one.length) steps.push({ type: 'orderWords', kind: 'orderWords', ayah: one[Math.floor(rnd() * one.length)] });
    }
    return { steps: steps, reason: steps.length ? null : 'no check item can be built safely for this unit (identical or one-word ayahs): the unit is accepted after the child has seen it hidden at the required level' };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = MC; else root.QPMemCheck = MC;
})(this);
