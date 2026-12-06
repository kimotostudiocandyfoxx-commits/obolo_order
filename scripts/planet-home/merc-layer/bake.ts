/**
 * Bake the layered Mercury home minis with the app's own code (packages/shared mercuryLayer*): the residents' minis
 * (apps/web/public/planets/mercury-ship/mini/cast-<key>.webp, their player ship's design×colour) and, with `grid`, a
 * contact sheet of every resident on every design for checking.
 *   npx tsx scripts/planet-home/merc-layer/bake.ts cast            → the residents' minis
 *   npx tsx scripts/planet-home/merc-layer/bake.ts grid <out.png>  → the check sheet (also prints the checks)
 *   npx tsx scripts/planet-home/merc-layer/bake.ts one <chibi.png> <ship> <out.png>   → one mini (local tests only)
 */
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import { LAYER_RIGS, SPECIAL_BOATS, composeMini, layerOf, SHIP_COLOURS, type Rgba } from '../../../packages/shared/src/index';

const require = createRequire(import.meta.url);
const sharp = require('../../../apps/api/node_modules/sharp') as typeof import('sharp');

const PUB = 'apps/web/public';
// client 2026-12-06: イカチョロ's new muscular chibi (the other residents: their Saturn chibi)
const CHIBI_OF: Record<string, string> = { ika: 'design/cast/ikachoro/chibi-flex.png' };
const CHIBI = (key: string) => CHIBI_OF[key] ?? `${PUB}/planets/sample/chibi-${key}.webp`;
// the residents' player ships (apps/web/lib/player/ship.ts CAST_SCENES)
const shipTs = readFileSync('apps/web/lib/player/ship.ts', 'utf8');
const CAST: Record<string, string> = Object.fromEntries(
  [...shipTs.slice(shipTs.indexOf('CAST_SCENES')).split('};')[0].matchAll(/(\w+): "(g\d\d-\w+)"/g)].map((m) => [m[1], m[2]]),
);

async function load(path: string, size?: number): Promise<Rgba> {
  let im = sharp(readFileSync(path)).ensureAlpha();
  if (size) im = im.resize(size, size, { fit: 'fill' });
  const { data, info } = await im.raw().toBuffer({ resolveWithObject: true });
  return { w: info.width, h: info.height, data: new Uint8Array(data.buffer, data.byteOffset, data.length) };
}

const boatFile = (ship: string, key?: string) => {
  const l = layerOf(ship, key);
  return l?.special ? `${PUB}${l.boat}` : `${PUB}/planets/mercury-ship/lay/boat-${ship}.webp`;
};

async function mini(chibiPath: string, ship: string, key?: string) {
  const l = layerOf(ship, key);
  if (!l) throw new Error(`no rig for ${ship}`);
  const boat = await load(boatFile(ship, key), 1024);
  const chibi = await load(chibiPath);
  const glow = key && SPECIAL_BOATS[key] ? SPECIAL_BOATS[key].glow : SHIP_COLOURS[ship.split('-')[1]] ?? '#ffc878';
  const r = composeMini(boat, chibi, l.rig, glow, key);
  if (!r) throw new Error(`no chibi in ${chibiPath}`);
  return r;
}

const toSharp = (im: Rgba) => sharp(Buffer.from(im.data), { raw: { width: im.w, height: im.h, channels: 4 } });

async function main() {
  const [cmd, a1, a2, a3] = process.argv.slice(2);
  if (cmd === 'cast') {
    for (const [key, ship] of Object.entries(CAST)) {
      if (!existsSync(CHIBI(key))) continue;
      if (!existsSync(boatFile(ship, key))) {
        console.log(key, ship, "no boat yet");
        continue;
      }
      const r = await mini(CHIBI(key), ship, key);
      await toSharp(r.out).resize(768, 768).webp({ quality: 86, alphaQuality: 90 }).toFile(`${PUB}/planets/mercury-ship/mini/cast-${key}.webp`);
      console.log(key, ship, `s=${r.p.s.toFixed(3)} face=${r.p.face.toFixed(3)}`);
    }
  } else if (cmd === 'one') {
    const r = await mini(a1, a2);
    await toSharp(r.out).resize(512, 512).webp({ quality: 86 }).toFile(a3);
    console.log(JSON.stringify(r.p));
  } else if (cmd === 'grid') {
    const keys = Object.keys(CAST).filter((k) => existsSync(CHIBI(k)));
    const designs = Object.keys(LAYER_RIGS);
    const T = 200;
    const tiles: { input: Buffer; left: number; top: number }[] = [];
    for (const [j, key] of keys.entries()) {
      for (const [i, d] of designs.entries()) {
        const colour = CAST[key].split('-')[1];
        const ship = `${d}-${colour}`;
        const r = await mini(CHIBI(key), ship, key);
        const bad = r.p.face < 0.97;
        if (bad) console.log('FACE', key, ship, r.p.face.toFixed(3));
        tiles.push({ input: await toSharp(r.out).resize(T, T).png().toBuffer(), left: i * T, top: j * T });
      }
      process.stdout.write('.');
    }
    await sharp({ create: { width: designs.length * T, height: keys.length * T, channels: 4, background: '#1c2033' } }).composite(tiles).png().toFile(a1);
    console.log('\nsheet', a1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
