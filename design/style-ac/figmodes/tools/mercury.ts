// The sample people's Mercury home minis: the production layered compose (no model, no cost) — their player ship's
// angled empty-booth boat with their Saturn chibi DJing behind the booth (packages/shared composeMini), stored like
// the app's (MERCURY_MINI_STORED webp). Run from the repo root with tsx; args: <chibi dir> <out dir>.
import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { composeMini } from '../../../../packages/shared/src/mercuryLayerCompose';
import { layerOf } from '../../../../packages/shared/src/mercuryLayer';
import { shipSceneOf } from '../../../../packages/shared/src/mercuryShip';

const [chibiDir, outDir] = process.argv.slice(2);
const PEOPLE: [string, string][] = [
  ['p1', 'p1-teen-girl'], ['p2', 'p2-teen-boy'], ['p3', 'p3-woman-20s'], ['p4', 'p4-man-20s'],
  ['p5', 'p5-woman-40s'], ['p6', 'p6-man-50s'], ['p7', 'p7-woman-70s'], ['p8', 'p8-nb-20s'],
];
const SHIPS = ['g03-pink', 'g01-red', 'g05-sky', 'g08-green', 'g02-purple', 'g06-orange', 'g09-yellow', 'g04-blue'];
const raw = async (b: Buffer, size?: number) => {
  let im = sharp(b).ensureAlpha();
  if (size) im = im.resize(size, size, { fit: 'fill' });
  const { data, info } = await im.raw().toBuffer({ resolveWithObject: true });
  return { w: info.width, h: info.height, data: new Uint8Array(data.buffer, data.byteOffset, data.length) };
};
async function main() {
for (const [i, [id, p]] of PEOPLE.entries()) {
  const ship = SHIPS[i];
  const layer = layerOf(ship)!;
  const boat = readFileSync(`apps/web/public${layer.boat}`);
  const chibi = readFileSync(`${chibiDir}/${p}.png`);
  const r = composeMini(await raw(boat, 1024), await raw(chibi), layer.rig, shipSceneOf(ship).glow);
  if (!r) { console.log(id, 'compose failed'); continue; }
  const out = await sharp(Buffer.from(r.out.data), { raw: { width: r.out.w, height: r.out.h, channels: 4 } }).resize(768, 768).webp({ quality: 86, alphaQuality: 90 }).toBuffer();
  writeFileSync(`${outDir}/${id}.webp`, out);
  console.log(id, ship, out.length);
}
}
main();
