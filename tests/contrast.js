// Colour contrast of the Executive Brief palettes, worked out from the colour values in its stylesheet.
// Normal text must reach 4.5:1 and large figures 3:1 (WCAG AA). No browser needed.
// Usage: node contrast.js [path to style.css]
const fs = require('fs');
const path = require('path');

const file = process.argv[2] || path.join(__dirname, '..', 'executive-brief', 'style.css');
const css = fs.readFileSync(file, 'utf8');
const blocks = {
  petrol: /:root,\s*\[data-theme="petrol"\]\s*\{([^}]*)\}/,
  midnight: /\[data-theme="midnight"\]\s*\{([^}]*)\}/,
  graphite: /\[data-theme="graphite"\]\s*\{([^}]*)\}/,
  mono: /\[data-theme="mono"\]\s*\{([^}]*)\}/,
};
const hex = (h) => { h = h.replace('#', ''); return [0, 2, 4].map((i) => parseInt(h.substr(i, 2), 16)); };
const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const mix = (fg, bg, a) => fg.map((v, i) => v * a + bg[i] * (1 - a));

let fails = 0;
for (const [name, re] of Object.entries(blocks)) {
  const v = {};
  css.match(re)[1].replace(/--([a-z0-9-]+):\s*(#[0-9a-f]{6})/gi, (_, k, val) => { v[k] = hex(val); });
  const W = [255, 255, 255];
  const surf = (bg) => mix(W, bg, 0.045);
  // [where it is used, text colour, background colour, minimum ratio]
  const pairs = [
    ['ink  heading snow/ink-900', v.snow, v['ink-900'], 4.5],
    ['ink  body fog/ink-900', v.fog, v['ink-900'], 4.5],
    ['ink  muted mist/ink-900', v.mist, v['ink-900'], 4.5],
    ['ink  muted mist/surface', v.mist, surf(v['ink-900']), 4.5],
    ['ink  muted mist/ink-950', v.mist, v['ink-950'], 4.5],
    ['ink  signal/ink-900 (small mono)', v.signal, v['ink-900'], 4.5],
    ['ink  signal/ink-950', v.signal, v['ink-950'], 4.5],
    ['btn  on-signal/signal', v['on-signal'], v.signal, 4.5],
    ['paper heading ink-900/paper', v['ink-900'], v.paper, 4.5],
    ['paper body ink-700/paper', v['ink-700'], v.paper, 4.5],
    ['paper muted stone/paper', v.stone, v.paper, 4.5],
    ['paper muted stone/paper-2', v.stone, v['paper-2'], 4.5],
    ['paper muted stone/card', v.stone, v.card, 4.5],
    ['paper signal-deep/paper (small mono)', v['signal-deep'], v.paper, 4.5],
    ['paper signal-deep/paper-2 (chip)', v['signal-deep'], v['paper-2'], 4.5],
    ['paper signal-deep/card', v['signal-deep'], v.card, 4.5],
    ['tile a ctx fog@.82/ink-900', mix(v.fog, v['ink-900'], 0.82), v['ink-900'], 4.5],
    ['tile c label ink-900/tint-1', v['ink-900'], v['tint-1'], 4.5],
    ['tile c ctx ink-700@.82/tint-1', mix(v['ink-700'], v['tint-1'], 0.82), v['tint-1'], 4.5],
    ['tile c unit ink-600/tint-1 (large)', v['ink-600'], v['tint-1'], 3],
    ['tile d ctx fog@.82/ink-600', mix(v.fog, v['ink-600'], 0.82), v['ink-600'], 4.5],
    ['tile d unit tint-2/ink-600 (large)', v['tint-2'], v['ink-600'], 3],
    ['tile e ctx ink-700@.82/paper-2', mix(v['ink-700'], v['paper-2'], 0.82), v['paper-2'], 4.5],
    ['tile e unit signal-deep/paper-2 (large)', v['signal-deep'], v['paper-2'], 3],
    ['tile f ctx ink-800@.82/tint-2', mix(v['ink-800'], v['tint-2'], 0.82), v['tint-2'], 4.5],
    ['tile f unit ink-700/tint-2 (large)', v['ink-700'], v['tint-2'], 3],
    ['tile g ctx fog@.82/ink-800', mix(v.fog, v['ink-800'], 0.82), v['ink-800'], 4.5],
    ['tile g unit signal/ink-800 (large)', v.signal, v['ink-800'], 3],
    ['tile h ctx on-signal@.9/signal', mix(v['on-signal'], v.signal, 0.9), v.signal, 4.5],
    ['cover 1 snow/ink-900', v.snow, v['ink-900'], 4.5],
    ['cover 2 ink-900/tint-1', v['ink-900'], v['tint-1'], 4.5],
    ['cover 3 on-signal/signal', v['on-signal'], v.signal, 4.5],
    ['cover 4 snow/ink-600', v.snow, v['ink-600'], 4.5],
    ['cover 5 ink-900/paper-2', v['ink-900'], v['paper-2'], 4.5],
    ['cover 6 ink-950/tint-2', v['ink-950'], v['tint-2'], 4.5],
    ['dialog muted mist/ink-950', v.mist, v['ink-950'], 4.5],
    ['dialog body fog/ink-950', v.fog, v['ink-950'], 4.5],
  ];
  console.log('== ' + name);
  for (const [label, fg, bg, min] of pairs) {
    const c = ratio(fg, bg);
    if (c < min) fails += 1;
    console.log(`   ${c >= min ? 'ok  ' : 'FAIL'} ${c.toFixed(2)}  ${label}`);
  }
  // The shared projects launcher needs an accent bright enough to read on its dark panel.
  const L = lum(v.accent);
  if (L < 0.18) fails += 1;
  console.log(`   ${L >= 0.18 ? 'ok  ' : 'FAIL'} ${L.toFixed(3)}  launcher accent luminance (at least 0.18)`);
}
console.log(fails ? `\ncontrast: ${fails} pair(s) FAILED` : '\ncontrast: all pairs pass');
if (fails) process.exitCode = 1;
