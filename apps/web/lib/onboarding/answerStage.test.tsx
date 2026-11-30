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
    expect(answerStage({ step: { t: 'choice', voice: true }, look: LOOK, lookMade: true })).toBe('answer-moon');
    // client playtest 2026-11-30: the favourite food is said over the member's own egg, not on the Moon
    expect(answerStage({ step: { t: 'egg' }, look: LOOK, lookMade: true })).toBeNull();
    // before the look exists (day 1's answers, day 2 until it is made): the stage as it is
    expect(answerStage({ step: { t: 'choice', voice: true }, look: undefined, lookMade: false })).toBeNull();
    expect(answerStage({ step: { t: 'egg' }, look: LOOK, lookMade: false })).toBeNull();
    // typed names and tapped choices are not voice answers
    for (const t of ['name', 'neoname', 'batiname']) expect(answerStage({ step: { t }, look: LOOK, lookMade: true })).toBeNull();
    expect(answerStage({ step: { t: 'choice' }, look: LOOK, lookMade: true })).toBeNull();
  });

  it('day 2: the favourite food is said over the egg the member chose (client playtest 2026-11-30), never on the Moon', () => {
    const steps: Step[] = DAY2;
    const egg = steps.findIndex((s) => s.t === 'egg');
    const look = steps.findIndex((s) => s.t === 'look' || s.t === 'pick4');
    expect(egg).toBeGreaterThan(look);
    const on = (k: number) => answerStage({ step: steps[k], look: LOOK, lookMade: k > look });
    expect([egg - 1, egg, egg + 1].map(on)).toEqual([null, null, null]);
    // the egg they chose (moon / sun, the gem before it) is the still on screen while they answer
    const stills = steps.slice(egg - 10, egg).filter((s): s is Extract<Step, { t: 'still' }> => s.t === 'still').map((s) => s.image);
    expect(stills).toEqual(expect.arrayContaining(['s/egg-bowl-gem-sun', 's/egg-bowl-gem-moon']));
    expect(steps.some((s) => s.t === 'still' && (s as Extract<Step, { t: 'still' }>).shot === 'answer-moon')).toBe(false);
  });

  it('the previous picture comes back exactly once the answer is sent: the Moon is laid over the stage, never put in its place', () => {
    // a voice choice once the look exists (days 3 on): the Moon only while it is on screen
    const steps: Step[] = [{ t: 'say', who: 'OBOLON', text: 'どうだ？' }, { t: 'choice', key: 'x', voice: true, options: [{ label: 'はい' }] }, { t: 'say', who: 'OBOLON', text: 'そうか。' }];
    const on = (k: number) => answerStage({ step: steps[k], look: LOOK, lookMade: true });
    // the answer is decided by the step on screen alone: back and forth gives the same picture each time
    expect([0, 1, 2, 1].map(on)).toEqual([null, 'answer-moon', null, 'answer-moon']);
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
