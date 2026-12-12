import { AC_LOOKS_KEY, acPersonaTypesOf, gachaArchetypesOf, gachaV3ArchetypesOf, gachaV1plusArchetypesOf, LOOK_ANIMAL_KEY, LOOK_STEP_MAX, MAKE_COST, MEDIA_CONSENT_VERSION } from '@obolo/shared';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { LookStepsService, stepsOf } from './steps.service';

// client 2026-11-27 (story M-R334): {bati}'s 進化 and one's own 変身 — 4 steps a round (M-R364; it was 8), each step's mana from the gem.
// Nothing here paints: the painter, the ledger and the storage are fakes.
async function pic(fill = '#e05050') {
  const dot = Buffer.from(`<svg width="128" height="128"><rect width="128" height="128" fill="#808080"/><circle cx="64" cy="64" r="30" fill="${fill}"/></svg>`);
  return sharp(dot).png().toBuffer();
}

function make(o: { member?: boolean; journeyDay?: number; balance?: number; fail?: boolean; confirmed?: boolean; /** the cut-out fails every retry */ badCut?: boolean; /** pictures may be used (the agreement, an adult) */ media?: boolean; /** under 13 with the agreement */ child?: boolean; /** the painter gives back the picture it was given: always, or only the first time */ same?: 'always' | 'once'; /** these calls (1-based) throw */ failCalls?: number[]; /** the planet's first look fails every time (its seed is 0, and 10 when painted again) */ failFirst?: boolean; /** more than this many at once: Runware's concurrentRequestLimitExceeded */ refuseAbove?: number; /** the gacha's generation (LOOK_GEN) */ gen?: 'v1' | 'v2' | 'v3' | 'v1plus'; /** the AC persona on (its gacha painter) */ ac?: boolean } = {}) {
  const user: Record<string, unknown> = {
    id: 'u',
    email: 'u@example.com',
    displayName: 'ネオ',
    journeyDay: o.journeyDay ?? 2,
    journeyCompletedAt: null,
    ...(o.member ? { orderedAt: new Date(), subscriptionStatus: 'active' } : { orderedAt: null, subscriptionStatus: 'none' }),
    avatarUrl: null,
    batiImageUrl: 'https://x/bati-born.png',
    batiFood: 'カレー',
    createdAt: new Date(),
    consentVersion: o.media || o.child ? MEDIA_CONSENT_VERSION : null,
    consentAt: o.media || o.child ? new Date() : null,
    onboardingJson: { ...(o.confirmed ? { 'look.confirmed': 'https://x/look.png' } : {}), ...(o.media ? { birthYear: '1995' } : o.child ? { birthYear: String(new Date().getFullYear() - 9) } : {}) },
  };
  if (o.confirmed) user.avatarUrl = 'https://x/look.png';
  const db = {
    write: {
      select: () => ({ from: () => ({ where: async () => [user] }) }),
      update: () => ({ set: (v: Record<string, unknown>) => ({ where: () => ({ returning: async () => [Object.assign(user, v)] }) }) }),
    },
  };
  const stored: { id: string; url: string; kind: string }[] = [];
  const media = {
    bytesByUrl: async () => pic(),
    storeImage: async (_u: string, kind: string) => {
      const id = `00000000-0000-4000-8000-0000000000${String(stored.length).padStart(2, '0')}`;
      const m = { id, url: `https://x/${kind}-${stored.length}.png`, kind };
      stored.push(m);
      return m;
    },
    getOwned: async (_u: string, id: string, kind: string) => stored.find((m) => m.id === id && m.kind === kind) ?? null,
  };
  const prompts: { prompt: string; refs: number }[] = [];
  let running = 0;
  let peak = 0;
  let refused = false;
  let peakAfter = 0;
  const painter = {
    name: 'fake',
    generate: async (prompt: string, i: number, refs: unknown[] = []) => {
      prompts.push({ prompt, refs: refs.length });
      const n = prompts.length;
      running++;
      peak = Math.max(peak, running);
      if (refused) peakAfter = Math.max(peakAfter, running);
      try {
        await new Promise((r) => setTimeout(r, 5));
        if (o.refuseAbove && running > o.refuseAbove) {
          refused = true;
          throw new Error('runware 400 [{"code":"concurrentRequestLimitExceeded"}]');
        }
      } finally {
        running--;
      }
      if (o.fail) throw new Error('painter down');
      if (o.failCalls?.includes(n)) throw new Error('painter hiccup');
      // the seed of a gacha look is its place in the planet (+10 when painted again): the 1st archetype always fails
      if (o.failFirst && i % 10 === 0 && prompt.startsWith('Rules first:')) throw new Error('painter refuses this one');
      if (o.same === 'always' || (o.same === 'once' && prompts.length === 1)) return { data: await pic(), mime: 'image/png' };
      return { data: await pic('#50e050'), mime: 'image/png' };
    },
  };
  let balance = o.balance ?? 88;
  const charged: string[] = [];
  const refunded: string[] = [];
  const ledger = {
    charge: async (_db: unknown, _u: string, kind: string) => {
      const price = MAKE_COST[kind as keyof typeof MAKE_COST];
      if (balance < price) throw Object.assign(new Error('NO_MANA'), { code: 'NO_MANA' });
      balance = Math.round((balance - price) * 10) / 10;
      charged.push(kind);
      return {
        repeat: false,
        refund: async () => {
          balance = Math.round((balance + price) * 10) / 10;
          refunded.push(kind);
        },
      };
    },
  };
  const cuts: string[] = [];
  const worn: string[] = [];
  const confirmed: boolean[] = [];
  const look = {
    // the shared checked cut-out (media/cutting.ts cutLadder) is LookService.cut: every picture of a round goes through it
    flatKey: async (img: { data: Buffer }) => img,
    cutOrNothing: async (img: { data: Buffer }, _out: number, key: string) => (cuts.push(key), o.badCut ? { png: null, record: 'colour:vision|model:vision|repaint:vision|repaint2:vision' } : { png: img.data, record: '' }),
    wearBati: async (_u: string, _cur: unknown, url: string) => (worn.push(`bati:${url}`), (user.batiImageUrl = url), {}),
    wearLook: async (_u: string, url: string) => (worn.push(`self:${url}`), (user.avatarUrl = url), {}),
    confirmFirstLook: async (_u: string, _o: string, atFix: boolean) => {
      confirmed.push(atFix);
      (user.onboardingJson as Record<string, string>)['look.confirmed'] = String(user.avatarUrl);
      balance = Math.round((balance - MAKE_COST.profileLook) * 10) / 10;
      return { me: {}, mana: MAKE_COST.profileLook };
    },
  };
  const cfg = o.gen ? { LOOK_GEN: o.gen, LOOK_SKIN_FILTER: 'off' } : undefined;
  const acPaints: { type: string; key: string; photo: boolean; wish: string }[] = [];
  const personas = o.ac
    ? {
        gachaOn: () => true,
        gachaPaint: async (a: { type: { id: string }; key: string; photo?: unknown; wish: string }) => (acPaints.push({ type: a.type.id, key: a.key, photo: !!a.photo, wish: a.wish }), { data: await pic('#5050e0'), mime: 'image/png' }),
      }
    : undefined;
  const s = new LookStepsService(db as never, media as never, painter as never, { name: 'mock' } as never, ledger as never, look as never, painter as never, cfg as never, personas as never);
  return { s, acPaints, user, prompts, charged, refunded, worn, confirmed, stored, cuts, balance: () => balance, peak: () => peak, peakAfterRefusal: () => peakAfter };
}

describe('{bati} の進化 (D03-S005b)', () => {
  it('each step is one picture from the picture before and takes one step’s mana from the gem', async () => {
    const t = make();
    const a = await t.s.step('u', { who: 'bati', wish: '翼を生やして' }, 'https://x');
    expect(a.mana).toBe(MAKE_COST.lookStep);
    expect(a.steps).toMatchObject({ used: 1, left: LOOK_STEP_MAX - 1, fixed: false, url: 'https://x/bati-0.png' });
    expect(t.charged).toEqual(['lookStep']);
    expect(t.prompts).toHaveLength(1);
    expect(t.prompts[0].prompt).toContain('"翼を生やして"');
    expect(t.prompts[0].refs).toBe(1);
    // painted on a key colour and cut out by the shared cut-out
    expect(t.prompts[0].prompt).toContain('chroma-key');
    expect(t.cuts).toHaveLength(1);
    const b = await t.s.step('u', { who: 'bati', wish: '色を水色に' }, 'https://x');
    expect(b.steps).toMatchObject({ used: 2, left: 2, url: 'https://x/bati-1.png' });
    expect(t.charged).toEqual(['lookStep', 'lookStep']);
    expect(t.balance()).toBe(88 - 2 * MAKE_COST.lookStep);
    // nothing of the account changes while the round is open
    expect(t.user.batiImageUrl).toBe('https://x/bati-born.png');
    expect(t.worn).toEqual([]);
  });

  it('〔↶ ひとつ前の姿にもどす〕: the picture before again — nothing painted, nothing given back, the count stays', async () => {
    const t = make();
    await expect(t.s.back('u', 'bati')).rejects.toMatchObject({ response: { error: { code: 'LOOK_STEPS_NO_BACK' } } });
    await t.s.step('u', { who: 'bati', wish: '翼' }, 'https://x');
    await t.s.step('u', { who: 'bati', wish: '王冠' }, 'https://x');
    const b = await t.s.back('u', 'bati');
    expect(b).toMatchObject({ mana: 0, steps: { used: 2, left: 2, url: 'https://x/bati-0.png', canBack: true } });
    const b2 = await t.s.back('u', 'bati');
    // back to the look it was born with (the one worn)
    expect(b2.steps).toMatchObject({ used: 2, url: 'https://x/bati-born.png', canBack: false });
    expect(t.charged).toEqual(['lookStep', 'lookStep']);
    expect(t.refunded).toEqual([]);
    expect(t.prompts).toHaveLength(2);
    // deciding now wears nothing new
    await t.s.fix('u', 'bati', 'https://x');
    expect(t.worn).toEqual([]);
  });

  it('four steps at most: the fifth is refused, nothing charged, nothing painted', async () => {
    const t = make();
    expect(LOOK_STEP_MAX).toBe(4);
    for (let k = 0; k < LOOK_STEP_MAX; k++) await t.s.step('u', { who: 'bati', wish: `その${k}` }, 'https://x');
    expect(stepsOf(t.user as never, 'bati').used).toBe(4);
    expect(t.charged).toHaveLength(4);
    expect(t.balance()).toBe(Math.round((88 - 4 * MAKE_COST.lookStep) * 10) / 10);
    await expect(t.s.step('u', { who: 'bati', wish: 'もう一回' }, 'https://x')).rejects.toMatchObject({ response: { error: { code: 'LOOK_STEPS_DONE' } } });
    expect(t.charged).toHaveLength(4);
    expect(t.prompts).toHaveLength(4);
  });

  it('a step that could not be painted gives its mana back and does not count', async () => {
    const t = make({ fail: true });
    await expect(t.s.step('u', { who: 'bati', wish: '翼' }, 'https://x')).rejects.toThrow();
    expect(t.charged).toEqual(['lookStep']);
    expect(t.refunded).toEqual(['lookStep']);
    expect(t.balance()).toBe(88);
    expect(stepsOf(t.user as never, 'bati').used).toBe(0);
  });

  it('a picture no try cut cleanly is never shown: the mana goes back, the step does not count, 「もういちど」', async () => {
    const t = make({ badCut: true });
    await expect(t.s.step('u', { who: 'bati', wish: '翼' }, 'https://x')).rejects.toMatchObject({ response: { error: { code: 'LOOK_CUT_FAILED', message: 'うまく描けなかった……もういちど' } } });
    expect(t.charged).toEqual(['lookStep']);
    expect(t.refunded).toEqual(['lookStep']);
    expect(t.balance()).toBe(88);
    expect(stepsOf(t.user as never, 'bati')).toMatchObject({ used: 0, url: null });
    expect(t.stored).toEqual([]);
    // a gacha pull the same: none cut cleanly → nothing shown, nothing counted (a pull is free anyway)
    const none = await t.s.gacha('u', { wish: '銀色の髪の旅人', planet: 'earth', colour: 'red' }, 'https://x');
    expect(none).toEqual({ candidates: [], pulls: 0 });
    expect(t.balance()).toBe(88);
  });

  it('no mana: refused before anything is painted', async () => {
    const t = make({ balance: 0.3 });
    await expect(t.s.step('u', { who: 'bati', wish: '翼' }, 'https://x')).rejects.toThrow('NO_MANA');
    expect(t.prompts).toHaveLength(0);
  });

  it('words or a picture are needed; 〔{bati}の姿はこれだ〕 wears the last picture and closes the round', async () => {
    const t = make();
    await expect(t.s.step('u', { who: 'bati', wish: '' }, 'https://x')).rejects.toThrow();
    await t.s.step('u', { who: 'bati', wish: '王冠' }, 'https://x');
    const f = await t.s.fix('u', 'bati', 'https://x');
    expect(f.mana).toBe(0);
    expect(f.steps).toMatchObject({ used: 1, fixed: true });
    expect(t.worn).toEqual(['bati:https://x/bati-0.png']);
    await expect(t.s.step('u', { who: 'bati', wish: 'もう一回' }, 'https://x')).rejects.toThrow();
    expect(t.charged).toEqual(['lookStep']);
  });
});

// {bati}'s round is open during day 2 of the journey and for an Obolo Order member — past day 2 a resident's is closed
// even when it was never decided on day 2 (it could otherwise be stepped on for ever after)
describe('the reference picture (client 2026-11-29: 「参照画像を見せる」 → which part)', () => {
  const image = { mime: 'image/jpeg' as const, data: 'x'.repeat(200) };
  it('with a picture and its part: the picture goes to the painter as a second reference, the prompt takes only that part', async () => {
    const t = make({ media: true });
    t.user.avatarUrl = 'https://x/look.png';
    const r = await t.s.step('u', { who: 'self', wish: '', image, part: 'この髪型' }, 'https://x');
    expect(r.steps.used).toBe(1);
    expect(t.prompts[0].refs).toBe(2);
    expect(t.prompts[0].prompt).toContain('Use only the "この髪型" from the second image.');
    // never stored: only the painted, cut-out step is
    expect(t.stored).toHaveLength(1);
    const b = await t.s.step('u', { who: 'bati', wish: '翼を生やして', image, part: 'この服の色' }, 'https://x');
    expect(b.steps.used).toBe(1);
    expect(t.prompts[1].prompt).toContain('"翼を生やして"');
    expect(t.prompts[1].prompt).toContain('Use only the "この服の色" from the second image.');
  });
  it('without a picture: one reference (the look now), no part clause — a part alone is ignored', async () => {
    const t = make({ media: true });
    await t.s.step('u', { who: 'bati', wish: '色を水色に', part: 'この髪型' }, 'https://x');
    expect(t.prompts[0].refs).toBe(1);
    expect(t.prompts[0].prompt).not.toContain('second image');
  });
  it('refused (403 PHOTO_NOT_ALLOWED) when pictures may not be used: no agreement, or under 13 — nothing charged or painted', async () => {
    for (const o of [{}, { child: true }]) {
      const t = make(o);
      t.user.avatarUrl = 'https://x/look.png';
      await expect(t.s.step('u', { who: 'self', wish: '', image, part: 'この髪型' }, 'https://x')).rejects.toMatchObject({ response: { error: { code: 'PHOTO_NOT_ALLOWED' } } });
      await expect(t.s.step('u', { who: 'bati', wish: '翼を', image }, 'https://x')).rejects.toMatchObject({ response: { error: { code: 'PHOTO_NOT_ALLOWED' } } });
      expect(t.charged).toEqual([]);
      expect(t.prompts).toEqual([]);
    }
  });
});

describe('{bati} の進化: who may', () => {
  const locked = { response: { error: { code: 'BATI_LOOK_LOCKED' } } };

  it('a resident past day 2 whose round was never decided: step, back and fix are refused (403), nothing charged or painted', async () => {
    const t = make({ journeyDay: 2 });
    await t.s.step('u', { who: 'bati', wish: '翼' }, 'https://x');
    await t.s.step('u', { who: 'bati', wish: '王冠' }, 'https://x');
    // day 2 passed without 〔{bati}の姿はこれだ〕
    t.user.journeyDay = 3;
    expect(stepsOf(t.user as never, 'bati')).toMatchObject({ used: 2, fixed: false });
    await expect(t.s.step('u', { who: 'bati', wish: 'もう一回' }, 'https://x')).rejects.toMatchObject({ status: 403, ...locked });
    await expect(t.s.back('u', 'bati')).rejects.toMatchObject({ status: 403, ...locked });
    await expect(t.s.fix('u', 'bati', 'https://x')).rejects.toMatchObject({ status: 403, ...locked });
    expect(t.charged).toEqual(['lookStep', 'lookStep']);
    expect(t.prompts).toHaveLength(2);
    expect(t.worn).toEqual([]);
    expect(t.user.batiImageUrl).toBe('https://x/bati-born.png');
    expect(stepsOf(t.user as never, 'bati')).toMatchObject({ used: 2, fixed: false, url: 'https://x/bati-1.png' });
  });

  it('day 2 lived to its end counts as past it; a later day and the finished journey too', async () => {
    for (const day of [{ journeyDay: 2, done: true }, { journeyDay: 5, done: false }, { journeyDay: 12, done: false }]) {
      const t = make({ journeyDay: day.journeyDay });
      if (day.done) t.user.journeyCompletedAt = new Date();
      await expect(t.s.step('u', { who: 'bati', wish: '翼' }, 'https://x')).rejects.toMatchObject(locked);
      expect(t.charged).toEqual([]);
    }
  });

  it('a round decided on day 2 stays decided: 〔fix〕 again answers as before, a step is refused with the lock', async () => {
    const t = make({ journeyDay: 2 });
    await t.s.step('u', { who: 'bati', wish: '王冠' }, 'https://x');
    await t.s.fix('u', 'bati', 'https://x');
    t.user.journeyDay = 4;
    const again = await t.s.fix('u', 'bati', 'https://x');
    expect(again.steps).toMatchObject({ fixed: true });
    await expect(t.s.step('u', { who: 'bati', wish: 'もう一回' }, 'https://x')).rejects.toMatchObject(locked);
    expect(t.worn).toEqual(['bati:https://x/bati-0.png']);
  });

  it('a member whose subscription ended is a resident again', async () => {
    const t = make({ journeyDay: 12, member: true });
    t.user.subscriptionStatus = 'canceled';
    await expect(t.s.step('u', { who: 'bati', wish: '翼' }, 'https://x')).rejects.toMatchObject(locked);
  });

  it('an Obolo Order member steps, goes back and decides on any day', async () => {
    const t = make({ journeyDay: 12, member: true });
    await t.s.open('u', 'bati');
    await t.s.step('u', { who: 'bati', wish: '翼' }, 'https://x');
    await t.s.step('u', { who: 'bati', wish: '王冠' }, 'https://x');
    const b = await t.s.back('u', 'bati');
    expect(b.steps.url).toBe('https://x/bati-0.png');
    const f = await t.s.fix('u', 'bati', 'https://x');
    expect(f.steps.fixed).toBe(true);
    expect(t.worn).toEqual(['bati:https://x/bati-0.png']);
  });

  it('one’s own round: a resident past day 2 with a look is refused step, back and fix (LOOK_LOCKED), confirmed by the day alone', async () => {
    // never confirmed at the bowl of water, but day 2 is over: the look they have is the look (membership.ts lookConfirmed)
    const t = make({ journeyDay: 2 });
    t.user.avatarUrl = 'https://x/look.png';
    t.user.onboardingJson = { 'steps.self': JSON.stringify({ used: 2, fixed: false, url: 'https://x/avatar-9.png', back: ['https://x/avatar-8.png'] }) };
    t.user.journeyDay = 3;
    const own = { status: 403, response: { error: { code: 'LOOK_LOCKED' } } };
    await expect(t.s.step('u', { who: 'self', wish: '髪を青に' }, 'https://x')).rejects.toMatchObject(own);
    await expect(t.s.back('u', 'self')).rejects.toMatchObject(own);
    await expect(t.s.fix('u', 'self', 'https://x')).rejects.toMatchObject(own);
    expect(t.charged).toEqual([]);
    expect(t.worn).toEqual([]);
    expect(t.user.avatarUrl).toBe('https://x/look.png');
  });
});

describe('{name} の姿 — the planet gacha (D03-S004, client 2026-12-01)', () => {
  it('ALL 8 archetypes of the chosen planet, in the chosen colour, painted and cut at once, each handed over as it is ready; free; the one chosen is confirmed with the profile look’s mana', async () => {
    const t = make();
    const seen: string[] = [];
    const one = await t.s.gacha('u', { wish: '銀色の髪の旅人', planet: 'neptune', colour: 'green' }, 'https://x', false, (c) => seen.push(c.archetype));
    expect(one.candidates).toHaveLength(8);
    expect(one.candidates.map((c) => c.archetype)).toEqual(gachaArchetypesOf('neptune').map((a) => a.id));
    expect([...seen].sort()).toEqual(one.candidates.map((c) => c.archetype).sort());
    expect(one).toMatchObject({ pulls: 1 });
    expect(one).not.toHaveProperty('mana');
    expect(t.charged).toEqual([]);
    // the rules first, the colour slot, the words instead of a photo, a key that is not the costume's green
    expect(t.prompts).toHaveLength(8);
    expect(t.prompts.every((p) => p.prompt.startsWith('Rules first:') && p.prompt.includes('fresh leaf green (#3FA65B)') && p.prompt.includes('銀色の髪の旅人') && !p.prompt.includes('chroma-key green'))).toBe(true);
    expect(t.prompts.every((p) => p.refs === 0)).toBe(true);
    expect(t.cuts).toHaveLength(8);
    expect(t.cuts.every((k) => k !== 'green')).toBe(true);
    expect(t.stored.every((m) => m.kind === 'avatar')).toBe(true);
    // all 8 asked at once (the pool's 8)
    expect(t.peak()).toBe(8);
    // choose one → it is the round's picture → decided: worn and confirmed (the first look: confirmFirstLook)
    await t.s.base('u', one.candidates[5].id);
    const f = await t.s.fix('u', 'self', 'https://x');
    expect(t.worn).toEqual([`self:${one.candidates[5].url}`]);
    expect(t.confirmed).toEqual([true]);
    expect(f.mana).toBe(MAKE_COST.profileLook);
    expect(f.steps.fixed).toBe(true);
    expect(t.balance()).toBe(Math.round((88 - MAKE_COST.profileLook) * 10) / 10);
  });

  it('client 2026-12-08 (LOOK_GEN=v3): the 8 looks with the animal, empty hands, 4.5 heads with the silhouette as the last reference; the animal kept on the account', async () => {
    const t = make({ gen: 'v3' });
    expect(t.s.gachaGen()).toBe('v3');
    const r = await t.s.gacha('u', { wish: '銀色の髪の旅人', planet: 'neptune', colour: 'blue', animal: 'fox' }, 'https://x');
    expect(r.gen).toBe('v3');
    expect(r.candidates.map((c) => c.archetype)).toEqual(gachaV3ArchetypesOf('neptune').map((a) => a.id));
    expect(t.prompts).toHaveLength(8);
    expect(t.prompts.every((p) => p.prompt.startsWith('Rules:') && p.prompt.includes('EMPTY HANDS') && p.prompt.includes('clearly a fox') && p.prompt.includes('EXACTLY 4.5 heads') && p.prompt.includes('grey silhouette'))).toBe(true);
    // no photo: the silhouette is the only reference
    expect(t.prompts.every((p) => p.refs === 1)).toBe(true);
    expect((t.user.onboardingJson as Record<string, string>)[LOOK_ANIMAL_KEY]).toBe('fox');
    // the 6–7-head comparison body: no silhouette
    const tall = make({ gen: 'v3' });
    await tall.s.gacha('u', { wish: '旅人', planet: 'earth', colour: 'white', animal: 'rabbit', body: 'tall' }, 'https://x');
    expect(tall.prompts.every((p) => p.refs === 0 && p.prompt.includes('6.5 heads'))).toBe(true);
    // v2 still the v2 designs, and no animal kept
    const v2 = make({ gen: 'v2' });
    expect(v2.s.gachaGen()).toBe('v2');
    const r2 = await v2.s.gacha('u', { wish: '旅人', planet: 'earth', colour: 'white', animal: 'rabbit' }, 'https://x');
    expect(r2.gen).toBe('v2');
    expect(r2.candidates.every((c) => c.archetype.includes('-v2-'))).toBe(true);
    expect((v2.user.onboardingJson as Record<string, string>)[LOOK_ANIMAL_KEY]).toBeUndefined();
  });

  it('client 2026-12-09 (LOOK_GEN=v1plus): the curated designs of the lean, the colour as an accent only, places 0–7; every planet is curated now (the other seven, 2026-12-09)', async () => {
    const t = make({ gen: 'v1plus' });
    expect(t.s.gachaGen()).toBe('v1plus');
    const r = await t.s.gacha('u', { wish: '黒髪の高校生', planet: 'saturn', colour: 'red', lean: 'cool' }, 'https://x');
    expect(r.gen).toBe('v1plus');
    expect(r.candidates.map((c) => c.archetype)).toEqual(gachaV1plusArchetypesOf('saturn', 'cool').map((a) => a.id));
    expect(r.candidates.every((c) => c.archetype.startsWith('saturn-p-m-'))).toBe(true);
    expect(r.candidates.map((c) => c.place).sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(t.prompts).toHaveLength(8);
    expect(t.prompts.every((p) => p.prompt.includes('ONLY an accent') && p.prompt.includes('6.5 heads') && p.prompt.includes('ONE SOLID SILHOUETTE'))).toBe(true);
    // mix: four of each lean
    const m = make({ gen: 'v1plus' });
    const rm = await m.s.gacha('u', { wish: '旅人', planet: 'earth', colour: 'white', lean: 'mix' }, 'https://x');
    expect(rm.candidates.filter((c) => c.archetype.startsWith('earth-p-m-'))).toHaveLength(4);
    expect(rm.candidates.filter((c) => c.archetype.startsWith('earth-p-f-'))).toHaveLength(4);
    // the other seven planets are curated too (2026-12-09): Mars gives its own v1plus designs
    const v = make({ gen: 'v1plus' });
    const rv = await v.s.gacha('u', { wish: '旅人', planet: 'mars', colour: 'red', lean: 'cool' }, 'https://x');
    expect(rv.candidates.map((c) => c.archetype)).toEqual(gachaV1plusArchetypesOf('mars', 'cool').map((a) => a.id));
    expect(rv.candidates.every((c) => c.archetype.startsWith('mars-p-m-'))).toBe(true);
  });

  it('a photo is the reference of all 8; refused for an account whose photo may not be used (the words instead)', async () => {
    const photo = { mime: 'image/jpeg' as const, data: Buffer.from('jpeg'.repeat(60)).toString('base64') };
    const t = make();
    await expect(t.s.gacha('u', { photo, planet: 'earth', colour: 'red' }, 'https://x')).rejects.toMatchObject({ response: { error: { code: 'PHOTO_NOT_ALLOWED' } } });
    expect(t.prompts).toHaveLength(0);
    const ok = make({ media: true });
    await ok.s.gacha('u', { photo, planet: 'earth', colour: 'red' }, 'https://x');
    expect(ok.prompts.map((p) => p.refs)).toEqual([1, 1, 1, 1, 1, 1, 1, 1]);
    expect(ok.prompts.every((p) => p.prompt.includes('attached photo'))).toBe(true);
  });

  it('a look that failed is painted once more; failed again it is left out', async () => {
    // the 2nd and the 3rd call fail once each (painted again: 8 come); a look whose two tries both fail is left out
    const t = make({ failCalls: [2, 3] });
    const r = await t.s.gacha('u', { wish: '旅人', planet: 'mars', colour: 'blue' }, 'https://x');
    expect(r.candidates).toHaveLength(8);
    expect(t.prompts).toHaveLength(10);
    const u = make({ failFirst: true });
    const r2 = await u.s.gacha('u', { wish: '旅人', planet: 'mars', colour: 'blue' }, 'https://x');
    expect(r2.candidates).toHaveLength(7);
    expect(u.prompts).toHaveLength(9);
  });

  it('Runware refuses the burst of 8: the pool narrows to 4 and the refused ones are asked again', async () => {
    const t = make({ refuseAbove: 4 });
    const r = await t.s.gacha('u', { wish: '旅人', planet: 'venus', colour: 'omakase' }, 'https://x');
    expect(r.candidates).toHaveLength(8);
    expect(t.peakAfterRefusal()).toBeLessThanOrEqual(4);
  });

  it('free, but a resident has three pulls; a pull that brought nothing is not counted', async () => {
    const bad = make({ badCut: true });
    const r = await bad.s.gacha('u', { wish: '旅人', planet: 'mars', colour: 'blue' }, 'https://x');
    expect(r).toEqual({ candidates: [], pulls: 0 });
    expect(bad.charged).toEqual([]);
    expect(bad.prompts).toHaveLength(16); // each painted twice
    const t = make();
    for (let k = 1; k <= 3; k++) expect((await t.s.gacha('u', { wish: '旅人', planet: 'mars', colour: 'blue' }, 'https://x')).pulls).toBe(k);
    const painted = t.prompts.length;
    await expect(t.s.gacha('u', { wish: '旅人', planet: 'mars', colour: 'blue' }, 'https://x')).rejects.toMatchObject({ status: 409, response: { error: { code: 'LOOK_GACHA_DONE' } } });
    expect(t.prompts).toHaveLength(painted);
    expect(t.charged).toEqual([]);
    // the operator's admin token lifts it
    expect((await t.s.gacha('u', { wish: '旅人', planet: 'mars', colour: 'blue' }, 'https://x', true)).pulls).toBe(4);
  });

  it('after it is confirmed a resident’s look stays as it is; an Obolo Order member opens a new round', async () => {
    const r = make({ confirmed: true, journeyDay: 4 });
    await expect(r.s.step('u', { who: 'self', wish: '髪を青に' }, 'https://x')).rejects.toMatchObject({ response: { error: { code: 'LOOK_LOCKED' } } });
    await expect(r.s.open('u', 'self')).rejects.toMatchObject({ response: { error: { code: 'LOOK_LOCKED' } } });
    expect(r.charged).toEqual([]);

    const m = make({ confirmed: true, journeyDay: 12, member: true });
    const o = await m.s.open('u', 'self');
    expect(o.steps).toMatchObject({ used: 0, left: 4, fixed: false, url: 'https://x/look.png' });
    await m.s.step('u', { who: 'self', wish: 'マントを着せて' }, 'https://x');
    const f = await m.s.fix('u', 'self', 'https://x');
    // the same scheme after joining: each step's mana, then the profile look's as a normal charge
    expect(m.charged).toEqual(['lookStep', 'profileLook']);
    expect(f.mana).toBe(MAKE_COST.profileLook);
    expect(m.confirmed).toEqual([]);
  });
  it('M-R340: a try that failed is not paid for — after 「もういちど」 only the try that worked is charged; a member’s 〔この姿にする〕 that could not be worn gives its mana back', async () => {
    // a step whose picture was never cut cleanly, then the same step again once it works
    const t = make({ badCut: true });
    await expect(t.s.step('u', { who: 'bati', wish: '翼' }, 'https://x')).rejects.toMatchObject({ response: { error: { code: 'LOOK_CUT_FAILED' } } });
    await expect(t.s.step('u', { who: 'bati', wish: '翼' }, 'https://x')).rejects.toMatchObject({ response: { error: { code: 'LOOK_CUT_FAILED' } } });
    expect(t.balance()).toBe(88);
    expect(stepsOf(t.user as never, 'bati').used).toBe(0);
    (t.s as unknown as { look: { cutOrNothing: unknown } }).look.cutOrNothing = async (img: { data: Buffer }) => ({ png: img.data, record: '' });
    const ok = await t.s.step('u', { who: 'bati', wish: '翼' }, 'https://x');
    expect(ok.steps.used).toBe(1);
    expect(t.balance()).toBe(Math.round((88 - MAKE_COST.lookStep) * 10) / 10);
    expect(t.charged).toEqual(['lookStep', 'lookStep', 'lookStep']);
    expect(t.refunded).toEqual(['lookStep', 'lookStep']);

    // an Obolo Order member decides a new look, wearing it fails: the profile look's mana goes back, the round stays open
    const m = make({ confirmed: true, journeyDay: 12, member: true });
    await m.s.open('u', 'self');
    await m.s.step('u', { who: 'self', wish: 'マントを着せて' }, 'https://x');
    const look = (m.s as unknown as { look: { wearLook: unknown } }).look;
    const wear = look.wearLook;
    look.wearLook = async () => {
      throw new Error('storage down');
    };
    const before = m.balance();
    await expect(m.s.fix('u', 'self', 'https://x')).rejects.toThrow('storage down');
    expect(m.balance()).toBe(before);
    expect(m.refunded).toEqual(['profileLook']);
    expect(stepsOf(m.user as never, 'self').fixed).toBe(false);
    look.wearLook = wear;
    const f = await m.s.fix('u', 'self', 'https://x');
    expect(f.mana).toBe(MAKE_COST.profileLook);
    expect(m.balance()).toBe(Math.round((before - MAKE_COST.profileLook) * 10) / 10);
  });
});

describe('the own look’s steps (client 2026-11-30, R28 playtest)', () => {
  const own = (o: Parameters<typeof make>[0] = {}) => {
    const t = make(o);
    t.user.avatarUrl = 'https://x/look.png';
    return t;
  };
  it('an ordinary bold wish is painted (「筋肉ムキムキにしてほしい」, a sword, a scar)', async () => {
    const t = own();
    for (const wish of ['筋肉ムキムキにしてほしい', '剣を持たせて', '頬に傷あとをつけて']) await t.s.step('u', { who: 'self', wish }, 'https://x');
    expect(t.charged).toEqual(['lookStep', 'lookStep', 'lookStep']);
    expect(t.prompts[0].prompt).toMatch(/^Edit the first image/);
    expect(t.prompts[0].prompt).toContain('"筋肉ムキムキにしてほしい"');
    expect(t.prompts[0].prompt).not.toContain('no weapons');
  });
  it('a real problem is refused with OBOLON’s reason and another way to say it — nothing charged or painted', async () => {
    const t = own();
    const tries: [string, string][] = [
      ['血まみれにして', '血やケガ'],
      ['セクシーな水着にして', '肌を見せる'],
      ['ピカチュウの格好にして', 'ほかの作品'],
      ['大谷翔平にそっくりにして', '本当にいる人'],
    ];
    for (const [wish, why] of tries) {
      const e = (await t.s.step('u', { who: 'self', wish }, 'https://x').catch((x: unknown) => x)) as { getStatus(): number; getResponse(): { error: { code: string; message: string } } };
      expect(e.getStatus()).toBe(422);
      expect(e.getResponse().error.code).toBe('MODERATION');
      expect(e.getResponse().error.message).toContain(why);
      expect(e.getResponse().error.message).toMatch(/言って|伝えて|できるぞ/);
    }
    expect(t.charged).toEqual([]);
    expect(t.prompts).toEqual([]);
  });
  it("{bati}'s round keeps {bati}'s rules (a sword is refused there)", async () => {
    const t = make();
    const e = (await t.s.step('u', { who: 'bati', wish: '剣を持たせて' }, 'https://x').catch((x: unknown) => x)) as { getStatus(): number };
    expect(e.getStatus()).toBe(422);
  });
  it('a picture that came back unchanged is painted once more, stronger — one charge', async () => {
    const t = own({ same: 'once' });
    const r = await t.s.step('u', { who: 'self', wish: '金髪にしてほしい' }, 'https://x');
    expect(r.steps.used).toBe(1);
    expect(t.prompts).toHaveLength(2);
    expect(t.prompts[0].prompt).toContain('clearly visible');
    expect(t.prompts[1].prompt).toContain('big, bold and obvious');
    expect(t.charged).toEqual(['lookStep']);
    expect(t.refunded).toEqual([]);
  });
  it('unchanged twice: never paid for, the step does not count, OBOLON asks to say it another way', async () => {
    const t = own({ same: 'always' });
    const e = (await t.s.step('u', { who: 'self', wish: '金髪にしてほしい' }, 'https://x').catch((x: unknown) => x)) as { getStatus(): number; getResponse(): { error: { code: string; message: string } } };
    expect(e.getStatus()).toBe(422);
    expect(e.getResponse().error.code).toBe('LOOK_NO_CHANGE');
    expect(e.getResponse().error.message).toContain('くわしく');
    expect(t.prompts).toHaveLength(2);
    expect(t.refunded).toEqual(['lookStep']);
    expect(t.balance()).toBe(88);
    expect(stepsOf(t.user as never, 'self').used).toBe(0);
  });
});

describe('the AC persona gacha (client 2026-12-12, generation ac behind its switch)', () => {
  it('paints the planet’s AC types on the AC painter, keys and cuts them like the others, and keeps which look is which type', async () => {
    const t = make({ ac: true, gen: 'v1plus' });
    expect(await t.s.gachaGenOf('u')).toBe('ac');
    const r = await t.s.gacha('u', { wish: '銀色の髪の旅人', planet: 'saturn', colour: 'red' }, 'https://x');
    expect(r.gen).toBe('ac');
    const types = acPersonaTypesOf('saturn').map((x) => x.id);
    expect(r.candidates.map((c) => c.archetype).sort()).toEqual([...types].sort());
    expect(t.prompts).toHaveLength(0);
    expect(t.acPaints).toHaveLength(types.length);
    // a green type on magenta, every other on green; no photo: the member's words
    for (const p of t.acPaints) expect(p.key).toBe(acPersonaTypesOf('saturn').find((x) => x.id === p.type)!.colour === 'green' ? 'magenta' : 'green');
    expect(t.acPaints.every((p) => !p.photo && p.wish === '銀色の髪の旅人')).toBe(true);
    const looks = JSON.parse((t.user.onboardingJson as Record<string, string>)[AC_LOOKS_KEY]) as Record<string, string>;
    expect(Object.keys(looks).sort()).toEqual(r.candidates.map((c) => c.url).sort());
    // the pick becomes the round's picture like any pulled look
    const b = await t.s.base('u', r.candidates[0].id);
    expect(b.steps.url).toBe(r.candidates[0].url);
  });
  it('off: the usual generation, and the AC looks of an older pull are forgotten', async () => {
    const t = make({ gen: 'v1plus' });
    (t.user.onboardingJson as Record<string, string>)[AC_LOOKS_KEY] = JSON.stringify({ old: 'test-bard' });
    expect(await t.s.gachaGenOf('u')).toBe('v1plus');
    await t.s.gacha('u', { wish: '旅人', planet: 'saturn', colour: 'red', lean: 'cool' }, 'https://x');
    expect((t.user.onboardingJson as Record<string, string>)[AC_LOOKS_KEY]).toBeUndefined();
  });
});
