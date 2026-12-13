import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';
import { PAINTED_PLANET_FIGURES, type PlanetFigure } from '@obolo/shared';
import type { ImageProvider } from '@obolo/ai';
import { costScope, type CostCtx } from '../wallet/cost-scope';
import { featureOfJob } from '../wallet/cost-scope';
import { FIGURE_RUN_TRIES, FIGURE_TRIES, PlanetFiguresService, figuresOf, figuresToMake, triesKey, type FigureStore } from './figures.service';
import { CUT_VERSION, cutFailKey, cutKey, figuresToRecut, needsRecut, srcKey, versionKey, wingsOf, WINGS_KEY, WORDS_KEY } from './figures';

vi.mock('../media/keying', async (orig) => ({ ...(await orig<typeof import('../media/keying')>()), chooseKey: async () => 'green' }));
/** the cut-out ladder of the tests: passes at once, or does what `ladder.run` says (M-R326) */
const ladder: { run: null | ((a: { first: unknown; kind: string; repaint?: (n: 1 | 2) => Promise<unknown> }) => Promise<unknown>) } = { run: null };
vi.mock('../media/cutting', async (orig) => ({
  ...(await orig<typeof import('../media/cutting')>()),
  cutLadder: async (a: { first: unknown; kind: string; repaint?: (n: 1 | 2) => Promise<unknown> }) =>
    ladder.run ? ladder.run(a) : { ok: true, png: Buffer.from('cut'), how: 'plain', step: 'colour', source: a.first, tries: [], painted: 1 },
}));

const LOOK = 'https://x/look.png';
/** which figure a prompt paints (the words each style is known by) */
const figureOfPrompt = (p: string): PlanetFigure =>
  /singing happily into it/i.test(p)
    ? 'saturnChibi'
    : /ball-shaped mascot/.test(p)
      ? 'saturnBall'
      : /butterfly/.test(p)
        ? 'jupiter'
        : /sailboat|jellyfish-shaped boat/.test(p)
          ? 'mercury'
          : /UFO/.test(p)
            ? 'mars'
            : /radio DJ/.test(p)
              ? 'venus'
              : /balloons/.test(p)
                ? 'uranus'
                : /flying book/.test(p)
                  ? 'pluto'
                  : 'neptune';

/** a member row kept in memory, painters that note what they painted; `fail(f, n)`: the n-th painting of f fails */
function make(row: { avatarUrl: string | null; chibiPicUrl: string | null; planetFigures: FigureStore | null }, fail: (f: PlanetFigure, n: number) => boolean = () => false) {
  const s = Object.create(PlanetFiguresService.prototype) as PlanetFiguresService & Record<string, unknown>;
  const painted: { f: PlanetFigure; model: string; refs: number; prompt: string }[] = [];
  const count: Partial<Record<PlanetFigure, number>> = {};
  const painter = (model: string) => ({
    name: model,
    generate: async (prompt: string, _seed?: number, refs: unknown[] = []) => {
      const f = figureOfPrompt(prompt);
      count[f] = (count[f] ?? 0) + 1;
      painted.push({ f, model, refs: refs.length, prompt });
      if (fail(f, count[f]!)) throw new Error(`${f} painter down`);
      return { data: Buffer.from(`${f}`), mime: 'image/jpeg' };
    },
  });
  let n = 0;
  const removed: string[] = [];
  Object.assign(s, {
    log: { warn: () => undefined, error: () => undefined },
    looks: painter('look'),
    chibiPainter: painter('runware:400@4'),
    ballPainter: painter('alibaba:qwen-image@2.1-turbo'),
    planetPainter: painter('alibaba:qwen-image@2.1-turbo'),
    media: {
      storeImage: async (_u: string, _k: string, mime: string) => ({ url: `https://x/fig-${++n}.${mime === 'image/png' ? 'png' : 'jpg'}` }),
      bytesByUrl: async () => Buffer.from([0x89, 0x50]),
      removeByUrl: async (_u: string, url: string) => void removed.push(url),
    },
    row: async () => ({ ...row, planetFigures: row.planetFigures ? structuredClone(row.planetFigures) : null }),
    patch: async (_u: string, look: string, p: Record<string, string>) => {
      row.planetFigures = { ...(row.planetFigures ?? {}), [look]: { ...(row.planetFigures?.[look] ?? {}), ...p } };
    },
    db: { write: { update: () => ({ set: (v: Record<string, unknown>) => ({ where: async () => void Object.assign(row, v) }) }) } },
  });
  return { s, painted, removed };
}

describe('client 2026-11-25: the planet figures of a look (one job; client 2026-12-12: eight — Mercury jellyfish boat again, no Mars figure)', () => {
  it('client 2026-12-12 (design/style-ac/satmer U2): the member own colour and feature words, made once per look by the vision model, go into every figure; without the model the default words', async () => {
    const row = { avatarUrl: LOOK, chibiPicUrl: null, planetFigures: null as FigureStore | null };
    const { s, painted } = make(row);
    let asked = 0;
    // (the kororin ball's human check, client 2026-12-13, is asked too — not counted here)
    Object.assign(s, { llm: { perceive: async (_i: unknown, p: string) => (/ball mascot with a tiny cute face/.test(p) ? 'OK' : (asked++, '{"pattern": "emerald green and copper, from a green alchemist coat", "accessory": "round glasses", "top": "curly dark hair"}')) } });
    await s.make({ userId: 'u1', origin: 'https://api' });
    expect(asked).toBe(1);
    expect(JSON.parse(row.planetFigures![LOOK][WORDS_KEY])).toMatchObject({ pattern: 'emerald green and copper, from a green alchemist coat' });
    for (const p of painted.filter((x) => x.f !== 'saturnChibi')) expect(p.prompt).toContain('emerald green and copper');
    // kept: a repaint asks nothing again
    await s.repaintOld('u1', 'https://api');
    expect(asked).toBe(1);
    // an unclear answer: the default words, marked so it is not asked again; no vision model at all: the default words
    const row2 = { avatarUrl: LOOK, chibiPicUrl: null, planetFigures: null as FigureStore | null };
    const b = make(row2);
    Object.assign(b.s, { llm: { perceive: async () => 'I cannot tell' } });
    await b.s.make({ userId: 'u1', origin: 'https://api' });
    expect(row2.planetFigures![LOOK][WORDS_KEY]).toBe('-');
    expect(b.painted.find((p) => p.f === 'jupiter')!.prompt).toContain("the character's outfit colours");
  });
  it('paints all eight from the look (client 2026-12-04: no Mercury boat): the Saturn chibi on klein 4B, the ball and the 6 planets on Qwen; the Saturn chibi becomes the mini figure', async () => {
    const row = { avatarUrl: LOOK, chibiPicUrl: 'https://x/old-3d.png', planetFigures: null as FigureStore | null };
    const { s, painted, removed } = make(row);
    await s.make({ userId: 'u1', origin: 'https://api' });
    expect(new Set(painted.map((p) => p.f))).toEqual(new Set(PAINTED_PLANET_FIGURES));
    // client 2026-12-12: the Mercury figure is painted again — the chibi on a glowing jellyfish boat (version 2)
    expect(painted.some((p) => p.f === 'mercury')).toBe(true);
    expect(painted.find((p) => p.f === 'mercury')!.prompt).toMatch(/jellyfish-shaped boat/);
    expect(painted).toHaveLength(8);
    for (const p of painted) expect(p.model).toBe(p.f === 'saturnChibi' ? 'runware:400@4' : 'alibaba:qwen-image@2.1-turbo');
    // the look first, then the style references (the lab's): none for the chibi, three butterfly cells; the ball
    // (client 2026-12-13, version 7): the K1 master only — never the member's look
    const refs = Object.fromEntries(painted.map((p) => [p.f, p.refs]));
    expect(refs).toMatchObject({ saturnChibi: 1, saturnBall: 1, jupiter: 4, venus: 4, neptune: 4 });
    const figs = figuresOf(row.planetFigures, LOOK);
    expect(Object.keys(figs).sort()).toEqual([...PAINTED_PLANET_FIGURES].sort());
    expect(row.chibiPicUrl).toBe(figs.saturnChibi);
    expect(removed).toEqual(['https://x/old-3d.png']);
    // the 2D anime chibi2 (M-R275), not the 3D vinyl figure of before
    const chibi = painted.find((p) => p.f === 'saturnChibi')!.prompt;
    expect(chibi).toContain('flat 2D Japanese anime illustration');
    expect(chibi).not.toMatch(/vinyl/);
    // made: a second job paints nothing
    await s.make({ userId: 'u1', origin: 'https://api' });
    expect(painted).toHaveLength(8);
  });

  it('a partial failure keeps what was made; a figure that failed is retried once in the job, once more by the backfill, then never', async () => {
    const row = { avatarUrl: LOOK, chibiPicUrl: null, planetFigures: null as FigureStore | null };
    const { s, painted } = make(row, (f) => f === 'venus');
    await s.make({ userId: 'u1', origin: 'https://api', look: LOOK });
    const figs = figuresOf(row.planetFigures, LOOK);
    expect(Object.keys(figs)).toHaveLength(7);
    expect(figs.venus).toBeUndefined();
    expect(painted.filter((p) => p.f === 'venus')).toHaveLength(FIGURE_RUN_TRIES);
    expect(row.planetFigures![LOOK][triesKey('venus')]).toBe(String(FIGURE_RUN_TRIES));
    expect(figuresToMake(row.planetFigures, LOOK)).toEqual(['venus']);
    // the backfill's job
    await s.make({ userId: 'u1', origin: 'https://api', look: LOOK });
    expect(painted.filter((p) => p.f === 'venus')).toHaveLength(FIGURE_TRIES);
    expect(figuresToMake(row.planetFigures, LOOK)).toEqual([]);
    await s.make({ userId: 'u1', origin: 'https://api', look: LOOK });
    expect(painted.filter((p) => p.f === 'venus')).toHaveLength(FIGURE_TRIES);
    expect(painted.filter((p) => p.f !== 'venus')).toHaveLength(7);
  });

  it('a painting that fails once is painted again in the same job', async () => {
    const row = { avatarUrl: LOOK, chibiPicUrl: null, planetFigures: null as FigureStore | null };
    const { s, painted } = make(row, (f, n) => f === 'venus' && n === 1);
    await s.make({ userId: 'u1', origin: 'https://api' });
    expect(figuresOf(row.planetFigures, LOOK).venus).toBeTruthy();
    expect(painted.filter((p) => p.f === 'venus')).toHaveLength(2);
    expect(row.planetFigures![LOOK][triesKey('venus')]).toBe('2');
  });

  it('the look changed meanwhile, or no look: nothing painted', async () => {
    const row = { avatarUrl: 'https://x/other.png', chibiPicUrl: null, planetFigures: null as FigureStore | null };
    const { s, painted } = make(row);
    await s.make({ userId: 'u1', origin: 'https://api', look: LOOK });
    const none = make({ avatarUrl: null, chibiPicUrl: null, planetFigures: null });
    await none.s.make({ userId: 'u1', origin: 'https://api' });
    expect(painted).toHaveLength(0);
    expect(none.painted).toHaveLength(0);
  });

  it("a paid profile look change's figures are that making's costs; the free ones are absorbed ('figures')", async () => {
    const row = { avatarUrl: LOOK, chibiPicUrl: null, planetFigures: null as FigureStore | null };
    const { s } = make(row);
    expect(featureOfJob('look.figures')).toBe('figures');
    expect(featureOfJob('look.chibi')).toBe('figures');
    const ctx: CostCtx = { feature: 'figures', userId: 'u1' };
    await costScope.run(ctx, async () => {
      await s.make({ userId: 'u1', origin: 'https://api', paid: { kind: 'profileLook', job: 'make:profileLook:u1:ok:1' } });
      expect(costScope.get()).toMatchObject({ kind: 'profileLook', job: 'make:profileLook:u1:ok:1', paid: true });
    });
  });

  it("03 §1: the butterfly's wing cut is kept with it ('none' when the picture cannot be measured); the backfill measures the stored one", async () => {
    const row = { avatarUrl: LOOK, chibiPicUrl: null, planetFigures: null as FigureStore | null };
    const { s } = make(row);
    await s.make({ userId: 'u1', origin: 'https://api' });
    // the mocked cut-out is no picture: measured as nothing, the default cut
    expect(row.planetFigures![LOOK][WINGS_KEY]).toBe('none');
    expect(Object.keys(row.planetFigures![LOOK]).filter((k) => k.endsWith('#wings'))).toEqual([WINGS_KEY]);
    expect(wingsOf(row.planetFigures, LOOK)).toBeNull();
    // a figure of before (no cut yet): the backfill reads its picture and measures it — nothing is painted
    const W = 200;
    const px = Buffer.alloc(W * W * 4);
    for (let y = 0; y < W; y++)
      for (let x = 0; x < W; x++) {
        const wing = ((x - 40) / 38) ** 2 + ((y - 90) / 60) ** 2 <= 1 || ((x - 160) / 38) ** 2 + ((y - 90) / 60) ** 2 <= 1;
        const face = ((x - 100) / 28) ** 2 + ((y - 60) / 26) ** 2 <= 1;
        const body = ((x - 100) / 24) ** 2 + ((y - 130) / 50) ** 2 <= 1;
        const c = face ? [255, 222, 196, 255] : body ? [240, 120, 160, 255] : wing ? [120, 170, 255, 255] : [0, 0, 0, 0];
        px.set(c, (y * W + x) * 4);
      }
    const png = await sharp(px, { raw: { width: W, height: W, channels: 4 } }).png().toBuffer();
    const old = { avatarUrl: LOOK, chibiPicUrl: null, planetFigures: { [LOOK]: { jupiter: 'https://x/j.png' }, 'https://x/old-look.png': { jupiter: 'https://x/j0.png', [WINGS_KEY]: '20,72' } } as FigureStore };
    const b = make(old);
    (b.s as unknown as { media: { bytesByUrl: unknown } }).media.bytesByUrl = async () => png;
    expect(await b.s.measureMissingWings('u1')).toEqual({ measured: 1, fallback: 0 });
    const w = wingsOf(old.planetFigures, LOOK)!;
    expect(w.l).toBeLessThanOrEqual(36);
    expect(w.r).toBeGreaterThanOrEqual(64);
    expect(old.planetFigures['https://x/old-look.png'][WINGS_KEY]).toBe('20,72');
    expect(b.painted).toHaveLength(0);
    // measured once: never again
    expect(await b.s.measureMissingWings('u1')).toEqual({ measured: 0, fallback: 0 });
  });

  it('M-R325 / M-R326: the painting is kept beside its figure; a cut that fails every retry is not shown, the figure of before stays, and it is recorded', async () => {
    const row = { avatarUrl: LOOK, chibiPicUrl: 'https://x/chibi-before.png', planetFigures: null as FigureStore | null };
    const { s, painted } = make(row);
    // the Saturn chibi's cut fails all the way (two repaints asked for on the key colour); the others pass at once
    ladder.run = async (a) => {
      if (a.kind !== 'saturnChibi') return { ok: true, png: Buffer.from('cut'), how: 'plain', step: 'colour', source: a.first, tries: [], painted: 1 };
      await a.repaint!(1);
      await a.repaint!(2);
      return { ok: false, painted: 3, tries: [{ step: 'colour', failed: ['shape'], reason: '' }, { step: 'model', failed: ['area'], reason: '' }, { step: 'repaint', failed: ['vision'], reason: 'a hand is missing' }, { step: 'repaint2', failed: ['fringe'], reason: '' }] };
    };
    try {
      await s.make({ userId: 'u1', origin: 'https://api' });
    } finally {
      ladder.run = null;
    }
    const e = row.planetFigures![LOOK];
    // not shown: no figure, the mini figure of before stays
    expect(e.saturnChibi).toBeUndefined();
    expect(row.chibiPicUrl).toBe('https://x/chibi-before.png');
    expect(e[cutFailKey('saturnChibi')]).toBe('colour:shape|model:area|repaint:vision|repaint2:fringe');
    // three paintings, each counted; the repaints were asked on the key colour
    const chibi = painted.filter((p) => p.f === 'saturnChibi');
    expect(chibi).toHaveLength(FIGURE_TRIES);
    expect(e[triesKey('saturnChibi')]).toBe(String(FIGURE_TRIES));
    // M-R370: every figure  is asked on its key colour from the first painting
    expect(painted.find((p) => p.f === 'venus')!.prompt).toContain('pure chroma-key green (#00FF00)');
    expect(painted.find((p) => p.f === 'venus')!.prompt).not.toContain('white background');
    // the others: shown, their painting kept, marked as cut by the checked cut
    expect(e.venus).toMatch(/\.png$/);
    expect(e[srcKey('venus')]).toMatch(/\.jpg$/);
    expect(e[cutKey('venus')]).toBe('4:colour');
    expect(Object.keys(figuresOf(row.planetFigures, LOOK))).toHaveLength(7);
    // never painted again (its tries are spent)
    await s.make({ userId: 'u1', origin: 'https://api' });
    expect(painted.filter((p) => p.f === 'saturnChibi')).toHaveLength(FIGURE_TRIES);
  });

  it('M-R370: a figure (the balloons; the boat is no longer painted) is painted on its key colour, and so is its repaint', async () => {
    const row = { avatarUrl: LOOK, chibiPicUrl: null, planetFigures: null as FigureStore | null };
    const { s, painted } = make(row);
    ladder.run = async (a) => {
      const again = a.kind === 'uranus' ? await a.repaint!(1) : null;
      return { ok: true, png: Buffer.from('cut'), how: 'key', step: again ? 'repaint' : 'colour', source: again ?? a.first, tries: [], painted: again ? 2 : 1 };
    };
    try {
      await s.make({ userId: 'u1', origin: 'https://api' });
    } finally {
      ladder.run = null;
    }
    const boat = painted.filter((p) => p.f === 'uranus').map((p) => p.prompt);
    expect(boat).toHaveLength(2);
    for (const b of boat) {
      expect(b).not.toContain('white background');
      expect(b).toContain('pure chroma-key green (#00FF00)');
      expect(b).toContain('no gradient');
    }
    expect(row.planetFigures![LOOK][cutKey('uranus')]).toBe('4:repaint');
    expect(row.planetFigures![LOOK][triesKey('uranus')]).toBe('2');
  });

  it('M-R325 backfill: a figure of before is cut again without painting — its gap goes; one that fails the checks stays as it is, marked', async () => {
    const S = 300;
    const INK = '#3a2a2a';
    const svg = (body: string) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}"><rect width="${S}" height="${S}" fill="#fff"/>${body}</svg>`)).png().toBuffer();
    /** the cut of before: only the white connected to the border went */
    const oldCut = async (src: Buffer) => {
      const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const W = info.width;
      const seen = new Uint8Array(W * info.height);
      const stack = [0];
      seen[0] = 1;
      while (stack.length) {
        const i = stack.pop()!;
        data[i * 4 + 3] = 0;
        for (const j of [i - 1, i + 1, i - W, i + W]) {
          if (j < 0 || j >= seen.length || seen[j] || Math.abs((j % W) - (i % W)) > 1) continue;
          if (data[j * 4] > 227 && data[j * 4 + 1] > 227 && data[j * 4 + 2] > 227) (seen[j] = 1), stack.push(j);
        }
      }
      return sharp(data, { raw: { width: W, height: info.height, channels: 4 } }).png().toBuffer();
    };
    const body = `<circle cx="120" cy="160" r="80" fill="#f4a3c4" stroke="${INK}" stroke-width="6"/>`;
    const arm = `<circle cx="225" cy="160" r="40" fill="none" stroke="#f4a3c4" stroke-width="18"/><circle cx="225" cy="160" r="50" fill="none" stroke="${INK}" stroke-width="5"/><circle cx="225" cy="160" r="30" fill="none" stroke="${INK}" stroke-width="5"/>`;
    const withGap = await oldCut(await svg(body + arm));
    // eaten by the old cut: the outline is open and the white body is gone
    const eaten = await oldCut(await svg(`<circle cx="150" cy="160" r="110" fill="#fff" stroke="${INK}" stroke-width="6" stroke-dasharray="664 27" transform="rotate(-80 150 160)"/><circle cx="150" cy="255" r="12" fill="#f4a3c4" stroke="${INK}" stroke-width="4"/>`));
    const row = {
      avatarUrl: LOOK,
      chibiPicUrl: null,
      planetFigures: { [LOOK]: { mars: 'https://x/mars.png', venus: 'https://x/venus.png', pluto: 'https://x/pluto.png', [cutKey('pluto')]: '4:model' } } as FigureStore,
    };
    const b = make(row);
    (b.s as unknown as { media: { bytesByUrl: unknown } }).media.bytesByUrl = async (_u: string, url: string) => (url.includes('mars') ? withGap : eaten);
    const got = await b.s.recut('u1', 'https://api');
    expect(got).toEqual({ checked: 2, changed: 1, holes: 1, failed: 1, eaten: 1 });
    const e = row.planetFigures[LOOK];
    // the gap went: a new picture, the old one removed; marked as re-cut
    expect(e.mars).not.toBe('https://x/mars.png');
    expect(e[cutKey('mars')]).toBe('r4');
    expect(b.removed).toEqual(['https://x/mars.png']);
    // the eaten one cannot be restored: the figure of before stays, marked for a new painting
    expect(e.venus).toBe('https://x/venus.png');
    expect(e[cutKey('venus')]).toMatch(/^x4:.*area/);
    // already cut by the checked cut: not touched; nothing is ever painted
    expect(e[cutKey('pluto')]).toBe('4:model');
    expect(b.painted).toHaveLength(0);
    // done once
    expect((await b.s.recut('u1', 'https://api')).checked).toBe(0);
  });

  it('client 2026-11-29: the balloons (and a boat painted before) are cut with the paper-gap check; theirs cut before it are cut again, the others are not', async () => {
    // a new look: Uranus goes into the ladder with `gaps`, the others without (Neptune keeps its big holes); client
    // client 2026-12-12: the Mercury jellyfish boat is painted again (cut with the paper-gap check, like the balloons)
    const seen: Record<string, { gaps?: boolean; bigHoles?: boolean } | undefined> = {};
    ladder.run = async (a) => {
      seen[a.kind] = (a as { opt?: { gaps?: boolean; bigHoles?: boolean } }).opt;
      return { ok: true, png: Buffer.from('cut'), how: 'plain', step: 'colour', source: a.first, tries: [], painted: 1 };
    };
    const row = { avatarUrl: LOOK, chibiPicUrl: null, planetFigures: null as FigureStore | null };
    try {
      await make(row).s.make({ userId: 'u1', origin: 'https://api' });
    } finally {
      ladder.run = null;
    }
    expect(seen.mercury).toEqual({ bigHoles: false, gaps: true });
    expect(seen.uranus).toEqual({ bigHoles: false, gaps: true });
    expect(seen.venus).toEqual({ bigHoles: false, gaps: false });
    expect(seen.neptune).toEqual({ bigHoles: true, gaps: false });
    expect(row.planetFigures![LOOK][cutKey('uranus')]).toBe(`${CUT_VERSION}:colour`);

    // which kept figures the re-cut backfill takes
    expect([needsRecut('uranus', undefined), needsRecut('uranus', '2:colour'), needsRecut('mercury', 'r2'), needsRecut('mercury', 'x2:area')]).toEqual([true, true, true, true]);
    // M-R370: every figure cut before the model-first cut (CUT_VERSION 4) is cut again too, whatever its kind
    expect([needsRecut('uranus', '3:colour'), needsRecut('saturnBall', '3:colour'), needsRecut('pluto', '2:colour'), needsRecut('mars', 'r3'), needsRecut('jupiter', 'x3:fringe')]).toEqual([true, true, true, true, true]);
    expect([needsRecut('uranus', '4:model'), needsRecut('mercury', 'r4:model'), needsRecut('uranus', 'x4:blob'), needsRecut('saturnBall', '4:repaint'), needsRecut('mars', 'r4')]).toEqual([false, false, false, false, false]);
    const store = { [LOOK]: { uranus: 'https://x/u.png', [cutKey('uranus')]: '2:colour', [srcKey('uranus')]: 'https://x/u.jpg', mercury: 'https://x/m.png', [cutKey('mercury')]: '4:model', pluto: 'https://x/p.png', [cutKey('pluto')]: '4:colour' } } as FigureStore;
    expect(figuresToRecut(store).map((t) => [t.figure, t.src])).toEqual([['uranus', 'https://x/u.jpg']]);

    // the re-cut runs on the kept painting with the gap check, no painting; passed: marked with the new version
    const kept = { avatarUrl: LOOK, chibiPicUrl: null, planetFigures: structuredClone(store) };
    const b = make(kept);
    const white = await sharp({ create: { width: 16, height: 16, channels: 3, background: '#ffffff' } }).png().toBuffer();
    (b.s as unknown as { media: { bytesByUrl: unknown } }).media.bytesByUrl = async () => white;
    const opts: unknown[] = [];
    ladder.run = async (a) => {
      opts.push([a.kind, (a as { opt?: unknown }).opt, !!a.repaint]);
      return { ok: true, png: Buffer.from('cut'), how: 'model', step: 'model', source: a.first, tries: [], painted: 1 };
    };
    try {
      expect(await b.s.recut('u1', 'https://api')).toMatchObject({ checked: 1, changed: 1, failed: 0 });
    } finally {
      ladder.run = null;
    }
    expect(opts).toEqual([['uranus', { bigHoles: false, gaps: true }, false]]);
    expect(kept.planetFigures[LOOK][cutKey('uranus')]).toBe('r4:model');
    expect(kept.planetFigures[LOOK].uranus).not.toBe('https://x/u.png');
    expect(b.painted).toHaveLength(0);
    expect(figuresToRecut(kept.planetFigures)).toEqual([]);
  });

  it('client 2026-12-05: Mars is no longer painted (the member\'s UFO is); an old Mars figure stays readable and is not painted again', async () => {
    const fresh = { avatarUrl: LOOK, chibiPicUrl: null, planetFigures: null as FigureStore | null };
    const a = make(fresh);
    await a.s.make({ userId: 'u1', origin: 'https://api' });
    expect(fresh.planetFigures![LOOK].mars).toBeUndefined();
    expect(a.painted.some((p) => p.f === 'mars')).toBe(false);

    // (the Venus figure is of the prompt of now — client 2026-12-12: every painted figure's prompt is versioned)
    const row = { avatarUrl: LOOK, chibiPicUrl: null, planetFigures: { [LOOK]: { mars: 'https://x/mars-beam.png', venus: 'https://x/venus.png', 'venus#v': '2' } } as FigureStore };
    const b = make(row);
    expect(await b.s.repaintOld('u1', 'https://api')).toEqual({ repainted: 0, failed: 0, painted: 0 });
    expect(b.painted).toHaveLength(0);
    expect(row.planetFigures[LOOK].mars).toBe('https://x/mars-beam.png');
    expect(figuresOf(row.planetFigures, LOOK).mars).toBe('https://x/mars-beam.png');
    expect(figuresToMake(row.planetFigures, LOOK)).not.toContain('mars');
  });
});

describe('client 2026-12-13: a Saturn kororin ball never shows a person', () => {
  const QA = /crystal-glass ball mascot with a tiny cute face/;
  it('is painted without the look; a ball the check refuses is painted again, then the code-tinted K1 ball is used', async () => {
    const row = { avatarUrl: LOOK, chibiPicUrl: null, planetFigures: null as FigureStore | null };
    const { s, painted } = make(row);
    let checks = 0;
    Object.assign(s, {
      llm: {
        perceive: async (_img: unknown, prompt: string) =>
          QA.test(prompt) ? (checks++, 'NG: a human face peeking out of the top') : '{"pattern": "crimson red and gold", "accessory": "none", "top": "short black hair"}',
      },
    });
    let first: { data: Buffer; mime: string } | null = null;
    ladder.run = async (a) => ((first = a.first as never), { ok: true, png: Buffer.from('cut'), how: 'plain', step: 'colour', source: a.first, tries: [], painted: 1 });
    try {
      await s.make({ userId: 'u1', origin: 'https://api' });
    } finally {
      ladder.run = null;
    }
    const balls = painted.filter((p) => p.f === 'saturnBall');
    expect(balls).toHaveLength(FIGURE_TRIES);
    for (const b of balls) expect(b.refs).toBe(1);
    expect(checks).toBe(FIGURE_TRIES);
    // the last ladder run was the ball's: the tinted K1 ball on the key colour, a real PNG
    expect(first).not.toBeNull();
    const meta = await sharp(first!.data).metadata();
    expect(meta.format).toBe('png');
    expect(figuresOf(row.planetFigures, LOOK).saturnBall).toBeTruthy();
  });
  it('a ball the check passes is cut as painted', async () => {
    const row = { avatarUrl: LOOK, chibiPicUrl: null, planetFigures: null as FigureStore | null };
    const { s, painted } = make(row);
    Object.assign(s, { llm: { perceive: async (_img: unknown, prompt: string) => (QA.test(prompt) ? 'OK' : 'unclear') } });
    await s.make({ userId: 'u1', origin: 'https://api' });
    expect(painted.filter((p) => p.f === 'saturnBall')).toHaveLength(1);
  });
  it('the face detector refuses a small face peeking out even when the vision model says OK; the next ball passes', async () => {
    const row = { avatarUrl: LOOK, chibiPicUrl: null, planetFigures: null as FigureStore | null };
    const { s, painted } = make(row);
    let looked = 0;
    const ball = (s as unknown as { ballPainter: ImageProvider }).ballPainter;
    Object.assign(s, {
      llm: { perceive: async (_img: unknown, prompt: string) => (QA.test(prompt) ? 'OK' : 'unclear') },
      // the first ball: a head 10% of the side (MIKIE's hair of 2026-12-12); the second: the big soft mascot face only
      // a real picture to look into (the fake painter's bytes are not one)
      ballPainter: { ...ball, generate: async (...a: Parameters<ImageProvider['generate']>) => ({ ...(await ball.generate(...a)), data: await sharp({ create: { width: 64, height: 64, channels: 3, background: '#4060e0' } }).png().toBuffer() }) },
      faces: { face: async (_px: Uint8Array, W: number) => (looked++ === 0 ? { x: 0, y: 0, w: W * 0.1, h: W * 0.1, score: 0.8, lm: [] } : { x: 0, y: 0, w: W * 0.4, h: W * 0.4, score: 0.63, lm: [] }) },
    });
    await s.make({ userId: 'u1', origin: 'https://api' });
    expect(painted.filter((p) => p.f === 'saturnBall')).toHaveLength(2);
    expect(looked).toBe(2);
  });
});

describe('client 2026-12-13: the stored ball scan (POST /admin/kororin-scan, read only)', () => {
  it('checks the ball of the look worn now and marks a refused one; nothing is painted', async () => {
    const row = { avatarUrl: LOOK, chibiPicUrl: null, planetFigures: { [LOOK]: { saturnBall: 'https://x/ball.png' } } as FigureStore };
    const { s, painted } = make(row);
    Object.assign(s, { llm: { perceive: async () => 'NG: a face peeking out' } });
    expect(await s.scanBall('u1')).toEqual({ checked: 1, flagged: 'a face peeking out' });
    expect(row.planetFigures[LOOK]['saturnBall#human']).toBe('vision: a face peeking out');
    Object.assign(s, { llm: { perceive: async () => 'OK' } });
    expect(await s.scanBall('u1')).toEqual({ checked: 1, flagged: null });
    expect(row.planetFigures[LOOK]['saturnBall#human']).toBe('');
    expect(painted).toHaveLength(0);
    // free=1: the face detector only, the vision model is not asked
    (s as unknown as { media: { bytesByUrl: unknown } }).media.bytesByUrl = async () => sharp({ create: { width: 64, height: 64, channels: 3, background: '#4060e0' } }).png().toBuffer();
    let asked = 0;
    Object.assign(s, { llm: { perceive: async () => (asked++, 'OK') }, faces: { face: async (_px: Uint8Array, W: number) => ({ x: 0, y: 0, w: W * 0.06, h: W * 0.06, score: 0.9, lm: [] }) } });
    expect((await s.scanBall('u1', true)).flagged).toMatch(/^a face 6% of the side/);
    expect(row.planetFigures[LOOK]['saturnBall#human']).toMatch(/^face: /);
    expect(asked).toBe(0);
    const none = make({ avatarUrl: LOOK, chibiPicUrl: null, planetFigures: null });
    expect(await none.s.scanBall('u1')).toEqual({ checked: 0, flagged: null });
  });
});
