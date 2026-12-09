import { describe, expect, it } from 'vitest';
import type { AtelierKind } from '@/lib/atelier/unlock';
import { routeLabel, routeOf, type RouteState } from '../route';
import { CORPUS_V1, type CorpusGroup } from './bati-utterances.v1';

/**
 * Client 2026-12-09 (Bati QA): every phrasing in the corpus reaches the step it should, in its chat state — as typed
 * and as a phone's recogniser hands it over (no punctuation, a call in front, a trailing 〜). BATI_QA=1 prints the pass
 * rates per area (the rounds log).
 */
const TAGS: Partial<Record<AtelierKind, string[]>> = { art: ['猫', '夜', '水彩'], song: ['ポップ', '夏', 'ピアノ'], video: ['宇宙', 'アニメ'], look: ['かっこいい'], bati: ['魔法使い'] };

export function stateOf(s: string): RouteState {
  const [head, kind, flag] = s.split(':') as [string, AtelierKind | undefined, string | undefined];
  switch (head) {
    case 'none':
      return {};
    case 'plan':
      return { pending: { plan: { kind: kind!, tags: TAGS[kind!] ?? [], asked: flag === 'asked' } } };
    case 'tool':
      return { pending: { tool: kind as never }, cast: { done: true, kept: false }, last: 'art' };
    case 'book':
      return { bookOpen: true };
    case 'kind':
      return { pending: { kind: kind! } };
    case 'voiceSpell':
      return { pending: { voiceSpell: true } };
    case 'voiceTune':
      return { pending: { voiceTune: true } };
    case 'craft':
      return { pending: { craft: kind! } };
    case 'last':
      return { last: kind! };
    case 'liked':
      return { last: kind!, cast: { done: true, kept: false }, mem: { works: 4, offeredAt: null, asks: 0, suggestedAt: null } };
    default:
      throw new Error(`unknown state ${s}`);
  }
}

/** the same words as a phone may hand them over */
export function variantsOf(text: string): string[] {
  const bare = text.replace(/[。、！!？?,.]/g, ' ').replace(/\s+/g, ' ').trim();
  const out = new Set<string>([text, bare, `ねえバティ、${text}`, `${text.replace(/[。！!]$/, '')}〜`]);
  return [...out].filter(Boolean);
}

type Row = { area: string; state: string; text: string; expect: string; got: string };
export function runCorpus(groups: CorpusGroup[] = CORPUS_V1): { rows: Row[]; fails: Row[] } {
  const rows: Row[] = [];
  for (const g of groups) {
    const st = stateOf(g.state);
    for (const k of g.cases) {
      for (const text of k.exact ? [k.text] : variantsOf(k.text)) {
        const got = routeLabel(routeOf(text, st));
        rows.push({ area: g.area, state: g.state, text, expect: k.expect, got });
      }
    }
  }
  const ok = (r: Row) => r.expect.split('|').includes(r.got);
  return { rows, fails: rows.filter((r) => !ok(r)) };
}

describe('Bati corpus v1 (client 2026-12-09)', () => {
  const { rows, fails } = runCorpus();
  it('has the size the QA asked for', () => {
    expect(rows.length).toBeGreaterThanOrEqual(600);
  });
  if (process.env.BATI_QA) {
    const by = new Map<string, { n: number; ok: number }>();
    for (const r of rows) {
      const a = by.get(r.area) ?? { n: 0, ok: 0 };
      a.n++;
      if (!fails.includes(r)) a.ok++;
      by.set(r.area, a);
    }
    // eslint-disable-next-line no-console
    console.log([`TOTAL ${rows.length - fails.length}/${rows.length}`, ...[...by].map(([k, v]) => `${k} ${v.ok}/${v.n}`), ...fails.map((f) => `FAIL [${f.state}] ${f.text} → ${f.got} (want ${f.expect})`)].join('\n'));
  }
  it('every phrasing reaches its step', () => {
    expect(fails.map((f) => `[${f.state}] ${f.text} → ${f.got} (want ${f.expect})`)).toEqual([]);
  });
});
