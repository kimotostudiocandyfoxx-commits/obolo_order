// copy the runtime files of processed animals into apps/web/public/animal3d:  node scripts/profileart/a3d-publish.mjs <dataDir> <animal...>
// per animal: <a>.glb, <a>.maskA.png, <a>.maskB.png, <a>.maskC.png, <a>.stats.json, <a>.looks.json, <a>.look-<look>.A.png, <a>.look-<look>.B.png (when present). Debug images stay out.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
const [dir, ...animals] = process.argv.slice(2); const out = 'apps/web/public/animal3d'; mkdirSync(out, { recursive: true });
for (const a of animals) for (const f of ['glb', 'maskA.png', 'maskB.png', 'maskC.png', 'stats.json', 'looks.json', ...['soft', 'normal', 'bold'].flatMap((l) => [`look-${l}.A.png`, `look-${l}.B.png`])]) if (existsSync(`${dir}/${a}.${f}`)) copyFileSync(`${dir}/${a}.${f}`, `${out}/${a}.${f}`);
console.log('published', animals.join(', '));
