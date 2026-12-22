// Exports the owner-picked clean planet discs (design/concepts/moon/planet-discs/app/<id>.png, 1024 px, alpha) to the app's files:
//   apps/web/public/ui/planets/wc/<id>-{64,128,256}.webp and the dimmed <id>-dim-*.webp (dim = 0.49 x colour + 0.51 x paper, alpha kept: reproduces the old pairs)
//   apps/web/public/planets/icon-<id>.webp (140 x 140, transparent padding; the Moon has none)
// To swap the Moon: re-matte the chosen design/concepts/moon/planet-discs/final/MOON_M?.png into app/moon.png (planet-disc-matte.mjs --strip=round --margin=0.09 on raw/MOON_M?.webp), then run this again.
//   M3D_TOOLS=<dir with node_modules/sharp> node scripts/moonassets/planet-disc-export.mjs
import { createRequire } from 'node:module';
import { writeFileSync, existsSync } from 'node:fs';
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const SRC = 'design/concepts/moon/planet-discs/app', WC = 'apps/web/public/ui/planets/wc', ICON = 'apps/web/public/planets';
const MOON_CHOICE = 'M-F'; // informational: app/moon.png was made from raw/MOON_MF.webp (owner pick 2026-12-22)
const IDS = ['moon', 'jupiter', 'mercury', 'venus', 'mars', 'saturn', 'uranus', 'neptune', 'pluto'];
const PAPER = [0.92, 0.89, 0.86], K = 0.49;
const dim = async (buf) => { const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) data[i + c] = Math.round(K * data[i + c] + (1 - K) * PAPER[c] * 255);
  return sharp(data, { raw: info }); };
for (const id of IDS) {
  const src = `${SRC}/${id}.png`; if (!existsSync(src)) throw new Error('missing ' + src);
  for (const s of [64, 128, 256]) {
    const png = await sharp(src).resize(s, s, { kernel: 'lanczos3' }).png().toBuffer();
    writeFileSync(`${WC}/${id}-${s}.webp`, await sharp(png).webp({ quality: 90, alphaQuality: 100 }).toBuffer());
    writeFileSync(`${WC}/${id}-dim-${s}.webp`, await (await dim(png)).webp({ quality: 90, alphaQuality: 100 }).toBuffer());
  }
  if (id !== 'moon') writeFileSync(`${ICON}/icon-${id}.webp`, await sharp(src).resize(140, 140, { kernel: 'lanczos3' }).webp({ quality: 90, alphaQuality: 100 }).toBuffer());
}
console.log('exported', IDS.length, 'planets; moon choice', MOON_CHOICE);
