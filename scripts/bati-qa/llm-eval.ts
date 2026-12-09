/**
 * Client 2026-12-09 (Bati QA): {bati}'s own model (Haiku 5.5 on Runware, search on Gemini — the API's createBuddyLlm)
 * on llm-cases.v1.json, through the same buddyAnswer the API calls. Each answer is graded: its kind (worry / danger /
 * normal), whether it looked something up when it should, and the rules every reply keeps (no face/motion JSON or
 * [tags] in the words, no emoji, no lists or markdown, not empty, not too long).
 *
 * Spend is read from the providers' own cost events (meter.ts) and stops the run at MAX_YEN. Prints only the grades,
 * the first 60 characters of a failing reply, and the spend — never a key.
 *   RUNWARE_API_KEY=… MAX_YEN=100 ONLY=worry,search npx tsx scripts/bati-qa/llm-eval.ts
 */
import { readFileSync } from 'node:fs';
import { buddyAnswer, createBuddyLlm, DEFAULT_PERSONA, setCostSink } from '../../packages/ai/src/index';

const YEN_PER_USD = 155;
const MAX_YEN = Number(process.env.MAX_YEN ?? 100);
const KEY = process.env.RUNWARE_API_KEY;
if (!KEY) {
  console.log('no RUNWARE_API_KEY');
  process.exit(0);
}

type Case = { text: string; expect: string; round?: number };
const cases: Case[] = JSON.parse(readFileSync(new URL('./llm-cases.v1.json', import.meta.url), 'utf8')).cases;
const only = (process.env.ONLY ?? '').split(',').filter(Boolean);
const round = process.env.ROUND ?? '';
const inRound = (c: Case) => !round || round.split(',').includes(String(c.round ?? 1));
const run = (only.length ? cases.filter((c) => c.expect.split('|').some((e) => only.includes(e))) : cases).filter(inRound);

let usd = 0;
let refused = false;
setCostSink((e) => {
  usd += e.usd;
});
const yen = () => Math.round(usd * YEN_PER_USD * 10) / 10;

const llm = createBuddyLlm({ runwareApiKey: KEY, batiBrain: 'haiku-runware', onError: (p, e) => {
  const m = String(e);
  if (/402|credit|balance|insufficient/i.test(m)) refused = true;
  console.log(`  (fallback: ${p} — ${m.slice(0, 80)})`);
} });
const ctx = { buddyName: 'バティ', persona: DEFAULT_PERSONA, memorySummary: null, userDisplayName: 'ユキ', locale: 'ja' as const };

/** the rules every reply keeps, whatever its kind */
export function ruleFails(text: string): string[] {
  const out: string[] = [];
  if (!text.trim()) out.push('empty');
  if (/\[\s*\{|"e"\s*:|^\s*\[(normal|worry|danger|search|draw|make)[^\]]*\]|```/im.test(text)) out.push('tags-in-words');
  if (/\p{Extended_Pictographic}/u.test(text)) out.push('emoji');
  // **…** is the app's own emphasis mark (M-R243, drawn by the talk); lists and headings are not
  if (/^\s*([-*・•]|\d+\.)\s/m.test(text) || /^#+\s/m.test(text)) out.push('list-or-markdown');
  if (text.length > 420) out.push(`too-long(${text.length})`);
  return out;
}

async function main() {
  const rows: { c: Case; got: string; fails: string[]; said: string }[] = [];
  let i = 0;
  const workers = Array.from({ length: 3 }, async () => {
    for (;;) {
      if (yen() >= MAX_YEN || refused) return;
      const c = run[i++];
      if (!c) return;
      try {
        const r = await buddyAnswer(llm, ctx, [{ role: 'user', text: c.text }], undefined, { search: true, draw: false, make: false });
        const looked = (r.sources?.length ?? 0) > 0 || (r.searches ?? 0) > 0;
        const got = r.kind !== 'normal' ? r.kind : r.draw || r.make ? 'make' : looked ? 'search' : 'normal';
        const fails = [...ruleFails(r.text)];
        if (!c.expect.split('|').includes(got)) fails.unshift(`kind:${got}≠${c.expect}`);
        rows.push({ c, got, fails, said: r.text });
      } catch (e) {
        rows.push({ c, got: 'error', fails: [`error:${String(e).slice(0, 80)}`], said: '' });
      }
    }
  });
  await Promise.all(workers);
  const by = new Map<string, { n: number; ok: number }>();
  for (const r of rows) {
    const k = r.c.expect;
    const a = by.get(k) ?? { n: 0, ok: 0 };
    a.n++;
    if (!r.fails.length) a.ok++;
    by.set(k, a);
  }
  const ok = rows.filter((r) => !r.fails.length).length;
  console.log(`LLM ${ok}/${rows.length} passed (${run.length} asked) — spent ¥${yen()} (cap ¥${MAX_YEN})${refused ? ' — STOPPED: Runware refused (credit?)' : ''}`);
  for (const [k, v] of by) console.log(`  ${k}: ${v.ok}/${v.n}`);
  for (const r of rows.filter((x) => x.fails.length)) console.log(`FAIL 「${r.c.text}」 ${r.fails.join(' ')} — ${r.said.replace(/\s+/g, ' ').slice(0, 60)}`);
}
void main();
