// Apply one look to one (animal, colour):  M3D_TOOLS=<dir with sharp> node scripts/profile/looks.mjs <animal> <colour> <soft|normal|bold> [out.png]
import { loadAnimal, readJson, sharp, ROOT, statsArray, tintsFor, ANIMALS, COLOURS } from './io.mjs';
import { recolourPixels } from './recolour-core.mjs';
import { LOOK_IDS, compositePlacements, placementsFor, fixesOf, lookTints, eraseLashes, cleanCheeks } from './looks-core.mjs';

export const looksData = () => readJson('apps/web/lib/profile/looks.json');
export async function loadSprites() {
  const d = looksData(); const out = {};
  for (const name of Object.keys(d.sprites)) { const { data, info } = await sharp(`${ROOT}/design/spec/moon-core/profile-default/looks/${name}.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); out[name] = { w: info.width, h: info.height, data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length) }; }
  return out;
}
/** recolour + look -> { rgba, w, h } (preloaded base / sprites reused across calls) */
export function applyLook(animal, colour, look, base, sprites, data) {
  const d = data ?? looksData(); const an = d.anchors[animal]; const fix = fixesOf(d, look);
  const tints = tintsFor(animal, colour); const rec00 = recolourPixels(base.rgba, base.w, base.h, base.labels, statsArray(animal), lookTints(an, fix, tints)); const rec0 = cleanCheeks(rec00, base.w, base.h, base.labels, an, fix);
  const rec = fix.lashOff ? eraseLashes(rec0, base.w, base.h, an) : rec0; const pl = placementsFor(d.anchors[animal], d.looks[look]);
  const names = ['fixed', 'robe', 'trim', 'boot', 'ear', 'forehead', 'cheek', 'blush', 'tail']; const byName = {}; names.forEach((n, i) => { if (tints[i]) byName[n] = tints[i]; });
  return { rgba: compositePlacements(rec, base.w, base.h, pl, sprites, d.ppu, byName), w: base.w, h: base.h };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const [animal, colour, look, out] = process.argv.slice(2);
  if (!(ANIMALS.includes(animal) || animal === 'fox') || !COLOURS.includes(colour) || !LOOK_IDS.includes(look)) { console.error('usage: looks.mjs <animal> <colour> <soft|normal|bold> [out.png]'); process.exit(2); }
  const r = applyLook(animal, colour, look, await loadAnimal(animal), await loadSprites());
  await sharp(Buffer.from(r.rgba.buffer), { raw: { width: r.w, height: r.h, channels: 4 } }).png().toFile(out ?? `${animal}-${colour}-${look}.png`);
}
