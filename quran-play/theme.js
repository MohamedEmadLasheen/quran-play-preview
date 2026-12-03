/* Theme: Auto (default) follows the device (prefers-color-scheme), Light = direction A, Dark = direction B.
   On laptop widths (>= 1100 px, the teacher view) Auto means Light, unless the user picked a theme. The choice is remembered in localStorage.
   Loaded in <head> so the right palette is on before the first paint. */
(function (root) {
  'use strict';
  var KEY = 'qp-theme', html = document.documentElement;
  var mq = root.matchMedia ? root.matchMedia('(prefers-color-scheme: dark)') : null, lap = root.matchMedia ? root.matchMedia('(min-width: 1100px)') : null;
  function saved() { try { var v = root.localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : 'auto'; } catch (e) { return 'auto'; } }
  function effective(pref) {
    if (pref === 'light' || pref === 'dark') return pref;
    if (lap && lap.matches) return 'light';
    return mq && mq.matches ? 'dark' : 'light';
  }
  var T = { KEY: KEY, pref: saved, effective: effective };
  T.apply = function () {
    var p = saved(), e = effective(p); html.setAttribute('data-theme', e); html.setAttribute('data-theme-pref', p);
    try { var m = document.querySelector && document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', e === 'dark' ? '#0D2427' : '#FBF7EE'); } catch (x) { /* no meta */ }
    (T.listeners || []).forEach(function (f) { f(p, e); });
  };
  T.set = function (p) { try { if (p === 'light' || p === 'dark') root.localStorage.setItem(KEY, p); else root.localStorage.removeItem(KEY); } catch (e) { /* storage blocked: the choice lasts for this page only */ T.mem = p; } T.apply(); };
  T.listeners = [];
  [mq, lap].forEach(function (m) { if (m) { if (m.addEventListener) m.addEventListener('change', T.apply); else if (m.addListener) m.addListener(T.apply); } });
  root.QPTheme = T; T.apply();
})(this);
