import { describe, expect, it } from 'vitest';
import { firstRadioSteps, halfRadioSteps, pcmToWav, radioGuide, storyRadioAt, storyRadioTarget } from './storyRadio';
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

describe('the story shows on the Moon DJ booth (client 2026-12-11)', () => {
  const s = { phase: 'ready' as const, aPlayed: false, bPlayed: false, mixed: false, padsDone: false };
  it('the first radio: ON AIR → left → right → stop, each pointing at its control', () => {
    const steps = firstRadioSteps(radioGuide(['まず、右上の、録音開始！', '左のディスクを、再生！', 'つぎ、右のディスクを、再生！', '最後に、録音停止！']));
    expect(steps.map((x) => x.id)).toEqual(['onair', 'playA', 'playB', 'stop']);
    expect(storyRadioAt(steps, s)).toBe(0);
    expect(storyRadioAt(steps, { ...s, phase: 'onair' })).toBe(1);
    expect(storyRadioAt(steps, { ...s, phase: 'onair', aPlayed: true })).toBe(2);
    expect(storyRadioAt(steps, { ...s, phase: 'onair', aPlayed: true, bPlayed: true })).toBe(3);
    expect(storyRadioAt(steps, { ...s, phase: 'saving', aPlayed: true, bPlayed: true })).toBeNull();
    expect(storyRadioTarget('playB')).toEqual({ ctl: 'play', deck: 1 });
    expect(storyRadioTarget('stop')).toEqual({ ctl: 'onair' });
  });
  it("the 中級 radio: ON AIR → left → つなぐ → pads → stop, the script's lines", () => {
    const steps = halfRadioSteps(['右上の、録音開始を押して。', '左を、再生。', '終わりが近づいたら……シンクを押して。', 'パッドも、好きな所で。', '最後に、録音停止。']);
    expect(steps.map((x) => x.id)).toEqual(['onair', 'playA', 'mix', 'pads', 'stop']);
    expect(steps[2].line).toBe('終わりが近づいたら……シンクを押して。');
    expect(storyRadioAt(steps, { ...s, phase: 'onair', aPlayed: true, bPlayed: true, mixed: true })).toBe(3);
    expect(storyRadioTarget('mix')).toEqual({ ctl: 'auto' });
  });
  it("{bati}'s read title becomes a WAV disc", () => {
    const wav = new Uint8Array(pcmToWav(new Float32Array([0, 0.5, -0.5]), 22050));
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe('RIFF');
    expect(wav.length).toBe(44 + 6);
  });
});
