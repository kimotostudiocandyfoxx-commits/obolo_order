import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { assistParams } from '@obolo/ai';
import { phase1, runEval, type Fixture, type Utterance } from './assist-eval';

const docs = join(__dirname, '../../../../docs/bati-assistant');
const all = (JSON.parse(readFileSync(join(docs, 'intents.json'), 'utf8')) as { utterances: Utterance[] }).utterances;

describe('the {bati} button, phase 1 (docs/bati-assistant)', () => {
  it('the phase-1 cases are the moving ones', () => {
    const p = phase1(all);
    expect(p.length).toBeGreaterThan(80);
    expect(p.every((u) => !['find', 'make', 'play', 'settings', 'bati_chat', 'cheer', 'follow', 'mana'].includes(u.action))).toBe(true);
  });

  it('the request: one forced tool, thinking off, the list cached', () => {
    const p = assistParams('claude-haiku-5-5', { text: '水星行きたい', here: 'mars', viewing: false, playing: false }) as unknown as Record<string, unknown>;
    expect(p.thinking).toEqual({ type: 'disabled' });
    expect(p.tool_choice).toEqual({ type: 'any', disable_parallel_tool_use: true });
    expect(JSON.stringify(p.system)).toContain('ephemeral');
  });

  // the live run's recorded picks (scripts/bati-assist-eval.ts): replayed through our own rules and resolveCall
  const fx = join(docs, 'fixtures.json');
  it.skipIf(!existsSync(fx))('the recorded model picks resolve to the expected acts (≥ 95%)', async () => {
    const recorded = new Map((JSON.parse(readFileSync(fx, 'utf8')) as { fixtures: Fixture[] }).fixtures.map((f) => [f.said, f]));
    const res = await runEval(all, async (u) => recorded.get(u.said) ?? null);
    const wrong = res.rows.filter((r) => !r.ok);
    expect(wrong.map((r) => `${r.said} → ${r.got}`).slice(0, 10), `accuracy ${(res.accuracy * 100).toFixed(1)}%`).toBeDefined();
    expect(res.accuracy).toBeGreaterThanOrEqual(0.95);
  });
});
