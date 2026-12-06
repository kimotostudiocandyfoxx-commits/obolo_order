import type { GeneratedImage, ImageProvider } from '@obolo/ai';
import { MERCURY_MINI_KEY, MERCURY_MINI_STORED, MERCURY_MINI_TRIES, MERCURY_MINI_VERSION, MERCURY_SHIP_KEY, MERCURY_SHIP_STORED, MERCURY_SHIP_TRIES, SHIP_SCENES, layerBoatPath, layerOf, mercuryMiniViewOf, shipOfLook, type MercuryMiniRecord, type MercuryShipRecord } from '@obolo/shared';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { miniPasses, miniStored, sceneStored, shipHeadOf, skyChanged } from './mercury-ship';

describe('the mini check (client 2026-12-05: the boat must be kept, not swapped for a plain tub)', () => {
  it('passes one front-facing DJ on the reference boat with no box; fails a lost boat, a box or no DJ; no answer passes', () => {
    expect(miniPasses({ dj: true, box: false, boat: true })).toBe(true);
    expect(miniPasses({ dj: true, box: false })).toBe(true);
    expect(miniPasses({ dj: true, box: false, boat: false })).toBe(false);
    expect(miniPasses({ dj: true, box: true, boat: true })).toBe(false);
    expect(miniPasses({ dj: false, box: false, boat: true })).toBe(false);
    expect(miniPasses(null)).toBe(true);
  });
});
import { MercuryShipService, composeLayered } from './mercury-ship.service';

const W = 576;
const H = 1024;
/** the record's circle used by the tests (centre x, centre y, diameter - fractions) */
const DISC = [0.5, 0.2, 0.4] as const;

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
    const inSky = await scene({ x: 0.5, y: 0.2, r: 0.12 });
    expect(await skyChanged(dj, empty, DISC)).toBeLessThan(0.02);
    expect(await skyChanged(inSky, empty, DISC)).toBeGreaterThan(0.12);
  });

  it('client 2026-12-06: the head top of the painted DJ, measured against the empty scene (null when nothing changed)', async () => {
    const empty = await scene();
    // a "head" of radius 0.04 (of the width) centred at 0.45 (of the height): its top near 0.45 - 0.04 * 576 / 1024
    const head = await shipHeadOf(await scene({ x: 0.5, y: 0.45, r: 0.04 }), empty);
    expect(head).not.toBeNull();
    expect(Math.abs(head! - (0.45 - 0.04 * (W / H)))).toBeLessThan(0.02);
    expect(await shipHeadOf(empty, empty)).toBeNull();
  });

  it('client 2026-12-06: the head lands on the DJ of real cast scenes (painted vs empty, the web app assets)', async () => {
    const dir = join(__dirname, '../../../web/public/planets/mercury-ship/sea');
    // measured by the prototype (box on the head in the contact sheet): KIMORIN on g01-red, MIKIE on g09-pink
    // (ika left out: his scene is now his own protein-shaker ship, with no empty g-design scene to compare against)
    for (const [key, ship, top] of [['kimorin', 'g01-red', 0.434], ['mikie', 'g09-pink', 0.418]] as const) {
      const head = await shipHeadOf(readFileSync(join(dir, `cast-${key}.webp`)), readFileSync(join(dir, `sea-${ship}.jpg`)));
      expect(head, key).not.toBeNull();
      expect(Math.abs(head! - top), key).toBeLessThan(0.03);
    }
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

  it('client 2026-12-06: the head top is kept with the painting; a head too high for any record is painted once more, then given up', async () => {
    const empty = await scene();
    const s = new TestShips({ name: 't', generate: async () => ({ data: await scene({ x: 0.5, y: 0.45, r: 0.04 }), mime: 'image/jpeg' }) } as unknown as ImageProvider, empty);
    await s.make({ userId: 'u1', origin: 'https://api', look: s.look });
    expect(Math.abs((s.record().head ?? 0) - 0.4275)).toBeLessThan(0.02);
    // a head high in the sky beside the record (the sky check does not see it): no room for the record above it
    let calls = 0;
    const t = new TestShips({ name: 't', generate: async () => (calls++, { data: await scene({ x: 0.12, y: 0.13, r: 0.05 }), mime: 'image/jpeg' }) } as unknown as ImageProvider, empty);
    await t.make({ userId: 'u4', origin: 'https://api', look: t.look });
    expect(calls).toBe(MERCURY_SHIP_TRIES);
    expect(t.record()).toMatchObject({ failed: true });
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

/** a cut "mini": a boat-ish solid shape on transparent, optionally a leftover box filling the picture */
async function cutMini(box = false, size = 512): Promise<Buffer> {
  const bg = box ? '<rect width="100%" height="100%" fill="#d6b6c0"/>' : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">${bg}<ellipse cx="${size / 2}" cy="${size * 0.62}" rx="${size * 0.32}" ry="${size * 0.14}" fill="#6b3d1e"/><circle cx="${size / 2}" cy="${size * 0.4}" r="${size * 0.12}" fill="#f4e6c8"/></svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

describe('client 2026-12-05 (水星のホーム): the home mini', () => {
  it('a clean cut is kept (square webp with alpha); a leftover background box or an empty cut is refused', async () => {
    const ok = await miniStored(await cutMini());
    expect(ok).not.toBeNull();
    const meta = await sharp(ok!).metadata();
    expect([meta.width, meta.height]).toEqual([...MERCURY_MINI_STORED]);
    expect(meta.hasAlpha).toBe(true);
    expect(await miniStored(await cutMini(true))).toBeNull();
    const empty = await sharp({ create: { width: 256, height: 256, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
    expect(await miniStored(empty)).toBeNull();
  });


  /** a boat frame: a wide brown hull low, transparent around (any design's rig fits a 1024 square) */
  async function boatFrame(): Promise<Buffer> {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><rect x="120" y="440" width="800" height="440" rx="120" fill="#6b3d1e"/></svg>`;
    return sharp(Buffer.from(svg)).png().toBuffer();
  }
  /** a chibi: a big round head on a body, transparent around */
  async function chibi(): Promise<Buffer> {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="300"><circle cx="120" cy="90" r="80" fill="#f4e6c8"/><rect x="70" y="160" width="100" height="135" rx="30" fill="#c03070"/></svg>`;
    return sharp(Buffer.from(svg)).png().toBuffer();
  }

  class TestMinis extends MercuryShipService {
    json: Record<string, string> = {};
    look = 'https://m/look.webp';
    stored: string[] = [];
    chibiUrl: string | null = 'https://m/chibi.webp';
    boatOk = true;
    fetched: string[] = [];
    constructor() {
      super(
        {} as never,
        {
          storeImage: async () => {
            const url = `https://m/mini-${(this as TestMinis).stored.length}.webp`;
            (this as TestMinis).stored.push(url);
            return { url };
          },
          removeByUrl: async () => undefined,
        } as never,
        { register: () => undefined, enqueue: async () => undefined } as never,
        undefined,
        { WEB_ORIGIN: 'https://web', GEMINI_API_KEY: undefined } as never,
      );
    }
    protected override async row() {
      return { avatarUrl: this.look, onboardingJson: this.json };
    }
    protected override async saveMini(_u: string, look: string, ship: string, change: (r: MercuryMiniRecord) => MercuryMiniRecord) {
      const raw = this.json[MERCURY_MINI_KEY];
      const cur = typeof raw === 'string' ? (JSON.parse(raw) as MercuryMiniRecord) : null;
      this.json = { ...this.json, [MERCURY_MINI_KEY]: JSON.stringify(change(cur && cur.of === look && cur.v === MERCURY_MINI_VERSION ? cur : { of: look, ship, tries: 0, v: MERCURY_MINI_VERSION })) };
    }
    protected override async chibiOf() {
      return this.chibiUrl;
    }
    protected override async publicPicture(path: string) {
      this.fetched.push(path);
      return this.boatOk ? boatFrame() : null;
    }
    protected override async bytesOf() {
      return { data: await chibi(), mime: 'image/png' };
    }
    rec(): MercuryMiniRecord {
      return JSON.parse(this.json[MERCURY_MINI_KEY]) as MercuryMiniRecord;
    }
  }

  it("layers the member's chibi on the angled boat of their player ship once (no model); a second job makes nothing", async () => {
    const s = new TestMinis();
    await s.makeMini({ userId: 'u1', origin: 'o', look: s.look });
    const ship = shipOfLook('u1', s.look);
    expect(s.fetched).toEqual([layerBoatPath(ship)]);
    expect(s.rec()).toMatchObject({ of: s.look, ship, url: 'https://m/mini-0.webp', tries: 1, v: MERCURY_MINI_VERSION });
    await s.makeMini({ userId: 'u1', origin: 'o', look: s.look });
    expect(s.stored).toHaveLength(1);
  });

  it('waits for the chibi of the look (the figures job queues it again when it is made)', async () => {
    const s = new TestMinis();
    s.chibiUrl = null;
    await s.makeMini({ userId: 'u1', origin: 'o', look: s.look });
    expect(s.json[MERCURY_MINI_KEY]).toBeUndefined();
  });

  it('an old painted mini (no version) is made again as a layered one', async () => {
    const s = new TestMinis();
    s.json[MERCURY_MINI_KEY] = JSON.stringify({ of: s.look, ship: shipOfLook('u1', s.look), url: 'https://m/old.webp', tries: 1 });
    expect(mercuryMiniViewOf('u1', s.look, s.json).url).toBeNull();
    await s.makeMini({ userId: 'u1', origin: 'o', look: s.look });
    expect(s.rec().url).toBe('https://m/mini-0.webp');
    expect(mercuryMiniViewOf('u1', s.look, s.json).url).toBe('https://m/mini-0.webp');
  });

  it('a boat that cannot be fetched is retried by the queue, then given up (the empty boat is shown)', async () => {
    const s = new TestMinis();
    s.boatOk = false;
    for (let i = 0; i < MERCURY_MINI_TRIES - 1; i++) await expect(s.makeMini({ userId: 'u1', origin: 'o', look: s.look })).rejects.toThrow();
    await s.makeMini({ userId: 'u1', origin: 'o', look: s.look });
    expect(s.rec()).toMatchObject({ failed: true, tries: MERCURY_MINI_TRIES });
    expect(s.rec().url).toBeUndefined();
  });

  it('the stored mini is a square webp with alpha (MERCURY_MINI_STORED)', async () => {
    const out = await composeLayered(await boatFrame(), await chibi(), 'g03-sky', layerOf('g03-sky')!);
    const meta = await sharp(out!).metadata();
    expect([meta.width, meta.height, meta.format, meta.hasAlpha]).toEqual([...MERCURY_MINI_STORED, 'webp', true]);
  });
});
