import { describe, expect, it } from 'vitest';
import { DEFAULT_AVATAR, STEPS, areaOfStep, canSkip, initialState, isFirstPerson, reduce, resumeStep, viewOf, withDefaults, type Ev, type StartState } from './flow';
import { DEFAULT_ROBE, ROBE_IDS } from '@/lib/profile/robePattern';
import { isAvatar } from '@/lib/temple/fp/persist';
import { tabsFor } from '@/components/temple/fp/FittingUi';
import { LOOK_IDS } from '@/lib/profile/looksOverlay';
import { clear, load, mockApi, parseSaved, save, toSaved, KEY } from './persist';

const go = (s: StartState, ...evs: Ev[]) => evs.reduce(reduce, s);
const store = () => { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };

describe('start flow', () => {
  it('the happy path goes gate -> reception -> path -> hall -> fitting -> exit -> rocket -> launch -> done', () => {
    let s = initialState();
    const seen: string[] = [s.step];
    for (const ev of [{ t: 'near-monban' }, { t: 'received' }, { t: 'through-door' }, { t: 'at-curtain' }, { t: 'dressed' }, { t: 'exited' }, { t: 'launch' }, { t: 'launched' }] as Ev[]) { s = reduce(s, ev); seen.push(s.step); }
    expect(seen).toEqual(['gate', 'reception', 'path', 'hall', 'fitting', 'exit', 'rocket', 'launch', 'done']);
    expect(s.received && s.dressed).toBe(true);
  });
  it('first person until the fitting room; the room has its own view; overhead after', () => {
    expect(STEPS.filter(isFirstPerson)).toEqual(['gate', 'reception', 'path', 'hall']);
    expect(viewOf('fitting')).toBe('room');
    for (const s of ['exit', 'rocket', 'launch', 'done'] as const) expect(viewOf(s)).toBe('overhead');
    expect(areaOfStep('path')).toBe('gate'); expect(areaOfStep('hall')).toBe('hall'); expect(areaOfStep('fitting')).toBe('hall');
  });
  it('events out of order do nothing', () => {
    const s = initialState();
    expect(reduce(s, { t: 'through-door' })).toBe(s);
    expect(reduce(s, { t: 'dressed' })).toBe(s);
    expect(reduce(s, { t: 'launch' })).toBe(s);
  });
  it('a failed save keeps the step and shows the error; a retry can still succeed', () => {
    let s = go(initialState(), { t: 'near-monban' }, { t: 'save-start' });
    expect(s.net).toBe('saving');
    s = reduce(s, { t: 'save-fail', what: 'save_reception' });
    expect(s).toMatchObject({ step: 'reception', net: 'error', error: 'save_reception', received: false });
    s = go(s, { t: 'save-start' }, { t: 'received' });
    expect(s).toMatchObject({ step: 'path', received: true, error: null, net: 'idle' });
  });
  it('the fitting room: a draft changes, 「もどす」 reverts to the saved avatar (or the default), 「きる」 saves the draft', () => {
    let s = go(initialState(), { t: 'goto', step: 'hall' }, { t: 'at-curtain' });
    expect(s.draft).toEqual(DEFAULT_AVATAR);
    s = reduce(s, { t: 'draft', avatar: { animal: 'dog', colour: 'ruri', look: 'bold' } });
    s = reduce(s, { t: 'revert' });
    expect(s.draft).toEqual(DEFAULT_AVATAR);
    s = go(s, { t: 'draft', avatar: { animal: 'dog', colour: 'ruri', look: 'bold' } }, { t: 'dressed' });
    expect(s).toMatchObject({ step: 'exit', dressed: true, avatar: { animal: 'dog', colour: 'ruri', look: 'bold' } });
  });
  it('robe pattern: absent = classic (a saved avatar stays byte-identical), picked in the robe tab, saved with 「きる」, a bad id is ignored on load', () => {
    expect(DEFAULT_AVATAR).not.toHaveProperty('robe'); expect(ROBE_IDS).toEqual(['classic', 'whitish', 'ombre', 'deep', 'midnight']); expect(DEFAULT_ROBE).toBe('classic');
    expect(isAvatar({ animal: 'cat', colour: 'sakura', look: 'normal' })).toBe(true); expect(isAvatar({ animal: 'cat', colour: 'sakura', look: 'normal', robe: 'ombre' })).toBe(true);
    expect(isAvatar({ animal: 'cat', colour: 'sakura', look: 'normal', robe: 'nope' })).toBe(false);
    let s = go(initialState(), { t: 'goto', step: 'hall' }, { t: 'at-curtain' }); s = reduce(s, { t: 'draft', avatar: { ...s.draft!, robe: 'whitish' } });
    s = reduce(s, { t: 'dressed' }); expect(s.avatar).toEqual({ animal: 'cat', colour: 'sakura', look: 'normal', robe: 'whitish' });
    const st = store(); save(st, s); expect(load(st).avatar?.robe).toBe('whitish');
  });
  it('the first visit offers どうぶつ / いろ / かお, ふつう is preselected, and the look chosen there is what 「きる」 saves', async () => {
    expect(tabsFor(false).map((t) => t.id)).toEqual(['animal', 'colour', 'look', 'robe']);
    expect(tabsFor(true).map((t) => t.id)).toEqual(['animal', 'colour', 'look', 'robe', 'kazari', 'style']);
    expect(tabsFor(true).filter((t) => t.later).map((t) => t.id)).toEqual(['kazari', 'style']);
    expect(LOOK_IDS).toEqual(['soft', 'normal', 'bold']); expect(DEFAULT_AVATAR.look).toBe('normal');
    let s = go(initialState(), { t: 'goto', step: 'hall' }, { t: 'at-curtain' });
    expect(s).toMatchObject({ revisit: false, draft: { look: 'normal' } });
    s = reduce(s, { t: 'draft', avatar: { ...s.draft!, look: 'soft' } });
    expect(await mockApi({ delayMs: 0 }).saveAvatar(s.draft!)).toEqual({ ok: true });
    s = reduce(s, { t: 'dressed' });
    expect(s).toMatchObject({ step: 'exit', avatar: { animal: 'cat', colour: 'sakura', look: 'soft' } });
    const st = store(); save(st, s); expect(load(st).avatar?.look).toBe('soft');
    // a first-visit revert goes back to ふつう, not to the last look
    let r = go(initialState(), { t: 'goto', step: 'hall' }, { t: 'at-curtain' }); r = go(r, { t: 'draft', avatar: { ...r.draft!, look: 'bold' } }, { t: 'revert' });
    expect(r.draft?.look).toBe('normal');
  });
  it('a revisit shows the current avatar, saves changes and goes back to the overhead hall (no exit scene)', () => {
    let s = go(initialState(), { t: 'goto', step: 'rocket' });
    const was = s.avatar!;
    s = reduce(s, { t: 'enter-room' });
    expect(s).toMatchObject({ step: 'fitting', revisit: true, draft: was });
    s = go(s, { t: 'draft', avatar: { ...was, look: 'soft' } }, { t: 'dressed' });
    expect(s).toMatchObject({ step: 'rocket', avatar: { look: 'soft' } });
    s = go(s, { t: 'enter-room' }, { t: 'leave-room' });
    expect(s.step).toBe('rocket');
  });
  it('skip: each press jumps to the next step with something that can stand there; never into the launch', () => {
    let s = initialState();
    const seen: string[] = [];
    while (canSkip(s)) { s = reduce(s, { t: 'skip' }); seen.push(s.step); if (seen.length > 12) break; }
    expect(seen).toEqual(['reception', 'path', 'hall', 'fitting', 'exit']);
    expect(s.received && !!s.avatar && s.name).toBeTruthy();
    expect(canSkip({ ...s, step: 'rocket' })).toBe(true);
    expect(reduce({ ...s, step: 'launch' }, { t: 'skip' }).step).toBe('launch');
  });
  it('goto fills what the step needs (name, avatar)', () => {
    const s = withDefaults({ ...initialState(), step: 'rocket' });
    expect(s.received).toBe(true); expect(s.avatar).toEqual(DEFAULT_AVATAR);
  });
  it('resume: the start of the scene the member was in', () => {
    expect(resumeStep({ step: 'reception', received: false, dressed: false })).toBe('gate');
    expect(resumeStep({ step: 'hall', received: true, dressed: false })).toBe('path');
    expect(resumeStep({ step: 'fitting', received: true, dressed: false })).toBe('path');
    expect(resumeStep({ step: 'exit', received: true, dressed: true })).toBe('rocket');
  });
  it('persistence round trip; the birth is never stored; garbage is ignored', () => {
    const st = store();
    let s = go(initialState(), { t: 'name', name: 'ゆめ' }, { t: 'near-monban' }, { t: 'received' });
    save(st, s);
    expect(st.m.get(KEY)).not.toMatch(/birth/i);
    expect(load(st)).toMatchObject({ step: 'path', name: 'ゆめ', received: true, dressed: false });
    s = go(s, { t: 'through-door' }, { t: 'at-curtain' }, { t: 'draft', avatar: { animal: 'wolf', colour: 'mint', look: 'soft' } }, { t: 'dressed' });
    save(st, s);
    expect(load(st)).toMatchObject({ step: 'rocket', dressed: true, avatar: { animal: 'wolf', colour: 'mint', look: 'soft' } });
    for (const bad of ['', 'x', '{"v":2}', JSON.stringify({ ...toSaved(s), avatar: { animal: 'dragon', colour: 'mint', look: 'soft' } }), JSON.stringify({ ...toSaved(s), received: true, name: '' }), JSON.stringify({ ...toSaved(s), dressed: true, avatar: null })]) expect(parseSaved(bad)).toBeNull();
    st.m.set(KEY, 'broken'); expect(load(st).step).toBe('gate');
    save(st, s); clear(st); expect(load(st).step).toBe('gate');
    expect(load(null).step).toBe('gate');
    expect(() => save({ setItem: () => { throw new Error('full'); } }, s)).not.toThrow();
  });
  it('mock api: fails once on request, then works; refuses bad input', async () => {
    const api = mockApi({ fail: 'reception', delayMs: 0 });
    expect(await api.saveReception('ゆめ', 2014, 4)).toEqual({ ok: false, code: 'NETWORK' });
    expect(await api.saveReception('ゆめ', 2014, 4)).toEqual({ ok: true });
    expect(await api.saveReception('', 2014, 4)).toEqual({ ok: false, code: 'NAME' });
    expect(await api.saveReception('ゆめ', 2014, 13)).toEqual({ ok: false, code: 'BIRTH' });
    expect(await api.saveAvatar(DEFAULT_AVATAR)).toEqual({ ok: true });
  });
});
