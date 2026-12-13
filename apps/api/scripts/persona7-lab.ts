/**
 * Client 2026-12-13 (persona v7 in the app): the production pipeline (src/look/p7/pipeline.ts — the same code the Day 2
 * gacha runs) on SYNTHETIC test people only (design/style-ac/personas/people — never a member's photo):
 *  1. the photo's face; the painted heads (GPT high) the set needs; the set's 8 bodies — swap (Seedream pro, 4 refs) →
 *     paste-back → skin → paint-match → QA gate, best of 3;
 *  2. 決定 for one persona: the flying pose (the same), a face item painted in (stand), the accent recoloured.
 * Person A (p3-woman-20s) makes the きれい系 8, person B (p4-man-20s) the かっこいい系 8. Writes
 * design/style-ac/persona-system/p7app/lab/<person>/<body>.webp, qa.json, report.json (cost per step), and the demo's
 * pictures apps/web/public/look/p7/demo/<body>.webp (the web demo / Playwright run shows these synthetic people).
 * Run: RUNWARE_API_KEY=… npx tsx scripts/persona7-lab.ts   (.github/workflows/persona7-lab.yml)
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createPictureProvider, RunwareGeminiProvider, setCostSink, LOOK_CAPTION_PROMPT, parseLookCaption } from '@obolo/ai';
import { p7Accent, p7BodiesOf, p7Recolour, type P7Angle, type P7Set } from '@obolo/shared';
import sharp from 'sharp';
import { p7Asset } from '../src/look/p7/assets';
import { p7Webp } from '../src/look/p7/compose';
import { FaceId } from '../src/look/p7/faceid';
import { P7Pipeline } from '../src/look/p7/pipeline';
import { P7_HEAD_MODEL, P7_SWAP_MODEL } from '../src/look/p7/prompts';

const KEY = process.env.RUNWARE_API_KEY;
if (!KEY) throw new Error('RUNWARE_API_KEY');
const ROOT = resolve(__dirname, '../../..');
const PEOPLE = resolve(ROOT, 'design/style-ac/personas/people');
const OUT = resolve(ROOT, 'design/style-ac/persona-system/p7app/lab');
const DEMO = resolve(ROOT, 'apps/web/public/look/p7/demo');
const RUNS: { person: string; set: P7Set; wear: { body: string; accent: string; face: string } }[] = [
  { person: 'p3-woman-20s', set: 'pretty', wear: { body: 'c03-f', accent: 'teal', face: 'kitsune' } },
  { person: 'p4-man-20s', set: 'cool', wear: { body: 'c18-m', accent: 'crimson', face: 'shades' } },
];
const YEN = 155;

let spent = 0;
setCostSink((e) => {
  spent += e.usd ?? 0;
});
const yen = () => Math.round(spent * YEN * 10) / 10;

async function main() {
  await mkdir(DEMO, { recursive: true });
  const faces = new FaceId(process.env.P7_SFACE_URL || undefined, process.env.P7_YUNET_URL || undefined);
  const pipe = new P7Pipeline(
    faces,
    createPictureProvider(P7_HEAD_MODEL, { runwareKey: KEY }, 1024, 'high'),
    createPictureProvider(P7_SWAP_MODEL, { runwareKey: KEY }, [1024, 1536]),
    createPictureProvider(P7_SWAP_MODEL, { runwareKey: KEY }, 1024),
  );
  const llm = new RunwareGeminiProvider(KEY!);
  const report: Record<string, unknown> = {};
  const qa: Record<string, unknown> = {};
  for (const run of RUNS) {
    const dir = resolve(OUT, run.person);
    await mkdir(dir, { recursive: true });
    const t0 = Date.now();
    const y0 = yen();
    const img = { data: await readFile(resolve(PEOPLE, `${run.person}.jpg`)), mime: 'image/jpeg' };
    const photo = await pipe.photoOf(img);
    const caption = parseLookCaption(await llm.perceive!(img, LOOK_CAPTION_PROMPT).catch(() => '{}')).caption;
    const bodies = p7BodiesOf(run.set);
    const assets = await Promise.all(bodies.map((b) => p7Asset(b.id, 'stand')));
    const fly = await p7Asset(run.wear.body, 'fly');
    const angles = [...new Set([...assets.map((a) => a.meta.angle), fly.meta.angle])] as P7Angle[];
    const style = (await p7Asset('c09-f', 'stand')).crop;
    const heads = new Map<P7Angle, { img: { data: Buffer; mime: string }; line: number }>();
    await Promise.all(angles.map(async (a) => heads.set(a, await pipe.paintHead(photo, caption, a, style).catch(() => null as never))));
    for (const a of angles) if (!heads.get(a)) heads.delete(a);
    if (!heads.size) throw new Error('no head painted');
    // an angle whose head could not be painted borrows another (as the service does)
    for (const a of angles) if (!heads.has(a)) heads.set(a, [...heads.values()][0]);
    for (const [a, h] of heads) await writeFile(resolve(dir, `head-${a}.jpg`), await sharp(h.img.data).jpeg({ quality: 88 }).toBuffer());
    const yHeads = yen();
    const tHeads = Date.now();
    // the 8 at once, like the gacha
    const made = await Promise.all(
      assets.map(async (asset) => {
        const h = heads.get(asset.meta.angle)!;
        const t = Date.now();
        const c = await pipe.composeOne({ asset, photo, head: h.img, line: h.line, caption, tag: `${run.person} ${asset.body}` });
        if (c) {
          const webp = await p7Webp(c.rgba, c.w, c.h);
          await writeFile(resolve(dir, `${asset.body}.webp`), webp);
          await writeFile(resolve(DEMO, `${asset.body}.webp`), webp);
        }
        qa[`${run.person}/${asset.body}`] = c ? { ...c.qa, s: Math.round((Date.now() - t) / 100) / 10 } : { shown: false };
        return c;
      }),
    );
    const yEight = yen();
    const tEight = Date.now();
    // 決定: the flying pose, the face item painted in, the accent
    const h = heads.get(fly.meta.angle)!;
    const f = await pipe.composeOne({ asset: fly, photo, head: h.img, line: h.line, caption, tag: `${run.person} fly ${run.wear.body}` });
    qa[`${run.person}/fly-${run.wear.body}`] = f ? f.qa : { shown: false };
    const yFly = yen();
    const stand = made[bodies.findIndex((b) => b.id === run.wear.body)];
    const out: Record<string, string> = {};
    if (stand) {
      const asset = assets[bodies.findIndex((b) => b.id === run.wear.body)];
      const painted = await pipe.paintFace(Buffer.from(stand.rgba), asset, run.wear.face, `${run.person} stand`);
      const px = Buffer.from(painted ?? stand.rgba);
      p7Recolour(px, asset.accent, p7Accent(run.wear.accent));
      await writeFile(resolve(dir, `wear-stand-${run.wear.face}-${run.wear.accent}.webp`), await p7Webp(px, stand.w, stand.h));
      out.stand = painted ? 'face painted' : 'face failed';
    }
    const yFace = yen();
    if (f) {
      const px = Buffer.from(f.rgba);
      p7Recolour(px, fly.accent, p7Accent(run.wear.accent));
      await writeFile(resolve(dir, `wear-fly-${run.wear.accent}.webp`), await p7Webp(px, f.w, f.h));
    }
    report[run.person] = {
      set: run.set,
      heads: { angles, yen: Math.round((yHeads - y0) * 10) / 10, s: Math.round((tHeads - t0) / 1000) },
      eight: { shown: made.filter(Boolean).length, passed: made.filter((c) => c?.qa.pass).length, yen: Math.round((yEight - yHeads) * 10) / 10, s: Math.round((tEight - tHeads) / 1000) },
      fly: { made: !!f, yen: Math.round((yFly - yEight) * 10) / 10 },
      face: { ...out, yen: Math.round((yFace - yFly) * 10) / 10 },
      total: Math.round((yen() - y0) * 10) / 10,
    };
    console.log(run.person, JSON.stringify(report[run.person]));
  }
  await writeFile(resolve(OUT, 'qa.json'), JSON.stringify(qa, null, 1));
  await writeFile(resolve(OUT, 'report.json'), JSON.stringify({ ...report, yen: yen(), usd: Math.round(spent * 100) / 100, yenPerUsd: YEN }, null, 1));
  // the costs ledger
  const ledger = resolve(ROOT, 'design/style-ac/costs.md');
  const now = new Date().toISOString().slice(0, 16);
  const lines = Object.entries(report).map(([p, r]) => `| ${now} | persona7-lab/${p} | 約${(r as { total: number }).total}円 |`);
  await writeFile(ledger, `${(await readFile(ledger, 'utf8')).trimEnd()}\n${lines.join('\n')}\n`);
  console.log('total ¥', yen());
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
