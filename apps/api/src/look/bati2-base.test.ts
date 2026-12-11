import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { appSettings } from '../db/schema';
import { MemoryKv } from '../infra/kv';
import { LookService } from './look.service';

// client 2026-12-11 ({bati2} at ≤ ¥12 a birth, design/style-ac/bati2-lab2): the animal read into an English species, one
// base of that species painted once and kept for everyone, the four forms cheap edits of it
async function grey() {
  return sharp(Buffer.from('<svg width="64" height="64"><rect width="64" height="64" fill="#808080"/></svg>')).png().toBuffer();
}

function make(settings: Map<string, string>, speciesAnswer: string) {
  const user: Record<string, unknown> = {
    id: 'u',
    email: 'x@example.com',
    journeyDay: 12,
    createdAt: new Date('2026-11-01T00:00:00Z'),
    orderedAt: new Date('2026-11-08T00:00:00Z'),
    onboardingJson: {},
    batisJson: [],
    batiId: null,
  };
  const db = {
    write: {
      select: () => ({
        from: (t: unknown) => ({
          where: async () => (t === appSettings ? [...settings.entries()].map(([key, value]) => ({ key, value })) : [user]),
        }),
      }),
      insert: () => ({
        values: (v: { key: string; value: string }) => ({
          onConflictDoNothing: async () => {
            if (!settings.has(v.key)) settings.set(v.key, v.value);
          },
        }),
      }),
      update: () => ({ set: (v: Record<string, unknown>) => ({ where: () => ({ returning: async () => [Object.assign(user, v)] }) }) }),
    },
  };
  let n = 0;
  const media = { storeImage: async () => ({ id: 'm', url: `https://x/f${++n}.png` }) };
  const looks = { generate: async () => ({ data: await grey(), mime: 'image/png' }) };
  const edits: { prompt: string; refs: { data: Buffer }[] }[] = [];
  const ac = {
    name: 'ac',
    generate: async (prompt: string, _seed?: number, refs: { data: Buffer }[] = []) => {
      edits.push({ prompt, refs });
      return { data: await grey(), mime: 'image/png' };
    },
  };
  let based = 0;
  const base = {
    name: 'base',
    generate: async () => {
      based++;
      return { data: await grey(), mime: 'image/png' };
    },
  };
  const llm = { name: 'fake', chat: async () => speciesAnswer };
  const s = new LookService(db as never, media as never, looks as never, looks as never, llm as never, new MemoryKv(), {} as never, { register: () => undefined, enqueue: async () => undefined } as never);
  const w = s as unknown as Record<string, unknown>;
  w.cfg = { BATI_LOOK: 'ac' };
  w.bati2AcPainter = ac;
  w.bati2BasePainter = base;
  w.cutOrNothing = async (img: { data: Buffer }) => ({ png: img.data, record: '' });
  w.clean = async () => undefined;
  return { s, edits, based: () => based };
}

const SHARK = JSON.stringify({ en: 'shark', features: ['a tall dorsal fin', 'gill slits', 'a crescent tail fin'] });

describe('{bati2} species base (client 2026-12-11)', () => {
  it('paints the species base once, then every form is an edit of it — the next member reuses the base', async () => {
    const settings = new Map<string, string>();
    const a = make(settings, SHARK);
    await a.s.half2Forms('u', { egg: 'summer', animal: 'サメ' }, 'https://x');
    expect(a.based()).toBe(1);
    expect(settings.has('bati2-base:shark')).toBe(true);
    expect(a.edits).toHaveLength(4);
    for (const e of a.edits) {
      expect(e.prompt).toContain('The FIRST reference picture is the model of this creature: a shark');
      expect(e.prompt).toContain('a tall dorsal fin');
      expect(e.refs[0].data.equals(Buffer.from(settings.get('bati2-base:shark')!, 'base64'))).toBe(true);
    }
    // the four forms ask for four different vibes (and so four voices)
    expect(new Set(a.edits.map((e) => e.prompt.match(/NEW pose and expression — ([a-z]+)/)?.[1])).size).toBe(4);

    const b = make(settings, SHARK);
    await b.s.half2Forms('u', { egg: 'winter', animal: 'さめ' }, 'https://x');
    expect(b.based()).toBe(0);
    expect(b.edits.every((e) => e.prompt.includes('born from a winter egg'))).toBe(true);
  });

  it('the word not read: no base, the AC prompt with the member’s word', async () => {
    const settings = new Map<string, string>();
    const a = make(settings, 'not json');
    await a.s.half2Forms('u', { egg: 'winter', animal: 'もふもふ' }, 'https://x');
    expect(a.based()).toBe(0);
    expect(settings.size).toBe(0);
    expect(a.edits).toHaveLength(4);
    expect(a.edits[0].prompt).toContain('the animal named "もふもふ"');
  });
});
