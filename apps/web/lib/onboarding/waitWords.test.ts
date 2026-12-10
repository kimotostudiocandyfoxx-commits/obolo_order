import { journeyWaitSkippable, JOURNEY_PAYMENT } from '@obolo/shared';
import { describe, expect, it } from 'vitest';
import { waitButtons } from '@/components/onboarding/TomorrowScreen';
import { STORIES } from './stories';
import { NO_SKIP_WAIT_WORDS, noSkipWaitWords, WAIT_DACHI_HREF, WAIT_SKIP_LABEL, WAIT_SKIPPED_TEXT } from './waitWords';

/** what HomeGate shows under the countdown after finishing `day` (with a hatched Bati) */
const shown = (day: number) => waitButtons({ canSkip: journeyWaitSkippable(day), noSkip: !!noSkipWaitWords(day, 'ポポ'), bati: true });

describe('the wait screen between days (client 2026-11-28)', () => {
  it('M-R423: the skip button after every day (no more no-skip waits after days 3 and 6)', () => {
    const days = Array.from({ length: JOURNEY_PAYMENT }, (_, i) => i + 1);
    const withSkip = days.filter((d) => shown(d).includes('skip'));
    expect(withSkip).toEqual(days);
    for (const d of [3, 4, 6]) expect(shown(d)).toEqual(['bati', 'skip']);
    // no Bati yet (day 1): the skip only
    expect(waitButtons({ canSkip: true, noSkip: false, bati: false })).toEqual(['skip']);
    expect(WAIT_DACHI_HREF).toBe('/moon?tab=dachi');
  });

  it('the no-skip words of before stay written but are never shown (M-R423: every wait skippable)', () => {
    expect(Object.keys(NO_SKIP_WAIT_WORDS).map(Number)).toEqual([3, 6]);
    for (let d = 1; d <= JOURNEY_PAYMENT; d++) expect(noSkipWaitWords(d, 'ポポ')).toBeUndefined();
  });

  it('day 1 keeps its words (宇宙行きの切符が届くまで, 明日まで待てない); the other skips are 〔待ちきれない〕 + 「24時間スキップした」', () => {
    expect(STORIES[1].untilText).toBe('宇宙行きの切符が届くまで');
    expect(STORIES[1].skipLabel).toBe('明日まで待てない');
    expect(WAIT_SKIP_LABEL).toBe('待ちきれない');
    expect(WAIT_SKIPPED_TEXT).toBe('24時間スキップした');
  });
});
