/* Pure game logic for Quran Play (no DOM). Tested in Node: see test-logic.js */
(function (root) {
  'use strict';
  var L = {};

  /* a token made only of Quran annotation marks (pause and stop signs such as the small-letter marks, the sajdah and end-of-ayah signs; code points 0x6D6-0x6ED, 0x8D3-0x8FF, 0x610-0x61A, 0x670) is a mark, not a word: it stays with the word before it (or the next one at the very start), separated by the same space, so the ayah text is unchanged and no chip is ever a lone sign. Written with code points: this file holds no Arabic script. */
  function markOnly(w) { for (var i = 0; i < w.length; i++) { var c = w.charCodeAt(i); if (!((c >= 0x6D6 && c <= 0x6ED) || (c >= 0x8D3 && c <= 0x8FF) || (c >= 0x610 && c <= 0x61A) || c === 0x670 || c === 0x640)) return false; } return w.length > 0; }
  L.splitWords = function (t) {
    var raw = String(t).trim().split(/\s+/).filter(Boolean), out = [], lead = '';
    raw.forEach(function (w) { if (markOnly(w)) { if (out.length) out[out.length - 1] += ' ' + w; else lead += (lead ? ' ' : '') + w; } else { out.push(lead ? lead + ' ' + w : w); lead = ''; } });
    if (lead) out.push(lead);
    return out;
  };

  /* first letter of a word plus any combining marks that follow it */
  L.firstLetter = function (w) {
    var c = Array.from(w), out = c[0] || '';
    for (var i = 1; i < c.length; i++) {
      if (/\p{M}/u.test(c[i])) out += c[i]; else break;
    }
    return out;
  };

  /* level 0 all shown, 1 hide every third word, 2 hide every second,
     3 first letter only, 4 all hidden. States: 'show' | 'hide' | 'letter'. */
  L.hideMask = function (n, level) {
    var s = [], i;
    for (i = 0; i < n; i++) {
      var st = 'show';
      if (level === 1) st = (i % 3 === 2) ? 'hide' : 'show';
      else if (level === 2) st = (i % 2 === 1) ? 'hide' : 'show';
      else if (level === 3) st = 'letter';
      else if (level >= 4) st = 'hide';
      s.push(st);
    }
    if (level === 1 && n > 0 && s.indexOf('hide') < 0) s[n - 1] = 'hide';
    return s;
  };

  L.range = function (n) { var a = []; for (var i = 0; i < n; i++) a.push(i); return a; };

  /* Fisher-Yates; result never equals the input order when n > 1 */
  L.shuffle = function (arr, rnd) {
    rnd = rnd || Math.random;
    var a = arr.slice(), i, j, t;
    for (i = a.length - 1; i > 0; i--) {
      j = Math.floor(rnd() * (i + 1)); t = a[i]; a[i] = a[j]; a[j] = t;
    }
    if (a.length > 1) {
      var same = true;
      for (i = 0; i < a.length; i++) if (a[i] !== arr[i]) { same = false; break; }
      if (same) a.push(a.shift());
    }
    return a;
  };

  /* n choices: the correct text plus distinct wrong ones drawn from pool */
  L.pickChoices = function (correct, pool, n, rnd) {
    rnd = rnd || Math.random;
    var wrong = [], seen = {}, i;
    seen[correct] = true;
    for (i = 0; i < pool.length; i++) {
      if (!seen[pool[i]]) { seen[pool[i]] = true; wrong.push(pool[i]); }
    }
    wrong = L.shuffle(wrong, rnd).slice(0, Math.max(0, n - 1));
    var pos = Math.floor(rnd() * (wrong.length + 1));
    var choices = wrong.slice(); choices.splice(pos, 0, correct);
    return { choices: choices, answer: pos };
  };

  /* a card (item text) fits slot k when the target item there has the same text */
  L.fits = function (items, cardIdx, slot) { return items[cardIdx] === items[slot]; };

  L.pad3 = function (n) { return ('000' + n).slice(-3); };

  if (typeof module !== 'undefined' && module.exports) module.exports = L;
  else root.QPLogic = L;
})(this);
