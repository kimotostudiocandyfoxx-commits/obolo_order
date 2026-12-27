import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import type { Assets, Img } from './compose';
import type { HumanCatalog } from './catalog';

/** test helpers: decode the shipped assets with sharp (found through next's own optional dependency; tests that need it skip when it is missing) */
const PUBLIC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../public');
export const loadSharp = (): ((f: string | Buffer, o?: unknown) => { ensureAlpha(): { raw(): { toBuffer(o: unknown): Promise<{ data: Buffer; info: { width: number; height: number } }> } } }) | null => {
  try { return createRequire(createRequire(import.meta.url).resolve('next/package.json'))('sharp'); } catch { return null; }
};
export function nodeAssets(sharp: NonNullable<ReturnType<typeof loadSharp>>): Assets {
  return {
    async image(p: string): Promise<Img> {
      const f = path.join(PUBLIC, p);
      if (!existsSync(f)) throw new Error(`missing asset ${p}`);
      const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      return { w: info.width, h: info.height, rgba: new Uint8ClampedArray(data.buffer.slice(data.byteOffset, data.byteOffset + data.length)) };
    },
  };
}
export const readCatalog = (): HumanCatalog => JSON.parse(readFileSync(path.join(PUBLIC, 'profile-human/catalog.json'), 'utf8'));
