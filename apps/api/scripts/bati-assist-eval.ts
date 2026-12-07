/**
 * The {bati} button's phase-1 accuracy (docs/bati-assistant/intents.json), live: every phase-1 request our own rules
 * don't answer goes to Claude Haiku 5.5 exactly as the API sends it (packages/ai batiAssist), timed, with its cost
 * metered and capped. The model's picks are saved as the fixtures the CI test replays (assist-eval.test.ts).
 *
 *   ANTHROPIC_API_KEY=… npx tsx scripts/bati-assist-eval.ts [max-yen=10]
 *
 * Writes docs/bati-assistant/fixtures.json and docs/bati-assistant/eval-report.md. About ¥0.03 a request.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ClaudeAssistBrain, CLAUDE_BUDDY_MODEL, setCostSink } from '@obolo/ai';
import { runEval, type Fixture, type Utterance } from '../src/buddy/assist-eval';

const YEN_PER_USD = 160;
const docs = join(__dirname, '../../../docs/bati-assistant');

async function main() {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error('ANTHROPIC_API_KEY is not set');
  const maxYen = Number(process.argv[2] ?? 10);
  const all = (JSON.parse(readFileSync(join(docs, 'intents.json'), 'utf8')) as { utterances: Utterance[] }).utterances;
  let yen = 0;
  let cacheRead = 0;
  setCostSink((e) => {
    yen += (e.usd ?? 0) * YEN_PER_USD;
  });
  const brain = new ClaudeAssistBrain(key, process.env.ANTHROPIC_MODEL || CLAUDE_BUDDY_MODEL);
  const fixtures: Fixture[] = [];
  const res = await runEval(all, async (u, ctx) => {
    if (yen >= maxYen) return null;
    const p = await brain.pick({ text: u.said, here: ctx.here.planet, viewing: !!ctx.here.viewing, playing: !!ctx.here.nowPlaying });
    const f = { said: u.said, call: p.call, ms: p.ms };
    fixtures.push(f);
    return f;
  });
  void cacheRead;
  writeFileSync(join(docs, 'fixtures.json'), `${JSON.stringify({ model: process.env.ANTHROPIC_MODEL || CLAUDE_BUDDY_MODEL, at: new Date().toISOString(), fixtures }, null, 1)}\n`);
  const ms = [...res.modelMs].sort((a, b) => a - b);
  const q = (x: number) => (ms.length ? ms[Math.min(ms.length - 1, Math.floor(ms.length * x))] : 0);
  const wrong = res.rows.filter((r) => !r.ok);
  const report = [
    '# バティのボタン 段階1 の正しさ（本物のモデル）',
    '',
    `- 日時: ${new Date().toISOString()}`,
    `- 段階1の言い方: ${res.rows.length}（うち自前のルールで答えたもの ${res.rows.filter((r) => r.by === 'rule').length}、モデル ${res.rows.filter((r) => r.by === 'model').length}）`,
    `- 正しかった割合: **${(res.accuracy * 100).toFixed(1)}%**（目標 95%）`,
    `- モデルの返事までの時間: 中央 ${q(0.5)} ms / 90% ${q(0.9)} ms / 最大 ${q(1)} ms（目標 2 秒以内）`,
    `- かかったお金: 約 ¥${yen.toFixed(2)}（上限 ¥${maxYen}）`,
    '',
    '## まちがえたもの',
    '',
    ...(wrong.length ? ['| どこで | 言ったこと | 期待 | 結果 |', '|---|---|---|---|', ...wrong.map((r) => `| ${r.from} | ${r.said} | ${r.expect} | ${r.got.replace(/\|/g, '／')} |`)] : ['なし']),
    '',
  ].join('\n');
  writeFileSync(join(docs, 'eval-report.md'), report);
  console.log(report);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
