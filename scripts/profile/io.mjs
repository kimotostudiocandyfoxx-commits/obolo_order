// shared IO for the default-profile scripts (sharp comes from M3D_TOOLS like scripts/profileart/make.mjs)
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
export const ANIMALS = ['dog', 'cat', 'rabbit', 'sheep', 'wolf', 'deer', 'hamster', 'koala'];
export const COLOURS = ['sakura', 'coral', 'tamago', 'wakaba', 'mint', 'sky', 'fuji', 'ruri'];
export const SOURCES = {
  dog: 'design/concepts/animal-robe/final-set12/g12-dog3.webp', cat: 'design/concepts/animal-robe/final-set12/g12-cat.webp',
  rabbit: 'design/concepts/animal-robe/final-set9/f9-rabbit.webp', sheep: 'design/concepts/animal-robe/final-set12/g12-sheep.webp',
  wolf: 'design/concepts/animal-robe/final-set9/f9-wolf-R.webp', deer: 'design/concepts/animal-robe/final-set12/g12-deer.webp',
  hamster: 'design/concepts/animal-robe/final-set12/g15-hamster-H1.webp', koala: 'design/concepts/animal-robe/final-set12/g12-koala.webp',
  fox: 'design/concepts/animal-robe/final-set12/g14-fox.webp', // story character (not in ANIMALS): the owner's first candidate
};
export const MAP_DIR = 'design/spec/moon-core/profile-default/regions';
export const mapPath = (animal) => `${ROOT}/${MAP_DIR}/${animal}.region.png`;
export { readJson, tintsFor, statsArray } from './palette-data.mjs';
/** base image as RGBA bytes */
export async function loadRgba(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { rgba: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length), w: info.width, h: info.height };
}
/** region ids from the region map: id = round((R - 20) / 26) */
export async function loadLabels(file) {
  const { data, info } = await sharp(file).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  const out = new Uint8Array(info.width * info.height);
  for (let i = 0; i < out.length; i++) out[i] = Math.max(0, Math.round((data[i * 3] - 20) / 26));
  return { labels: out, w: info.width, h: info.height };
}
export const loadAnimal = async (animal) => {
  const img = await loadRgba(`${ROOT}/${SOURCES[animal]}`);
  const m = await loadLabels(mapPath(animal));
  if (m.w !== img.w || m.h !== img.h) throw new Error(`${animal}: region map ${m.w}x${m.h} != image ${img.w}x${img.h}`);
  return { ...img, labels: m.labels };
};
