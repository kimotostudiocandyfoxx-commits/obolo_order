// style references: the app's own 256 px disc, enlarged to 768 and flattened on the chosen key colour.  node planet-disc-mkrefs.mjs <repo root> <out dir> id=#bg id=#bg ...
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const [root, out, ...items] = process.argv.slice(2); mkdirSync(out, { recursive: true });
for (const it of items) { const [id, bg] = it.split('='); const src = id.includes('/') ? id : `${root}/apps/web/public/ui/planets/wc/${id}-256.webp`; const name = id.split('/').pop().replace(/\.\w+$/, '');
  writeFileSync(`${out}/ref-${name}.webp`, await sharp(src).resize(768, 768, { kernel: 'lanczos3' }).flatten({ background: bg }).webp({ quality: 90 }).toBuffer()); }
