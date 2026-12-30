import { describe, expect, it } from 'vitest';
import { PLACE_TTL_MS, initialExplore, type ExploreState } from './flow';
import { courseRefOf, loadPlace, placeFromState, restoreState, savePlace } from './placeStore';
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };
const now = 1_800_000_000_000;
describe('explore place saving', () => {
  it('a course and the sky are remembered and restored; home and cutscenes are not', () => {
    const course: ExploreState = { ...initialExplore(), mode: 'COURSE', course: { kind: 'genre', genre: 'fan', variant: 1, id: 'fan:1@-2,3' } }; const s = mem(); savePlace(s, placeFromState(course, now));
    const back = restoreState(loadPlace(s, now + 1000)); expect(back?.mode).toBe('COURSE'); expect(back?.course).toEqual({ kind: 'genre', genre: 'fan', variant: 1, id: 'fan:1@-2,3' });
    const sky: ExploreState = { ...initialExplore(), mode: 'SKY', skyAt: 'game:0@4,4' }; savePlace(s, placeFromState(sky, now)); expect(restoreState(loadPlace(s, now))).toMatchObject({ mode: 'SKY', skyAt: 'game:0@4,4' });
    for (const m of ['HOME', 'TAKEOFF', 'DESCEND', 'LAND_HOME'] as const) expect(placeFromState({ ...initialExplore(), mode: m }, now)).toBeNull(); savePlace(s, null); expect(loadPlace(s, now)).toBeNull();
  });
  it('expires after 30 minutes, rejects junk and ぐち / odd ids, survives a broken store', () => {
    const s = mem(); savePlace(s, { mode: 'sky', at: null, x: 0, z: 0, savedAt: now }); expect(loadPlace(s, now + PLACE_TTL_MS + 1)).toBeNull(); s.setItem('obolo.saturn.place', '{nope'); expect(loadPlace(s, now)).toBeNull();
    expect(courseRefOf('vent:0@1,1')).toBeNull(); expect(courseRefOf('host:')).toBeNull(); expect(courseRefOf('x'.repeat(5))).toBeNull(); expect(courseRefOf('host:u-1')).toEqual({ kind: 'host', host: 'u-1', id: 'host:u-1' }); expect(restoreState(null)).toBeNull();
    expect(loadPlace(null, now)).toBeNull(); expect(() => savePlace(undefined, null)).not.toThrow();
  });
});
