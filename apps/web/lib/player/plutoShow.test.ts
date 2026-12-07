import { describe, expect, it } from 'vitest';
import type { HomeWork } from '@obolo/shared';
import type { HomePerson } from '@/lib/planetTemplate/people';
import {
  METEOR,
  PLUTO_BOXES,
  PLUTO_SHOW_MODES,
  SLED,
  excerptOf,
  farStar,
  meteorLayout,
  meteorPhaseAt,
  meteorPose,
  meteorTurn,
  pageRoom,
  passedNear,
  postAhead,
  postsIn,
  readStay,
  showBooks,
  sledProject,
  stepOf,
  stepSled,
  treesIn,
  typedAt,
} from './plutoShow';

const work = (id: string): HomeWork => ({ id, title: id, kind: 'book', thumbUrl: null, text: '' }) as unknown as HomeWork;
const person = (id: string, works: string[]): HomePerson => ({ id, name: id, rel: 'oshi', figure: null, sprite: '', face: null, works: works.map(work) }) as HomePerson;

describe('冥王星のショー', () => {
  it('has the two modes: watch and play', () => {
    expect(PLUTO_SHOW_MODES.map((m) => m.id)).toEqual(['meteor', 'sled']);
    expect(PLUTO_SHOW_MODES.map((m) => m.sub)).toEqual(['見て楽しむ', '動かして遊ぶ']);
  });

  it('takes each person’s newest book in turn, once each, at most max', () => {
    const ppl = [person('a', ['a1', 'a2']), person('b', ['b1']), person('a', ['x']), person('c', [])];
    expect(showBooks(ppl).map((b) => b.work.id)).toEqual(['a1', 'b1']);
    expect(showBooks(ppl, 2).map((b) => b.work.id)).toEqual(['a1', 'b1', 'a2']);
    expect(showBooks(ppl, 2, 2)).toHaveLength(2);
  });

  it('cuts the first lines after a sentence, never longer than the room', () => {
    const pages = [{ text: '' }, { text: 'むかしむかし、雪の星に小さな図書館がありました。そこには一冊だけ、だれにも読まれない本がありました。' }, { text: 'つづき' }];
    const e = excerptOf(pages, 30);
    expect(e.endsWith('。')).toBe(true);
    expect(e.length).toBeLessThanOrEqual(31);
    expect(excerptOf([{ text: '短い' }], 70)).toBe('短い');
    expect(excerptOf([], 70)).toBe('');
    // no sentence end in reach: cut with …
    const long = 'あ'.repeat(200);
    expect(excerptOf([{ text: long }], 40)).toBe('あ'.repeat(40) + '…');
  });

  it('writes the words out over time, pausing a little at stops', () => {
    expect(typedAt('あいう', 0)).toBe(0);
    expect(typedAt('あいう', 10)).toBe(3);
    expect(typedAt('あ。い', 2 / 13)).toBe(1);
    expect(typedAt('あいうえお', 2 / 13)).toBe(2);
  });

  it('wraps the skips', () => {
    expect(stepOf(0, -1, 4)).toBe(3);
    expect(stepOf(3, 1, 4)).toBe(0);
    expect(stepOf(0, 1, 0)).toBe(0);
  });

  it('runs a book’s turn through fly, open, read, close, leave, then done', () => {
    const r = readStay(40);
    expect(r).toBeGreaterThanOrEqual(6);
    expect(r).toBeLessThanOrEqual(13);
    expect(meteorPhaseAt(0, r).phase).toBe('fly');
    expect(meteorPhaseAt(METEOR.fly + 0.1, r).phase).toBe('open');
    expect(meteorPhaseAt(METEOR.fly + METEOR.open + 1, r).phase).toBe('read');
    expect(meteorPhaseAt(meteorTurn(r) - 0.05, r).phase).toBe('leave');
    expect(meteorPhaseAt(meteorTurn(r) + 0.05, r).phase).toBe('done');
    expect(readStay(500)).toBe(13);
  });

  it('falls in from the upper right with a tail, rests open, leaves to the lower left', () => {
    const at = [0.5, 0.42] as const;
    const start = meteorPose('fly', 0, 0, at);
    expect(start.x).toBeGreaterThan(1);
    expect(start.y).toBeLessThan(0);
    expect(start.tail).toBeGreaterThan(0.9);
    const rest = meteorPose('fly', 1, 0, at);
    expect(Math.abs(rest.x - 0.5)).toBeLessThan(0.01);
    expect(rest.tail).toBeLessThan(0.01);
    expect(meteorPose('open', 1, 0, at).open).toBeCloseTo(1);
    expect(meteorPose('read', 0.5, 3, at).open).toBe(1);
    expect(meteorPose('close', 1, 0, at).open).toBeCloseTo(0);
    const gone = meteorPose('leave', 1, 0, at);
    expect(gone.x).toBeLessThan(0);
    expect(gone.y).toBeGreaterThan(0.9);
  });

  it('lays the open book out by its pages: wide on a phone, beside the card on a wide screen', () => {
    const o = PLUTO_BOXES.open;
    const span = o.right[0] + o.right[2] - o.left[0];
    const phone = meteorLayout(390, 844, o);
    expect(phone.wide).toBe(false);
    expect(span * phone.w).toBeCloseTo(390 * 0.96, 0);
    // the pages' middle is the screen's middle
    expect(phone.at[0] * 390 + (o.left[0] + span / 2 - 0.5) * phone.w).toBeCloseTo(195, 0);
    expect(phone.pageW).toBeGreaterThan(160);
    const desk = meteorLayout(1440, 900, o);
    expect(desk.wide).toBe(true);
    expect(span * desk.w).toBeLessThanOrEqual(1440 * 0.58 + 0.5);
    expect(desk.pageH).toBeLessThanOrEqual(900 * 0.66 + 0.5);
    const land = meteorLayout(844, 390, o);
    expect(land.pageH).toBeLessThanOrEqual(390 * 0.66 + 0.5);
    expect(pageRoom(phone.pageW, phone.pageH)).toBeGreaterThanOrEqual(36);
    expect(pageRoom(desk.pageW, desk.pageH)).toBeGreaterThan(pageRoom(phone.pageW, phone.pageH));
    expect(pageRoom(4000, 4000)).toBe(110);
  });

  it('crosses far shooting stars now and then, the same every time', () => {
    let seen = 0;
    for (let t = 0; t < 30; t += 0.1) if (farStar(1, t)) seen++;
    expect(seen).toBeGreaterThan(10);
    expect(seen).toBeLessThan(300);
    expect(farStar(2, 7.3)).toEqual(farStar(2, 7.3));
  });

  it('steers the sled smoothly and keeps it on the snowfield', () => {
    let s = { x: 0, h: 0, z: 0 };
    for (let i = 0; i < 300; i++) s = stepSled(s, 1, 1 / 60);
    // pushed against the right edge: held there, turned gently back
    expect(s.x).toBeGreaterThan(0.97);
    expect(s.x).toBeLessThanOrEqual(1);
    expect(s.z).toBeGreaterThan(SLED.speed * 4);
    const slow = stepSled({ x: 0, h: 0, z: 0 }, 0, 1, SLED.speed * SLED.slow);
    expect(slow.z).toBeCloseTo(SLED.speed * SLED.slow);
  });

  it('places a book lantern post every so often, left and right in turn, the books in turn', () => {
    const ps = postsIn(0, SLED.postGap * 5, 3);
    expect(ps.map((p) => p.book)).toEqual([0, 1, 2, 0]);
    expect(ps[0].x).toBeLessThan(0);
    expect(ps[1].x).toBeGreaterThan(0);
    for (const p of ps) expect(Math.abs(p.x)).toBeLessThanOrEqual(0.8);
    expect(postsIn(0, 100, 0)).toEqual([]);
    expect(postAhead(0, 3)?.n).toBe(1);
  });

  it('brings a book’s words up only when passing close to its post', () => {
    const p = postsIn(0, SLED.postGap * 2, 2)[0];
    expect(passedNear(p.z - 0.1, { x: p.x, h: 0, z: p.z + 0.05 }, p)).toBe(true);
    expect(passedNear(p.z - 0.1, { x: p.x + 1, h: 0, z: p.z + 0.05 }, p)).toBe(false);
    expect(passedNear(p.z + 0.1, { x: p.x, h: 0, z: p.z + 0.2 }, p)).toBe(false);
  });

  it('projects nearer things bigger and lower, nothing behind the camera', () => {
    const near = sledProject(0, 0, 2, 0, 390, 844)!;
    const far = sledProject(0, 0, 20, 0, 390, 844)!;
    expect(near.s).toBeGreaterThan(far.s);
    expect(near.sy).toBeGreaterThan(far.sy);
    expect(sledProject(0, 0, 0, 0, 390, 844)).toBeNull();
  });

  it('lines the sides with pines, drifts and the odd snowman, always outside the ride', () => {
    const ts = treesIn(0, 200);
    expect(ts.length).toBeGreaterThan(60);
    for (const t of ts) {
      expect(t.out).toBeGreaterThan(0);
      expect([0, 1, 2, 3]).toContain(t.pic);
    }
    expect(treesIn(0, 200)).toEqual(ts);
  });
});
