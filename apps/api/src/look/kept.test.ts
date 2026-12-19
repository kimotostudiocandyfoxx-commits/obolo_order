import { Logger } from '@nestjs/common';
import sharp from 'sharp';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryKv } from '../infra/kv';
import { costScope } from '../wallet/cost-scope';
import { countTry, KEPT_KEY, keepSet, keptOf, mayPaintSet, pruneKept, restoreSlots, seedFromSlots, SET_TRIES } from './kept';
import { LookService } from './look.service';

// Client 2026-12-04 (the profile look ≤ ¥30): a look's own sets (standee, chibi, back view, talk pictures) are painted
// once per look — a look worn again gets them back, a set is painted at most SET_TRIES times for one look, a new look
// is painted anew. Production showed one first-look making with ~5 rounds of them (a tester's persona redone, looks
// put back), ¥145 instead of ~¥29.

const A = 'https://x/look-a.png';
const B = 'https://x/look-b.png';

describe('kept.ts: the sets of a look, kept per look', () => {
  it('a set kept for a look is not painted again; its tries are counted before each painting and stop at SET_TRIES', () => {
    let j: Record<string, string> = {};
    expect(mayPaintSet(j, A, 'back')).toBe(true);
    j = countTry(j, A, 'back');
    expect(mayPaintSet(j, A, 'back')).toBe(true); // the first failed: one retry
    j = countTry(j, A, 'back');
    expect(SET_TRIES).toBe(2);
    expect(mayPaintSet(j, A, 'back')).toBe(false);
    // another look has its own tries
    expect(mayPaintSet(j, B, 'back')).toBe(true);
    const k = keepSet({}, A, 'standee', 'https://x/s.png');
    expect(mayPaintSet(k, A, 'standee')).toBe(false);
  });

  it('putting a look back fills the worn slots from its kept sets', () => {
    let j = keepSet({}, A, 'standee', 'https://x/s.png');
    j = keepSet(j, A, 'talk', JSON.stringify({ of: A, stand: 'https://x/s.png', faces: {} }));
    expect(restoreSlots(j, A)).toEqual({ 'look.standee': 'https://x/s.png', 'look.standee.of': A, 'talk.me': JSON.stringify({ of: A, stand: 'https://x/s.png', faces: {} }) });
    expect(restoreSlots(j, B)).toEqual({});
  });

  it('the slots of the look taken off are kept for it (sets made before look.kept existed)', () => {
    const j = seedFromSlots({ 'look.back': 'https://x/b.png', 'look.back.of': A, 'look.chibi': 'https://x/c.png', 'look.chibi.of': B, 'talk.me': JSON.stringify({ of: A, stand: A, faces: {} }) }, A);
    expect(keptOf(j)[A]).toEqual({ back: 'https://x/b.png', talk: JSON.stringify({ of: A, stand: A, faces: {} }) });
  });

  it('the sets of a look that left the history go, with their pictures (unless still used by a kept look)', () => {
    let j = keepSet({}, A, 'back', 'https://x/b-a.png');
    j = keepSet(j, A, 'standee', 'https://x/shared.png');
    j = keepSet(j, B, 'standee', 'https://x/shared.png');
    const r = pruneKept(j, new Set([B]));
    expect(Object.keys(keptOf(r.story))).toEqual([B]);
    expect(r.dropped).toEqual(['https://x/b-a.png']);
    expect(pruneKept(j, new Set([A, B])).story).toBe(j);
  });
});

// the LookService paths, with fakes for the painter and the cut-out (expressions-cut.test.ts's harness, smaller)
const S = 320;
const FIGURE = '<circle cx="160" cy="165" r="95" fill="#f2c9a0" stroke="#3a2a2a" stroke-width="7"/>';
const HEX: Record<string, string> = { '#00FF00': '#00ff00', '#FF00FF': '#ff00ff', '#0000FF': '#0000ff', '#FF0000': '#ff0000', '#00FFFF': '#00ffff' };
const svg = (body: string, bg?: string) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}">${bg ? `<rect width="${S}" height="${S}" fill="${bg}"/>` : ''}${body}</svg>`);

function make(o: { fail?: boolean; user?: Record<string, unknown> } = {}) {
  const user: Record<string, unknown> = { id: 'u', email: 'u@example.com', journeyDay: 2, journeyCompletedAt: null, avatarUrl: A, createdAt: new Date(), onboardingJson: {}, ...o.user };
  const db = {
    write: {
      select: () => ({ from: () => ({ where: async () => [user] }) }),
      update: () => ({ set: (v: Record<string, unknown>) => ({ where: () => (Object.assign(user, v), Object.assign(Promise.resolve(), { returning: async () => [user] })) }) }),
    },
  };
  const stored: string[] = [];
  const removed: string[] = [];
  const media = {
    bytesByUrl: async () => sharp(svg(FIGURE)).png().toBuffer(),
    storeImage: async () => {
      const url = `https://x/stored-${stored.length}.png`;
      stored.push(url);
      return { id: `id-${stored.length}`, url };
    },
    removeByUrl: async (_u: string, url: string) => void removed.push(url),
    removeHead3d: async () => (removed.push('head3d:*'), 3),
  };
  let painted = 0;
  const looks = {
    generate: async (prompt: string) => {
      painted++;
      if (o.fail) throw new Error('the painter is down');
      const key = Object.keys(HEX).find((k) => prompt.includes(k)) ?? '#00FF00';
      return { data: await sharp(svg(FIGURE, HEX[key])).png().toBuffer(), mime: 'image/png' };
    },
  };
  const model = { name: 'fake-rembg', remove: async (img: { data: Buffer }) => ({ data: await sharp(img.data).ensureAlpha().composite([{ input: svg('<circle cx="160" cy="165" r="98" fill="#fff"/>'), blend: 'dest-in' }]).png().toBuffer(), mime: 'image/png' }) };
  const llm = { name: 'fake-vision', perceive: async () => 'OK' };
  const ledger = { charge: async () => ({ refund: async () => undefined }) };
  const queue = { register: () => undefined, enqueue: async () => undefined };
  const s = new LookService(db as never, media as never, looks as never, looks as never, llm as never, new MemoryKv(), ledger as never, queue as never, undefined, undefined, undefined, undefined, undefined, model as never);
  return { s, user, stored, removed, painted: () => painted, story: () => user.onboardingJson as Record<string, string> };
}
const free = <T>(fn: () => Promise<T>) => costScope.run({ feature: 'look', userId: 'u' }, fn);

vi.setConfig({ testTimeout: 60_000 });
afterEach(() => vi.restoreAllMocks());

describe('LookService: a look worn again paints nothing of its own sets', () => {
  it('A → B → A: the back view and the standee of A come back from what was kept; only B is painted', async () => {
    const t = make();
    await free(() => t.s.backView('u', 'https://x'));
    await free(() => t.s.standee('u', 'https://x'));
    expect(t.painted()).toBe(2);
    const aBack = t.story()['look.back'];
    // B is worn: its sets are painted
    await t.s.wearLook('u', B, undefined, true);
    await free(() => t.s.backView('u', 'https://x'));
    expect(t.painted()).toBe(3);
    // A again: nothing painted, its back view is A's again, and A's back was not removed when B's took the slot
    await t.s.wearLook('u', A, undefined, false);
    expect(t.story()['look.back']).toBe(aBack);
    expect(t.story()['look.back.of']).toBe(A);
    await free(() => t.s.backView('u', 'https://x'));
    await free(() => t.s.standee('u', 'https://x'));
    expect(t.painted()).toBe(3);
    expect(t.removed).not.toContain(aBack);
  });

  it('a set painted before look.kept existed (only in the worn slot) is kept when another look is worn', async () => {
    const t = make({ user: { onboardingJson: { 'look.back': 'https://x/old-back.png', 'look.back.of': A } } });
    await t.s.wearLook('u', B, undefined, true);
    await t.s.wearLook('u', A, undefined, false);
    await free(() => t.s.backView('u', 'https://x'));
    expect(t.painted()).toBe(0);
    expect(t.story()['look.back']).toBe('https://x/old-back.png');
  });

  it('a failed set is painted once more for the look, then never again (counted in the story, across restarts)', async () => {
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const t = make({ fail: true });
    await free(() => t.s.backView('u', 'https://x')).catch(() => undefined);
    await free(() => t.s.backView('u', 'https://x')).catch(() => undefined);
    await free(() => t.s.backView('u', 'https://x')).catch(() => undefined);
    expect(t.painted()).toBe(SET_TRIES);
    // a new service (a restart) reads the same story: still nothing more
    const again = make({ fail: true, user: { onboardingJson: t.story() } });
    await free(() => again.s.backView('u', 'https://x')).catch(() => undefined);
    expect(again.painted()).toBe(0);
  });

  it('a new look is painted anew', async () => {
    const t = make();
    await free(() => t.s.backView('u', 'https://x'));
    await t.s.wearLook('u', B, undefined, true);
    await free(() => t.s.backView('u', 'https://x'));
    expect(t.painted()).toBe(2);
    expect(keptOf(t.story())[B]?.back).toBe(t.story()['look.back']);
  });

  it('the talk pictures of a look worn again come back without painting', async () => {
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const t = make();
    await free(() => t.s.talkLook('u', 'me', 'https://x'));
    const n = t.painted();
    expect(n).toBeGreaterThan(3);
    const talkA = t.story()['talk.me'];
    await t.s.wearLook('u', B, undefined, true);
    await t.s.wearLook('u', A, undefined, false);
    expect(t.story()['talk.me']).toBe(talkA);
    await free(() => t.s.talkLook('u', 'me', 'https://x'));
    expect(t.painted()).toBe(n);
  });

  it('〔写真を消す〕 removes the kept pictures of every look too', async () => {
    const t = make();
    await free(() => t.s.backView('u', 'https://x'));
    const aBack = t.story()['look.back'];
    await t.s.wearLook('u', B, undefined, true);
    await t.s.removeLook('u');
    expect(t.removed).toContain(aBack);
    expect(t.story()[KEPT_KEY]).toBeUndefined();
  });

  it('〔写真を消す〕 also removes the files recorded inside other look records (Persona v7 heads, the 3D head tiers)', async () => {
    const p7 = JSON.stringify({ photo: 'abcd', set: 'a', heads: { f: 'https://x/p7-head-f.webp' }, made: { c09: { url: 'https://x/p7-persona.webp' } } });
    const head3d = JSON.stringify({ v: 1, status: 'ready', r: 'https://x/head3d/r.glb', m: 'https://x/head3d/m.glb', cards: 'https://x/head3d/cards.webp' });
    const t = make({ user: { onboardingJson: { 'look.p7': p7, 'look.head3d': head3d, 'look.rider': 'https://x/rider.png' } } });
    await t.s.removeLook('u');
    for (const u of ['https://x/p7-head-f.webp', 'https://x/p7-persona.webp', 'https://x/head3d/r.glb', 'https://x/head3d/m.glb', 'https://x/head3d/cards.webp', 'https://x/rider.png']) expect(t.removed).toContain(u);
    expect(t.story()['look.p7']).toBeUndefined();
    expect(t.story()['look.head3d']).toBeUndefined();
    expect(t.removed).toContain('head3d:*'); // every 3D head version by its folder
  });
});
