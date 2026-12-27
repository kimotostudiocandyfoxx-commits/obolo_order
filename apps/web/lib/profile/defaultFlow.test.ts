import { describe, expect, it } from 'vitest';
import { canAdvance, initialDefaultDraft, initialDraft, isComplete, reduce, stepsFor, toInput, type Action, type Draft } from './flow';
import { createMockAdapter } from './adapter';
import { DEFAULT_COLOUR_OF, DEFAULT_LOOK, LEGACY_ANIMAL, composeDefault, defaultSpecOf, dpToken, parseDpToken, profileAnimalOf } from './defaultFigure';
import { PROFILE_ANIMAL_IDS } from './defaultProfile';
import { LOOK_IDS } from './looksOverlay';
import { MEMBER_COLOR_IDS, memberColorOf } from '@/lib/planet/memberColor';
import { fromCore, toCore } from './coreAdapter';
import { memberLookOf } from '@/lib/core/memberLook';
import { lookOf, lookKeyOf } from './look';
import { ANIMAL_IDS as OLD_ANIMAL_IDS } from './animals';

// Phase D: the DEFAULT profile (animal x colour x look) flow, data and mapping. The recolour / look maths are pinned by recolourAnimal.test.ts and looksOverlay.test.ts.
const NOW = new Date('2026-12-22T12:00:00+09:00');
const run = (d: Draft, ...a: Action[]) => a.reduce((x, y) => reduce(x, y), d);
const ADULT: [number, number] = [2000, 1], HS: [number, number] = [2010, 6], JH: [number, number] = [2013, 6], EL: [number, number] = [2016, 5];
const start = (b: [number, number]) => run(initialDefaultDraft(), { t: 'name', v: 'ももこ' }, { t: 'birth', year: b[0], month: b[1] });

describe('default profile flow: steps', () => {
  it('name > birth > type > animal > colour > look > confirm (the human maker added the type step; an older core has none)', () => {
    let d = initialDefaultDraft();
    expect(stepsFor(d, NOW)).toEqual(['name', 'birth', 'dpType', 'dpAnimal', 'dpColour', 'dpLook', 'confirm']);
    expect(stepsFor({ ...d, noHuman: true }, NOW)).toEqual(['name', 'birth', 'dpAnimal', 'dpColour', 'dpLook', 'confirm']);
    d = run(d, { t: 'name', v: 'ももこ' }, { t: 'next', now: NOW }); expect(d.step).toBe('birth');
    d = run(d, { t: 'birth', year: ADULT[0], month: ADULT[1] }, { t: 'next', now: NOW }); expect(d.step).toBe('dpType');
    expect(canAdvance(d, NOW)).toBe(false); d = run(d, { t: 'dpType', v: 'animal' }, { t: 'next', now: NOW }); expect(d.step).toBe('dpAnimal');
    expect(canAdvance(d, NOW)).toBe(false); // no animal yet
    expect(reduce(d, { t: 'next', now: NOW }).step).toBe('dpAnimal');
    d = run(d, { t: 'dpAnimal', id: 'cat' }, { t: 'next', now: NOW }); expect(d.step).toBe('dpColour');
    expect(d.colour).toBe('fuji'); // the animal's own colour (the 1:1 default)
    d = run(d, { t: 'colour', id: 'ruri' }, { t: 'next', now: NOW }); expect(d.step).toBe('dpLook');
    expect(d.look).toBe('normal');
    d = run(d, { t: 'look', v: 'bold' }, { t: 'next', now: NOW }); expect(d.step).toBe('confirm');
    expect(isComplete(d, NOW)).toBe(true);
    expect(run(d, { t: 'back' }).step).toBe('dpLook');
  });
  it('every animal starts with its own colour; a colour the member chose stays when they change the animal', () => {
    for (const a of PROFILE_ANIMAL_IDS) expect(run(start(ADULT), { t: 'dpAnimal', id: a }).colour).toBe(DEFAULT_COLOUR_OF[a]);
    const d = run(start(ADULT), { t: 'dpAnimal', id: 'dog' }, { t: 'colour', id: 'sakura' }, { t: 'dpAnimal', id: 'wolf' });
    expect(d.colour).toBe('sakura');
  });
  it('the default colours are 1:1 and the 8 animals are exactly the owner\'s list (fox is not selectable)', () => {
    expect([...PROFILE_ANIMAL_IDS]).toEqual(['dog', 'cat', 'rabbit', 'sheep', 'wolf', 'deer', 'hamster', 'koala']);
    expect(DEFAULT_COLOUR_OF).toEqual({ dog: 'wakaba', cat: 'fuji', rabbit: 'sakura', sheep: 'coral', wolf: 'ruri', deer: 'mint', hamster: 'tamago', koala: 'sky' });
    expect(new Set(Object.values(DEFAULT_COLOUR_OF)).size).toBe(8);
    expect((PROFILE_ANIMAL_IDS as readonly string[]).includes('fox')).toBe(false);
    expect(() => run(start(ADULT), { t: 'dpAnimal', id: 'fox' as never })).not.toThrow();
  });
  it('toInput: avatar animal + memberColor + avatarLook, robe full, no face fields', () => {
    const d = run(start(ADULT), { t: 'dpAnimal', id: 'koala' }, { t: 'colour', id: 'mint' }, { t: 'look', v: 'soft' });
    expect(toInput(d, NOW)).toEqual({ displayName: 'ももこ', birth: { year: 2000, month: 1 }, memberColor: 'mint', robeStyle: 'full', avatar: { kind: 'animal', id: 'koala' }, avatarLook: 'soft' });
    expect(toInput(start(ADULT), NOW)).toBeNull(); // no animal yet
  });
  it('every one of the 192 combinations makes a valid input', () => {
    let n = 0;
    for (const a of PROFILE_ANIMAL_IDS) for (const c of MEMBER_COLOR_IDS) for (const l of LOOK_IDS) {
      const i = toInput(run(start(ADULT), { t: 'dpAnimal', id: a }, { t: 'colour', id: c }, { t: 'look', v: l }), NOW);
      expect(i).toMatchObject({ avatar: { kind: 'animal', id: a }, memberColor: c, avatarLook: l }); n++;
    }
    expect(n).toBe(192);
  });
  it('elementary and high school use it too; junior high (no animal by the tier table) makes a human; an older core keeps junior high on the older mask flow', () => {
    for (const b of [EL, HS]) { const d = start(b); expect(d.mode).toBe('default'); expect(stepsFor(d, NOW)).toContain('dpAnimal'); }
    const jh = start(JH);
    expect(jh.mode).toBe('human'); expect(stepsFor(jh, NOW)).not.toContain('dpType'); expect(stepsFor(jh, NOW)).toContain('hpSkin');
    const old = run({ ...initialDefaultDraft(), noHuman: true }, { t: 'name', v: 'ももこ' }, { t: 'birth', year: JH[0], month: JH[1] });
    expect(old.mode).toBeUndefined(); expect(stepsFor(old, NOW)).toEqual(['name', 'birth', 'face', 'colour', 'confirm']);
    // an adult who picked an animal and then changes the birth to junior high goes to the human steps; the animal pick is kept for when the birth is corrected
    const d = run(start(ADULT), { t: 'dpAnimal', id: 'cat' }, { t: 'birth', year: JH[0], month: JH[1] });
    expect(d.mode).toBe('human'); expect(d.animal).toBe('cat');
    expect(reduce(d, { t: 'birth', year: ADULT[0], month: ADULT[1] })).toMatchObject({ mode: 'default', kind: null }); // and gets the type choice back when the birth is corrected
    expect(stepsFor(reduce(d, { t: 'birth', year: EL[0], month: EL[1] }), NOW)).toContain('dpLook');
  });
  it('the paid photo profile: offered from the animal step to adults only; back returns to the animal step', () => {
    const a = run(start(ADULT), { t: 'dpAnimal', id: 'cat' }, { t: 'colour', id: 'ruri' });
    const p = reduce({ ...a, step: 'dpAnimal' }, { t: 'usePhoto' });
    expect(p.mode).toBe('photo'); expect(p.step).toBe('face'); expect(stepsFor(p, NOW)).toEqual(['name', 'birth', 'face', 'colour', 'confirm']); // + 'ears' once a face (photo) is chosen
    expect(p.colour).toBeNull(); // the photo flow asks the colour itself
    const back = reduce(p, { t: 'back' });
    expect(back).toMatchObject({ mode: 'default', step: 'dpAnimal', colour: 'fuji' }); // cat's own colour again
    for (const b of [HS, EL]) expect(reduce({ ...start(b), step: 'dpAnimal' }, { t: 'usePhoto' }).mode).toBe('default'); // not offered under 18
    // the older flow is untouched: initialDraft() keeps the pre-Phase-D steps
    expect(stepsFor(initialDraft(), NOW)).toEqual(['name', 'birth', 'face', 'colour', 'confirm']);
  });
});

describe('default profile: old animal ids and the draw spec', () => {
  it('panda -> deer, mouse -> hamster, fox -> wolf; the 8 map to themselves', () => {
    expect(LEGACY_ANIMAL.panda).toBe('deer'); expect(LEGACY_ANIMAL.mouse).toBe('hamster'); expect(LEGACY_ANIMAL.fox).toBe('wolf');
    for (const a of PROFILE_ANIMAL_IDS) expect(profileAnimalOf(a)).toBe(a);
  });
  it('every animal id the app or the core ever offered maps into the 8 (nobody ends up with nothing)', () => {
    const core = ['cat', 'dog', 'rabbit', 'fox', 'wolf', 'panda', 'deer', 'red-panda', 'bear', 'polar-bear', 'penguin', 'owl', 'hamster', 'otter', 'dolphin', 'shark', 'whale', 'octopus', 'axolotl', 'dragon', 'unicorn', 'phoenix', 'lion', 'tiger', 'capybara', 'hedgehog', 'koala', 'squirrel', 'frog', 'turtle', 'snake', 'elephant', 'gorilla', 'beetle', 'sheep', 'mouse', 'something-new'];
    for (const id of [...core, ...OLD_ANIMAL_IDS]) expect(PROFILE_ANIMAL_IDS).toContain(profileAnimalOf(id, 'u1'));
    expect(profileAnimalOf('something-new', 'u1')).toBe(profileAnimalOf('something-new', 'u1')); // stable per member
  });
  it('defaultSpecOf: only animal avatars; colour = member colour (legacy row: the id\'s colour); look = avatarLook, ふつう when absent', () => {
    expect(defaultSpecOf({ avatar: { kind: 'face', id: null }, memberColor: 'sky' })).toBeNull();
    expect(defaultSpecOf({ avatar: { kind: 'fullmask', id: 'oni' }, memberColor: 'sky' })).toBeNull();
    expect(defaultSpecOf(null)).toBeNull();
    expect(defaultSpecOf({ avatar: { kind: 'animal', id: 'wolf' }, memberColor: 'ruri', avatarLook: 'bold' })).toEqual({ animal: 'wolf', colour: 'ruri', look: 'bold' });
    expect(defaultSpecOf({ avatar: { kind: 'animal', id: 'panda' }, memberColor: 'mint' })).toEqual({ animal: 'deer', colour: 'mint', look: DEFAULT_LOOK });
    expect(defaultSpecOf({ avatar: { kind: 'animal', id: 'dog' }, memberColor: null, avatarLook: 'nope' }, 'u9')).toEqual({ animal: 'dog', colour: memberColorOf('u9'), look: 'normal' });
  });
  it('the dp token round-trips for all 192 and refuses anything else', () => {
    for (const animal of PROFILE_ANIMAL_IDS) for (const colour of MEMBER_COLOR_IDS) for (const look of LOOK_IDS) expect(parseDpToken(dpToken({ animal, colour, look }))).toEqual({ animal, colour, look });
    for (const bad of [null, undefined, '', 'https://x/y.webp', 'dp:', 'dp:fox:ruri:soft', 'dp:cat:red:soft', 'dp:cat:ruri:loud']) expect(parseDpToken(bad as string)).toBeNull();
  });
  it('composeDefault keeps the picture\'s alpha (a cut-out stays a cut-out) and does not touch fully transparent pixels', () => {
    const w = 64, h = 96; const rgba = new Uint8ClampedArray(w * h * 4); const labels = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) { const inside = i % w > 8 && i % w < 56; rgba.set(inside ? [200, 120, 90, 255] : [0, 0, 0, 0], i * 4); labels[i] = inside ? 1 : 0; }
    for (const look of LOOK_IDS) {
      const out = composeDefault({ animal: 'dog', colour: 'sakura', look }, { rgba, w, h, labels }, {});
      for (let i = 0; i < w * h; i++) expect(out[i * 4 + 3]).toBe(rgba[i * 4 + 3]);
      expect(out[(5) * 4 + 3]).toBe(0);
    }
  });
});

describe('default profile: where the member is drawn', () => {
  it('lookOf: an animal avatar is the dp figure (mc = the member colour for the plaza stand-in, never applied to the picture; no overlay); a face avatar is untouched', () => {
    const l = lookOf({ memberColor: 'ruri', robeStyle: 'full', avatar: { kind: 'animal', id: 'cat' }, avatarLook: 'bold' });
    expect(l).toEqual({ mc: { color: 'ruri', style: 'full' }, acc: null, figureUrl: 'dp:cat:ruri:bold' });
    expect(lookKeyOf(l)).toContain('dp:cat:ruri:bold');
    expect(lookOf({ memberColor: 'sky', robeStyle: 'full', avatar: { kind: 'face', id: null }, earsId: 'wolf', glassesId: 'round' }).mc).toEqual({ color: 'sky', style: 'full' });
    expect(lookOf({ memberColor: 'sky', avatar: null })).toMatchObject({ mc: { color: 'sky' }, acc: null });
  });
  it('memberLookOf: the chat / lists / profile get the dp figure for an animal (an old panda is a deer); the key tells the animal and look', () => {
    const a = memberLookOf('u1', { memberColor: 'sakura', robeStyle: 'whitish', avatar: { kind: 'animal', id: 'panda' }, avatarLook: 'soft' });
    expect(a.known).toBe(true); expect(a.figureUrl).toBe('dp:deer:sakura:soft'); expect(a.mc).toEqual({ color: 'sakura', style: 'whitish' }); // the plaza's 3D stand-in keeps the member colour; expect(a.acc).toBeNull(); expect(a.color).toBe('sakura');
    expect(a.key).toContain('deer'); expect(a.key).toContain('soft');
    const b = memberLookOf('u1', { memberColor: 'sakura', avatar: { kind: 'animal', id: 'dog' } });
    expect(b.figureUrl).toBe('dp:dog:sakura:normal'); expect(b.key).not.toBe(a.key);
  });
});

describe('default profile: mock adapter and core adapter', () => {
  const adapter = () => createMockAdapter({ now: () => NOW, facePhoto: true });
  const input = (o: Record<string, unknown> = {}) => ({ displayName: 'ももこ', birth: { year: 2000, month: 1 }, memberColor: 'sky', robeStyle: 'full', avatar: { kind: 'animal', id: 'koala' }, avatarLook: 'bold', ...o }) as Parameters<ReturnType<typeof adapter>['put']>[0];
  it('animal, colour and look round-trip (all 8 animals)', async () => {
    for (const a of PROFILE_ANIMAL_IDS) {
      const ad = adapter();
      const r = await ad.put(input({ avatar: { kind: 'animal', id: a }, memberColor: DEFAULT_COLOUR_OF[a], avatarLook: 'soft' }));
      expect(r).toMatchObject({ ok: true, value: { avatar: { kind: 'animal', id: a }, memberColor: DEFAULT_COLOUR_OF[a], avatarLook: 'soft', complete: true } });
      expect(await ad.get()).toMatchObject({ ok: true, value: { avatar: { kind: 'animal', id: a }, avatarLook: 'soft' } });
    }
  });
  it('a look needs an animal avatar and a known id; junior high still cannot take an animal', async () => {
    expect(await adapter().put(input({ avatarLook: 'fierce' }))).toMatchObject({ ok: false, error: { field: 'avatarLook', reason: 'invalid' } });
    expect(await adapter().put(input({ avatar: { kind: 'fullmask', id: 'oni' }, avatarLook: 'soft' }))).toMatchObject({ ok: false, error: { field: 'avatarLook', reason: 'not_allowed' } });
    expect(await adapter().put(input({ birth: { year: 2013, month: 6 } }))).toMatchObject({ ok: false, error: { code: 'AGE_RESTRICTED' } });
    const none = await adapter().put(input({ avatarLook: undefined }));
    expect(none).toMatchObject({ ok: true, value: { avatarLook: null } }); // omitted = ふつう
  });
  it('core adapter: the look goes in the body only when the core knows looks (an older core refuses unknown fields)', () => {
    const i = input();
    expect(toCore(i, true)).toMatchObject({ avatarLook: 'bold' });
    expect('avatarLook' in toCore(i, false)).toBe(false);
    expect('maskId' in toCore({ ...i, maskId: null } as never)).toBe(false);
    expect(fromCore({ complete: true, avatar: { kind: 'animal', id: 'dog' } } as never, 'soft').avatarLook).toBe('soft'); // the device's own fallback
    expect(fromCore({ complete: true, avatar: { kind: 'animal', id: 'dog' }, avatarLook: 'bold' } as never, 'soft').avatarLook).toBe('bold'); // the core wins
    expect(fromCore({ complete: true, avatar: { kind: 'face', id: null } } as never, 'soft').avatarLook).toBeNull();
  });
});
