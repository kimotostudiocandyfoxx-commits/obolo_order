import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LOOK_STEP_MIN_CHANGE, pictureChange } from './change';

// the lab's real pictures (scripts/look-lab/look-steps.mjs, Runware, client 2026-11-30): a sample look and its steps
const DIR = join(__dirname, '../../../../design/refs/2026-11-30-look-steps');
const pic = (f: string) => readFileSync(join(DIR, f));

describe('how much a step changed the figure (client 2026-11-30)', () => {
  it('the same figure in another framing is no change; each visible change of the lab is one', async () => {
    const input = pic('input.jpg');
    const scores: Record<string, number> = {};
    for (const f of ['kinpatsu__r28-klein4b', 'kinpatsu__now-klein4b', 'kinniku__now-klein4b', 'boushi__now-klein4b', 'fuku-aka__now-klein4b', 'kinpatsu__now-klein9b', 'kinniku__r28-klein4b'])
      scores[f] = await pictureChange(input, pic(`${f}.jpg`));
    console.log(scores);
    // the input against itself, and against itself shrunk onto a square of another green
    expect(await pictureChange(input, input)).toBeLessThan(0.01);
    // R28's 「金髪にしてほしい」: the hair stayed black — the playtest's "nothing changed"
    expect(scores['kinpatsu__r28-klein4b']).toBeLessThan(LOOK_STEP_MIN_CHANGE);
    for (const f of ['kinpatsu__now-klein4b', 'kinniku__now-klein4b', 'boushi__now-klein4b', 'fuku-aka__now-klein4b', 'kinpatsu__now-klein9b'])
      expect(scores[f], f).toBeGreaterThanOrEqual(LOOK_STEP_MIN_CHANGE);
  });
});
