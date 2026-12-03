/* Word cards and matching: ONE reusable, picture-capable component for any surah. Content comes from QPLex entries (the source's own word entries) or, for the mechanics demo, from
   clearly non-scriptural fixtures. Pictures are drawn with DOM calls from the specs in lexicon-visuals.js (no markup strings, nothing parsed, no external files).
   Nothing here records progress or certifies understanding. Factory: QPWordCards({ el, btn, plain, t, shuffle, sourceLine, icon }). */
(function (root) {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  root.QPWordCards = function (C) {
    var el = C.el, btn = C.btn, t = C.t, W = {};
    W.draw = function (name, alt) {
      var spec = (root.QURAN_LEX_DRAWINGS || {})[name]; if (!spec) return null;
      var s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 64 64'); s.setAttribute('class', 'lexpic'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', alt || t('pictureAlt'));
      spec.forEach(function (p) { var n = document.createElementNS(NS, p[0]); Object.keys(p[1]).forEach(function (k) { n.setAttribute(k, String(p[1][k])); }); s.appendChild(n); });
      return s;
    };
    /* a CANDIDATE picture from the Antura pictogram font: shown only in the preview, labelled unreviewed, with the attribution */
    W.glyph = function (g) {
      var fig = el('div', 'lexfig wpfig'); fig.setAttribute('lang', 'en'); fig.setAttribute('dir', 'ltr'); var sp = el('span', 'wglyph', g.ch); sp.setAttribute('role', 'img'); sp.setAttribute('aria-label', 'Candidate picture, not reviewed'); fig.appendChild(sp);
      fig.appendChild(el('p', 'note', 'Candidate picture (unreviewed). ' + g.notice)); return fig;
    };
    /* the card for one word: term, a teacher-led reveal of the source's own meaning, and a picture ONLY when a pending-review visual entry matches this exact entry */
    W.card = function (e, V, o) {
      o = o || {}; var box = el('div', 'panel wcard'), vis = C.visualFor ? C.visualFor(e, V) : null;
      var term = C.plain('div', 'ptext wterm', e.term, e.lang || 'ar'); box.appendChild(term);
      box.appendChild(el('p', 'note', t('thinkFirst')));
      var out = el('div', 'wreveal'); out.hidden = true;
      var tg = btn(t('showMeaning'), '', function () {
        out.hidden = !out.hidden; tg.textContent = t(out.hidden ? 'showMeaning' : 'hideMeaning'); tg.setAttribute('aria-expanded', String(!out.hidden));
        if (o.onReveal && !out.hidden) o.onReveal(box, e);
      }); tg.setAttribute('aria-expanded', 'false'); box.appendChild(tg);
      out.appendChild(C.plain('p', 'big wgloss', e.gloss, e.lang || 'ar'));
      if (e.sourceNote) out.appendChild(el('p', 'srcline', e.sourceNote)); else if (C.sourceLine) out.appendChild(C.sourceLine('gharib'));
      if (e.ref) out.appendChild(el('p', 'note', t('entryRef', { r: e.ref })));
      if (vis) { var pic = W.draw(vis.visual, t('pictureAlt')); if (pic) { var fig = el('div', 'lexfig'); fig.appendChild(pic); fig.appendChild(el('p', 'note', t('pictureNote'))); out.appendChild(fig); } }
      else { var gl = C.glyphFor && e.ref ? C.glyphFor(e.ref) : null; if (gl) out.appendChild(W.glyph(gl)); }
      box.appendChild(out); return box;
    };
    /* ONE target per round with a small set of answer cards. Tap = immediate, short, supportive feedback (icon + words, not colour alone); unlimited retry; an explicit Next word.
       No timer, no auto-advance, no score, nothing recorded. A teacher-led reveal is always available. cfg: { rounds:[{target,choices,teacherLed,details}], ask, mechanics, onBack(round), onDone(), doneLabel, scrollTo(el) } */
    W.rounds = function (cfg) {
      var wrap = el('div', 'wrounds'), r = 0, n = cfg.rounds.length;
      function look(node) { if (cfg.scrollTo) cfg.scrollTo(node); else if (node && node.scrollIntoView) node.scrollIntoView({ block: 'nearest' }); }
      function draw() {
        wrap.textContent = ''; var rd = cfg.rounds[r], solved = false, revealed = false;
        var dots = el('div', 'rdots'); dots.setAttribute('role', 'img'); dots.setAttribute('aria-label', t('roundWord', { a: r + 1, b: n })); for (var d = 0; d < n; d++) dots.appendChild(el('i', d < r ? 'done' : (d === r ? 'now' : ''))); var rh = el('div', 'rhead'); rh.appendChild(el('p', 'note rcount', t('roundWord', { a: r + 1, b: n }) + (rd.target.refText ? ' · ' + rd.target.refText : ''))); rh.appendChild(dots); wrap.appendChild(rh);
        var card = el('div', 'rtarget panel');
        var tm = C.plain('div', 'ptext wterm', rd.target.term, rd.target.lang || 'ar'); card.appendChild(tm);
        if (rd.target.visual) { var pic = W.draw(rd.target.visual, rd.target.alt || t('pictureAlt')); if (pic) { var fig = el('div', 'lexfig'); fig.appendChild(pic); card.appendChild(fig); } }
        else if (rd.target.glyph) card.appendChild(W.glyph(rd.target.glyph));
        wrap.appendChild(card);
        wrap.appendChild(el('p', 'big rask', rd.teacherLed ? t('teacherLedAsk') : (cfg.mechanics ? t('mechAsk', { w: rd.target.term }) : t('roundAsk'))));
        var msg = el('p', 'note rmsg'); msg.setAttribute('role', 'status'); msg.setAttribute('aria-live', 'polite');
        var nextRow = el('div', 'rnext'), nextBtn = btn(r === n - 1 ? (cfg.doneLabel || t('cont')) : t('nextWord'), 'a big', function () { if (r === n - 1) cfg.onDone(); else { r++; draw(); if (cfg.top) cfg.top(); } }); nextBtn.hidden = true; nextBtn.className += ' rnx';
        var backBtn = btn(t('backToWord'), '', function () { cfg.onBack(rd); });
        function unlock() { nextBtn.hidden = false; look(nextBtn); if (nextBtn.focus) nextBtn.focus(); }
        if (!rd.teacherLed) {
          var grid = el('div', 'ans-grid'); grid.setAttribute('role', 'radiogroup'); grid.setAttribute('aria-label', t('roundChoices'));
          var order = C.shuffle(rd.choices.map(function (_, i) { return i; })), cards = [], chosen = null, srcShown = false, byCorrect = null;
          order.forEach(function (ci, pos) {
            var ch = rd.choices[ci], b = el('button', 'ans'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', 'false');
            var num = el('span', 'ans-n', String(pos + 1)); num.setAttribute('aria-hidden', 'true'); b.appendChild(num);
            if (ch.visual) { var p2 = W.draw(ch.visual, ch.alt || t('pictureAlt')); if (p2) b.appendChild(p2); } else b.appendChild(C.plain('span', 'ans-t', ch.text, ch.lang || 'ar'));
            var mark = el('span', 'ans-mark'); mark.setAttribute('aria-hidden', 'true'); b.appendChild(mark);
            if (ch.correct) byCorrect = { b: b, mark: mark };
            b.addEventListener('click', function () {
              if (!cfg.mechanics) {   /* heuristic choices are not semantically reviewed: no automatic right/wrong. The child's pick is kept; the source's own meaning is shown on request. */
                cards.forEach(function (x) { x.b.setAttribute('aria-checked', 'false'); x.b.classList.remove('sel'); if (x.mark && !(srcShown && x.b === byCorrect.b)) x.mark.textContent = ''; });
                b.setAttribute('aria-checked', 'true'); b.classList.add('sel'); chosen = ch; mark.textContent = ''; mark.appendChild(C.icon('question')); mark.appendChild(document.createTextNode(' ' + t('ansChosen')));
                if (srcShown) { paintSource(); verdict(); } else { msg.textContent = t('roundChosen'); } look(msg); return;
              }
              if (solved) return; cards.forEach(function (x) { x.b.setAttribute('aria-checked', 'false'); x.b.classList.remove('sel'); }); b.setAttribute('aria-checked', 'true'); b.classList.add('sel');
              mark.textContent = ''; mark.appendChild(C.icon(ch.correct ? 'check' : 'close')); mark.appendChild(document.createTextNode(' ' + t(ch.correct ? 'ansRight' : 'ansNo')));
              if (ch.correct) { solved = true; b.classList.add('ok'); cards.forEach(function (x) { x.b.setAttribute('aria-disabled', 'true'); }); msg.textContent = t('roundRight'); unlock(); }
              else { b.classList.add('no'); msg.textContent = t('roundTry'); if (C.shake) C.shake(); look(msg); }
            });
            cards.push({ b: b, mark: mark }); grid.appendChild(b);
          }); wrap.appendChild(grid);
        }
        wrap.appendChild(msg);
        function paintSource() { if (!byCorrect) return; byCorrect.mark.textContent = ''; byCorrect.mark.appendChild(C.icon('check')); byCorrect.mark.appendChild(document.createTextNode(' ' + t('ansSource') + (chosen && chosen.correct ? ' \u00B7 ' + t('ansChosen') : ''))); }
        function verdict() { msg.textContent = chosen ? t(chosen.correct ? 'roundSame' : 'roundDiff') : ''; }
        var gl = el('div', 'rgloss'); gl.hidden = true; gl.appendChild(C.plain('p', 'big wgloss', rd.target.gloss || '', rd.target.lang || 'ar'));
        var srcMode = !rd.teacherLed && !cfg.mechanics, rvLabel = srcMode ? 'showSourceMeaning' : 'showMeaning';
        var rv = btn(t(rvLabel), 'rv', function () {
          gl.hidden = !gl.hidden; rv.textContent = t(gl.hidden ? rvLabel : 'hideMeaning'); rv.setAttribute('aria-expanded', String(!gl.hidden));
          if (!gl.hidden && (rd.teacherLed || srcMode)) {
            revealed = true;
            if (srcMode && byCorrect && !srcShown) { srcShown = true; byCorrect.b.classList.add('src'); paintSource(); verdict(); }
            unlock();
          }
        });
        rv.setAttribute('aria-expanded', 'false'); if (rd.target.gloss) { wrap.appendChild(rv); wrap.appendChild(gl); }
        nextRow.appendChild(nextBtn); nextRow.appendChild(backBtn); wrap.appendChild(nextRow);
        wrap.appendChild(el('p', 'note draftwarn', cfg.mechanics ? t('mechanicsNote') : t('draftWarn')));
        if (cfg.details) wrap.appendChild(cfg.details(rd));
      }
      draw(); wrap.rounds = cfg.rounds; return wrap;
    };
    return W;
  };
})(this);
