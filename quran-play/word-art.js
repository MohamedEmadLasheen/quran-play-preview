/* WORD ART for "Learn the word" and "Understand": simple ORIGINAL drawings made in code from basic shapes (no download, no third-party image, no paid or external asset).
   Rules: never a person, a face, a body part or an animal; never an image of Allah. A word with no safe literal picture gets a calm abstract SYMBOL or NO picture (the data file says which and why).
   Each drawing returns an SVG as a data URI for an <img>. DRAFT: every picture is pending the owner's check and qualified review. */
(function (root) {
  'use strict';
  var G = '#1f7a6d', Y = '#b5832a', P = '#6a4c93', R = '#c0563b', BG = '#fbf7ee', SOFT = '#e6f1ee';
  function svg(body) { return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120"><rect x="2" y="2" width="116" height="116" rx="22" fill="' + BG + '" stroke="' + SOFT + '" stroke-width="3"/>' + body + '</svg>'; }
  function arrow(x1, y1, x2, y2, c) { var dx = x2 - x1, dy = y2 - y1, l = Math.sqrt(dx * dx + dy * dy), ux = dx / l, uy = dy / l, hx = x2 - ux * 12, hy = y2 - uy * 12; return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + hx + '" y2="' + hy + '" stroke="' + c + '" stroke-width="6" stroke-linecap="round"/><polygon points="' + x2 + ',' + y2 + ' ' + (hx - uy * 9) + ',' + (hy + ux * 9) + ' ' + (hx + uy * 9) + ',' + (hy - ux * 9) + '" fill="' + c + '"/>'; }
  var ART = {
    say: { kind: 'literal', label: 'a speech bubble', body: '<rect x="20" y="24" width="80" height="54" rx="16" fill="' + SOFT + '" stroke="' + G + '" stroke-width="5"/><polygon points="40,78 40,98 62,78" fill="' + SOFT + '" stroke="' + G + '" stroke-width="5" stroke-linejoin="round"/><circle cx="42" cy="51" r="5" fill="' + G + '"/><circle cx="60" cy="51" r="5" fill="' + G + '"/><circle cx="78" cy="51" r="5" fill="' + G + '"/>' },
    one: { kind: 'literal', label: 'one dot, alone', body: '<circle cx="60" cy="60" r="38" fill="none" stroke="' + SOFT + '" stroke-width="6"/><circle cx="60" cy="60" r="20" fill="' + Y + '"/>' },
    not: { kind: 'symbolic', label: 'a crossed-out ring', body: '<circle cx="60" cy="60" r="34" fill="none" stroke="' + R + '" stroke-width="9"/><line x1="36" y1="84" x2="84" y2="36" stroke="' + R + '" stroke-width="9" stroke-linecap="round"/>' },
    begets: { kind: 'symbolic', label: 'a big circle, an arrow, a small dashed circle', body: '<circle cx="36" cy="60" r="22" fill="' + G + '"/>' + arrow(62, 60, 84, 60, Y) + '<circle cx="96" cy="60" r="11" fill="none" stroke="' + P + '" stroke-width="5" stroke-dasharray="6 5"/>' },
    born: { kind: 'symbolic', label: 'a small circle with an arrow back to a big dashed circle', body: '<circle cx="84" cy="60" r="11" fill="' + P + '"/>' + arrow(70, 60, 48, 60, Y) + '<circle cx="30" cy="60" r="22" fill="none" stroke="' + G + '" stroke-width="5" stroke-dasharray="6 5"/>' },
    equal: { kind: 'symbolic', label: 'two bars of the same length', body: '<rect x="24" y="38" width="72" height="14" rx="7" fill="' + G + '"/><rect x="24" y="68" width="72" height="14" rx="7" fill="' + G + '"/>' },
    samad: { kind: 'symbolic', label: 'four arrows turning toward an empty ring (a symbol only: no figure)', body: '<circle cx="60" cy="60" r="12" fill="none" stroke="' + Y + '" stroke-width="6"/>' + arrow(60, 12, 60, 40, G) + arrow(60, 108, 60, 80, G) + arrow(12, 60, 40, 60, G) + arrow(108, 60, 80, 60, G) }
  };
  var Art = { ids: Object.keys(ART), kindOf: function (id) { return ART[id] ? ART[id].kind : null; }, labelOf: function (id) { return ART[id] ? ART[id].label : null; },
    svgOf: function (id) { return ART[id] ? svg(ART[id].body) : null; },
    uriOf: function (id) { var s = Art.svgOf(id); return s ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s) : null; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = Art; else root.QPWordArt = Art;
})(this);
