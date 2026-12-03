/* Voice: plays recordings only. The computer voice is never used (it mispronounces Arabic).
   Files: audio/praise/<lang>-<kind>-<n>.mp3 and audio/guide/<lang>-<id>.mp3 (see VOICE-SCRIPT.md for the full list).
   A missing file means silence: the caller still shows the text and animates the character. */
(function (root) {
  'use strict';
  var V = {}, cur = null, counters = {};

  V.stop = function () { if (cur) { try { cur.pause(); } catch (e) { /* ignore */ } cur.onended = cur.onerror = null; cur = null; } };

  /* group: 'praise' | 'guide'; id: 'correct-1' or 's1'. cb: {start, end, missing}. */
  V.play = function (group, id, lang, cb) {
    cb = cb || {}; V.stop();
    var done = false;
    function missing() { if (done) return; done = true; cur = null; if (cb.missing) cb.missing(); }
    try {
      var a = new Audio('audio/' + group + '/' + lang + '-' + id + '.mp3'); cur = a;
      a.onerror = missing;
      a.onplaying = function () { if (cb.start) cb.start(); };
      a.onended = function () { if (done) return; done = true; cur = null; if (cb.end) cb.end(); };
      var p = a.play(); if (p && p.catch) p.catch(missing);
    } catch (e) { missing(); }
  };

  /* next line of a praise kind, rotating: {id, line} */
  V.next = function (kind, lines) {
    var n = counters[kind] = (counters[kind] || 0) + 1, i = (n - 1) % lines.length;
    return { id: kind + '-' + (i + 1), line: lines[i] };
  };

  root.QPVoice = V;
})(this);
