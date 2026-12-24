// Recolour one default-profile animal into one member colour.
//   M3D_TOOLS=<dir with sharp> node scripts/profile/recolour.mjs <animal> <colour> [out.png|out.webp]   (default out: ./<animal>-<colour>.png)
//   --all-colours <dir>   write the 8 colours of the animal into a directory
// Reads: the base image (design/concepts/animal-robe/...), the region map (design/spec/moon-core/profile-default/regions/<animal>.region.png),
// regionStats.json (source mean per region) and palettes.json + palette-overrides.json. Pure maths in recolour-core.mjs.
import { mkdirSync } from 'node:fs';
import { ANIMALS, COLOURS, loadAnimal, sharp, statsArray, tintsFor } from './io.mjs';
import { recolourPixels } from './recolour-core.mjs';

export async function recolourAnimal(animal, colour, preloaded) {
  const a = preloaded ?? (await loadAnimal(animal));
  const out = recolourPixels(a.rgba, a.w, a.h, a.labels, statsArray(animal), tintsFor(animal, colour));
  return { rgba: out, w: a.w, h: a.h };
}
export const toPng = (r, file) => sharp(Buffer.from(r.rgba.buffer, r.rgba.byteOffset, r.rgba.length), { raw: { width: r.w, height: r.h, channels: 4 } }).png().toFile(file);

if (import.meta.url === `file://${process.argv[1]}`) {
  const [animal, colour, out] = process.argv.slice(2).filter((x) => !x.startsWith('--'));
  if (!ANIMALS.includes(animal)) { console.error(`usage: recolour.mjs <${ANIMALS.join('|')}> <${COLOURS.join('|')}> [out] | recolour.mjs <animal> --all-colours <dir>`); process.exit(2); }
  const a = await loadAnimal(animal);
  if (process.argv.includes('--all-colours')) {
    const dir = process.argv[process.argv.indexOf('--all-colours') + 1]; mkdirSync(dir, { recursive: true });
    for (const c of COLOURS) await toPng(await recolourAnimal(animal, c, a), `${dir}/${animal}-${c}.png`);
  } else {
    if (!COLOURS.includes(colour)) { console.error('unknown colour ' + colour); process.exit(2); }
    await toPng(await recolourAnimal(animal, colour, a), out ?? `${animal}-${colour}.png`);
  }
}
