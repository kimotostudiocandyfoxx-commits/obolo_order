import type { GeneratedImage, ImageProvider } from '@obolo/ai';
import { MERCURY_SHIP_KEY, MERCURY_SHIP_TRIES, SHIP_SAILS, shipOfLook, type MercuryShipRecord, type ShipQuad } from '@obolo/shared';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { inQuad, insetQuad, sailChanged, shipKeyCut } from './mercury-ship';
import { MercuryShipService } from './mercury-ship.service';

const W = 768;
const H = 1024;
const SAIL: ShipQuad = [
  [0.3, 0.2],
  [0.7, 0.2],
  [0.7, 0.5],
  [0.3, 0.5],
];

/** a green picture with a brown "ship", a cream "sail" and, optionally, a dark blob somewhere (fractions) */
async function ship(blob?: { x: number; y: number; r: number }): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <rect width="100%" height="100%" fill="#00ff00"/>
    <rect x="${0.15 * W}" y="${0.55 * H}" width="${0.7 * W}" height="${0.25 * H}" fill="#6b3d1e"/>
    <rect x="${0.3 * W}" y="${0.2 * H}" width="${0.4 * W}" height="${0.3 * H}" fill="#f4e6c8"/>
    ${blob ? `<circle cx="${blob.x * W}" cy="${blob.y * H}" r="${blob.r * W}" fill="#1b1b30"/>` : ''}
  </svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 92 }).toBuffer();
}

describe('client 2026-12-04 (水星の船): the checks of a painted ship', () => {
  it('the patch geometry', () => {
    expect(inQuad(SAIL, 0.5, 0.3)).toBe(true);
    expect(inQuad(SAIL, 0.1, 0.3)).toBe(false);
    const q = insetQuad(SAIL, 0.5);
    expect(q[0][0]).toBeCloseTo(0.4, 6);
    expect(q[2][1]).toBeCloseTo(0.425, 6);
  });

  it('the green is taken away but the whole canvas kept (3:4), a picture without the green background is refused', async () => {
    const cut = await shipKeyCut(await ship());
    expect(cut).not.toBeNull();
    const meta = await sharp(cut!).metadata();
    expect([meta.width, meta.height]).toEqual([W, H]);
    const { data } = await sharp(cut!).ensureAlpha().extractChannel('alpha').raw().toBuffer({ resolveWithObject: true });
    expect(data[0]).toBe(0); // a corner: green → see-through
    expect(data[Math.round(0.35 * H) * W + Math.round(0.5 * W)]).toBe(255); // the sail stays
    const solid = await sharp({ create: { width: W, height: H, channels: 3, background: '#335577' } }).jpeg().toBuffer();
    expect(await shipKeyCut(solid)).toBeNull();
  });

  it('the sail check: the DJ on the deck is fine, anything on the sail where the jacket goes is not', async () => {
    const empty = await ship();
    const dj = await shipKeyCut(await ship({ x: 0.5, y: 0.6, r: 0.05 }));
    const onSail = await shipKeyCut(await ship({ x: 0.5, y: 0.4, r: 0.07 }));
    expect(await sailChanged(dj!, empty, SAIL)).toBeLessThan(0.01);
    expect(await sailChanged(onSail!, empty, SAIL)).toBeGreaterThan(0.04);
  });

  it('every kept ship has a sail patch', () => {
    expect(Object.keys(SHIP_SAILS).length).toBeGreaterThanOrEqual(10);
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

describe('client 2026-12-04 (水星の船): one ship per look, one retry, then the empty ship', () => {
  it('a good painting is kept; asked again, nothing more is painted', async () => {
    const empty = await ship();
    const good = await ship({ x: 0.5, y: 0.6, r: 0.04 });
    let calls = 0;
    const s = new TestShips({ name: 't', generate: async () => (calls++, { data: good, mime: 'image/jpeg' }) } as unknown as ImageProvider, empty);
    // the test sail stands in for the ship's measured one
    (SHIP_SAILS as Record<string, ShipQuad>)[shipOfLook('u1', s.look)] = SAIL;
    await s.make({ userId: 'u1', origin: 'https://api', look: s.look });
    expect(calls).toBe(1);
    expect(s.record()).toMatchObject({ of: s.look, ship: shipOfLook('u1', s.look), url: 'https://m/ship-0.webp', tries: 1 });
    await s.make({ userId: 'u1', origin: 'https://api', look: s.look });
    expect(calls).toBe(1);
  });

  it('a painting with something on the sail is painted once more; failing again, it is given up (the empty ship is shown)', async () => {
    const empty = await ship();
    const bad = await ship({ x: 0.5, y: 0.35, r: 0.08 });
    let calls = 0;
    const s = new TestShips({ name: 't', generate: async () => (calls++, { data: bad, mime: 'image/jpeg' }) } as unknown as ImageProvider, empty);
    (SHIP_SAILS as Record<string, ShipQuad>)[shipOfLook('u2', s.look)] = SAIL;
    await s.make({ userId: 'u2', origin: 'https://api', look: s.look });
    expect(calls).toBe(MERCURY_SHIP_TRIES);
    expect(s.record()).toMatchObject({ failed: true, tries: MERCURY_SHIP_TRIES });
    expect(s.record().url).toBeUndefined();
    expect(s.stored).toEqual([]);
    await s.make({ userId: 'u2', origin: 'https://api', look: s.look });
    expect(calls).toBe(MERCURY_SHIP_TRIES);
  });

  it('a new look sails a ship of its own', async () => {
    const empty = await ship();
    const good = await ship({ x: 0.5, y: 0.6, r: 0.04 });
    let calls = 0;
    const s = new TestShips({ name: 't', generate: async () => (calls++, { data: good, mime: 'image/jpeg' }) } as unknown as ImageProvider, empty);
    for (const l of ['https://m/a.webp', 'https://m/b.webp']) (SHIP_SAILS as Record<string, ShipQuad>)[shipOfLook('u3', l)] = SAIL;
    s.look = 'https://m/a.webp';
    await s.make({ userId: 'u3', origin: 'https://api', look: s.look });
    s.look = 'https://m/b.webp';
    await s.make({ userId: 'u3', origin: 'https://api', look: s.look });
    expect(calls).toBe(2);
    expect(s.record().of).toBe('https://m/b.webp');
  });
});
