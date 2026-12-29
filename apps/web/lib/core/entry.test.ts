import { describe, expect, it } from 'vitest';
import { ENTER_PATH, NAV_ITEMS, NAV_LABEL, START_PATH, entryRoute, loginUrl } from './entry';

const ok = (complete: boolean) => ({ ok: true as const, complete });
describe('front door routing', () => {
  it('core flag off = off, whatever else is true (the old app and the lab stay as they are)', () => {
    expect(entryRoute({ active: false, signedIn: true, profile: ok(true) })).toBe('off');
    expect(entryRoute({ active: false, signedIn: false, profile: null })).toBe('off');
  });
  it('not signed in -> login (はじめて / おかえり)', () => {
    expect(entryRoute({ active: true, signedIn: false, profile: null })).toBe('login');
  });
  it('signed in, still asking the core -> checking (nothing is drawn yet)', () => {
    expect(entryRoute({ active: true, signedIn: true, profile: null })).toBe('checking');
  });
  it('signed in with an incomplete profile -> the temple start; complete -> the plaza; complete but the story was left unfinished on this device -> the temple start again (resume)', () => {
    expect(entryRoute({ active: true, signedIn: true, profile: ok(false) })).toBe('start');
    expect(entryRoute({ active: true, signedIn: true, profile: ok(true) })).toBe('plaza');
    expect(entryRoute({ active: true, signedIn: true, profile: { ok: true, complete: true, resume: true } })).toBe('start');
    expect(entryRoute({ active: true, signedIn: true, profile: { ok: true, complete: true, resume: false } })).toBe('plaza');
    expect(START_PATH).toBe('/temple/start');
  });
  it('a dead session (401) goes back to login; a core that does not answer is offline, not login', () => {
    expect(entryRoute({ active: true, signedIn: true, profile: { ok: false, code: 'UNAUTHENTICATED' } })).toBe('login');
    expect(entryRoute({ active: true, signedIn: true, profile: { ok: false, code: 'UPSTREAM_UNAVAILABLE' } })).toBe('offline');
    expect(entryRoute({ active: true, signedIn: true, profile: { ok: false, code: 'INTERNAL' } })).toBe('offline');
  });
  it('the login page comes back to this page with a path the login page accepts', () => {
    expect(loginUrl()).toBe('/login?next=/enter');
    expect(ENTER_PATH).toMatch(/^\/[A-Za-z0-9/_-]*$/); // the same check the login page makes on ?next=
  });
  it('the navigation has the five places, each with a Japanese label', () => {
    expect(NAV_ITEMS).toEqual(['plaza', 'dachi', 'chat', 'bluena', 'profile', 'temple']);
    for (const i of NAV_ITEMS) expect(NAV_LABEL[i].length).toBeGreaterThan(0);
  });
});
