#!/usr/bin/env node
// The story's pictures are replaced under the same names (a repaint keeps its file name), and phones keep a picture a
// day (next.config.ts Cache-Control). A still from before with the new painting's mouth patch over it showed the mouth
// in the wrong place (client 2026-11-30). Every picture under public/onboarding gets a short hash of its content, and
// the URLs carry it (?v=…): a changed file is a new URL. Run before every build (package.json "prebuild").
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('..', import.meta.url));
const root = join(here, 'public/onboarding');
const out = join(here, 'lib/onboarding/assetVersions.json');
const map = {};
const walk = (dir) => {
  for (const f of readdirSync(dir).sort()) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(jpg|webp|png)$/.test(f)) map[relative(root, p)] = createHash('sha1').update(readFileSync(p)).digest('base64url').slice(0, 6);
  }
};
walk(root);
const text = JSON.stringify(map) + '\n';
let old = '';
try {
  old = readFileSync(out, 'utf8');
} catch {}
if (old !== text) writeFileSync(out, text);
console.log(`asset versions: ${Object.keys(map).length} pictures${old === text ? ' (unchanged)' : ' (written)'}`);
