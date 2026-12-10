import { DAY1 } from './day1';
import { DAY2 } from './day2';
import { DAY3, DAY3_NEW_HOME } from './day3';
import { DAY4, DAY4_NEW_HOME } from './day4';
import { DAY5, DAY5_NEW_HOME } from './day5';
import { DAY6, DAY6_NEW_HOME } from './day6';
import { DAY7, DAY7_NEW_HOME } from './day7';
import { DAY8, DAY8_NEW_HOME, DAY9, DAY9_NEW_HOME, DAY10, DAY10_NEW_HOME } from './outer';
import { DAY11 } from './day11';
import type { Step } from './script';

/**
 * Scripted journey days (eleven-day first journey since M-R341: 8 Pluto, 9 Neptune, 10 Uranus, 11 the Sun). Days
 * without a script show the placeholder JourneyDayScreen. No day starts with an email check: the 〔扉の合言葉〕 screen
 * (retype the account's address + a 6-digit code) went from day 2 and then days 3–11 (client 2026-11-28); signing in
 * on another device is the entry screen's email + code, unchanged.
 */
import { SKIP_WAIT_URL } from './skipMusic';
export interface DayStory {
  steps: Step[];
  /**
   * Label of the skip button on that day's "また明日" countdown (default DEFAULT_SKIP_LABEL). Whether there is a button
   * is the shared rule journeyWaitSkippable (client 2026-11-28: after every day but into days 4 and 8 — their words are
   * lib/onboarding/waitWords.ts), not this field.
   */
  skipLabel?: string;
  /** The caption when the skip has rolled the clock to zero (instead of 「扉が開いた」). */
  skippedText?: string;
  /** 〔完了画面〕 words of the day's end, over the countdown (D08-S011: 「最初の旅、おわり。ここから先は、どの星へも自由に」) */
  doneText?: string;
  /** a line under the countdown when {bati} is there ({bati} = its name) */
  waitNote?: string;
  /** false: no 〔{bati}と話す〕 under the countdown (D03-S009, M-R362: the wait after day 2 has the skip button only) */
  waitBati?: boolean;
  /** the words under the countdown (default 「つぎの扉が ひらくまで」) */
  untilText?: string;
  /**
   * M-R383: a picture behind the countdown (onboarding/<file>.jpg), and the one it turns into the moment the skip is
   * pressed (the same picture, the eyes opened and glowing) before the clock rolls to zero
   */
  waitArt?: { still: string; skip?: string; /** pushed in (client 2026-12-01: closer on the two), about this point */ zoom?: number; origin?: string };
  /** M-R384: music from the moment the skip is pressed until the next day begins (it fades out then) */
  skipMusic?: string;
}

export const DEFAULT_SKIP_LABEL = '明日まで待てない';
/** D03-S009 (M-R362): 〔カウントダウンの下に、ボタンは一つだけ：もちろん、明日まで待てない〕 */
export const DAY2_SKIP_LABEL = 'もちろん、明日まで待てない';

export const STORIES: Record<number, DayStory> = {
  // the script's telop (QA 14 R53); the countdown waits for the ticket MONBAN promised (client 2026-11-28)
  1: { steps: DAY1, skipLabel: DEFAULT_SKIP_LABEL, skippedText: '24時間スキップした', untilText: '宇宙行きの切符が届くまで', waitArt: { still: 's/d1-wait-moon' } }, // client 2026-12-02: a fantastical moon
  // the end of day 2 (the Moon): D03-S009 (M-R362, client 2026-11-29) — the countdown with one button only,
  // 〔もちろん、明日まで待てない〕: no {bati} chat or note under it, no 〔{bati}と話す〕
  2: { steps: DAY2, skipLabel: DAY2_SKIP_LABEL, waitBati: false, waitArt: { still: 's/d2-moon-bed-sleep', skip: 's/d2-moon-bed-awake2', zoom: 2.1, origin: '31% 53%' }, skipMusic: SKIP_WAIT_URL },
  // M-R425: day 3's button under the countdown
  3: { steps: DAY3, skipLabel: '明日まで待つと思いますか？' },
  4: { steps: DAY4 },
  // D06-S008: day 5's button under the countdown
  5: { steps: DAY5, skipLabel: '流石に今日は待ちます……なわけ' },
  6: { steps: DAY6 },
  7: { steps: DAY7 },
  // M-R341: the three outer planets, before becoming Obolo Order (lib/onboarding/outer.ts)
  8: { steps: DAY8 },
  9: { steps: DAY9 },
  10: { steps: DAY10 },
  // the Sun: the Eclipse is a choice inside the story (pay → ORDER, or stay a resident); no countdown after it
  11: { steps: DAY11, doneText: '最初の旅、おわり。ここから先は、どの星へも自由に' },
};

/**
 * story 2026-11-27 (M-R330): the days as they play once every planet has its new home — the script of now is written
 * for these (apps/web/scripts/story-sync.ts checks them). With the switch off (the default) STORIES plays the days'
 * steps of before, unchanged.
 */
export const STORIES_NEW_HOMES: Record<number, DayStory> = {
  ...STORIES,
  3: { ...STORIES[3], steps: DAY3_NEW_HOME },
  4: { ...STORIES[4], steps: DAY4_NEW_HOME },
  5: { ...STORIES[5], steps: DAY5_NEW_HOME },
  6: { ...STORIES[6], steps: DAY6_NEW_HOME },
  7: { ...STORIES[7], steps: DAY7_NEW_HOME },
  // M-R343: days 8–10 in the same form
  8: { ...STORIES[8], steps: DAY8_NEW_HOME },
  9: { ...STORIES[9], steps: DAY9_NEW_HOME },
  10: { ...STORIES[10], steps: DAY10_NEW_HOME },
};

/** Days shown only on the preview pages (none now: Venus is day 7 of the first journey since draft 21). */
export const PREVIEW_ONLY: Record<number, DayStory> = {};
