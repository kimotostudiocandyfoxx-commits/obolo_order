import { describe, expect, it } from 'vitest';
import { backBlur, carryMood, cineTierFor, rimFilter, toneOf, dofBlur, flareFor, gradeFor, nextCineTier, particleSpread, particlesFor, raysFor } from './cine';

describe('the film tier (client 2026-12-09)', () => {
  it('a capable phone gets everything', () => {
    const t = cineTierFor({ lite: false, fxTier: 0, level: 'strong' });
    expect(t).toMatchObject({ level: 0, dof: true, bloom: true, grain: true, rays: true, flare: true });
    expect(t.particles).toBeGreaterThan(0);
  });
  it('DOF, bloom and grain go first; rays and the flare after', () => {
    const t1 = cineTierFor({ lite: false, fxTier: 1, level: 'strong' });
    expect(t1).toMatchObject({ level: 1, dof: false, bloom: false, grain: false, rays: true, flare: true });
    const t2 = cineTierFor({ lite: true, level: 'strong' });
    expect(t2).toMatchObject({ level: 2, rays: false, flare: false, particles: 0 });
  });
  it('reduced motion or ひかえめ keep the grade only', () => {
    expect(cineTierFor({ lite: false, reduced: true, level: 'strong' })).toMatchObject({ level: 3, grain: false, rays: false, particles: 0, gradeMotion: false });
    expect(cineTierFor({ lite: false, level: 'calm' }).level).toBe(3);
  });
  it('steps down at once on a slow window, back up after three smooth ones, never below the floor', () => {
    let s = { fxTier: 0, ups: 0, floor: 0 };
    s = nextCineTier(s, 38);
    expect(s.fxTier).toBe(1);
    s = nextCineTier(s, 60);
    s = nextCineTier(s, 60);
    expect(s.fxTier).toBe(1);
    s = nextCineTier(s, 60);
    expect(s.fxTier).toBe(0);
    expect(nextCineTier({ fxTier: 1, ups: 2, floor: 1 }, 60).fxTier).toBe(1);
    expect(nextCineTier({ fxTier: 3, ups: 0, floor: 0 }, 20).fxTier).toBe(3);
  });
});

describe('the grade of a cut', () => {
  it('the mood leads: a laugh is warm whatever the family, a shock is cold', () => {
    expect(gradeFor({ family: 'blue', mood: 'laugh', level: 'strong' }).id).toBe('pop');
    expect(gradeFor({ family: 'bright', mood: 'shock', level: 'strong' }).id).toBe('shock');
    expect(gradeFor({ family: 'bright', mood: 'joy', level: 'strong' }).id).toBe('golden');
  });
  it('the family next: blue → teal, tender → magenta haze, mystic → arcane', () => {
    expect(gradeFor({ family: 'blue', mood: 'calm', level: 'strong' }).id).toBe('teal');
    expect(gradeFor({ family: 'tender', mood: 'calm', level: 'strong' }).id).toBe('haze');
    expect(gradeFor({ family: 'mystic', mood: null, level: 'strong' }).id).toBe('arcane');
  });
  it('nothing to say → the Moon’s own, faint', () => {
    const g = gradeFor({ family: 'chill', mood: 'calm', level: 'strong' });
    expect(g.id).toBe('moon');
    expect(g.strength).toBeLessThan(0.6);
  });
  it('the dial scales it (ひかえめ subtle)', () => {
    const s = gradeFor({ family: 'bright', level: 'strong' }).strength;
    const c = gradeFor({ family: 'bright', level: 'calm' }).strength;
    expect(c).toBeLessThan(s / 2);
  });
});

describe('light and lens', () => {
  it('rays on warm / tender / arcane cuts and peaks at つよめ, never at ひかえめ or on teal', () => {
    expect(raysFor({ grade: 'golden', peak: false, level: 'normal' })).toBe(true);
    expect(raysFor({ grade: 'shock', peak: true, level: 'strong' })).toBe(true);
    expect(raysFor({ grade: 'teal', peak: true, level: 'strong' })).toBe(false);
    expect(raysFor({ grade: 'golden', peak: true, level: 'calm' })).toBe(false);
  });
  it('a glint only on peaks at つよめ, never on sad or tender lines', () => {
    expect(flareFor({ peak: true, grade: 'golden', level: 'strong' })).toBe(true);
    expect(flareFor({ peak: true, grade: 'haze', level: 'strong' })).toBe(false);
    expect(flareFor({ peak: false, grade: 'golden', level: 'strong' })).toBe(false);
  });
  it('the background softens with the push, capped', () => {
    expect(dofBlur(1)).toBe(0);
    expect(dofBlur(1.2)).toBeGreaterThan(dofBlur(1.05));
    expect(dofBlur(1.1, 'punch')).toBeGreaterThan(dofBlur(1.1));
    expect(dofBlur(3, 'punch')).toBeLessThanOrEqual(3.2);
  });
  it('particles by grade, spread stable per seed', () => {
    expect(particlesFor('teal').kind).toBe('drop');
    expect(particlesFor('haze').kind).toBe('petal');
    expect(particleSpread(5, 42)).toEqual(particleSpread(5, 42));
    expect(particleSpread(5, 42)).not.toEqual(particleSpread(5, 43));
    for (const p of particleSpread(20, 7)) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(100);
      expect(p.dy).toBeLessThan(0);
    }
  });
});

describe('the mood carries over a plain answer', () => {
  it('a neutral reply keeps the last mood once, then lets it go', () => {
    const joy = carryMood(null, { family: 'bright', mood: 'joy' });
    expect(joy).toEqual({ family: 'bright', mood: 'joy', tone: null, carried: 0 });
    const answer = carryMood(joy, { family: 'plain', mood: 'calm' });
    expect(answer).toMatchObject({ mood: 'joy', carried: 1 });
    const second = carryMood(answer, { family: 'plain', mood: 'calm' });
    expect(second).toMatchObject({ mood: 'joy', carried: 2 });
    expect(carryMood(second, { family: 'plain', mood: 'calm' })).toMatchObject({ mood: 'calm', carried: 0 });
  });
  it('a whisper does not wash a warm scene teal; a sad word does', () => {
    const joy = carryMood(null, { family: 'bright', mood: 'joy' });
    expect(carryMood(joy, { family: 'blue', mood: 'calm', tone: null })).toMatchObject({ mood: 'joy', carried: 1 });
    expect(carryMood(joy, { family: 'blue', mood: 'calm', tone: 'sad' })).toMatchObject({ family: 'blue', carried: 0 });
  });
  it('love and loneliness read from the words', () => {
    expect(toneOf('すきな人ができたかも…')).toBe('love');
    expect(toneOf('今日はちょっとさみしいな…')).toBe('sad');
    expect(toneOf('やった！！合格したよ！！')).toBeNull();
    expect(gradeFor({ mood: 'calm', tone: 'love', level: 'normal' }).id).toBe('haze');
    expect(gradeFor({ mood: 'calm', tone: 'sad', level: 'normal' }).id).toBe('teal');
    // the chat mood still comes first: a laugh about a crush is warm
    expect(gradeFor({ mood: 'laugh', tone: 'love', level: 'normal' }).id).toBe('pop');
  });
  it('the rim light sits away from the camera and takes the grade', () => {
    const g = { id: 'golden', lift: 'rgba(255,214,150,.30)' };
    expect(rimFilter({ x: 0.2, aim: 0.6, grade: g, strength: 0.6 })).toMatch(/^drop-shadow\(-1\.5px/);
    expect(rimFilter({ x: 0.8, aim: 0.4, grade: g, strength: 0.6 })).toMatch(/^drop-shadow\(1\.5px/);
    expect(rimFilter({ x: 0.5, aim: 0.5, grade: g, strength: 0.6 })).toContain('255,214,150');
    expect(rimFilter({ x: 0.5, aim: 0.5, grade: { id: 'moon', lift: 'rgba(1,2,3,.1)' }, strength: 0.3 })).toContain('200,214,255');
  });
  it('the foreground back softens with the push', () => {
    expect(backBlur(1)).toBe(4.5);
    expect(backBlur(1.3)).toBeGreaterThan(backBlur(1.1));
    expect(backBlur(3)).toBe(7.5);
  });
  it('a new mood always wins', () => {
    expect(carryMood({ family: 'bright', mood: 'joy' }, { family: 'tender', mood: 'calm' })).toMatchObject({ family: 'tender', carried: 0 });
  });
});
