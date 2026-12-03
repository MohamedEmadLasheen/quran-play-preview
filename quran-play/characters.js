/* Original animated characters (animals and friendly creatures, no human figures), drawn as inline SVG + CSS.
   QPChar.create(kind) -> {el, setState(state)}; states: idle, talk, happy, oops, listen.
   QPMascot.create(host) -> the persistent guide in the corner: say(), praise(), setCharacter(). */
(function (root) {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  function S(tag, attrs, kids) {
    var e = document.createElementNS(NS, tag), k;
    for (k in attrs || {}) e.setAttribute(k, attrs[k]);
    (kids || []).forEach(function (c) { e.appendChild(c); });
    return e;
  }
  var KINDS = ['owl', 'rabbit', 'turtle', 'fox'];
  var STATES = ['idle', 'talk', 'happy', 'oops', 'listen'];

  /* parts that sit behind the body, per animal */
  var BACK = {
    owl: function () { return [
      S('path', { d: 'M52 62 L66 28 L88 56 Z', 'class': 'p-dark' }), S('path', { d: 'M148 62 L134 28 L112 56 Z', 'class': 'p-dark' }),
      S('ellipse', { cx: 38, cy: 132, rx: 16, ry: 34, 'class': 'p-dark wing wing-l' }), S('ellipse', { cx: 162, cy: 132, rx: 16, ry: 34, 'class': 'p-dark wing wing-r' })]; },
    rabbit: function () { return [
      S('g', { 'class': 'ear ear-l' }, [S('ellipse', { cx: 72, cy: 44, rx: 15, ry: 44, 'class': 'p-body' }), S('ellipse', { cx: 72, cy: 48, rx: 7, ry: 32, 'class': 'p-inner' })]),
      S('g', { 'class': 'ear ear-r' }, [S('ellipse', { cx: 128, cy: 44, rx: 15, ry: 44, 'class': 'p-body' }), S('ellipse', { cx: 128, cy: 48, rx: 7, ry: 32, 'class': 'p-inner' })])]; },
    turtle: function () { return [
      S('path', { d: 'M34 118 Q100 -6 166 118 Z', 'class': 'p-dark' }),
      S('path', { d: 'M70 92 Q100 40 130 92 M100 40 L100 92 M52 110 L148 110', 'class': 'p-line', fill: 'none' })]; },
    fox: function () { return [
      S('path', { d: 'M46 78 L56 22 L92 60 Z', 'class': 'p-body' }), S('path', { d: 'M154 78 L144 22 L108 60 Z', 'class': 'p-body' }),
      S('path', { d: 'M58 66 L62 38 L80 58 Z', 'class': 'p-dark' }), S('path', { d: 'M142 66 L138 38 L120 58 Z', 'class': 'p-dark' }),
      S('path', { d: 'M150 150 Q196 140 186 96 Q170 120 150 120 Z', 'class': 'p-body tail' })]; }
  };
  /* parts drawn on top of the body but under the face */
  var FRONT = {
    owl: function () { return [S('ellipse', { cx: 100, cy: 140, rx: 38, ry: 34, 'class': 'p-belly' })]; },
    rabbit: function () { return []; },
    turtle: function () { return [S('ellipse', { cx: 100, cy: 142, rx: 40, ry: 28, 'class': 'p-belly' })]; },
    fox: function () { return [S('path', { d: 'M40 132 Q100 112 160 132 Q150 176 100 178 Q50 176 40 132 Z', 'class': 'p-belly' })]; }
  };
  /* nose / beak between the eyes and mouth */
  var NOSE = {
    owl: function () { return S('path', { d: 'M92 118 L108 118 L100 132 Z', 'class': 'p-beak' }); },
    rabbit: function () { return S('path', { d: 'M93 120 L107 120 L100 128 Z', 'class': 'p-nose' }); },
    turtle: function () { return S('circle', { cx: 100, cy: 122, r: 3, 'class': 'p-dark' }); },
    fox: function () { return S('ellipse', { cx: 100, cy: 121, rx: 8, ry: 6, 'class': 'p-nose' }); }
  };

  function build(kind) {
    var svg = S('svg', { viewBox: '0 0 200 200', 'class': 'ch ch-' + kind + ' st-idle', 'aria-hidden': 'true', focusable: 'false' });
    var g = S('g', { 'class': 'all' });
    BACK[kind]().forEach(function (n) { g.appendChild(n); });
    g.appendChild(S('ellipse', { cx: 100, cy: 128, rx: 64, ry: 58, 'class': 'p-body' }));
    FRONT[kind]().forEach(function (n) { g.appendChild(n); });
    var face = S('g', { 'class': 'face' });
    [78, 122].forEach(function (x) {
      face.appendChild(S('g', { 'class': 'eye', transform: 'translate(' + x + ' 104)' }, [
        S('circle', { r: 14, 'class': 'p-white' }), S('circle', { r: 7, cx: 0, cy: 1, 'class': 'pupil p-ink' }), S('circle', { r: 2.4, cx: 2.5, cy: -2, 'class': 'p-white' }),
        S('ellipse', { rx: 15, ry: 15, 'class': 'lid p-body' }),
        S('path', { d: 'M-11 4 Q0 -10 11 4', 'class': 'eye-happy', fill: 'none' })]));
    });
    face.appendChild(S('circle', { cx: 60, cy: 128, r: 9, 'class': 'cheek' })); face.appendChild(S('circle', { cx: 140, cy: 128, r: 9, 'class': 'cheek' }));
    face.appendChild(NOSE[kind]());
    face.appendChild(S('path', { d: 'M86 140 Q100 152 114 140', 'class': 'm-smile', fill: 'none' }));
    face.appendChild(S('ellipse', { cx: 100, cy: 144, rx: 11, ry: 8, 'class': 'm-open p-ink' }));
    face.appendChild(S('circle', { cx: 100, cy: 146, r: 5, 'class': 'm-o p-ink' }));
    g.appendChild(face); svg.appendChild(g);
    return svg;
  }

  var Char = {
    kinds: KINDS, states: STATES,
    create: function (kind) {
      if (KINDS.indexOf(kind) < 0) kind = 'owl';
      var wrap = document.createElement('div'); wrap.className = 'char'; var svg = build(kind); wrap.appendChild(svg);
      return {
        kind: kind, el: wrap, svg: svg,
        setState: function (st) {
          STATES.forEach(function (x) { svg.classList.remove('st-' + x); });
          svg.classList.add('st-' + (STATES.indexOf(st) >= 0 ? st : 'idle'));
        }
      };
    }
  };

  /* the guide docked in the bottom bar: a small character; its speech bubble takes the place of the nav buttons while it talks, so it never covers content. Never produces sound by itself. */
  var Mascot = {
    create: function (host, o) {
      o = o || {}; var box = document.createElement('div'); box.className = 'mascot';
      var bubble = document.createElement('div'); bubble.className = 'bubble'; bubble.setAttribute('role', 'status'); bubble.setAttribute('aria-live', 'polite'); bubble.hidden = true;
      box.appendChild(bubble); host.appendChild(box);
      function talking(on) { var h = o.talkHost || host; if (h.classList) h.classList.toggle('talking', !!on); }
      var ch = null, timers = [];
      function later(f, ms) { var id = setTimeout(f, ms); timers.push(id); }
      function clear() { timers.forEach(clearTimeout); timers = []; }
      var M = {
        el: box, bubble: bubble,
        setCharacter: function (kind) {
          if (ch && ch.kind === kind) return;
          var ph = o.charHost || box; if (ch) ph.removeChild(ch.el);
          ch = Char.create(kind); ph.appendChild(ch.el);
        },
        state: function (st) { if (ch) ch.setState(st); },
        /* show a line; talking animation runs while playing (ms = audio length when known, else a text-based estimate) */
        say: function (text, lang, o) {
          o = o || {}; clear();
          bubble.textContent = text; bubble.setAttribute('lang', lang); bubble.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr'); bubble.hidden = false; talking(true);
          bubble.classList.remove('pop'); void bubble.offsetWidth; bubble.classList.add('pop');
          var ms = o.ms || Math.max(1400, Math.min(4200, text.length * 80));
          M.state('talk');
          later(function () { M.state(o.after || 'idle'); }, ms);
          later(function () { bubble.hidden = true; talking(false); }, ms + (o.hold || 1800));
        },
        /* open-ended talking, used while a recording plays */
        talking: function (on, after) { M.state(on ? 'talk' : (after || 'idle')); },
        react: function (st, ms) { clear(); M.state(st); later(function () { M.state('idle'); }, ms || 1600); },
        hide: function () { bubble.hidden = true; talking(false); }
      };
      return M;
    }
  };

  root.QPChar = Char; root.QPMascot = Mascot;
})(this);
