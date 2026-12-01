import { BATI_MAX } from '@obolo/shared';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { MemoryKv } from '../infra/kv';
import { toMe } from '../users/users.service';
import { LookService } from './look.service';

// M-R215 / M-R217 / M-R218: three {bati} at most, the grown egg, the personality from the seed, the look's rules
async function grey() {
  return sharp(Buffer.from('<svg width="64" height="64"><rect width="64" height="64" fill="#808080"/></svg>')).png().toBuffer();
}

function make(over: Record<string, unknown> = {}, llmAnswer?: string) {
  const user: Record<string, unknown> = {
    id: 'u',
    journeyDay: 3,
    createdAt: new Date('2026-11-01T00:00:00Z'),
    onboardingJson: {},
    batiFood: null,
    batiImageUrl: null,
    batiName: null,
    batisJson: null,
    batiId: null,
    batiEggAt: null,
    ...over,
  };
  const db = {
    write: {
      select: () => ({ from: () => ({ where: async () => [user] }) }),
      update: () => ({ set: (v: Record<string, unknown>) => ({ where: () => ({ returning: async () => [Object.assign(user, v)] }) }) }),
    },
  };
  const media = { bytesByUrl: async () => grey(), storeImage: async () => ({ id: 'm', url: 'https://x/m.png' }), getOwned: async () => null };
  const prompts: string[] = [];
  const looks = { generate: async (p: string) => (prompts.push(p), { data: await grey(), mime: 'image/png' }) };
  const jobs: string[] = [];
  /** the charges taken whole (the birth picture, client 2026-11-27) */
  const whole: { kind: string; key: string }[] = [];
  const charged: string[] = [];
  const queue = { register: () => undefined, enqueue: async (name: string) => void jobs.push(name) };
  const llm = llmAnswer === undefined ? { name: 'mock', chat: async () => '' } : { name: 'fake', chat: async () => llmAnswer };
  const s = new LookService(db as never, media as never, looks as never, looks as never, { name: 'mock' } as never, new MemoryKv(), { charge: async (_db: unknown, _u: string, kind: string) => (charged.push(kind), { refund: async () => void charged.push(`refund:${kind}`) }), chargeWhole: async (_db: unknown, _u: string, kind: string, key: string) => (whole.push({ kind, key }), { price: 0, taken: 0, waiting: 0, repeat: false }) } as never, queue as never, llm as never);
  return { s, user, prompts, jobs, whole, charged };
}

/** a born {bati}, as the list keeps it */
const born = (id: string, name: string) => ({ id, name, egg: 'sun', seed: 'カレー', seedKind: 'food', personality: 'genki', self: 'ボク', call: '{neo}', catchphrase: 'だよ！', intro: '…', imageUrl: `https://x/${id}.png`, createdAt: '2026-11-01T00:00:00Z' });

describe("the first {bati}: the personality from the favourite food (M-R217)", () => {
  it('decides it at the egg, keeps the food as the seed, makes the small egg (88 days)', async () => {
    const { s, user } = make();
    const me = await s.egg('u', { food: 'たこ焼き', egg: 'moon' });
    // a 関西 food: 関西弁の子, or now and then 関西ギャルの子 (M-R227)
    expect(['kansai', 'galkansai']).toContain(me.bati?.personality);
    expect(me.bati?.egg).toBe('moon');
    expect(me.bati?.self).toBe('ウチ');
    expect(me.bati?.card).toMatchObject({ seed: 'たこ焼き', rare: false });
    expect(me.bati?.card?.trait).toBeTruthy();
    expect(me.batis).toHaveLength(1);
    // M-R231: the small egg hatches on the app's day 9 (not yet: the first journey is on day 3)
    expect(me.batiEgg).toMatchObject({ nth: 2, ready: false });
    void user;
  });

  it('M-R334: the sentence as said → only the food’s name is kept; client 2026-12-01: four forms hatch, one is picked, the birth is charged once then', async () => {
    const { s, user, whole, prompts } = make();
    // the checked cut-out passes (its own tests: expressions-cut.test.ts)
    (s as unknown as { cutOrNothing: unknown }).cutOrNothing = async (img: { data: Buffer }) => ({ png: img.data, record: '' });
    const me = await s.egg('u', { food: 'ゼロ時零分カレーだよ。', egg: 'moon' });
    expect(me.bati?.food).toBe('カレー');
    expect(me.bati?.card?.seed).toBe('カレー');
    expect(user.batiFood).toBe('カレー');
    // nothing is taken at the egg
    expect(whole).toEqual([]);
    const hatched = await s.hatch('u', 'https://x');
    // カレー has hand-made forms: their prompts are used as they are, four at once, the rules first
    expect(hatched.bati?.imageUrl).toBeNull();
    expect(hatched.bati?.forms?.map((f) => f.name)).toEqual(['カレードラゴン', 'カレーマントのごはんぐま', 'スプーンを持ったカレー妖精', '湯気のおばけ']);
    expect(prompts).toHaveLength(4);
    expect(prompts[0].startsWith('Rules: ONE single cute original mascot creature')).toBe(true);
    expect(prompts[0]).toContain('the food "カレー" itself');
    expect(prompts[0]).toContain('baby dragon');
    expect(prompts[0]).toContain('#0000FF');
    // the steam ghost is on magenta (its own key, M-R370)
    expect(prompts[3]).toContain('#FF00FF');
    // still nothing taken; a second hatch paints nothing
    expect(whole).toEqual([]);
    await s.hatch('u', 'https://x');
    expect(prompts).toHaveLength(4);
    await expect(s.pickForm('u', 'nope')).rejects.toMatchObject({ response: { error: { code: 'NOT_FOUND' } } });
    const born = await s.pickForm('u', 'curry-2');
    expect(born.bati?.imageUrl).toBe('https://x/m.png');
    expect(born.bati?.forms).toBeUndefined();
    expect(born.bati?.stand).toBe(false);
    expect(whole).toEqual([{ kind: 'batiBirth', key: `make:batiBirth:${me.bati?.id}` }]);
    // picked once: nothing more to pick, nothing more taken
    await expect(s.pickForm('u', 'curry-1')).rejects.toMatchObject({ response: { error: { code: 'NO_FORMS' } } });
    expect(whole).toHaveLength(1);
  });

  it('client 2026-12-01: a food without a preset gets four different shapes (no model: by its hash), named from the food', async () => {
    const { s, prompts } = make();
    (s as unknown as { cutOrNothing: unknown }).cutOrNothing = async (img: { data: Buffer }) => ({ png: img.data, record: '' });
    await s.egg('u', { food: 'おにぎり', egg: 'sun' });
    const hatched = await s.hatch('u', 'https://x');
    const forms = hatched.bati?.forms ?? [];
    expect(forms).toHaveLength(4);
    expect(new Set(forms.map((f) => f.shape)).size).toBe(4);
    for (const f of forms) expect(f.name).toContain('おにぎり');
    expect(prompts.every((p) => p.includes('the food "おにぎり" itself'))).toBe(true);
  });

  it('client 2026-11-27: nothing can be painted → the neutral food stand-in, nothing charged; the member has the forms painted later for the normal price', async () => {
    const { s, whole, prompts, charged } = make();
    let bad = true;
    (s as unknown as { cutOrNothing: unknown }).cutOrNothing = async (img: { data: Buffer }) => (bad ? { png: null, record: 'colour:vision' } : { png: img.data, record: '' });
    await s.egg('u', { food: 'カレー', egg: 'sun' });
    const born = await s.hatch('u', 'https://x');
    // each of the four tried twice, then the stand-in (a stored picture, marked) — never an old animal body edited
    expect(prompts).toHaveLength(8);
    expect(born.bati?.stand).toBe(true);
    expect(born.bati?.imageUrl).toBeTruthy();
    expect(born.bati?.forms).toBeUndefined();
    expect(whole).toEqual([]);
    expect(charged).toEqual([]);
    // later: still failing → the price is given back; then it works → charged once, the four to pick from
    await expect(s.retryBirth('u', 'https://x')).rejects.toMatchObject({ response: { error: { code: 'BIRTH_RETRY_FAILED' } } });
    expect(charged).toEqual(['batiBirth', 'refund:batiBirth']);
    bad = false;
    const again = await s.retryBirth('u', 'https://x');
    expect(again.bati?.forms).toHaveLength(4);
    expect(charged).toEqual(['batiBirth', 'refund:batiBirth', 'batiBirth']);
    const picked = await s.pickForm('u', 'curry-1');
    expect(picked.bati?.stand).toBe(false);
    // paid already: the pick takes nothing more
    expect(whole).toEqual([]);
    await expect(s.retryBirth('u', 'https://x')).rejects.toMatchObject({ response: { error: { code: 'NO_STAND_IN' } } });
  });

  it('the first is never rare (the bright group, M-R230); an unfit seed is asked again', async () => {
    const { s, jobs } = make({}, '{"personality":"butler","self":"私","call":"{neo}さま","catchphrase":"〜でございます","trait":"きれい好き","intro":"空気から生まれた、きれい好き。"}');
    const me = await s.egg('u', { food: '空気', egg: 'sun' });
    expect(me.bati?.card?.rare).toBe(false);
    expect(['gal', 'galfuwa', 'galane', 'galcool', 'galkansai', 'genki', 'amae', 'kansai']).toContain(me.bati?.personality);
    expect(jobs).not.toContain('bati.lines');
    const unfit = make({}, '{"ok":false}');
    await expect(unfit.s.egg('u', { food: 'なにか', egg: 'sun' })).rejects.toMatchObject({ response: { error: { code: 'SEED_REASK' } } });
  });

  it('a {bati} from before the list keeps working, with a personality that never changes', () => {
    const { user } = make({ batiFood: 'ラーメン', batiName: 'ポン', batiImageUrl: 'https://x/b.png' });
    const a = toMe(user as never);
    const b = toMe(user as never);
    expect(a.bati?.name).toBe('ポン');
    expect(a.bati?.personality).toBeDefined();
    expect(a.bati?.personality).toBe(b.bati?.personality);
    expect(a.batis).toHaveLength(1);
  });
});

describe('the grown egg and the three (M-R215 / M-R218)', () => {
  const one = { batiFood: 'カレー', batiName: 'ポン', batiImageUrl: 'https://x/b1.png', batiId: 'b1', batisJson: [born('b1', 'ポン')] };

  it('refuses the egg before it has grown', async () => {
    const { s } = make({ ...one, batiEggAt: new Date(Date.now() + 86_400_000) });
    await expect(s.hatchNew('u', { egg: 'moon', seed: '雨の音' })).rejects.toMatchObject({ response: { error: { code: 'EGG_NOT_READY' } } });
  });

  it('the second is born from a sound and comes into the chat; the first keeps its name and look', async () => {
    const { s, user } = make({ ...one, batiEggAt: new Date(Date.now() - 1000) });
    const me = await s.hatchNew('u', { egg: 'moon', seed: '雨の音' });
    expect(me.batis).toHaveLength(2);
    // never the first one's style (M-R227)
    expect(me.bati?.personality).not.toBe('genki');
    expect(me.bati?.card?.seed).toBe('雨の音');
    expect(me.batis?.find((b) => b.id === 'b1')).toMatchObject({ name: 'ポン', imageUrl: 'https://x/b1.png', active: false });
    // the third egg comes on day 16 (a week after day 9)
    expect(me.batiEgg).toMatchObject({ nth: 3, ready: false });
    void user;
  });

  it(`never more than ${BATI_MAX}: once three are born, no new egg`, async () => {
    const three = { ...one, batisJson: [born('b1', 'ポン'), born('b2', 'ピン'), born('b3', 'パン')], batiEggAt: new Date(Date.now() - 8 * 86_400_000) };
    const { s } = make(three);
    await expect(s.hatchNew('u', { egg: 'sun', seed: 'ありがとう' })).rejects.toMatchObject({ response: { error: { code: 'BATI_FULL' } } });
    const two = make({ ...one, batisJson: [born('b1', 'ポン'), born('b2', 'ピン')], batiEggAt: new Date(Date.now() - 8 * 86_400_000) });
    const me = await two.s.hatchNew('u', { egg: 'sun', seed: 'ありがとう' });
    expect(me.batis).toHaveLength(3);
    expect(me.batiEgg).toBeNull();
  });

  it('swaps which one is in the chat; 呼び方 and 一人称 are the only things that change', async () => {
    const { s, user } = make({ ...one, batisJson: [born('b1', 'ポン'), { ...born('b2', 'ピン'), personality: 'keigo', self: 'わたくし', call: '{neo}さま' }] });
    let me = await s.switchBati('u', 'b2');
    expect(user.batiName).toBe('ピン');
    expect(user.batiImageUrl).toBe('https://x/b2.png');
    // a retired style (敬語の子) is read as the nearest current one (M-R225)
    expect(me.bati?.personality).toBe('teinei');
    me = await s.batiSpeech('u', { call: 'たっくん', self: 'ぼく' });
    expect(me.bati?.callCustom).toBe('たっくん');
    expect(me.bati?.self).toBe('ぼく');
    expect(me.bati?.personality).toBe('teinei');
    me = await s.switchBati('u', 'b1');
    expect(me.bati?.name).toBe('ポン');
    expect(me.batis?.find((b) => b.id === 'b2')?.callCustom).toBe('たっくん');
  });
});

describe("{bati}'s look (M-R215)", () => {
  it('refuses a dress-up wish for a real person or another work, and passes the born look along', async () => {
    // (the operator's token: a resident's own dress-up is refused before the wish is read — restyle.test.ts)
    const { s, prompts } = make({ batiFood: 'カレー', batiName: 'ポン', batiImageUrl: 'https://x/now.png', batiId: 'b1', batisJson: [{ ...born('b1', 'ポン'), bornImageUrl: 'https://x/born.png' }] });
    await expect(s.restyle('u', 'ピカチュウにして', 'https://x', true)).rejects.toMatchObject({ response: { error: { code: 'MODERATION' } } });
    await expect(s.restyle('u', '有名な俳優にそっくり', 'https://x', true)).rejects.toMatchObject({ response: { error: { code: 'MODERATION' } } });
    expect(prompts).toEqual([]);
    await s.restyle('u', '水彩画のタッチで', 'https://x', true);
    expect(prompts[0]).toContain('second picture');
    expect(prompts[0]).toContain('must not resemble any real, existing person');
  }, 30_000);
});

import { MEMORY_PER_BATI } from '@obolo/shared';
import { BatiMemoryService } from './memory.service';

describe("what {bati} remembers (M-R222): only on the member's 「覚えといて」, five at most, never the forbidden things", () => {
  const base = { batiFood: 'カレー', batiName: 'ポン', batiImageUrl: 'https://x/b1.png', batiId: 'b1', batisJson: [born('b1', 'ポン'), born('b2', 'ピン')], onboardingJson: { birthYear: '1990' } };
  const memory = (over: Record<string, unknown> = {}) => {
    const { user } = make({ ...base, ...over });
    const db = {
      write: {
        select: () => ({ from: () => ({ where: async () => [user] }) }),
        update: () => ({ set: (v: Record<string, unknown>) => ({ where: () => ({ returning: async () => [Object.assign(user, v)] }) }) }),
      },
    };
    return { s: new BatiMemoryService(db as never, { name: 'mock' } as never), user };
  };

  it('keeps it on the {bati} in the chat only', async () => {
    const { s } = memory();
    expect((await s.remember('u', '金曜が曲の締め切り')).result).toBe('kept');
    const me = await s.add('u', '朝が弱い', 'b2');
    expect(me.bati?.memories?.map((p) => p.text)).toEqual(['金曜が曲の締め切り']);
    expect(me.batis).toHaveLength(2);
  });

  it('refuses what is never kept (stricter under 15), and the same thing twice', async () => {
    const { s } = memory();
    expect((await s.remember('u', '電話は090-1234-5678')).result).toBe('refused');
    await expect(s.add('u', '住所は東京都渋谷区1-2-3')).rejects.toMatchObject({ response: { error: { code: 'MEMORY_REFUSED' } } });
    expect((await s.remember('u', 'ゆうきくんと遊ぶのが好き')).result).toBe('kept');
    expect((await s.remember('u', 'ゆうきくんと遊ぶのが好き')).result).toBe('already');
    const child = memory({ onboardingJson: { birthYear: String(new Date().getFullYear() - 10) } });
    expect((await child.s.remember('u', 'ゆうきくんと遊ぶのが好き')).result).toBe('refused');
    expect(await child.s.callAs('u', 'さくら小学校のネオ')).toBe(false);
  });

  it(`${MEMORY_PER_BATI} at most: then 「どれか忘れてもいい？」; forgetting frees it`, async () => {
    const { s } = memory();
    for (const t of ['犬', '猫', '海', '山', '空']) expect((await s.remember('u', `${t}が好き`)).result).toBe('kept');
    expect((await s.remember('u', '星が好き')).result).toBe('full');
    await expect(s.add('u', '星が好き')).rejects.toMatchObject({ response: { error: { code: 'MEMORY_FULL', message: expect.stringContaining('忘れてもいい') } } });
    expect((await s.forget('u', {})).bati?.memories).toEqual([]);
    const kept = await s.add('u', '星が好き');
    expect((await s.forget('u', { memory: kept.bati!.memories![0].id })).bati?.memories).toEqual([]);
  });

  it('「〇〇って呼んで」 changes the 呼び方; the role changes (the first starts as なんでも)', async () => {
    const { s } = memory();
    const u = await s.callAs('u', 'ネオっち');
    expect(u && toMe(u).bati?.callCustom).toBe('ネオっち');
    expect((await s.role('u', { role: 'work' })).bati?.role).toBe('work');
  });
});

describe('「ねがいの子」 (M-R230) and the days the eggs hatch (M-R231)', () => {
  const two = { batiFood: 'カレー', batiName: 'ポン', batiImageUrl: 'https://x/b1.png', batiId: 'b1', batisJson: [born('b1', 'ポン'), { ...born('b2', 'ピン'), personality: 'cool' }] };
  it('the third hatches from a wish on day 16: its role from the words, no repeat of the others; a made style is rewritten at birth', async () => {
    const early = make({ ...two, batiEggAt: new Date(Date.now() - 3 * 86_400_000) });
    await expect(early.s.hatchNew('u', { egg: 'moon', seed: '英語の先生みたいな子' })).rejects.toMatchObject({ response: { error: { code: 'EGG_NOT_READY' } } });
    const { s, jobs } = make({ ...two, batiEggAt: new Date(Date.now() - 7 * 86_400_000 - 1000) });
    const me = await s.hatchNew('u', { egg: 'moon', seed: '英語の先生みたいな子' });
    expect(me.bati?.role).toBe('work');
    expect(me.bati?.card?.wish).toBe(true);
    expect(me.bati?.custom).toBeTruthy();
    expect(jobs).toContain('bati.lines');
    expect(me.batiEgg).toBeNull();
    const calm = make({ ...two, batiEggAt: new Date(Date.now() - 8 * 86_400_000) });
    const c = await calm.s.hatchNew('u', { egg: 'sun', seed: '仕事を手伝ってくれる、落ち着いた子' });
    // クール is the second's already: never twice
    expect(c.bati?.personality).not.toBe('cool');
    expect(c.bati?.role).toBe('work');
  });
  it('a wish for a lover, a real person or another work is refused (the first {bati} asks again)', async () => {
    const { s } = make({ ...two, batiEggAt: new Date(Date.now() - 8 * 86_400_000) });
    for (const w of ['恋人になってくれる子', '有名な俳優にそっくりな子', 'ドラえもんみたいな子'])
      await expect(s.hatchNew('u', { egg: 'sun', seed: w })).rejects.toMatchObject({ response: { error: { code: 'WISH_REFUSED', message: 'それは、ちょっとむずかしいかも！　ほかの言い方で、教えて！' } } });
  });
  it('the day after opens a day after the first journey ends (the Sun: day 11); the egg grows every day before it', () => {
    const { user } = make({ batiFood: 'カレー', batiName: 'ポン', batiImageUrl: 'https://x/b1.png', batiId: 'b1', batisJson: [born('b1', 'ポン')], journeyDay: 5 });
    const a = toMe(user as never).batiEgg!;
    expect(a).toMatchObject({ nth: 2, ready: false, readyAt: null });
    expect(a.growth).toBeCloseTo(3 / 10);
    // days 8–10 (the outer planets, M-R341) are journey days: finishing one is not the journey's end
    Object.assign(user, { journeyDay: 8, journeyCompletedAt: new Date(Date.now() - 25 * 3_600_000) });
    expect(toMe(user as never).batiEgg?.ready).toBe(false);
    Object.assign(user, { journeyDay: 11, journeyCompletedAt: new Date(Date.now() - 25 * 3_600_000) });
    expect(toMe(user as never).batiEgg?.ready).toBe(true);
    Object.assign(user, { journeyCompletedAt: new Date(Date.now() - 3_600_000) });
    expect(toMe(user as never).batiEgg?.ready).toBe(false);
  });
});

import { UsersService } from '../users/users.service';

describe('M-R231: an account already past the journey with no day 9 saved', () => {
  it('starts counting from its first open after the update: the 2nd egg the next morning, not at once', async () => {
    const { user } = make({ batiFood: 'カレー', batiName: 'ポン', batiImageUrl: 'https://x/b1.png', batiId: 'b1', batisJson: [born('b1', 'ポン')], journeyDay: 12, deletedAt: null });
    expect(toMe(user as never).batiEgg?.ready).toBe(false);
    const db = {
      write: {
        select: () => ({ from: () => ({ where: async () => [user] }) }),
        update: () => ({ set: (v: Record<string, unknown>) => ({ where: () => ({ returning: async () => [Object.assign(user, v)] }) }) }),
      },
    };
    const me = await new UsersService(db as never, {} as never).getMe('u');
    expect(me.batiEgg).toMatchObject({ nth: 2, ready: false });
    const at = (user.batiEggAt as Date).getTime() - Date.now();
    expect(at).toBeGreaterThan(23 * 3_600_000);
    expect(at).toBeLessThanOrEqual(24 * 3_600_000);
    // the next morning it is ready
    Object.assign(user, { batiEggAt: new Date(Date.now() - 1000) });
    expect(toMe(user as never).batiEgg?.ready).toBe(true);
  });
});
