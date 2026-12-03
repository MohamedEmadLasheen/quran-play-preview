/* Sound effects (synthesised tones and noise claps, never recitation) and celebrations. */
(function (root) {
  'use strict';
  var FX = {}, ctx = null;

  function ac() {
    if (!ctx) {
      var C = root.AudioContext || root.webkitAudioContext;
      if (!C) return null;
      try { ctx = new C(); } catch (e) { return null; }
    }
    if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
    return ctx;
  }

  function tone(freq, start, dur, type, vol) {
    var c = ac(); if (!c) return;
    var o = c.createOscillator(), g = c.createGain(), t0 = c.currentTime + start;
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.25, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(c.destination); o.start(t0); o.stop(t0 + dur + 0.05);
  }

  function clap(start) {
    var c = ac(); if (!c) return;
    var len = Math.floor(c.sampleRate * 0.08), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'bandpass'; f.frequency.value = 1800; g.gain.value = 0.35;
    s.buffer = buf; s.connect(f); f.connect(g); g.connect(c.destination); s.start(c.currentTime + start);
  }

  FX.sfx = function (name) {
    if (name === 'ok') { tone(660, 0, 0.12); tone(880, 0.1, 0.18); }
    else if (name === 'retry') { tone(392, 0, 0.18, 'sine', 0.1); tone(330, 0.16, 0.26, 'sine', 0.08); }  /* gentle, never harsh */
    else if (name === 'pop') { tone(520, 0, 0.08, 'sine', 0.18); }
    else if (name === 'star') { tone(784, 0, 0.1); tone(988, 0.09, 0.1); tone(1319, 0.18, 0.25); }
    else if (name === 'applause') { for (var i = 0; i < 18; i++) clap(i * 0.07 + Math.random() * 0.04); }
  };

  function overlay() {
    var o = document.createElement('div'); o.className = 'fx-overlay';
    document.body.appendChild(o);
    setTimeout(function () { if (o.parentNode) o.parentNode.removeChild(o); }, 3400);
    return o;
  }

  FX.starPop = function () {
    var o = overlay(), s = document.createElement('div');
    s.className = 'fx-star'; s.textContent = '⭐'; o.appendChild(s); FX.sfx('star');
  };

  /* kind: balloons | fireworks | trophy */
  FX.celebrate = function (kind) {
    var o = overlay(), i, e;
    if (kind === 'trophy') {
      e = document.createElement('div'); e.className = 'fx-trophy'; e.textContent = '🏆'; o.appendChild(e);
    } else if (kind === 'fireworks') {
      for (i = 0; i < 40; i++) {
        e = document.createElement('div'); e.className = 'fx-spark';
        e.textContent = ['✨', '🎆', '💥'][i % 3];
        var cx = 20 + (i % 3) * 30, a = (i * 47) % 360, r = 80 + (i * 13) % 140;
        e.style.left = cx + '%'; e.style.top = (25 + (i % 2) * 25) + '%';
        e.style.setProperty('--dx', Math.round(Math.cos(a) * r) + 'px');
        e.style.setProperty('--dy', Math.round(Math.sin(a) * r) + 'px');
        e.style.animationDelay = (i % 3) * 0.25 + 's';
        o.appendChild(e);
      }
    } else {
      for (i = 0; i < 16; i++) {
        e = document.createElement('div'); e.className = 'fx-balloon'; e.textContent = '🎈';
        e.style.left = (i * 6.2) + '%'; e.style.animationDelay = (i % 5) * 0.2 + 's';
        e.style.filter = 'hue-rotate(' + (i * 40) + 'deg)'; o.appendChild(e);
      }
    }
    FX.sfx('applause');
  };

  FX.shake = function (el) {
    if (!el) return;
    el.classList.remove('fx-shake'); void el.offsetWidth; el.classList.add('fx-shake');
  };

  root.FX = FX;
})(this);
