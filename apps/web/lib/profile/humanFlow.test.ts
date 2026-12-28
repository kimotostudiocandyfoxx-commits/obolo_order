import { describe, expect, it } from 'vitest';
import { HUMAN_START_COLOUR, canAdvance, canGoBack, initialDefaultDraft, isComplete, reduce, stepsFor, toInput, type Action, type Draft } from './flow';
import { createMockAdapter } from './adapter';
import { HUMAN_PRESETS, checkHumanSpec, defaultHumanSpec, hpToken, parseHpToken } from './human/spec';
import { lookOf, lookKeyOf } from './look';
import { memberLookOf } from '@/lib/core/memberLook';
import { createCoreAdapter } from './coreAdapter';
import { MEMBER_COLOR_IDS } from '@/lib/planet/memberColor';
import { LOOK_IDS } from './looksOverlay';

// The human maker's flow state, data and adapters (the pixels are pinned by human/compose.parity.test.ts and human/spec.test.ts).
const NOW = new Date('2026-12-22T12:00:00+09:00');
const run = (d: Draft, ...a: Action[]) => a.reduce((x, y) => reduce(x, y), d);
const ADULT: [number, number] = [2000, 1], HS: [number, number] = [2010, 6], JH: [number, number] = [2013, 6], EL: [number, number] = [2016, 5];
const start = (b: [number, number]) => run(initialDefaultDraft(), { t: 'name', v: 'ももこ' }, { t: 'birth', year: b[0], month: b[1] });
const human = (b = ADULT) => run(start(b), { t: 'dpType', v: 'human' });
const hp = (d: Draft, patch: Parameters<typeof reduce>[1] extends infer A ? A extends { t: 'hp'; patch: infer P } ? P : never : never) => reduce(d, { t: 'hp', patch });

describe('human flow: steps', () => {
  it('name > birth > type > skin > hair > hair colour > beard > covering > marks > ears > robe > look > confirm; a bald head skips the hair colour', () => {
    let d = human();
    expect(stepsFor(d, NOW)).toEqual(['name', 'birth', 'dpType', 'hpSkin', 'hpHair', 'hpHairColour', 'hpBeard', 'hpCover', 'hpMarks', 'hpEars', 'hpRobe', 'hpLook', 'confirm']);
    d = hp(d, { hair: null }); expect(stepsFor(d, NOW)).not.toContain('hpHairColour');
    expect(d.mode).toBe('human'); expect(d.kind).toBe('human'); expect(d.colour).toBe(HUMAN_START_COLOUR); expect(checkHumanSpec(d.human)).not.toBeNull();
  });
  it('walks every step with next (the type must be chosen first), back keeps everything, and the type can be changed', () => {
    let d: Draft = { ...start(ADULT), step: 'dpType' }; expect(canAdvance(d, NOW)).toBe(false); expect(reduce(d, { t: 'next', now: NOW }).step).toBe('dpType');
    d = run(d, { t: 'dpType', v: 'human' }); const seen: string[] = [];
    for (let i = 0; i < 11; i++) { d = reduce(d, { t: 'next', now: NOW }); seen.push(d.step); }
    expect(seen).toEqual(['hpSkin', 'hpHair', 'hpHairColour', 'hpBeard', 'hpCover', 'hpMarks', 'hpEars', 'hpRobe', 'hpLook', 'confirm', 'confirm']);
    expect(isComplete(d, NOW)).toBe(true); expect(canGoBack(d, false, NOW)).toBe(true);
    d = run(d, { t: 'back' }, { t: 'back' }, { t: 'back' }); expect(d.step).toBe('hpEars');
    // the animal pick and the human pick live side by side
    const x = run(human(), { t: 'hp', patch: { skin: 9 } }, { t: 'dpType', v: 'animal' }, { t: 'dpAnimal', id: 'cat' }, { t: 'dpType', v: 'human' });
    expect(x.human?.skin).toBe(9); expect(x.animal).toBe('cat'); expect(x.mode).toBe('human');
    const y = run(x, { t: 'dpType', v: 'animal' }); expect(y.mode).toBe('default'); expect(y.animal).toBe('cat');
  });
  it('round 5: no contour step (one mochi head); the dots: human path 13 (12 bald), animal path 7, junior high human only (no type step)', () => {
    const hs = stepsFor(human(), NOW);
    expect(hs).toHaveLength(13); expect(hs).not.toContain('hpContour' as never); expect(stepsFor(hp(human(), { hair: null }), NOW)).toHaveLength(12);
    const an = stepsFor(run({ ...start(ADULT), step: 'dpType' }, { t: 'dpType', v: 'animal' }), NOW); expect(an).toEqual(['name', 'birth', 'dpType', 'dpAnimal', 'dpColour', 'dpLook', 'confirm']); expect(an).toHaveLength(7);
    const jh = stepsFor(run(start(JH), { t: 'dpType', v: 'human' }), NOW); expect(jh).not.toContain('dpType'); expect(jh.slice(0, 3)).toEqual(['name', 'birth', 'hpSkin']); expect(jh).not.toContain('face' as never);
    expect(checkHumanSpec(human().human)!.contour).toBe('mochi');
  });
  it('every tier: elementary / high school / adult choose a type; junior high has no type step; all may make a human', () => {
    for (const b of [EL, HS, ADULT]) { const d = start(b); expect(stepsFor(d, NOW)).toContain('dpType'); expect(isComplete(human(b), NOW)).toBe(true); }
    const j = start(JH); expect(stepsFor(j, NOW)).not.toContain('dpType'); expect(isComplete(j, NOW)).toBe(true); expect(toInput(j, NOW)?.avatar).toEqual({ kind: 'human' });
    expect(j.kindAuto).toBe(true);
  });
});

describe('human flow: the person', () => {
  it('hp patches only valid specs (an invalid patch changes nothing); marks are limited to 3 and distinct', () => {
    const d = human();
    expect(hp(d, { skin: 99 })).toBe(d); expect(hp(d, { hair: { id: 'hair-nope' as never, c: 1 } })).toBe(d);
    expect(hp(d, { marks: ['mark-moles', 'mark-moles'] })).toBe(d); expect(hp(d, { marks: ['mark-agelines', 'mark-birthmark', 'mark-freckles', 'mark-moles'] })).toBe(d);
    expect(hp(d, { marks: ['mark-moles', 'mark-agelines'] }).human?.marks).toEqual(['mark-agelines', 'mark-moles']);
    expect(reduce(start(ADULT), { t: 'hp', patch: { skin: 1 } })).toEqual(start(ADULT)); // not in human mode
  });
  it('the ears follow the robe colour until the member picks ears; then they stay', () => {
    let d = human(); expect(d.human?.ears).toBe('rabbit'); // sakura
    d = run(d, { t: 'colour', id: 'ruri' }); expect(d.human?.ears).toBe('wolf');
    d = run(d, { t: 'hpEars', id: 'koala' }, { t: 'colour', id: 'mint' }); expect(d.human?.ears).toBe('koala'); expect(d.earsPicked).toBe(true);
    for (const c of MEMBER_COLOR_IDS) expect(run(human(), { t: 'colour', id: c }).human?.ears).toBe({ sakura: 'rabbit', coral: 'sheep', tamago: 'hamster', wakaba: 'dog', mint: 'deer', sky: 'koala', fuji: 'cat', ruri: 'wolf' }[c]);
  });
  it('おまかせ: the first taps are the hand-made people, then random ones; always valid; the ears and look stay', () => {
    let d = run(human(), { t: 'hpEars', id: 'sheep' }, { t: 'look', v: 'bold' });
    const seen = new Set<string>();
    for (let n = 0; n < 24; n++) { const e = reduce(d, { t: 'hpRandom', n, seed: 12345 }); expect(checkHumanSpec(e.human)).not.toBeNull(); expect(e.human?.ears).toBe('sheep'); expect(e.look).toBe('bold'); seen.add(JSON.stringify(e.human)); if (n < HUMAN_PRESETS.length) expect(e.human).toEqual({ ...HUMAN_PRESETS[n], ears: 'sheep' }); }
    expect(seen.size).toBeGreaterThan(16);
    for (const p of HUMAN_PRESETS) expect(checkHumanSpec(p)).not.toBeNull();
    d = reduce(d, { t: 'hpRandom', n: 30, seed: 1 }); expect(d.step).toBe(human().step);
  });
  it('toInput: kind human + memberColor + avatarLook + the spec (ears inside), robe full, no face fields; 3 looks x 8 colours', () => {
    const d = run(human(), { t: 'colour', id: 'mint' }, { t: 'look', v: 'soft' }, { t: 'hp', patch: { hair: { id: 'hair-bob', c: 2 }, facial: { id: 'beard-full', c: 'same' } } });
    const i = toInput(d, NOW)!;
    expect(i).toMatchObject({ displayName: 'ももこ', birth: { year: 2000, month: 1 }, memberColor: 'mint', robeStyle: 'full', avatar: { kind: 'human' }, avatarLook: 'soft' });
    expect(i.humanSpec).toMatchObject({ v: 1, ears: 'deer', hair: { id: 'hair-bob', c: 2 }, facial: { id: 'beard-full', c: 'same' } });
    for (const k of ['glassesId', 'earsId', 'faceConsent', 'maskId']) expect(k in i).toBe(false);
    for (const c of MEMBER_COLOR_IDS) for (const l of LOOK_IDS) expect(toInput(run(human(), { t: 'colour', id: c }, { t: 'look', v: l }), NOW)).toMatchObject({ memberColor: c, avatarLook: l });
    expect(toInput(start(ADULT), NOW)).toBeNull(); // no type chosen yet
  });
});

describe('human avatars: the mock adapter, every tier, and how they are drawn', () => {
  it('saves and reads back for every tier (junior high too: no photo, no animal needed); refuses an invalid spec, a spec on another kind, ears / glasses with a human', async () => {
    for (const b of [EL, JH, HS, ADULT]) {
      const a = createMockAdapter({ now: () => NOW }); const d = run(human(b), { t: 'colour', id: 'ruri' }, { t: 'hp', patch: { skin: 4, marks: ['mark-moles'] } });
      const i = toInput(d, NOW)!; const r = await a.put(i); expect(r.ok, JSON.stringify(r)).toBe(true);
      const g = await a.get(); expect(g.ok && g.value).toMatchObject({ avatar: { kind: 'human', id: null }, memberColor: 'ruri', earsId: 'wolf', avatarLook: 'normal' }); expect(g.ok && g.value.humanSpec).toEqual(i.humanSpec);
    }
    const a = createMockAdapter({ now: () => NOW }); const good = toInput(human(), NOW)!;
    expect(await a.put({ ...good, humanSpec: undefined })).toMatchObject({ ok: false, error: { field: 'humanSpec' } });
    expect(await a.put({ ...good, humanSpec: { ...good.humanSpec!, skin: 12 } })).toMatchObject({ ok: false, error: { field: 'humanSpec' } });
    expect(await a.put({ ...good, earsId: 'dog' })).toMatchObject({ ok: false });
    expect(await a.put({ ...good, avatar: { kind: 'animal', id: 'dog' } })).toMatchObject({ ok: false, error: { field: 'humanSpec', reason: 'not_allowed' } });
  });
  it('a human is drawn through the figure slots as an hp: token (profile, friend, chat, ring); a missing / unknown spec keeps the stand-in', () => {
    const spec = defaultHumanSpec('ruri'); const p = { memberColor: 'ruri', robeStyle: 'full', avatar: { kind: 'human', id: null }, avatarLook: 'bold', humanSpec: spec, earsId: 'wolf' };
    const l = lookOf(p); expect(l.figureUrl).toBe(hpToken({ ...spec, robe: 'ruri', look: 'bold' })); expect(l.acc).toBeNull(); expect(l.mc).toEqual({ color: 'ruri', style: 'full' }); expect(parseHpToken(l.figureUrl)).toMatchObject({ robe: 'ruri', look: 'bold', ears: 'wolf' });
    expect(lookKeyOf(l)).toContain('hp:');
    const m = memberLookOf('u1', p); expect(m).toMatchObject({ known: true, tier: 'standin', figureUrl: l.figureUrl, profileFigureUrl: l.figureUrl }); expect(m.key).toContain('human');
    // an older core: kind human but no spec (or a spec of another version) -> not a human to draw, the stand-in chibi as before
    for (const q of [{ ...p, humanSpec: undefined }, { ...p, humanSpec: { ...spec, v: 2 } }]) { expect(lookOf(q).figureUrl ?? null).toBeNull(); expect(memberLookOf('u1', q).figureUrl).toBeNull(); }
    // a colourless legacy row still gets the deterministic colour of the member
    expect(parseHpToken(memberLookOf('u1', { ...p, memberColor: null }).figureUrl)?.robe).toMatch(/^[a-z]+$/);
    // the animals are untouched
    expect(lookOf({ memberColor: 'ruri', avatar: { kind: 'animal', id: 'cat' } }).figureUrl).toBe('dp:cat:ruri:normal');
  });
});

describe('core adapter: web before core and core before web', () => {
  const resp = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  const mk = (options: unknown) => { const calls: { m: string; u: string; b?: unknown }[] = []; const fetchImpl = (async (u: string, o: RequestInit) => { calls.push({ m: o.method ?? 'GET', u: String(u), b: o.body ? JSON.parse(String(o.body)) : undefined }); return String(u).includes('/v1/profile/options') ? resp(200, options) : resp(200, { complete: true, avatar: { kind: 'human', id: null }, humanSpec: defaultHumanSpec('sky'), memberColor: 'sky', avatarLook: 'normal', permissions: {} }); }) as unknown as typeof fetch; return { calls, a: createCoreAdapter({ fetchImpl, baseUrl: 'https://core.test', token: () => 't' }) }; };
  const input = () => toInput(human(), NOW)!;
  it('an older core (options without humanParts): a human is never sent (nothing the core would refuse leaves the page)', async () => {
    const { a, calls } = mk({ avatarLooks: ['soft', 'normal', 'bold'] });
    const r = await a.put(input()); expect(r).toMatchObject({ ok: false, error: { code: 'FEATURE_DISABLED' } }); expect(calls.some((c) => c.m === 'PUT')).toBe(false);
  });
  it('a core with humanParts: the body carries kind human + humanSpec + the look, and no maskId', async () => {
    const { a, calls } = mk({ avatarLooks: ['soft', 'normal', 'bold'], humanParts: { v: 1 } });
    const r = await a.put(input()); expect(r.ok).toBe(true);
    const put = calls.find((c) => c.m === 'PUT')!; expect(put.b).toMatchObject({ avatar: { kind: 'human' }, humanSpec: { v: 1, ears: 'rabbit' }, avatarLook: 'normal', memberColor: 'sakura' });
    expect(r.ok && r.value.avatar).toEqual({ kind: 'human', id: null });
  });
});
