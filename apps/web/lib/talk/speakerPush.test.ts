import { describe, expect, it } from 'vitest';
import { cropOf, freshPush, planPush, pushAt, pushFrame, PUSH, type PushGeom, type PushIn, type PushMemory, type PushShot } from './speakerPush';

const seq = (...xs: number[]) => {
  let k = 0;
  return () => xs[k++ % xs.length];
};
const base: PushIn = { who: 'kimorin', durMs: 2800, listeners: ['kimorin', 'mikie', 'misako'], level: 'normal', group: true };

/** plan a run of lines in order, as the stage does */
function run(lines: Partial<PushIn>[], o: Partial<PushIn> = {}, rand = seq(0.1, 0.6, 0.3, 0.8, 0.45)): PushShot[] {
  let mem: PushMemory = freshPush();
  let prev: { who: string; dur: number } | null = null;
  return lines.map((l) => {
    const r = planPush({ ...base, ...o, ...l, prevWho: prev?.who ?? null, prevDurMs: prev?.dur ?? null, gapMs: l.gapMs ?? 2500 } as PushIn, mem, rand);
    mem = r.mem;
    prev = { who: r.shot.on, dur: l.durMs ?? base.durMs };
    return r.shot;
  });
}

describe('the speaker push: a new speaker', () => {
  it('snaps in big and fast, with a little overshoot and blur, and pulls back after', () => {
    const [s] = run([{ who: 'kimorin' }]);
    expect(s.on).toBe('kimorin');
    expect(s.size).toBe('bust');
    expect(s.reach).toBe(1);
    expect(s.inMs).toBeLessThanOrEqual(400);
    expect(s.overshoot).toBe(true);
    expect(s.blur).toBe(true);
    expect(s.outMs).toBeGreaterThan(0);
  });

  it('never pushes the same way twice running, over a long talk', () => {
    const who = ['kimorin', 'mikie', 'misako', 'kimorin', 'misako', 'mikie', 'kimorin', 'mikie', 'misako', 'kimorin', 'mikie', 'misako'];
    for (const r of [seq(0.05, 0.9, 0.5), seq(0.3, 0.7), seq(0.99, 0.01, 0.5, 0.2)]) {
      const shots = run(who.map((w) => ({ who: w })), { level: 'strong' }, r);
      for (let k = 1; k < shots.length; k++) expect(shots[k].style, `line ${k}`).not.toBe(shots[k - 1].style);
      // several kinds of push show up, not one
      expect(new Set(shots.map((s) => s.style)).size).toBeGreaterThanOrEqual(3);
    }
  });

  it('the dutch angle is つよめ\'s (or the director\'s tilt); an arc swings from alternate sides', () => {
    const normal = run(Array.from({ length: 12 }, (_, k) => ({ who: ['kimorin', 'mikie', 'misako'][k % 3] })), {}, seq(0.62, 0.62, 0.62));
    expect(normal.some((s) => s.style === 'dutch')).toBe(false);
    const [tilted] = run([{ who: 'mikie', cam: 'tilt' }], { level: 'strong' });
    expect(tilted.style).toBe('dutch');
    expect(Math.abs(tilted.tilt)).toBeGreaterThan(0);
    const arcs = run(Array.from({ length: 16 }, (_, k) => ({ who: ['kimorin', 'mikie', 'misako'][k % 3] })), {}, seq(0.4, 0.4, 0.4, 0.1)).filter((s) => s.style === 'arc');
    expect(arcs.length).toBeGreaterThanOrEqual(2);
    for (let k = 1; k < arcs.length; k++) expect(arcs[k].arc).toBe(-arcs[k - 1].arc as -1 | 1);
  });

  it('a reaction push shows a listener first, then the speaker', () => {
    // the roll lands on "reaction" (the last in the pool)
    const [s] = run([{ who: 'kimorin', durMs: 4000 }], {}, seq(0.99));
    expect(s.style).toBe('reaction');
    expect(s.from).not.toBeNull();
    expect(s.from).not.toBe('kimorin');
    expect(pushAt(s, 100)).toMatchObject({ on: s.from, reaction: true });
    expect(pushAt(s, s.fromMs + 10)).toMatchObject({ on: 'kimorin', reaction: false });
  });
});

describe('the same speaker again, and quick exchanges', () => {
  it('the same speaker stays in, reframed (the size flips, no overshoot)', () => {
    const [a, b, c] = run([{ who: 'mikie' }, { who: 'mikie' }, { who: 'mikie' }]);
    expect(b.style).toBe('stay');
    expect(b.size).not.toBe(a.size);
    expect(b.overshoot).toBe(false);
    expect(c.style).toBe('stay');
    expect(c.size).not.toBe(b.size);
  });

  it('short lines back and forth are whip cuts, toward the new speaker\'s side', () => {
    const shots = run([
      { who: 'kimorin', durMs: 1500 },
      { who: 'mikie', durMs: 1400, gapMs: 300, side: -1 },
      { who: 'kimorin', durMs: 1600, gapMs: 400, side: 1 },
    ]);
    expect(shots[1].style).toBe('whip');
    expect(shots[1].whip).toBe(-1);
    expect(shots[1].inMs).toBeLessThan(250);
    expect(shots[2].style).toBe('whip');
    expect(shots[2].whip).toBe(1);
  });

  it('a slow reply after a short line is not a whip', () => {
    const shots = run([{ who: 'kimorin', durMs: 1500 }, { who: 'mikie', durMs: 1400, gapMs: 4000 }]);
    expect(shots[1].style).not.toBe('whip');
  });
});

describe('a long line does not just hold', () => {
  const long = { who: 'kimorin', durMs: 8000, breaksMs: [2200, 4300, 6100] };

  it('drifts, reframes at the sentence breaks, cuts away to a listener once, and changes the sky', () => {
    const [s] = run([long], {}, seq(0.2));
    expect(s.drift).toBeGreaterThan(1);
    const reframes = s.beats.filter((b) => b.kind === 'reframe');
    expect(reframes.length).toBeGreaterThanOrEqual(2);
    // the sizes alternate
    for (let k = 1; k < reframes.length; k++) expect(reframes[k].size).not.toBe(reframes[k - 1].size);
    const cut = s.beats.filter((b) => b.kind === 'cutaway');
    expect(cut).toHaveLength(1);
    expect(['mikie', 'misako']).toContain(cut[0].on);
    expect(cut[0].atMs).toBeGreaterThan(8000 * 0.3);
    expect(cut[0].atMs + cut[0].ms).toBeLessThan(8000 * 0.75);
    expect(s.beats.some((b) => b.kind === 'sky')).toBe(true);
    // no reframe lands during the cutaway
    for (const r of reframes) expect(r.atMs < cut[0].atMs || r.atMs > cut[0].atMs + cut[0].ms).toBe(true);
    // in time order
    expect(s.beats.map((b) => b.atMs)).toEqual([...s.beats.map((b) => b.atMs)].sort((a, b) => a - b));
  });

  it('pushAt follows the beats: the cutaway, then back on the speaker', () => {
    const [s] = run([long], {}, seq(0.2));
    const cut = s.beats.find((b) => b.kind === 'cutaway')!;
    expect(pushAt(s, cut.atMs + 50)).toMatchObject({ on: cut.on, cutaway: true });
    expect(pushAt(s, cut.atMs + cut.ms + 20)).toMatchObject({ on: 'kimorin', cutaway: false });
    const r = s.beats.find((b) => b.kind === 'reframe')!;
    expect(pushAt(s, r.atMs + 10).size).toBe(r.size);
  });

  it('a long line with no sentence break still reframes once', () => {
    const [s] = run([{ who: 'kimorin', durMs: 4200 }]);
    expect(s.beats.filter((b) => b.kind === 'reframe')).toHaveLength(1);
  });

  it('the cutaways go round the listeners and not on every long line', () => {
    const shots = run([long, { ...long, who: 'mikie' }, { ...long, who: 'misako' }, { ...long, who: 'kimorin' }], {}, seq(0.2));
    const cuts = shots.map((s) => s.beats.find((b) => b.kind === 'cutaway')?.on ?? null);
    expect(cuts.filter(Boolean).length).toBeGreaterThanOrEqual(2);
    // the sky changes at most every other long line
    const skies = shots.map((s) => s.beats.some((b) => b.kind === 'sky'));
    for (let k = 1; k < skies.length; k++) expect(skies[k] && skies[k - 1]).toBe(false);
  });

  it('a talk of two (your back the only listener) reframes but never cuts away', () => {
    const [s] = run([{ ...long, group: false }], { listeners: ['kimorin'] });
    expect(s.beats.some((b) => b.kind === 'cutaway')).toBe(false);
    expect(s.beats.some((b) => b.kind === 'reframe')).toBe(true);
  });
});

describe('the 演出 dial, reduced motion, the lite tier', () => {
  it('ひかえめ: a gentle waist-up ease, part of the way in — no overshoot, blur, angles, whips, cutaways or sky', () => {
    const shots = run(
      [
        { who: 'kimorin', durMs: 8000, breaksMs: [2500, 5000] },
        { who: 'mikie', durMs: 1400, gapMs: 200 },
        { who: 'kimorin', durMs: 1400, gapMs: 200, cam: 'tilt' },
      ],
      { level: 'calm' },
    );
    for (const s of shots) {
      expect(s.size).toBe('waist');
      expect(s.reach).toBeLessThan(0.6);
      expect(s.inMs).toBeGreaterThanOrEqual(600);
      expect(s).toMatchObject({ overshoot: false, blur: false, lines: false, tilt: 0, arc: 0, whip: 0, from: null });
      expect(s.style).not.toBe('whip');
      expect(s.beats.some((b) => b.kind === 'cutaway' || b.kind === 'sky')).toBe(false);
    }
  });

  it('reduced motion: only a breath — no beats, no blur', () => {
    const [s] = run([{ who: 'kimorin', durMs: 8000, breaksMs: [2500, 5000] }], { reduced: true, level: 'strong' });
    expect(s.reach).toBeLessThan(0.2);
    expect(s.beats).toHaveLength(0);
    expect(s.drift).toBe(1);
    expect(s).toMatchObject({ overshoot: false, blur: false, lines: false, tilt: 0 });
  });

  it('the lite tier keeps the push but drops the blur and the zoom lines', () => {
    const [s] = run([{ who: 'kimorin' }], { lite: true, level: 'strong' });
    expect(s.overshoot).toBe(true);
    expect(s).toMatchObject({ blur: false, lines: false });
  });

  it('your own line (your back in front) only breathes', () => {
    const [s] = run([{ who: 'me', self: true, durMs: 6000 }]);
    expect(s.style).toBe('breath');
    expect(s.reach).toBeLessThan(0.3);
    expect(s.overshoot).toBe(false);
  });
});

describe('pushFrame: the frame fills the room under the words', () => {
  // a phone portrait: 390×844, the stage 388 px tall over a 150 px dock, the words reaching down to y=330
  const g = { w: 390, h: 844, stageTop: 306, stageH: 388, wordsBottom: 330, x: 0.3, bottom: 0, boxH: 370, headAt: 0.16 };
  const screenY = (gg: PushGeom, f: ReturnType<typeof pushFrame>, y: number) => gg.stageTop + f.oy + (y - f.oy) * f.s + f.ty;

  it('a bust-up is big (the crop fills the room) and the head stays under the words', () => {
    const f = pushFrame(g, 'bust');
    const c = cropOf(g, 'bust');
    expect(f.s).toBeGreaterThan(1.8);
    expect(screenY(g, f, c.top)).toBeGreaterThanOrEqual(g.wordsBottom);
    // the crop's bottom reaches the stage's bottom
    expect(screenY(g, f, c.bottom)).toBeCloseTo(g.stageTop + g.stageH, 0);
    // centred
    expect(f.ox + f.tx).toBeCloseTo(g.w / 2, 0);
  });

  it('a measured figure: the crop runs from over its head to its chest, whatever its size in the picture', () => {
    // a small figure low in its picture (its head at 40% down): the crop starts at its head, not the picture's top
    const small = { ...g, fig: { top: 0.4, neck: 0.55, b: 0.98 } };
    const c = cropOf(small, 'bust');
    const picTop = g.stageH - g.boxH;
    expect(c.top).toBeGreaterThan(picTop + g.boxH * 0.35);
    expect(c.top).toBeLessThan(picTop + g.boxH * 0.4);
    expect(c.bottom).toBeCloseTo(Math.min(picTop + g.boxH * (0.55 + 0.15 * 1.6), c.top + (c.feet - c.top) * PUSH.cropMost.bust), 0);
    expect(c.feet).toBeCloseTo(picTop + g.boxH * 0.98, 0);
    const f = pushFrame(small, 'bust');
    expect(screenY(small, f, c.top)).toBeGreaterThanOrEqual(g.wordsBottom);
    // a figure whose neck is hidden (a cloak: a third of it measured as the head) still gets a close bust-up
    const cloak = { ...g, fig: { top: 0.05, neck: 0.36, b: 1 } };
    const cc = cropOf(cloak, 'bust');
    expect(cc.bottom - cc.top).toBeLessThanOrEqual((cc.feet - cc.top) * PUSH.cropMost.bust + 0.5);
    // a waist-up of it is never past its feet
    expect(cropOf(small, 'waist').bottom).toBeLessThanOrEqual(picTop + g.boxH * 0.98);
    // the head's middle off the box's line is where the frame centres
    const off = pushFrame({ ...small, fig: { ...small.fig, dx: 30 } }, 'bust');
    expect(off.ox + off.tx).toBeCloseTo(g.w / 2, 0);
    expect(off.ox).toBeCloseTo(g.x * g.w + 30, 0);
  });

  it('a waist-up is smaller than a bust-up; a reframe nudges off centre', () => {
    expect(pushFrame(g, 'waist').s).toBeLessThan(pushFrame(g, 'bust').s);
    const r = pushFrame(g, 'bust', { dx: 0.5 });
    expect(r.ox + r.tx).toBeGreaterThan(g.w / 2);
  });

  it('part of the way in (ひかえめ): smaller, and the feet never lift off the floor', () => {
    const f = pushFrame(g, 'waist', { reach: PUSH.calmReach });
    expect(f.s).toBeGreaterThan(1);
    expect(f.s).toBeLessThan(pushFrame(g, 'waist').s);
    expect(screenY(g, f, g.stageH - g.bottom)).toBeGreaterThanOrEqual(g.stageTop + g.stageH - 0.5);
    expect(screenY(g, f, cropOf(g, 'waist').top)).toBeGreaterThanOrEqual(g.wordsBottom);
  });

  it('a head that reached into the words is brought down below them', () => {
    const gg = { ...g, wordsBottom: 420 };
    const f = pushFrame(gg, 'bust');
    expect(screenY(gg, f, cropOf(gg, 'bust').top)).toBeGreaterThanOrEqual(420);
  });

  it('never past the cap, on a wide screen too', () => {
    const wide = { ...g, w: 1180, h: 820, stageTop: 203, stageH: 467, wordsBottom: 180, x: 0.42, boxH: 460 };
    const f = pushFrame(wide, 'bust');
    expect(f.s).toBeLessThanOrEqual(PUSH.maxScale);
    expect(pushFrame(wide, 'bust', { max: 1.06 }).s).toBeLessThanOrEqual(1.06);
  });
});
