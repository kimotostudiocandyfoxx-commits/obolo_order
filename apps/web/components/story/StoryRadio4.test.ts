import { describe, expect, it } from 'vitest';
import { radioGuide } from './StoryRadio4';
import { atelierReport } from '@/lib/onboarding/atelierReport';
import { DAY7_LIGHT } from '@/lib/onboarding/days7to10';
import type { Work } from '@/components/atelier/work';

describe('M-R497 (D07V-S003): the four-button radio', () => {
  it("picks {bati}'s four guide lines out of the step's lines", () => {
    const step = DAY7_LIGHT.find((s) => s.t === 'atelier' && s.kind === 'radio');
    expect(step?.t === 'atelier' && step.radio4).toBe(true);
    const g = radioGuide(step?.t === 'atelier' ? (step.lines ?? []).map((l) => l.text) : []);
    expect(g).toEqual({
      intro: '{name}の番組、ボタン4つで、できちゃうよ！',
      start: 'まず、右上の、録音開始！',
      left: '左のディスクを、再生！',
      right: 'つぎ、右のディスクを、再生！',
      stop: '最後に、録音停止！',
    });
  });
  it('the show says which left disc it played (colorin / readname) for D07V-S004', () => {
    const w = (radioVoice: 'colorin' | 'readname'): Work => ({ id: 'r', kind: 'radio', prompt: '', status: 'ready', ref: { radioVoice } }) as Work;
    expect(atelierReport('radio', [w('colorin')], () => undefined)).toEqual({ f_d07v_show: 'made', f_d07v_voice: 'colorin' });
    expect(atelierReport('radio', [w('readname')], () => undefined)).toEqual({ f_d07v_show: 'made', f_d07v_voice: 'readname' });
  });
  it('D07V-S004: readname is the plain close, colorin (and the voice of before) the voice close', () => {
    const b = DAY7_LIGHT.find((s) => s.t === 'branch' && s.key === 'f_d07v_voice');
    expect(b?.t === 'branch' && b.cases.readname).toBe('d7v-plain');
    expect(b?.t === 'branch' && b.cases.colorin).toBeUndefined();
    expect(b?.t === 'branch' && b.otherwise).toBe('d7v-voice');
  });
});
