// compile the Tailwind v4 classes found in a source dir into one css file (no CLI needed): node twcss.mjs <srcdir> <out.css> <node_modules with @tailwindcss/node>
import { createRequire } from 'node:module'; import { readdirSync, readFileSync, writeFileSync } from 'node:fs'; import { join } from 'node:path';
const [dir, out, nm] = process.argv.slice(2); const req = createRequire(join(nm, 'x.js')); const { compile } = req('@tailwindcss/node');
const cand = new Set(); for (const f of readdirSync(dir)) if (/\.(tsx|ts)$/.test(f)) for (const m of readFileSync(join(dir, f), 'utf8').matchAll(/[A-Za-z0-9_:!\-\[\]\.\/%()#,'"]+/g)) cand.add(m[0].replace(/^["'`]|["'`]$/g, ''));
const c = await compile('@import "tailwindcss";', { base: nm, onDependency: () => {} }); writeFileSync(out, c.build([...cand]));
