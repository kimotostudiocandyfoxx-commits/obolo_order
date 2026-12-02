import { describe, expect, it } from 'vitest';
import { peopleOf } from '../planetTemplate/people';
import { storyHome } from '../planetTemplate/storyCast';
import { DAY3_LIGHT } from './day3';
import type { Step } from './script';
import { homeStageAt, layerAt } from './storyLayers';

describe('M-R395: screens up behind the lines', () => {
  const steps: Step[] = [
    { t: 'black', fade: 0.8 },
    { t: 'homestage', stage: 'empty' },
    { t: 'say', who: 'たこ焼きブラザー', text: 'a' },
    { t: 'homestage', stage: 'pop', pops: 6 },
    { t: 'say', who: 'たこ焼きシスター', text: 'b' },
    { t: 'black', fade: 1 },
    { t: 'chatroom' },
    { t: 'say', who: 'バティ', text: 'c' },
    { t: 'still', image: 's/moon-surface' },
  ];
  it('the Saturn home: up from its first stage until another picture (a fading black keeps it under the fade)', () => {
    expect(homeStageAt(steps, 0)).toBeNull();
    expect(homeStageAt(steps, 1)).toEqual({ from: 1, stage: 'empty', waiting: false, pops: undefined });
    expect(homeStageAt(steps, 2)).toEqual({ from: 1, stage: 'empty', waiting: false, pops: undefined });
    expect(homeStageAt(steps, 3)).toEqual({ from: 1, stage: 'pop', waiting: true, pops: 6 });
    expect(homeStageAt(steps, 4)).toMatchObject({ from: 1, stage: 'pop', waiting: false });
    expect(homeStageAt(steps, 5)).toMatchObject({ from: 1, stage: 'pop', waiting: false });
    expect(homeStageAt(steps, 6)).toBeNull();
  });
  it("{bati}'s chat: from its step until the next still", () => {
    expect(layerAt(steps, 5, 'chatroom')).toBeNull();
    expect(layerAt(steps, 6, 'chatroom')).toEqual({ from: 6, at: 6 });
    expect(layerAt(steps, 7, 'chatroom')).toEqual({ from: 6, at: 6 });
    expect(layerAt(steps, 8, 'chatroom')).toBeNull();
  });
  it('day 3: the home is up through the whole of D04-S003 and gone by D04-S004; the chat is up through the making', () => {
    const s3 = DAY3_LIGHT.findIndex((s) => s.t === 'scene' && s.id === 'D04-S003');
    const s4 = DAY3_LIGHT.findIndex((s) => s.t === 'scene' && s.id === 'D04-S004');
    const first = DAY3_LIGHT.findIndex((s) => s.t === 'homestage');
    for (let k = first; k < s4; k++) if (DAY3_LIGHT[k].t === 'say') expect(homeStageAt(DAY3_LIGHT, k), String(k)).not.toBeNull();
    expect(first).toBeGreaterThan(s3);
    expect(homeStageAt(DAY3_LIGHT, s4)).toBeNull();
    const bowl = DAY3_LIGHT.findIndex((s) => s.t === 'bowl');
    expect(layerAt(DAY3_LIGHT, bowl, 'chatroom')).not.toBeNull();
  });
  it('the first Saturn home: no kororin at first, then the nine oshi (the seven Sushimon and the takoyaki siblings)', () => {
    expect(storyHome('saturn', 'takoyaki', { neo: 'ミナト', firstHome: 'empty' }).around).toEqual([]);
    const names = peopleOf(storyHome('saturn', 'takoyaki', { neo: 'ミナト', firstHome: 'oshi' })).map((p) => p.name);
    expect(names).toHaveLength(9);
    expect(names).toEqual(expect.arrayContaining(['サーぽん', 'ガリみ♡', 'えびすけ', 'ウニまる', 'いかチョロ', 'しゃりお', 'かにぶぅ', 'たこ焼きブラザー', 'たこ焼きシスター']));
  });
});
