import { describe, expect, it } from 'vitest';
import { CHAT_STYLE_DEFAULT, CHAT_STYLES, castPoseUrl, lineLevel, memberStyleYen, parseChatStyle, styleMoodPlate, stylePoseKey } from './chatStyle';

describe('chat style (client 2026-12-13)', () => {
  it('reads only the three styles; anything else is the current chat', () => {
    expect(parseChatStyle('divine')).toBe('divine');
    expect(parseChatStyle('manga')).toBe('manga');
    expect(parseChatStyle('battle')).toBe(CHAT_STYLE_DEFAULT);
    expect(parseChatStyle(null)).toBe('anime');
  });
  it('paints three poses a member for divine / manga, none for the current chat', () => {
    expect(memberStyleYen('divine')).toBeCloseTo(11.1);
    expect(memberStyleYen('manga')).toBeCloseTo(9.3);
    expect(memberStyleYen('anime')).toBe(0);
    expect(stylePoseKey('manga', 'u1', 3)).toBe('chat-pose/manga/u1/l3.webp');
    expect(stylePoseKey('anime', 'u1', 1)).toBeNull();
  });
  it('lists アニメ first (the default), then 神々しい, then バトル漫画', () => {
    expect(CHAT_STYLES).toEqual(['anime', 'divine', 'manga']);
    expect(CHAT_STYLE_DEFAULT).toBe('anime');
  });
  it('the story cast have their poses in the app; the mood plates are the six moods', () => {
    expect(castPoseUrl('divine', 'kimorin', 2)).toBe('/talk/style/divine/kimorin-l2.webp');
    expect(castPoseUrl('anime', 'kimorin', 2)).toBeNull();
    expect(castPoseUrl('manga', 'someone', 1)).toBeNull();
    expect(styleMoodPlate('love', true)).toBe('/talk/style/mood/bg-love-b.webp');
    expect(styleMoodPlate('rain', false)).toBeNull();
  });
  it('a line strikes its pose by the chat\'s own escalation', () => {
    expect(lineLevel('うん', null)).toBe(1);
    expect(lineLevel('まじで！', null)).toBe(2);
    expect(lineLevel('ふふ', { mood: 'laugh' })).toBe(2);
    expect(lineLevel('最高', { peak: true })).toBe(2);
    expect(lineLevel('最高', { peak: true, stinger: true })).toBe(3);
  });
});
