// The sample riders as the app stores a member's (apps/api mars-rider.ts riderWithDisc + riderStored): the thin glowing
// disc put back from the painting (the cut loses it), 2:3, the disc at the bottom. Args: <rider dir> <out dir>.
import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { riderWithDisc } from '../../../../apps/api/src/look/mars-rider';

const [dir, out] = process.argv.slice(2);
const PP: [string, string][] = [['p1', 'p1-teen-girl'], ['p2', 'p2-teen-boy'], ['p3', 'p3-woman-20s'], ['p4', 'p4-man-20s'], ['p5', 'p5-woman-40s'], ['p6', 'p6-man-50s'], ['p7', 'p7-woman-70s'], ['p8', 'p8-nb-20s']];
async function main() {
  for (const [id, p] of PP) {
    const painted = readFileSync(`${dir}/${p}.jpg`);
    const cut = readFileSync(`${dir}/${p}.png`);
    const full = await riderWithDisc(painted, cut);
    const trimmed = await sharp(full).trim({ threshold: 1 }).toBuffer();
    const pic = await sharp(trimmed).resize(512, 768, { fit: 'contain', position: 'bottom', background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 84, alphaQuality: 90 }).toBuffer();
    writeFileSync(`${out}/${id}.webp`, pic);
    console.log(id, pic.length);
  }
}
main();
