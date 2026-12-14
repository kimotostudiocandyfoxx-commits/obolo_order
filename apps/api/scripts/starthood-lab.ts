/**
 * Client 2026-12-14 (the start look: KIMORIN's hood for everyone on Moon Day 2): the production pipeline
 * (src/look/p7/pipeline.ts, the same code the Day 2 gacha runs with `start`) on SYNTHETIC test people only
 * (design/style-ac/personas/people — never a member's photo): the painted head (front), the hood body's stand and flying
 * pose (swap → paste-back → skin → paint-match → QA gate, best of 3), then a few colours and face items laid over in code
 * (the layers painted once on the body: ¥0). Writes design/style-ac/persona-system/start-hood/lab/<person>/…, qa.json,
 * report.json (yen and seconds per step) and the web demo's picture apps/web/public/look/p7/demo/kh.webp (person 1).
 * Run: RUNWARE_API_KEY=… npx tsx scripts/starthood-lab.ts   (.github/workflows/starthood-lab.yml)
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createPictureProvider, RunwareGeminiProvider, setCostSink, LOOK_CAPTION_PROMPT, parseLookCaption } from '@obolo/ai';
import { P7_START_BODY, P7_START_FACES, p7Accent, p7Recolour } from '@obolo/shared';
import sharp from 'sharp';
import { p7Asset, p7FaceLayer, p7LayFace, type P7Pose } from '../src/look/p7/assets';
import { p7Webp } from '../src/look/p7/compose';
import { FaceId } from '../src/look/p7/faceid';
import { P7Pipeline } from '../src/look/p7/pipeline';
import { P7_HEAD_MODEL, P7_SWAP_MODEL } from '../src/look/p7/prompts';

const KEY = process.env.RUNWARE_API_KEY;
if (!KEY) throw new Error('RUNWARE_API_KEY');
const ROOT = resolve(__dirname, '../../..');
const PEOPLE = resolve(ROOT, 'design/style-ac/personas/people');
const OUT = resolve(ROOT, 'design/style-ac/persona-system/start-hood/lab');
const DEMO = resolve(ROOT, 'apps/web/public/look/p7/demo');
/** long hair, dark skin, a beard (the people the paste-back finds hardest) */
const PEOPLE_RUN = (process.env.PEOPLE || 'p1-teen-girl,p2-teen-boy,p6-man-50s').split(',');
/** what each person wears in the sheet (colour, face item) */
const WEAR: [string, string | null][] = [
  ['auto', null],
  ['teal', 'kitsune'],
  ['violet', 'shades'],
  ['crimson', 'oni'],
  ['silver', 'cloth'],
];
const YEN = 155;
const BODY = P7_START_BODY.id;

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
  const style = (await p7Asset('c09-f', 'stand')).crop;
  for (const [n, person] of PEOPLE_RUN.entries()) {
    const dir = resolve(OUT, person);
    await mkdir(dir, { recursive: true });
    const t0 = Date.now();
    const y0 = yen();
    const img = { data: await readFile(resolve(PEOPLE, `${person}.jpg`)), mime: 'image/jpeg' };
    const photo = await pipe.photoOf(img);
    const caption = parseLookCaption(await llm.perceive!(img, LOOK_CAPTION_PROMPT).catch(() => '{}')).caption;
    const stand = await p7Asset(BODY, 'stand');
    const head = await pipe.paintHead(photo, caption, stand.meta.angle, style);
    await writeFile(resolve(dir, `head-${stand.meta.angle}.jpg`), await sharp(head.img.data).jpeg({ quality: 88 }).toBuffer());
    const yHead = yen();
    const tHead = Date.now();
    const out: Record<string, unknown> = {};
    for (const pose of ['stand', 'fly'] as P7Pose[]) {
      const asset = pose === 'stand' ? stand : await p7Asset(BODY, 'fly');
      const t = Date.now();
      const y = yen();
      const c = await pipe.composeOne({ asset, photo, head: head.img, line: head.line, caption, tag: `${person} ${pose}` });
      qa[`${person}/${pose}`] = c ? { ...c.qa, s: Math.round((Date.now() - t) / 100) / 10 } : { shown: false };
      out[pose] = { made: !!c, yen: Math.round((yen() - y) * 10) / 10, s: Math.round((Date.now() - t) / 1000) };
      if (!c) continue;
      const webp = await p7Webp(c.rgba, c.w, c.h);
      await writeFile(resolve(dir, `${pose}.webp`), webp);
      if (n === 0 && pose === 'stand') await writeFile(resolve(DEMO, `${BODY}.webp`), webp);
      for (const [accent, face] of WEAR) {
        const px = Buffer.from(c.rgba);
        if (face) {
          const layer = await p7FaceLayer(BODY, pose, face, c.w, c.h);
          if (layer) p7LayFace(px, layer);
          else if (!P7_START_FACES.some((f) => f.id === face)) continue;
        }
        p7Recolour(px, asset.accent, p7Accent(accent));
        await writeFile(resolve(dir, `wear-${pose}-${accent}-${face ?? 'none'}.webp`), await p7Webp(px, c.w, c.h));
      }
    }
    report[person] = {
      head: { yen: Math.round((yHead - y0) * 10) / 10, s: Math.round((tHead - t0) / 1000) },
      ...out,
      total: Math.round((yen() - y0) * 10) / 10,
      s: Math.round((Date.now() - t0) / 1000),
    };
    console.log(person, JSON.stringify(report[person]));
  }
  await writeFile(resolve(OUT, 'qa.json'), JSON.stringify(qa, null, 1));
  await writeFile(resolve(OUT, 'report.json'), JSON.stringify({ ...report, yen: yen(), usd: Math.round(spent * 100) / 100, yenPerUsd: YEN }, null, 1));
  const ledger = resolve(ROOT, 'design/style-ac/costs.md');
  const now = new Date().toISOString().slice(0, 16);
  const lines = Object.entries(report).map(([p, r]) => `| ${now} | starthood-lab/${p} | 約${(r as { total: number }).total}円 |`);
  await writeFile(ledger, `${(await readFile(ledger, 'utf8')).trimEnd()}\n${lines.join('\n')}\n`);
  console.log('total ¥', yen());
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
