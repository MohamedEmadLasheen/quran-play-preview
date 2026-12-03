/* Quran Play: bilingual shell, six-stage path per surah, guide characters, praise, progress, certificate.
   Games live in games.js; questions in questions.js; rules for enrichment data in enrich.js.
   Data: data/quran-data.js (fetch_quran.py) and optional data/enrichment.js. No computer voice is ever used. */
(function () {
  'use strict';
  var L = window.QPLogic, FX = window.FX, Q = window.QPQuestions, V = window.QPVoice, IC = window.QPIcons, E = window.QPEnrich;
  var REAL = !!(window.QURAN_DATA && window.QURAN_DATA.surahs);
  var DATA = REAL ? window.QURAN_DATA : window.QURAN_DEMO;
  var main = document.getElementById('main');
  var lastGuide = null, activeSn = null, activeK = -1, toastEl = document.getElementById('toast'), toastTimer = null, current = null, Games = null, curPage = null, mascot = null;
  var params = {};
  try { (location.search || '').replace(/^\?/, '').split('&').forEach(function (kv) { if (kv) { var p = kv.split('='); params[p[0]] = decodeURIComponent(p[1] || ''); } }); } catch (e) { /* ignore */ }
  var PREVIEW = params.preview === '1';
  if (params.theme === 'light' || params.theme === 'dark') document.documentElement.setAttribute('data-theme', params.theme);   /* preview only: show a theme without saving it */

  /* ---------- storage (best effort; preview never writes) ---------- */
  var KEY = 'quranplay.v3';
  var store = { stars: {}, celeb: 'balloons', lang: 'en', path: {} };
  try {
    var raw = !PREVIEW && localStorage.getItem(KEY);
    if (raw) { var o = JSON.parse(raw); if (o && o.stars) { store = o; store.path = store.path || {}; store.lang = store.lang || 'en'; } }
  } catch (e) { /* storage unavailable: progress lasts for this visit only */ }
  function save() { if (PREVIEW) return; try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* ignore */ } }
  function starsOf(sn) { return store.stars[sn] || 0; }
  function total() { var n = 0, k; for (k in store.stars) n += store.stars[k]; return n; }
  function addStar(sn, n) { store.stars[sn] = starsOf(sn) + (n || 1); save(); refreshTotal(); }
  function refreshTotal() { document.getElementById('total').textContent = String(total()); if (typeof renderSide === 'function') renderSide(); }
  function P(sn) {
    var p = store.path[sn];
    if (!p) p = store.path[sn] = { done: [0, 0, 0, 0, 0, 0], heard: {}, mem: {}, played: {}, unlocked: 0 };
    return p;
  }
  function doneCount(sn) { return P(sn).done.reduce(function (a, b) { return a + (b ? 1 : 0); }, 0); }

  /* ---------- enrichment: word explanations, lessons, revelation, virtue ---------- */
  var ENR = (window.QURAN_ENRICH && window.QURAN_ENRICH.surahs) || {}, clean = {};
  Object.keys(DATA.surahs).forEach(function (sn) {
    var s = DATA.surahs[sn], words = s.words || s.ayahs.map(function (a) { return L.splitWords(a); });
    var c = clean[sn] = E.clean(ENR[sn], words);
    if (c.wordExp) { s.wordExp = c.wordExp.exp; DATA.sources = DATA.sources || {}; DATA.sources.wordExp = c.wordExp.source; }
  });

  /* ---------- language ---------- */
  var LANG = (params.lang === 'ar' || params.lang === 'en') ? params.lang : (store.lang === 'ar' ? 'ar' : 'en');
  function t(key, p) {
    var d = (LANG === 'ar' ? window.QP_AR : window.QP_EN) || {}, v = d[key];
    if (v === undefined) v = (window.QP_EN || {})[key];
    if (v === undefined) return key;
    if (typeof v !== 'string') return v;
    if (p) v = v.replace(/\{(\w+)\}/g, function (m, k) { return p[k] !== undefined ? p[k] : m; });
    return v;
  }
  function brandName() { return (LANG === 'ar' ? (window.QP_AR || {}).brandName : null) || (window.QP_EN || {}).brandName || 'Jawwid'; }
  function applyLang() {
    document.documentElement.lang = LANG; document.documentElement.dir = LANG === 'ar' ? 'rtl' : 'ltr';
    document.getElementById('demoBanner').textContent = t('demoBanner');
    document.title = t('appTitle');
    document.getElementById('langEn').setAttribute('aria-pressed', String(LANG === 'en')); document.getElementById('langAr').setAttribute('aria-pressed', String(LANG === 'ar'));
    if (window.QP_AR && window.QP_AR.langName) document.getElementById('langAr').textContent = window.QP_AR.langName;
    markTheme(); var gt = document.getElementById('teacherToggleTx'); if (gt) gt.textContent = t('teacherToggle'); var gg = document.getElementById('dockGuideTx'); if (gg) gg.textContent = t('navGuide');
    [['dockHomeTx', 'navHome'], ['dockProgTx', 'navProgress'], ['dockFunTx', 'navFun']].forEach(function (d) { document.getElementById(d[0]).textContent = t(d[1]); });
    document.getElementById('celeb').setAttribute('aria-label', t('celebrateLabel'));
    var lt = document.getElementById('logoTile'); if (lt.firstChild && lt.firstChild.tagName === 'SPAN') lt.firstChild.textContent = brandName();
  }
  function setLang(l) { LANG = l; store.lang = l; save(); applyLang(); if (current) current(); renderSide(); }

  /* ---------- helpers ---------- */
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function btn(label, cls, fn) { var b = el('button', 'btn ' + (cls || ''), label); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; }
  function icon(name) { return IC.el(name); }
  function iconBtn(name, label, fn, flip) {
    var b = el('button', 'icon-btn'); b.type = 'button'; b.setAttribute('aria-label', label); var i = icon(name); if (flip) i.setAttribute('class', 'ic flip'); b.appendChild(i);
    b.addEventListener('click', fn); return b;
  }
  function backBtn(fn) { return iconBtn('back', t('back'), fn, true); }
  /* Tag every card box that shows Arabic: cards holding a whole ayah stack one per row (.ayahs); single-word cards wrap in a row (.wordchips). Runs after any screen renders (games, checks, drafts). */
  function tidyChoices(root) {
    var boxes = (root || document).querySelectorAll ? (root || document).querySelectorAll('.choices:not(.gl-words):not(.ayahs):not(.wordchips)') : [];
    Array.prototype.forEach.call(boxes, function (box) {
      var q = box.querySelectorAll('.quran'); if (!q.length) return; var multi = false;
      Array.prototype.forEach.call(q, function (e) { if (/\S\s+\S/.test((e.textContent || '').trim())) multi = true; });
      box.classList.add(multi ? 'ayahs' : 'wordchips');
    });
  }
  try { if (typeof MutationObserver !== 'undefined' && main) new MutationObserver(function () { tidyChoices(main); }).observe(main, { childList: true, subtree: true }); } catch (e) { /* the classes are only a layout aid */ }
  function clear() { while (main.firstChild) main.removeChild(main.firstChild); curPage = el('div', 'page'); main.appendChild(curPage); onList = (activeSn === null || activeSn === undefined); var cr = onList ? null : creditsFor(activeSn); if (cr) main.appendChild(cr); }   /* the credits of the open surah sit under every screen that shows its text */
  function add(x) { return curPage.appendChild(x); }
  function head(title, sub, backFn) {
    var h = el('div', 'page-head'); if (backFn) h.appendChild(backBtn(backFn)); h.appendChild(el('h1', '', title));
    var te = teacherEntry(); if (te) { te.classList.add('in-head'); h.appendChild(te); }
    if (sub) h.appendChild(el('p', 'sub', sub)); add(h); return h;
  }
  function qtext(tag, cls, text, isQuran) {
    var e = el(tag, cls, text);
    if (isQuran && REAL) { e.setAttribute('dir', 'rtl'); e.setAttribute('lang', 'ar'); e.classList.add('quran'); if (e.style && e.style.setProperty) { e.style.setProperty('overflow-wrap', 'normal', 'important'); e.style.setProperty('word-break', 'keep-all', 'important'); e.style.setProperty('hyphens', 'none'); } }   /* inline, so a stale cached stylesheet can never split an Arabic word */
    return e;
  }
  function chipWord(tag, cls, text, isQuran) { var e = qtext(tag, cls, text, isQuran); if (e.style && e.style.setProperty) e.style.setProperty('white-space', 'nowrap', 'important'); return e; }   /* a word chip: one line, always */
  function sizeToWord(b) { if (b.style && b.style.setProperty) { b.style.setProperty('min-width', 'max-content', 'important'); b.style.setProperty('white-space', 'nowrap', 'important'); } return b; }
  function plain(tag, cls, text, lang) { var e = el(tag, cls, text); e.setAttribute('lang', lang); e.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr'); return e; }
  function toast(msg) { toastEl.textContent = msg; toastEl.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(function () { toastEl.classList.remove('on'); }, 2800); }
  function surahNums() { return Object.keys(DATA.surahs).map(Number).sort(function (a, b) { return b - a; }); }
  function surah(sn) { return DATA.surahs[sn]; }
  function sname(sn) { var s = DATA.surahs[sn]; return LANG === 'ar' && REAL && s.name_ar ? s.name_ar : (s.name_en || s.name_ar); }
  function title(sn) { return sname(sn) + ' (' + sn + ')'; }
  function celebrate(big) { if (big) FX.celebrate(store.celeb); else FX.starPop(); }
  function show(fn) {
    if (typeof refBarSet === 'function' && typeof REF_MODE !== 'undefined' && REF_MODE) refBarSet(null);
    var cm = document.getElementById('celeb'); if (cm && !cm.hidden) { cm.hidden = true; document.getElementById('dockFun').setAttribute('aria-expanded', 'false'); }
    if (Games) Games.stop(); stopAudio(); current = fn; fn(); renderSide();
    var sh = document.getElementById('shell'); if (sh) sh.scrollTop = 0; main.scrollTop = 0;
  }
  var NAMED = { tafsirAr: 1, gharib: 1, saadi: 1 };   /* sources whose name is shown in the interface language */
  function sourceLine(key) {
    var s = DATA.sources && DATA.sources[key];
    var d = el('p', 'srcline'); d.appendChild(el('strong', '', t('source') + ':'));
    d.appendChild(el('span', '', NAMED[key] && s && s !== 'DEMO' ? t('src_' + key) : (s || '\u2014'))); return d;
  }
  /* long original text behind "read more": the wording is never changed, only folded */
  function clampText(text, lang) {
    var box = el('div', 'clampbox'), p = plain('p', 'big clamp', text, lang); box.appendChild(p);
    if (text.length > 220) {
      var b = btn(t('readMore'), '', function () { var open = p.classList.toggle('open'); b.textContent = t(open ? 'readLess' : 'readMore'); });
      box.appendChild(b);
    } else p.classList.add('open');
    return box;
  }
  /* Approved hadith. Child screens show ONLY child_explanation and lesson; the full text sits behind a small button
     for the teacher or parent (modal). No hadith string is edited, shortened or rewritten: the strings are set as they are. */
  /* PREVIEW ONLY: ?preview=1&tafsir=quranenc shows the acquired QuranEnc Al-Muyassar text as the ONE tafsir panel on stage 3. Learner routes never use it. */
  var QE_MODE = PREVIEW && params.tafsir === 'quranenc';
  function qeEntry(sn, a) { var d = window.QURAN_MOYASSAR; return d && d.entries && d.entries[sn + ':' + a] || null; }
  function qePanel(sn, a) {
    var d = window.QURAN_MOYASSAR, e = qeEntry(sn, a), box = el('div', 'panel qe'); box.appendChild(el('h3', '', t('qeTitle')));
    if (!e) { box.appendChild(el('p', 'note', t('qeMissing'))); return box; }
    box.appendChild(plain('p', 'big', e.tafsir, 'ar'));
    if (e.footnotes) { box.appendChild(el('p', 'note', t('qeFootnotes'))); box.appendChild(plain('p', 'big qe-foot', e.footnotes, 'ar')); }
    var m = d.meta || {}, sl = el('p', 'srcline'); sl.appendChild(el('strong', '', t('source') + ': '));
    sl.appendChild(el('span', '', t('qeSource', { p: m.publisher_ar || m.publisher || '?', s: m.supplier || 'QuranEnc.com', k: m.key || '?', v: (m.displayed_version || '?') + (m.displayed_update_date ? ', ' + m.displayed_update_date : '') }))); box.appendChild(sl); return box;
  }
  var HAD = E.hadithBySurah(window.QURAN_HADITH || (REAL ? [] : window.QURAN_DEMO_HADITH) || []), modalFrom = null, modalEl = null;
  function hadithBtnLabel() { return (window.QP_AR && window.QP_AR.hadithTextBtn) || 'Hadith text'; }
  function closeModal() {
    var m = modalEl, p = m && (m.parentNode || m.parent); if (p) p.removeChild(m); modalEl = null;
    document.body.classList.remove('modal-open'); if (modalFrom && modalFrom.focus) modalFrom.focus(); modalFrom = null;
  }
  /* the post-lesson questions: the teacher asks them; the short answers stay hidden until asked for */
  function questionsBlock(e) {
    var wrap = el('div', 'qblock'), qs = e.comprehension_questions;
    if (!Array.isArray(qs) || !qs.length) return wrap;
    wrap.appendChild(el('h3', '', t('checkTitle'))); wrap.appendChild(el('p', 'note', t('checkHelp')));
    qs.forEach(function (q) {
      var qb = el('div', 'qa'); qb.appendChild(plain('p', 'big', q.question, 'ar'));
      var ans = plain('p', 'qa-answer', q.answer, 'ar'); ans.hidden = true; qb.appendChild(ans);
      var tg = btn(t('showAnswer'), '', function () { ans.hidden = !ans.hidden; tg.textContent = t(ans.hidden ? 'showAnswer' : 'hideAnswer'); });
      qb.appendChild(tg); wrap.appendChild(qb);
    });
    return wrap;
  }
  function colName(e) { var COL = { 'Sahih al-Bukhari': 'col_bukhari', 'Sahih Muslim': 'col_muslim' }; return t(COL[e.hadith_collection]) + ' ' + t('hadithNo') + ' ' + e.hadith_number; }
  function openHadith(e, from) {
    closeModal(); modalFrom = from || null;
    var COL = { 'Sahih al-Bukhari': 'col_bukhari', 'Sahih Muslim': 'col_muslim' };
    var ov = el('div', 'modal-overlay'); ov.id = 'hadithModal'; modalEl = ov;
    var box = el('div', 'modal'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', hadithBtnLabel());
    var hd = el('div', 'modal-head'); hd.appendChild(el('p', 'note', t('teacherNote')));
    var x = btn(t('close'), 'modal-close', closeModal); hd.appendChild(x); box.appendChild(hd);
    var body = el('div', 'modal-body'); body.setAttribute('tabindex', '0');
    body.appendChild(plain('p', 'big hadith-full', e.hadith_full_text, 'ar'));
    var d = el('p', 'srcline'); d.appendChild(el('strong', '', t('hadithRef') + ':'));
    d.appendChild(el('span', 'ref-collection', t(COL[e.hadith_collection]))); d.appendChild(el('span', 'ref-number', t('hadithNo') + ' ' + e.hadith_number));
    body.appendChild(d);
    if (e.reference_url) { var u = el('p', 'srcline', e.reference_url); u.setAttribute('dir', 'ltr'); body.appendChild(u); }
    body.appendChild(questionsBlock(e));
    box.appendChild(body);
    var ft = el('div', 'modal-foot'); ft.appendChild(btn(t('close'), 'b modal-close2', closeModal)); box.appendChild(ft); ov.appendChild(box);
    ov.addEventListener('click', function (ev) { if (ev.target === ov) closeModal(); });
    document.body.appendChild(ov); document.body.classList.add('modal-open'); if (x.focus) x.focus();
  }
  /* paragraphs: the text is only split where it already has line breaks; no character is changed */
  function paras(card, cls, text) { String(text).split(/\n+/).filter(function (p) { return p.length; }).forEach(function (p) { card.appendChild(plain('p', 'big ' + cls, p, 'ar')); }); }
  function hadithCard(e) {
    var card = el('div', 'panel hadith-card'), top = el('div', 'hadith-top'), tags = el('p', 'srcline'), r = e.ayah_range;
    if (e.has_story) tags.appendChild(el('span', 'tag-story', t('storyTag')));
    if (r && typeof r.start === 'number') tags.appendChild(el('span', '', r.start === r.end ? t('ayahNo', { n: r.start }) : t('hadithRange', { a: r.start, b: r.end })));
    top.appendChild(tags);
    var b = btn(hadithBtnLabel(), 'hadith-btn', function () { openHadith(e, b); }); b.setAttribute('lang', 'ar'); b.setAttribute('dir', 'rtl'); top.appendChild(b);
    card.appendChild(top);
    paras(card, 'hadith-explain', e.child_explanation);
    card.appendChild(el('h3', '', t('lessonLabel'))); paras(card, 'hadith-lesson', e.lesson);
    return card;
  }
  function meter(a, b) { var m = el('div', 'meter'), i = el('i'); i.style.width = Math.round(a / b * 100) + '%'; m.appendChild(i); return m; }
  function pips(a, b) { var d = el('div', 'progress-pips'); for (var i = 0; i < b; i++) d.appendChild(el('i', i < a ? 'on' : '')); return d; }

  /* ---------- laptop layout: the teacher panel is CLOSED by default and opens from one labelled toggle (shown from 1100 px) ---------- */

  /* ---------- teacher controls: learner age band and a short observation, kept on this device only ---------- */
  var ASSIST = ['assist0', 'assist1', 'assist2'], NEXTS = ['next0', 'next1', 'next2', 'next3'];
  function ageBand() { if (PREVIEW && (params.age === 'young' || params.age === 'older')) return params.age; return store.age === 'young' ? 'young' : 'older'; }   /* ?age= is a preview-only override */
  function applyAge() { document.documentElement.setAttribute('data-age', ageBand()); }
  function lastObs(sn) { var o = P(sn).obs; return o && o.length ? o[o.length - 1] : null; }
  function chipGroup(label, keys, getV, setV) {
    var g = el('div', 'chips'); g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-label', label);
    keys.forEach(function (k, i) {
      var b = el('button', 'chip', t(k)); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(getV() === i));
      b.addEventListener('click', function () { setV(getV() === i ? null : i); Array.prototype.forEach.call(g.children, function (c, j) { c.setAttribute('aria-checked', String(getV() === j)); c.classList.toggle('on', getV() === j); }); });
      if (getV() === i) b.classList.add('on'); g.appendChild(b);
    });
    return g;
  }
  function observationBlock(sn) {
    var wrap = el('div', 'obs'), p = P(sn), st = { a: null, n: null, y: null };
    wrap.appendChild(el('h3', '', t('obsTitle'))); wrap.appendChild(el('p', 'note', t('obsHelp')));
    wrap.appendChild(el('p', 'obs-l', t('obsAssist'))); wrap.appendChild(chipGroup(t('obsAssist'), ASSIST, function () { return st.a; }, function (v) { st.a = v; }));
    wrap.appendChild(el('p', 'obs-l', t('obsNext'))); wrap.appendChild(chipGroup(t('obsNext'), NEXTS, function () { return st.n; }, function (v) { st.n = v; }));
    var ay = DATA.surahs[sn].ayahs.length, keys = [];
    wrap.appendChild(el('p', 'obs-l', t('obsAyah')));
    var ac = el('div', 'chips'); ac.setAttribute('role', 'radiogroup'); ac.setAttribute('aria-label', t('obsAyah'));
    for (var i = 0; i < ay; i++) (function (i) {
      var b = el('button', 'chip', String(i + 1)); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', 'false');
      b.addEventListener('click', function () { st.y = st.y === i + 1 ? null : i + 1; Array.prototype.forEach.call(ac.children, function (c, j) { c.setAttribute('aria-checked', String(st.y === j + 1)); c.classList.toggle('on', st.y === j + 1); }); });
      ac.appendChild(b);
    })(i);
    wrap.appendChild(ac);
    var msg = el('p', 'note obs-msg'); msg.setAttribute('role', 'status');
    var sv = btn(t('obsSave'), 'a', function () {
      if (st.a === null && st.n === null && st.y === null) return;
      p.obs = (p.obs || []).concat([{ d: new Date().toISOString().slice(0, 10), assist: st.a, next: st.n, ayah: st.y }]).slice(-20); save();
      msg.textContent = t('obsSaved') + ' · ' + t('deviceNote'); lastLine.textContent = lastText();
    });
    wrap.appendChild(sv); wrap.appendChild(msg);
    function lastText() { var o = lastObs(sn); return o ? t('obsLast', { d: o.d }) + (o.assist !== null && o.assist !== undefined ? ' · ' + t(ASSIST[o.assist]) : '') + (o.next !== null && o.next !== undefined ? ' · ' + t(NEXTS[o.next]) : '') + (o.ayah ? ' · ' + t('ayahNo', { n: o.ayah }) : '') : t('obsNone'); }
    var lastLine = el('p', 'note obs-last', lastText()); wrap.appendChild(lastLine);
    wrap.appendChild(el('p', 'note', t('obsCount', { n: (p.obs || []).length }) + ' · ' + t('homeCount', { n: (p.home && p.home.n) || 0 })));
    return wrap;
  }
  function ageBlock() {
    var w = el('div', 'obs'); w.appendChild(el('h3', '', t('ageTitle')));
    w.appendChild(chipGroup(t('ageTitle'), ['ageYoung', 'ageOlder'], function () { return ageBand() === 'young' ? 0 : 1; }, function (v) {
      store.age = v === 0 ? 'young' : 'older'; save(); applyAge(); if (current) current();
    }));
    return w;
  }

  /* the one implementation of the panel content: used by the laptop side panel and by the phone sheet */
  function fillTeacher(tp, sn) {
    var hd = el('h2', '', t('teacherTitle')); hd.appendChild(el('span', 'tag-story', t('teacherOnly'))); tp.appendChild(hd);
    tp.appendChild(el('p', 'note', t('deviceNote'))); tp.appendChild(ageBlock()); tp.appendChild(observationBlock(sn));
    fadailTeacher(tp, sn); teacherBrief(tp, sn);
    var hs = HAD[sn] || [];
    if (!hs.length) tp.appendChild(el('p', 'note', t('noHadith')));
    hs.forEach(function (e, i) {
      var d = el('details', 'tentry'); if (i === 0) d.setAttribute('open', '');
      var sm = el('summary', '', t('nowShowing', { n: i + 1, m: hs.length }) + ' \u00B7 ' + colName(e)); if (e.has_story) sm.appendChild(el('span', 'tag-story', t('storyTag'))); d.appendChild(sm);
      d.appendChild(questionsBlock(e));
      d.appendChild(el('h3', '', t('hadithBox')));
      var box = el('div', 'hadith-scroll'); box.setAttribute('tabindex', '0'); box.setAttribute('role', 'region'); box.setAttribute('aria-label', t('hadithBox'));
      box.appendChild(plain('p', 'big hadith-full', e.hadith_full_text, 'ar')); d.appendChild(box);
      d.appendChild(el('p', 'srcline', t('hadithRef') + ': ' + colName(e)));
      tp.appendChild(d);
    });
    tp.appendChild(el('h3', '', t('progressTitle'))); tp.appendChild(pips(doneCount(sn), 6));
    tp.appendChild(el('p', 'note', t('stagesDone', { a: doneCount(sn) }) + ' \u00B7 ' + t('starsCount', { a: starsOf(sn) })));
  }
  /* teacher briefing (data/teacher-notes.js, DRAFT): verbatim sourced text plus mechanical facts, fixed sentences from the string tables; nothing generated */
  function teacherBrief(tp, sn) {
    var TN = window.QURAN_TEACHER_NOTES, items = ((TN && TN.surahs && TN.surahs[sn]) || []).slice(), AC = window.QP_ACTIVITIES, A = AC && AC.surahs && AC.surahs[sn];   /* the public preview has no teacher-notes file (it holds verbatim sourced text): the voice and movement lines come from our own activities file */
    if (A && !items.some(function (x) { return x.k === 'voice'; })) { items.push({ k: 'voice', p: A.v.p, a: A.v.a.slice() }); items.push({ k: 'move', t: A.m.t, n: A.m.t ? A.m.i.length : 0, a: A.m.t ? A.m.i.map(function (x) { return x.a; }).filter(function (v, i, r) { return r.indexOf(v) === i; }) : A.m.a.slice() }); }
    if (!items.length) return;
    var d = el('details', 'tentry tn-brief'); d.appendChild(el('summary', '', t('tnTitle')));
    items.forEach(function (x) {
      if (x.k === 'name' || x.k === 'fact') { d.appendChild(plain('p', 'big', x.ar, 'ar')); d.appendChild(plain('p', 'srcline', x.src, 'ar')); return; }
      var m = x.k === 'twin' ? t('tnTwin', { a: x.a, b: x.b, w: x.w }) : x.k === 'verbatim' ? t('tnVerbatim', { n: x.n }) : x.k === 'story' ? t('tnStory', { r: x.r.map(function (g) { return g[0] + '-' + g[1]; }).join(', ') }) : x.k === 'voice' ? t('tnVoice_' + x.p, { a: x.a.join(', ') }) : x.k === 'move' ? t(x.t ? 'tnMove_tied' : 'tnMove_sway', { n: x.n, a: x.a.join(', ') }) : x.k === 'withheld' ? t('tnWithheld', { n: x.n }) : x.k === 'low' ? t('tnLow', { a: x.a }) : '';
      if (m) d.appendChild(el('p', 'note', m));
    });
    d.appendChild(el('p', 'note', t('tnDraft'))); tp.appendChild(d);
  }
  var teacherOpen = params.teacher === '1';   /* closed by default; ?teacher=1 is for the preview page */
  function renderSide() {
    var wrap = document.getElementById('teacherWrap'), tp = document.getElementById('teacher'), shell = document.getElementById('shell'), tg = document.getElementById('teacherToggle'), sn = activeSn;
    if (!wrap || !tp || !shell) return;
    tp.textContent = '';
    if (sn === null || !DATA.surahs[sn]) { wrap.hidden = true; tp.hidden = true; shell.classList.remove('with-teacher'); return; }
    wrap.hidden = false; tp.hidden = !teacherOpen; shell.classList.toggle('with-teacher', teacherOpen);
    if (tg) { tg.setAttribute('aria-expanded', String(teacherOpen)); tg.classList.toggle('open', teacherOpen); }
    if (!teacherOpen) return;
    fillTeacher(tp, sn);
  }


  /* phone: the same panel content in a bottom sheet, closed by default. Close button, Escape, focus kept inside, focus returns to the trigger. */
  var DESK = window.matchMedia ? window.matchMedia('(min-width: 1100px)') : null;
  function focusables(box) { return box.querySelectorAll ? Array.prototype.slice.call(box.querySelectorAll('button, [href], summary, [tabindex="0"]')).filter(function (x) { return !x.disabled && !x.hidden; }) : []; }
  function openTeacherSheet(from) {
    var sn = activeSn; if (sn === null || !DATA.surahs[sn]) return;
    closeModal(); modalFrom = from || null;
    var ov = el('div', 'modal-overlay'); ov.id = 'teacherSheet'; modalEl = ov;
    var box = el('div', 'modal sheet teacher-sheet'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', t('teacherTitle'));
    var hd = el('div', 'modal-head'); hd.appendChild(el('h2', '', t('teacherTitle'))); var x = btn(t('close'), 'modal-close', closeModal); hd.appendChild(x); box.appendChild(hd);
    var body = el('div', 'modal-body teacher-body'); fillTeacher(body, sn); box.appendChild(body);
    var ft = el('div', 'modal-foot'); ft.appendChild(btn(t('close'), 'b modal-close2', closeModal)); box.appendChild(ft);
    ov.appendChild(box); ov.addEventListener('click', function (ev) { if (ev.target === ov) closeModal(); });
    box.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Tab') return; var f = focusables(box); if (!f.length) return;
      var first = f[0], last = f[f.length - 1], cur = document.activeElement;
      if (ev.shiftKey && (cur === first || !box.contains || !box.contains(cur))) { ev.preventDefault(); last.focus(); }
      else if (!ev.shiftKey && cur === last) { ev.preventDefault(); first.focus(); }
    });
    document.body.appendChild(ov); document.body.classList.add('modal-open'); if (x.focus) x.focus();
  }
  function teacherEntry() {
    if (activeSn === null || !DATA.surahs[activeSn]) return null;
    var b = el('button', 't-entry'); b.type = 'button'; b.setAttribute('aria-haspopup', 'dialog'); b.setAttribute('aria-label', t('teacherToggle'));
    b.appendChild(icon('book')); b.appendChild(el('span', '', t('teacherToggle')));
    b.addEventListener('click', function () { openTeacherSheet(b); }); return b;
  }
  document.addEventListener('keydown', function (ev) { if (ev.key !== 'Escape' && ev.key !== 'Esc') return; if (modalEl) { ev.preventDefault && ev.preventDefault(); closeModal(); return; } var cm = document.getElementById('celeb'); if (cm && !cm.hidden) { cm.hidden = true; var fb = document.getElementById('dockFun'); fb.setAttribute('aria-expanded', 'false'); if (fb.focus) fb.focus(); } });
  if (DESK && DESK.addEventListener) DESK.addEventListener('change', function () { if (modalEl && modalEl.id === 'teacherSheet') closeModal(); });

  /* ---------- audio: the sheikh only ---------- */
  var player = new Audio();
  /* a surah may carry its own audio source (surah.audio = { base, reciter, stream, credit }), for example a recitation STREAMED from a remote host; otherwise the data set's local audio is used */
  /* window.QURAN_LOCAL_AYAHS (data/audio/ayahs-local.js, generated by build_missing_audio_list.py): the ayah files that exist locally (Al-Husary 128 kbps). A listed ayah plays that local file; any other ayah keeps its surah's own source (a remote stream for surahs added from the Quran Foundation). */
  function ayahUrl(sn, a) { var LA = window.QURAN_LOCAL_AYAHS; if (LA && LA[sn + ':' + a]) return 'data/audio/Husary_128kbps/' + L.pad3(sn) + L.pad3(a) + '.mp3'; var s = DATA.surahs[sn], au = (s && s.audio) || DATA.audio; return au ? au.base + L.pad3(sn) + L.pad3(a) + '.mp3' : null; }
  /* credits a surah's sources require (text licence, recitation): shown wherever its ayahs are listed. Links are plain anchors. */
  var onList = true;   /* onList: the open screen shows no single surah */
  function creditsFor(sn) {
    var s = DATA.surahs[sn], cs = s && s.credits; if (!cs || !cs.length) return null;
    var box = el('div', 'credits'); cs.forEach(function (c) { var p = el('p', 'note credit', c.text + ' '); if (c.href) { var a = el('a', '', c.href.replace(/^https?:\/\//, '').replace(/\/$/, '')); a.setAttribute('href', c.href); a.setAttribute('rel', 'noopener'); p.appendChild(a); } box.appendChild(p); }); return box;
  }
  function playAyah(sn, a, onend) {
    var u = ayahUrl(sn, a);
    if (!u) { toast(t('noAudio')); if (onend) onend(); return false; }
    V.stop(); player.pause(); player.onended = onend || null;
    mascot && mascot.state('listen');
    player.onended = function () { mascot && mascot.state('idle'); if (onend) onend(); };
    player.onerror = function () { toast(t('audioFail')); mascot && mascot.state('idle'); };
    player.src = u; var p = player.play(); if (p && p.catch) p.catch(function () { /* onerror reports */ });
    return true;
  }
  function stopAudio() { player.pause(); player.onended = null; V.stop(); }

  /* ---------- word audio: LOCAL clips only (data/word-audio/husary/SSS_AAA_WWW.mp3, cut from Al-Husary's murattal by slice_word_audio.py) ----------
     data/word-audio/clips.js says which clips exist. A word with no clip gets no button and nothing plays (silent); there is no remote audio anywhere: every URL here is a relative local path.
     Credit stays Al-Husary as for the ayah recitation. One player: a word clip stops the recitation and the other way round. */
  function wordClipUrl(sn, a1, pos) { return 'data/word-audio/husary/' + L.pad3(sn) + '_' + L.pad3(a1) + '_' + L.pad3(pos) + '.mp3'; }
  function wordClipHas(sn, a1, pos) { var M = window.QURAN_WORD_CLIPS; return !!(M && M[sn + ':' + a1 + ':' + pos]); }
  function wordPositions(sn, a1, term) {   /* where a stored word entry sits in its ayah: 1-based word numbers, or null when it cannot be located exactly */
    var s = surah(sn), GLw = window.QPGameLib, ws = s && s.ayahs && s.ayahs[a1 - 1] ? L.splitWords(s.ayahs[a1 - 1]) : null; if (!ws || !GLw || !term) return null;
    var tw = L.splitWords(String(term)).map(GLw.norm).filter(function (x) { return x; }), nw = ws.map(GLw.norm), i, j; if (!tw.length) return null;
    for (i = 0; i + tw.length <= nw.length; i++) { for (j = 0; j < tw.length && nw[i + j] === tw[j]; j++); if (j === tw.length) return L.range(tw.length).map(function (k) { return i + k + 1; }); }
    return null;
  }
  function wordHear(sn, a1, positions) {   /* a speaker button, only when every word of the span has a local clip */
    if (!positions || !positions.length) return null;
    var WH = window.QURAN_WORD_WHOLE_AYAH, whole = positions.some(function (p) { return !wordClipHas(sn, a1, p); });
    if (whole) {   /* a word the slicer could not cut (listed missing in its report): never a silent gap, the button plays the whole ayah and says so */
      if (!positions.every(function (p) { return wordClipHas(sn, a1, p) || (WH && WH[sn + ':' + a1 + ':' + p]); }) || !ayahUrl(sn, a1)) return null;
      var wb = iconBtn('speaker', t('hearAyahOnly'), function () { playAyah(sn, a1); }); wb.classList.add('round'); wb.classList.add('wa-btn'); wb.classList.add('wa-whole'); return wb;
    }
    var b = iconBtn('speaker', t('hear'), function () {
      var urls = positions.map(function (p) { return wordClipUrl(sn, a1, p); }), i = 0; V.stop(); player.pause(); mascot && mascot.state('listen');
      function next() { player.onended = function () { i++; if (i < urls.length) next(); else mascot && mascot.state('idle'); }; player.onerror = function () { mascot && mascot.state('idle'); }; player.src = urls[i]; var p = player.play(); if (p && p.catch) p.catch(function () { /* onerror: silent */ }); }
      next();
    }); b.classList.add('round'); b.classList.add('wa-btn'); return b;
  }

  /* ---------- guide characters and praise (text + animation; a recording plays only if the file exists) ---------- */
  var GUIDE_CHAR = { welcome: 'owl', path: 'owl', s1: 'owl', s2: 'rabbit', s3: 'turtle', s4: 'fox', s5: 'rabbit', s6: 'owl', cert: 'owl', locked: 'turtle' };
  function speak(group, id, line, after) {
    mascot.say(line[LANG], LANG, { after: after });
    V.play(group, id, LANG, { start: function () { mascot.talking(true); }, end: function () { mascot.talking(false, after); } });
  }
  function guide(id) {
    lastGuide = id; var line = window.QP_VOICE && window.QP_VOICE.guide[id]; if (!line) return;
    mascot.setCharacter(GUIDE_CHAR[id] || 'owl'); speak('guide', id, line, 'idle');
  }
  function reward(ok, sn, quiet) {
    FX.sfx(ok ? 'ok' : 'retry');
    if (ok) { if (sn) addStar(sn, 1); if (!quiet) FX.starPop(); }
    if (quiet) { mascot.react(ok ? 'happy' : 'oops', 900); return; }
    var kind = ok ? 'correct' : 'retry', n = V.next(kind, window.QP_VOICE.praise[kind]);
    speak('praise', n.id, n.line, ok ? 'happy' : 'oops');
  }
  function finishGame(sn, id) {
    P(sn).played[id] = 1; save(); celebrate(true);
    var n = V.next('finish', window.QP_VOICE.praise.finish); speak('praise', n.id, n.line, 'happy');
  }

  /* ---------- home and path ---------- */
  function home() {
    activeSn = null; activeK = -1; clear();
    var hero = el('div', 'hero'), box = el('div');
    box.appendChild(el('h1', '', t('greetTitle'))); box.appendChild(el('p', '', t('greetSub'))); hero.appendChild(box); add(hero);
    var g = el('div', 'grid');
    surahNums().forEach(function (sn) {
      var b = el('button', 'surah-card'); b.type = 'button';
      var top = el('span', 'sc-top'); top.appendChild(el('span', 'num', String(sn)));
      top.appendChild(qtext('span', 'ar', REAL ? (surah(sn).name_ar || String(sn)) : surah(sn).name_ar, true)); b.appendChild(top);
      if (LANG === 'en') b.appendChild(el('span', 'note', surah(sn).name_en || ''));
      var meta = el('span', 'meta'); meta.appendChild(icon('star')); meta.appendChild(el('span', '', t('starsCount', { a: starsOf(sn) })));
      meta.appendChild(el('span', '', t('stagesDone', { a: doneCount(sn) }))); b.appendChild(meta);
      b.appendChild(meter(doneCount(sn), 6));
      b.addEventListener('click', function () { show(function () { pathView(sn); }); });
      g.appendChild(b);
    });
    if (store.last && DATA.surahs[store.last]) { var cr = el('div', 'row'); cr.appendChild(btn(t('continueLast', { s: title(store.last) }), 'a big', function () { toPath(store.last); })); add(cr); }
    add(g); guide('welcome');
  }


  /* home review: a short look back at what was taught (the ayahs the child has heard). No score, no threshold; the teacher's last next step is shown. */
  function homeReview(sn) {
    activeSn = sn; activeK = -1; clear(); var s = surah(sn), p = P(sn), young = ageBand() === 'young';
    head(t('homeTitle'), t('homeSub'), function () { toPath(sn); });
    var idx = []; s.ayahs.forEach(function (x, i) { if (p.heard[i] || p.done[0]) idx.push(i); });
    if (!idx.length) { add(el('p', 'big', t('homeNeed'))); var r0 = el('div', 'row'); r0.appendChild(btn(t('cont'), 'a big', function () { show(function () { stageView(sn, 0); }); })); add(r0); guide('s1'); return; }
    var i = 0, host = el('div', 'fstep-host'); add(host);
    function draw() {
      host.textContent = ''; host.appendChild(pips(i + 1, idx.length + 1));
      var step = el('div', 'fstep');
      if (i < idx.length) {
        var a = idx[i]; step.appendChild(qtext('div', 'ptext', s.ayahs[a], true)); step.appendChild(listenBtn(sn, a + 1));
        if (!young) {
          var ml = LANG === 'ar' ? (s.tafsirAr && s.tafsirAr[a]) : (s.meaningEn && s.meaningEn[a]);
          if (ml) { var box = el('div', 'panel'); box.appendChild(plain('p', 'big', ml, LANG === 'ar' ? 'ar' : 'en')); box.appendChild(sourceLine(LANG === 'ar' ? 'tafsirAr' : 'meaningEn')); step.appendChild(box); }
        }
      } else {
        step.appendChild(el('p', 'big', t('homeSay')));
        var o = lastObs(sn); if (o && o.next !== null && o.next !== undefined) step.appendChild(el('p', 'note', t('homeNext', { s: t(NEXTS[o.next]) })));
      }
      host.appendChild(step);
      host.appendChild(stepNav(i, idx.length + 1, function () { i--; draw(); }, function () { i++; draw(); }, function () {
        p.home = { n: ((p.home && p.home.n) || 0) + 1, last: new Date().toISOString().slice(0, 10) }; save(); toPath(sn);
      }));
      var last = host.children[host.children.length - 1];
      if (i === idx.length) { var prim = last.children[last.children.length - 1]; if (prim) prim.textContent = t('homeDone'); }
    }
    draw(); guide('s1');
  }

  /* the stage flow: a surah with word data has NO separate "Learn the word" stage (the words are walked inside "Understand"); the internal stage numbers stay 0..5 so saved progress and links keep working */
  /* fadail (virtues): an extra stage at the START of the flow (internal stage number 6, kept apart so no existing stage is renumbered; it never locks anything). Content ONLY from window.QURAN_FADAIL (generated from the owner's pack). */
  function fadailOf(sn) { var F = window.QURAN_FADAIL, r = F && F.surahs && F.surahs[sn]; return r && ((r.virtues && r.virtues.length) || (r.sabab && r.sabab.length) || (r.kid && r.kid.length)) ? r : null; }   /* the owner's reviewed-pending pack (surahs with an entry): the behaviour every surah keeps until its staged content is approved */
  /* ---- the staged whole-Quran content (build_content.py -> data/content-index.js, data/content/NNN.js, data/content-draft/NNN.js), behind a per-surah APPROVAL GATE ----
     Normal app: a surah's staged content renders ONLY when the index says approved for that part (content / words) AND the loaded file says so; the draft files are never requested. Preview mode (preview=1) may load the draft files:
     every card of a part that is not approved shows a DRAFT badge. A surah that is not approved keeps its current behaviour (the pack above). Nothing withheld is in these files (the build refuses it). */
  var CT_TRIED = {};
  function ctIndex(sn) { var I = window.QURAN_CONTENT_INDEX; return (I && I.surahs && I.surahs[sn]) || null; }
  function ctNeed(sn) {   /* which file this view may request, or null */
    var e = ctIndex(sn); if (!e) return null; if (PREVIEW) return { dir: 'content-draft', h: e.h };
    return e.approved && (e.approved.content === true || e.approved.words === true) && e.ha ? { dir: 'content', h: e.ha } : null;
  }
  function ctPending(sn) { var C = window.QURAN_CONTENT; return !!(ctNeed(sn) && !(C && C[sn]) && !CT_TRIED[sn]); }
  function ctLoad(sn, next) { var d = ctNeed(sn); if (!d || (window.QURAN_CONTENT && window.QURAN_CONTENT[sn]) || CT_TRIED[sn]) return; CT_TRIED[sn] = 1; loadThen('data/' + d.dir + '/' + ('00' + sn).slice(-3) + '.js' + (d.h ? '?v=' + d.h : ''), next); }
  function ctState(sn) {   /* which staged parts may render NOW: null | 'approved' | 'draft' */
    var e = ctIndex(sn), C = window.QURAN_CONTENT, r = C && C[sn], st = { content: null, words: null, r: r }; if (!e || !r) return st; if (r.draft && !PREVIEW) return st;
    ['content', 'words'].forEach(function (k) { if (e.approved && e.approved[k] === true && r.ok && r.ok[k] === true) st[k] = 'approved'; else if (PREVIEW && r.draft === true) st[k] = 'draft'; });
    return st;
  }
  function fadailItems(sn) {
    var st = ctState(sn), out = [], r;
    if (st.content) {
      r = st.r; r.virtues = r.virtues || []; r.kid = r.kid || []; r.sabab = r.sabab || []; r.lessons = r.lessons || [];   /* a record may lack a part */
      var dr = st.content === 'draft', add1 = function (o) { o.draft = dr; o.badge = dr; out.push(o); };
      var vir = r.virtues.filter(function (v) { return !v.r; }), rel = r.virtues.filter(function (v) { return v.r; });
      if (r.first) { if (r.vnote) add1({ t: 'note', ar: r.vnote, src: '', first: true }); if (r.nm) add1({ t: 'name', ar: r.nm.ar, src: r.nm.src, first: !r.vnote }); r.kid.forEach(function (v) { add1({ t: 'fact', ar: v.ar, src: v.src, first: true }); }); }
      else { vir.forEach(function (v) { add1({ t: 'virtue', ar: v.ar, src: v.src }); }); }
      rel.forEach(function (v) { add1({ t: 'related', ar: v.ar, src: v.src }); });
      if (!r.first) r.kid.forEach(function (v) { add1({ t: 'fact', ar: v.ar, src: v.src }); });
      r.sabab.forEach(function (v) { if (v.nk === true) return; add1({ t: 'sabab', ar: v.ar, src: v.src, ayah: v.ayah }); });
      r.lessons.forEach(function (v) { var o = { t: 'lesson', ar: v.ar, src: v.src, draft: dr || v.draft === true, badge: dr || v.draft === true }; out.push(o); });   /* a lesson is draft until its own approval, even in a surah whose other content is approved */
    } else { r = fadailOf(sn); if (r) {   /* the current behaviour */
      r.virtues.forEach(function (v) { out.push({ t: /^related_/.test(v.kind) ? 'related' : 'virtue', ar: v.ar, draft: true, src: v.col + ' ' + v.no + ' · ' + t('fadSrcGrade') + ': ' + v.grade + ' · ' + t(/^related_/.test(v.kind) ? 'fadRelated' : 'fadVirtue') }); });
      r.sabab.forEach(function (v) { out.push({ t: 'sabab', ar: v.ar, draft: true, src: v.col + ' ' + v.no + ' · ' + t('fadSrcGrade') + ': ' + v.grade + ' · ' + t('fadSabab') }); });
      r.kid.forEach(function (v) { out.push({ t: 'fact', ar: v.ar, draft: true, src: t('fadSrcFact') + ': ' + v.src }); }); } }
    if (st.words && st.r && st.r.words && st.r.words.length) {
      var dw = st.words === 'draft', by = {}, order = []; st.r.words.forEach(function (w) { if (!by[w.a]) { by[w.a] = []; order.push(w.a); } by[w.a].push(w); });
      order.forEach(function (a) { out.push({ t: 'words', ayah: a, rows: by[a], src: by[a][0].src, draft: dw, badge: dw }); });
    }
    return out;
  }
  function fadailHas(sn) { return fadailItems(sn).length > 0; }
  /* ---- STORY OF THE SURAH and WHAT WE LEARN (offline, local data only: no network call at runtime) ----
     The story is the surah's sahih hadith items (fadail) and sahih asbab al-nuzul items, exactly the items the content gate lets through (fadailItems); a surah with none shows NO section at all (no heading, no empty box).
     The lessons ("min maqasid al-sura" kid rewrites) are DRAFT: they appear only in preview mode, with a DRAFT badge, until the surah's lessons are approved; the normal app never receives them from the build before that. */
  function storyOf(sn) { return fadailItems(sn).filter(function (it) { return it.t === 'virtue' || it.t === 'sabab'; }); }
  function lessonsOf(sn) {
    var st = ctState(sn), r = st.r; if (!st.content || !r || !r.lessons) return [];
    return r.lessons.filter(function (v) { return v && v.ar; }).map(function (v) { return { ar: v.ar, src: v.src, book: v.book, ref: v.ref, verbatim: v.verbatim === true, draft: v.draft === true || st.content === 'draft' }; }).filter(function (v) { return PREVIEW || !v.draft; });
  }
  function itemCard(it, cls) {
    var card = el('div', 'panel ' + cls); if (it.badge || it.draft) card.appendChild(el('p', 'fad-badge', t('draftBadge')));
    if (it.kind) card.appendChild(el('p', 'fad-label', it.kind));
    card.appendChild(it.ar.length > 260 ? clampText(it.ar, 'ar') : plain('p', 'big fad-text', it.ar, 'ar'));
    if (it.src) card.appendChild(plain('p', 'note story-src', it.src + (it.ayah ? ' \u00B7 ' + it.ayah : ''), 'ar'));
    if (it.verbatim) card.appendChild(el('p', 'note wl-verbatim', t('lessonVerbatim')));
    if (it.draft && !it.badge) card.appendChild(el('p', 'note wl-draft', t('wlDraft')));
    return card;
  }
  function storySection(sn) {
    var items = storyOf(sn), known = !!ctState(sn).content, noSabab = known && !items.some(function (it) { return it.t === 'sabab'; });   /* the content of this surah is loaded and has no sahih reason of revelation: say so plainly (owner decision 2026-12-02), never leave the question open */
    if (!items.length && !noSabab) return null;
    var d = el('details', 'gl-story-of'); d.setAttribute('data-role', 'story-of-surah'); if (items.length <= 4) d.setAttribute('open', '');   /* a long list (Al-Baqarah has 27) starts closed so the games stay near the top */ d.appendChild(el('summary', '', t('glStoryOf')));
    items.forEach(function (it) { it.kind = t(it.t === 'sabab' ? 'fadSabab' : 'fadVirtue'); d.appendChild(itemCard(it, 'story-card story-' + it.t)); });
    if (noSabab) { var ns = el('div', 'panel story-card story-nosabab'); ns.appendChild(el('p', 'fad-label', t('fadSabab'))); ns.appendChild(plain('p', 'big fad-text', t('noSabab'), 'ar')); d.appendChild(ns); }
    return d;
  }
  /* THE STORY IN THE AYAHS (PREVIEW, DRAFT): for a surah whose own text tells a story, each story part (ayah range, a checked-by-a-teacher boundary) lists its ayahs in order with the ayah's own recording and its Al-Muyassar tafsir VERBATIM. Nothing here is written by us. */
  function storyData(sn) { var S = window.QURAN_STORY; return PREVIEW && S && S.surahs && S.surahs[sn] || null; }
  function storyAyahsSection(sn) {
    var sd = storyData(sn), s = surah(sn); if (!sd || !s || !s.ayahs) return null;
    var d = el('details', 'gl-story-ayahs'); d.setAttribute('data-role', 'story-ayahs'); d.appendChild(el('summary', '', t('glStoryAyahs'))); d.appendChild(el('p', 'fad-badge', t('draftBadge'))); d.appendChild(el('p', 'note', t('glStoryAyahsNote')));
    sd.ranges.forEach(function (rg, ri) {
      var part = el('div', 'gl-story-part'); part.appendChild(el('h3', '', t('glStoryPart', { n: ri + 1, a: rg[0], b: rg[1] })));
      for (var k = rg[0]; k <= rg[1]; k++) (function (k) {
        var card = el('div', 'panel story-card story-ayah'); card.appendChild(qtext('p', 'big fad-text', s.ayahs[k - 1] || '', true)); card.appendChild(btn('\uD83D\uDD0A ' + t('hear'), 'a', function () { playAyah(sn, k); }));
        if (sd.tafsir[k]) { card.appendChild(sd.tafsir[k].length > 260 ? clampText(sd.tafsir[k], 'ar') : plain('p', 'note story-tafsir', sd.tafsir[k], 'ar'));   /* a long explanation (up to about 1,100 characters) is clamped like a long lesson */ card.appendChild(plain('p', 'note story-src', window.QURAN_STORY.source + ' \u00B7 ' + sn + ':' + k, 'en')); }
        part.appendChild(card);
      })(k);
      d.appendChild(part);
    });
    return d;
  }
  function lessonsPanel(sn) {
    var items = lessonsOf(sn); if (!items.length) return null;
    var d = el('details', 'wu-lessons'); d.setAttribute('data-role', 'lessons'); d.setAttribute('open', ''); d.appendChild(el('summary', '', t('wuLessons')));
    items.forEach(function (it) { it.badge = it.draft; d.appendChild(itemCard(it, 'story-card story-lesson')); }); return d;
  }
  function flowOf(sn) { return wlHas(sn) ? [0, 2, 3, 4, 5] : [0, 1, 2, 3, 4, 5]; }
  function stageDone(sn, k) { var p = P(sn); return !!(p.done[k] || (k === 1 && wlHas(sn) && p.done[0])); }
  function stageOpen(sn, k) { var f = flowOf(sn), q = f.indexOf(k), p = P(sn); return q <= 0 || !!p.unlocked || stageDone(sn, f[q - 1]); }
  var STAGE_ICON = ['ear', 'book', 'bulb', 'brain', 'gamepad', 'medal'];
  function pathView(sn) {
    activeSn = sn; activeK = -1; clear(); var p = P(sn); if (!PREVIEW && store.last !== sn) { store.last = sn; save(); }
    head(title(sn), t('myPath'), function () { show(home); });
    var FL = flowOf(sn); add(pips(FL.filter(function (x) { return stageDone(sn, x); }).length, FL.length));
    if (!REF_MODE && fadailHas(sn)) { var fb = el('button', 'fadail-card-btn' + (p.fadail ? ' done' : '')); fb.type = 'button'; var fi = el('span', 'snum'); fi.appendChild(icon('star')); fb.appendChild(fi); var fx = el('span', 'sbox'); fx.appendChild(el('strong', '', t('s7'))); fx.appendChild(el('span', 'note', t('s7d'))); fb.appendChild(fx); var fs = el('span', 'state'); fs.appendChild(icon(p.fadail ? 'check' : 'play')); fb.appendChild(fs); fb.addEventListener('click', function () { show(function () { stageView(sn, 6); }); }); add(fb); }
    if (!REF_MODE && ctPending(sn)) ctLoad(sn, function () { if (activeSn === sn && activeK === -1) pathView(sn); });
    var list = el('div', 'timeline'), nextK = -1;
    FL.forEach(function (q) { if (nextK < 0 && !stageDone(sn, q) && stageOpen(sn, q)) nextK = q; });
    FL.forEach(function (k, pos) {
      var open = stageOpen(sn, k), dn = stageDone(sn, k);
      var b = el('button', 'stage ' + (dn ? 'done' : (open ? 'open' : 'locked')) + (!dn && open && nextK === k ? ' next' : '')); b.type = 'button';
      var sn1 = el('span', 'snum'); sn1.appendChild(icon(STAGE_ICON[k])); b.appendChild(sn1);
      var box = el('span', 'sbox'); box.appendChild(el('strong', '', (pos + 1) + '. ' + t('s' + (k + 1)))); box.appendChild(el('span', 'note', t(k === 2 && wlHas(sn) ? 's3dw' : 's' + (k + 1) + 'd'))); b.appendChild(box);
      var st = el('span', 'state'); st.appendChild(icon(dn ? 'check' : (open ? 'play' : 'lock'))); b.appendChild(st);
      b.addEventListener('click', function () { if (!open) { toast(t('locked')); guide('locked'); return; } show(function () { stageView(sn, k); }); });
      list.appendChild(b);
    });
    add(list);
    var row = el('div', 'row');
    if (p.done[5]) row.appendChild(btn(t('certTitle'), 'd', function () { show(function () { certificate(sn); }); }));
    row.appendChild(btn(t('homeBtn'), '', function () { show(function () { homeReview(sn); }); }));
    row.appendChild(btn(t('unlockAll'), '', function () { p.unlocked = 1; save(); pathView(sn); }));
    add(row); guide('path'); renderSide();
  }


  /* ---------- reference lesson (PREVIEW ONLY: ?preview=1&reflesson=1). Distinct word learning, source-context understanding, three-dimension final check.
     Normal learner routes never reach this code; it writes nothing to saved progress (teacher marks go to their own key, quranplay.ref.v1). ---------- */
  var REF_MODE = PREVIEW && params.reflesson === '1', REF_FIX = REF_MODE && params.fixtures === '1', REF_KEY = 'quranplay.ref.v1', QL = window.QPLex, QA = window.QPAssess;
  /* CANDIDATE word pictures (Antura pictogram font, CC-BY-4.0): preview with reflesson only, only for a word whose manifest status is candidate-unreviewed, and only once the font has really loaded; the child path never runs this. */
  var WPFONT = false;
  function glyphFor(ref) { var W = window.QURAN_WORD_PICTURES, w = REF_MODE && WPFONT && W && W.byRef && W.byRef[ref]; return w && w.status === 'candidate-unreviewed' && typeof w.codepoint === 'number' ? { ch: String.fromCodePoint(w.codepoint), id: w.drawing_id, notice: W.notice } : null; }
  function initPictures() { if (!REF_MODE || !window.QURAN_WORD_PICTURES || !document.fonts || !document.fonts.load) return; document.fonts.load('48px AnturaWordDrawings').then(function (f) { WPFONT = !!(f && f.length); }, function () { WPFONT = false; }); }
  var WC = (REF_MODE && window.QPWordCards) ? window.QPWordCards({ glyphFor: glyphFor, el: el, btn: btn, plain: plain, t: t, shuffle: function (a) { return L.shuffle(a); }, sourceLine: sourceLine, icon: function (n) { return IC.el(n); }, visualFor: QL.visualFor, shake: function () { FX.shake && FX.shake(); } }) : null;
  /* DRAFT EXERCISES (machine-generated, unreviewed, not student-ready): rendered ONLY with preview=1 AND reflesson=1 AND drafts=1. Nothing else loads the draft queue file or runs any draft code, so the default child-facing path and the plain preview never show a draft.
     (preview=1 alone is only a URL parameter on the same page: it keeps learner progress apart and opens the preview routes, but it is not access control; the extra explicit flag is the separation.) */
  var DRAFTS = REF_MODE && params.drafts === '1';
  function dq() { var q = window.QURAN_DRAFT_QUEUE; return DRAFTS && q && q.surahs ? q : null; }
  function draftsFor(sn, a) { var q = dq(), s = q && q.surahs[sn]; return s ? s.understanding.drafts.filter(function (it) { return it.ayah.from === a; }) : []; }
  function draftRow(k) { var M = window.QURAN_MOYASSAR; return M && M.entries && M.entries[k] && typeof M.entries[k].tafsir === 'string' ? M.entries[k].tafsir : null; }
  function enBox(tag, cls) { var e = el(tag, cls || ''); e.setAttribute('lang', 'en'); e.setAttribute('dir', 'ltr'); return e; }   /* preview-only English (kept out of the shared string files) */
  function draftItem(it) {
    var box = enBox('div', 'draftitem'), tpl = it.draft && it.draft.template, tag = el('p', 'note'), key = it.rubric.key, own = draftRow(key), out = el('div', 'draftout'); out.setAttribute('role', 'status');
    tag.appendChild(el('strong', '', 'DRAFT, unreviewed, not student-ready')); tag.appendChild(document.createTextNode(' \u00B7 template: ' + tpl + ' \u00B7 ' + it.id)); box.appendChild(tag);
    if (own === null) { box.appendChild(el('p', 'note', 'The imported explanation data is not loaded, so this draft cannot be shown.')); return box; }
    function reveal(label, node) { box.appendChild(btn(label, '', function () { out.textContent = ''; out.appendChild(node()); })); }
    if (tpl === 'explain') { box.appendChild(el('p', '', 'Ask the child what this ayah means in their own words, then compare with the source explanation.')); reveal('Show the source explanation', function () { return plain('p', 'big', own, 'ar'); }); }
    else if (tpl === 'match') {
      box.appendChild(el('p', '', 'Which of these three explanations from this surah belongs to this ayah?')); var row = el('div', 'draftchoices');
      it.prompt.choices.forEach(function (k) { var b = plain('button', 'chip draftchoice', draftRow(k) || '', 'ar'); b.type = 'button'; b.setAttribute('aria-pressed', 'false');
        b.addEventListener('click', function () { Array.prototype.forEach.call(row.children, function (x) { x.setAttribute('aria-pressed', 'false'); x.classList.remove('sel'); }); b.setAttribute('aria-pressed', 'true'); b.classList.add('sel'); out.textContent = '';
          out.appendChild(el('p', 'note', k === key ? 'The source gives this as the explanation of this ayah.' : 'The source gives this as the explanation of ayah ' + k.split(':')[1] + ' of this surah. Another explanation can also fit an ayah, so the teacher decides.')); }); row.appendChild(b); });
      box.appendChild(row);
    } else if (tpl === 'cloze') {
      var tk = own.split(/\s+/).filter(Boolean), ans = tk[it.prompt.index]; tk[it.prompt.index] = '_____'; box.appendChild(el('p', '', 'Say the missing word in this explanation (the teacher marks the answer).')); box.appendChild(plain('p', 'big', tk.join(' '), 'ar'));
      reveal('Show the missing word', function () { return plain('p', 'big', ans, 'ar'); });
    }
    box.appendChild(out); return box;
  }
  function draftBlock(sn, a1) {
    var items = draftsFor(sn, a1); if (!items.length) return null;
    var d = enBox('details', 'tentry draftbox'); d.appendChild(el('summary', '', 'Draft exercises for this ayah (' + items.length + '): preview only, machine-generated, unreviewed, not student-ready'));
    items.forEach(function (it) { d.appendChild(draftItem(it)); }); return d;
  }
  /* the honest stage-by-stage coverage of the open unit; a stage with a gap is shown as NOT YET COVERED, never as complete */
  function coveragePanel(sn, r, c) {
    var q = dq(), s = q && q.surahs[sn], box = enBox('div', 'panel draftbar'), ul = el('ul'), by = { explain: 0, match: 0, cloze: 0 };
    box.appendChild(el('p', 'note', 'Preview with drafts. Nothing here is shown on the child-facing path. Machine-generated drafts are unreviewed; reviewed items: 0.'));
    if (s) s.understanding.drafts.forEach(function (it) { if (it.ayah.from >= r.from && it.ayah.to <= r.to) by[it.draft.template]++; });
    var gap = 'NOT YET COVERED: no word-level source entries for this unit (counted gap, not filled)';
    [['1. Recite and memorize', 'covered: text and audio from the sources; the teacher marks the recitation (no reviewed rubric)'], ['2. Learn words', c.w ? 'source word entries only: ' + c.w + ' (pending review)' : gap], ['3. Practice the words', c.w ? 'rounds from those entries (pending review)' : gap],
     ['4. Understand', (s ? by.explain + by.match + by.cloze + ' draft exercises (explain ' + by.explain + ', match ' + by.match + ', cloze ' + by.cloze + '), unreviewed' : 'draft queue not loaded') + (c.u ? '; ' + c.u + ' approved-file questions' : '')], ['5. Final check', 'pending content in every dimension until reviewed items exist']
    ].forEach(function (x) { var li = el('li'); li.appendChild(el('strong', '', x[0] + ': ')); li.appendChild(document.createTextNode(x[1])); ul.appendChild(li); });
    box.appendChild(ul); return box;
  }
  function gapBanner(all) { if (!DRAFTS || all.some(QL.eligible)) return null; var b = enBox('p', 'note draftgap'); b.appendChild(el('strong', '', 'NOT YET COVERED (preview): ')); b.appendChild(document.createTextNode('no word-level source entries exist for these ayahs, so this stage has no vocabulary content. What follows is a neutral exercise, not vocabulary coverage.')); return b; }
  /* ---- memorization (repetition over the existing recitation audio) and the DRAFT final test: preview with drafts only ---- */
  var TEST_MAX = 10, REPS = [3, 5, 10], LV_EN = { independent: 'Independently', with_help: 'With help', not_yet: 'Not yet' };
  function spread(list, max) { if (list.length <= max) return list.slice(); var out = []; for (var i = 0; i < max; i++) out.push(list[Math.floor(i * list.length / max)]); return out; }
  /* composition rule, nothing invented: up to TEST_MAX word questions, spread evenly over the unit's word-meaning drafts (they exist only where the source has explicit term-to-meaning entries);
     up to TEST_MAX understanding questions, one per ayah spread evenly over the unit's ayahs, the template rotating match, cloze, explain among those that exist for that ayah. */
  function draftTestFor(sn, r) {
    var q = dq(), s = q && q.surahs[sn]; if (!s) return null;
    var inR = function (it) { return it.ayah.from >= r.from && it.ayah.to <= r.to; }, voc = s.vocabulary.drafts.filter(inR), by = {}, ROT = ['match', 'cloze', 'explain'];
    s.understanding.drafts.filter(inR).forEach(function (it) { (by[it.ayah.from] = by[it.ayah.from] || {})[it.draft.template] = it; });
    var ayahs = Object.keys(by).map(Number).sort(function (a, b) { return a - b; });
    var und = spread(ayahs, TEST_MAX).map(function (a, i) { for (var k = 0; k < 3; k++) { var it = by[a][ROT[(i + k) % 3]]; if (it) return it; } return null; }).filter(Boolean);
    return { word: spread(voc, TEST_MAX), word_total: voc.length, understanding: und, und_total: ayahs.length };
  }
  function levelLine(items, marks) {
    var c = { independent: 0, with_help: 0, not_yet: 0, unmarked: 0 }; items.forEach(function (it) { var l = QA.latest(marks, it.id); if (l === null) c.unmarked++; else c[QA.LEVELS[l]]++; });
    return 'Marked ' + (items.length - c.unmarked) + ' of ' + items.length + ': independently ' + c.independent + ', with help ' + c.with_help + ', not yet ' + c.not_yet + '. (No score, no pass; this section is never combined with another.)';
  }
  function draftTestBlock(sn, r) {
    var T = draftTestFor(sn, r), box = enBox('section', 'draftbox draftbar'), host = el('div'), byRef = {}; refAll(sn).forEach(function (e) { byRef[e.ref] = e; });
    var db0 = refDB(), marks = (db0.draftMarks || {})[sn] || {};
    box.appendChild(el('h3', '', 'Draft final test (preview only)')); box.appendChild(el('p', 'note', 'Machine-generated, unreviewed, not student-ready. Memorization, word meanings and understanding are separate sections; nothing is combined into one result, and nothing here is a pass or a grade.'));
    if (!T) { box.appendChild(el('p', 'note', 'The draft queue is not loaded.')); return box; }
    function chipsFor(it) {
      var row = el('div', 'chips'); row.setAttribute('role', 'radiogroup'); row.setAttribute('aria-label', 'What the teacher saw');
      QA.LEVELS.forEach(function (lv, li) { var c = btn(LV_EN[lv], 'chip lat', function () { marks = QA.mark(marks, it.id, li); var d = refDB(); d.draftMarks = d.draftMarks || {}; d.draftMarks[sn] = marks; refPut(d); paint(); }); c.setAttribute('role', 'radio'); c.setAttribute('aria-checked', String(QA.latest(marks, it.id) === li)); if (QA.latest(marks, it.id) === li) c.classList.add('on'); row.appendChild(c); });
      return row;
    }
    function section(title, intro, items, render, gap) {
      var sec = el('section', 'draftsec'); sec.appendChild(el('h4', '', title)); sec.appendChild(el('p', 'note', intro));
      if (!items.length) { var g = el('p', 'note draftgap'); g.appendChild(el('strong', '', 'NOT YET COVERED: ')); g.appendChild(document.createTextNode(gap)); sec.appendChild(g); return sec; }
      var st = el('p', 'note dimst', levelLine(items, marks)); st.setAttribute('role', 'status'); sec.appendChild(st);
      items.forEach(function (it) { var q = el('div', 'panel ditem'); q.appendChild(render(it)); q.appendChild(chipsFor(it)); sec.appendChild(q); });
      return sec;
    }
    function paint() {
      host.textContent = '';
      var mem = el('section', 'draftsec'); mem.appendChild(el('h4', '', 'Memorization')); mem.appendChild(el('p', 'note', 'Recitation from memory is the teacher-marked recitation item above. Practise it with the repetition stage (step 1), which repeats the existing recitation audio.')); mem.appendChild(btn('Open the repetition stage', '', function () { refOpen(sn, 1); })); host.appendChild(mem);
      host.appendChild(section('Word meanings (separate result)', 'Up to ' + TEST_MAX + ' questions, spread evenly over this unit\'s word-meaning drafts (' + T.word.length + ' of ' + T.word_total + '). The meaning is the source\'s own wording, shown whole.', T.word, function (it) {
        var e = byRef[it.rubric.key], w = el('div'); if (!e) { w.appendChild(el('p', 'note', 'The source entry is not available.')); return w; }
        w.appendChild(el('p', '', 'What does this word mean?')); w.appendChild(plain('p', 'big', e.term, 'ar')); var out = el('div'); out.setAttribute('role', 'status');
        w.appendChild(btn('Show the source meaning', '', function () { out.textContent = ''; out.appendChild(plain('p', 'big', e.gloss, 'ar')); })); w.appendChild(out); return w;
      }, 'no word-meaning drafts exist for this unit (the sources carry no explicit word-to-meaning entries for these ayahs; counted gap, nothing invented).'));
      host.appendChild(section('Understanding (separate result)', 'Up to ' + TEST_MAX + ' questions, one per ayah spread evenly over this unit (' + T.understanding.length + ' of ' + T.und_total + ' ayahs); the template rotates match, cloze, explain.', T.understanding, function (it) { return draftItem(it); }, 'no understanding drafts exist for this unit.'));
    }
    paint(); box.appendChild(host); return box;
  }
  /* ---- DRAFT ASSESSMENT for a Seraj-candidate unit (preview only: preview=1 AND reflesson=1 AND seraj=1). Two separate tracks, answered by the teacher; nothing is saved, scored, counted as coverage or mastery, or shown to a child.
     Built by seraj-assess.js from existing code paths only (see that file for the question types and what the sources cannot support). Enabled for surah 77 only. ---- */
  function serajEnabled(sn) { var B = window.QURAN_SERAJ_BATCH; return !!(B && Array.isArray(B.enabled) && B.enabled.indexOf(Number(sn)) >= 0); }   /* DATA (seraj-batch.js), not code: adding a surah is adding its number there */
  /* the order label and note are DATA too (seraj-batch.js), per batch: EXPERIMENTAL for 77 down to 1, the documented interim P-ORDER for the stored surahs 114 down to 78 */
  function serajOrder(sn) {
    var B = window.QURAN_SERAJ_BATCH; if (!B) return null; var b = (B.batches || []).filter(function (x) { return x.surahs && x.surahs.indexOf(Number(sn)) >= 0; }).pop();
    var label = b && b.order_label || B.order_label, note = b && b.order_note || B.order_note; return label && typeof note === 'string' && note ? { label: label, note: note } : null;
  }
  function serajStored(sn) { var s = surah(sn); return !!(s && Number(sn) >= 78); }   /* surahs 78-114 have the established local Gharib source entries; surahs 1-77 get Seraj candidates */
  function serajAssessOn(sn) { return !!(SERAJ && serajEnabled(sn) && window.QPSerajAssess && QA && surah(sn) && (serajStored(sn) || refAll(sn).some(function (e) { return e.candidate; }))); }
  function refDraftAssess(sn) {
    activeSn = sn; activeK = -1; clear(); var r = rng(sn), M = window.QURAN_MOYASSAR, rows = M && M.entries ? M.entries : {};
    refBarSet(sn, null, null, 'Draft assessment'); refTop(); head('Draft assessment (preview only)', sname(sn) + ', ayahs ' + r.from + ' to ' + r.to, function () { show(function () { refJourney(sn); }); });
    var stored = serajStored(sn), srcSentence = stored ? 'Word meanings are the established local source word entries (Al-Muyassar fi al-Gharib), already status candidate and unreviewed; no Seraj candidate is used for this surah.' : 'Word meanings are Seraj candidate wording (QuranEnc, As-Siraj fi Bayan Gharib al-Quran, version 1.0.0).', srcName = stored ? 'source (Gharib)' : 'Seraj candidate';
    var page = curPage, big = (r.to - r.from + 1) > 60;   /* a large unit (whole Al-Baqarah takes about a second) paints a "Building" note first and builds on the next tick; small units stay synchronous */
    function renderAssess() {
    var D = window.QPSerajAssess.build(sn, { from: r.from, to: r.to }, refAll(sn), rows, r.n, QA, QL), marks = {}, box = enBox('div', 'draftbox draftbar'), sts = [];
    var top = el('p', 'note'); top.appendChild(el('strong', '', 'DRAFT assessment, unreviewed, not student-ready')); top.appendChild(document.createTextNode(' · preview only. A teacher can answer it, but nothing here is scored, saved, counted as coverage or mastery, or shown to a child. ' + srcSentence + ' Understanding uses the imported Al-Tafsir al-Muyassar explanation (QuranEnc) exactly as it is. The two tracks are separate and never combined. Marks are kept on this screen only.'));
    box.appendChild(top); var od0 = serajOrder(sn); if (od0) { var onp = el('p', 'note'); onp.appendChild(el('strong', '', od0.label + ' · ')); onp.appendChild(document.createTextNode(od0.note)); box.appendChild(onp); }
    function upd() { sts.forEach(function (x) { x.el.textContent = levelLine(x.items, marks); }); }
    function markRow(it) {
      var row = el('div', 'chips'); row.setAttribute('role', 'radiogroup'); row.setAttribute('aria-label', 'What the teacher saw');
      QA.LEVELS.forEach(function (lv, li) { var c = btn(LV_EN[lv], 'chip lat', function () { marks = QA.mark(marks, it.id, li); Array.prototype.forEach.call(row.children, function (x, xi) { x.setAttribute('aria-checked', String(xi === li)); x.classList.toggle('on', xi === li); }); upd(); }); c.setAttribute('role', 'radio'); c.setAttribute('aria-checked', 'false'); row.appendChild(c); });
      return row;
    }
    function wordItem(it) {
      var w = enBox('div', 'draftitem'), out = el('div', 'draftout'), tag = el('p', 'note'); out.setAttribute('role', 'status');
      tag.appendChild(el('strong', '', 'DRAFT, unreviewed, not student-ready')); tag.appendChild(document.createTextNode(' · type: ' + it.type + ' · ' + it.id)); w.appendChild(tag);
      if (it.type === 'recall_teacher_marked') {
        w.appendChild(el('p', '', 'Ask what this word means, then compare with the source meaning.')); w.appendChild(plain('p', 'big', it.term, 'ar'));
        w.appendChild(btn('Show the source meaning', '', function () { out.textContent = ''; out.appendChild(plain('p', 'big', it.gloss, 'ar')); out.appendChild(el('p', 'note', (srcName === 'Seraj candidate' ? 'Seraj candidate' : 'Source (Gharib)') + ' wording, unreviewed, not approved.')); }));
      } else {
        w.appendChild(el('p', '', 'What does this word mean? Pick the best meaning.')); w.appendChild(plain('p', 'big', it.term, 'ar')); var row = el('div', 'draftchoices');
        it.choices.forEach(function (c) { var b = plain('button', 'chip draftchoice', c.gloss, 'ar'); b.type = 'button'; b.setAttribute('aria-pressed', 'false');
          b.addEventListener('click', function () { Array.prototype.forEach.call(row.children, function (x) { x.setAttribute('aria-pressed', 'false'); x.classList.remove('sel'); }); b.setAttribute('aria-pressed', 'true'); b.classList.add('sel'); out.textContent = '';
            out.appendChild(el('p', 'note', c.own ? 'The source gives this as the meaning of this word.' : 'The source gives this as the meaning of another word (' + c.ref + '). Another meaning can also fit a word, so the teacher decides.')); }); row.appendChild(b); });
        w.appendChild(row);
      }
      w.appendChild(out); return w;
    }
    function track(title, intro, items, render, gapText) {
      var sec = el('section', 'draftsec'); sec.appendChild(el('h4', '', title)); sec.appendChild(el('p', 'note', intro));
      if (!items.length) { var g = el('p', 'note draftgap'); g.appendChild(el('strong', '', 'NOT YET COVERED: ')); g.appendChild(document.createTextNode(gapText)); sec.appendChild(g); return sec; }
      var st = el('p', 'note dimst'); st.setAttribute('role', 'status'); sec.appendChild(st); sts.push({ el: st, items: items });
      items.forEach(function (it) { var q = el('div', 'panel ditem'); q.appendChild(render(it)); q.appendChild(markRow(it)); sec.appendChild(q); }); return sec;
    }
    box.appendChild(track('Track 1: word meanings (separate result)', D.words.shown_words + ' of ' + D.words.eligible_total + ' eligible candidate words in this unit. Terms and meanings are the ' + srcName + ' entries, verbatim; a match question uses only meanings of other words of this surah.', D.words.items, wordItem, 'no candidate word in this unit passes the existing eligibility rule (counted gap, nothing invented).'));
    box.appendChild(track('Track 2: connected understanding (separate result)', D.understanding.shown_ayahs + ' of ' + D.understanding.ayahs_with_items + ' ayahs with an explanation row, spread evenly over this unit; the template rotates match, cloze, explain. All text is the imported explanation, exactly as it is.', D.understanding.items, draftItem, 'no explanation row exists for the ayahs of this unit.'));
    var gp = el('details', 'tentry draftgaps'); gp.appendChild(el('summary', '', 'Recorded gaps and question types the sources cannot support (' + (D.words.gaps.length + D.understanding.gaps.length + D.unsupported.length) + ')'));
    gp.appendChild(el('h4', '', 'Not supported')); var u1 = el('ul'); D.unsupported.forEach(function (x) { var li = el('li'); li.appendChild(el('strong', '', x.type + ': ')); li.appendChild(document.createTextNode(x.why)); u1.appendChild(li); }); gp.appendChild(u1);
    gp.appendChild(el('h4', '', 'Track 1 gaps')); var u2 = el('ul'); D.words.gaps.forEach(function (x) { u2.appendChild(el('li', '', (x.ref ? x.ref + ' · ' + x.type + ': ' : '') + x.why)); }); if (!D.words.gaps.length) u2.appendChild(el('li', '', 'none')); gp.appendChild(u2);
    /* the data keeps ONE gap per ayah (so every skipped ayah is accounted for); the screen groups identical reasons into one line with compact ayah ranges */
    function ranges(a) { var out = [], s = a[0], p = a[0]; for (var i = 1; i <= a.length; i++) { if (a[i] === p + 1) { p = a[i]; continue; } out.push(s === p ? String(s) : s + '-' + p); s = a[i]; p = a[i]; } return out.join(', '); }
    var groups = [], gix = {}; D.understanding.gaps.forEach(function (x) { var k = x.template + '|' + x.why; if (x.ayah && gix[k] !== undefined) groups[gix[k]].ayahs.push(x.ayah); else { gix[k] = groups.length; groups.push({ template: x.template, why: x.why, ayahs: x.ayah ? [x.ayah] : [] }); } });
    gp.appendChild(el('h4', '', 'Track 2 gaps')); var u3 = el('ul'); groups.forEach(function (g) { u3.appendChild(el('li', '', (g.ayahs.length ? (g.ayahs.length > 1 ? 'ayahs ' + ranges(g.ayahs) + ' (' + g.ayahs.length + ')' : 'ayah ' + g.ayahs[0]) + ' · ' : '') + g.template + ': ' + g.why)); }); if (!D.understanding.gaps.length) u3.appendChild(el('li', '', 'none')); gp.appendChild(u3); box.appendChild(gp);
    upd(); add(box); add(btn('Back to the journey', '', function () { show(function () { refJourney(sn); }); }));
    }
    if (big) { var wait = enBox('p', 'note'); wait.setAttribute('role', 'status'); wait.textContent = 'Building the draft assessment for ' + (r.to - r.from + 1) + ' ayahs...'; add(wait); setTimeout(function () { if (curPage !== page) return; try { curPage.removeChild(wait); } catch (e) { /* already gone */ } renderAssess(); }, 30); } else renderAssess();
  }
  /* ---- UNDERSTAND (draft) and MEMORIZATION CONSOLIDATION (draft) for the runtime surahs 1-77 (preview only: preview=1 AND reflesson=1 AND seraj=1). Built ONLY from data already in the repo: the loaded ayah text, the imported Al-Tafsir al-Muyassar rows (QuranEnc, shown exactly as imported) and the Seraj candidate word meanings that pass the existing eligibility rule.
     Nothing is scored, saved, counted as coverage or mastery, approved or shown to a child; no tafsir or meaning is written or changed; every screen says DRAFT, unreviewed, religious-review: required. Reviews are deferred. ---- */
  function consolidateOn(sn) { var s = surah(sn), n = Number(sn); return !!(SERAJ && serajEnabled(sn) && n >= 1 && n <= 77 && window.QPConsolidate && s && (s.ayahs || []).length); }
  function draftFlagBox(sn) {
    var b = enBox('p', 'note mrv-banner'); b.appendChild(el('strong', '', 'DRAFT, unreviewed, not student-ready · religious-review: required · '));
    b.appendChild(document.createTextNode('This has not been reviewed by qualified Islamic scholars, and no teacher has approved it. Preview only: nothing here is scored, saved, counted as coverage or mastery, or shown to a child. The Quran text is shown as loaded from the Quran Foundation (Quran data provided by Quran Foundation.) and is never edited. No tafsir or meaning is written here.'));
    var od = serajOrder(sn); if (od) { var w = el('span', ''); w.appendChild(document.createTextNode(' ')); w.appendChild(el('strong', '', od.label + ' · ')); w.appendChild(document.createTextNode(od.note)); b.appendChild(w); } return b;
  }
  function refUnderstandDraft(sn) {
    activeSn = sn; activeK = -1; clear(); var s = surah(sn), r = rng(sn), cnt = r.to - r.from + 1, all = refAll(sn), i = 0;
    refBarSet(sn, null, null, 'Understand (draft)'); refTop(); head('Understand (draft, preview only)', sname(sn) + ', ayahs ' + r.from + ' to ' + r.to, function () { show(function () { refJourney(sn); }); });
    add(draftFlagBox(sn));
    var inUnit = all.filter(function (e) { return e.ayah >= r.from && e.ayah <= r.to; }), elig = inUnit.filter(QL.eligible), rowsN = 0; for (var a = r.from; a <= r.to; a++) if (qeEntry(sn, a)) rowsN++;
    var sum = enBox('p', 'note'); sum.setAttribute('role', 'status'); sum.textContent = cnt + ' ayahs in this unit; ' + rowsN + ' have an imported explanation row; ' + elig.length + ' eligible word meanings (candidate wording, unreviewed; ' + (inUnit.length - elig.length) + ' source entries do not pass the existing eligibility rule and are not shown).'; add(sum);
    var host = el('div', 'fstep-host'); add(host);
    function draw() {
      var a1 = r.from + i; host.textContent = ''; host.appendChild(pips(i + 1, cnt)); refTop(); refBarSet(sn, null, a1, 'Understand (draft)'); var step = el('div', 'fstep');
      step.appendChild(enBox('p', 'note')).textContent = 'Ayah ' + a1 + ' · ' + (i + 1) + ' of ' + cnt;
      var q = qtext('div', 'ptext', s.ayahs[a1 - 1], true); q.setAttribute('aria-current', 'true'); step.appendChild(q); step.appendChild(ayahHear(sn, a1));
      step.appendChild(qePanel(sn, a1));
      var es = QL.forAyah(all, a1).filter(QL.eligible), wb = enBox('div', 'panel'); wb.appendChild(el('h3', '', 'Word meanings (eligible candidates)'));
      if (!es.length) wb.appendChild(el('p', 'note draftgap', 'No eligible word meaning for this ayah (a counted gap; nothing is invented).'));
      es.forEach(function (e) { var li = el('p', 'big'); li.appendChild(plain('strong', '', e.term, 'ar')); li.appendChild(document.createTextNode(' · ')); li.appendChild(plain('span', '', e.gloss, 'ar')); wb.appendChild(li); });
      if (es.length) wb.appendChild(el('p', 'srcline', es[0].candidate ? es[0].sourceNote : 'Al-Muyassar fi al-Gharib, unreviewed.')); step.appendChild(wb);
      host.appendChild(step);
      host.appendChild(stepNav(i, cnt, function () { i--; draw(); }, function () { i++; draw(); }, function () { show(function () { refJourney(sn); }); }, 'Back to the journey'));
    }
    draw();
  }
  function refConsolidate(sn) {
    activeSn = sn; activeK = -1; clear(); var s = surah(sn), r = rng(sn), B = window.QPConsolidate.build(r.from, r.to, s.ayahs), marks = {};
    refBarSet(sn, null, null, 'Memorization practice (draft)'); refTop(); head('Memorization practice (draft, preview only)', sname(sn) + ', ayahs ' + r.from + ' to ' + r.to, function () { show(function () { refJourney(sn); }); });
    add(draftFlagBox(sn)); add(enBox('p', 'note')).textContent = 'Built from the ayah text of this unit only: no tafsir and no word meaning is used. Marks and answers stay on this screen. These are practice items for a teacher or an older learner, not a test.';
    function tag(kind, id) { var p = enBox('p', 'note'); p.appendChild(el('strong', '', 'DRAFT, unreviewed · ')); p.appendChild(document.createTextNode(kind + ' · ' + id)); return p; }
    function ayahBox(a) { var d = el('div', 'passage'); d.appendChild(enBox('p', 'note')).textContent = 'Ayah ' + a; d.appendChild(qtext('div', 'ptext', s.ayahs[a - 1], true)); return d; }
    function section(title, intro, items, render, gapText) {
      var sec = enBox('section', 'draftsec'); sec.appendChild(el('h4', '', title)); sec.appendChild(el('p', 'note', intro));
      if (!items.length) { var g = el('p', 'note draftgap'); g.appendChild(el('strong', '', 'NOT YET COVERED: ')); g.appendChild(document.createTextNode(gapText)); sec.appendChild(g); return sec; }
      items.forEach(function (it) { var q = enBox('div', 'panel ditem'); q.appendChild(render(it)); sec.appendChild(q); }); return sec;
    }
    function markRow(it) { var row = el('div', 'chips'); row.setAttribute('role', 'radiogroup'); row.setAttribute('aria-label', 'How it went');
      QA.LEVELS.forEach(function (lv, li) { var c = btn(LV_EN[lv], 'chip lat', function () { marks = QA.mark(marks, it.id, li); Array.prototype.forEach.call(row.children, function (x, xi) { x.setAttribute('aria-checked', String(xi === li)); x.classList.toggle('on', xi === li); }); }); c.setAttribute('role', 'radio'); c.setAttribute('aria-checked', 'false'); row.appendChild(c); }); return row; }
    var hideSec = section('Hide and recall', 'The ayah before is the cue. Recall the next ayah first, then reveal it and note how it went.', B.hide, function (it) {
      var w = el('div'); w.appendChild(tag('hide-and-recall', it.id));
      if (it.cue) { w.appendChild(ayahBox(it.cue)); w.appendChild(el('p', '', 'Recall ayah ' + it.ayah + ', the one that follows.')); } else w.appendChild(el('p', '', 'This is the first ayah of the unit. Recall ayah ' + it.ayah + ' from the beginning.'));
      var out = el('div', 'draftout'); out.setAttribute('role', 'status');
      w.appendChild(btn('Reveal the ayah', '', function () { out.textContent = ''; out.appendChild(ayahBox(it.ayah)); out.appendChild(ayahHear(sn, it.ayah)); })); w.appendChild(out); w.appendChild(markRow(it)); return w;
    }, 'the unit has no loaded ayah text.');
    var nextSec = section('Next ayah', 'Pick which ayah comes next. The wrong choices are other ayahs of this unit.', B.next, function (it) {
      var w = el('div'); w.appendChild(tag('next-ayah', it.id)); w.appendChild(ayahBox(it.ayah)); w.appendChild(el('p', '', 'Which ayah comes next?')); var out = el('div', 'draftout'), row = el('div', 'draftchoices'); out.setAttribute('role', 'status');
      it.choices.forEach(function (c) { var b = qtext('button', 'chip draftchoice', s.ayahs[c - 1], true); b.type = 'button'; b.setAttribute('aria-pressed', 'false');
        b.addEventListener('click', function () { Array.prototype.forEach.call(row.children, function (x) { x.setAttribute('aria-pressed', 'false'); x.classList.remove('sel'); }); b.setAttribute('aria-pressed', 'true'); b.classList.add('sel'); out.textContent = ''; out.appendChild(el('p', 'note', c === it.answer ? 'This is the ayah that follows in the loaded text (ayah ' + it.answer + ').' : 'This is not the ayah that follows. The next ayah is ayah ' + it.answer + '.')); if (c !== it.answer) out.appendChild(ayahBox(it.answer)); }); row.appendChild(b); });
      w.appendChild(row); w.appendChild(out); return w;
    }, 'no next-ayah question can be made safely for this unit (see the recorded gaps).');
    var orderSec = section('Order the ayahs', 'Tap the ayahs in the order they come in the surah, then check.', B.order, function (it) {
      var w = el('div'); w.appendChild(tag('order-the-ayahs', it.id)); w.appendChild(el('p', '', 'Put these ' + it.ayahs.length + ' ayahs in order.')); var picked = [], row = el('div', 'draftchoices'), out = el('div', 'draftout'), bs = []; out.setAttribute('role', 'status');
      var chk = btn('Check the order', '', function () { var ok = picked.join(',') === it.ayahs.join(','); out.textContent = ''; out.appendChild(el('p', 'note', ok ? 'This matches the order in the loaded text.' : 'This is different from the order in the loaded text. The text order is ayahs ' + it.ayahs.join(', ') + '.')); }); chk.disabled = true;
      var again = btn('Start again', '', function () { picked.length = 0; bs.forEach(function (x) { x.b.disabled = false; x.b.classList.remove('sel'); x.badge.textContent = ''; }); chk.disabled = true; out.textContent = ''; });
      it.shuffled.forEach(function (a) { var b = qtext('button', 'chip draftchoice', s.ayahs[a - 1], true), badge = el('span', 'note'); b.type = 'button'; b.appendChild(badge); bs.push({ b: b, badge: badge });
        b.addEventListener('click', function () { if (picked.indexOf(a) >= 0) return; picked.push(a); b.disabled = true; b.classList.add('sel'); badge.textContent = ' (' + picked.length + ')'; chk.disabled = picked.length !== it.ayahs.length; }); row.appendChild(b); });
      w.appendChild(row); var ctl = el('div', 'row'); ctl.appendChild(chk); ctl.appendChild(again); w.appendChild(ctl); w.appendChild(out); return w;
    }, 'no order question can be made safely for this unit (see the recorded gaps).');
    add(hideSec); add(nextSec); add(orderSec);
    var gp = enBox('details', 'tentry draftgaps'); gp.appendChild(el('summary', '', 'Recorded gaps and what is not built (' + (B.gaps.length + B.unsupported.length) + ')'));
    var u1 = el('ul'); B.unsupported.forEach(function (x) { var li = el('li'); li.appendChild(el('strong', '', x.type + ': ')); li.appendChild(document.createTextNode(x.why)); u1.appendChild(li); }); gp.appendChild(u1);
    var u2 = el('ul'); B.gaps.forEach(function (x) { u2.appendChild(el('li', '', x.type + (x.ayah ? ' · ayah ' + x.ayah : '') + ': ' + x.why)); }); if (!B.gaps.length) u2.appendChild(el('li', '', 'no gaps')); gp.appendChild(u2); add(gp);
    add(btn('Back to the journey', '', function () { show(function () { refJourney(sn); }); }));
  }
  /* ---- MEANING REVIEW (preview only: preview=1 AND reflesson=1 AND seraj=1; go=meanings:SN). One candidate word at a time, with its ayah, the Seraj meaning verbatim and its source reference; the teacher records accept / needs change / reject (+ an optional short note).
     A decision is a recorded OPINION ONLY, kept in this browser under its own key (QPSerajReview.KEY) and exportable as JSON. It never changes a candidate, eligibility, review status, score, mastery, coverage or anything a student sees. See seraj-review-core.js. ---- */
  var mrvKey = null;
  function mrvOffKeys() { if (mrvKey) { if (document.removeEventListener) document.removeEventListener('keydown', mrvKey); mrvKey = null; } }
  /* a stored surah (78-114) is reviewed on its established local SOURCE word entries (Al-Muyassar fi al-Gharib, the vocabulary drafts' own source, status candidate), in the same shape as a Seraj chunk. Built in memory from the local data: nothing is fetched, written or edited. */
  function gharibChunk(sn) {
    var all = refAll(sn), its = QA.vocabCandidates(sn, all), env = {}; all.forEach(function (e) { env['voc:' + e.ref] = { seraj_ref: 'Al-Muyassar fi al-Gharib, local source entries (data key gharib), ayah ' + e.ayah + ', entry ' + e.seg, pair_line: null }; });
    return { source: 'gharib', source_draft_sha256: '', words: all.map(function (e) { return { ref: e.ref, surah: sn, ayah: e.ayah, term: e.term, gloss: e.gloss }; }), items: its, envelope: env };
  }
  function refMeaningReview(sn) {
    var stored = serajStored(sn);
    activeSn = sn; activeK = -1; clear(); var page = curPage, C = window.QPSerajReview, chunk = stored ? gharibChunk(sn) : SERAJ_CH[String(sn)]; mrvOffKeys();
    refBarSet(sn, null, null, 'Meaning review'); refTop(); head('Meaning review (preview only)', sname(sn) + ' (' + sn + ')', function () { mrvOffKeys(); show(refUnitSetup); });
    var banner = enBox('p', 'note mrv-banner'); banner.appendChild(el('strong', '', 'RECORDS A TEACHER OPINION ONLY · ')); banner.appendChild(document.createTextNode(C.NOTICE)); add(banner);
    if (!chunk || !chunk.words || !chunk.words.length) { var em = enBox('p', 'note'); em.setAttribute('role', 'status'); em.textContent = stored ? 'There are no source word entries to review for this surah (the local Gharib source lists none for it: a counted gap, nothing invented). Nothing can be decided, and nothing was changed.' : 'There are no candidates to review for this surah (the candidate file could not be loaded or is empty). Nothing can be decided, and nothing was changed.'; add(em); return; }
    var info = {}; refAll(sn).forEach(function (e) { info[e.ref] = e; });
    function why(ref) { var e = info[ref]; if (!e) return 'its ayah text is not loaded here'; if (QL.eligible(e)) return null; return e.termWords > QL.MAX_TERM_WORDS ? 'its term has more than two words' : (e.termWords >= e.ayahWords ? 'its term is the whole ayah' : 'its meaning is empty'); }
    var items = C.items(sn, chunk, why), st = C.load(function (k) { return safe.get(k); }), idx = C.resumeIndex(st, sn, items), saveOk = true, host = el('div', 'mrv'), noteEl = null;
    function persist(next) { st = next; C.save(function (k, v) { safe.set(k, v); }, st); saveOk = safe.get(C.KEY) === JSON.stringify(st); }
    function go(i) { idx = Math.max(0, Math.min(items.length - 1, i)); persist(C.setPos(st, sn, idx)); draw(); }
    function decide(ch) { var it = items[idx]; if (it.skipped) return; persist(C.decide(st, it, ch, noteEl ? noteEl.value : (st.decisions[it.id] ? st.decisions[it.id].note : ''))); draw(); }
    function exportBox(pr) {
      var box = el('div', 'panel mrv-export'), total = Object.keys(st.decisions).length, out = el('div'), mine = Object.keys(st.decisions).filter(function (k) { return st.decisions[k].surah === sn; }).length;
      box.appendChild(enBox('h3', '')).textContent = 'Export my decisions'; box.appendChild(el('p', 'note', 'Saved only in this browser. Export gives a JSON file you can send back; it contains your opinions, not the candidates.'));
      if (!total) box.appendChild(el('p', 'note mrv-empty', 'No decisions recorded yet: nothing to export.'));
      function show1(doc, name) {
        out.textContent = ''; var json = C.exportJSON(doc), ta = el('textarea'); ta.readOnly = true; ta.value = json; ta.setAttribute('aria-label', 'Exported decisions, JSON'); ta.rows = 10; out.appendChild(el('p', 'note', doc.decisions.length + ' decision(s) in this export (' + doc.scope + ').')); out.appendChild(ta);
        if (typeof Blob !== 'undefined' && typeof URL !== 'undefined' && URL.createObjectURL) { var a = el('a', 'btn', 'Save as file (' + name + ')'); a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' })); a.download = name; out.appendChild(a); }
      }
      var meta = { attribution: stored ? 'Al-Muyassar fi al-Gharib, local source entries (' + ((DATA.sources && DATA.sources.gharib) || 'source string not available') + ')' : 'QuranEnc, Arabic Language - Meanings of Words (arabic_seraj), version 1.0.0 (terms on record second-hand; no licence approval asserted)', sha: chunk.source_draft_sha256 || '' };
      var b1 = btn('Export this surah (' + mine + ')', '', function () { show1(C.exportDoc(st, sn, meta), 'seraj-meaning-review-surah-' + ('00' + sn).slice(-3) + '.json'); }), b2 = btn('Export all decisions on this device (' + total + ')', '', function () { show1(C.exportDoc(st, null, meta), 'seraj-meaning-review-all.json'); });
      if (!total) { b1.disabled = true; b2.disabled = true; } var row = el('div', 'mrv-nav'); row.appendChild(b1); row.appendChild(b2); box.appendChild(row); box.appendChild(out); return box;
    }
    function draw() {
      host.textContent = ''; var it = items[idx], pr = C.progress(st, items), cur = st.decisions[it.id]; noteEl = null;
      var prog = enBox('p', 'note mrv-progress'); prog.setAttribute('role', 'status'); prog.textContent = 'Reviewed ' + pr.reviewed + ' of ' + pr.total + (pr.skipped ? ' (' + pr.skipped + ' skipped: not reviewable)' : '') + ' · accept ' + pr.counts.accept + ', needs change ' + pr.counts.change + ', reject ' + pr.counts.reject; host.appendChild(prog);
      var bar = el('div', 'mrv-bar'), fill = el('div', 'mrv-fill'); fill.style.width = (pr.total ? Math.round(100 * pr.reviewed / pr.total) : 0) + '%'; bar.appendChild(fill); bar.setAttribute('aria-hidden', 'true'); host.appendChild(bar);
      if (!saveOk) host.appendChild(enBox('p', 'note')).textContent = 'Could not save in this browser (storage is blocked): decisions are kept for this visit only.';
      var card = el('div', 'panel mrv-card'); card.appendChild(enBox('p', 'note')).textContent = 'Item ' + (idx + 1) + ' of ' + items.length + ' · ayah ' + it.ayah + ' · word ' + it.id;
      var s = surah(sn); if (s && s.ayahs && s.ayahs[it.ayah - 1]) { card.appendChild(enBox('p', 'note')).textContent = 'The ayah (Quran Foundation text, shown as loaded):'; card.appendChild(qtext('div', 'ptext mrv-ayah', s.ayahs[it.ayah - 1], true)); }
      card.appendChild(enBox('p', 'note')).textContent = 'Word, exactly as in the source:'; card.appendChild(plain('p', 'big mrv-term', it.term, 'ar'));
      card.appendChild(enBox('p', 'note')).textContent = stored ? 'Meaning (source wording, Gharib, unchanged):' : 'Meaning (Seraj wording, unchanged):'; card.appendChild(plain('p', 'big mrv-meaning', it.meaning, 'ar'));
      card.appendChild(enBox('p', 'note srcline')).textContent = 'Source: ' + (it.source_ref || '(none)') + (it.seraj_ref ? ' | ' + it.seraj_ref : '') + (it.pair_line ? ', pair line ' + it.pair_line : '') + ' | status: ' + (it.status || '(none)') + ' (unreviewed)';
      if (it.skipped) { var sk = enBox('p', 'note mrv-skip'); sk.setAttribute('role', 'status'); sk.appendChild(el('strong', '', 'SKIPPED: ')); sk.appendChild(document.createTextNode(it.skipped + '. No decision can be recorded for this item.')); card.appendChild(sk); }
      else {
        var ni = el('input'); ni.type = 'text'; ni.maxLength = C.NOTE_MAX; ni.setAttribute('aria-label', 'Optional short note (up to ' + C.NOTE_MAX + ' characters)'); ni.setAttribute('placeholder', 'Optional short note'); ni.value = cur ? cur.note : ''; noteEl = ni;
        ni.addEventListener('input', function () { var c2 = st.decisions[it.id]; if (c2) persist(C.decide(st, it, c2.choice, ni.value)); });   /* a note typed after a choice updates that decision in place (no redraw: the cursor stays) */
        var ch = el('div', 'mrv-choices'); ch.setAttribute('role', 'group'); ch.setAttribute('aria-label', 'Your opinion on this meaning');
        C.CHOICES.forEach(function (c, ci) { var on = !!(cur && cur.choice === c), b = el('button', 'btn big mrv-choice mrv-' + c + (on ? ' sel' : ''), (on ? '✓ ' : '') + C.LABEL[c] + ' (' + ['A', 'C', 'R'][ci] + ')'); b.type = 'button'; b.setAttribute('aria-pressed', String(on)); b.addEventListener('click', function () { decide(c); }); ch.appendChild(b); });
        card.appendChild(ch); card.appendChild(ni);
        if (cur) { card.appendChild(enBox('p', 'note')).textContent = 'Recorded on this device (' + cur.t + '). It is an opinion only.'; card.appendChild(btn('Clear this decision', '', function () { persist(C.clear(st, it.id)); draw(); })); }
      }
      var nav = el('div', 'mrv-nav'); var pv = btn('Previous', '', function () { go(idx - 1); }), nx = btn('Next', '', function () { go(idx + 1); }), nu = btn('Next unreviewed', 'a', function () { var j = C.nextUnreviewed(st, items, idx); if (j < 0) j = C.nextUnreviewed(st, items, -1); if (j >= 0) go(j); });
      if (idx === 0) pv.disabled = true; if (idx === items.length - 1) nx.disabled = true; if (C.nextUnreviewed(st, items, -1) < 0) nu.disabled = true; nav.appendChild(pv); nav.appendChild(nx); nav.appendChild(nu); card.appendChild(nav);
      var hint = enBox('p', 'note mrv-keys'); hint.textContent = 'Keyboard (desktop): A accept, C needs change, R reject, N or right arrow next, P or left arrow previous, U next unreviewed. Not active while typing a note.'; card.appendChild(hint);
      host.appendChild(card); host.appendChild(exportBox(pr));
    }
    mrvKey = function (ev) {
      if (curPage !== page) { mrvOffKeys(); return; } var tg = ev.target && ev.target.tagName; if (tg === 'INPUT' || tg === 'TEXTAREA' || tg === 'SELECT' || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      var k = String(ev.key || '').toLowerCase(), map = { a: 'accept', c: 'change', r: 'reject' };
      if (map[k]) { if (ev.preventDefault) ev.preventDefault(); decide(map[k]); } else if (k === 'n' || k === 'arrowright') go(idx + 1); else if (k === 'p' || k === 'arrowleft') go(idx - 1); else if (k === 'u') { var j = C.nextUnreviewed(st, items, idx); if (j < 0) j = C.nextUnreviewed(st, items, -1); if (j >= 0) go(j); }
    };
    if (document.addEventListener) document.addEventListener('keydown', mrvKey);
    add(host); draw();
  }
  function repeatPanel(sn, r) {
    var box = enBox('div', 'panel draftbar'), status = el('p', 'note'), stopped = true; status.setAttribute('role', 'status');
    box.appendChild(el('h3', '', 'Repetition (memorization practice, preview only)')); box.appendChild(el('p', 'note', 'Repeats the existing recitation audio so the child can listen and say it along. The teacher judges memorization; nothing is scored or saved.'));
    var sel = el('select'); sel.setAttribute('aria-label', 'Which ayahs'); var o0 = el('option', 'Every ayah of this unit, in order'); o0.value = 'all'; sel.appendChild(o0);
    for (var a = r.from; a <= r.to; a++) { var o = el('option', 'Ayah ' + a); o.value = String(a); sel.appendChild(o); }
    var times = el('select'); times.setAttribute('aria-label', 'Repetitions of each ayah'); REPS.forEach(function (n) { var o = el('option', 'Each ayah ' + n + ' times'); o.value = String(n); times.appendChild(o); });
    function step(seq, i, reps) {
      if (stopped || i >= seq.length) { status.textContent = stopped ? 'Stopped.' : 'Done: each ayah repeated ' + reps + ' times.'; stopped = true; return; }
      status.textContent = 'Ayah ' + seq[i].a + ', repetition ' + seq[i].k + ' of ' + reps + ' (' + (i + 1) + ' of ' + seq.length + ')';
      playAyah(sn, seq[i].a, function () { step(seq, i + 1, reps); });
    }
    var go = btn('Start', 'a', function () {
      var list = [], one = Number(sel.value); if (!sel.value || sel.value === 'all' || !(one >= r.from && one <= r.to)) { for (var x = r.from; x <= r.to; x++) list.push(x); } else list.push(one);   /* anything but a valid ayah of this unit means every ayah */
      var reps = REPS.indexOf(Number(times.value)) >= 0 ? Number(times.value) : REPS[0], seq = []; list.forEach(function (x) { for (var k = 1; k <= reps; k++) seq.push({ a: x, k: k }); }); stopped = false; step(seq, 0, reps);
    });
    var stop = btn('Stop', '', function () { stopped = true; stopAudio(); status.textContent = 'Stopped.'; });
    var row = el('div', 'row'); [sel, times, go, stop].forEach(function (x) { row.appendChild(x); }); box.appendChild(row); box.appendChild(status); return box;
  }
  var refStart = null, refbar = null;
  if (REF_MODE) { document.body.classList.add('ref'); refbar = el('div', 'refbar'); refbar.setAttribute('role', 'status'); var shEl = document.getElementById('shell'); if (shEl && document.body.insertBefore) document.body.insertBefore(refbar, shEl); }
  /* the strip above the scrolling area: where we are (surah, ayah reference, stage) and that this is reference-only, pending-review content */
  function refBarSet(sn, k, ayah, label) {
    if (!refbar) return; refbar.textContent = '';
    if (sn !== null && sn !== undefined && DATA.surahs[sn]) refbar.appendChild(el('span', 'rb-where', sname(sn) + ' \u00B7 ' + sn + (ayah ? ':' + ayah : '') + (label ? ' \u00B7 ' + label : (k !== null && k !== undefined ? ' \u00B7 ' + (k + 1) + '. ' + t('s' + (k + 1)) : ''))));
    var home = el('a', 'rb-home', t('rehearsalLink')); home.setAttribute('href', '../rehearsal/index.html'); refbar.appendChild(home);   /* a stable way back to the teacher's rehearsal page */
    refbar.appendChild(el('span', 'rb-pend', t('refOnly')));
  }
  /* SERAJ CANDIDATE WORDS (PREVIEW ONLY: preview=1 AND reflesson=1 AND seraj=1). Surahs 1-77 have no Gharib word entries; their word entries can come from the Seraj CANDIDATE chunk (data/seraj-candidates/NNN.json, built offline from the immutable draft).
     Nothing is requested without the flag. The candidates pass through the SAME eligibility rules as every other entry (QL.eligible: at most two words, shorter than the ayah, non-empty meaning); none is approved, reviewed or counted as reviewed coverage. A failed fetch leaves the surah exactly as it was. */
  var SERAJ = REF_MODE && params.seraj === '1', SERAJ_CH = {};
  function serajLoad(sn, done) { done(); }   /* offline build: the Seraj candidate chunks are a review tool, not shipped, never requested */
  function serajEntries(sn) {
    var c = SERAJ_CH[String(sn)], s = surah(sn); if (!c || !s) return [];
    return c.words.map(function (w) {
      var i = w.ayah - 1, aw = s.words && s.words[i] ? s.words[i].length : String((s.ayahs || [])[i] || '').split(/\s+/).filter(Boolean).length;
      return { ref: w.ref, sn: Number(sn), ayah: w.ayah, seg: Number(w.ref.split('#')[1]), term: w.term, gloss: w.gloss, termWords: String(w.term).split(/\s+/).filter(Boolean).length, ayahWords: aw, candidate: true,
        sourceNote: 'Candidate wording from QuranEnc, Arabic Language - Meanings of Words (As-Siraj fi Bayan Gharib al-Quran), version 1.0.0. Unreviewed, not approved.' };
    });
  }
  function serajBanner(all) {
    if (!SERAJ || !all.some(function (e) { return e.candidate; })) return null;
    var b = enBox('p', 'note'); b.appendChild(el('strong', '', 'CANDIDATE words, unreviewed, not student-ready')); b.appendChild(document.createTextNode(' · preview only. The word meanings in this unit are Seraj candidate wording (QuranEnc, As-Siraj fi Bayan Gharib al-Quran, version 1.0.0). No teacher or scholar has approved them, and they are never counted as reviewed coverage.')); return b;
  }
  function refAll(sn) { var base = QL.parse(sn, surah(sn)); return SERAJ && !base.length ? serajEntries(sn) : base; }
  function refVisualTarget() { var k = Object.keys(window.QURAN_LEX_VISUALS || {}).filter(function (r) { return DATA.surahs[parseInt(r, 10)]; })[0]; return k ? { sn: parseInt(k, 10), ayah: parseInt(k.split(':')[1], 10) } : null; }
  function entryFace(e) { return { term: e.term, gloss: e.gloss, lang: 'ar', ref: e.ref, visual: (QL.visualFor(e, window.QURAN_LEX_VISUALS) || {}).visual }; }
  function ayahHear(sn, a) { var b = iconBtn('speaker', t('hearAyahOnly'), function () { playAyah(sn, a); }); b.classList.add('round'); return b; }

  function refTop() { var sh = document.getElementById('shell'); if (sh) sh.scrollTop = 0; }
  function refLook(node) { if (node && node.scrollIntoView) node.scrollIntoView({ block: 'nearest' }); }
  function refDetails(sn, rd) {
    var d = el('details', 'revdet'); d.appendChild(el('summary', '', t('revDetails'))); var b = el('div', 'revbody');
    if (rd.mechanics) { b.appendChild(el('p', 'note', t('revNoEntry'))); b.appendChild(el('h4', '', t('revPractice'))); b.appendChild(el('p', 'note', t('matchNoCert'))); d.appendChild(b); return d; }
    b.appendChild(el('p', 'note', t('revState'))); b.appendChild(el('h4', '', t('revPractice'))); b.appendChild(el('p', 'note', t('matchNoCert')));
    if (rd.target.candidate) {   /* Seraj candidate wording: its own source and an honest rights note, never the Gharib attribution */
      b.appendChild(el('h4', '', t('revSource'))); b.appendChild(el('p', 'note', rd.target.sourceNote));
      b.appendChild(el('h4', '', t('revRights'))); b.appendChild(el('p', 'note', 'Not confirmed. The QuranEnc terms are on record only second-hand (2026-11-23); no licence approval is asserted.'));
    } else {
    b.appendChild(el('h4', '', t('revSource'))); b.appendChild(sourceLine('gharib')); b.appendChild(el('p', 'note', (DATA.sources && DATA.sources.gharib) || ''));
    b.appendChild(el('h4', '', t('revRights'))); b.appendChild(el('p', 'note', (DATA.sources && DATA.sources.gharib && /licence/.test(DATA.sources.gharib)) ? DATA.sources.gharib.slice(DATA.sources.gharib.indexOf('licence')) : '—'));
    }
    b.appendChild(el('h4', '', t('revTarget'))); var tl = el('p', 'big'); tl.appendChild(document.createTextNode(rd.target.ref + ' · ')); tl.appendChild(plain('strong', '', rd.target.term, 'ar')); tl.appendChild(document.createTextNode(' · ')); tl.appendChild(plain('span', '', rd.target.gloss, 'ar')); b.appendChild(tl);
    if (rd.teacherLed) b.appendChild(el('p', 'note', t('revWhyLed')));
    else { b.appendChild(el('h4', '', t('revChoices'))); rd.choices.forEach(function (c) { var p = el('p', 'big'); p.appendChild(document.createTextNode(c.ref + ' · ')); p.appendChild(plain('span', '', c.text, 'ar')); b.appendChild(p); }); b.appendChild(el('p', 'note', t('revRule'))); }
    d.appendChild(b); return d;
  }
  function refRounds(sn, all, V, onBack, onDone) {
    var pool = all.filter(function (e) { return QL.eligible(e) && e.gloss.length <= QL.MAX_GLOSS; }), ts = QL.matchSet(all, V, 4);
    if (!ts.length) {   /* nothing suitable for this surah: the clearly labelled neutral mechanics example, kept apart from Quran content */
      var nm = { ball: t('mechBall'), cup: t('mechCup') }, mk = function (w, other) { return { target: { term: nm[w], lang: LANG, visual: w, alt: nm[w], gloss: '' }, choices: [{ visual: w, alt: nm[w], correct: true }, { visual: other, alt: nm[other], correct: false }], mechanics: true }; };
      return WC.rounds({ rounds: [mk('ball', 'cup'), mk('cup', 'ball')], mechanics: true, onBack: onBack, onDone: onDone, doneLabel: t('nextUnderstand'), top: refTop, scrollTo: refLook, details: function (rd) { return refDetails(sn, rd); } });
    }
    var rounds = QL.roundsFor(ts, pool).map(function (r) {
      var e = r.target, face = { term: e.term, gloss: e.gloss, lang: 'ar', ref: e.ref, refText: e.sn + ':' + e.ayah, ayah: e.ayah, visual: (QL.visualFor(e, V) || {}).visual, glyph: glyphFor(e.ref), candidate: e.candidate, sourceNote: e.sourceNote };
      var ch = [{ text: e.gloss, lang: 'ar', correct: true, ref: e.ref }].concat(r.distractors.map(function (x) { return { text: x.gloss, lang: 'ar', correct: false, ref: x.ref }; }));
      return { target: face, choices: ch, teacherLed: r.teacherLed };
    });
    return WC.rounds({ rounds: rounds, onBack: onBack, onDone: onDone, doneLabel: t('nextUnderstand'), top: refTop, scrollTo: refLook, details: function (rd) { return refDetails(sn, rd); } });
  }
  function refStage2(sn) {
    var mode = refSub || 'all'; refSub = null;
    var s = surah(sn), r = rng(sn), V = window.QURAN_LEX_VISUALS, cnt = r.to - r.from + 1, all = refAll(sn).filter(function (e) { return e.ayah >= r.from && e.ayah <= r.to; });
    var total = mode === 'practice' ? 1 : (mode === 'words' ? cnt : cnt + 1), i = 0;
    if (refStart && refStart.sn === sn && mode !== 'practice') { i = Math.max(0, Math.min(cnt - 1, refStart.ayah - r.from)); refStart = null; }
    var host = el('div', 'fstep-host'); add(host);
    function toUnderstand() { refOpen(sn, 4); }
    function draw() {
      var rounds = mode === 'practice' || (mode === 'all' && i === cnt), a1 = r.from + i;
      host.textContent = ''; refTop(); var step = el('div', 'fstep'); refBarSet(sn, 1, rounds ? null : a1, mode === 'practice' ? t('jStep3') : null); if (!rounds) host.appendChild(pips(i + 1, cnt));
      if (!rounds) {
        step.appendChild(qtext('div', 'ptext', s.ayahs[a1 - 1], true)); step.appendChild(ayahHear(sn, a1)); if (!QL.WORD_AUDIO) step.appendChild(el('p', 'note', t('noWordAudio')));
        var gb0 = gapBanner(all); if (gb0) step.appendChild(gb0); var sb0 = serajBanner(all); if (sb0) step.appendChild(sb0);
        var es = QL.forAyah(all, a1), detail = el('div', 'wdetail');
        if (es.length) {
          var row = el('div', 'chips fchips'); row.setAttribute('dir', 'rtl');
          es.forEach(function (e) { var c = plain('button', 'chip', e.term, 'ar'); c.type = 'button'; c.setAttribute('aria-pressed', 'false');
            c.addEventListener('click', function () {
              Array.prototype.forEach.call(row.children, function (x) { x.setAttribute('aria-pressed', 'false'); x.classList.remove('sel'); }); c.setAttribute('aria-pressed', 'true'); c.classList.add('sel'); detail.textContent = '';
              var nxBtn = null;
              detail.appendChild(WC.card(e, V, { onReveal: function (wrap) {   /* after the reveal: one obvious next action */
                if (nxBtn) return; nxBtn = btn(t(mode === 'words' ? 'nextPractice' : 'nextMatch'), 'a big wnext', function () { if (mode === 'words') refOpen(sn, 3); else { i = cnt; draw(); } }); wrap.appendChild(nxBtn); } }));
            });
            row.appendChild(c); });
          step.appendChild(row); step.appendChild(detail);
        } else {
          var bx = el('div', 'panel'); bx.appendChild(el('p', 'note', t('noLexEntries'))); bx.appendChild(el('p', 'big', t('findWord'))); bx.appendChild(el('p', 'note', t('recogNote')));
          var wr = el('div', 'chips fchips'); wr.setAttribute('dir', 'rtl');
          (s.words && s.words[a1 - 1] || L.splitWords(s.ayahs[a1 - 1])).forEach(function (w) { var c = plain('button', 'chip', w, 'ar'); c.type = 'button'; c.setAttribute('aria-pressed', 'false'); c.addEventListener('click', function () { Array.prototype.forEach.call(wr.children, function (x) { x.setAttribute('aria-pressed', 'false'); x.classList.remove('sel'); }); c.setAttribute('aria-pressed', 'true'); c.classList.add('sel'); }); wr.appendChild(c); });
          bx.appendChild(wr); step.appendChild(bx);
          if (!refAll(sn).some(QL.eligible)) { var gp = el('details', 'revdet'); gp.appendChild(el('summary', '', t('revDetails'))); var gb = el('div', 'revbody'); gb.appendChild(el('p', 'note', t('vocabGap'))); gp.appendChild(gb); step.appendChild(gp); }
          var vt = refVisualTarget(); if (vt && vt.sn !== sn && !all.some(function (e) { return QL.visualFor(e, V); })) {
            step.appendChild(btn(t('pictureExample', { s: title(vt.sn), a: vt.ayah }), '', function () { REFU = null; refStart = { sn: vt.sn, ayah: vt.ayah }; show(function () { stageView(vt.sn, 1); }); })); }
        }
      } else {
        var gb1 = gapBanner(all); if (gb1) step.appendChild(gb1); var sb1 = serajBanner(all); if (sb1) step.appendChild(sb1);
        step.appendChild(el('h3', 'rtitle', t('matchTitle')));
        step.appendChild(refRounds(sn, all, V, function (rd) {
          if (mode === 'practice') { refStart = { sn: sn, ayah: rd.target.ayah || r.from }; refSub = 'words'; show(function () { stageView(sn, 1); }); }
          else { i = rd.mechanics || !rd.target.ayah ? cnt - 1 : rd.target.ayah - r.from; draw(); } }, toUnderstand));
      }
      host.appendChild(step);
      if (!rounds) host.appendChild(stepNav(i, mode === 'words' ? cnt : total, function () { i--; draw(); }, function () { i++; draw(); }, function () { if (mode === 'words') refOpen(sn, 3); else toUnderstand(); }, t(mode === 'words' ? 'nextPractice' : 'nextUnderstand')));
    }
    draw();
  }
  function refStage3(sn) {
    var r = rng(sn), start = null;
    if (refStart && refStart.sn === sn) { start = refStart.ayah; refStart = null; }
    understandFlow({ sn: sn, from: r.from, to: r.to, hs: hadithIn(sn), ents: refAll(sn), ref: true, start: start, finish: function () { refOpen(sn, 5); }, finishLabel: t('nextFinal'), backLabel: t('backToWords'), backFn: function () { refOpen(sn, 2); } });
  }

  /* ---- the reference journey: recite/memorize -> words -> practice -> understand -> final check, for the whole surah or ONE teacher-chosen ayah range ---- */
  function isLong(sn) { var s = DATA.surahs[sn]; return !!(s && s.ayahs.length > 50); }   /* a long surah: 51+ ayahs */
  function refStage1(sn) {
    var s = surah(sn), r = rng(sn), nums = []; refBarSet(sn, 0); for (var a1 = r.from; a1 <= r.to; a1++) nums.push(a1);
    add(el('p', 'note', t('recNote')));
    if (isLong(sn)) {
      /* a LONG surah (registered with quarter-hizb metadata) follows its own unit system and is listened to ayah by ayah through the whole loaded unit r.from..r.to (from the loaded text, never an assumed size).
         Audio starts only on a tap, so a recording that fails or is slow never blocks reading; Next stops at the unit's last ayah with a clear end state. The stage buttons below are unchanged. Short surahs keep the list. */
      var host = el('div', 'fstep-host'), pos = 0, cnt = nums.length; add(host);
      var draw = function () {
        var a1 = r.from + pos; host.textContent = ''; refTop(); refBarSet(sn, 0, a1); host.appendChild(pips(pos + 1, cnt));
        var step = el('div', 'fstep'); step.appendChild(el('p', 'note', t('ayahNo', { n: a1 }) + ' \u00B7 ' + (pos + 1) + ' ' + t('of') + ' ' + cnt));
        var q = qtext('div', 'ptext', s.ayahs[a1 - 1], true); q.setAttribute('aria-current', 'true'); step.appendChild(q); step.appendChild(ayahHear(sn, a1));
        if (pos === cnt - 1) step.appendChild(el('p', 'note unitend', t('next2')));
        host.appendChild(step);
        var nav = el('div', 'fnav'), pv = iconBtn('back', t('prev'), function () { pos--; draw(); }, true), nx = btn(t('next'), 'a big', function () { pos++; draw(); });
        pv.disabled = pos === 0; nx.disabled = pos === cnt - 1; nav.appendChild(pv); nav.appendChild(nx); host.appendChild(nav);
      };
      draw();
    } else {
      var list = el('div', 'ayahs');
      nums.forEach(function (a1) { var b = el('button', 'ayah'); b.type = 'button'; b.appendChild(el('span', 'num', String(a1))); b.appendChild(qtext('span', 'txt', s.ayahs[a1 - 1], true)); b.appendChild(icon('speaker')); b.setAttribute('aria-label', t('hearAyahOnly') + ' ' + a1); b.addEventListener('click', function () { playAyah(sn, a1); }); list.appendChild(b); });
      add(list);
    }
    if (DRAFTS) add(repeatPanel(sn, r));
    var row = el('div', 'rnext');
    row.appendChild(btn(t('nextWords'), 'a big rnx', function () { refOpen(sn, 2); }));
    row.appendChild(btn(t('recMemorize'), '', function () {
      var unit = { key: 'u', label: t('unitHere', { s: sname(sn), a: r.from, b: r.to }), text: nums.map(function (x) { return s.ayahs[x - 1]; }).join(' '), nums: nums, full: true };
      hideUnit(sn, unit, { minLevel: 0, onBack: function () { show(function () { stageView(sn, 0); }); }, onSaid: function () { show(function () { stageView(sn, 0); }); } });
    }));
    add(row);
  }
  function refCounts(sn) {
    var r = rng(sn), all = refAll(sn).filter(function (e) { return e.ayah >= r.from && e.ayah <= r.to; }), V = window.QURAN_LEX_VISUALS;
    return { n: r.to - r.from + 1, w: all.filter(QL.eligible).length, u: QA.hadithItems(sn, hadithIn(sn), r.to).length, p: all.filter(function (e) { return QL.eligible(e) && QL.visualFor(e, V); }).length };
  }
  var RUB_NOTE = "Provisional navigation by quarter-hizb (rub') from the Quran Foundation verse data, pending teacher approval. It is not settled pedagogy.";
  function refJourney(sn) {
    activeSn = sn; activeK = -1; clear(); var r = rng(sn), db = refDB(), c = refCounts(sn); refBarSet(sn, null);
    if (!db.unit || db.unit.sn !== sn || db.unit.from !== r.from || db.unit.to !== r.to) { db.unit = { sn: sn, from: r.from, to: r.to }; db.pos = null; refPut(db); }   /* choosing a unit is itself saved, so resume works even before a step is opened */
    head(t('jTitle'), t('unitHere', { s: sname(sn), a: r.from, b: r.to }), function () { show(refUnitSetup); });
    add(el('p', 'note', t('jContent', { n: c.n, w: c.w, u: c.u, p: c.p }))); if (!c.w) add(el('p', 'note', t('jNoWords'))); var sbj = serajBanner(refAll(sn)); if (sbj) add(sbj);
    if (DRAFTS) add(coveragePanel(sn, r, c));
    var ru = surah(sn).rubUnits;
    if (ru && ru.length > 1) {   /* provisional navigation by quarter-hizb (rub'), from the Quran Foundation verse data; pending teacher approval, not settled pedagogy */
      var rb = el('div', 'panel'); rb.setAttribute('lang', 'en'); rb.setAttribute('dir', 'ltr'); rb.appendChild(el('p', 'note', RUB_NOTE)); var rc = el('div', 'chips');   /* English-only provisional text (kept out of the shared string files) */
      function chip(label, f, to2) { var on = r.from === f && r.to === to2, b = el('button', 'chip lat' + (on ? ' sel' : ''), label); b.type = 'button'; b.setAttribute('aria-pressed', String(on)); b.addEventListener('click', function () { REFU = { sn: sn, from: f, to: to2 }; show(function () { refJourney(sn); }); }); rc.appendChild(b); }
      chip('Whole surah', 1, r.n); ru.forEach(function (u, i) { chip('Part ' + (i + 1) + ': ayahs ' + u.from + '-' + u.to, u.from, u.to); }); rb.appendChild(rc); add(rb);
    }
    var here = db.unit && db.unit.sn === sn && db.unit.from === r.from && db.unit.to === r.to ? db.pos : null, list = el('div', 'timeline');
    [1, 2, 3, 4, 5].forEach(function (k) {
      var b = el('button', 'stage open'); b.type = 'button'; var sn1 = el('span', 'snum'); sn1.appendChild(icon(['ear', 'book', 'gamepad', 'bulb', 'medal'][k - 1])); b.appendChild(sn1);
      var box = el('span', 'sbox'); box.appendChild(el('strong', '', k + '. ' + t('jStep' + k))); if (here === k) box.appendChild(el('span', 'note', t('jHere'))); b.appendChild(box);
      var st = el('span', 'state'); st.appendChild(icon('play')); b.appendChild(st); b.addEventListener('click', function () { refOpen(sn, k); }); list.appendChild(b);
    }); add(list);
    if (serajAssessOn(sn)) { var pa = enBox('div', 'panel draftbar'); pa.appendChild(el('p', 'note', 'Separate from the five steps: a DRAFT assessment for the teacher to answer. Unreviewed, never scored or saved, not student-ready.')); var od1 = serajOrder(sn); if (od1) { var onq = el('p', 'note'); onq.appendChild(el('strong', '', od1.label + ' · ')); onq.appendChild(document.createTextNode(od1.note)); pa.appendChild(onq); } pa.appendChild(btn('Draft assessment (preview only)', '', function () { show(function () { refDraftAssess(sn); }); })); if (window.QPSerajReview) pa.appendChild(btn('Meaning review (preview only)', '', function () { show(function () { refMeaningReview(sn); }); })); add(pa); }
    if (consolidateOn(sn)) { var cb = enBox('div', 'panel draftbar'); cb.appendChild(el('p', 'note', 'DRAFT, unreviewed, religious-review: required. Built only from the ayah text and the imported explanation rows; preview only, never scored or saved.')); cb.appendChild(btn('Understand (draft, preview only)', '', function () { show(function () { refUnderstandDraft(sn); }); })); cb.appendChild(btn('Memorization practice (draft, preview only)', '', function () { show(function () { refConsolidate(sn); }); })); add(cb); }
    var row = el('div', 'row'), msg = el('p', 'note'); msg.setAttribute('role', 'status');
    row.appendChild(btn(t('markTaught'), '', function () { var d = refDB(); if (!d.taught.some(function (x) { return x.sn === sn && x.from === r.from && x.to === r.to; })) d.taught.push({ sn: sn, from: r.from, to: r.to, t: new Date().toISOString().slice(0, 10) }); refPut(d); msg.textContent = t('taughtDone'); }));
    row.appendChild(btn(t('reviewTitle'), '', function () { show(refReview); })); row.appendChild(btn(t('unitOther'), '', function () { show(refUnitSetup); })); add(row); add(msg); add(refResetBlock());
  }
  function refResetBlock() {
    var box = el('div', 'panel'), msg = el('p', 'note'); msg.setAttribute('role', 'status'); box.appendChild(el('h3', '', t('resetTitle'))); box.appendChild(el('p', 'note', t('resetNote')));
    var ask = el('div', 'rnext'); ask.hidden = true; ask.appendChild(el('p', 'big', t('resetAsk')));
    ask.appendChild(btn(t('resetConfirm'), 'a', function () { try { localStorage.removeItem(REF_KEY); } catch (e) { /* ignore */ } REFU = null; show(function () { refUnitSetup(t('resetDone')); }); })); ask.appendChild(btn(t('resetKeep'), '', function () { ask.hidden = true; }));
    box.appendChild(btn(t('resetTitle'), '', function () { ask.hidden = false; })); box.appendChild(ask); box.appendChild(msg); return box;
  }
  /* ---- surahs whose text loads when opened (runtime-text.js): the unit setup lists every registered surah, the text of one is fetched (or read from the 7-day browser cache) only when the teacher opens it ---- */
  function allNums() { return Object.keys(DATA.surahs).map(Number).sort(function (x, y) { return x - y; }); }
  function anyName(n) { var s = DATA.surahs[n]; return LANG === 'ar' && REAL && s.name_ar ? s.name_ar : (s.name_en || s.name_ar); }
  function ayahCount(n) { var s = DATA.surahs[n]; return s && s.ayahs ? s.ayahs.length : 0; }
  function anyRange(sn, from, to) { var n = ayahCount(sn); return n > 0 && isFinite(from) && isFinite(to) && Math.floor(from) === from && Math.floor(to) === to && from >= 1 && to >= from && to <= n; }
  function openUnit(sn, from, to) { serajLoad(sn, function () { REFU = { sn: sn, from: from, to: to }; show(function () { refJourney(sn); }); }); }
  function refUnitSetup(note) {
    activeSn = null; activeK = -1; clear(); refBarSet(null); head(t('unitTitle'), t('unitHelp'), function () { show(home); });
    if (typeof note === 'string') { var nn = el('p', 'note', note); nn.setAttribute('role', 'status'); add(nn); }
    var db = refDB();
    if (db.unit && anyRange(db.unit.sn, db.unit.from, db.unit.to)) {
      add(btn(t('unitResume', { s: anyName(db.unit.sn), a: db.unit.from, b: db.unit.to }), 'a big', function () { openUnit(db.unit.sn, db.unit.from, db.unit.to); }));
    }
    var form = el('div', 'panel unitform'), sel = el('select'); sel.setAttribute('aria-label', t('unitSurah'));
    allNums().forEach(function (n) { var o = el('option', '', n + '. ' + anyName(n)); o.value = String(n); sel.appendChild(o); });
    function field(label, id) { var w = el('label', 'ufield'); w.appendChild(el('span', '', label)); var inp = el('input'); inp.type = 'number'; inp.setAttribute('inputmode', 'numeric'); inp.setAttribute('aria-label', label); inp.id = id; w.appendChild(inp); form.appendChild(w); return inp; }
    var sw = el('label', 'ufield'); sw.appendChild(el('span', '', t('unitSurah'))); sw.appendChild(sel); form.appendChild(sw);
    var fi = field(t('unitFrom'), 'unitFrom'), ti = field(t('unitTo'), 'unitTo'), err = el('p', 'note unit-err'); err.setAttribute('role', 'alert');
    function defaultTo() { return isLong(sel.value) ? String(ayahCount(sel.value)) : '1'; }   /* a long surah opens as the whole surah (its registered length), never as a silent one-ayah unit; the Part chips then narrow it */
    function bounds() { var n = ayahCount(sel.value); fi.min = '1'; fi.max = String(n); ti.min = '1'; ti.max = String(n); return n; }
    var du = db.unit && anyRange(db.unit.sn, db.unit.from, db.unit.to) ? db.unit : null;   /* a saved unit of a surah whose text has not loaded (yet) is not offered */
    sel.value = du ? String(du.sn) : sel.value; if (!sel.value && sel.children.length) sel.value = sel.children[0].value; bounds(); fi.value = du ? String(du.from) : '1'; ti.value = du ? String(du.to) : defaultTo();
    sel.addEventListener('change', function () { bounds(); fi.value = '1'; ti.value = defaultTo(); err.textContent = ''; });
    form.appendChild(btn(t('unitWhole'), '', function () { var n = bounds(); fi.value = '1'; ti.value = String(n); }));
    form.appendChild(btn(t('unitStart'), 'a big', function () {
      var sn = parseInt(sel.value, 10), from = Number(fi.value), to = Number(ti.value);
      if (!anyRange(sn, from, to)) { err.textContent = t('unitBadRange', { n: ayahCount(sn) }); return; }
      err.textContent = ''; openUnit(sn, from, to);
    }));
    form.appendChild(err); add(form);
    var row = el('div', 'row'); row.appendChild(btn(t('reviewTitle'), '', function () { show(refReview); })); add(row); add(refResetBlock());
  }
  /* revisit units the TEACHER marked as taught: no schedule, no threshold, no stored result */
  function refReview() {
    activeSn = null; activeK = -1; clear(); refBarSet(null); head(t('reviewTitle'), t('reviewHelp'), function () { show(refUnitSetup); });
    var taught = refDB().taught.filter(function (x) { return DATA.surahs[x.sn] && validRange(x.sn, x.from, x.to); });
    if (!taught.length) { add(el('p', 'big', t('reviewNone'))); return; }
    var picked = {}, list = el('div', 'chips'), msg = el('p', 'note'); msg.setAttribute('role', 'status');
    taught.forEach(function (x, k) {
      var b = el('button', 'chip', t('unitHere', { s: sname(x.sn), a: x.from, b: x.to })); b.type = 'button'; b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', function () { picked[k] = !picked[k]; b.setAttribute('aria-pressed', String(!!picked[k])); b.classList.toggle('sel', !!picked[k]); }); list.appendChild(b);
    }); add(list);
    var row = el('div', 'rnext'); row.appendChild(btn(t('reviewStart'), 'a big rnx', function () {
      var sel = taught.filter(function (_, k) { return picked[k]; }); if (!sel.length) { msg.textContent = t('reviewPick'); return; }
      var i = 0; (function step() {
        clear(); var x = sel[i], s = surah(x.sn); refBarSet(x.sn, null); head(t('reviewTitle'), t('unitHere', { s: sname(x.sn), a: x.from, b: x.to }), function () { show(refReview); });
        add(pips(i + 1, sel.length)); add(el('p', 'big', t('reviewRecite')));
        var ls = el('div', 'ayahs'); for (var a1 = x.from; a1 <= x.to; a1++) (function (a1) { var b = el('button', 'ayah'); b.type = 'button'; b.appendChild(el('span', 'num', String(a1))); b.appendChild(qtext('span', 'txt', s.ayahs[a1 - 1], true)); b.appendChild(icon('speaker')); b.addEventListener('click', function () { playAyah(x.sn, a1); }); ls.appendChild(b); })(a1);
        add(ls); var nav = el('div', 'rnext');
        if (i < sel.length - 1) nav.appendChild(btn(t('reviewNext'), 'a big rnx', function () { i++; step(); })); else { add(el('p', 'note', t('reviewDone'))); nav.appendChild(btn(t('backJourney'), 'a big rnx', function () { show(refReview); })); }
        nav.appendChild(btn(t('unitOther'), '', function () { REFU = { sn: x.sn, from: x.from, to: x.to }; show(function () { refJourney(x.sn); }); })); add(nav);
      })();
    })); add(row); add(msg);
  }
  /* ---- final check seam: called by the final-test renderer (stage6). Returns null on every normal route. ---- */
  function refDB() { try { var o = JSON.parse(localStorage.getItem(REF_KEY) || '{}'); if (!o || typeof o !== 'object') o = {}; o.marks = o.marks || {}; o.taught = o.taught || []; return o; } catch (e) { return { marks: {}, taught: [] }; } }
  function refPut(db) { try { localStorage.setItem(REF_KEY, JSON.stringify(db)); } catch (e) { /* kept for this visit only */ } }
  function refMarksAll() { return refDB().marks; }
  function refSaveMarks(sn, m) { var db = refDB(); db.marks[sn] = m; refPut(db); }
  var REFU = null, refSub = null;   /* the teacher's chosen unit {sn, from, to}; null = the whole surah */
  function rng(sn) { var n = surah(sn).ayahs.length; return REFU && REFU.sn === sn ? { from: REFU.from, to: REFU.to, unit: true, n: n } : { from: 1, to: n, unit: false, n: n }; }
  function validRange(sn, from, to) { var n = DATA.surahs[sn] ? DATA.surahs[sn].ayahs.length : 0; return n > 0 && isFinite(from) && isFinite(to) && Math.floor(from) === from && Math.floor(to) === to && from >= 1 && to >= from && to <= n; }
  function hadithIn(sn) { var r = rng(sn); return (HAD[sn] || []).filter(function (e) { var g = e.ayah_range; if (!g || typeof g.start !== 'number') return r.from === 1 && r.to === r.n; return g.start <= r.to && (typeof g.end === 'number' ? g.end : g.start) >= r.from; }); }
  function refPos(sn, step) { var db = refDB(), r = rng(sn); db.unit = { sn: sn, from: r.from, to: r.to }; db.pos = step; refPut(db); }
  function refOpen(sn, step) {
    refPos(sn, step);
    if (step === 1) show(function () { stageView(sn, 0); });
    else if (step === 2 || step === 3) { refSub = step === 2 ? 'words' : 'practice'; show(function () { stageView(sn, 1); }); }
    else if (step === 4) show(function () { stageView(sn, 2); }); else show(function () { stageView(sn, 5); });
  }
  function itemsFor(sn) {
    var s = surah(sn), r = rng(sn), hs = hadithIn(sn), all = refAll(sn).filter(function (e) { return e.ayah >= r.from && e.ayah <= r.to; });
    var by = { recitation: [QA.recitationItem(sn, r.to, r.from)], vocabulary: [], understanding: QA.hadithItems(sn, hs, r.to) };
    var queue = QA.vocabCandidates(sn, all.filter(QL.eligible));
    if (REF_FIX) QA.fixtureItems(sn).forEach(function (it) { by[it.dimension].push(it); });
    return { by: by, queue: queue, taught: function (it) {
      var k = it.taught.kind; if (k === 'surah') return true; if (k === 'fixture') return REF_FIX;
      if (k === 'hadith-step') return hs.some(function (e) { return e.hadith_collection + '|' + e.hadith_number === it.taught.key; });
      if (k === 'lex-entry') return all.some(function (e) { return e.ref === it.taught.key && QL.eligible(e); }); return false; } };
  }
  function itemPrompt(it, sn) {
    if (it.id.indexOf('rec:') === 0) return plain('p', 'big', t('recPrompt'), LANG);
    if (it.prompt.from === 'hadith_question') { var e = (HAD[sn] || []).filter(function (x) { return x.hadith_collection + '|' + x.hadith_number === it.prompt.key; })[0]; return plain('p', 'big', e.comprehension_questions[it.prompt.index].question, 'ar'); }
    return el('p', 'big', it.prompt.text);
  }
  function itemGuide(it, sn) {
    if (it.rubric.kind === 'source_answer') { var e = (HAD[sn] || []).filter(function (x) { return x.hadith_collection + '|' + x.hadith_number === it.rubric.key; })[0]; return plain('p', 'qa-answer', e.comprehension_questions[it.rubric.index].answer, 'ar'); }
    if (it.rubric.kind === 'text') return el('p', 'qa-answer', it.rubric.text); return null;
  }
  function finalExtras(sn) {
    if (!REF_MODE || !QA) return null;
    var I = itemsFor(sn), marks = refMarksAll()[sn] || {}, box = el('div', 'fin');
    refBarSet(sn, 5); var nav0 = el('div', 'rnext'); nav0.appendChild(btn(t('backUnderstand'), '', function () { refOpen(sn, 4); })); nav0.appendChild(btn(t('backJourney'), '', function () { show(function () { refJourney(sn); }); })); box.appendChild(nav0); box.appendChild(el('h2', '', t('finTitle'))); box.appendChild(el('p', 'note', t('finHelp'))); box.appendChild(el('p', 'note', t('refBadge')));
    if (P(sn).done[5] && !Object.keys(refMarksAll()[sn] || {}).length) box.appendChild(el('p', 'note', t('oldRecord')));
    var ctx = { taught: I.taught, fixtures: REF_FIX };
    function paint() {
      Array.prototype.slice.call(box.children).filter(function (c) { return /\bdim\b/.test(c.className); }).forEach(function (c) { box.removeChild(c); });
      QA.DIMENSIONS.forEach(function (d) {
        var sec = el('section', 'dim dim-' + d), sm = QA.summarize(I.by[d], marks, ctx); sec.appendChild(el('h3', '', t('dim_' + d)));
        var line = sm.state === 'in_progress' ? t('st_in_progress', { a: sm.items - sm.counts.unmarked, b: sm.items }) : (sm.state === 'marked' ? t('st_marked', { b: sm.items }) : t('st_' + sm.state));
        var stl = el('p', 'note dimst', line); stl.setAttribute('data-state', sm.state); sec.appendChild(stl);
        if (d === 'vocabulary' && I.queue.length) sec.appendChild(el('p', 'note', t('queueNote', { n: I.queue.length })));
        I.by[d].filter(function (it) { return QA.eligible(it, ctx); }).forEach(function (it) {
          var row = el('div', 'panel ditem'); row.appendChild(itemPrompt(it, sn)); if (young0()) row.appendChild(el('p', 'note', t('teacherReadAloud')));
          if (it.review.status === 'file_flag') row.appendChild(el('p', 'note', t('fileFlagNote'))); if (it.review.status === 'fixture') row.appendChild(el('p', 'note', t('fixtureNote')));
          var g = itemGuide(it, sn); if (g) { g.hidden = true; var tg = btn(t('showGuide'), '', function () { g.hidden = !g.hidden; tg.textContent = t(g.hidden ? 'showGuide' : 'hideGuide'); }); row.appendChild(tg); row.appendChild(g); }
          var chips = el('div', 'chips'); chips.setAttribute('role', 'radiogroup'); chips.setAttribute('aria-label', t('dim_' + d));
          QA.LEVELS.forEach(function (lv, li) { var c = btn(t('lv_' + lv), 'chip lat', function () { marks = QA.mark(marks, it.id, li); refSaveMarks(sn, marks); paint(); }); c.setAttribute('role', 'radio'); c.setAttribute('aria-checked', String(QA.latest(marks, it.id) === li)); if (QA.latest(marks, it.id) === li) c.classList.add('on'); chips.appendChild(c); });
          row.appendChild(chips);
          var hist = marks[it.id]; if (hist && hist.length) row.appendChild(el('p', 'note', t('markedLatest', { l: t('lv_' + QA.LEVELS[hist[hist.length - 1].level]), n: hist.length })));
          sec.appendChild(row);
        });
        box.appendChild(sec);
      });
    }
    function young0() { return ageBand() === 'young'; }
    paint(); if (DRAFTS) box.appendChild(draftTestBlock(sn, rng(sn)));
    return box;
  }

  /* mechanics demo: the SAME matching component with picture choices, on neutral non-scriptural objects. Not Quran content. */
  function refMechanics() {
    activeSn = null; activeK = -1; clear(); refBarSet(null); head(t('matchTitle'), t('mechanicsNote'));
    var host = el('div', 'fstep-host'); add(host); host.appendChild(refRounds(null, [], window.QURAN_LEX_VISUALS, function () {}, function () { show(home); }));
  }
  function stageView(sn, k) {
    if (k === 4 && !REF_MODE && ctPending(sn)) { activeSn = sn; clear(); add(el('p', 'note', t('fadLoading'))); ctLoad(sn, function () { stageView(sn, 4); }); return; }   /* the approved word meanings are requested once, on demand, before the games board is made */
    if ((k === 2 || (k === 1 && wlHas(sn))) && !REF_MODE && ctPending(sn)) { activeSn = sn; clear(); add(el('p', 'note', t('fadLoading'))); ctLoad(sn, function () { stageView(sn, k); }); return; }   /* the lessons of the Understand stage come from the same staged file */
    if (k === 6 && !REF_MODE && ctPending(sn)) { activeSn = sn; clear(); add(el('p', 'note', t('fadLoading'))); ctLoad(sn, function () { stageView(sn, 6); }); return; }   /* the staged content of this surah is requested once, on demand */
    if (k === 6 && (REF_MODE || !fadailHas(sn))) k = 0;   /* no virtues content: the extra stage does not exist for this surah */
    if (!REF_MODE && k === 1 && wlHas(sn)) { k = 2; WL_OPEN = { a: 0, k: 0 }; }   /* no separate Learn-the-word stage for a surah with word data */
    var fn = (REF_MODE ? [refStage1, refStage2, refStage3, stage4, stage5, stage6] : [stage1, stage2, stage3, stage4, stage5, stage6, fadailStage])[k];
    activeSn = sn; activeK = k; clear(); focusHead(sn, k, function () { show(function () { if (REF_MODE) refJourney(sn); else pathView(sn); }); }); if (REF_MODE) refBarSet(sn, k);
    fn(sn); guide('s' + (k + 1));
  }
  function complete(sn, k) { P(sn).done[k] = 1; save(); renderSide(); }
  function toPath(sn) { show(function () { pathView(sn); }); }

  /* stage "fadail (virtues)": one card at a time (virtues, then the sabab if the pack carries a sahih report, then the kid facts). Arabic RTL, every summary carries the draft marker.
     Related items are labelled as related to the theme, never as a virtue of reading the surah. Sources (collection, number, grade) are in the teacher panel only. */
  function fadailStage(sn) {
    var items = fadailItems(sn), n = items.length, i = 0, host = el('div', 'fstep-host fad-host'); add(host);
    function draw() {
      var it = items[i]; host.textContent = ''; host.appendChild(pips(i + 1, n));
      var card = el('div', 'panel fad-card fad-' + it.t); card.setAttribute('data-role', 'fadail-card'); card.setAttribute('data-kind', it.t); if (it.badge) card.setAttribute('data-draft', 'staged');
      if (it.badge) card.appendChild(el('p', 'fad-badge', t('draftBadge')));
      card.appendChild(el('p', 'note fad-count', t('fadOf', { a: i + 1, b: n })));
      if (it.first) card.appendChild(el('p', 'fad-first', t('fadFirst')));
      card.appendChild(el('p', 'fad-label', t(it.t === 'virtue' ? 'fadVirtue' : (it.t === 'related' ? 'fadRelated' : (it.t === 'sabab' ? 'fadSabab' : (it.t === 'name' ? 'fadName' : (it.t === 'note' ? 'fadNote' : (it.t === 'lesson' ? 'fadLesson' : (it.t === 'words' ? 'fadWords' : 'fadFact'))))))) + (it.t === 'sabab' && it.ayah ? ' · ' + it.ayah : '') + (it.t === 'words' ? ' · ' + t('ayahNo', { n: it.ayah }) : '')));
      if (it.t === 'words') {
        var rows = el('div', 'fad-wrows'); if (REAL) rows.setAttribute('dir', 'rtl');
        it.rows.forEach(function (w) { var row = el('div', 'fad-wrow'); row.appendChild(qtext('span', 'fad-wterm', w.t, true)); row.appendChild(plain('span', 'fad-text fad-wmean', w.ar, 'ar')); var wh = wordHear(sn, w.a, wordPositions(sn, w.a, w.t)); if (wh) row.appendChild(wh); rows.appendChild(row); }); card.appendChild(rows);
      } else if (it.t === 'sabab' && it.ar.length > 260) card.appendChild(clampText(it.ar, 'ar'));
      else card.appendChild(plain('p', 'big fad-text', it.ar, 'ar'));
      if (it.draft) card.appendChild(el('p', 'note wl-draft', t('wlDraft')));
      host.appendChild(card);
      host.appendChild(stepNav(i, n, function () { i--; draw(); }, function () { i++; draw(); }, function () { P(sn).fadail = 1; save(); toPath(sn); }));
    }
    draw();
  }
  /* teacher panel block: the sources of what the child saw (collection and number for hadiths, grade, the pack's own note) */
  function fadailTeacher(tp, sn) {
    var items = fadailItems(sn); if (!items.length) return; var st = ctState(sn), r = st.content ? null : fadailOf(sn), d = el('details', 'tentry fad-src'); d.appendChild(el('summary', '', t('fadSrcTitle')));
    items.forEach(function (it) { if (it.src) d.appendChild(plain('p', 'srcline', it.src, 'ar')); });
    var note = r ? r.note : (st.content && st.r && st.r.first ? st.r.vnote : ''); if (note) { d.appendChild(el('p', 'note', t('fadSrcNote'))); d.appendChild(plain('p', 'srcline', note, 'ar')); }
    if (items.some(function (x) { return x.draft; })) d.appendChild(el('p', 'note', t('fadSrcDraft'))); tp.appendChild(d);
  }

  /* stage 1: listen to the sheikh */
  function stage1(sn) {
    var s = surah(sn), p = P(sn), n = s.ayahs.length, info = el('p', 'big'), cont = btn(t('cont'), 'b', function () { complete(sn, 0); toPath(sn); });
    function upd() { var c = Object.keys(p.heard).length; info.textContent = t('ayahsHeard', { a: c, b: n }); cont.disabled = c < n; }
    var list = el('div', 'ayahs');
    s.ayahs.forEach(function (tx, i) {
      var b = el('button', 'ayah'); b.type = 'button';
      b.appendChild(el('span', 'num', String(i + 1))); b.appendChild(qtext('span', 'txt', tx, true)); b.appendChild(icon('speaker'));
      b.addEventListener('click', function () { FX.sfx('pop'); playAyah(sn, i + 1); p.heard[i] = 1; save(); b.classList.add('heard'); upd(); });
      if (p.heard[i]) b.classList.add('heard');
      list.appendChild(b);
    });
    add(list); add(info);
    var row = el('div', 'row');
    row.appendChild(btn(t('playAll'), 'a', function () {
      var i = 0; (function nx() { if (i >= n) return; var k = i++; p.heard[k] = 1; save(); upd(); playAyah(sn, k + 1, nx); })();
    }));
    row.appendChild(cont); add(row); upd();
  }

  /* focus view: the child sees one thing at a time, large and centred, with one clear primary button.
     A thin strip of six segments shows the stage; tapping it opens the full list as a sheet. */
  function focusHead(sn, k, backFn, srTitle) {
    var h = el('div', 'fhead'), FL = REF_MODE ? [0, 1, 2, 3, 4, 5] : flowOf(sn), fpos = Math.max(0, FL.indexOf(k)); h.appendChild(backBtn(backFn));
    var st = el('button', 'strip'); st.type = 'button'; st.setAttribute('aria-label', t('stageOf', { a: fpos + 1, b: FL.length }));
    FL.forEach(function (j) { st.appendChild(el('i', (stageDone(sn, j) ? 'done ' : '') + (j === k ? 'now' : ''))); });
    st.addEventListener('click', function () { openStages(sn); }); h.appendChild(st);
    var te = teacherEntry(); if (te) h.appendChild(te);
    h.appendChild(el('h1', 'sr-only', srTitle || ((k === 6 ? '' : (fpos + 1) + '. ') + t('s' + (k + 1)) + ' · ' + title(sn))));
    add(h); curPage.className += ' focus'; return h;
  }
  function openStages(sn) {
    closeModal(); var p = P(sn), ov = el('div', 'modal-overlay'); ov.id = 'stageSheet'; modalEl = ov;
    var box = el('div', 'modal sheet'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', t('stagesTitle'));
    var hd = el('div', 'modal-head'); hd.appendChild(el('h2', '', t('stagesTitle'))); hd.appendChild(btn(t('close'), 'modal-close', closeModal)); box.appendChild(hd);
    var body = el('div', 'modal-body');
    if (!REF_MODE && fadailHas(sn)) { var fb = el('button', 'fadail-side' + (activeK === 6 ? ' now' : '') + (p.fadail ? ' done' : '')); fb.type = 'button'; fb.appendChild(icon('star')); fb.appendChild(el('span', '', t('s7'))); fb.appendChild(icon(p.fadail ? 'check' : 'play')); fb.addEventListener('click', function () { closeModal(); show(function () { stageView(sn, 6); }); }); body.appendChild(fb); }
    (REF_MODE ? [0, 1, 2, 3, 4, 5] : flowOf(sn)).forEach(function (k, pos) {
      var open = REF_MODE ? (k === 0 || p.done[k - 1] || p.unlocked) : stageOpen(sn, k), dn = stageDone(sn, k), b = el('button', 'sidestage' + (k === activeK ? ' now' : '') + (dn ? ' done' : '') + (open ? '' : ' locked')); b.type = 'button';
      b.appendChild(icon(STAGE_ICON[k])); b.appendChild(el('span', '', (pos + 1) + '. ' + t('s' + (k + 1)))); b.appendChild(icon(dn ? 'check' : (open ? 'play' : 'lock')));
      b.addEventListener('click', function () { if (!open) { toast(t('locked')); return; } closeModal(); show(function () { stageView(sn, k); }); });
      body.appendChild(b);
    });
    box.appendChild(body); ov.appendChild(box); ov.addEventListener('click', function (ev) { if (ev.target === ov) closeModal(); });
    document.body.appendChild(ov); document.body.classList.add('modal-open');
  }
  /* previous (icon) and ONE primary button; the last step offers "continue" instead of "next" */
  function stepNav(i, total, onPrev, onNext, onDone, doneLabel) {
    var row = el('div', 'fnav'), pv = iconBtn('back', t('prev'), onPrev, true); pv.disabled = i === 0; row.appendChild(pv);
    row.appendChild(i === total - 1 ? btn(doneLabel || t('cont'), 'a big', onDone) : btn(t('next'), 'a big', onNext)); return row;
  }
  function listenBtn(sn, a) { var b = iconBtn('speaker', t('hear'), function () { playAyah(sn, a); }); b.classList.add('round'); return b; }

  /* stage 2: learn the words. The source's own wording for the ayah's hard words (Al-Muyassar fi al-Gharib), source named;
     tap a word for its own explanation. One ayah at a time. */
  /* ---- word learning (word-learn.js, word-art.js): a DRAFT, unreviewed per-word record (short meaning in English and Arabic + one picture or an explicit "no picture" reason) for surahs that have it.
     "Learn the word" shows ONE word per screen (large, with its picture); "Understand" shows the WHOLE ayah with tappable words and an ayah meaning. Other surahs keep their existing screens. ---- */
  function wlRec(sn, a, k) {
    var WL = window.QURAN_WORD_LEARN, AR = window.QURAN_WORD_LEARN_AR, e = WL && WL.surahs && WL.surahs[sn] && WL.surahs[sn][a] && WL.surahs[sn][a][k], r = AR && AR.surahs && AR.surahs[sn] && AR.surahs[sn][a] && AR.surahs[sn][a][k];
    if (!e) return null; return { en: e.en, enSrc: e.enSrc, art: e.art, why: e.why, symbolOnly: e.symbolOnly, ar: r ? r.ar : '', arSrc: r ? r.arSrc : '' };
  }
  function wlHas(sn) {
    var s = surah(sn), W = s.words; if (!W || !window.QURAN_WORD_LEARN || !window.QPWordArt) return false;
    var ok = function (r) { return r && r.en && (r.art ? !!window.QPWordArt.uriOf(r.art) : !!r.why); };
    return W.every(function (ws, a) { return ws.every(function (_, k) { return ok(wlRec(sn, a, k)); }) && wlGroups(sn, a).every(ok); });
  }
  function wlPic(r, cls) {   /* the picture, or a calm "no picture" tile with the reason; never empty */
    if (r.art) { var img = el('img', 'wl-pic ' + (cls || '')); img.setAttribute('src', window.QPWordArt.uriOf(r.art)); img.setAttribute('alt', window.QPWordArt.labelOf(r.art)); img.setAttribute('width', '160'); img.setAttribute('height', '160'); img.setAttribute('data-art', r.art); img.setAttribute('data-kind', window.QPWordArt.kindOf(r.art)); return img; }
    var d = el('div', 'wl-nopic ' + (cls || '')); d.setAttribute('data-art', 'none'); d.appendChild(el('span', 'wl-nopic-t', t('wlNoPic'))); return d;
  }
  function wlMeaning(box, r, older) {
    box.appendChild(el('p', 'wl-en big', r.en)); box.appendChild(plain('p', 'wl-ar big', r.ar, 'ar'));
  }
  /* groups: a small meaning group where one word alone makes no sense (word-learn.js `groups`); [] for none */
  function wlGroups(sn, a) {
    var G = window.QURAN_WORD_LEARN && window.QURAN_WORD_LEARN.groups, GA = window.QURAN_WORD_LEARN_AR && window.QURAN_WORD_LEARN_AR.groups, g = (G && G[sn] && G[sn][a]) || [], ga = (GA && GA[sn] && GA[sn][a]) || [];
    return g.map(function (x, n) { return { from: x.from, to: x.to, en: x.en, enSrc: x.enSrc, art: x.art, why: x.why, ar: ga[n] ? ga[n].ar : '', arSrc: ga[n] ? ga[n].arSrc : '' }; });
  }
  /* the steps of "Understand the surah" for a surah with word data: each word (or small group) one step, then the whole ayah, then hadith steps */
  function wlSteps(sn) {
    var s = surah(sn), out = [];
    s.words.forEach(function (ws, a) {
      var gr = wlGroups(sn, a), k = 0;
      while (k < ws.length) { var g = null; gr.forEach(function (x) { if (x.from === k) g = x; }); if (g) { out.push({ t: 'word', a: a, k: k, to: g.to, g: g }); k = g.to + 1; } else { out.push({ t: 'word', a: a, k: k, to: k }); k++; } }
      out.push({ t: 'ayah', a: a });
    });
    return out;
  }
  /* ONE word (or one small group) per step: big picture, the word with its tashkeel, Hear, short meaning in English and Arabic */
  function wordStep(step, sn, st, n, total) {
    var s = surah(sn), older = ageBand() === 'older', ws = s.words[st.a], r = st.g || wlRec(sn, st.a, st.k), card = el('div', 'panel wl-card'); card.setAttribute('data-role', 'learn-word');
    card.appendChild(el('p', 'note wl-count', t('ayahNo', { n: st.a + 1 }) + ' \u00B7 ' + t('wlOf', { a: n.pos, b: n.of })));
    card.appendChild(wlPic(r, 'wl-big')); card.appendChild(qtext('div', 'wl-word', ws.slice(st.k, st.to + 1).join(' '), true));
    card.appendChild(btn('\uD83D\uDD0A ' + t('hear'), 'a wl-hear', function () { playAyah(sn, st.a + 1); })); if (older) card.appendChild(el('p', 'note', t('wlHearNote')));
    wlMeaning(card, r, older);
    if (older) {
      var src = el('div', 'wl-src');
      if (r.art) src.appendChild(el('p', 'note', t('wlPicture', { k: t('wlKind_' + window.QPWordArt.kindOf(r.art)) }) + (r.symbolOnly ? ' ' + t('wlSymbolFlag') : ''))); else src.appendChild(el('p', 'note', r.why));
      src.appendChild(el('p', 'note', t('wlFromEn', { x: r.enSrc }))); src.appendChild(sourceLine('meaningEn'));
      if (r.arSrc) { src.appendChild(plain('p', 'note', r.arSrc, 'ar')); src.appendChild(sourceLine('tafsirAr')); }
      card.appendChild(src);
    }
    card.appendChild(el('p', 'note wl-draft', t('wlDraft'))); step.appendChild(card);
  }
  /* "Understand", for EVERY surah (the stored ones through the normal path, any surah through the reference journey): a LIST of the ayahs; tapping one opens it WHOLE on one page.
     Tap a word and its meaning opens right under it (tap again to fold it); the ayah meaning is at the bottom; Next ayah moves on; every ayah and word is reachable directly.
     Word meaning, in order: the curated draft record (surah 112: picture + English + Arabic), else the source's own word entry matched to the word by its text
     (Al-Muyassar fi al-Gharib for the stored surahs, the Seraj candidate entries where the existing preview gate allows them), else a calm "no stored meaning" note. Nothing is invented. */
  var WL_OPEN = null;
  function wlStepOf(sn, a, k) { var hit = null; wlSteps(sn).forEach(function (x) { if (x.t === 'word' && x.a === a && x.k <= k && k <= x.to) hit = x; }); return hit; }
  function wlGroupOf(sn, a, k) { var g = null; wlGroups(sn, a).forEach(function (x) { if (x.from <= k && k <= x.to) g = x; }); return g; }
  /* source word entries -> the word positions they belong to: [{ e, from, to }] and one slot per word; unmatched entries are returned too (shown once, never dropped) */
  function wmMatch(ws, ents) {
    var nw = ws.map(function (w) { return QL ? QL.norm(w) : w; }), slot = ws.map(function () { return null; }), extra = [];
    ents.forEach(function (e) {
      var tw = QL.norm(e.term).split(' ').filter(Boolean), m = tw.length, hit = -1; if (!m) { extra.push(e); return; }
      for (var i = 0; i + m <= nw.length && hit < 0; i++) { var ok = true; for (var q = 0; q < m; q++) if (nw[i + q] !== tw[q] || slot[i + q]) { ok = false; break; } if (ok) hit = i; }
      if (hit < 0) { extra.push(e); return; } var rec = { e: e, from: hit, to: hit + m - 1 }; for (var z = hit; z < hit + m; z++) slot[z] = rec;
    });
    return { slot: slot, extra: extra };
  }
  function srcLineFor(e) { return e && e.candidate ? el('p', 'srcline', e.sourceNote) : sourceLine('gharib'); }
  /* o: { sn, a (0-based), ents (all source entries of the surah), onCard, ref (reference journey), start }  */
  function understandAyah(step, sn, a, o) {
    var s = surah(sn), older = ageBand() === 'older', ws = s.words ? s.words[a] : L.splitWords(s.ayahs[a]), row = el('div', 'wu-row'), cur = wlHas(sn);
    var M = cur ? null : wmMatch(ws, QL ? (o.ents || []).filter(function (e) { return e.ayah === a + 1 && QL.eligible(e); }) : []);
    step.setAttribute('data-role', 'understand-ayah'); if (REAL) row.setAttribute('dir', 'rtl');
    step.appendChild(el('p', 'note', t('ayahNo', { n: a + 1 }))); step.appendChild(o.ref ? ayahHear(sn, a + 1) : listenBtn(sn, a + 1));
    ws.forEach(function (w, k) {
      var wrap = el('div', 'wu-w'), c = qtext('button', 'chip wu-chip', w, true), det = el('div', 'panel wu-detail'); c.type = 'button'; c.setAttribute('aria-expanded', 'false'); det.hidden = true;
      if (cur) {
        var r = wlRec(sn, a, k), g = wlGroupOf(sn, a, k), top = el('div', 'wu-top'); top.appendChild(wlPic(r, 'wu-small')); var tx = el('div', 'wu-txt'); tx.appendChild(el('p', 'wu-en', r.en)); tx.appendChild(plain('p', 'wu-ar', r.ar, 'ar')); top.appendChild(tx); det.appendChild(top);
        if (g && g.from !== g.to) { det.appendChild(el('p', 'note wu-group', t('wuGroup') + ' ' + g.en)); det.appendChild(plain('p', 'note wu-group', g.ar, 'ar')); }
        if (older) { det.appendChild(el('p', 'note', t('wlFromEn', { x: r.enSrc }))); if (!r.art) det.appendChild(el('p', 'note', r.why)); }
        det.appendChild(el('p', 'note wl-draft', t('wlDraft')));
        det.appendChild(btn(t('wuCard'), 'a wu-cardbtn', function () { o.onCard(wlStepOf(sn, a, k)); }));
      } else {
        var m = M.slot[k];
        if (m) {
          if (m.to > m.from) { var tm = el('p', 'note wu-group'); tm.appendChild(document.createTextNode(t('wuGroup') + ' ')); tm.appendChild(qtext('span', '', ws.slice(m.from, m.to + 1).join(' '), true)); det.appendChild(tm); }
          det.appendChild(plain('p', 'wu-ar big', m.e.gloss, 'ar')); det.appendChild(srcLineFor(m.e)); det.appendChild(el('p', 'note wl-draft', t('wlDraft')));
        } else det.appendChild(el('p', 'note wu-none', t('wuNone')));
      }
      var wh = wordHear(sn, a + 1, [k + 1]); if (wh) det.appendChild(wh);
      c.addEventListener('click', function () { FX.sfx('pop'); var open = det.hidden; det.hidden = !open; wrap.classList.toggle('open', open); c.classList.toggle('sel', open); c.setAttribute('aria-expanded', open ? 'true' : 'false'); });
      wrap.appendChild(c); wrap.appendChild(det); row.appendChild(wrap);
    });
    step.appendChild(row); step.appendChild(el('p', 'note', t('wuTap')));
    if (M && M.extra.length) { var ex = el('div', 'panel wu-extra'); ex.appendChild(el('h3', '', t('wuMore'))); M.extra.forEach(function (e) { var li = el('p', 'big'); li.appendChild(plain('strong', '', e.term, 'ar')); li.appendChild(document.createTextNode(' · ')); li.appendChild(plain('span', '', e.gloss, 'ar')); ex.appendChild(li); }); ex.appendChild(srcLineFor(M.extra[0])); ex.appendChild(el('p', 'note wl-draft', t('wlDraft'))); step.appendChild(ex); }
    if (o.ref) {   /* the reference journey: the imported explanation (shown exactly as imported), hidden for the young learner until the teacher shows it */
      var young = ageBand() === 'young', qx = qePanel(sn, a + 1); qx.classList.add('wu-meaning');
      if (young) { qx.hidden = true; var rv = btn(t('teacherReads'), '', function () { qx.hidden = !qx.hidden; rv.setAttribute('aria-expanded', String(!qx.hidden)); }); rv.setAttribute('aria-expanded', 'false'); step.appendChild(rv); }
      step.appendChild(qx); var dbk = DRAFTS ? draftBlock(sn, a + 1) : null; if (dbk) step.appendChild(dbk);
    } else {
      var mp = el('div', 'panel wu-meaning'); mp.appendChild(el('h3', '', t('wuMeaning')));
      if (s.meaningEn && s.meaningEn[a]) { mp.appendChild(el('p', 'big', s.meaningEn[a])); mp.appendChild(sourceLine('meaningEn')); }
      if (s.tafsirAr && s.tafsirAr[a] && !QE_MODE) { mp.appendChild(plain('p', 'big', s.tafsirAr[a], 'ar')); mp.appendChild(sourceLine('tafsirAr')); }
      step.appendChild(mp);
      if (QE_MODE) step.appendChild(qePanel(sn, a + 1));   /* the QuranEnc preview keeps its own explanation panel */
      var sa0 = !QE_MODE && s.saadi && s.saadi[a]; if (sa0 && sa0.trim()) { var lb0 = el('div', 'panel'); lb0.appendChild(el('h3', '', t('saadiTitle'))); lb0.appendChild(clampText(sa0, 'ar')); lb0.appendChild(sourceLine('saadi')); step.appendChild(lb0); }
    }
  }
  /* the whole stage: list -> ayah page -> (word card) ; o: { sn, from, to (1-based, inclusive), hs, ents, ref, finish, finishLabel, backLabel, backFn, start (1-based ayah to open) } */
  function understandFlow(o) {
    var sn = o.sn, s = surah(sn), hs = o.hs || [], host = el('div', 'fstep-host'), view = { t: 'list' }; add(host);
    function go(v) { view = v; draw(); }
    function draw() {
      host.textContent = ''; var step = el('div', 'fstep'), back = function () { go({ t: 'list' }); };
      if (o.ref) { refTop(); refBarSet(sn, 2, view.t === 'ayah' ? view.a + 1 : null); }
      if (view.t === 'list') {
        step.setAttribute('data-role', 'understand-list'); if (o.backFn) step.appendChild(btn(o.backLabel, '', o.backFn)); step.appendChild(el('p', 'note', t('wuPick')));
        var list = el('div', 'wu-list'); for (var a = o.from - 1; a < o.to; a++) (function (a) { var b = el('button', 'choice wu-ayah-btn'); b.type = 'button'; b.setAttribute('data-ayah', String(a + 1)); b.appendChild(el('span', 'wu-no', t('ayahNo', { n: a + 1 }))); b.appendChild(qtext('span', 'wu-ayah-t', s.ayahs[a], true)); b.addEventListener('click', function () { go({ t: 'ayah', a: a }); }); list.appendChild(b); })(a);
        hs.forEach(function (h, i) { list.appendChild(btn(t('wuHadith', { n: i + 1 }), 'a wu-had-btn', function () { go({ t: 'had', i: i }); })); });
        step.appendChild(list); var lp = o.ref ? null : lessonsPanel(sn); if (lp) step.appendChild(lp); host.appendChild(step); host.appendChild(btn(o.finishLabel || t('cont'), 'a big wu-done', o.finish)); return;
      }
      if (view.t === 'card') {
        var st = view.st, pos = 0, of = 0; wlSteps(sn).forEach(function (x) { if (x.t === 'word' && x.a === st.a) { of++; if (x.k <= st.k) pos++; } });
        wordStep(step, sn, st, { pos: pos, of: of }, 0); host.appendChild(step);
        var nv = el('div', 'fnav'); nv.appendChild(btn(t('wuBackAyah'), 'a big', function () { go({ t: 'ayah', a: st.a }); })); nv.appendChild(btn(t('wuAll'), 'a', back)); host.appendChild(nv); return;
      }
      if (view.t === 'had') { step.appendChild(hadithCard(hs[view.i])); host.appendChild(step); var hv = el('div', 'fnav'); hv.appendChild(btn(t('wuAll'), 'a', back)); hv.appendChild(view.i + 1 < hs.length ? btn(t('next'), 'a big', function () { go({ t: 'had', i: view.i + 1 }); }) : btn(o.finishLabel || t('cont'), 'a big', o.finish)); host.appendChild(hv); return; }
      var a1 = view.a; understandAyah(step, sn, a1, { ents: o.ents, ref: o.ref, onCard: function (st) { go({ t: 'card', st: st }); } }); host.appendChild(step);
      var nv2 = el('div', 'fnav'); nv2.appendChild(btn(t('wuAll'), 'a', back));
      nv2.appendChild(a1 + 1 < o.to ? btn(t('wuNextAyah'), 'a big wu-next', function () { go({ t: 'ayah', a: a1 + 1 }); }) : hs.length ? btn(t('next'), 'a big wu-next', function () { go({ t: 'had', i: 0 }); }) : btn(o.finishLabel || t('cont'), 'a big wu-next', o.finish)); host.appendChild(nv2);
    }
    var n = s.ayahs.length;
    if (WL_OPEN) { view = { t: 'card', st: wlStepOf(sn, WL_OPEN.a, WL_OPEN.k) }; WL_OPEN = null; }
    else if (!o.ref && params.word && wlHas(sn)) { var m = /^(\d+):(\d+)$/.exec(params.word), wa = m ? Math.max(0, Math.min(n - 1, +m[1] - 1)) : 0, wk = m ? Math.max(0, Math.min(s.words[wa].length - 1, +m[2] - 1)) : 0; view = { t: 'card', st: wlStepOf(sn, wa, wk) }; }
    else if (o.start) view = { t: 'ayah', a: Math.max(o.from, Math.min(o.to, o.start)) - 1 };
    else if (!o.ref && (QE_MODE || params.step)) view = { t: 'ayah', a: Math.max(0, Math.min(n - 1, (parseInt(params.step, 10) || 1) - 1)) };
    draw();
  }
  function stage2(sn) {
    var s = surah(sn), W = s.words || s.ayahs.map(function (a) { return L.splitWords(a); }), n = W.length, i = 0;
    var host = el('div', 'fstep-host'); add(host);
    function draw() {
      host.textContent = ''; host.appendChild(pips(i + 1, n));
      var step = el('div', 'fstep'), panel = el('div', 'panel'); panel.hidden = true;   /* shown only after a word is tapped */
      var chips = el('div', 'chips fchips'); if (REAL) chips.setAttribute('dir', 'rtl');
      W[i].forEach(function (w, j) {
        var c = qtext('button', 'chip', w, true); c.type = 'button';
        c.addEventListener('click', function () {
          FX.sfx('pop'); Array.prototype.forEach.call(chips.children, function (x) { x.classList.remove('sel'); }); c.classList.add('sel'); panel.textContent = ''; panel.hidden = false;
          panel.appendChild(qtext('div', 'ptext', w, true));
          var ex = s.wordExp && s.wordExp[i] && s.wordExp[i][j];
          if (ex) { panel.appendChild(plain('p', 'big', ex, 'ar')); panel.appendChild(sourceLine('gharib')); } else panel.hidden = true;
        });
        chips.appendChild(c);
      });
      step.appendChild(chips); step.appendChild(el('p', 'note', t('tapWord'))); step.appendChild(panel);
      var gh = s.gharib && s.gharib[i];
      if (s.gharib) {   /* data not loaded: no empty box for children */
        var box = el('div', 'panel'); box.appendChild(el('h3', '', t('gharibTitle')));
        if (gh && gh.trim()) { box.appendChild(clampText(gh, 'ar')); box.appendChild(sourceLine('gharib')); } else box.appendChild(el('p', 'note', t('noHard')));
        step.appendChild(box);
      }
      host.appendChild(step);
      host.appendChild(stepNav(i, n, function () { i--; draw(); }, function () { i++; draw(); }, function () { complete(sn, 1); toPath(sn); }));
    }
    draw();
  }

  /* stage 3: Understand the surah (the stored surahs). Each ayah's meaning (translation, simple Arabic explanation, what we learn) is at the bottom of its page; the approved hadith explanations are in the list below the ayahs. */
  function stage3(sn) {
    var s = surah(sn), n = s.ayahs.length;
    understandFlow({ sn: sn, from: 1, to: n, hs: HAD[sn] || [], ents: QL ? QL.parse(sn, s) : [], finish: function () { complete(sn, 2); toPath(sn); } });
  }

  /* stage 4: memorize ayah by ayah, in pairs, then the whole surah */
  /* a LONG surah (more than 12 ayahs or more than 45 words: portions.js) has PORTION units, no one-button-per-ayah list and no whole-surah unit; a short surah keeps the units below.
     Portions follow the per-surah plan where one has a portion table (portions-data.js, a DRAFT generated from the unreviewed plans), otherwise equal parts of at most 7 ayahs. */
  function portionPlan(sn) { var PT = window.QPPortions; return PT ? PT.forSurah(sn, surah(sn).ayahs, window.QURAN_PORTIONS) : { long: false, portions: [] }; }
  function units(sn) {
    var a = surah(sn).ayahs, n = a.length, u = [], i, pp = portionPlan(sn);
    if (pp.long) {
      pp.portions.forEach(function (q) { u.push({ key: q.key, label: q.from === q.to ? t('partOne', { n: q.n, a: q.from }) : t('partLabel', { n: q.n, a: q.from, b: q.to }), text: a.slice(q.from - 1, q.to).join(' '), nums: L.range(q.to - q.from + 1).map(function (x) { return q.from + x; }), portion: true, source: pp.source }); });
      return u;
    }
    for (i = 0; i < n; i++) u.push({ key: 'a' + i, label: t('ayahNo', { n: i + 1 }), text: a[i], nums: [i + 1] });
    for (i = 0; i + 1 < n; i += 2) u.push({ key: 'p' + i, label: t('pair', { a: i + 1, b: i + 2 }), text: a[i] + ' ' + a[i + 1], nums: [i + 1, i + 2] });
    u.push({ key: 'f', label: t('fullSurah'), text: a.join(' '), nums: L.range(n).map(function (x) { return x + 1; }), full: true });
    return u;
  }
  function stage4(sn) {
    var p = P(sn), u = units(sn), grid = el('div', 'grid');
    u.forEach(function (x) {
      var b = el('button', 'btn big ' + (p.mem[x.key] ? 'b' : ''), (p.mem[x.key] ? '✓ ' : '') + x.label); b.type = 'button';
      b.addEventListener('click', function () {
        show(function () {
          hideUnit(sn, x, { minLevel: 3, check: true, onSaid: function () {   /* reached only after the short check has been passed */
            p.mem[x.key] = 1; save(); addStar(sn, x.full ? 5 : 1); celebrate(!!x.full);
            if (u.every(function (y) { return p.mem[y.key]; })) complete(sn, 3);
            stageBack(sn, 3);
          }, onBack: function () { stageBack(sn, 3); } });
        });
      });
      grid.appendChild(b);
    });
    add(el('p', 'note', t('tapHidden')));
    if (u[0] && u[0].portion) {   /* mastery state of a long surah: parts shown, never a prize; the draft note is for the teacher (preview only) */
      var got = u.filter(function (y) { return p.mem[y.key]; }).length, ms = el('p', 'note mastery', t('partsMastered', { a: got, b: u.length })); ms.setAttribute('role', 'status'); add(ms);
      if (PREVIEW && u[0].source === 'plan') add(el('p', 'note', t('portionNote')));
    }
    add(grid);
    if (u.every(function (y) { return p.mem[y.key]; })) { var r = el('div', 'row'); r.appendChild(btn(t('cont'), 'a', function () { toPath(sn); })); add(r); }
  }
  function stageBack(sn, k) { show(function () { stageView(sn, k); }); }

  function hideUnit(sn, unit, o) {
    var level = 0, words = L.splitWords(unit.text), states = L.hideMask(words.length, level);
    function reset() { words = L.splitWords(unit.text); states = L.hideMask(words.length, level); }
    function listen() { var i = 0; (function nx() { if (i >= unit.nums.length) return; var k = unit.nums[i++]; playAyah(sn, k, nx); })(); }
    function draw() {
      clear(); focusHead(sn, 3, o.onBack, unit.label);
      add(pips(level, 4)); add(el('p', 'note', t('level') + ' ' + level + ' / 4. ' + t('tapHidden')));
      var card = el('div', 'panel'), chips = el('div', 'chips'); if (REAL) chips.setAttribute('dir', 'rtl');
      words.forEach(function (w, k) {
        var st = states[k], c = st === 'show' ? qtext('button', 'chip', w, true) : qtext('button', 'chip hidden', st === 'letter' ? L.firstLetter(w) + ' …' : '▪ ▪ ▪', true);
        c.type = 'button'; c.addEventListener('click', function () { if (states[k] !== 'show') { states[k] = 'show'; FX.sfx('pop'); draw(); } });
        chips.appendChild(c);
      });
      card.appendChild(chips); add(card);
      var row = el('div', 'row');
      row.appendChild(btn(t('listen'), 'a', listen));
      row.appendChild(btn(t('hideMore'), 'b', function () { if (level < 4) { level++; reset(); draw(); } }));
      row.appendChild(btn(t('showMore'), '', function () { if (level > 0) { level--; reset(); draw(); } }));
      row.appendChild(btn(t('iSaidIt'), 'd', function () {
        if (level < (o.minLevel || 0)) { toast(t('hideMore')); return; }
        if (o.check && window.QPMemCheck) { memCheck(sn, unit, function () { reward(true, null, true); o.onSaid(); }, function () { show(function () { hideUnit(sn, unit, o); }); }); return; }   /* a claim alone never completes the unit */
        reward(true, null, true); o.onSaid();
      }));
      add(row);
      if (o.head) curPage.insertBefore(el('h2', '', o.head), curPage.children[1] || null);   /* an optional heading that survives a redraw and a return from the check */
    }
    draw();
  }
  /* the short CHECK that gates a memorize unit (memcheck.js): a next-ayah question and an order task drawn from the child's own unit. A wrong answer gets a gentle correction and another try; nothing is lost, scored or shown as a failure. */
  function memCheck(sn, unit, onPass, onBack) {
    var s = surah(sn), built = window.QPMemCheck.build(unit, s.ayahs, Math.random), steps = built.steps, k = 0;
    window.__lastCheck = { sn: sn, unit: unit, steps: steps };   /* a hook for the tests, like __lastQs */
    function chkHead() { clear(); focusHead(sn, 3, onBack, t('chkTitle')); add(el('p', 'note', t('chkIntro'))); }
    function advance() { k++; step(); }
    function step() {
      if (k >= steps.length) { passed(); return; }
      var st = steps[k];
      if (st.type === 'next') askNext(st);
      else if (st.type === 'order') gameOrder(sn, 'ayahs', 0, advance, onBack, { from: st.from, to: st.to, k: 3 });
      else gameOrder(sn, 'words', st.ayah - 1, advance, onBack, { k: 3 });
    }
    function askNext(st) {
      chkHead(); var p = el('div', 'qprompt'); p.appendChild(el('h2', '', t(st.prompt.labelKey))); p.appendChild(qtext('div', 'ptext', st.prompt.text, true));
      p.appendChild(btn('\uD83D\uDD0A ' + t('hear'), 'a', function () { playAyah(sn, st.prompt.audio); })); add(p);
      var note = el('p', 'note chknote'), box = el('div', 'choices chk'); note.setAttribute('role', 'status');
      st.choices.forEach(function (ch, i) {
        var b = el('button', 'choice'); b.type = 'button'; b.appendChild(qtext('span', '', ch.text, true));
        b.addEventListener('click', function () {
          if (i === st.answer) { reward(true, null, true); note.textContent = t('chkRight'); setTimeout(advance, 700); }
          else { reward(false, null, true); FX.shake(b); b.disabled = true; b.classList.add('tried'); note.textContent = t('chkWrong'); }
        });
        box.appendChild(b);
      });
      add(box); add(note);
    }
    function passed() {
      var pth = P(sn); pth.chk = pth.chk || {}; pth.chk[unit.key] = { n: ((pth.chk[unit.key] && pth.chk[unit.key].n) || 0) + 1, unchecked: !steps.length, d: new Date().toISOString().slice(0, 10) }; save();
      chkHead(); var box = el('div', 'panel'); box.appendChild(el('h2', '', t('chkPassTitle'))); box.appendChild(el('p', 'big', steps.length ? t('chkPassText') : t('chkNone')));
      add(box); var r = el('div', 'row'); r.appendChild(btn(t('cont'), 'a big', onPass)); add(r);
    }
    step();
  }
  function gameHide(sn) {
    var us = units(sn).filter(function (x) { return x.key.charAt(0) === 'a'; }), i = 0;
    if (!us.length) us = units(sn).filter(function (x) { return x.portion; });   /* a long surah has portions instead of one unit per ayah */
    (function go() {
      hideUnit(sn, us[i], { minLevel: 0, onBack: function () { toSurahGames(sn); }, onSaid: function () {
        addStar(sn, 1); i++; if (i < us.length) go(); else { finishGame(sn, 'hide'); toSurahGames(sn); }
      } });
    })();
  }

  function gameOrder(sn, mode, ai, onComplete, backFn, sub) {   /* sub (optional): { from, to, k } puts only the ayahs from..to in order (the memorize check) and names the stage strip index k */
    var ayahs = surah(sn).ayahs, base = sub && sub.from ? sub.from : 1, items = mode === 'ayahs' ? (sub && sub.from ? ayahs.slice(sub.from - 1, sub.to) : ayahs.slice()) : L.splitWords(ayahs[ai]);
    var n = items.length, order = L.shuffle(L.range(n)), used = [], filled = [], sel = -1, done = 0, i;
    for (i = 0; i < n; i++) { used.push(false); filled.push(-1); }
    var back = backFn || function () { toSurahGames(sn); };
    clear(); focusHead(sn, sub && sub.k !== undefined ? sub.k : 4, back, t(mode === 'ayahs' ? 'game_train' : 'game_order'));
    if (!onComplete) {
      var modes = el('div', 'row');
      modes.appendChild(btn(t('ayahsMode'), mode === 'ayahs' ? 'b' : '', function () { gameOrder(sn, 'ayahs', 0); }));
      modes.appendChild(btn(t('wordsOfAyah', { n: ai + 1 }), mode === 'words' ? 'b' : '', function () { gameOrder(sn, 'words', ai); }));
      var pa = btn('◀', '', function () { gameOrder(sn, 'words', ai - 1); }), na = btn('▶', '', function () { gameOrder(sn, 'words', ai + 1); });
      pa.disabled = ai === 0; na.disabled = ai === ayahs.length - 1; modes.appendChild(pa); modes.appendChild(na); add(modes);
    }
    add(el('p', 'note', t('orderHelp')));
    var track = el('div', 'track'), eng = el('span', 'eng', '🚂'); eng.style[REAL ? 'right' : 'left'] = '0%'; track.appendChild(eng); add(track);
    var slotsEl = el('div', 'slots'), poolEl = el('div', 'chips'); if (REAL) { slotsEl.setAttribute('dir', 'rtl'); poolEl.setAttribute('dir', 'rtl'); }
    var slotEls = [], cardEls = [];
    function place(card, slot) {
      if (filled[slot] >= 0 || used[card]) return;
      if (L.fits(items, card, slot)) {
        filled[slot] = card; used[card] = true; done++; sel = -1;
        var s = slotEls[slot]; s.textContent = ''; s.appendChild(qtext('span', '', items[card], true)); s.classList.add('full');
        cardEls[card].classList.add('used'); cardEls[card].classList.remove('sel');
        reward(true, sub ? null : sn, true); eng.style[REAL ? 'right' : 'left'] = Math.round(done / n * 85) + '%';
        if (mode === 'ayahs') playAyah(sn, base + slot);
        if (done === n) setTimeout(function () { if (onComplete) { onComplete(); } else { finishGame(sn, mode === 'ayahs' ? 'train' : 'order'); } }, 600);
      } else { reward(false, sn, true); FX.shake(cardEls[card]); FX.shake(slotEls[slot]); }
    }
    for (i = 0; i < n; i++) (function (slot) {
      var s = el('button', 'slot', String(slot + 1)); s.type = 'button';
      s.addEventListener('click', function () { if (sel >= 0) place(sel, slot); });
      s.addEventListener('dragover', function (e) { e.preventDefault(); s.classList.add('over'); });
      s.addEventListener('dragleave', function () { s.classList.remove('over'); });
      s.addEventListener('drop', function (e) { e.preventDefault(); s.classList.remove('over'); var c = parseInt(e.dataTransfer.getData('text/plain'), 10); if (!isNaN(c)) place(c, slot); });
      slotEls.push(s); slotsEl.appendChild(s);
    })(i);
    order.forEach(function (idx) {
      var c = qtext('button', 'chip', items[idx], true); c.type = 'button'; c.draggable = true;
      c.addEventListener('click', function () { if (used[idx]) return; sel = sel === idx ? -1 : idx; cardEls.forEach(function (x, k) { x.classList.toggle('sel', k === sel); }); FX.sfx('pop'); });
      c.addEventListener('dragstart', function (e) { e.dataTransfer.setData('text/plain', String(idx)); });
      cardEls[idx] = c; poolEl.appendChild(c);
    });
    add(slotsEl); add(poolEl);
    var row = el('div', 'row'); row.appendChild(btn(t('shuffle'), '', function () { gameOrder(sn, mode, ai, onComplete, backFn, sub); })); add(row);
  }

  /* stage 5: the games menu (a game that cannot run with the data loaded is not listed) */
  function toSurahGames(sn) { show(function () { stageView(sn, 4); }); }
  /* ---- the GAMES BOARD (gamelib.js): a board of cards inside the surah's games stage, with a progress strip, sequential unlocking and no penalty. Short surah: one board for the whole surah.
     Long surah (portions): the board runs per PORTION, plus a review mix over the parts already shown. The existing games stay below under "More games". ---- */
  var libSel = {};
  function libSub(s, from, to) {   /* the surah clipped to a scope, for the match game (its numbers are shifted back by ctx.offset) */
    var sub = { ayahs: s.ayahs.slice(from - 1, to) }; if (s.words) sub.words = s.words.slice(from - 1, to); if (s.wordExp) sub.wordExp = s.wordExp.slice(from - 1, to); return sub;
  }
  function libCtx(sn, nums, review) {
    var s = surah(sn), from = nums[0], to = nums[nums.length - 1];
    var st = ctState(sn), words = st.words === 'approved' && st.r && st.r.words ? st.r.words : null, pending = false;   /* only the owner-approved kid wording ever reaches a game ... */
    if (PREVIEW && st.r && st.r.draft === true && st.r.pw && st.r.pw.length) { words = (words || []).concat(st.r.pw); pending = true; }   /* ... except in PREVIEW, where the PENDING-REVIEW list (draft file only: the imported words, or a held record) is added to the approved words, flagged so the board says so */
    var clips = {}, WC = window.QURAN_WORD_CLIPS; if (WC) Object.keys(WC).forEach(function (k) { var m = k.split(':'); if (+m[0] === sn) clips[m[1] + ':' + m[2]] = 1; });   /* which word clips exist for this surah (local manifest) */
    var sdat = storyData(sn), story = null; if (sdat) { story = { tafsir: sdat.tafsir, ranges: sdat.ranges }; }
    return { sn: sn, ayahs: s.ayahs, clips: clips, story: story, nums: nums, band: ageBand(), rnd: Math.random, surah: libSub(s, from, to), offset: from - 1, lang: LANG, review: !!review, words: words, pending: pending };
  }
  function libRange(from, to) { return L.range(to - from + 1).map(function (x) { return from + x; }); }
  function libStory(sn) {   /* a story that the project's OWN approved hadith file carries for this surah (verbatim, with its source); never written by us */
    var list = (HAD[sn] || []).filter(function (e) { return e.has_story; }); if (!list.length) return null;
    var e = list[0], d = el('details', 'gl-story'); d.appendChild(el('summary', '', t('glStory'))); d.appendChild(el('p', 'note', t('glStoryNote'))); d.appendChild(hadithCard(e));
    var src = el('p', 'srcline'); src.appendChild(el('strong', '', t('source') + ': ')); src.appendChild(document.createTextNode(colName(e))); d.appendChild(src); return d;
  }
  function libBoard(sn) {
    var GLb = window.QPGameLib; if (!GLb) return el('div');
    var s = surah(sn), p = P(sn), lib = p.lib = p.lib || { played: {}, doors: {} }, pp = portionPlan(sn), box = el('section', 'gl-board'), sig = GLb.signatureOf(sn), sc;
    if (sig) { box.classList.add('gl-sig'); box.classList.add('gl-sig-' + sig.theme); }
    box.appendChild(el('h2', '', t('glTitle')));
    if (libCtx(sn, [1], false).pending) box.appendChild(el('p', 'note gl-pending', t('glPendingWords')));   /* preview only: the meaning games on this board use wording that is still pending the owner's review */
    var story = libStory(sn); if (story) box.appendChild(story);
    var sto = storySection(sn); if (sto) box.appendChild(sto);
    var sta = storyAyahsSection(sn); if (sta) box.appendChild(sta);
    if (pp.long) {
      var sel = libSel[sn] && pp.portions.some(function (q) { return q.key === libSel[sn]; }) ? libSel[sn] : pp.portions[0].key, cur = pp.portions.filter(function (q) { return q.key === sel; })[0], chips = el('div', 'chips');
      box.appendChild(el('p', 'note', t('glPortion')));
      pp.portions.forEach(function (q) {
        var c = el('button', 'chip lat' + (q.key === sel ? ' sel' : ''), (p.mem[q.key] ? '\u2713 ' : '') + (q.from === q.to ? t('partOne', { n: q.n, a: q.from }) : t('partLabel', { n: q.n, a: q.from, b: q.to }))); c.type = 'button'; c.setAttribute('aria-pressed', String(q.key === sel));
        c.addEventListener('click', function () { libSel[sn] = q.key; show(function () { stageView(sn, 4); }); }); chips.appendChild(c);
      });
      box.appendChild(chips);
      sc = { key: cur.key, nums: libRange(cur.from, cur.to), label: cur.from === cur.to ? t('partOne', { n: cur.n, a: cur.from }) : t('partLabel', { n: cur.n, a: cur.from, b: cur.to }) };
      var learned = pp.portions.filter(function (q) { return p.mem[q.key]; });
      if (learned.length >= 2) {   /* a review mix over the parts already shown */
        var rn = []; learned.forEach(function (q) { rn = rn.concat(libRange(q.from, q.to)); });
        var rdef = GLb.get('review_mix'), rctx = libCtx(sn, rn, true);
        if (rdef && rdef.needs(Object.assign({}, rctx, { params: GLb.params(rctx.band) }))) {
          var rb = el('button', 'gl-card gl-review' + (lib.played['review:review_mix'] ? ' done' : '')); rb.type = 'button'; rb.appendChild(el('span', 'gl-name', t(rdef.nameKey))); rb.appendChild(el('span', 'gl-help note', t('glh_review_parts', { n: learned.length }))); rb.appendChild(el('span', 'gl-tags')).appendChild(el('span', 'gl-tag gl-purpose', t('pur_' + rdef.purpose)));
          rb.addEventListener('click', function () { show(function () { libPlay(sn, rdef, { key: 'review', nums: rn, label: t(rdef.nameKey), review: true }); }); }); box.appendChild(rb);
        }
      }
    } else sc = { key: 'all', nums: libRange(1, s.ayahs.length), label: title(sn) };
    var ctx = libCtx(sn, sc.nums, !pp.long && Object.keys(lib.played).filter(function (k) { return k.indexOf('all:') === 0; }).length >= 3), list = GLb.board(ctx);
    if (sig) list.sort(function (x, y) { return (y.def.id === sig.game ? 1 : 0) - (x.def.id === sig.game ? 1 : 0); }); else list = GLb.featuredFirst(sn, list);
    var look = GLb.lookOf(sn), doneN0 = list.filter(function (x) { return lib.played[sc.key + ':' + x.def.id]; }).length;
    if (look && !sig) {   /* every surah's own look and journey (colours, a shape, a pattern, a motif; nothing depicted, no religious text) */
      box.className += ' gl-look gl-pat-' + look.pattern; box.setAttribute('data-motif', look.motif); box.setAttribute('style', '--lk1:' + look.colours[0] + ';--lk2:' + look.colours[1] + ';--lk3:' + look.colours[2] + ';--lk4:' + look.colours[3]);
      box.appendChild(el('p', 'note gl-journey', t('glJourney', { name: title(sn), motif: t('glMotif_' + look.motif) })));
      var jr = el('div', 'gl-motifs'); jr.setAttribute('aria-hidden', 'true'); list.forEach(function (x, i) { var m = el('span', 'gl-motif gl-shape-' + look.shape + (lib.played[sc.key + ':' + x.def.id] ? ' lit' : '')); m.setAttribute('style', '--lk:' + look.colours[i % 4]); jr.appendChild(m); }); box.appendChild(jr);
    }
    var doneN = doneN0, strip = el('p', 'note gl-strip', t('glStrip', { a: doneN, b: list.length })); strip.setAttribute('role', 'status'); box.appendChild(strip);
    if (sig && sig.theme === 'doors') {   /* the signature look of the surah: one door per ayah (colours and shapes only), lit when an item about that ayah was answered */
      var doors = el('div', 'gl-doors'), lit = 0; doors.setAttribute('aria-hidden', 'true');
      sc.nums.slice(0, 8).forEach(function (num, i) { var d = el('span', 'gl-door' + (lib.doors[num] ? ' lit' : '')); d.setAttribute('style', '--door:' + sig.colours[i % sig.colours.length]); if (lib.doors[num]) lit++; doors.appendChild(d); });
      box.appendChild(doors); box.appendChild(el('p', 'note', t('glDoors', { a: lit, b: Math.min(8, sc.nums.length) })));
    }
    var cards = el('div', 'gl-cards');
    list.forEach(function (x, i) {
      var d = x.def, done = !!lib.played[sc.key + ':' + d.id], open = i === 0 || !!lib.played[sc.key + ':' + list[i - 1].def.id] || !!p.unlocked;
      var b = el('button', 'gl-card' + (done ? ' done' : '') + (open ? '' : ' lock') + (sig && d.id === sig.game ? ' sig' : '')); b.type = 'button'; b.setAttribute('aria-disabled', String(!open));
      if (sig && d.id === sig.game) b.appendChild(el('span', 'gl-tag gl-tag-sig', t('glSig')));
      else if (x.featured) b.appendChild(el('span', 'gl-tag gl-tag-sig', t('glFeatured')));
      b.classList.add('gl-look-' + d.look); b.setAttribute('data-interaction', d.interaction); b.appendChild(el('span', 'gl-name', t(d.nameKey))); b.appendChild(el('span', 'gl-help note', t(d.ideaKey)));
      var tags = el('span', 'gl-tags'); tags.appendChild(el('span', 'gl-tag gl-purpose', t('pur_' + d.purpose))); tags.appendChild(el('span', 'gl-tag', t('cat_' + d.category))); tags.appendChild(el('span', 'gl-tag', t('lvl_' + d.level))); tags.appendChild(el('span', 'gl-tag gl-state', done ? t('glPlayed') : (open ? t('glPlay') : t('glLockedTag')))); b.appendChild(tags);
      b.addEventListener('click', function () { if (!open) { toast(t('glLocked')); return; } show(function () { libPlay(sn, d, sc); }); });
      cards.appendChild(b);
    });
    box.appendChild(cards); return box;
  }
  function libList(sn, sc) {   /* the board for a scope, in the order shown (signature game first); the same list the cards use */
    var GLb = window.QPGameLib, s = libSub, pp = portionPlan(sn), lib = P(sn).lib || { played: {} }, sig = GLb.signatureOf(sn);
    var ctx = libCtx(sn, sc.nums, sc.review || (!pp.long && Object.keys(lib.played).filter(function (k) { return k.indexOf('all:') === 0; }).length >= 3)), list = GLb.board(ctx);
    if (sig) list.sort(function (x, y) { return (y.def.id === sig.game ? 1 : 0) - (x.def.id === sig.game ? 1 : 0); }); else list = GLb.featuredFirst(sn, list);
    return list;
  }
  function libFinish(sn, def, sc, msgKey, msgArgs) {
    var back0 = function () { show(function () { stageView(sn, 4); }); };
    if (sc.chain && sc.chain.length) { var st = sc.chain.shift(), sd = window.QPGameLib.get(st.id); show(function () { libRun(sn, sd, st.spec, sc, back0); }); return; }   /* the next part of a review */
    if (sc.rootDef) def = sc.rootDef;
    var p = P(sn); p.lib = p.lib || { played: {}, doors: {} }; p.lib.played[sc.key + ':' + def.id] = 1; if (sc.review) p.lib.played['review:' + def.id] = 1; p.played['lib:' + def.id] = 1; save(); celebrate(false);
    var back = function () { show(function () { stageView(sn, 4); }); }; clear(); focusHead(sn, 4, back, t(def.nameKey));
    var box = el('div', 'panel gl-done'); box.appendChild(el('h2', '', t(msgKey || 'glDone', msgArgs))); add(box);
    var list = sc.review ? [] : libList(sn, sc), at = -1; list.forEach(function (x, k) { if (x.def.id === def.id) at = k; });
    var nx = at >= 0 && at + 1 < list.length ? list[at + 1].def : null, r = el('div', 'row gl-endrow');
    if (nx) { box.appendChild(el('p', 'note', t('glNextOpen'))); r.appendChild(btn(t('glNextGame', { g: t(nx.nameKey) }), 'a big gl-next', function () { show(function () { libPlay(sn, nx, sc); }); })); }
    r.appendChild(btn(t('glBack'), 'big' + (nx ? '' : ' a'), back)); add(r);
  }
  function libBar(spec, i, n) {
    if (!spec.race) return pips(i + 1, n);
    var track = el('div', 'gl-track'), me = el('span', 'gl-runner'), rival = el('span', 'gl-rival');
    me.setAttribute('style', 'inset-inline-start:' + Math.round(i / n * 90) + '%'); rival.setAttribute('style', 'inset-inline-start:' + Math.round(i / n * 60) + '%');   /* the friendly shape never wins: it is always behind */
    track.appendChild(rival); track.appendChild(me); track.setAttribute('aria-hidden', 'true'); return track;
  }
  function libHead(sn, def, back) {   /* name, the one-line story (the surah's look: colours and shapes only) and the purpose tag */
    clear(); focusHead(sn, 4, back, t(def.nameKey)); curPage.className += ' gl-play gl-g-' + def.look;
    var sig = window.QPGameLib.signatureOf(sn); if (sig && def.id === sig.game) curPage.className += ' gl-sig-' + sig.theme;
    var h = el('div', 'gl-head'); h.appendChild(el('h2', 'gl-gname', t(def.nameKey))); h.appendChild(el('p', 'note gl-story-line', t(def.storyKey))); h.appendChild(el('p', 'gl-idea', t(def.ideaKey))); h.appendChild(el('span', 'gl-tag gl-purpose', t('pur_' + def.purpose))); add(h);
  }
  function libPlay(sn, def, sc) {
    var back = function () { show(function () { stageView(sn, 4); }); }, ctx = libCtx(sn, sc.nums, sc.review), s = surah(sn);
    if (def.id === 'say_it') {
      var unit = { key: 'gl:' + sc.key, label: sc.label, text: sc.nums.map(function (k) { return s.ayahs[k - 1]; }).join(' '), nums: sc.nums };
      hideUnit(sn, unit, { minLevel: 3, check: true, head: t(def.storyKey), onBack: back, onSaid: function () { libFinish(sn, def, sc); } }); return;
    }
    var spec = window.QPGameLib.session(def.id, ctx);
    if (spec && spec.chain) sc = Object.assign({}, sc, { chain: spec.chain.slice(), rootDef: def });   /* a review plays one round of each meaning game after the mixed questions */
    libRun(sn, def, spec, sc, back);
  }
  function libRun(sn, def, spec, sc, back) {
    if (spec && spec.type === 'order') { var done = function () { libFinish(sn, def, sc); }; if (spec.mode === 'ayahs') gameOrder(sn, 'ayahs', 0, done, back, { from: spec.from, to: spec.to, k: 4 }); else gameOrder(sn, 'words', spec.ayah - 1, done, back, { k: 4 }); return; }
    if (spec && spec.type === 'pairs') { libPairs(sn, def, spec, sc, back); return; }
    if (spec && spec.type === 'gap') { libGap(sn, def, spec, sc, back); return; }
    if (spec && spec.type === 'catch') { libCatch(sn, def, spec, sc, back); return; }
    if (spec && (spec.type === 'storyfind' || spec.type === 'cards')) { libStoryFind(sn, def, spec, sc, back); return; }
    if (spec && spec.type === 'activity') { libActivity(sn, def, spec, sc, back); return; }
    if (spec && spec.type === 'find') { libFind(sn, def, spec, sc, back); return; }
    if (spec && spec.type === 'path') { libPath(sn, def, spec, sc, back); return; }
    if (spec && spec.type === 'reveal') { libPeek(sn, def, spec, sc, back); return; }
    if (spec && spec.type === 'mpairs') { libMPairs(sn, def, spec, sc, back); return; }
    if (spec && spec.type === 'mrecall') { libMRecall(sn, def, spec, sc, back); return; }
    if (spec && spec.type === 'mmem') { libMMem(sn, def, spec, sc, back); return; }
    if (spec && spec.type === 'mtimed') { libTimed(sn, def, spec, sc, back); return; }
    if (!spec || !spec.rounds || !spec.rounds.length) { libHead(sn, def, back); add(el('p', 'note', t('glNone'))); add(btn(t('glBack'), 'a big', back)); return; }
    libChoices(sn, def, spec, sc, back);
  }
  function libDoor(sn, q) { var lb = P(sn).lib = P(sn).lib || { played: {}, doors: {} }; lb.doors = lb.doors || {}; if (q.ayah) lb.doors[q.ayah] = 1; if (q.ayah2) lb.doors[q.ayah2] = 1; save(); }
  function libHelp(def) { return el('p', 'note gl-how', t('glHow_' + def.interaction)); }
  /* DRAG: drag the word into the gap (or tap the word, then tap the gap) */
  function libGap(sn, def, spec, sc, back) {
    var GLb = window.QPGameLib, PRM = GLb.params(ageBand()), rounds = spec.rounds, i = 0; window.__lastLib = { sn: sn, id: def.id, spec: spec };
    function ask() {
      var q = rounds[i], tries = 0, settled = false, sel = -1, note = el('p', 'note chknote'), row = el('div', 'gl-chiprow'), chips = [], gap = el('button', 'gl-gap', '∅'), ptext = el('div', 'ptext gl-ptext'), parts = q.prompt.text.split('____');
      note.setAttribute('role', 'status'); libHead(sn, def, back); add(libHelp(def)); add(pips(i + 1, rounds.length));
      var pr = el('div', 'qprompt'); pr.appendChild(el('h2', '', t(q.prompt.labelKey))); ptext.setAttribute('dir', REAL ? 'rtl' : 'ltr');
      if (q.prompt.note) pr.appendChild(plain('p', 'gl-meaning-note', q.prompt.note, 'ar'));
      if (parts[0]) ptext.appendChild(qtext('span', '', parts[0], true)); gap.type = 'button'; gap.setAttribute('aria-label', t('glGap')); ptext.appendChild(gap); if (parts[1]) ptext.appendChild(qtext('span', '', parts[1], true)); pr.appendChild(ptext);
      if (q.prompt.audio) pr.appendChild(btn('🔊 ' + t('hear'), 'a', function () { playAyah(sn, q.prompt.audio); })); add(pr);
      function place(k) {
        if (settled || k < 0) return;
        if (k === q.answer) { settled = true; gap.textContent = ''; gap.appendChild(chipWord('span', 'gl-w', q.choices[k].text, true)); gap.classList.add('filled'); chips[k].classList.add('good'); chips.forEach(function (c) { c.disabled = true; }); reward(true, null, true); note.textContent = t('glRight'); libDoor(sn, q); add(libNextBtn(i + 1 >= rounds.length, function () { i++; if (i >= rounds.length) libFinish(sn, def, sc); else ask(); })); }
        else { tries++; reward(false, null, true); FX.shake(chips[k]); chips[k].disabled = true; chips[k].classList.add('tried'); chips[k].setAttribute('data-wrong', '1'); sel = -1; note.textContent = t('glHint'); if (tries >= PRM.hintAfter && !row.__show) { row.__show = btn(t('glShow'), '', function () { row.__show.disabled = true; var c = chips[q.answer]; c.disabled = false; settledShow(); }); add(row.__show); } }
      }
      function settledShow() { var k = q.answer; if (settled) return; settled = true; gap.textContent = ''; gap.appendChild(chipWord('span', 'gl-w', q.choices[k].text, true)); gap.classList.add('filled'); chips[k].classList.add('good'); chips.forEach(function (c) { c.disabled = true; }); note.textContent = t('glShown'); add(libNextBtn(i + 1 >= rounds.length, function () { i++; if (i >= rounds.length) libFinish(sn, def, sc); else ask(); })); }
      q.choices.forEach(function (ch, k) {
        var b = el('button', 'choice gl-chip'); b.type = 'button'; sizeToWord(b); b.appendChild(chipWord('span', 'gl-w', ch.text, true)); chips.push(b);
        var sx = 0, sy = 0, down = false, moved = false;
        b.addEventListener('pointerdown', function (e) { down = true; moved = false; sx = e.clientX || 0; sy = e.clientY || 0; });
        b.addEventListener('pointermove', function (e) { if (!down) return; var dx = (e.clientX || 0) - sx, dy = (e.clientY || 0) - sy; if (Math.abs(dx) + Math.abs(dy) > 12) { moved = true; b.classList.add('drag'); b.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; } });
        b.addEventListener('pointerup', function (e) { if (!down) return; down = false; b.classList.remove('drag'); b.style.transform = ''; if (moved && document.elementFromPoint) { var at = document.elementFromPoint(e.clientX, e.clientY); if (at && (at === gap || gap.contains(at))) { b.__dropped = true; place(k); } } });
        b.addEventListener('click', function () { if (b.__dropped) { b.__dropped = false; return; } if (settled || b.disabled) return; chips.forEach(function (c) { c.classList.remove('sel'); }); sel = k; b.classList.add('sel'); note.textContent = t('glTapGap'); });
        row.appendChild(b);
      });
      gap.addEventListener('click', function () { if (sel >= 0) place(sel); else note.textContent = t('glTapWord'); });
      add(row); add(note);
    }
    ask();
  }
  /* STORY FIND: read one Al-Muyassar sentence (verbatim) and tap the ayah of the story it explains; every ayah card has its own recording */
  function libStoryFind(sn, def, spec, sc, back) {
    var GLb = window.QPGameLib, PRM = GLb.params(ageBand()), rounds = spec.rounds, i = 0; window.__lastLib = { sn: sn, id: def.id, spec: spec };
    function ask() {
      var q = rounds[i], tries = 0, settled = false, note = el('p', 'note chknote'), cards = [];
      note.setAttribute('role', 'status'); libHead(sn, def, back); add(libHelp(def)); add(pips(i + 1, rounds.length));
      var pr = el('div', 'qprompt'); pr.appendChild(el('h2', '', t(q.prompt.labelKey))); if (q.prompt.text) { if (q.prompt.quran) { pr.appendChild(qtext('div', 'ptext gl-ptext', q.prompt.text, true)); if (q.prompt.audio) pr.appendChild(btn('\uD83D\uDD0A ' + t('hear'), 'a', function () { playAyah(sn, q.prompt.audio); })); } else pr.appendChild(plain('p', 'big gl-storyline', q.prompt.text, 'ar')); } add(pr);
      function done(msgKey) { settled = true; cards.forEach(function (c) { c.disabled = true; }); note.textContent = t(msgKey); add(libNextBtn(i + 1 >= rounds.length, function () { i++; if (i >= rounds.length) libFinish(sn, def, sc); else ask(); })); }
      var list = el('div', 'gl-storycards');
      q.choices.forEach(function (ch, k) {
        var row = el('div', 'gl-storyrow'), b = el('button', 'choice gl-storycard'); b.type = 'button'; b.appendChild(qtext('span', 'gl-w', ch.text, true)); cards.push(b);
        row.appendChild(btn('\uD83D\uDD0A', 'a round', function () { playAyah(sn, ch.ayah); })); row.appendChild(b);
        b.addEventListener('click', function () {
          if (settled || b.disabled) return;
          if (k === q.answer) { b.classList.add('good'); reward(true, null, true); libDoor(sn, q); done('glRight'); }
          else { tries++; reward(false, null, true); FX.shake(b); b.disabled = true; b.classList.add('tried'); b.setAttribute('data-wrong', '1'); note.textContent = t('glHint'); if (tries >= PRM.hintAfter && !list.__show) { list.__show = btn(t('glShow'), '', function () { list.__show.disabled = true; cards[q.answer].classList.add('good'); done('glShown'); }); add(list.__show); } }
        });
        list.appendChild(row);
      });
      add(list); add(note);
    }
    ask();
  }
  /* VOICE and MOVEMENT activities: a short list of steps over the existing recitation audio; nothing is scored, nothing is recorded */
  function libActivity(sn, def, spec, sc, back) {
    window.__lastLib = { sn: sn, id: def.id, spec: spec };
    var steps = [], i = 0, s = surah(sn);
    if (spec.kind === 'voice') {
      if (spec.p === 'tap') spec.ayahs.forEach(function (a, k) { steps.push({ s: 'tap', a: a, n: spec.counts[k] }); });
      else if (spec.p === 'call') { for (var k = 0; k < spec.ayahs.length; k += 2) { var a1 = spec.ayahs[k], a2 = spec.ayahs[k + 1]; if (a2) { steps.push({ s: 'hear', a: a1 }, { s: 'answer', a: a2 }, { s: 'check', a: a2 }); } else steps.push({ s: 'hear', a: a1 }, { s: 'say', a: a1 }); } }
      else spec.ayahs.forEach(function (a) { steps.push({ s: 'hear', a: a }, { s: 'say', a: a }); });
    } else spec.steps.forEach(function (st) { steps.push({ s: 'move', a: st.a, x: st.x, text: st.text }); });
    function go() { reward(true, null, true); i++; if (i >= steps.length) libFinish(sn, def, sc); else ask(); }
    function ask() {
      var st = steps[i], box = el('div', 'panel gl-act'), taps = 0, nx = null;
      libHead(sn, def, back); add(libHelp(def)); add(pips(i + 1, steps.length));
      box.appendChild(el('h2', '', t(st.s === 'move' ? (st.x === 'sway' ? 'actSway' : 'actMove') : 'act_' + st.s)));
      if (st.s !== 'answer') box.appendChild(qtext('div', 'ptext gl-ptext', s.ayahs[st.a - 1], true));
      if (st.s === 'move' && st.text) { box.appendChild(el('p', 'note', t('actMvWord'))); box.appendChild(qtext('span', 'gl-w gl-actword', st.text, true)); }
      if (st.s === 'move') box.appendChild(el('p', 'big gl-actmove', t('mv_' + st.x)));
      if (st.s !== 'answer') box.appendChild(btn('\uD83D\uDD0A ' + t('actHear'), 'a', function () { playAyah(sn, st.a); }));
      if (st.s === 'tap') {
        var cnt = el('p', 'note gl-tapcount', t('actTapN', { a: 0, b: st.n })); cnt.setAttribute('role', 'status');
        var tb = btn(t('actTapBtn'), 'big gl-tapbtn', function () { if (taps >= st.n) return; taps++; cnt.textContent = t('actTapN', { a: taps, b: st.n }); if (taps >= st.n && nx) nx.disabled = false; });
        box.appendChild(tb); box.appendChild(cnt);
      }
      add(box);
      var row = libNextBtn(i + 1 >= steps.length, go); nx = row.children[0]; if (st.s === 'tap') nx.disabled = true; add(row);
    }
    ask();
  }
  /* CATCH: hear one word (its local clip), tap it in the ayah */
  function playWordClip(sn, a1, pos) { V.stop(); player.pause(); mascot && mascot.state('listen'); player.onended = function () { mascot && mascot.state('idle'); }; player.onerror = function () { mascot && mascot.state('idle'); }; player.src = wordClipUrl(sn, a1, pos); var p = player.play(); if (p && p.catch) p.catch(function () { /* onerror: silent */ }); }
  function libCatch(sn, def, spec, sc, back) {
    var GLb = window.QPGameLib, PRM = GLb.params(ageBand()), rounds = spec.rounds, i = 0; window.__lastLib = { sn: sn, id: def.id, spec: spec };
    function ask() {
      var q = rounds[i], tries = 0, settled = false, note = el('p', 'note chknote'), row = el('div', 'gl-chiprow'), chips = [], target = GLb.norm(q.prompt.words[q.answer]);
      note.setAttribute('role', 'status'); libHead(sn, def, back); add(libHelp(def)); add(pips(i + 1, rounds.length));
      var pr = el('div', 'qprompt'); pr.appendChild(el('h2', '', t(q.prompt.labelKey))); pr.appendChild(btn('\uD83D\uDD0A ' + t('glHearWord'), 'a', function () { playWordClip(sn, q.prompt.clipAyah, q.prompt.clipPos); })); add(pr);
      function done(msgKey) { settled = true; chips.forEach(function (c) { c.disabled = true; }); note.textContent = t(msgKey); add(libNextBtn(i + 1 >= rounds.length, function () { i++; if (i >= rounds.length) libFinish(sn, def, sc); else ask(); })); }
      q.prompt.words.forEach(function (w, k) {
        var b = el('button', 'choice gl-chip'); b.type = 'button'; sizeToWord(b); b.appendChild(chipWord('span', 'gl-w', w, true)); chips.push(b);
        b.addEventListener('click', function () {
          if (settled || b.disabled) return;
          if (GLb.norm(w) === target) { b.classList.add('good'); reward(true, null, true); libDoor(sn, q); done('glRight'); }
          else { tries++; reward(false, null, true); FX.shake(b); b.disabled = true; b.classList.add('tried'); b.setAttribute('data-wrong', '1'); note.textContent = t('glHint'); if (tries >= PRM.hintAfter && !row.__show) { row.__show = btn(t('glShow'), '', function () { row.__show.disabled = true; chips[q.answer].classList.add('good'); done('glShown'); }); add(row.__show); } }
        });
        row.appendChild(b);
      });
      add(row); add(note);
    }
    ask();
  }
  /* FIND: tap the same word in both ayahs */
  function libFind(sn, def, spec, sc, back) {
    var GLb = window.QPGameLib, PRM = GLb.params(ageBand()), sig = GLb.signatureOf(sn), rounds = spec.rounds, i = 0; window.__lastLib = { sn: sn, id: def.id, spec: spec };
    function ask() {
      var q = rounds[i], tries = 0, settled = false, first = null, note = el('p', 'note chknote'), duo = el('div', 'gl-duo'), words = [[], []], all = [];
      note.setAttribute('role', 'status'); libHead(sn, def, back); add(libHelp(def)); add(pips(i + 1, rounds.length));
      var pr = el('div', 'qprompt'); pr.appendChild(el('h2', '', t(q.prompt.labelKey, { a: q.prompt.a, b: q.prompt.b }))); add(pr);
      function done(shown) { settled = true; all.forEach(function (w) { w.disabled = true; }); add(libNextBtn(i + 1 >= rounds.length, function () { i++; if (i >= rounds.length) libFinish(sn, def, sc); else ask(); })); }
      [[q.prompt.a, q.prompt.textA], [q.prompt.b, q.prompt.textB]].forEach(function (x, side) {
        var d = el('div', 'gl-panel'), row = el('div', 'gl-wordrow'); d.setAttribute('style', '--door:' + (sig ? sig.colours[side % sig.colours.length] : '#1f7a6d')); d.appendChild(el('p', 'note', t('ayahNo', { n: x[0] }))); row.setAttribute('dir', REAL ? 'rtl' : 'ltr');
        L.splitWords(x[1]).forEach(function (w) {
          var b = el('button', 'gl-wd'); b.type = 'button'; sizeToWord(b); b.appendChild(chipWord('span', 'gl-w', w, true)); b.__side = side; b.__w = GLb.norm(w); words[side].push(b); all.push(b);
          b.addEventListener('click', function () {
            if (settled || b.disabled) return;
            if (!first || first.__side === side) { if (first) first.classList.remove('sel'); first = b; b.classList.add('sel'); note.textContent = t('glTapOther'); return; }
            if (first.__w === b.__w) { first.classList.remove('sel'); first.classList.add('good'); b.classList.add('good'); reward(true, null, true); note.textContent = t('glRight'); libDoor(sn, q); done(); }
            else { tries++; reward(false, null, true); FX.shake(b); first.classList.remove('sel'); first = null; note.textContent = t('glHint'); if (tries >= PRM.hintAfter && !row.__show) { row.__show = btn(t('glShow'), '', function () { row.__show.disabled = true; all.forEach(function (w) { if (w.__w === GLb.norm(q.choices[q.answer].text)) w.classList.add('good'); }); note.textContent = t('glShown'); if (!settled) done(); }); add(row.__show); } }
          });
          row.appendChild(b);
        }); d.appendChild(row); duo.appendChild(d);
      });
      add(duo); add(note);
    }
    ask();
  }
  /* PATH: tap the words in order; each right tap moves the runner one step forward */
  function libPath(sn, def, spec, sc, back) {
    var GLb = window.QPGameLib, PRM = GLb.params(ageBand()), rounds = spec.rounds, i = 0; window.__lastLib = { sn: sn, id: def.id, spec: spec };
    function ask() {
      var r = rounds[i], p = 0, tries = 0, note = el('p', 'note chknote'), stones = [], row = el('div', 'gl-stones'), track = el('div', 'gl-track'), me = el('span', 'gl-runner'), rival = el('span', 'gl-rival'), n = r.words.length;
      note.setAttribute('role', 'status'); libHead(sn, def, back); add(libHelp(def)); track.appendChild(rival); track.appendChild(me); track.setAttribute('aria-hidden', 'true'); add(track);
      function step() { me.setAttribute('style', 'inset-inline-start:' + Math.round(p / n * 88) + '%'); rival.setAttribute('style', 'inset-inline-start:' + Math.round(p / n * 55) + '%'); }   /* the friendly shape is always behind */
      step(); add(btn('🔊 ' + t('hear'), 'a', function () { playAyah(sn, r.ayah); })); row.setAttribute('dir', REAL ? 'rtl' : 'ltr');
      r.stones.forEach(function (wi) {
        var b = el('button', 'gl-stone'); b.type = 'button'; sizeToWord(b); b.appendChild(chipWord('span', 'gl-w', r.words[wi], true)); b.__w = GLb.norm(r.words[wi]); stones.push(b);
        b.addEventListener('click', function () {
          if (b.disabled || p >= n) return;
          if (b.__w === GLb.norm(r.words[p])) { b.disabled = true; b.classList.add('good'); p++; step(); reward(true, null, true); note.textContent = t('glRight');
            if (p >= n) { libDoor(sn, { ayah: r.ayah }); stones.forEach(function (s) { s.disabled = true; }); add(libNextBtn(i + 1 >= rounds.length, function () { i++; if (i >= rounds.length) libFinish(sn, def, sc, 'glDoneRace'); else ask(); })); } }
          else { tries++; reward(false, null, true); FX.shake(b); note.textContent = t('glHint'); if (tries >= PRM.hintAfter && !row.__show) { row.__show = btn(t('glShow'), '', function () { stones.forEach(function (s) { if (!s.disabled && s.__w === GLb.norm(r.words[p])) { s.classList.add('sel'); } }); note.textContent = t('glShownNext'); }); add(row.__show); } }
        });
        row.appendChild(b);
      }); add(row); add(note);
    }
    ask();
  }
  /* REVEAL: say the next word from memory, then open its door */
  function libPeek(sn, def, spec, sc, back) {
    var ayahs = spec.ayahs, i = 0, s = surah(sn); window.__lastLib = { sn: sn, id: def.id, spec: spec };
    function ask() {
      var num = ayahs[i], ws = L.splitWords(s.ayahs[num - 1]), at = 0, doors = [], row = el('div', 'gl-doorrow'), note = el('p', 'note chknote'); note.setAttribute('role', 'status');
      libHead(sn, def, back); add(libHelp(def)); add(pips(i + 1, ayahs.length)); add(el('p', 'note', t('ayahNo', { n: num }))); row.setAttribute('dir', REAL ? 'rtl' : 'ltr');
      add(btn('🔊 ' + t('hear'), 'a', function () { playAyah(sn, num); }));
      function light() { doors.forEach(function (d, k) { d.disabled = k !== at; d.classList.toggle('next', k === at); }); }
      ws.forEach(function (w, k) {
        var d = el('button', 'gl-door2'); d.type = 'button'; sizeToWord(d); var face = chipWord('span', 'gl-w gl-hidden', w, true), mark = el('span', 'gl-q', '?'); d.appendChild(face); d.appendChild(mark); d.setAttribute('aria-label', t('glOpenDoor')); doors.push(d);
        d.addEventListener('click', function () { if (k !== at) return; d.classList.add('open'); d.disabled = true; at++; reward(true, null, true); note.textContent = at >= ws.length ? t('glWellDone') : t('glSayNext');
          if (at >= ws.length) { libDoor(sn, { ayah: num }); add(libNextBtn(i + 1 >= ayahs.length, function () { i++; if (i >= ayahs.length) libFinish(sn, def, sc); else ask(); })); } else light(); });
        row.appendChild(d);
      }); light(); add(row); note.textContent = t('glSayNext'); add(note);
    }
    ask();
  }
  /* PAIR: tap a word, then its meaning (or the other way round). A right pair stays; a wrong tap only asks again; "Show me" after the hint threshold. Only owner-approved kid wording. */
  function libMPairs(sn, def, spec, sc, back) {
    var GLb = window.QPGameLib, PRM = GLb.params(ageBand()), rounds = spec.rounds, i = 0; window.__lastLib = { sn: sn, id: def.id, spec: spec };
    function ask() {
      var q = rounds[i], tries = 0, left = q.pairs.length, first = null, note = el('p', 'note chknote'), all = [], wr = el('div', 'gl-wordrow'), mr = el('div', 'gl-meanrow'), shown = false;
      note.setAttribute('role', 'status'); libHead(sn, def, back); add(libHelp(def)); add(pips(i + 1, rounds.length)); wr.setAttribute('dir', REAL ? 'rtl' : 'ltr');
      function finish() { add(libNextBtn(i + 1 >= rounds.length, function () { i++; if (i >= rounds.length) libFinish(sn, def, sc); else ask(); })); all.forEach(function (b) { b.disabled = true; }); }
      function settle(a, b) { [a, b].forEach(function (x) { x.classList.remove('sel'); x.classList.add('good'); x.disabled = true; }); first = null; left--; libDoor(sn, { ayah: q.pairs[a.__k].a }); if (left === 0) { reward(true, null, true); note.textContent = t('glRight'); finish(); } else note.textContent = t('glTapOther'); }
      function tap(b) {
        if (b.disabled || left === 0) return;
        if (!first || first.__side === b.__side) { if (first) first.classList.remove('sel'); first = b; b.classList.add('sel'); note.textContent = t('glTapOther'); return; }
        if (first.__k === b.__k) { reward(true, null, true); settle(first, b); }
        else { tries++; reward(false, null, true); FX.shake(b); first.classList.remove('sel'); first = null; note.textContent = t('glHint'); if (tries >= PRM.hintAfter && !shown) { shown = true; add(btn(t('glShow'), '', function () { all.forEach(function (x) { if (!x.disabled) x.classList.add('good'); }); note.textContent = t('glShown'); if (left > 0) { left = 0; finish(); } })); } }
      }
      q.pairs.forEach(function (p, k) { var b = el('button', 'gl-wd'); b.type = 'button'; sizeToWord(b); b.appendChild(chipWord('span', 'gl-w', p.t, true)); b.__side = 0; b.__k = k; b.addEventListener('click', function () { tap(b); }); all.push(b); wr.appendChild(b); });
      q.order.forEach(function (k) { var b = el('button', 'gl-mean'); b.type = 'button'; b.appendChild(plain('span', 'gl-w', q.pairs[k].ar, 'ar')); b.__side = 1; b.__k = k; b.addEventListener('click', function () { tap(b); }); all.push(b); mr.appendChild(b); });
      add(wr); add(mr); add(note);
    }
    ask();
  }
  /* RECALL: see the word, say what it means, then tap to see the approved wording. Nothing is scored or tested. */
  function libMRecall(sn, def, spec, sc, back) {
    var rounds = spec.rounds, i = 0; window.__lastLib = { sn: sn, id: def.id, spec: spec };
    function ask() {
      var q = rounds[i], card = el('div', 'gl-recall'), shown = false; libHead(sn, def, back); add(libHelp(def)); add(pips(i + 1, rounds.length));
      var w = el('div', 'qprompt'); w.appendChild(el('h2', '', t('q.recall'))); w.appendChild(qtext('div', 'ptext gl-ptext', q.t, true)); add(w);
      var ans = el('div', 'gl-recall-ans'); ans.setAttribute('aria-live', 'polite'); card.appendChild(ans);   /* empty until the tap: the meaning is not in the page before that */
      var rv = btn(t('glRevealMeaning'), 'a big', function () { if (shown) return; shown = true; ans.appendChild(plain('p', 'gl-w', q.ar, 'ar')); rv.disabled = true; libDoor(sn, { ayah: q.a }); add(libNextBtn(i + 1 >= rounds.length, function () { i++; if (i >= rounds.length) libFinish(sn, def, sc); else ask(); })); });
      card.appendChild(rv); add(card);
    }
    ask();
  }
  /* MEMORY: word cards and meaning cards, shown face-up for 4 seconds, then turned over; flip two; a right pair stays, a wrong pair turns back (no penalty). Only owner-approved kid wording. */
  function libMMem(sn, def, spec, sc, back) {
    var PRM = window.QPGameLib.params(ageBand()), rounds = spec.rounds, ri = 0; window.__lastLib = { sn: sn, id: def.id, spec: spec };
    function ask() {
      var q = rounds[ri], cards = [], open = [], matched = 0, miss = 0, locked = true, shown = false, note = el('p', 'note chknote'), grid = el('div', 'gl-pairs gl-mmgrid');
      q.pairs.forEach(function (p, k) { cards.push({ k: k, w: true, text: p.t }); cards.push({ k: k, w: false, text: p.ar }); }); cards = L.shuffle(cards);
      libHead(sn, def, back); add(libHelp(def)); add(pips(ri + 1, rounds.length)); note.setAttribute('role', 'status');
      function done() { cards.forEach(function (c) { c.el.disabled = true; }); add(libNextBtn(ri + 1 >= rounds.length, function () { ri++; if (ri >= rounds.length) libFinish(sn, def, sc); else ask(); })); }
      cards.forEach(function (c) {
        var b = el('button', 'gl-mc open' + (c.w ? ' gl-mc-w' : '')); b.type = 'button'; b.appendChild(c.w ? chipWord('span', 'gl-pt', c.text, true) : plain('span', 'gl-pt', c.text, 'ar')); b.appendChild(el('span', 'gl-back', '\u2605')); b.setAttribute('aria-label', t('glCard')); c.el = b;
        b.addEventListener('click', function () {
          if (locked || c.on || open.length >= 2) return; c.on = true; b.classList.add('open'); open.push(c);
          if (open.length === 2) {
            if (open[0].k === open[1].k && open[0].w !== open[1].w) { open[0].el.classList.add('matched'); open[1].el.classList.add('matched'); libDoor(sn, { ayah: q.pairs[open[0].k].a }); open = []; matched++; reward(true, null, true); note.textContent = t('glMatched'); if (matched === q.pairs.length) done(); }
            else { miss++; reward(false, null, true); var pr = open; open = []; note.textContent = t('glHint'); setTimeout(function () { pr.forEach(function (x) { x.on = false; x.el.classList.remove('open'); }); }, PRM.pauseMs);
              if (miss >= PRM.hintAfter + 2 && !shown) { shown = true; add(btn(t('glShow'), '', function () { cards.forEach(function (x) { x.on = true; x.el.classList.add('open'); x.el.classList.add('matched'); }); note.textContent = t('glShown'); if (matched < q.pairs.length) { matched = q.pairs.length; done(); } })); } }
          }
        });
        grid.appendChild(b);
      });
      add(grid); add(note); note.textContent = t('glLook');
      setTimeout(function () { cards.forEach(function (c) { c.el.classList.remove('open'); }); locked = false; note.textContent = ''; }, 4000);
    }
    ask();
  }
  /* TIMED (ages 9-15): as many meanings as you can find in the time; no penalty, a wrong choice only asks again, the clock ending is just the end. */
  function libTimed(sn, def, spec, sc, back) {
    var GLb = window.QPGameLib, PRM = GLb.params(ageBand()), rounds = spec.rounds, i = 0, found = 0, left = spec.seconds, over = false, mine = null, timer = null; window.__lastLib = { sn: sn, id: def.id, spec: spec };
    function end() { if (over) return; over = true; clearInterval(timer); libFinish(sn, def, sc, 'glTimedDone', { n: found }); }
    function ask() {
      if (over) return; if (i >= rounds.length) { end(); return; }
      var q = rounds[i], tries = 0, settled = false, note = el('p', 'note chknote'), gapMode = q.kind === 'mgap' || q.kind === 'finish' || q.kind === 'missing', box = el('div', 'choices gl-ch ' + (gapMode ? 'gl-words' : 'chk'));
      note.setAttribute('role', 'status'); libHead(sn, def, back); mine = curPage; add(libHelp(def));
      var clock = el('p', 'note gl-clock', t('glClock', { s: left })), bar = el('div', 'gl-timebar'), fill = el('span', ''); fill.setAttribute('style', 'width:' + Math.max(0, Math.round(100 * left / spec.seconds)) + '%'); bar.appendChild(fill); bar.setAttribute('aria-hidden', 'true'); add(clock); add(bar);
      var pr = el('div', 'qprompt'); pr.appendChild(el('h2', '', t(q.prompt.labelKey))); if (q.prompt.note) pr.appendChild(plain('p', 'gl-meaning-note', q.prompt.note, 'ar')); if (q.prompt.text) pr.appendChild(qtext('div', 'ptext gl-ptext', q.prompt.text, true)); add(pr);
      timerTick = function () { clock.textContent = t('glClock', { s: Math.max(0, left) }); fill.setAttribute('style', 'width:' + Math.max(0, Math.round(100 * left / spec.seconds)) + '%'); };
      function next(ms) { settled = true; Array.prototype.forEach.call(box.children, function (c) { c.disabled = true; }); setTimeout(function () { if (!over && mine === curPage) { i++; ask(); } }, ms); }
      q.choices.forEach(function (ch, k) {
        var b = el('button', 'choice'); b.type = 'button'; if (gapMode) { sizeToWord(b); b.appendChild(chipWord('span', 'gl-w', ch.text, true)); } else b.appendChild(!ch.quran ? plain('span', 'gl-w', ch.text, 'ar') : qtext('span', 'gl-w', ch.text, true));
        b.addEventListener('click', function () {
          if (settled || b.disabled || over) return;
          if (k === q.answer) { reward(true, null, true); b.classList.add('good'); found++; note.textContent = t('glRight'); libDoor(sn, q); next(350); }
          else { tries++; reward(false, null, true); FX.shake(b); b.disabled = true; b.classList.add('tried'); b.setAttribute('data-wrong', '1'); note.textContent = t('glHint'); if (tries >= PRM.hintAfter && !box.__show) { box.__show = btn(t('glShow'), 'gl-show', function () { box.__show.disabled = true; box.children[q.answer].classList.add('good'); note.textContent = t('glShown'); next(900); }); add(box.__show); } }
        });
        box.appendChild(b);
      });
      add(box); add(note);
    }
    var timerTick = function () {};
    timer = setInterval(function () { if (over) return; if (mine !== curPage) { over = true; clearInterval(timer); return; } left--; timerTick(); if (left <= 0) end(); }, 1000);
    ask();
  }
  function libNextBtn(last, go) { var r = el('div', 'row gl-nextrow'); r.appendChild(btn(t(last ? 'glFinish' : 'glNext'), 'a big gl-next', go)); return r; }
  function libChoices(sn, def, spec, sc, back) {
    var GLb = window.QPGameLib, PRM = GLb.params(ageBand()), rounds = spec.rounds, i = 0, tries = 0; window.__lastLib = { sn: sn, id: def.id, spec: spec };   /* a hook for the tests */
    function ask() {
      var q = rounds[i], note = el('p', 'note chknote'), wordy = q.kind === 'missing' || q.kind === 'odd' || q.kind === 'clasp' || q.kind === 'mgap', box = el('div', 'choices gl-ch ' + (wordy ? 'gl-words' : 'chk')), settled = false, nextRow = null; tries = 0; note.setAttribute('role', 'status');
      libHead(sn, def, back); add(libBar(spec, i, rounds.length));
      var pr = el('div', 'qprompt'); pr.appendChild(el('h2', '', t(q.prompt.labelKey, { n: q.prompt.num, a: q.prompt.a, b: q.prompt.b }))); var ptext = null;
      if (q.prompt.textA) {   /* the clasp: two ayahs side by side */
        var duo = el('div', 'gl-duo'); [[q.prompt.a, q.prompt.textA, 0], [q.prompt.b, q.prompt.textB, 1]].forEach(function (x) { var d = el('div', 'gl-panel'), sg = GLb.signatureOf(sn); d.setAttribute('style', '--door:' + (sg ? sg.colours[x[2] % sg.colours.length] : '#1f7a6d')); d.appendChild(el('p', 'note', t('ayahNo', { n: x[0] }))); d.appendChild(qtext('div', 'ptext', x[1], true)); duo.appendChild(d); }); pr.appendChild(duo);
      } else if (q.prompt.text) { if (q.prompt.note) pr.appendChild(plain('p', 'gl-meaning-note', q.prompt.note, 'ar')); ptext = qtext('div', 'ptext gl-ptext', q.prompt.text, true); pr.appendChild(ptext); }
      if (q.prompt.audio) pr.appendChild(btn('🔊 ' + t('hear'), 'a', function () { playAyah(sn, q.prompt.audio); }));
      add(pr);
      function settle(shown) {   /* a big Next (or Finish) button after a right answer or after "Show me" */
        if (settled) return; settled = true; if (q.prompt.full && ptext) ptext.textContent = q.prompt.full;
        nextRow = libNextBtn(i + 1 >= rounds.length, function () { i++; if (i >= rounds.length) libFinish(sn, def, sc, spec.race ? 'glDoneRace' : 'glDone'); else ask(); }); add(nextRow);
        Array.prototype.forEach.call(box.children, function (c) { c.disabled = true; });
      }
      q.choices.forEach(function (ch, k) {
        var b = el('button', 'choice'); b.type = 'button'; if (wordy) { sizeToWord(b); b.appendChild(chipWord('span', 'gl-w', ch.text, !!ch.quran)); } else b.appendChild(!ch.quran && (q.kind === 'meaning' || q.kind === 'mgap') ? plain('span', 'gl-w', ch.text, 'ar') : qtext('span', 'gl-w', ch.text, !!ch.quran));   /* approved kid wording is Arabic: right-to-left whatever the UI language */
        b.addEventListener('click', function () {
          if (settled || b.disabled) return;
          if (k === q.answer) {
            reward(true, null, true); note.textContent = t('glRight'); b.classList.add('good'); var lb = P(sn).lib; lb.doors[q.ayah] = 1; if (q.ayah2) lb.doors[q.ayah2] = 1; save(); settle();
          } else {
            tries++; reward(false, null, true); FX.shake(b); b.disabled = true; b.classList.add('tried'); b.setAttribute('data-wrong', '1'); note.textContent = t('glHint');
            if (tries >= PRM.hintAfter && !box.__show) { box.__show = btn(t('glShow'), '', function () { var right = box.children[q.answer]; right.classList.add('good'); note.textContent = t('glShown'); box.__show.disabled = true; settle(); }); add(box.__show); }
          }
        });
        box.appendChild(b);
      });
      add(box); add(note);
    }
    ask();
  }
  function libPairs(sn, def, spec, sc, back) {   /* twin cards: the SAME word on two cards; shown face-up for 3 seconds, then turned over; never a blank card */
    var PRM = window.QPGameLib.params(ageBand()), cards = [], open = [], matched = 0, miss = 0, locked = true, note = el('p', 'note chknote'), grid = el('div', 'gl-pairs');
    spec.words.forEach(function (w, id) { cards.push({ id: id, text: w }); cards.push({ id: id, text: w }); }); cards = L.shuffle(cards);
    libHead(sn, def, back); note.setAttribute('role', 'status'); window.__lastLib = { sn: sn, id: def.id, spec: spec };
    cards.forEach(function (c) {
      var b = el('button', 'gl-pc open'); b.type = 'button'; sizeToWord(b); var face = chipWord('span', 'gl-pt', c.text, true); b.appendChild(face); b.appendChild(el('span', 'gl-back', '★')); b.setAttribute('aria-label', t('glCard')); c.el = b;
      b.addEventListener('click', function () {
        if (locked || c.on || open.length >= 2) return; c.on = true; b.classList.add('open'); open.push(c);
        if (open.length === 2) {
          if (open[0].id === open[1].id) { open[0].el.classList.add('matched'); open[1].el.classList.add('matched'); open = []; matched++; reward(true, null, true); note.textContent = t('glMatched'); if (matched === spec.words.length) add(libNextBtn(true, function () { libFinish(sn, def, sc); })); }
          else { miss++; reward(false, null, true); var pair = open; open = []; note.textContent = t('glHint'); setTimeout(function () { pair.forEach(function (x) { x.on = false; x.el.classList.remove('open'); }); }, PRM.pauseMs); }
        }
      });
      grid.appendChild(b);
    });
    add(grid); add(note); note.textContent = t('glLook');
    setTimeout(function () { cards.forEach(function (c) { c.el.classList.remove('open'); }); locked = false; note.textContent = ''; }, 3000);
  }
  function stage5(sn) {
    var p = P(sn), played = Object.keys(p.played).length, grid = el('div', 'grid');
    add(libBoard(sn)); add(el('h3', 'gl-more', t('glMore')));
    add(el('p', 'big', t('gamesPlayed', { a: played })));
    Games.ids.filter(function (id) { return Games.status(sn, id) !== 'hide'; }).forEach(function (id) {
      var b = el('button', 'game' + (p.played[id] ? ' b' : '')); b.type = 'button';
      b.appendChild(el('span', 'gi', Games.icon[id])); b.appendChild(el('span', '', t('game_' + id)));
      b.addEventListener('click', function () {
        show(function () {
          if (id === 'hide') gameHide(sn); else if (id === 'train') gameOrder(sn, 'ayahs', 0); else if (id === 'order') gameOrder(sn, 'words', 0); else Games.play(sn, id);
        });
      });
      grid.appendChild(b);
    });
    add(grid);
    if (played >= 3 && !p.done[4]) complete(sn, 4);
    if (p.done[4] || played >= 3) { var r = el('div', 'row'); r.appendChild(btn(t('cont'), 'a', function () { complete(sn, 4); toPath(sn); })); add(r); }
  }

  /* stage 6: final test, then badge and certificate */
  function stage6(sn) {
    var s = surah(sn), n = s.ayahs.length, fx = finalExtras(sn);   /* seam: null on every normal route */
    if (fx) add(fx);
    add(el('p', 'big', t('ft1') + ' \u2192 ' + t('ft2') + ' \u2192 ' + t('ft3')));
    var r = el('div', 'row'); r.appendChild(btn(t('cont'), 'big a', function () { show(part1); })); add(r);
    function toStage() { show(function () { stageView(sn, 5); }); }
    function part1() { gameOrder(sn, 'ayahs', 0, function () { show(part2); }, toStage); curPage.insertBefore(el('h2', '', t('ft1')), curPage.children[1] || null); }
    function part2() {
      var qs = Q.make(s, ['missing'], Math.min(6, Math.max(3, n)), { lang: LANG }), i = 0, right = 0;
      (function ask() {
        clear(); focusHead(sn, 5, toStage, t('ft2') + ' (' + (i + 1) + '/' + qs.length + ')');
        var q = qs[i], p = el('div', 'qprompt'); p.appendChild(qtext('div', 'ptext', q.prompt.text, true)); add(p);
        var box = el('div', 'choices');
        q.choices.forEach(function (ch, k) {
          var b = el('button', 'choice'); b.type = 'button'; b.appendChild(qtext('span', '', ch.text, true));
          b.addEventListener('click', function () { var ok = k === q.answer; if (ok) right++; reward(ok, sn); i++; setTimeout(function () { if (i < qs.length) ask(); else part2end(); }, 900); });
          box.appendChild(b);
        });
        add(box);
      })();
      function part2end() {
        var need = Math.ceil(qs.length * 0.7);
        if (right < need) {
          clear(); head(t('ftTry'), t('score') + ': ' + right + ' / ' + qs.length, toStage);
          var rw = el('div', 'row'); rw.appendChild(btn(t('retry'), 'a', function () { show(part2); })); add(rw);
        } else show(part3);
      }
    }
    function part3() {
      var all = units(sn).filter(function (x) { return x.full; })[0];
      function finish() { complete(sn, 5); addStar(sn, 10); celebrate(true); show(function () { certificate(sn); }); }
      if (!all) {   /* a long surah has no whole-surah unit: the final part goes through its portions in order */
        var ps = units(sn), pi = 0;
        (function go() { hideUnit(sn, ps[pi], { minLevel: 4, check: true, head: t('ft3'), onBack: toStage, onSaid: function () { pi++; if (pi < ps.length) go(); else finish(); } }); })();   /* the same check as the memorize stage, per portion */
        return;
      }
      hideUnit(sn, all, { minLevel: 4, check: true, head: t('ft3'), onBack: toStage, onSaid: finish });   /* the same check as the memorize stage */
    }
  }

  function logoEl() {
    var tile = el('span', 'logo-tile'), img = document.createElement('img'); img.src = LOGO_TRY[0]; img.alt = brandName();
    tile.appendChild(img); wireLogo(img, tile); return tile;
  }
  function certificate(sn) {
    activeSn = sn; activeK = 5; clear(); head(t('badge'), title(sn), function () { toPath(sn); });
    var c = el('div', 'cert'); c.appendChild(logoEl()); c.appendChild(el('div', 'bigem', '🏅'));
    var name = el('input', 'nameIn'); name.type = 'text'; name.placeholder = t('certName'); name.setAttribute('aria-label', t('certName')); c.appendChild(name);
    var lines = el('div', 'certbody');
    [[LANG, LANG === 'ar' ? window.QP_AR : window.QP_EN]].forEach(function (L2) {
      if (!L2[1]) return;
      var d = el('div'); d.appendChild(plain('h2', '', L2[1].certTitle, L2[0]));
      var who = plain('p', 'big', '', L2[0]), nm = plain('span', 'who', '…', L2[0]); who.appendChild(nm);
      who.appendChild(document.createTextNode(' ' + L2[1].certBody + ' '));
      var sx = surah(sn); who.appendChild(qtext('strong', '', L2[0] === 'ar' && REAL ? sx.name_ar : (sx.name_en || sx.name_ar), L2[0] === 'ar'));
      d.appendChild(who); lines.appendChild(d);
      name.addEventListener('input', function () { nm.textContent = name.value || '…'; });
    });
    c.appendChild(lines); c.appendChild(el('p', 'note', t('gameNote'))); c.appendChild(el('p', 'note', t('certDate') + ': ' + new Date().toLocaleDateString()));
    var row = el('div', 'row'); row.appendChild(btn(t('print'), 'a', function () { if (window.print) window.print(); })); c.appendChild(row);
    add(c); guide('cert'); mascot.state('happy');
  }

  function progress() {
    activeSn = null; activeK = -1; clear(); head(t('progress'), t('starsCount', { a: total() }), function () { show(home); });
    var tb = el('table', 'prog'), hr = el('tr');
    ['', '★', '1', '2', '3', '4', '5', '6'].forEach(function (h) { hr.appendChild(el('th', '', h)); }); tb.appendChild(hr);
    surahNums().forEach(function (sn) {
      var tr = el('tr'), p = P(sn); tr.appendChild(el('td', 'pname', title(sn))); tr.appendChild(el('td', '', '★ ' + starsOf(sn)));
      for (var k = 0; k < 6; k++) tr.appendChild(el('td', '', (k + 1) + (p.done[k] ? '✓' : '○')));
      tb.appendChild(tr);
    });
    var wrap = el('div', 'prog-wrap'); wrap.appendChild(tb); add(wrap);
  }

  /* ---------- games context ---------- */
  Games = window.QPGames({
    t: t, el: el, btn: btn, qtext: qtext, clear: clear, page: function () { return curPage; }, backBtn: backBtn, FX: FX, L: L, Q: Q,
    focusHead: focusHead, pips: pips, lang: function () { return LANG; }, surah: surah, playAyah: playAyah, reward: reward, finish: finishGame,
    back: function (sn) { toSurahGames(sn); }, active: function (sn) { activeSn = sn; activeK = 4; renderSide(); }
  });

  /* ---------- chrome ---------- */
  document.getElementById('starIc').appendChild(icon('star'));
  /* the logo is a file the owner supplies (brand/jawwid-logo.png; .jpg/.svg/.webp are tried too). If none loads, the wordmark is shown instead: never a broken image. */
  var LOGO_TRY = ['brand/jawwid-logo.png', 'brand/jawwid-logo.jpg', 'brand/jawwid-logo.svg', 'brand/jawwid-logo.webp'];
  function wireLogo(img, tile) {
    var k = 0;
    function fail() { k++; if (k < LOGO_TRY.length) { img.src = LOGO_TRY[k]; } else { tile.textContent = ''; tile.appendChild(el('span', 'wordmark', brandName())); } }
    img.onerror = fail;
    if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) fail();   /* failed before the handler existed */
  }
  wireLogo(document.getElementById('logoImg'), document.getElementById('logoTile'));
  /* bottom dock: navigation and the celebration menu (moved out of the header) */
  [['dockHome', 'home', 'navHome'], ['dockProg', 'medal', 'navProgress'], ['dockFun', 'sparkle', 'navFun']].forEach(function (d) { document.getElementById(d[0] + 'Ic').appendChild(icon(d[1])); });
  document.getElementById('dockHome').addEventListener('click', function () { show(home); });
  document.getElementById('dockProg').addEventListener('click', function () { show(progress); });
  var TH = window.QPTheme, NEXT_THEME = { auto: 'light', light: 'dark', dark: 'auto' }, THEME_IC = { auto: 'contrast', light: 'sun', dark: 'moon' };
  function markTheme() {
    var pf = TH ? TH.pref() : 'auto', b = document.getElementById('themeBtn'), ic = document.getElementById('themeIc'), tx = document.getElementById('themeTx');
    if (!b || !ic || !tx) return;
    var label = t('theme' + pf.charAt(0).toUpperCase() + pf.slice(1)); ic.textContent = ''; ic.appendChild(icon(THEME_IC[pf])); tx.textContent = label;
    b.setAttribute('aria-label', t('themeCycle', { m: label })); b.setAttribute('title', t('themeCycle', { m: label })); b.setAttribute('data-mode', pf);
  }
  document.getElementById('themeBtn').addEventListener('click', function () { var pf = TH ? TH.pref() : 'auto'; if (TH) TH.set(NEXT_THEME[pf]); markTheme(); });
  markTheme();
  /* teacher toggle (laptop) and the guide button (replays the guide's last line) */
  document.getElementById('teacherToggleIc').appendChild(icon('chev'));
  document.getElementById('teacherToggle').addEventListener('click', function () { teacherOpen = !teacherOpen; renderSide(); });
  document.getElementById('dockGuide').addEventListener('click', function () { if (lastGuide) guide(lastGuide); });
  document.getElementById('dockFun').addEventListener('click', function () {
    var c = document.getElementById('celeb'), on = c.hidden; c.hidden = !on; document.getElementById('dockFun').setAttribute('aria-expanded', String(on));
  });
  mascot = window.QPMascot.create(document.getElementById('dockIn'), { charHost: document.getElementById('guideSlot'), talkHost: document.getElementById('dock') }); mascot.setCharacter('owl');
  document.getElementById('homeBtn').addEventListener('click', function () { show(home); });
  document.getElementById('progBtn').addEventListener('click', function () { show(progress); });
  document.getElementById('langEn').addEventListener('click', function () { setLang('en'); });
  document.getElementById('langAr').addEventListener('click', function () { setLang('ar'); });
  var cels = document.querySelectorAll('.cel');
  function markCel() { Array.prototype.forEach.call(cels, function (b) { b.classList.toggle('on', b.getAttribute('data-k') === store.celeb); }); }
  Array.prototype.forEach.call(cels, function (b) { b.addEventListener('click', function () { store.celeb = b.getAttribute('data-k'); save(); markCel(); FX.celebrate(store.celeb); }); });
  if (!REAL) document.getElementById('demoBanner').hidden = false;

  /* ---------- preview routing (preview.html): ?preview=1&lang=ar&state=mid&go=stage:114:3 ---------- */
  function route(spec) {
    var a = spec.split(':'), modalFor = null, sn, k;
    if (a[0] === 'hadith') {   /* hadith:story | hadith:nostory [:modal]  -> stage 3 of the first surah with such an approved entry */
      var want = a[1] === 'story', found = null;
      Object.keys(HAD).forEach(function (hk) { if (!found && DATA.surahs[hk]) HAD[hk].forEach(function (e) { if (!found && !!e.has_story === want) found = e; }); });
      if (!found) { show(home); return; }
      if (a[2] === 'modal') modalFor = found;
      a = ['stage', String(found.surah.number), '3']; if (params.state === undefined) params.state = 'mid';
    }
    sn = a[1] ? parseInt(a[1], 10) : surahNums()[0]; k = a[2] ? parseInt(a[2], 10) : 1;
    if (REF_MODE && params.range) { var rg = params.range.split('-'); if (a[0] === 'stage' && validRange(sn, parseInt(rg[0], 10), parseInt(rg[1], 10))) REFU = { sn: sn, from: parseInt(rg[0], 10), to: parseInt(rg[1], 10) }; }
    var p = P(sn);
    if (params.state === 'mid') p.done = [1, 1, 1, 0, 0, 0]; else if (params.state === 'done') { p.done = [1, 1, 1, 1, 1, 1]; p.mem = {}; }
    if (PREVIEW) { if (!{ path: 1, home: 1, progress: 1 }[a[0]]) p.unlocked = 1; store.stars[sn] = params.state === 'fresh' ? 0 : 12; Object.keys(p.heard).length || surah(sn).ayahs.forEach(function (_, i) { if (params.state) p.heard[i] = 1; }); refreshTotal();
      if (params.learned) { var pl = portionPlan(sn); if (pl.long) pl.portions.slice(0, Number(params.learned) || 2).forEach(function (q) { p.mem[q.key] = 1; }); else { var lb0 = p.lib = p.lib || { played: {}, doors: {} }; ['listen', 'match', 'missing'].forEach(function (id) { lb0.played['all:' + id] = 1; }); } }   /* preview only: marks parts learned so the review card can be measured */
    }
    var go = {
      home: home, progress: progress, path: function () { pathView(sn); }, stage: function () { stageView(sn, k - 1); }, cert: function () { certificate(sn); },
      game: function () { if (a[2] === 'hide') gameHide(sn); else if (a[2] === 'train') gameOrder(sn, 'ayahs', 0); else if (a[2] === 'order') gameOrder(sn, 'words', 0); else Games.play(sn, a[2]); },
      hide: function () { hideUnit(sn, units(sn)[0], { minLevel: 3, onBack: function () {}, onSaid: function () {} }); },
      mechanics: function () { if (REF_MODE) refMechanics(); else home(); },
      unit: function () { if (!REF_MODE) return home(); var f = parseInt(a[2], 10), to = parseInt(a[3], 10); if (a[1] && validRange(sn, f, to)) { REFU = { sn: sn, from: f, to: to }; refJourney(sn); } else refUnitSetup(); },
      review: function () { if (REF_MODE) refReview(); else home(); },
      meanings: function () { if (SERAJ && serajEnabled(sn) && window.QPSerajReview && surah(sn)) refMeaningReview(sn); else home(); },
      understand: function () { if (a[2] && validRange(sn, parseInt(a[2], 10), parseInt(a[3], 10))) REFU = { sn: sn, from: parseInt(a[2], 10), to: parseInt(a[3], 10) }; if (consolidateOn(sn)) refUnderstandDraft(sn); else home(); },
      consolidate: function () { if (a[2] && validRange(sn, parseInt(a[2], 10), parseInt(a[3], 10))) REFU = { sn: sn, from: parseInt(a[2], 10), to: parseInt(a[3], 10) }; if (consolidateOn(sn)) refConsolidate(sn); else home(); }   /* teacher meaning review: preview + reflesson + seraj only */
    }[a[0]] || home;
    show(go);
    if (modalFor) openHadith(modalFor);
  }
  applyAge(); applyLang(); markCel(); refreshTotal();
  function boot() { var g = (params.go || '').split(':')[1]; function go() { if (params.go) route(params.go); else show(home); } if (SERAJ && g !== undefined) serajLoad(g, go); else go(); }   /* a direct link to a unit loads that surah's candidate chunk first (only with seraj=1) */
  function loadThen(src, next) { if (next) next(); }   /* offline build: every file is already loaded by a script tag; nothing is requested */
  function start() {
    if (REF_MODE) { if (window.QURAN_WORD_PICTURES !== undefined) initPictures(); else loadThen('data/word_pictures.js', initPictures); }   /* optional and non-blocking: without the manifest nothing changes */
    function withCS() { if (SERAJ && !window.QPConsolidate) loadThen('consolidate.js', boot); else boot(); }   /* the memorization-consolidation builder (pure logic): requested only with the three flags */
    function withRV() { if (SERAJ && !window.QPSerajReview) loadThen('seraj-review-core.js', withCS); else withCS(); }   /* the meaning-review logic: requested only with the three flags */
    function withBatch() { if (SERAJ && !window.QURAN_SERAJ_BATCH) loadThen('seraj-batch.js', withRV); else withRV(); }   /* which surahs have the draft assessment: a data file, requested only with the three flags */
    function withSA() { if (SERAJ && !window.QPSerajAssess) loadThen('seraj-assess.js', withBatch); else withBatch(); }   /* the draft-assessment builder is requested ONLY in the explicit preview + reflesson + seraj mode */
    function withDrafts() { if (DRAFTS && !window.QURAN_DRAFT_QUEUE) loadThen('data/draft-queue.js', withSA); else withSA(); }   /* the draft queue file is requested ONLY in the explicit preview-with-drafts mode */
    if ((QE_MODE || REF_MODE) && !window.QURAN_MOYASSAR) loadThen('data/moyassar.js', withDrafts); else withDrafts();
  }
  var safe = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* no storage */ } }, remove: function (k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } } };   /* browser-local progress only; nothing is requested */
  start();
})();
