import { describe, expect, it } from 'vitest';
import { roomLabel, roomsToShow, ROOM_PLANETS } from './rooms';

describe('profile rooms (M-R412 追記2・3)', () => {
  it('in the trip order: Mercury, Mars, Venus, Pluto, Neptune — then Jupiter and Uranus (client 2026-12-06)', () => {
    expect([...ROOM_PLANETS]).toEqual(['mercury', 'mars', 'venus', 'pluto', 'neptune', 'jupiter', 'uranus']);
  });
  it('own rooms are マイ…, others are name + room', () => {
    expect(roomLabel('mercury', 'MISAKO⭐︎', true)).toBe('マイアイランド');
    expect(roomLabel('mars', 'MISAKO⭐︎', true)).toBe('マイシアター');
    expect(roomLabel('venus', 'x', true)).toBe('マイラジオ局');
    expect(roomLabel('pluto', 'x', true)).toBe('マイ図書館');
    expect(roomLabel('neptune', 'x', true)).toBe('マイゲームセンター');
    expect(roomLabel('jupiter', 'x', true)).toBe('マイアトリエ');
    expect(roomLabel('uranus', 'x', true)).toBe('マイショップ');
    expect(roomLabel('uranus', 'ガリみ♡', false)).toBe('ガリみ♡のショップ');
    expect(roomLabel('mars', 'MISAKO⭐︎', false)).toBe('MISAKO⭐︎のシアター');
    expect(roomLabel('mercury', 'ガリみ♡', false)).toBe('ガリみ♡のアイランド');
  });
  it('a room shows only once there is a work of its kind, still in the trip order', () => {
    expect(roomsToShow({ neptune: 1, mercury: 2, mars: 0 })).toEqual(['mercury', 'neptune']);
    expect(roomsToShow({})).toEqual([]);
  });
});
