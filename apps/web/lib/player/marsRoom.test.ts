import { MARS_ROOMS, MARS_UFO_CATALOG, ufoOfLook, type HomeWork } from '@obolo/shared';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MARS_RINGS, MARS_SPOTS, marsSky, marsSkyMotion, marsSpotBox } from '../planetTemplate/marsSky';
import { MARS_CAST_UFOS, MARS_ROOM_LAYOUTS, MARS_ROOM_NAMES, marsUfoPicture, firstPoster, otherWork, posterAfterDrag, posterAt, roomBox, roomPicture, screenZoom } from './marsRoom';
import { MISAKO_WORK_ID } from './theater';

const PUB = join(__dirname, '../../public');
const work = (o: Partial<HomeWork> & { id: string }): HomeWork => ({ kind: 'planet_post', author: { id: 'u1', name: 'A' }, rel: 'stranger', text: '', title: 't', url: null, thumbUrl: null, flownAt: '2026-12-05T00:00:00Z', ...o }) as HomeWork;

describe('client 2026-12-05 (Mars phase 2): everyone on Mars rides their own UFO', () => {
  it('a member: their painted UFO when made, else their catalog UFO empty (never the old Mars figure, never a demo person)', () => {
    expect(marsUfoPicture('u1', work({ id: 'w1', author: { id: 'u1', name: 'A', figure: 'https://x/old-mars-figure.png', ufo: { ufo: '07', url: 'https://x/ufo-me.png' } } }))).toBe('https://x/ufo-me.png');
    expect(marsUfoPicture('u1', work({ id: 'w1', author: { id: 'u1', name: 'A', figure: 'https://x/old-mars-figure.png', ufo: { ufo: '07', url: null } } }))).toBe('/planets/mars-ufo/ufo-07.webp');
    // no UFO in the feed (an older server, a preview): the same pick the server makes
    expect(marsUfoPicture('u1', work({ id: 'w1', author: { id: 'u1', name: 'A', pic: 'https://x/look.png' } }))).toBe(`/planets/mars-ufo/ufo-${ufoOfLook('u1', 'https://x/look.png')}.webp`);
  });
  it('the cast and the story\'s MISAKO⭐︎: theirs painted once', () => {
    expect(marsUfoPicture('cast-kimorin', work({ id: 'cast-kimorin-mars' }))).toBe('/planets/mars-ufo/cast-kimorin.webp');
    expect(marsUfoPicture('story-MISAKO⭐︎', work({ id: MISAKO_WORK_ID }))).toBe('/planets/mars-ufo/cast-misako.webp');
  });
  it('every UFO picture is in the app', () => {
    for (const u of MARS_UFO_CATALOG) expect(existsSync(join(PUB, `planets/mars-ufo/ufo-${u}.webp`)), u).toBe(true);
    for (const k of MARS_CAST_UFOS) expect(existsSync(join(PUB, `planets/mars-ufo/cast-${k}.webp`)), k).toBe(true);
  });
});

describe('client 2026-12-05: the Mars home — eight UFOs in the open sky', () => {
  const W = 390;
  const H = 844;
  it('eight spots, apart from each other and off the painted ring stages', () => {
    expect(MARS_SPOTS).toHaveLength(8);
    expect(marsSkyMotion().max).toBe(8);
    const boxes = MARS_SPOTS.map((_, i) => marsSpotBox(i, W, H));
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        const overlap = Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
        expect(overlap, `${i}/${j}`).toBeLessThan(0.002);
      }
    for (const [i, b] of boxes.entries())
      for (const [cx, cy, hw, hh] of MARS_RINGS) {
        // the UFO's lower half (the saucer) never sits on a ring
        const inX = b.r > cx - hw && b.l < cx + hw;
        const inY = b.b > cy - hh && (b.t + b.b) / 2 < cy + hh;
        expect(inX && inY, `spot ${i} on the ring at ${cx},${cy}`).toBe(false);
      }
  });
  it('a UFO dropped on a ring stage or above the top bar is moved into the open sky', () => {
    const [cx, cy] = MARS_RINGS[0];
    expect(Math.abs(marsSky(cx, cy).y - cy)).toBeGreaterThan(0.04);
    expect(marsSky(0.5, 0.02).y).toBeGreaterThanOrEqual(0.16);
  });
  it('they hover: a little bob and drift around their spot, flying in from the nearer side', () => {
    const m = marsSkyMotion();
    const b = m.spawn(0, 0, W, H);
    expect(b.x).toBeGreaterThan(W);
    for (let k = 0; k < 400; k++) m.step(b, 1 / 30, W, H);
    expect(Math.abs(b.x - MARS_SPOTS[0][0] * W)).toBeLessThan(14);
    expect(Math.abs(b.y - MARS_SPOTS[0][1] * H)).toBeLessThan(12);
  });
});

describe('client 2026-12-05: the theater rooms', () => {
  it('18 rooms, each painted, measured and named; a person\'s room is fixed', () => {
    expect(MARS_ROOMS).toHaveLength(18);
    for (const r of MARS_ROOMS) {
      expect(existsSync(join(PUB, `planets/mars-room/room-${r}.webp`)), r).toBe(true);
      const l = MARS_ROOM_LAYOUTS[r];
      expect(l, r).toBeTruthy();
      expect(MARS_ROOM_NAMES[r], r).toBeTruthy();
      const [cx, cy, s] = l.screen;
      // a big square screen in the upper-middle; the posters' arc under it; the UFO beside it, inside the picture
      expect(s, r).toBeGreaterThan(0.25);
      expect(cx - s / 2, r).toBeGreaterThan(0.05);
      expect(cx + s / 2, r).toBeLessThan(0.95);
      expect(cy + (s * 9) / 16 / 2, r).toBeLessThan(l.arc);
      expect(l.ufo[0] + l.ufo[2] / 2, r).toBeLessThanOrEqual(1.01);
    }
    expect(roomPicture('p1')).toBe(roomPicture('p1'));
  });
  it('the posters: the one in front biggest in the middle, the others smaller, curving down to the sides, far ones gone', () => {
    const f = posterAt(0, 0.77);
    const n = posterAt(1, 0.77);
    expect(f.x).toBeCloseTo(0.5, 5);
    expect(n.x).toBeGreaterThan(f.x);
    expect(n.y).toBeGreaterThan(f.y);
    expect(n.scale).toBeLessThan(f.scale);
    expect(posterAt(-1, 0.77).x).toBeLessThan(0.5);
    expect(posterAt(4, 0.77).opacity).toBe(0);
    expect(posterAfterDrag(2, 1.4, 5)).toBe(1);
    expect(firstPoster(5)).toBe(2);
    expect(firstPoster(1)).toBe(0);
    expect(posterAfterDrag(0, -9, 5)).toBe(4);
  });
  it('playing: the camera moves in so the screen fills most of the width, and the room still covers the screen', () => {
    const box = roomBox(390, 844);
    const s = 0.44 * box.width;
    const z = screenZoom({ cx: box.left + 0.5 * box.width, cy: box.top + 0.44 * box.height, s, target: { x: 195, y: 844 * 0.34, s: 390 * 0.92 }, box, w: 390, h: 844 });
    expect(z.scale * s).toBeGreaterThan(300);
    expect(z.x).toBeLessThanOrEqual(-z.scale * box.left + 0.01);
    expect(z.x + z.scale * (box.left + box.width)).toBeGreaterThanOrEqual(389.99);
  });
  it('⏭: a random work of ANOTHER person; alone: none', () => {
    const pool = [
      { id: 'me', name: 'me', works: [work({ id: 'a' })] },
      { id: 'b', name: 'B', works: [work({ id: 'b1' }), work({ id: 'b2' })] },
    ];
    expect(otherWork(pool, 'me', () => 0.99)?.work.id).toBe('b2');
    expect(otherWork(pool, 'me', () => 0)?.id).toBe('b');
    expect(otherWork([pool[0]], 'me')).toBeNull();
  });
});
