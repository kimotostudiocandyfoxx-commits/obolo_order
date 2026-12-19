// Results table of the head 3D e2e test from out/steps.jsonl (+ tiers/derive.json): per step calls, ok, re-rolls, yen, time.
//   node scripts/head3d/summary.mjs design/style-ac/planetmini/e2e
import { readFileSync, existsSync } from 'node:fs';
const dir = process.argv[2], YEN = 155;
const rows = readFileSync(`${dir}/out/steps.jsonl`, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const steps = {};
for (const r of rows) {
  const s = (steps[r.step] ??= { calls: 0, ok: 0, errors: 0, gateFails: 0, usd: 0, secs: [], people: new Set() });
  s.calls++; s.usd += r.usd || 0; s.people.add(r.id);
  if (r.ok) s.ok++; else if (String(r.why || '').startsWith('error')) s.errors++; else s.gateFails++;
  if (r.s) s.secs.push(r.s);
}
const med = (a) => (a.length ? a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)] : 0);
console.log('| step | people | calls | ok | gate fails | API errors | ¥ total | ¥ / call | time median s (max) |');
console.log('|---|---|---|---|---|---|---|---|---|');
for (const [k, s] of Object.entries(steps)) console.log(`| ${k} | ${s.people.size} | ${s.calls} | ${s.ok} | ${s.gateFails} | ${s.errors} | ${(s.usd * YEN).toFixed(1)} | ${((s.usd * YEN) / s.calls).toFixed(2)} | ${med(s.secs)} (${Math.max(0, ...s.secs)}) |`);
const ppl = {};
for (const r of rows) {
  const p = (ppl[r.id] ??= { look: 0, head: 0, t0: r.at, t1: r.at });
  if (r.head) p.head += (r.usd || 0) * YEN; else p.look += (r.usd || 0) * YEN;
  p.t1 = r.at;
}
console.log('\n| person | look steps ¥ (photo fixture + painted head) | head steps ¥ | done | tiers R / M / S tris | R / M / S KB |');
console.log('|---|---|---|---|---|---|');
for (const [id, p] of Object.entries(ppl)) {
  const dj = `${dir}/out/${id}/tiers/derive.json`;
  const d = existsSync(dj) ? JSON.parse(readFileSync(dj, 'utf8') || '{}') : null;
  const done = existsSync(`${dir}/out/${id}/tripo.done`);
  console.log(`| ${id} | ${p.look.toFixed(1)} | ${p.head.toFixed(1)} | ${done ? 'yes' : 'flagged'} | ${d?.r ? `${d.r.tris} / ${d.m.tris} / ${d.s.tris}` : '-'} | ${d?.r ? `${Math.round(d.r.bytes / 1024)} / ${Math.round(d.m.bytes / 1024)} / ${Math.round(d.s.bytes / 1024)}` : '-'} |`);
}
const tot = rows.reduce((s, r) => s + (r.usd || 0), 0) * YEN;
console.log(`\nTotal paid: ¥${tot.toFixed(1)}`);
