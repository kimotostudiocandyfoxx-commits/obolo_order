import { planMiniVoice } from '@obolo/shared';
import { describe, expect, it } from 'vitest';
import { MINI_RATE, renderMiniVoice } from './miniVoice';
import { medianF0, miniAnimalOfLook, miniSpecOf } from './miniVoicePrefs';

const spec = { animal: 'neko', pitch: 'mid', seed: 7 } as const;

describe('mini voice on the phone', () => {
  it('renders the plan into a sound of its length, peak 0.8, the same each time', () => {
    const plan = planMiniVoice('なるほどね、じゃあ明日いこう！', spec);
    const a = renderMiniVoice(plan, MINI_RATE, 7);
    expect(a.length).toBeGreaterThan(plan.dur * MINI_RATE);
    let peak = 0;
    for (const x of a) peak = Math.max(peak, Math.abs(x));
    expect(peak).toBeCloseTo(0.8, 2);
    expect(renderMiniVoice(plan, MINI_RATE, 7)).toEqual(a);
    expect(Number.isFinite(a.reduce((s, x) => s + x, 0))).toBe(true);
  });
  it('nothing to say: silence', () => {
    expect(renderMiniVoice(planMiniVoice('🌙', spec)).length).toBe(0);
  });
  it('the measured pitch of a voice (a 200 Hz tone with a little noise)', () => {
    const sr = 16000;
    const x = new Float32Array(sr);
    for (let i = 0; i < x.length; i++) x[i] = 0.3 * Math.sin((2 * Math.PI * 200 * i) / sr) + 0.1 * Math.sin((2 * Math.PI * 400 * i) / sr) + (Math.random() - 0.5) * 0.02;
    expect(medianF0(x, sr)).toBeGreaterThan(190);
    expect(medianF0(x, sr)).toBeLessThan(210);
    expect(medianF0(new Float32Array(sr), sr)).toBeNull();
  });
  it('your spec: what you chose, else your profile animal, the step from your voice; the seed is you', () => {
    expect(miniSpecOf('u1', { animal: 'kuma', pitch: 'high' }).animal).toBe('kuma');
    expect(miniSpecOf('u1', {}, 'rabbit').animal).toBe('usagi');
    expect(miniSpecOf('u1', { measuredHz: 120 }).pitch).toBe('low');
    expect(miniSpecOf('u1', {}).seed).toBe(miniSpecOf('u1', {}).seed);
    expect(miniAnimalOfLook('squirrel')).toBe('risu');
  });
});
