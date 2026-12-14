import { describe, expect, it } from 'vitest';
import { lookBackOf } from './lock';

// client 2026-12-14: the start look (KIMORIN's hood) has its own back, painted once and recoloured per hood colour
type Row = Parameters<typeof lookBackOf>[0];
const row = (avatarUrl: string | null, j: Record<string, string>) => ({ avatarUrl, onboardingJson: j }) as unknown as Row;
const wear = (stand: string, accent = 'violet', body = 'kh') => JSON.stringify({ photo: 'h', set: 'pretty', heads: {}, made: { [body]: '/m/a.png' }, wear: { body, accent, face: null, stand, fly: null } });

describe('lookBackOf', () => {
  it('the start look: its painted back in the hood colour worn, with nothing painted for the member', () => {
    expect(lookBackOf(row('/m/worn.png', { 'look.p7': wear('/m/worn.png') }))).toBe('/look/p7/back/kh/violet.webp');
  });
  it('wins over a back painted for an earlier start look of the same picture', () => {
    expect(lookBackOf(row('/m/worn.png', { 'look.p7': wear('/m/worn.png', 'teal'), 'look.back': '/m/back.png', 'look.back.of': '/m/worn.png' }))).toBe('/look/p7/back/kh/teal.webp');
  });
  it('another look worn now: its own painted back as before, or none', () => {
    expect(lookBackOf(row('/m/other.png', { 'look.p7': wear('/m/worn.png'), 'look.back': '/m/back.png', 'look.back.of': '/m/other.png' }))).toBe('/m/back.png');
    expect(lookBackOf(row('/m/other.png', { 'look.p7': wear('/m/worn.png') }))).toBeNull();
    expect(lookBackOf(row('/m/worn.png', { 'look.p7': wear('/m/worn.png', 'teal', 'c09-f') }))).toBeNull();
  });
});
