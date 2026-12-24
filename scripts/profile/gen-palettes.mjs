// Designs the 8 member-colour palettes (rules below, from the member colours in apps/web/lib/planet/memberColor.ts) and writes
// apps/web/lib/profile/palettes.json (read by the TS runtime and by recolour.mjs). Hand tuning goes in palette-overrides.json, never here.
//   node scripts/profile/gen-palettes.mjs
import { writeFileSync, readFileSync } from 'node:fs';
import { hexToOklch, oklabToRgb } from './recolour-core.mjs';

const src = readFileSync(new URL('../../apps/web/lib/planet/memberColor.ts', import.meta.url), 'utf8');
const ids = ['sakura', 'coral', 'tamago', 'wakaba', 'mint', 'sky', 'fuji', 'ruri'];
const hexes = Object.fromEntries(ids.map((id) => [id, src.match(new RegExp(`${id}: \\{ id: '${id}', nameJa: '[^']*', hex: '(#[0-9A-Fa-f]{6})'`))[1]]));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const r4 = (x) => Math.round(x * 10000) / 10000;
const hexOf = (t) => { const a = t.C * Math.cos((t.h * Math.PI) / 180), b = t.C * Math.sin((t.h * Math.PI) / 180); return '#' + oklabToRgb(t.L, a, b).map((v) => v.toString(16).padStart(2, '0')).join(''); };

// recipe: every tint is OKLCH (L = region MEAN lightness the shading is kept around, C = region mean chroma, h = hue)
// blush must stay a natural skin / rose / peach tone on every palette: a cool member hue (green, teal, blue, violet) on cheeks reads gaunt.
// Warm hues (red..yellow, h < 100 or >= 335) keep the palette hue; cool ones are moved to a warm window: green / teal / mint -> peach (38), blue / violet -> rose (12), chroma moderate.
const blushTone = (m, C0) => {
  const warm = m.h < 75 || m.h >= 335;
  if (warm) return { C: C0 * 0.55, h: m.h };
  return { C: 0.068, h: m.h < 215 ? 38 : 12, L: 0.87 };
};
const recipe = (m) => {
  const C0 = Math.max(m.C, 0.07); // sky is nearly grey: keep at least a readable tint
  const t = (L, C) => ({ L: r4(L), C: r4(C), h: r4(m.h) });
  return {
    robe: t(m.L, C0),
    trim: t(clamp(m.L + 0.1, 0.84, 0.93), clamp(C0 * 0.75, 0.05, 0.1)), // mostly cream band: light, lattice lines pick up the chroma through their own relative chroma
    boot: t(m.L - 0.03, C0 * 1.0), // cuff band, laces, sole line
    ear: t(clamp(m.L + 0.08, 0.78, 0.92), C0 * 0.75),
    forehead: t(m.L - 0.02, C0 * 0.7),
    cheek: t(m.L - 0.02, C0 * 0.7),
    blush: { L: r4(blushTone(m, C0).L ?? clamp(m.L + 0.08, 0.8, 0.93)), C: r4(blushTone(m, C0).C), h: r4(blushTone(m, C0).h) },
    tail: t(m.L - 0.02, C0 * 0.75),
  };
};

const fmt = (d) => JSON.stringify(d, null, 1).replace(/\{\s+"L": ([^,]+),\s+"C": ([^,]+),\s+"h": ([^\s]+)\s+\}/g, '{ "L": $1, "C": $2, "h": $3 }') + '\n';
const data = { generatedBy: 'scripts/profile/gen-palettes.mjs: do not hand edit, tune in palette-overrides.json', tint: 'OKLCH per region: L = lightness the region MEAN moves to (painted shading kept around it), C = mean chroma, h = hue', colours: {} };
for (const id of ids) {
  const m = hexToOklch(hexes[id]); const tints = recipe(m);
  data.colours[id] = { hex: hexes[id], tints, preview: Object.fromEntries(Object.entries(tints).map(([k, t]) => [k, hexOf(t)])) };
}
writeFileSync(new URL('../../apps/web/lib/profile/palettes.json', import.meta.url), fmt(data));
console.log('palettes.json written');
