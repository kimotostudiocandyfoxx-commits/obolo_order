import { existsSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ShotView } from '@/components/story/Shot';
import { answerStage, isVoiceAnswer } from './answerStage';
import { DAY2 } from './day2';
import { ANSWER_MOON, ANSWER_MOON_PLATE, ME_LAYER, SHOTS } from './shots';
import type { Step } from './script';

const LOOK = '/talk/user/stand.webp';

describe('answering on the Moon (client playtest 2026-11-29)', () => {
  it('only a voice answer after the look exists is given on the Moon', () => {
    expect(answerStage({ step: { t: 'egg' }, look: LOOK, lookMade: true })).toBe('answer-moon');
    expect(answerStage({ step: { t: 'choice', voice: true }, look: LOOK, lookMade: true })).toBe('answer-moon');
    // before the look exists (day 1's answers, day 2 until it is made): the stage as it is
    expect(answerStage({ step: { t: 'choice', voice: true }, look: undefined, lookMade: false })).toBeNull();
    expect(answerStage({ step: { t: 'egg' }, look: LOOK, lookMade: false })).toBeNull();
    // typed names and tapped choices are not voice answers
    for (const t of ['name', 'neoname', 'batiname']) expect(answerStage({ step: { t }, look: LOOK, lookMade: true })).toBeNull();
    expect(answerStage({ step: { t: 'choice' }, look: LOOK, lookMade: true })).toBeNull();
  });

  it('the previous picture comes back exactly once the answer is sent: the Moon is laid over the stage, never put in its place', () => {
    // day 2: OBOLON on the stage asks for the food, the food is said, OBOLON answers
    const steps: Step[] = DAY2;
    const egg = steps.findIndex((s) => s.t === 'egg');
    const look = steps.findIndex((s) => s.t === 'look' || s.t === 'pick4');
    expect(egg).toBeGreaterThan(look);
    const on = (k: number) => answerStage({ step: steps[k], look: LOOK, lookMade: k > look });
    expect(on(egg - 1)).toBeNull();
    expect(on(egg)).toBe('answer-moon');
    // the step after the answer: no Moon; and the Moon is not a step of the story, so the stage under it (its still, its
    // motion, OBOLON standing) was never changed by it and is what shows again
    expect(on(egg + 1)).toBeNull();
    expect(steps.some((s) => s.t === 'still' && (s as Extract<Step, { t: 'still' }>).shot === 'answer-moon')).toBe(false);
    // the answer is decided by the step on screen alone: back and forth gives the same picture each time
    expect([egg - 1, egg, egg + 1, egg].map(on)).toEqual([null, 'answer-moon', null, 'answer-moon']);
  });

  it("the Moon shot is a painted shot like the others, with the member's own look standing in it", () => {
    expect(SHOTS['answer-moon']).toBe(ANSWER_MOON);
    expect(existsSync(`public/onboarding/${ANSWER_MOON_PLATE}.jpg`)).toBe(true);
    const me = ANSWER_MOON.layers?.find((l) => l.src === ME_LAYER);
    expect(me).toBeDefined();
    // feet on the floor with a faint reflection, the moonlight's key and rim
    expect(me).toMatchObject({ reflect: true });
    expect(me?.key).toBeTruthy();
    expect(me?.rim).toBeTruthy();
    // a slow push in with a drift; stars and dust; a cool grade
    expect(ANSWER_MOON.to.s).toBeGreaterThan(ANSWER_MOON.from.s);
    expect(ANSWER_MOON.dur).toBeGreaterThanOrEqual(12);
    expect(ANSWER_MOON.fx?.map((f) => f.k).sort()).toEqual(['dust', 'stars']);
    expect(ANSWER_MOON.grade?.bg).toMatch(/gradient/);
    expect(isVoiceAnswer({ t: 'egg' })).toBe(true);
  });

  it("a '@me' layer shows the member's look (and is left out when there is none)", () => {
    const html = renderToStaticMarkup(<ShotView src="/onboarding/s/moon-bowl.jpg" spec={ANSWER_MOON} reduced resolve={(n) => (n === ME_LAYER ? LOOK : null)} />);
    expect(html).toContain(LOOK);
    expect(html).not.toContain('/@me.webp');
    const none = renderToStaticMarkup(<ShotView src="/onboarding/s/moon-bowl.jpg" spec={ANSWER_MOON} reduced />);
    expect(none).not.toContain(LOOK);
    // (no picture for it: not a broken /onboarding/@me.webp)
    expect(none).not.toMatch(/src="[^"]*@me/);
  });
});
