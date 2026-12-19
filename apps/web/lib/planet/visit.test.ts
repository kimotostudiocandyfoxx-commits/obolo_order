import { describe, expect, it } from 'vitest';
import { LEGACY_VISIT, PLAZA_NAMES, canVisit, lockedNote, othersPlazaName, mockPlazaProvider as P, plazaFromSearch, plazaNameOf, plazaPushed } from './plazas';
import { PLANET_IDS } from './planets';
import { visitStart, visitStep } from './visit';
import { friendNameOf } from '@/lib/meadow/cutinWork';
import { CATEGORIES } from '@/lib/trip3d/categoryTrees';

describe('plaza provider (mock users)', () => {
  it('has 3-5 users, each with up to 8 distinct real oshi trees and a word, on every planet', () => {
    for (const planet of PLANET_IDS) {
      const list = P.list(planet);
      expect(list.length).toBeGreaterThanOrEqual(3);
      expect(list.length).toBeLessThanOrEqual(5);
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
  it('a friend figure maps to the user with the same name (who % 6), the 6th figure has none', () => {
    for (let who = 0; who < 12; who++) {
      const u = P.ofWho(who, 'jupiter');
      if (u) expect(u.displayName).toBe(friendNameOf(who));
      else expect(friendNameOf(who)).toBe('リク');
    }
  });
  it('Mercury users carry their own song words, other planets fall back to their Jupiter list', () => {
    expect(P.get('mio', 'mercury')!.oshiTrees[0].word).toBe('弾き語り');
    expect(P.get('yuki', 'mercury')!.oshiTrees).toEqual(P.get('yuki', 'jupiter')!.oshiTrees);
    expect(P.get('nobody', 'jupiter')).toBeNull();
  });
  it('plaza names: マイ + planet (R-PLANET-06)', () => {
    expect(plazaNameOf('jupiter')).toBe('マイジュピター');
    expect(plazaNameOf('mercury')).toBe('マイマーキュリー');
    // someone else's: ＜名前＞の＜惑星名＞, never マイ
    expect(othersPlazaName('ミオ', 'jupiter')).toBe('ミオのジュピター');
    expect(othersPlazaName('ミオ', 'mercury')).toBe('ミオのマーキュリー');
    expect(lockedNote(P.get('yuki', 'jupiter')!)).toBe('ユキのジュピターは ダチだけ');
    expect(Object.keys(PLAZA_NAMES).sort()).toEqual([...PLANET_IDS].sort());
  });
  it('?plaza= and the old ?visit= pick a plaza; unknown or me = own', () => {
    expect(plazaFromSearch('?plaza=haru')).toBe('haru');
    expect(plazaFromSearch('?visit=friend1')).toBe(LEGACY_VISIT.friend1);
    expect(plazaFromSearch('?plaza=zzz')).toBeNull();
    expect(plazaFromSearch('?plaza=me')).toBeNull();
    expect(plazaFromSearch('')).toBeNull();
  });
  it('pushed list keeps their words in order', () => {
    const p = plazaPushed(P.get('mio', 'jupiter')!);
    expect(p.map((x) => x.word)).toEqual(P.get('mio', 'jupiter')!.oshiTrees.map((o) => o.word));
  });
  it('ダチのみ: friends may visit, others may not; public: anyone', () => {
    expect(canVisit(P.get('mio', 'jupiter'))).toEqual({ ok: true });
    expect(canVisit(P.get('sora', 'jupiter'))).toEqual({ ok: true }); // friends-only but a ダチ
    expect(canVisit(P.get('yuki', 'jupiter'))).toEqual({ ok: false, reason: 'friends' });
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
  it('locked plaza: a calm note, no wipe, no keep forced', () => {
    const r = step(visitStart(), { t: 'tapMini', userId: 'yuki', card: 'settle' });
    expect(r.fx.wipe).toBeUndefined();
    expect(r.fx.note).toContain('ダチだけ');
    expect(r.s).toEqual({ at: null });
  });
  it('ignores taps while a wipe runs, home at home, unknown users, covered when idle', () => {
    const g = step(visitStart(), { t: 'tapMini', userId: 'mio', card: 'settle' }).s;
    expect(step(g, { t: 'tapMini', userId: 'haru', card: 'settle' }).s).toBe(g);
    expect(step(g, { t: 'home' }).s).toBe(g);
    expect(step(visitStart(), { t: 'home' }).fx).toEqual({});
    expect(step(visitStart(), { t: 'tapMini', userId: 'zzz', card: 'settle' }).fx).toEqual({});
    expect(step(visitStart(), { t: 'covered' }).fx).toEqual({});
  });
  it('from one plaza to another; the owner of the plaza you stand in is no flight', () => {
    let r = step(visitStart('mio'), { t: 'tapMini', userId: 'haru', card: 'settle' });
    expect(r.s.to).toBe('haru');
    r = step(visitStart('mio'), { t: 'tapMini', userId: 'mio', card: 'settle' });
    expect(r.fx).toEqual({ keep: true });
  });
});
