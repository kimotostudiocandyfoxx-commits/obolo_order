import { describe, expect, it } from 'vitest';
import { chatDirections, type ChatLine } from './chatCamera';

const L = (id: string, who: string, text: string, at = 0, kind: ChatLine['kind'] = 'text'): ChatLine => ({ id, who, text, kind, at });

describe('the talk camera by 演出 (client 2026-12-08)', () => {
  const lines = [L('1', 'them', 'ねえ聞いて'), L('2', 'me', 'なに？'), L('3', 'them', 'あのね'), L('4', 'them', 'それでさ')];
  it('ひかえめ: none (side by side)', () => {
    expect(chatDirections(lines, { level: 'calm', backs: new Set(['me']) }).size).toBe(0);
  });
  it('shot / reverse-shot: over your shoulder when they speak, a cut when the speaker changes', () => {
    const d = chatDirections(lines, { level: 'normal', backs: new Set(['me']) });
    expect(d.get('1')).toMatchObject({ shot: 'ots', on: 'me', cut: true });
    // they have no back view: a close-up on you
    expect(d.get('2')).toMatchObject({ shot: 'mcu', cut: true });
    expect(d.get('3')).toMatchObject({ shot: 'ots', cut: true });
    expect(d.get('4')).toMatchObject({ cut: false });
  });
  it('a shared moment is a two-shot; a shout at つよめ the punch', () => {
    const d = chatDirections([L('1', 'them', 'おめでとう！'), L('2', 'me', 'まじで！！'), L('3', 'them', '', 0, 'work')], { level: 'strong', backs: new Set() });
    expect(d.get('1')?.shot).toBe('two');
    expect(d.get('2')?.shot).toBe('punch');
    expect(d.get('3')?.shot).toBe('two');
  });
  it('a group: the spotlight on the speaker, wide when several speak at once', () => {
    const d = chatDirections([L('1', 'a', 'やあ', 0), L('2', 'b', 'こんばんは', 3000), L('3', 'c', 'おーい', 5000), L('4', 'a', 'あとで', 60000)], { level: 'normal', backs: new Set(), group: true });
    expect(d.get('1')?.shot).toBe('mcu');
    expect(d.get('3')?.shot).toBe('wide');
    expect(d.get('4')?.shot).toBe('mcu');
  });
});
