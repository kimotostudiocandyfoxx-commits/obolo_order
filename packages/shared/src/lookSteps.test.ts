import { describe, expect, it } from 'vitest';
import { afterLookStep, backLookStep, BATI_AC_KEY, BATI_BIRTH_MODEL, batiAcOn, canLookStep, canLookStepBack, eggMark, EMPTY_LOOK_STEPS, foodNameByRules, LOOK_STEP_MAX, LOOK_STEP_MODEL, LookStepBody, lookStepChoices, lookStepsLeft, lookStepsLeftLabel, lookStepsMana, lookStepView, type LookStepState } from './lookSteps';
import { CUT_CHECK_USD, DEFAULT_COST_RATES, estimateJpy, lookGachaPullEstimate, MAKE_COST, MAKE_COST_ESTIMATE, manaFor10, pictureUsd, textUsd } from './manaPrice';

describe('the step counter (進化 / 変身 あと◯回)', () => {
  it('counts down from 4 and stops at 0', () => {
    expect(LOOK_STEP_MAX).toBe(4);
    let s: LookStepState = EMPTY_LOOK_STEPS;
    const left: number[] = [lookStepsLeft(s.used)];
    for (let k = 0; k < LOOK_STEP_MAX; k++) {
      expect(canLookStep(s)).toBe(true);
      s = afterLookStep(s, `u${k}`);
      left.push(lookStepsLeft(s.used));
    }
    expect(left).toEqual([4, 3, 2, 1, 0]);
    expect(s).toMatchObject({ used: 4, fixed: false, url: 'u3' });
    expect(canLookStep(s)).toBe(false);
    expect(() => afterLookStep(s, 'u4')).toThrow('LOOK_STEPS_DONE');
  });
  it('a decided round takes no more steps', () => {
    expect(canLookStep({ used: 2, fixed: true })).toBe(false);
    expect(() => afterLookStep({ used: 2, fixed: true }, 'x')).toThrow();
  });
  it('odd numbers never give more than 4 or less than 0', () => {
    expect(lookStepsLeft(-3)).toBe(4);
    expect(lookStepsLeft(99)).toBe(0);
    expect(lookStepsLeft(Number.NaN)).toBe(4);
    expect(lookStepView({ used: 3, fixed: false }, 'worn')).toEqual({ used: 3, left: 1, fixed: false, url: 'worn', canBack: false });
    expect(lookStepView({ used: 3, fixed: false, url: 'now' }, 'worn').url).toBe('now');
  });
  it('〔↶ ひとつ前の姿にもどす〕: one picture back at a time, down to the look the round began with; the count does not come back', () => {
    let s: LookStepState = { used: 0, fixed: false, url: 'base' };
    expect(canLookStepBack(s)).toBe(false);
    s = afterLookStep(afterLookStep(s, 'a'), 'b');
    expect(canLookStepBack(s)).toBe(true);
    s = backLookStep(s);
    expect(s).toMatchObject({ used: 2, url: 'a' });
    s = backLookStep(s);
    expect(s).toMatchObject({ used: 2, url: 'base' });
    expect(canLookStepBack(s)).toBe(false);
    expect(() => backLookStep(s)).toThrow('LOOK_STEPS_NO_BACK');
    // {bati}: the round began with the look worn (no picture of its own)
    const b = backLookStep(afterLookStep(EMPTY_LOOK_STEPS, 'x'));
    expect(b.url).toBeNull();
    expect(lookStepsLeft(b.used)).toBe(3);
    // a step after going back goes on from the picture gone back to
    expect(afterLookStep(s, 'c')).toMatchObject({ used: 3, url: 'c', back: ['base'] });
    expect(canLookStepBack({ fixed: true, back: ['a'] })).toBe(false);
  });
  it('the two choices stay after every step; after the 4th only deciding is left', () => {
    expect(lookStepChoices({ used: 0, fixed: false })).toEqual({ decide: false, again: false, last: false });
    for (let u = 1; u < 4; u++) expect(lookStepChoices({ used: u, fixed: false })).toEqual({ decide: true, again: true, last: false });
    expect(lookStepChoices({ used: 4, fixed: false })).toEqual({ decide: true, again: false, last: true });
    expect(lookStepChoices({ used: 2, fixed: true })).toEqual({ decide: false, again: false, last: false });
  });
  it('the count is not shown at first; after the first change 「あと3回」, then 「あと2回」「あと1回」, then nothing (M-R364)', () => {
    expect([0, 1, 2, 3, 4].map((used) => lookStepsLeftLabel({ used, fixed: false }))).toEqual([null, 'あと3回', 'あと2回', 'あと1回', null]);
    expect(lookStepsLeftLabel({ used: 2, fixed: true })).toBeNull();
  });
});

describe('the mana of the steps', () => {
  it('one step is 0.6 mana on FLUX.2 klein 4B — the picture, the word check and the cut-out check — by the price rule', () => {
    expect(LOOK_STEP_MODEL).toBe('runware:400@4');
    expect(MAKE_COST.lookStep).toBe(0.6);
    expect(MAKE_COST_ESTIMATE.lookStep.usd).toBeCloseTo(pictureUsd(LOOK_STEP_MODEL, true) + 0.0005 + CUT_CHECK_USD, 9);
    expect(MAKE_COST.lookStep).toBe(manaFor10(estimateJpy(MAKE_COST_ESTIMATE.lookStep, DEFAULT_COST_RATES)));
    expect(lookStepsMana(4, MAKE_COST.lookStep)).toBe(2.4);
    expect(lookStepsMana(3, MAKE_COST.lookStep)).toBe(1.8);
  });
  it('the birth picture and the confirmation come from their models’ costs', () => {
    expect(BATI_BIRTH_MODEL).toBe('bytedance:seedream@5.0-flash');
    for (const k of ['batiBirth', 'profileLook'] as const) expect(MAKE_COST[k]).toBe(manaFor10(estimateJpy(MAKE_COST_ESTIMATE[k], DEFAULT_COST_RATES)));
    // client 2026-12-01: the own-look gacha's pull is the planet's 8 Flash looks, each cut out and checked — absorbed
    expect(lookGachaPullEstimate().usd).toBeCloseTo(8 * (pictureUsd('bytedance:seedream@5.0-flash', true) + CUT_CHECK_USD) + 0.0005, 9);
    // client 2026-12-01: the birth is the food gacha — four Flash pictures, each cut out and checked, and the shape pick
    expect(MAKE_COST.batiBirth).toBe(14.6);
    expect(MAKE_COST_ESTIMATE.batiBirth.usd).toBeCloseTo(4 * (pictureUsd('bytedance:seedream@5.0-flash') + CUT_CHECK_USD) + textUsd('gemini-flash-lite-latest', { in: 1200, out: 500 }), 9);
    expect(MAKE_COST.profileLook).toBe(42.1); // client 2026-12-12 (A, may change later): planet minis on Seedream with the look's own words, and the Mercury figure counted (before 33.8)
  });
  it('the whole of day 2 fits the 88-mana gem', () => {
    // {bati}'s birth and 4 evolve steps, the gacha (free: no re-roll any more), the confirmed look
    const all = MAKE_COST.batiBirth + 4 * MAKE_COST.lookStep + MAKE_COST.profileLook;
    expect(Math.round(all * 10) / 10).toBe(59.1);
    expect(all).toBeLessThan(88);
  });
});

describe('♀ / ♂ by the egg', () => {
  it('the moon egg is ♀, the sun egg is ♂', () => {
    expect(eggMark('moon')).toBe('♀');
    expect(eggMark('sun')).toBe('♂');
    // the old 地球と月 egg reads as the moon; nothing chosen yet reads as the moon too
    expect(eggMark('earth')).toBe('♀');
    expect(eggMark(undefined)).toBe('♀');
  });
});

describe('the food’s name out of the sentence as said (the rules’ fallback)', () => {
  it.each([
    ['ゼロ時零分カレーだよ。', 'カレー'],
    ['カレー', 'カレー'],
    ['えっと、ラーメンが好きです', 'ラーメン'],
    ['好きな食べ物はいちごかな', 'いちご'],
    ['わたしはおにぎり！', 'おにぎり'],
    ['たこ焼き', 'たこ焼き'],
    ['お寿司だよ', 'お寿司'],
    ['ハンバーグです。', 'ハンバーグ'],
  ])('%s → %s', (said, name) => expect(foodNameByRules(said)).toBe(name));
  it('never empty', () => {
    expect(foodNameByRules('だよ')).toBe('だよ');
    expect(foodNameByRules('  プリン  ')).toBe('プリン');
  });
});

describe('the step body', () => {
  it('words, a reference picture, or both', () => {
    expect(LookStepBody.parse({ who: 'bati', wish: ' 翼を生やして ' })).toEqual({ who: 'bati', wish: '翼を生やして' });
    expect(LookStepBody.parse({ who: 'self', image: { mime: 'image/jpeg', data: 'x'.repeat(200) } }).wish).toBe('');
    expect(() => LookStepBody.parse({ who: 'kimorin', wish: 'x' })).toThrow();
    // which part of the reference picture to use (client 2026-11-29), short
    expect(LookStepBody.parse({ who: 'self', image: { mime: 'image/jpeg', data: 'x'.repeat(200) }, part: ' この髪型 ' }).part).toBe('この髪型');
    expect(() => LookStepBody.parse({ who: 'self', part: 'x'.repeat(61) })).toThrow();
  });
});

describe('client 2026-12-11: the AC births switch (batiAcOn)', () => {
  it('off by default, on for everyone with BATI_LOOK=ac', () => {
    expect(batiAcOn({ tester: false }, undefined)).toBe(false);
    expect(batiAcOn({ tester: false }, 'classic')).toBe(false);
    expect(batiAcOn({ tester: false }, 'ac')).toBe(true);
  });
  it("a tester's own switch counts only for a tester", () => {
    expect(batiAcOn({ tester: true, flag: '1' }, 'classic')).toBe(true);
    expect(batiAcOn({ tester: true, flag: null }, 'classic')).toBe(false);
    expect(batiAcOn({ tester: false, flag: '1' }, 'classic')).toBe(false);
  });
  it('the key is shown in Me.story (sys.)', () => expect(BATI_AC_KEY.startsWith('sys.')).toBe(true));
});
