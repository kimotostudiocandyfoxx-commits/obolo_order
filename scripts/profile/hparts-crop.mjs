// node scripts/profile/hparts-crop.mjs <full 1024x1536 image> <out 1024x1024 head crop webp/png>
import { cropOf } from './hparts-lib.mjs';
const [i, o] = process.argv.slice(2); await cropOf(i).toFile(o); console.log('ok', o);
