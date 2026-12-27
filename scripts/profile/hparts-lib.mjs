// shared bits of the human-parts experiment (E1)
import { createRequire } from 'node:module';
export const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
export const PA = 'design/concepts/moon/profile-art';
export const CROP = { x: 128, y: 40, s: 768 }; // head crop on the 1024x1536 canvas (768 square, sent to the model at 1024)
export const W = 1024, H = 1536;
export async function rgba(file) { const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { d: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length), w: info.width, h: info.height }; }
export const cropOf = (f) => sharp(f).extract({ left: CROP.x, top: CROP.y, width: CROP.s, height: CROP.s }).resize(1024, 1024, { kernel: 'lanczos3' });
