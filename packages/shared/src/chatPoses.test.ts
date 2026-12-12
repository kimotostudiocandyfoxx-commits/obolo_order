import { describe, expect, it } from 'vitest';
import { CHAT_POSES_KEY, CHAT_STYLE_KEY, chatPoseMemberYen, chatPoseRecordOf, chatPoseRedo, chatPoseSetOf, chatPosesToMake, chatStyleStateOf } from './chatPoses';
import { MAKE_COST, chatStyleKind, chatStyleRepaintMana, isTenthMana, usageLineOf } from './manaPrice';

describe('chat poses', () => {
  it('reads the record and the set of a style for the look worn', () => {
    const r = chatPoseRecordOf({ [CHAT_POSES_KEY]: JSON.stringify({ of: 'L', poses: { 'divine-1': 'u1', 'manga-3': 'm3' } }) });
    expect(chatPoseSetOf(r, 'L', 'divine')).toEqual({ 1: 'u1' });
    expect(chatPoseSetOf(r, 'L', 'manga')).toEqual({ 3: 'm3' });
    expect(chatPoseSetOf(r, 'other', 'divine')).toEqual({});
    expect(chatPoseRecordOf({ [CHAT_POSES_KEY]: 'x' })).toBeNull();
  });
  it('paints only what was paid for on this look and is missing, within the tries, never a given-up one', () => {
    const r = { of: 'L', poses: { 'divine-1': 'u' }, tries: { 'divine-2': 2 }, failed: ['divine-3' as const], paid: ['divine' as const] };
    expect(chatPosesToMake(r, 'L', 'divine')).toEqual([]);
    expect(chatPosesToMake({ ...r, tries: {}, failed: [] }, 'L', 'divine')).toEqual(['divine-2', 'divine-3']);
    // a viewer never starts a painting: nothing paid on this look, nothing to paint
    expect(chatPosesToMake(r, 'L2', 'divine')).toEqual([]);
    expect(chatPosesToMake(null, 'L', 'manga')).toEqual([]);
    expect(chatPosesToMake(r, 'L', 'manga')).toEqual([]);
  });
  it('tells a free retry (paid on this look, a pose gave up) from a repaint at cost (a new look)', () => {
    const r = { of: 'L', poses: { 'divine-1': 'u', 'divine-2': 'v' }, failed: ['divine-3' as const], paid: ['divine' as const] };
    expect(chatPoseRedo(r, 'L', 'divine')).toBe('retry');
    expect(chatPoseRedo({ ...r, failed: [] }, 'L', 'divine')).toBe('none');
    expect(chatPoseRedo(r, 'L-new', 'divine')).toBe('repaint');
    expect(chatPoseRedo(r, 'L', 'manga')).toBe('repaint');
  });
  it('keeps the choice only for a style that was bought (アニメ is free)', () => {
    expect(chatStyleStateOf(null)).toEqual({ style: 'anime', owned: [] });
    expect(chatStyleStateOf({ [CHAT_STYLE_KEY]: JSON.stringify({ style: 'divine', owned: ['divine'] }) })).toEqual({ style: 'divine', owned: ['divine'] });
    expect(chatStyleStateOf({ [CHAT_STYLE_KEY]: JSON.stringify({ style: 'manga', owned: ['divine', 'x'] }) })).toEqual({ style: 'anime', owned: ['divine'] });
    expect(chatStyleStateOf({ [CHAT_STYLE_KEY]: '{' })).toEqual({ style: 'anime', owned: [] });
  });
  it('costs about ¥11 (divine) or ¥9 (manga) a person', () => {
    expect(chatPoseMemberYen('divine')).toBe(11.1);
    expect(chatPoseMemberYen('manga')).toBe(9.3);
  });
  it('is priced by the one rule: 神々しい about 12–13 mana, バトル漫画 about 10; a repaint at cost is cheaper', () => {
    expect(MAKE_COST[chatStyleKind('divine')]).toBeGreaterThanOrEqual(12);
    expect(MAKE_COST[chatStyleKind('divine')]).toBeLessThanOrEqual(13.5);
    expect(MAKE_COST[chatStyleKind('manga')]).toBeGreaterThanOrEqual(9.5);
    expect(MAKE_COST[chatStyleKind('manga')]).toBeLessThanOrEqual(11);
    for (const s of ['divine', 'manga'] as const) {
      expect(isTenthMana(MAKE_COST[chatStyleKind(s)])).toBe(true);
      expect(isTenthMana(chatStyleRepaintMana(s))).toBe(true);
      expect(chatStyleRepaintMana(s)).toBeLessThan(MAKE_COST[chatStyleKind(s)]);
    }
    expect(usageLineOf('chatStyleDivine')).toBe('usage:art');
  });
});
