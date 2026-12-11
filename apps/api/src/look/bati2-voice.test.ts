import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { MemoryKv } from '../infra/kv';
import { LookService } from './look.service';

// client 2026-12-11: {bati2}'s voice fits its look — each form's look is read once (one word), the picked form's voice is kept
async function grey() {
  return sharp(Buffer.from('<svg width="64" height="64"><rect width="64" height="64" fill="#808080"/></svg>')).png().toBuffer();
}

function make(perceive?: (n: number) => Promise<string>) {
  const user: Record<string, unknown> = {
    id: 'u',
    journeyDay: 12,
    createdAt: new Date('2026-11-01T00:00:00Z'),
    orderedAt: new Date('2026-11-08T00:00:00Z'),
    onboardingJson: {},
    batisJson: [{ id: 'b1', name: 'ポン', egg: 'moon', seed: 'カレー', seedKind: 'food', personality: 'genki', self: 'ボク', call: '{neo}', catchphrase: '', intro: '', imageUrl: 'https://x/b1.png', createdAt: '2026-11-01T00:00:00Z' }],
    batiId: 'b1',
  };
  const db = {
    write: {
      select: () => ({ from: () => ({ where: async () => [user] }) }),
      update: () => ({ set: (v: Record<string, unknown>) => ({ where: () => ({ returning: async () => [Object.assign(user, v)] }) }) }),
    },
  };
  let n = 0;
  const media = { storeImage: async () => ({ id: 'm', url: `https://x/f${++n}.png` }) };
  const looks = { generate: async () => ({ data: await grey(), mime: 'image/png' }) };
  let asked = 0;
  const llm = { name: 'fake', chat: async () => '', ...(perceive ? { perceive: async () => perceive(asked++) } : {}) };
  const s = new LookService(db as never, media as never, looks as never, looks as never, llm as never, new MemoryKv(), {} as never, { register: () => undefined, enqueue: async () => undefined } as never);
  (s as unknown as { cutOrNothing: unknown }).cutOrNothing = async (img: { data: Buffer }) => ({ png: img.data, record: '' });
  (s as unknown as { clean: unknown }).clean = async () => undefined;
  return { s, user, asked: () => asked };
}

const rec = (u: Record<string, unknown>) => (u.batisJson as { half2?: Record<string, unknown> }[]).find((r) => r.half2)!;

describe('{bati2} voice by look (client 2026-12-11)', () => {
  it('reads each form once and keeps the picked form’s voice, in the egg’s season', async () => {
    const answers = ['cute', 'cool', 'mystic', 'genki'];
    // round 2 (the voice audit): a score per voice — a clear winner each, whatever the form's lean
    const scores = (win: string) => JSON.stringify(Object.fromEntries(answers.map((a) => [a, a === win ? 5 : 1])));
    const { s, user, asked } = make(async (i) => scores(answers[i]));
    const me = await s.half2Forms('u', { egg: 'summer', animal: 'ねこ' }, 'https://x');
    expect(asked()).toBe(4);
    const forms = me.batis!.find((b) => b.half2)!.half2Forms!;
    expect(Object.values(rec(user).half2!.formVoices as object).sort()).toEqual(['cool', 'cute', 'genki', 'mystic']);
    const pick = forms[1];
    const style = (rec(user).half2!.formVoices as Record<string, string>)[pick.id];
    const born = await s.half2Pick('u', pick.id);
    expect(rec(user).half2!.voice).toBe(`summer-${['cute', 'cool', 'mystic', 'genki'].indexOf(style) + 1}-${style}`);
    expect(rec(user).half2!.formVoices).toBeUndefined();
    expect(born.batis!.find((b) => b.half2)!.half2Voice).toBe(rec(user).half2!.voice);
  });

  it('the model away or unclear: a fixed fallback of the season, and the birth still goes on', async () => {
    const { s, user } = make(async () => 'cute or cool');
    await s.half2Forms('u', { egg: 'winter', animal: 'おおかみ' }, 'https://x');
    expect(rec(user).half2!.formVoices).toEqual({});
    const me = await s.half2Pick('u', 'winter-2');
    expect(rec(user).half2!.voice).toMatch(/^winter-\d-(cute|cool|mystic|genki)$/);
    expect(me.batis!.find((b) => b.half2)!.half2Voice).toBe(rec(user).half2!.voice);
  });

  it('no vision model at all: still born, fallback voice', async () => {
    const { s, user } = make();
    await s.half2Forms('u', { egg: 'winter', animal: 'ペンギン' }, 'https://x');
    await s.half2Pick('u', 'winter-1');
    expect(rec(user).half2!.voice).toMatch(/^winter-/);
  });
});
