import { describe, expect, it } from 'vitest';
import { LEGACY_VISIT, PLAZA_NAMES, canVisit, friendsOnlyNote, othersPlazaName, mockPlazaProvider as P, plazaFromSearch, plazaNameOf, plazaPushed } from './plazas';
import { PLANET_IDS } from './planets';
import { visitStart, visitStep, warpDestination } from './visit';
import { friendNameOf } from '@/lib/meadow/cutinWork';
import { CATEGORIES } from '@/lib/trip3d/categoryTrees';

describe('plaza provider (mock users)', () => {
  it('has 6 named users, each with up to 8 distinct real oshi trees and a word, on every planet', () => {
    for (const planet of PLANET_IDS) {
      const list = P.list(planet);
      expect(list.length).toBeGreaterThanOrEqual(3);
      expect(list.length).toBe(6);
      for (const u of list) {
        expect(u.planetId).toBe(planet);
        expect(u.oshiTrees.length).toBeGreaterThan(0);
        expect(u.oshiTrees.length).toBeLessThanOrEqual(8);
        expect(new Set(u.oshiTrees.map((o) => o.categoryId)).size).toBe(u.oshiTrees.length);
        for (const o of u.oshiTrees) {
          expect(CATEGORIES.some((c) => c.id === o.categoryId)).toBe(true);
          expect(o.word.length).toBeGreaterThan(0);
        }
      }
    }
  });
  it('every friend figure maps to the user with the same name (who % 6): no figure without a plaza', () => {
    for (let who = 0; who < 12; who++) expect(P.ofWho(who, 'jupiter')!.displayName).toBe(friendNameOf(who));
  });
  it('EVERY user id has a plaza (generated, deterministic, public): no dead ends', () => {
    const a = P.get('u:ナギ', 'jupiter')!, b = P.get('u:ナギ', 'jupiter')!;
    expect(a).toEqual(b);
    expect(a.displayName).toBe('ナギ');
    expect(a.oshiTrees).toHaveLength(8);
    expect(new Set(a.oshiTrees.map((o) => o.categoryId)).size).toBe(8);
    expect(canVisit(a)).toEqual({ ok: true });
    expect(P.get('anything-else', 'mercury')!.planetId).toBe('mercury');
    expect(P.get('', 'jupiter')).toBeNull();
    expect(P.get('me', 'jupiter')).toBeNull();
  });
  it('Mercury users carry their own song words, other planets fall back to their Jupiter list', () => {
    expect(P.get('mio', 'mercury')!.oshiTrees[0].word).toBe('弾き語り');
    expect(P.get('yuki', 'mercury')!.oshiTrees).toEqual(P.get('yuki', 'jupiter')!.oshiTrees);
  });
  it('plaza names: マイ + planet (R-PLANET-06)', () => {
    expect(plazaNameOf('jupiter')).toBe('マイジュピター');
    expect(plazaNameOf('mercury')).toBe('マイマーキュリー');
    // someone else's: ＜名前＞の＜惑星名＞, never マイ
    expect(othersPlazaName('ミオ', 'jupiter')).toBe('ミオのジュピター');
    expect(othersPlazaName('ミオ', 'mercury')).toBe('ミオのマーキュリー');
    expect(friendsOnlyNote(P.get('yuki', 'jupiter')!)).toBe('ユキのジュピターは ダチだけ');
    expect(Object.keys(PLAZA_NAMES).sort()).toEqual([...PLANET_IDS].sort());
  });
  it('?plaza= and the old ?visit= pick a plaza; unknown or me = own', () => {
    expect(plazaFromSearch('?plaza=haru')).toBe('haru');
    expect(plazaFromSearch('?visit=friend1')).toBe(LEGACY_VISIT.friend1);
    expect(plazaFromSearch('?plaza=zzz')).toBe('zzz'); // any id: a generated plaza
    expect(plazaFromSearch('?plaza=me')).toBeNull();
    expect(plazaFromSearch('')).toBeNull();
  });
  it('pushed list keeps their words in order', () => {
    const p = plazaPushed(P.get('mio', 'jupiter')!);
    expect(p.map((x) => x.word)).toEqual(P.get('mio', 'jupiter')!.oshiTrees.map((o) => o.word));
  });
  it('ダチのみ: friends may visit, others may not; public: anyone', () => {
    expect(canVisit(P.get('mio', 'jupiter'))).toEqual({ ok: true });
    expect(canVisit(P.get('sola', 'jupiter'))).toEqual({ ok: true }); // friends-only but a ダチ
    expect(canVisit(P.get('yuki', 'jupiter'))).toEqual({ ok: false, reason: 'friendsOnly' });
    expect(canVisit(null)).toEqual({ ok: false, reason: 'none' });
  });
});

describe('visit state machine', () => {
  const step = (s: ReturnType<typeof visitStart>, e: Parameters<typeof visitStep>[1]) => visitStep(s, e, P, 'jupiter');
  it('tap mini -> wipe + keep -> covered -> at their plaza -> home -> covered -> own', () => {
    let r = step(visitStart(), { t: 'tapMini', userId: 'mio', card: 'settle' });
    expect(r.fx).toEqual({ wipe: true, keep: true });
    expect(r.s).toEqual({ at: null, to: 'mio' });
    r = step(r.s, { t: 'covered' });
    expect(r.s).toEqual({ at: 'mio' });
    expect(r.fx.arrive).toBe('mio');
    r = step(r.s, { t: 'home' });
    expect(r.fx.wipe).toBe(true);
    r = step(r.s, { t: 'covered' });
    expect(r.s).toEqual({ at: null });
    expect(r.fx.arrive).toBeNull();
  });
  it('a swiped (or already kept) work is not kept again', () => {
    expect(step(visitStart(), { t: 'tapMini', userId: 'haru', card: 'dismiss' }).fx).toEqual({ wipe: true, keep: false });
    expect(step(visitStart(), { t: 'tapMini', userId: 'haru', card: 'keep' }).fx.keep).toBe(false);
    expect(step(visitStart(), { t: 'tapMini', userId: 'haru', card: 'gone' }).fx.keep).toBe(false);
  });
  it('ダチのみ plaza: a calm note, no wipe, no keep forced', () => {
    const r = step(visitStart(), { t: 'tapMini', userId: 'yuki', card: 'settle' });
    expect(r.fx.wipe).toBeUndefined();
    expect(r.fx.note).toContain('ダチだけ');
    expect(r.s).toEqual({ at: null });
  });
  it('ignores taps while a wipe runs, home at home, empty ids, covered when idle', () => {
    const g = step(visitStart(), { t: 'tapMini', userId: 'mio', card: 'settle' }).s;
    expect(step(g, { t: 'tapMini', userId: 'haru', card: 'settle' }).s).toBe(g);
    expect(step(g, { t: 'home' }).s).toBe(g);
    expect(step(visitStart(), { t: 'home' }).fx).toEqual({});
    expect(step(visitStart(), { t: 'tapMini', userId: '', card: 'settle' }).fx).toEqual({});
    expect(step(visitStart(), { t: 'covered' }).fx).toEqual({});
  });
  it('from one plaza to another; the owner of the plaza you stand in is no flight', () => {
    let r = step(visitStart('mio'), { t: 'tapMini', userId: 'haru', card: 'settle' });
    expect(r.s.to).toBe('haru');
    r = step(visitStart('mio'), { t: 'tapMini', userId: 'mio', card: 'settle' });
    expect(r.fx).toEqual({ keep: true });
  });
  it('chain A -> B -> C -> back -> back -> home (plaza to plaza endlessly, back = one step, home = own)', () => {
    let s0 = visitStart();
    const hop = (e: Parameters<typeof visitStep>[1]) => {
      const r = step(s0, e);
      expect(r.fx.wipe).toBe(true);
      s0 = step(r.s, { t: 'covered' }).s;
      return s0.at;
    };
    expect(hop({ t: 'tapMini', userId: 'mio', card: 'settle' })).toBe('mio');
    expect(hop({ t: 'tapMini', userId: 'haru', card: 'gone' })).toBe('haru');
    expect(hop({ t: 'tapMini', userId: 'u:ナギ', card: 'settle' })).toBe('u:ナギ');
    expect(hop({ t: 'goto', userId: 'haru' })).toBe('haru');
    expect(hop({ t: 'goto', userId: 'mio' })).toBe('mio');
    expect(hop({ t: 'home' })).toBeNull();
    // forward again from home, and a goto to where you stand is nothing
    expect(hop({ t: 'goto', userId: 'mio' })).toBe('mio');
    expect(step(s0, { t: 'goto', userId: 'mio' }).fx).toEqual({});
    // a lock still holds on a goto
    expect(step(s0, { t: 'goto', userId: 'yuki' }).fx).toEqual({});
  });
  it('warp while visiting: the host\'s plaza on the chosen planet; at home: your own; a ダチのみ host: the note', () => {
    expect(warpDestination('mercury', P, 'mio')).toEqual({ plaza: 'mio', search: 'plaza=mio', banner: 'ミオのマーキュリー' });
    expect(warpDestination('mercury', P, null)).toEqual({ plaza: null, search: '', banner: 'マイマーキュリー' });
    expect(warpDestination('jupiter', P, 'yuki')).toEqual({ note: 'ユキのジュピターは ダチだけ' });
    expect(warpDestination('mercury', P, 'u:ナギ')).toMatchObject({ plaza: 'u:ナギ', banner: 'ナギのマーキュリー' });
  });
});
