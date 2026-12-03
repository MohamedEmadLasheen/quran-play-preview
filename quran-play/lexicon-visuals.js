/* Picture support for word entries. English only; the Arabic word and its meaning always come from the source data at run time.
   A picture is attached ONLY when: the word has a concrete, ordinary meaning in the source's own entry; the picture faithfully shows that meaning;
   it is not Allah, a divine name or attribute, an unseen matter, a sacred person or a sacred scene; and it is an original drawing made for this project.
   Every entry is PENDING qualified linguistic and religious review. Preview route only. The lengths guard the match (see QPLex.visualFor). */
(function (root) {
  'use strict';
  var SRC = 'Al-Muyassar fi al-Gharib (spa5k/tafsir_api v1.2.3; QUL resource 519; licence not confirmed)';
  var PROV = 'Original drawing made for this project from basic shapes; no third-party image, no download';
  root.QURAN_LEX_VISUALS = {
    '96:4#1': { ref: '96:4#1', term_len: 11, gloss_len: 19, concept: 'a writing pen', visual: 'pen', source: SRC, provenance: PROV, review: 'PENDING qualified linguistic and religious review',
      rationale: 'The source entry glosses the word as writing with the pen. An ordinary pen is shown, nothing else.' },
    '78:13#1': { ref: '78:13#1', term_len: 8, gloss_len: 8, concept: 'the sun', visual: 'sun', source: SRC, provenance: PROV, review: 'PENDING qualified linguistic and religious review',
      rationale: 'The source entry glosses the word as the sun. A plain sun is shown, nothing else.' }
  };
  /* drawing specs: [tag, attributes]; built with DOM calls only (no markup strings, nothing parsed) */
  root.QURAN_LEX_DRAWINGS = {
    /* class names map to theme colours in ui.css (fr frame, b body, a accent band, n nib, l line, g gold). A plain, modern ordinary pen: not a reconstruction of any historical pen. */
    pen: [['rect', { x: 3, y: 3, width: 58, height: 58, rx: 14, class: 'fr' }],
      ['path', { d: 'M51 11l1.8 3.4L56.2 16l-3.4 1.6L51 21l-1.8-3.4L45.8 16l3.4-1.6z', class: 'g' }],
      ['rect', { x: 26, y: 8, width: 12, height: 31, rx: 5, class: 'b', transform: 'rotate(40 32 32)' }],
      ['rect', { x: 26, y: 31, width: 12, height: 4.5, class: 'a', transform: 'rotate(40 32 32)' }],
      ['path', { d: 'M27.2 36.5h9.6L32 54.5z', class: 'n', transform: 'rotate(40 32 32)' }],
      ['path', { d: 'M32 42.5v7', class: 'slit', transform: 'rotate(40 32 32)' }],
      ['path', { d: 'M11 55.5c4-3.2 9-3.2 13 0', class: 'l' }]],
    sun: [['rect', { x: 3, y: 3, width: 58, height: 58, rx: 14, class: 'fr' }], ['circle', { cx: 32, cy: 32, r: 10, class: 'g' }],
      ['path', { d: 'M32 12v6M32 46v6M12 32h6M46 32h6M17.9 17.9l4.2 4.2M41.9 41.9l4.2 4.2M46.1 17.9l-4.2 4.2M22.1 41.9l-4.2 4.2', class: 'gl' }]],
    /* neutral objects for the mechanics demo only (not scripture) */
    ball: [['rect', { x: 3, y: 3, width: 58, height: 58, rx: 14, class: 'fr' }], ['circle', { cx: 32, cy: 32, r: 18, class: 'b' }], ['path', { d: 'M15 27c11 5 23 5 34 0M15 38c11-5 23-5 34 0', class: 'l light' }]],
    cup: [['rect', { x: 3, y: 3, width: 58, height: 58, rx: 14, class: 'fr' }], ['path', { d: 'M19 18h24v17a12 12 0 0 1-24 0z', class: 'b' }], ['path', { d: 'M43 23h4a5 5 0 0 1 0 11h-4', class: 'l' }], ['path', { d: 'M21 51h20', class: 'l' }]]
  };
})(this);
