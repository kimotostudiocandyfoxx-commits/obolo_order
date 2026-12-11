import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { appSettings } from '../db/schema';
import { MemoryKv } from '../infra/kv';
import { BATI2_SPECIES_PRESETS, bati2CanonSpecies, bati2PresetOfWord } from './bati2-species';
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
  let asked = 0;
  const llm = {
    name: 'fake',
    chat: async () => {
      asked++;
      return speciesAnswer;
    },
  };
  const s = new LookService(db as never, media as never, looks as never, looks as never, llm as never, new MemoryKv(), {} as never, { register: () => undefined, enqueue: async () => undefined } as never);
  const w = s as unknown as Record<string, unknown>;
  w.cfg = { BATI_LOOK: 'ac' };
  w.bati2AcPainter = ac;
  w.bati2BasePainter = base;
  w.cutOrNothing = async (img: { data: Buffer }) => ({ png: img.data, record: '' });
  w.clean = async () => undefined;
  return { s, edits, based: () => based, asked: () => asked };
}

const ALPACA = JSON.stringify({ en: 'alpaca', features: ['a long fluffy neck', 'a woolly body', 'banana-shaped ears'] });

describe('{bati2} species base (client 2026-12-11)', () => {
  it('paints the species base once, then every form is an edit of it — the next member reuses the base', async () => {
    const settings = new Map<string, string>();
    const a = make(settings, ALPACA);
    await a.s.half2Forms('u', { egg: 'summer', animal: 'アルパカ' }, 'https://x');
    expect(a.based()).toBe(1);
    expect(settings.has('bati2-base:alpaca')).toBe(true);
    expect(a.edits).toHaveLength(4);
    for (const e of a.edits) {
      expect(e.prompt).toContain('The FIRST reference picture is the model of this creature: a alpaca');
      expect(e.prompt).toContain('a long fluffy neck');
      expect(e.refs[0].data.equals(Buffer.from(settings.get('bati2-base:alpaca')!, 'base64'))).toBe(true);
    }
    // the four forms ask for four different vibes (and so four voices)
    expect(new Set(a.edits.map((e) => e.prompt.match(/NEW pose and expression — ([a-z]+)/)?.[1])).size).toBe(4);

    const b = make(settings, ALPACA);
    await b.s.half2Forms('u', { egg: 'winter', animal: 'あるぱか' }, 'https://x');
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

  it('a popular animal: the preset (no language model) and its bundled base, nothing painted or kept', async () => {
    const settings = new Map<string, string>();
    const a = make(settings, 'unused');
    await a.s.half2Forms('u', { egg: 'summer', animal: 'ネコ' }, 'https://x');
    expect(a.asked()).toBe(0);
    expect(a.based()).toBe(0);
    expect(settings.size).toBe(0);
    const cat = readFileSync(resolve(__dirname, '../../assets/bati2-bases/cat.jpg'));
    expect(a.edits).toHaveLength(4);
    for (const e of a.edits) {
      expect(e.refs[0].data.equals(cat)).toBe(true);
      expect(e.prompt).toContain('pointed triangular ears');
    }
  });

  it('the language model’s other name for a preset animal lands on the same bundled base', async () => {
    const settings = new Map<string, string>();
    const a = make(settings, JSON.stringify({ en: 'Domestic Cat', features: ['whiskers'] }));
    await a.s.half2Forms('u', { egg: 'winter', animal: 'にゃーにゃ' }, 'https://x');
    expect(a.asked()).toBe(1);
    expect(a.based()).toBe(0);
    expect(a.edits[0].refs[0].data.equals(readFileSync(resolve(__dirname, '../../assets/bati2-bases/cat.jpg')))).toBe(true);
  });
});

describe('{bati2} popular species presets (client 2026-12-11)', () => {
  it('every preset has its bundled base, a unique file and English name, and features', () => {
    expect(BATI2_SPECIES_PRESETS.length).toBeGreaterThanOrEqual(30);
    expect(new Set(BATI2_SPECIES_PRESETS.map((p) => p.file)).size).toBe(BATI2_SPECIES_PRESETS.length);
    expect(new Set(BATI2_SPECIES_PRESETS.map((p) => p.en)).size).toBe(BATI2_SPECIES_PRESETS.length);
    for (const p of BATI2_SPECIES_PRESETS) {
      expect(p.features.length).toBeGreaterThanOrEqual(3);
      expect(readFileSync(resolve(__dirname, `../../assets/bati2-bases/${p.file}.jpg`)).length).toBeGreaterThan(10_000);
    }
  });

  it('the ways a member says them (kana, kanji, English) find the preset; a word not listed does not', () => {
    expect(bati2PresetOfWord('ねこ')?.en).toBe('cat');
    expect(bati2PresetOfWord('猫')?.en).toBe('cat');
    expect(bati2PresetOfWord('レッサーパンダ')?.en).toBe('red panda');
    expect(bati2PresetOfWord('ぱんだ')?.en).toBe('giant panda');
    expect(bati2PresetOfWord('ウーパールーパー')?.en).toBe('axolotl');
    expect(bati2PresetOfWord('カブトムシ')?.en).toBe('rhinoceros beetle');
    expect(bati2PresetOfWord('不死鳥')?.en).toBe('phoenix');
    expect(bati2PresetOfWord('Shark')?.en).toBe('shark');
    expect(bati2PresetOfWord('アルパカ')).toBeNull();
    expect(bati2CanonSpecies({ en: 'panda bear', features: [] }).en).toBe('giant panda');
    expect(bati2CanonSpecies({ en: 'alpaca', features: ['x'] })).toEqual({ en: 'alpaca', features: ['x'] });
  });
});
