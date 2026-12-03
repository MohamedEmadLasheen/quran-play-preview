/* The game library. Every game draws its content from the same surah data through questions.js,
   so a new surah needs no new code. Games that are not hide/order live here; hide and order live in app.js. */
window.QPGames = function (C) {
  'use strict';
  var G = {}, IC = window.QPIcons, t = C.t, el = C.el, FX = C.FX, L = C.L, Q = C.Q;
  var main = { appendChild: function (x) { return C.page().appendChild(x); } };   /* always the current page */
  var timers = [], intervals = [], keyHandler = null;

  function later(fn, ms) { var id = setTimeout(fn, ms); timers.push(id); return id; }
  function every(fn, ms) { var id = setInterval(fn, ms); intervals.push(id); return id; }
  G.stop = function () {
    timers.forEach(clearTimeout); intervals.forEach(clearInterval); timers = []; intervals = [];
    if (keyHandler) { document.removeEventListener('keydown', keyHandler); keyHandler = null; }
  };

  /* ---------- skins: games that share the quiz loop but play and look different ---------- */
  var SK = {
    fish:     { kinds: ['listen'], rounds: 6, cls: 'fish', icons: ['🐟', '🐠', '🐡', '🦈'] },
    balloons: { kinds: ['next'], rounds: 6, cls: 'balloon', icons: ['🎈'] },
    plane:    { kinds: ['missing'], rounds: 6, cls: 'cloud', icons: ['☁️'], scene: { type: 'lane', marker: '✈️', goal: '🏁', pad: '·' } },
    fruit:    { kinds: ['num', 'missing'], rounds: 8, cls: 'fruit', icons: ['🍉', '🍊', '🍎', '🍋'] },
    ladder:   { kinds: ['next', 'missing'], rounds: 8, cls: '', scene: { type: 'ladder', marker: '🐱', goal: '⭐' } },
    race:     { kinds: ['num'], rounds: 8, cls: '', scene: { type: 'lane', marker: '🏎️', goal: '🏁', pad: '·', rival: '🚙' }, rival: true },
    frog:     { kinds: ['missing', 'next'], rounds: 7, cls: 'lily', icons: ['🪷'], scene: { type: 'lane', marker: '🐸', goal: '🏝️', pad: '🪷' } },
    rocket:   { kinds: ['listen', 'missing'], rounds: 8, cls: '', scene: { type: 'gauge', marker: '🚀' } },
    monster:  { kinds: ['wordMeaning', 'missing'], rounds: 7, cls: 'food', icons: ['🍔', '🍕', '🍩', '🍪'], scene: { type: 'monster' } },
    cannon:   { kinds: ['next', 'listen'], rounds: 6, cls: '', scene: { type: 'bricks', icon: '🧱', marker: '🏰' } },
    treasure: { kinds: ['next', 'num'], rounds: 7, cls: '', scene: { type: 'lane', marker: '🧭', goal: '💰', pad: '👣' } },
    football: { kinds: ['listen', 'num'], rounds: 5, cls: 'ball', icons: ['⚽'], scene: { type: 'goals' }, oneTry: true },
    tower:    { kinds: ['missing', 'next'], rounds: 8, cls: '', scene: { type: 'stack', icon: '🧱' } },
    tree:     { kinds: ['wordMeaning', 'missing', 'next'], rounds: 8, cls: '', scene: { type: 'stage', stages: ['🌱', '🌿', '🪴', '🌳', '🍎'] } },
    hearts:   { kinds: ['next', 'missing', 'num'], rounds: 8, cls: '', hearts: true },
    tf:       { kinds: ['tf'], rounds: 8, cls: 'tf' },
    listenpick: { kinds: ['listen'], rounds: 6, cls: 'bubble', icons: ['🐟', '🎈', '🐠', '🐡'] },
    pickmeaning: { kinds: ['wordMeaning', 'meaningWord'], rounds: 8, cls: 'bubble', icons: ['📖'], need: 'gloss' },
    picture:  { kinds: ['picture'], rounds: 6, cls: 'bubble', icons: ['🖼️'], need: 'picture' },
    lifelines: { kinds: ['next', 'missing', 'listen', 'num'], rounds: 8, cls: '', lifelines: true }
  };
  var SPECIAL = ['wheel', 'sixty', 'whack', 'maze', 'memory', 'matchmeaning'];
  /* menu order; 'train', 'hide' and 'order' are launched by app.js */
  G.ids = ['hide', 'train', 'order', 'fish', 'balloons', 'wheel', 'memory', 'sixty', 'ladder', 'tf', 'race', 'hearts', 'plane', 'maze',
    'whack', 'fruit', 'lifelines', 'frog', 'rocket', 'monster', 'cannon', 'treasure', 'football', 'tower', 'tree',
    'pickmeaning', 'matchmeaning', 'picture', 'listenpick'];
  G.icon = { hide: '🧠', train: '🚂', order: '🧩', fish: '🎣', balloons: '🎈', wheel: '🎡', memory: '🃏',
    sixty: '⏱️', ladder: '🪜', tf: '✅', race: '🏎️', hearts: '❤️', plane: '✈️', maze: '👻',
    whack: '🔨', fruit: '🍉', lifelines: '📞', frog: '🐸', rocket: '🚀', monster: '👾', cannon: '🏰',
    treasure: '🗺️', football: '⚽', tower: '🧱', tree: '🌳', pickmeaning: '📖', matchmeaning: '🔗',
    picture: '🖼️', listenpick: '👂' };

  /* is a game playable with the data loaded? */
  G.status = function (sn, id) {
    var s = C.surah(sn), lang = C.lang();
    /* a game that cannot run with the data loaded is hidden from the menu, never shown half-built */
    if (id === 'pickmeaning' || id === 'matchmeaning') return Q.glossOf(s) ? '' : 'hide';
    if (id === 'picture') return Q.available(s, lang).indexOf('picture') >= 0 ? '' : 'hide';
    return '';
  };

  G.play = function (sn, id) {
    if (C.active) C.active(sn);
    G.stop();
    if (SK[id]) return quiz(sn, id);
    if (id === 'sixty') return sixty(sn);
    if (id === 'wheel') return wheel(sn);
    if (id === 'whack') return whack(sn);
    if (id === 'maze') return maze(sn);
    if (id === 'memory') return memory(sn);
    if (id === 'matchmeaning') return matchMeaning(sn);
  };

  /* ---------- shared pieces ---------- */
  function header(sn, id, extra) {
    C.clear();
    C.focusHead(sn, 4, function () { G.stop(); C.back(sn); }, t('game_' + id));
    if (extra) { var h = el('div', 'ghead'); h.appendChild(extra); main.appendChild(h); }
  }

  function renderQ(sn, q, host, o) {
    var p = el('div', 'qprompt');
    p.appendChild(el('h2', '', t(q.prompt.labelKey, { n: q.prompt.num })));
    if (q.prompt.picture) p.appendChild(el('div', 'bigpic', q.prompt.picture));
    if (q.prompt.text) p.appendChild(C.qtext('div', 'ptext', q.prompt.text, q.prompt.quran));
    if (q.prompt.audio && !o.noAudio) p.appendChild(C.btn('🔊 ' + t('hear'), 'a', function () { C.playAyah(sn, q.prompt.audio); }));
    host.appendChild(p);
    var box = el('div', 'choices ' + (o.cls || '')), btns = [];
    q.choices.forEach(function (ch, k) {
      var b = el('button', 'choice ' + (o.cls || '')); b.type = 'button';
      var ic = o.icons && o.icons[k % o.icons.length];
      if (ic) b.appendChild(el('span', 'em', ic));
      b.appendChild(ch.key ? el('span', '', t(ch.key)) : C.qtext('span', '', ch.text, ch.quran));
      b.addEventListener('click', function () { o.onPick(k, b); });
      box.appendChild(b); btns.push(b);
    });
    host.appendChild(box);
    return { btns: btns, box: box };
  }

  function endScreen(sn, id, win, lines, again) {
    G.stop(); C.clear();
    var box = el('div', 'endbox');
    box.appendChild(el('h1', '', win ? t('win') : t('gentleEnd')));
    (lines || []).forEach(function (x) { box.appendChild(el('p', 'big', x)); });
    var row = el('div', 'row');
    row.appendChild(C.btn(t('retry'), 'a', again));
    row.appendChild(C.btn(t('back'), '', function () { C.back(sn); }));
    box.appendChild(row); main.appendChild(box);
    if (win) C.finish(sn, id);
  }

  /* ---------- scenes ---------- */
  function drawScene(host, S, sk) {
    host.textContent = '';
    var sc = sk.scene, n = sk.rounds, i, e;
    if (sk.hearts) { host.appendChild(el('div', 'hearts', new Array(Math.max(0, S.hearts) + 1).join('❤️') || '🖤')); }
    if (!sc) return;
    if (sc.type === 'lane') {
      [['marker', S.prog], ['rival', S.rival]].forEach(function (lane) {
        if (lane[0] === 'rival' && !sc.rival) return;
        var row = el('div', 'lane');
        for (i = 0; i <= n; i++) {
          row.appendChild(el('span', 'cell', i === lane[1] ? sc[lane[0]] : (i === n ? sc.goal : sc.pad)));
        }
        host.appendChild(row);
      });
    } else if (sc.type === 'ladder') {
      e = el('div', 'ladder');
      for (i = n; i >= 0; i--) e.appendChild(el('div', 'rung', i === S.prog ? sc.marker : (i === n ? sc.goal : '')));
      host.appendChild(e);
    } else if (sc.type === 'gauge') {
      e = el('div', 'gauge'); var f = el('div', 'fill'); f.style.width = Math.round(S.prog / n * 100) + '%'; e.appendChild(f);
      host.appendChild(e); host.appendChild(el('div', 'big', sc.marker + ' ' + Math.round(S.prog / n * 100) + '%' + (S.prog >= n ? ' 🔥' : '')));
    } else if (sc.type === 'stack') {
      e = el('div', 'stack'); for (i = 0; i < n; i++) e.appendChild(el('span', i < S.prog ? 'blk' : 'blk ghost', sc.icon)); host.appendChild(e);
    } else if (sc.type === 'stage') {
      var idx = Math.min(sc.stages.length - 1, Math.floor(S.prog / n * (sc.stages.length - 1) + 0.0001));
      host.appendChild(el('div', 'bigem', sc.stages[idx])); host.appendChild(el('div', 'big', new Array(S.prog + 1).join('💧')));
    } else if (sc.type === 'bricks') {
      e = el('div', 'bricks'); for (i = 0; i < n - S.prog; i++) e.appendChild(el('span', 'blk', sc.icon));
      host.appendChild(el('div', 'bigem', S.prog >= n ? '💥' : sc.marker)); host.appendChild(e);
    } else if (sc.type === 'monster') {
      e = el('div', 'bigem', S.prog >= n ? '😋' : '👾'); e.style.fontSize = (4 + S.prog * 0.5) + 'rem'; host.appendChild(e);
    } else if (sc.type === 'goals') {
      host.appendChild(el('div', 'big', '🥅 ' + t('goals', { a: S.goals }) + '  ' + S.shots.join(' ')));
    }
  }

  /* ---------- the generic quiz loop ---------- */
  function quiz(sn, id) {
    var sk = SK[id], s = C.surah(sn), S = { i: 0, right: 0, wrong: 0, prog: 0, rival: 0, hearts: 3, goals: 0, shots: [], used: {} };
    var count = sk.rounds + (sk.lifelines ? 2 : 0);
    var qs = Q.make(s, sk.kinds, count, { lang: C.lang() });
    var locked = false;

    function ask() {
      if (S.i >= qs.length) return finish(true);
      header(sn, id);
      var sh = el('div', 'scene'); main.appendChild(sh); drawScene(sh, S, sk);
      main.appendChild(C.pips(Math.min(S.i + 1, sk.rounds), sk.rounds));
      var q = qs[S.i], host = el('div', 'qhost'); main.appendChild(host); locked = false;
      var r = renderQ(sn, q, host, { cls: sk.cls, icons: sk.icons, onPick: pick });
      if (sk.lifelines) lifelines(host, q, r);
      if (q.kind === 'listen') later(function () { C.playAyah(sn, q.prompt.audio); }, 300);

      function pick(k, b) {
        if (locked) return;
        if (k === q.answer) {
          locked = true; b.classList.add('good'); C.reward(true, sn);
          S.right++; S.prog++; if (sk.oneTry) { S.goals++; S.shots.push('⚽'); }
          drawScene(sh, S, sk);
          if (S.prog >= sk.rounds) later(function () { finish(true); }, 1100);
          else { S.i++; later(ask, 1500); }
        } else {
          C.reward(false); FX.shake(b); b.classList.add('bad'); b.disabled = true; S.wrong++;
          if (sk.oneTry) {
            locked = true; S.shots.push('🧤'); S.prog++; drawScene(sh, S, sk);
            host.appendChild(el('p', 'big', t('saved')));
            if (S.prog >= sk.rounds) later(function () { finish(true); }, 1300); else { S.i++; later(ask, 1600); }
          } else if (sk.rival) {
            S.rival++; drawScene(sh, S, sk); if (S.rival >= sk.rounds) { locked = true; later(function () { finish(false); }, 900); }
          } else if (sk.hearts) {
            S.hearts--; drawScene(sh, S, sk); if (S.hearts <= 0) { locked = true; later(function () { finish(false); }, 900); }
          }
        }
      }

      function lifelines(h, q2, r2) {
        var row = el('div', 'row');
        var b50 = C.btn(t('fifty'), 'b', function () {
          var hidden = 0; r2.btns.forEach(function (b, k) { if (k !== q2.answer && hidden < 2) { b.style.visibility = 'hidden'; hidden++; } });
          S.used.fifty = true; b50.disabled = true;
        });
        var bh = C.btn('💡 ' + t('hint'), 'd', function () {
          if (q2.prompt.audio) C.playAyah(sn, q2.prompt.audio);
          var c = q2.choices[q2.answer]; var txt = c.text ? L.splitWords(c.text)[0] : '';
          if (txt) h.appendChild(C.qtext('p', 'big', txt + ' …', c.quran));
          S.used.hint = true; bh.disabled = true;
        });
        var bs = C.btn(t('skip'), '', function () { S.used.skip = true; S.i++; ask(); });
        if (S.used.fifty) b50.disabled = true; if (S.used.hint) bh.disabled = true; if (S.used.skip) bs.disabled = true;
        row.appendChild(b50); row.appendChild(bh); row.appendChild(bs); h.appendChild(row);
      }
    }
    function finish(win) {
      var lines = [t('correct', { a: S.right })];
      if (sk.oneTry) lines.push(t('goals', { a: S.goals }));
      endScreen(sn, id, win, lines, function () { quiz(sn, id); });
    }
    ask();
  }

  /* ---------- 60-second challenge ---------- */
  function sixty(sn) {
    var s = C.surah(sn), S = { t: 60, right: 0, wrong: 0 }, clock = el('span', 'btn stat', '60');
    header(sn, 'sixty', clock);
    var host = el('div', 'qhost'); main.appendChild(host);
    var score = el('p', 'big', t('correct', { a: 0 })); main.appendChild(score);
    var kinds = ['next', 'missing', 'num', 'tf', 'wordMeaning', 'meaningWord'];
    function ask() {
      host.textContent = '';
      var q = Q.make(s, kinds, 1, { lang: C.lang() })[0];
      renderQ(sn, q, host, { noAudio: true, cls: q.kind === 'tf' ? 'tf' : 'bubble', icons: ['⭐'], onPick: function (k, b) {
        if (k === q.answer) { S.right++; C.reward(true, sn, true); } else { S.wrong++; C.reward(false, sn, true); FX.shake(b); }
        score.textContent = t('correct', { a: S.right }); ask();
      } });
    }
    every(function () {
      S.t--; clock.textContent = String(S.t);
      if (S.t <= 0) endScreen(sn, 'sixty', true, [t('correct', { a: S.right })], function () { sixty(sn); });
    }, 1000);
    ask();
  }

  /* ---------- spinning wheel ---------- */
  function wheel(sn) {
    var s = C.surah(sn), S = { i: 0, right: 0, rot: 0 }, rounds = 6;
    var kinds = ['listen', 'next', 'missing', 'num', 'tf', Q.glossOf(s, C.lang()) ? 'wordMeaning' : 'missing'];
    var em = { listen: 'speaker', next: 'arrow', missing: 'question', num: 'hash', tf: 'check', wordMeaning: 'book' };
    var emo = { listen: '🔊', next: '➡️', missing: '❓', num: '🔢', tf: '✅', wordMeaning: '📖' };
    function turn() {
      if (S.i >= rounds) return endScreen(sn, 'wheel', true, [t('correct', { a: S.right })], function () { wheel(sn); });
      header(sn, 'wheel');
      main.appendChild(C.pips(S.i + 1, rounds));
      var w = el('div', 'wheel'), disc = el('div', 'disc');
      kinds.forEach(function (k, i) {
        var lab = el('span', 'seg'); lab.appendChild(IC.el(em[k])); lab.style.transform = 'rotate(' + (i * 60 + 30) + 'deg) translateY(calc(var(--wd) * -0.31))'; disc.appendChild(lab);
      });
      w.appendChild(disc); w.appendChild(el('div', 'pointer')); main.appendChild(w);
      var spin = C.btn(t('spin'), 'big a', function () {
        spin.disabled = true; spin.textContent = t('spinning');
        S.rot += 720 + Math.floor(Math.random() * 360); disc.style.transform = 'rotate(' + S.rot + 'deg)';
        FX.sfx('pop');
        later(function () {
          var seg = Math.floor(((360 - (S.rot % 360)) % 360) / 60), kind = kinds[seg];
          ask(kind);
        }, 2200);
      });
      main.appendChild(spin);
    }
    function ask(kind) {
      header(sn, 'wheel');
      var q = Q.make(s, [kind], 1, { lang: C.lang() })[0], host = el('div', 'qhost'); main.appendChild(host);
      renderQ(sn, q, host, { cls: kind === 'tf' ? 'tf' : 'bubble', icons: [emo[kind]], onPick: function (k, b) {
        if (k === q.answer) { C.reward(true, sn); S.right++; S.i++; b.classList.add('good'); later(turn, 1500); }
        else { C.reward(false); FX.shake(b); b.disabled = true; }
      } });
      if (q.kind === 'listen') later(function () { C.playAyah(sn, q.prompt.audio); }, 300);
    }
    turn();
  }

  /* ---------- whack-a-mole ---------- */
  function whack(sn) {
    var s = C.surah(sn), S = { i: 0, right: 0 }, rounds = 6;
    var qs = Q.make(s, ['missing', 'num', 'wordMeaning'], rounds, { lang: C.lang() });
    function round() {
      if (S.i >= rounds) return endScreen(sn, 'whack', true, [t('correct', { a: S.right })], function () { whack(sn); });
      G.stop(); header(sn, 'whack');
      var q = qs[S.i]; main.appendChild(el('h2', '', t(q.prompt.labelKey, { n: q.prompt.num })));
      if (q.prompt.text) main.appendChild(C.qtext('div', 'ptext', q.prompt.text, q.prompt.quran));
      var grid = el('div', 'holes'), holes = [], i;
      for (i = 0; i < 6; i++) { var h = el('button', 'hole'); h.type = 'button'; grid.appendChild(h); holes.push(h); }
      main.appendChild(grid);
      var locked = false;
      function pop() {
        holes.forEach(function (h) { h.textContent = ''; h.onclick = null; h.classList.remove('up'); });
        var slots = L.shuffle(L.range(6)).slice(0, q.choices.length);
        q.choices.forEach(function (ch, k) {
          var h = holes[slots[k]]; h.classList.add('up'); h.appendChild(el('span', 'em', '🐹'));
          h.appendChild(ch.key ? el('span', '', t(ch.key)) : C.qtext('span', '', ch.text, ch.quran));
          h.onclick = function () {
            if (locked) return;
            if (k === q.answer) { locked = true; h.classList.add('good'); C.reward(true, sn); S.right++; S.i++; later(round, 1400); }
            else { C.reward(false); FX.shake(h); }
          };
        });
      }
      pop(); every(function () { if (!locked) pop(); }, 2600);
    }
    round();
  }

  /* ---------- maze chase ---------- */
  function maze(sn) {
    var s = C.surah(sn), N = 5, WALL = { '1,1': 1, '1,3': 1, '3,1': 1, '3,3': 1 };
    var S = { r: 0, c: 0, gr: 4, gc: 4, moves: 0, right: 0, goal: 5 }, q, at = {};
    function newQ() {
      q = Q.make(s, ['missing', 'num', 'wordMeaning', 'meaningWord'], 1, { lang: C.lang() })[0];
      var free = []; for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) { var k = r + ',' + c; if (!WALL[k] && k !== '0,0' && k !== '4,4') free.push(k); }
      at = {}; L.shuffle(free).slice(0, q.choices.length).forEach(function (k, i) { at[k] = i; });
    }
    function draw() {
      header(sn, 'maze');
      main.appendChild(el('p', 'note', t('mazeHelp')));
      main.appendChild(el('h2', '', t(q.prompt.labelKey, { n: q.prompt.num })));
      if (q.prompt.text) main.appendChild(C.qtext('div', 'ptext', q.prompt.text, q.prompt.quran));
      main.appendChild(el('p', 'big', '⭐ ' + S.right + ' / ' + S.goal));
      var grid = el('div', 'mazegrid');
      for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) (function (r, c) {
        var k = r + ',' + c, b = el('button', 'mcell' + (WALL[k] ? ' wall' : '')); b.type = 'button';
        if (S.r === r && S.c === c) b.appendChild(el('span', 'em', '🐱'));
        else if (S.gr === r && S.gc === c) b.appendChild(el('span', 'em', '👻'));
        else if (WALL[k]) b.textContent = '▓';
        else if (at[k] !== undefined) { var ch = q.choices[at[k]]; b.appendChild(ch.key ? el('span', '', t(ch.key)) : C.qtext('span', 'ans', ch.text, ch.quran)); }
        b.addEventListener('click', function () { if (Math.abs(r - S.r) + Math.abs(c - S.c) === 1) move(r - S.r, c - S.c); });
        grid.appendChild(b);
      })(r, c);
      main.appendChild(grid);
      var pad = el('div', 'dpad');
      [['▲', -1, 0], ['◀', 0, -1], ['▶', 0, 1], ['▼', 1, 0]].forEach(function (d) { pad.appendChild(C.btn(d[0], '', function () { move(d[1], d[2]); })); });
      main.appendChild(pad);
    }
    function move(dr, dc) {
      var r = S.r + dr, c = S.c + dc, k = r + ',' + c;
      if (r < 0 || c < 0 || r >= N || c >= N || WALL[k]) return;
      S.r = r; S.c = c; S.moves++;
      if (at[k] !== undefined) {
        if (at[k] === q.answer) {
          C.reward(true, sn); S.right++;
          if (S.right >= S.goal) return endScreen(sn, 'maze', true, [t('correct', { a: S.right })], function () { maze(sn); });
          newQ(); S.r = 0; S.c = 0; S.gr = 4; S.gc = 4;
        } else { C.reward(false); delete at[k]; }
      }
      if (S.moves % 2 === 0) {            /* the ghost steps toward the cat */
        var dr2 = S.r - S.gr, dc2 = S.c - S.gc, tries = Math.abs(dr2) >= Math.abs(dc2)
          ? [[Math.sign(dr2), 0], [0, Math.sign(dc2)]] : [[0, Math.sign(dc2)], [Math.sign(dr2), 0]];
        for (var i = 0; i < 2; i++) {
          var nr = S.gr + tries[i][0], nc = S.gc + tries[i][1];
          if ((tries[i][0] || tries[i][1]) && !WALL[nr + ',' + nc]) { S.gr = nr; S.gc = nc; break; }
        }
      }
      if (S.gr === S.r && S.gc === S.c) { S.r = 0; S.c = 0; S.gr = 4; S.gc = 4; FX.sfx('retry'); }
      draw();
    }
    keyHandler = function (e) {
      var m = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
      if (m) { if (e.preventDefault) e.preventDefault(); move(m[0], m[1]); }
    };
    document.addEventListener('keydown', keyHandler);
    newQ(); draw();
  }

  /* ---------- memory match ---------- */
  function memory(sn) {
    var s = C.surah(sn), pairs = Q.pairs(s, C.lang(), 6), cards = [], open = [], matched = 0, lock = false;
    header(sn, 'memory');
    main.appendChild(el('p', 'note', t('memHelp')));
    pairs.forEach(function (p, i) { cards.push({ pair: i, txt: p.a, quran: p.aq }); cards.push({ pair: i, txt: p.b, quran: p.bq }); });
    cards = L.shuffle(cards);
    var grid = el('div', 'memgrid');
    cards.forEach(function (c) {
      var b = el('button', 'btn card'); b.type = 'button'; b.textContent = '❓'; c.b = b;
      b.addEventListener('click', function () {
        if (lock || c.face || c.done) return;
        c.face = true; b.textContent = ''; b.appendChild(C.qtext('span', '', c.txt, c.quran)); FX.sfx('pop'); open.push(c);
        if (open.length === 2) {
          lock = true;
          if (open[0].pair === open[1].pair) {
            open.forEach(function (x) { x.done = true; x.b.classList.add('ok'); });
            C.reward(true, sn); matched++; open = []; lock = false;
            if (matched === pairs.length) later(function () { endScreen(sn, 'memory', true, [], function () { memory(sn); }); }, 900);
          } else {
            later(function () { open.forEach(function (x) { x.face = false; x.b.textContent = '❓'; }); open = []; lock = false; }, 1100);
          }
        }
      });
      grid.appendChild(b);
    });
    main.appendChild(grid);
  }

  /* ---------- match word to meaning ---------- */
  function matchMeaning(sn) {
    var s = C.surah(sn), pairs = Q.pairs(s, C.lang(), 5), sel = -1, done = 0;
    header(sn, 'matchmeaning');
    main.appendChild(el('p', 'note', t('matchHelp')));
    var cols = el('div', 'match'), left = el('div', 'col'), right = el('div', 'col'), lb = [], rb = [];
    L.shuffle(L.range(pairs.length)).forEach(function (i) {
      var b = el('button', 'choice bubble'); b.type = 'button'; b.appendChild(C.qtext('span', '', pairs[i].a, pairs[i].aq));
      b.addEventListener('click', function () { if (b.disabled) return; sel = i; lb.forEach(function (x) { x.classList.toggle('sel', x === b); }); FX.sfx('pop'); });
      lb.push(b); left.appendChild(b);
    });
    L.shuffle(L.range(pairs.length)).forEach(function (i) {
      var b = el('button', 'choice bubble'); b.type = 'button'; b.appendChild(C.qtext('span', '', pairs[i].b, pairs[i].bq));
      b.addEventListener('click', function () {
        if (sel < 0 || b.disabled) return;
        if (sel === i) {
          b.disabled = true; b.classList.add('good'); lb.forEach(function (x) { if (x.classList.contains('sel')) { x.disabled = true; x.classList.add('good'); x.classList.remove('sel'); } });
          sel = -1; C.reward(true, sn); done++;
          if (done === pairs.length) later(function () { endScreen(sn, 'matchmeaning', true, [], function () { matchMeaning(sn); }); }, 900);
        } else { C.reward(false); FX.shake(b); }
      });
      rb.push(b); right.appendChild(b);
    });
    cols.appendChild(left); cols.appendChild(right); main.appendChild(cols);
  }

  return G;
};
