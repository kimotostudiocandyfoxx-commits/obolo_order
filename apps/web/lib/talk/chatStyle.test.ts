import { describe, expect, it } from 'vitest';
import { CHAT_STYLE_DEFAULT, memberStyleYen, parseChatStyle, stylePoseKey } from './chatStyle';

describe('chat style (client 2026-12-13)', () => {
  it('reads only the three styles; anything else is the current chat', () => {
    expect(parseChatStyle('divine')).toBe('divine');
    expect(parseChatStyle('manga')).toBe('manga');
    expect(parseChatStyle('battle')).toBe(CHAT_STYLE_DEFAULT);
    expect(parseChatStyle(null)).toBe('anime');
  });
  it('paints three poses a member for divine / manga, none for the current chat', () => {
    expect(memberStyleYen('divine')).toBeCloseTo(11.1);
    expect(memberStyleYen('manga')).toBeCloseTo(11.1);
    expect(memberStyleYen('anime')).toBe(0);
    expect(stylePoseKey('manga', 'u1', 3)).toBe('chat-pose/manga/u1/l3.webp');
    expect(stylePoseKey('anime', 'u1', 1)).toBeNull();
  });
});
