// node scripts/planetfeel/build.mjs <outdir> [--patch proposals.json] [--only saturn,mars]   (env TOOLS = a dir with node_modules/{esbuild,three,react,react-dom,meshoptimizer})
// Bundles every planet's lab for measure.mjs. --patch tries other numbers WITHOUT touching the planet's files: { "<planet>": [{ "file": "apps/web/lib/...", "from": "exact text", "to": "new text" }] }, applied in memory while bundling.
import { createRequire } from 'node:module'; import { mkdirSync, readFileSync, writeFileSync, readdirSync, existsSync, symlinkSync } from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const args = process.argv.slice(2), opt = (k) => { const i = args.indexOf(k); return i < 0 ? null : args[i + 1]; };
const out = path.resolve(args[0]), W = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), T = process.env.TOOLS || '/tmp/claude-0/a3d-tools', NM = T + '/node_modules';
const { build } = createRequire(T + '/')('esbuild'); const patches = opt('--patch') ? JSON.parse(readFileSync(opt('--patch'), 'utf8')) : {};
const ALL = ['jupiter', 'mercury', 'saturn', 'venus', 'mars', 'uranus', 'neptune', 'pluto'], only = opt('--only')?.split(',') ?? ALL; mkdirSync(out, { recursive: true });
const pub = W + '/apps/web/public'; for (const d of readdirSync(pub)) if (!existsSync(out + '/' + d)) symlinkSync(pub + '/' + d, out + '/' + d);
for (const planet of only) {
  const P = patches[planet] ?? [], used = new Set(); const done = new Set();
  const plugin = { name: 'feel', setup(b) {
    b.onResolve({ filter: /^three$/ }, () => ({ path: W + '/scripts/planetfeel/three-tap.mjs' })); b.onResolve({ filter: /^three-real$/ }, () => ({ path: NM + '/three/build/three.module.js' }));
    b.onResolve({ filter: /moonmark\/UnreadMark$|^\.\/unreadMark$/ }, (a) => ({ path: W + '/apps/web/components/moonmark/' + (a.path.endsWith('UnreadMark') ? 'UnreadMark.tsx' : 'unreadMark.ts') })); /* two files that differ only in case */
    b.onResolve({ filter: /^zod$/ }, () => ({ path: W + '/scripts/plutoplay/zod-stub.mjs' })); b.onResolve({ filter: /^@obolo\/shared$/ }, () => ({ path: W + '/packages/shared/src/index.ts' }));
    b.onResolve({ filter: /^(budoux\/.*|@react-three\/fiber)$/ }, (a) => ({ path: a.path, namespace: 'stub' })); b.onResolve({ filter: /^next\/dynamic$/ }, () => ({ path: 'dyn', namespace: 'stub' })); b.onResolve({ filter: /^next\/(navigation|link|image|font.*)$/ }, (a) => ({ path: a.path, namespace: 'stub' }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, (a) => ({ resolveDir: NM, loader: 'jsx', contents: a.path === 'dyn' ? "import * as R from 'react'; export default (f) => { const L = R.lazy(() => f().then((m) => m.default ? m : { default: m })); return (p) => R.createElement(R.Suspense, { fallback: null }, R.createElement(L, p)); };"
      : "export const useRouter = () => ({ push(){}, replace(){}, back(){}, prefetch(){} }); export const usePathname = () => '/'; export const useSearchParams = () => new URLSearchParams(location.search); export const redirect = () => {}; const X = () => null; export default X; export class Parser { parse(s){ return [s]; } } export const model = {}; export const Canvas = X, useFrame = X, useThree = X;" }));
    b.onLoad({ filter: /apps\/web\/.*\.(ts|tsx)$/ }, (a) => { const mine = P.filter((p) => a.path === path.join(W, p.file)); if (!mine.length) return null; let s = readFileSync(a.path, 'utf8'); for (const p of mine) { if (!s.includes(p.from)) throw new Error(`${planet}: text not found in ${p.file}: ${p.from}`); s = s.replace(p.from, () => p.to); used.add(p); } return { contents: s, loader: a.path.endsWith('x') ? 'tsx' : 'ts' }; });
  } };
  void done; const env = {}; for (const k of ['CORE_URL', 'API_URL', 'NEW_WORLD', 'NEW_WORLD_AREAS', 'SATURN_ENABLED', 'CORE_DEV_USER']) env[`process.env.NEXT_PUBLIC_${k}`] = '""';
  await build({ entryPoints: [W + '/scripts/planetfeel/entry.tsx'], bundle: true, format: 'esm', target: 'es2022', outfile: `${out}/${planet}.js`, alias: { '@': W + '/apps/web', react: NM + '/react', 'react-dom': NM + '/react-dom' }, define: { PLANET: JSON.stringify(planet), 'process.env.NODE_ENV': '"production"', ...env }, banner: { js: 'globalThis.process=globalThis.process||{env:{}};' }, jsx: 'automatic', resolveExtensions: ['.ts', '.tsx', '.mjs', '.js', '.json'], loader: { '.css': 'local-css' }, minify: true, nodePaths: [NM], plugins: [plugin], logLevel: 'error' });
  const miss = P.filter((p) => !used.has(p)); if (miss.length) throw new Error(`${planet}: patch not used: ${miss.map((m) => m.file).join()}`);
  writeFileSync(`${out}/${planet}.html`, `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><body style="margin:0"><div id=root></div><script type=module src=${planet}.js></script>`); console.log('built', planet, P.length ? `(${P.length} patches)` : '');
}
if (only.includes('saturn')) { // My Saturn is the one planet with Tailwind classes: without them its canvas has no height
  if (!process.env.TW) throw new Error('saturn needs TW = a node_modules dir with @tailwindcss/node'); execFileSync('node', [W + '/scripts/saturnplay/twcss.mjs', W + '/apps/web/components/saturn', out + '/saturn.css', process.env.TW], { stdio: 'inherit' });
  writeFileSync(`${out}/saturn.html`, readFileSync(`${out}/saturn.html`, 'utf8').replace('<body', '<link rel=stylesheet href=saturn.css><body'));
}
