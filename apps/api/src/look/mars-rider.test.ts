import type { GeneratedImage, ImageProvider } from '@obolo/ai';
import { MARS_RIDER_KEY, MARS_RIDER_STORED, MARS_RIDER_TRIES, type MarsRiderRecord } from '@obolo/shared';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { colourOfLook, riderPasses, riderStored, riderWithDisc } from './mars-rider';
import { MarsRiderService } from './mars-rider.service';

const W = 256;
const H = 384;
/** a painted rider on grey: a dark figure in the middle and a bright glowing sky-blue ellipse (the disc) under it */
async function painted(): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <rect width="100%" height="100%" fill="#c8c8c8"/>
    <rect x="108" y="60" width="40" height="240" fill="#202030"/>
    <ellipse cx="128" cy="320" rx="90" ry="18" fill="none" stroke="#7fd8ff" stroke-width="5"/>
  </svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 95 }).toBuffer();
}
/** the background-removal model's cut: the figure only (the disc lost) */
async function cutOf(): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect x="108" y="60" width="40" height="240" fill="#202030"/></svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}
const alphaAt = async (png: Buffer, x: number, y: number) => {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return data[(y * info.width + x) * 4 + 3];
};

describe('client 2026-12-06 (火星を GPT で): the rider picture', () => {
  it('the disc lost by the cut is put back from the painting; the grey background stays clear', async () => {
    const out = await riderWithDisc(await painted(), await cutOf());
    expect(await alphaAt(out, 128, 302)).toBeGreaterThan(200); // the rim at the bottom of the ellipse
    expect(await alphaAt(out, 38, 320)).toBeGreaterThan(200); // the rim at its left end
    expect(await alphaAt(out, 128, 150)).toBe(255); // the figure
    expect(await alphaAt(out, 10, 370)).toBeLessThan(20); // the background
    expect(await alphaAt(out, 20, 100)).toBe(0);
  });

  it('stored at 2:3 with the disc at the bottom; a cut that kept its background is refused', async () => {
    const st = await riderStored(await riderWithDisc(await painted(), await cutOf()));
    expect(st).not.toBeNull();
    const m = await sharp(st!).metadata();
    expect([m.width, m.height]).toEqual([...MARS_RIDER_STORED]);
    expect(await riderStored(await sharp(await painted()).png().toBuffer())).toBeNull();
  });

  it('the check: one person on the disc, the same person; no answer passes', () => {
    expect(riderPasses({ one: true, disc: true, same: true })).toBe(true);
    expect(riderPasses({ one: true, disc: false, same: true })).toBe(false);
    expect(riderPasses({ one: false, disc: true })).toBe(false);
    expect(riderPasses({ one: true, disc: true, same: false })).toBe(false);
    expect(riderPasses(null)).toBe(true);
  });

  it('おまかせ: the colour of the look', async () => {
    const green = await sharp({ create: { width: 32, height: 32, channels: 3, background: { r: 40, g: 190, b: 70 } } }).png().toBuffer();
    expect(await colourOfLook(green)).toBe('green');
    const grey = await sharp({ create: { width: 32, height: 32, channels: 3, background: { r: 30, g: 30, b: 30 } } }).png().toBuffer();
    expect(await colourOfLook(grey)).toBe('black');
  });
});

class TestRiders extends MarsRiderService {
  json: Record<string, string> = { 'd2.f_d03_colour': 'sky' };
  look = 'https://m/look.webp';
  stored: string[] = [];
  prompts: string[] = [];
  constructor(painter: ImageProvider, cut: Buffer) {
    super(
      {} as never,
      {
        bytesByUrl: async () => sharp({ create: { width: 16, height: 16, channels: 3, background: { r: 200, g: 60, b: 60 } } }).png().toBuffer(),
        storeImage: async () => {
          const url = `https://m/rider-${(this as TestRiders).stored.length}.webp`;
          (this as TestRiders).stored.push(url);
          return { url };
        },
        removeByUrl: async () => undefined,
      } as never,
      { register: () => undefined, enqueue: async () => undefined } as never,
      painter,
      { WEB_ORIGIN: 'https://web', GEMINI_API_KEY: undefined } as never,
      { name: 'cut', remove: async () => ({ data: cut, mime: 'image/png' }) } as never,
    );
  }
  protected override async row() {
    return { avatarUrl: this.look, onboardingJson: this.json };
  }
  protected override async save(_u: string, look: string, colour: string, change: (r: MarsRiderRecord) => MarsRiderRecord) {
    const cur = this.json[MARS_RIDER_KEY] ? (JSON.parse(this.json[MARS_RIDER_KEY]) as MarsRiderRecord) : null;
    this.json[MARS_RIDER_KEY] = JSON.stringify(change(cur && cur.of === look && cur.colour === colour ? cur : { of: look, colour, tries: 0 }));
  }
  get rec(): MarsRiderRecord {
    return JSON.parse(this.json[MARS_RIDER_KEY]);
  }
}

describe('client 2026-12-06: a member\'s rider is painted once in their day-2 colour, one repaint, then the empty disc', () => {
  it('painted in the day-2 colour from the look, the disc kept, stored', async () => {
    const pic = await painted();
    const prompts: string[] = [];
    const painter: ImageProvider = { name: 'p', generate: async (p: string, _s?: number, refs?: GeneratedImage[]) => (prompts.push(p), expect(refs).toHaveLength(1), { data: pic, mime: 'image/jpeg' }) };
    const s = new TestRiders(painter, await cutOf());
    await s.make({ userId: 'u1', origin: 'https://o', look: s.look });
    expect(s.rec).toMatchObject({ of: s.look, colour: 'sky', url: 'https://m/rider-0.webp', tries: 1 });
    expect(prompts[0]).toContain('clear sky blue');
    expect(prompts[0]).toContain("WORM'S-EYE VIEW");
    // made: nothing painted again
    await s.make({ userId: 'u1', origin: 'https://o', look: s.look });
    expect(prompts).toHaveLength(1);
  });

  it('a cut that keeps its background fails twice → given up (the app shows the empty disc)', async () => {
    const pic = await painted();
    let n = 0;
    const painter: ImageProvider = { name: 'p', generate: async () => (n++, { data: pic, mime: 'image/jpeg' }) };
    const s = new TestRiders(painter, await sharp(pic).png().toBuffer());
    s.json = {}; // おまかせ: the colour measured from the look (reddish → red)
    await s.make({ userId: 'u1', origin: 'https://o', look: s.look });
    expect(n).toBe(MARS_RIDER_TRIES);
    expect(s.rec).toMatchObject({ colour: 'red', failed: true });
    expect(s.stored).toHaveLength(0);
  });
});
