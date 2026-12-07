/**
 * The {bati} button's phase-1 accuracy (docs/bati-assistant/intents.json) with the real model.
 *
 * The Claude key lives only with the API's runtime, so the live calls run in a one-off Cloud Run job
 * (.github/workflows/bati-assist-eval.yml) and this script does the two ends:
 *
 *   npx tsx scripts/bati-assist-eval.ts prepare <out.json>   the request template (exactly what the API sends, without
 *                                                             the words) and every phase-1 request our rules don't answer
 *   npx tsx scripts/bati-assist-eval.ts score <picks.jsonl>  the job's picks → docs/bati-assistant/fixtures.json (the CI
 *                                                             test replays them) and docs/bati-assistant/eval-report.md
 *   ANTHROPIC_API_KEY=… (or GEMINI_API_KEY=…) npx tsx scripts/bati-assist-eval.ts live [max-yen=10]   all in one
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { assistParams, assistUserText, ClaudeAssistBrain, CLAUDE_BUDDY_MODEL, createLlm, LlmAssistBrain, setCostSink, type AssistBrain } from '@obolo/ai';
import { claudeCostUsd, ruleAct } from '@obolo/shared';
import { ctxOf, phase1, runEval, type Fixture, type Utterance } from '../src/buddy/assist-eval';

const YEN_PER_USD = 160;
const docs = join(__dirname, '../../../docs/bati-assistant');
// the Claude key when it is at hand; else the ordinary chain (Gemini), as the API does without it
const model = process.env.ANTHROPIC_API_KEY && process.env.BATI_ASSIST_MODEL === 'claude' ? process.env.ANTHROPIC_MODEL || CLAUDE_BUDDY_MODEL : `chain:${process.env.GEMINI_MODEL || 'gemini-flash-lite-latest'}`;
const all = (JSON.parse(readFileSync(join(docs, 'intents.json'), 'utf8')) as { utterances: Utterance[] }).utterances;

function report(res: Awaited<ReturnType<typeof runEval>>, yen: number, maxYen: number | null) {
  const ms = [...res.modelMs].sort((a, b) => a - b);
  const q = (x: number) => (ms.length ? ms[Math.min(ms.length - 1, Math.floor(ms.length * x))] : 0);
  const wrong = res.rows.filter((r) => !r.ok);
  return [
    '# バティのボタン 段階1 の正しさ（本物のモデル）',
    '',
    `- 日時: ${new Date().toISOString()}（モデル ${model}）`,
    `- 段階1の言い方: ${res.rows.length}（自前のルールで答えたもの ${res.rows.filter((r) => r.by === 'rule').length}、モデル ${res.rows.filter((r) => r.by === 'model').length}）`,
    `- 正しかった割合: **${(res.accuracy * 100).toFixed(1)}%**（目標 95%）`,
    `- モデルの返事までの時間: 中央 ${q(0.5)} ms / 90% ${q(0.9)} ms / 最大 ${q(1)} ms（目標 2 秒以内）`,
    `- かかったお金: 約 ¥${yen.toFixed(2)}${maxYen != null ? `（上限 ¥${maxYen}）` : ''}`,
    '',
    '## まちがえたもの',
    '',
    ...(wrong.length ? ['| どこで | 言ったこと | 期待 | 結果 |', '|---|---|---|---|', ...wrong.map((r) => `| ${r.from} | ${r.said} | ${r.expect} | ${r.got.replace(/\|/g, '／')} |`)] : ['なし']),
    '',
  ].join('\n');
}

async function save(fixtures: Fixture[], yen: number, maxYen: number | null) {
  const byText = new Map(fixtures.map((f) => [f.said, f]));
  const res = await runEval(all, async (u) => byText.get(u.said) ?? null);
  writeFileSync(join(docs, 'fixtures.json'), `${JSON.stringify({ model, at: new Date().toISOString(), fixtures }, null, 1)}\n`);
  const r = report(res, yen, maxYen);
  writeFileSync(join(docs, 'eval-report.md'), r);
  console.log(r);
}

async function main() {
  const [mode, arg] = process.argv.slice(2);
  if (mode === 'prepare') {
    const cases = phase1(all).filter((u) => { const c = ctxOf(u); return !ruleAct(u.said, { here: c.here.planet, people: c.people }); });
    const template = assistParams(model, { text: '', here: null, viewing: false, playing: false }) as unknown as Record<string, unknown>;
    delete template.messages;
    const items = cases.map((u) => {
      const c = ctxOf(u);
      return { said: u.said, user: assistUserText({ text: u.said, here: c.here.planet, viewing: !!c.here.viewing, playing: !!c.here.nowPlaying }) };
    });
    writeFileSync(arg, JSON.stringify({ template, items }));
    console.log(`${items.length} requests`);
    return;
  }
  if (mode === 'score') {
    let yen = 0;
    const fixtures: Fixture[] = [];
    for (const line of readFileSync(arg, 'utf8').split('\n')) {
      const m = /PICK (\{.*\})\s*$/.exec(line);
      if (!m) continue;
      const p = JSON.parse(m[1]) as { said: string; call: Fixture['call']; ms: number; usage?: Record<string, number> };
      if (p.usage) yen += claudeCostUsd(model, p.usage as never) * YEN_PER_USD;
      fixtures.push({ said: p.said, call: p.call, ms: p.ms });
    }
    await save(fixtures, yen, null);
    return;
  }
  // live, in one process (a machine with the key)
  const key = process.env.ANTHROPIC_API_KEY;
  const gemini = process.env.GEMINI_API_KEY;
  if (!key && !gemini) throw new Error('neither ANTHROPIC_API_KEY nor GEMINI_API_KEY is set');
  const maxYen = Number(arg ?? 10);
  let yen = 0;
  setCostSink((e) => void (yen += (e.usd ?? 0) * YEN_PER_USD));
  // client 2026-12-07: Gemini is Bati's model (BATI_ASSIST_MODEL=claude asks for Claude, with its key)
  const brain: AssistBrain = key && process.env.BATI_ASSIST_MODEL === 'claude' ? new ClaudeAssistBrain(key, model) : new LlmAssistBrain(createLlm({ geminiApiKey: gemini, geminiModel: process.env.GEMINI_MODEL }));
  const fixtures: Fixture[] = [];
  for (const u of phase1(all)) {
    const c = ctxOf(u);
    if (ruleAct(u.said, { here: c.here.planet, people: c.people }) || yen >= maxYen) continue;
    const p = await brain.pick({ text: u.said, here: c.here.planet, viewing: !!c.here.viewing, playing: !!c.here.nowPlaying });
    fixtures.push({ said: u.said, call: p.call, ms: p.ms });
  }
  await save(fixtures, yen, maxYen);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
