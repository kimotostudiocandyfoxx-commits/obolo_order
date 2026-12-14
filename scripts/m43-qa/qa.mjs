#!/usr/bin/env node
/**
 * Member look 4.3 (client 2026-12-14): the automatic vision check of each member's expression sheet
 * (design/style-ac/rig/m43/qa/sheets/<id>-<view>.jpg, made by tools/qasheet43.py) — like the kororin check, a cheap
 * vision model answers OK or NG with the reason. Writes design/style-ac/rig/m43/qa/vision.json.
 * Run by .github/workflows/m43-qa.yml (ANTHROPIC_API_KEY from Secret Manager); without a key nothing is sent.
 */
import Anthropic from '@anthropic-ai/sdk';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const DIR = 'design/style-ac/rig/m43/qa';
const SHEETS = join(DIR, 'sheets');
const MODEL = process.env.QA_MODEL || 'claude-haiku-5-5';
const PROMPT = [
  'This contact sheet shows ONE painted cartoon character face in several animation states: rest, mouth shapes',
  '(v_m closed, v_i, v_e, v_a wide open, v_o round, v_u small round, v_wide), blinks (blink_34, blink_67, blink_100 = fully closed),',
  'and expressions (x_smile, x_surprise, x_sad). Check every tile for animation defects only (not for art style):',
  '- the mouth not sitting on the face\'s own mouth, or its width clearly wrong for the face;',
  '- any dark patch, smear, shadow, double line or colour change OUTSIDE the mouth and eyes (cheeks, chin, jaw);',
  '- doubled / ghost lips or eyes, eyelids that do not cover the eye when closed, eyes or lids broken or misplaced;',
  '- a tile that does not look like the same face as "rest".',
  'Answer with ONLY "OK" when there is no such defect, or "NG: <state names>: <short reason>".',
].join(' ');

const sheets = readdirSync(SHEETS).filter((f) => f.endsWith('.jpg')).sort();
const out = {};
let yen = 0;
if (!process.env.ANTHROPIC_API_KEY) {
  writeFileSync(join(DIR, 'vision.json'), JSON.stringify({ skipped: 'no ANTHROPIC_API_KEY' }, null, 1) + '\n');
  console.log('no key: skipped');
  process.exit(0);
}
const client = new Anthropic({ maxRetries: 2, timeout: 60_000 });
for (const f of sheets) {
  const data = readFileSync(join(SHEETS, f)).toString('base64');
  try {
    const res = await client.messages.create({
      model: MODEL,
      max_tokens: 200,
      messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } }, { type: 'text', text: PROMPT }] }],
    });
    const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join(' ').trim();
    const ok = /^OK\b/i.test(text);
    out[f.replace(/\.jpg$/, '')] = { ok, answer: text.slice(0, 300) };
    // about ¥0.2 a sheet (haiku, one ~1k-token image)
    yen += ((res.usage.input_tokens ?? 0) * 1 + (res.usage.output_tokens ?? 0) * 5) / 1e6 * 150;
    console.log(f, ok ? 'OK' : text);
  } catch (e) {
    out[f.replace(/\.jpg$/, '')] = { ok: null, error: String(e).slice(0, 200) };
    console.log(f, 'error', String(e).slice(0, 200));
  }
}
const ng = Object.values(out).filter((r) => r.ok === false).length;
writeFileSync(join(DIR, 'vision.json'), JSON.stringify({ model: MODEL, sheets: sheets.length, ng, yen: Math.round(yen * 10) / 10, results: out }, null, 1) + '\n');
console.log(`done: ${sheets.length} sheets, ${ng} NG, about ¥${yen.toFixed(1)}`);
