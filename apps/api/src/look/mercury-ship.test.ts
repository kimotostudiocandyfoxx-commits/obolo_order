import type { GeneratedImage, ImageProvider } from '@obolo/ai';
import { MERCURY_SHIP_KEY, MERCURY_SHIP_STORED, MERCURY_SHIP_TRIES, SHIP_SCENES, shipOfLook, type MercuryShipRecord } from '@obolo/shared';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { sceneStored, skyChanged } from './mercury-ship';
import { MercuryShipService } from './mercury-ship.service';

const W = 576;
const H = 1024;
/** the record's circle used by the tests (centre x, centre y, diameter - fractions) */
const DISC = [0.5, 0.19, 0.44] as const;

/** a night "scene": a dark sky, a brown "ship" low in the picture and, optionally, a bright blob somewhere (fractions) */
async function scene(blob?: { x: number; y: number; r: number }, w = W, h = H): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <rect width="100%" height="100%" fill="#0b1430"/>
    <rect x="0" y="${0.62 * h}" width="${w}" height="${0.38 * h}" fill="#0a2550"/>
    <rect x="${0.1 * w}" y="${0.4 * h}" width="${0.8 * w}" height="${0.24 * h}" fill="#6b3d1e"/>
    ${blob ? `<circle cx="${blob.x * w}" cy="${blob.y * h}" r="${blob.r * w}" fill="#f4e6c8"/>` : ''}
  </svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 92 }).toBuffer();
}

describe('client 2026-12-05 (水星の船): the checks of a painted ship scene', () => {
  it('the scene is stored at 9:16 (MERCURY_SHIP_STORED); a picture of another shape is refused', async () => {
    const st = await sceneStored(await scene());
    expect(st).not.toBeNull();
    const meta = await sharp(st!).metadata();
    expect([meta.width, meta.height]).toEqual([...MERCURY_SHIP_STORED]);
    expect(await sceneStored(await scene(undefined, 768, 1024))).toBeNull();
  });

  it('the sky check: the DJ on the deck is fine, anything in the sky where the record floats is not', async () => {
    const empty = await scene();
    const dj = await scene({ x: 0.5, y: 0.45, r: 0.04 });
    const inSky = await scene({ x: 0.5, y: 0.19, r: 0.12 });
    expect(await skyChanged(dj, empty, DISC)).toBeLessThan(0.02);
    expect(await skyChanged(inSky, empty, DISC)).toBeGreaterThan(0.12);
  });

  it('every kept ship has its scene', () => {
    expect(Object.keys(SHIP_SCENES).length).toBeGreaterThanOrEqual(10);
  });
});

/** the service with its database, media and catalog in memory */
class TestShips extends MercuryShipService {
  json: Record<string, string> = {};
  look = 'https://m/look.webp';
  stored: string[] = [];
  constructor(painter: ImageProvider, private readonly cat: Buffer) {
    super(
      {} as never,
      {
        bytesByUrl: async () => Buffer.from([0xff, 0xd8, 0xff]),
        storeImage: async () => {
          const url = `https://m/ship-${(this as TestShips).stored.length}.webp`;
          (this as TestShips).stored.push(url);
          return { url };
        },
        removeByUrl: async () => undefined,
      } as never,
      { register: () => undefined, enqueue: async () => undefined } as never,
      painter,
      { WEB_ORIGIN: 'https://web', GEMINI_API_KEY: undefined } as never,
    );
  }
  protected override async row() {
    return { avatarUrl: this.look, onboardingJson: this.json };
  }
  protected override async save(_u: string, look: string, ship: string, change: (r: MercuryShipRecord) => MercuryShipRecord) {
    const raw = this.json[MERCURY_SHIP_KEY];
    const cur = typeof raw === 'string' ? (JSON.parse(raw) as MercuryShipRecord) : null;
    this.json = { ...this.json, [MERCURY_SHIP_KEY]: JSON.stringify(change(cur && cur.of === look ? cur : { of: look, ship, tries: 0 })) };
  }
  protected override async catalogShip(): Promise<GeneratedImage> {
    return { data: this.cat, mime: 'image/jpeg' };
  }
  record(): MercuryShipRecord {
    return JSON.parse(this.json[MERCURY_SHIP_KEY]) as MercuryShipRecord;
  }
}

describe('client 2026-12-05 (水星の船): one scene per look, one retry, then the empty scene', () => {
  it('a good painting is kept; asked again, nothing more is painted', async () => {
    const empty = await scene();
    const good = await scene({ x: 0.5, y: 0.45, r: 0.04 });
    let calls = 0;
    const s = new TestShips({ name: 't', generate: async () => (calls++, { data: good, mime: 'image/jpeg' }) } as unknown as ImageProvider, empty);
    await s.make({ userId: 'u1', origin: 'https://api', look: s.look });
    expect(calls).toBe(1);
    expect(s.record()).toMatchObject({ of: s.look, ship: shipOfLook('u1', s.look), url: 'https://m/ship-0.webp', tries: 1, disc: SHIP_SCENES[shipOfLook('u1', s.look)].disc, glow: SHIP_SCENES[shipOfLook('u1', s.look)].glow });
    await s.make({ userId: 'u1', origin: 'https://api', look: s.look });
    expect(calls).toBe(1);
  });

  it('a painting with something in the sky of the record is painted once more; failing again, it is given up (the empty scene is shown)', async () => {
    const empty = await scene();
    const [cx, cy] = SHIP_SCENES[shipOfLook('u2', 'https://m/look.webp')].disc;
    const bad = await scene({ x: cx, y: cy, r: 0.14 });
    let calls = 0;
    const s = new TestShips({ name: 't', generate: async () => (calls++, { data: bad, mime: 'image/jpeg' }) } as unknown as ImageProvider, empty);
    await s.make({ userId: 'u2', origin: 'https://api', look: s.look });
    expect(calls).toBe(MERCURY_SHIP_TRIES);
    expect(s.record()).toMatchObject({ failed: true, tries: MERCURY_SHIP_TRIES });
    expect(s.record().url).toBeUndefined();
    expect(s.stored).toEqual([]);
    await s.make({ userId: 'u2', origin: 'https://api', look: s.look });
    expect(calls).toBe(MERCURY_SHIP_TRIES);
  });

  it('a new look sails a ship of its own', async () => {
    const empty = await scene();
    const good = await scene({ x: 0.5, y: 0.45, r: 0.04 });
    let calls = 0;
    const s = new TestShips({ name: 't', generate: async () => (calls++, { data: good, mime: 'image/jpeg' }) } as unknown as ImageProvider, empty);
    s.look = 'https://m/a.webp';
    await s.make({ userId: 'u3', origin: 'https://api', look: s.look });
    s.look = 'https://m/b.webp';
    await s.make({ userId: 'u3', origin: 'https://api', look: s.look });
    expect(calls).toBe(2);
    expect(s.record().of).toBe('https://m/b.webp');
  });
});
