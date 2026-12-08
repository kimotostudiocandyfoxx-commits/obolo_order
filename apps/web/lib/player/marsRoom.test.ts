import { MARS_COLOURS, MARS_ROOM_DESIGNS, type HomeWork } from '@obolo/shared';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MARS_SPOTS, MARS_SPOTS_LAND, marsSky, marsSkyMotion, marsSpotBox } from '../planetTemplate/marsSky';
import { MARS_CAST_RIDERS, MARS_ROOM_NAMES, MARS_ROOM_SCREENS, marsColourOfWork, marsRiderPicture, marsRoomLayoutOf, riderBoxOf, firstPoster, otherWork, posterAfterDrag, posterAt, roomBox, roomOf, roomPicture, screenZoom } from './marsRoom';
import { MISAKO_WORK_ID } from './theater';

const PUB = join(__dirname, '../../public');
const work = (o: Partial<HomeWork> & { id: string }): HomeWork => ({ kind: 'planet_post', author: { id: 'u1', name: 'A' }, rel: 'stranger', text: '', title: 't', url: null, thumbUrl: null, flownAt: '2026-12-05T00:00:00Z', ...o }) as HomeWork;

describe('client 2026-12-06 (Mars on GPT): everyone on Mars is a rider on a disc of their colour', () => {
  it('a member: their painted rider when made, else the empty glowing disc of their colour (never the old Mars figure)', () => {
    expect(marsRiderPicture('u1', work({ id: 'w1', author: { id: 'u1', name: 'A', figure: 'https://x/old-mars-figure.png', rider: { colour: 'sky', url: 'https://x/rider-me.png' } } }))).toBe('https://x/rider-me.png');
    expect(marsRiderPicture('u1', work({ id: 'w1', author: { id: 'u1', name: 'A', rider: { colour: 'pink', url: null } } }))).toBe('/planets/mars-rider/disc-pink.webp');
    expect(marsColourOfWork('u1', work({ id: 'w1', author: { id: 'u1', name: 'A', rider: { colour: 'pink', url: null } } }))).toBe('pink');
    // no rider in the feed (an older server, a preview): the stable colour of the id
    const c = marsColourOfWork('u1', work({ id: 'w1' }));
    expect(MARS_COLOURS).toContain(c);
    expect(marsRiderPicture('u1', work({ id: 'w1' }))).toBe(`/planets/mars-rider/disc-${c}.webp`);
  });
  it("the cast and the story's MISAKO⭐︎: theirs painted once, in their fixed colour", () => {
    expect(marsRiderPicture('cast-kimorin', work({ id: 'cast-kimorin-mars' }))).toBe('/planets/mars-rider/cast-kimorin.webp');
    expect(marsRiderPicture('story-MISAKO⭐︎', work({ id: MISAKO_WORK_ID }))).toBe('/planets/mars-rider/cast-misako.webp');
    expect(marsColourOfWork('story-MISAKO⭐︎', work({ id: MISAKO_WORK_ID }))).toBe('red');
  });
  it('every rider and empty disc picture is in the app; the retired UFOs are gone', () => {
    for (const k of MARS_CAST_RIDERS) expect(existsSync(join(PUB, `planets/mars-rider/cast-${k}.webp`)), k).toBe(true);
    for (const c of MARS_COLOURS) expect(existsSync(join(PUB, `planets/mars-rider/disc-${c}.webp`)), c).toBe(true);
    expect(existsSync(join(PUB, 'planets/mars-ufo'))).toBe(false);
  });
});

describe('client 2026-12-06: the Mars home — eight riders in the open sky', () => {
  const W = 390;
  const H = 844;
  it('eight spots, big (client 2026-12-06): a nearer rider never covers a farther face or name; far ones smaller and higher', () => {
    // client 2026-12-08 (ホームの設計): six — the UFO, your ticket booth and the theater seats take the other places
    expect(MARS_SPOTS).toHaveLength(6);
    expect(MARS_SPOTS_LAND).toHaveLength(6);
    expect(marsSkyMotion().max).toBe(6);
    const area = (a: { l: number; r: number; t: number; b: number }, b: { l: number; r: number; t: number; b: number }) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
    for (const [w, h] of [[390, 844], [360, 740], [430, 932], [844, 390], [932, 430], [1280, 720]]) {
      const boxes = Array.from({ length: 6 }, (_, i) => marsSpotBox(i, w, h));
      for (let i = 0; i < boxes.length; i++) {
        const a = boxes[i];
        expect(a.l, `${w}x${h} ${i}`).toBeGreaterThan(0);
        expect(a.r, `${w}x${h} ${i}`).toBeLessThan(1);
        expect(a.t, `${w}x${h} ${i} under the top bar`).toBeGreaterThan(0.075);
        expect(a.name.b, `${w}x${h} ${i} name on the screen`).toBeLessThan(0.99);
        for (let j = 0; j < boxes.length; j++) {
          const b = boxes[j];
          if (j === i) continue;
          if (b.row === a.row) expect(area(a, b), `${w}x${h} ${i}/${j} same row`).toBe(0);
          if (b.row > a.row) {
            expect(area(a.face, b), `${w}x${h} ${i}'s face under ${j}`).toBe(0);
            expect(area(a.name, b), `${w}x${h} ${i}'s name under ${j}`).toBe(0);
          }
        }
      }
    }
    for (const [, y, size, row] of MARS_SPOTS) for (const [, y2, size2, row2] of MARS_SPOTS) if (row < row2) (expect(y).toBeLessThan(y2), expect(size).toBeLessThan(size2));
    // big: the near ones about half the phone's width (they were 114 px), the far ones still clearly smaller
    const near = marsSpotBox(5, 390, 844);
    const far = marsSpotBox(0, 390, 844);
    // (client 2026-12-07: on a phone the near pair gives a little room to the {bati} button's corner — still big)
    expect((near.r - near.l) * 390).toBeGreaterThan(125);
    expect((near.r - near.l) / (far.r - far.l)).toBeGreaterThan(1.55);
  });
  it('a rider dropped above the top bar or under the screen is moved into the sky', () => {
    expect(marsSky(0.5, 0.02).y).toBeGreaterThanOrEqual(0.2);
    expect(marsSky(0.5, 0.98).y).toBeLessThanOrEqual(0.8);
  });
  it('they hover: a little bob and drift around their spot, flying in from the nearer side', () => {
    const m = marsSkyMotion();
    const b = m.spawn(4, 0, W, H);
    expect(b.x).toBeGreaterThan(W);
    for (let k = 0; k < 400; k++) m.step(b, 1 / 30, W, H);
    // its spot on this screen (client 2026-12-07: the layout may be moved up clear of the {bati} button)
    expect(Math.abs(b.x - b.cx * W)).toBeLessThan(14);
    expect(Math.abs(b.y - b.cy * H)).toBeLessThan(12);
    expect(Math.abs(b.cx - MARS_SPOTS[4][0])).toBeLessThan(0.08);
  });
});

describe('client 2026-12-06: the theater rooms (8 designs × 10 colours)', () => {
  it('every room is painted, measured and named; a person\'s room is their colour in a fixed design', () => {
    for (const d of MARS_ROOM_DESIGNS) {
      expect(MARS_ROOM_NAMES[d], d).toBeTruthy();
      for (const c of MARS_COLOURS) {
        const r = `${d}-${c}`;
        expect(existsSync(join(PUB, `planets/mars-room/room-${r}.webp`)), r).toBe(true);
        expect(MARS_ROOM_SCREENS[r], r).toBeTruthy();
        const l = marsRoomLayoutOf(r);
        const [cx, cy, s] = l.screen;
        // a big square screen in the upper part; the posters' arc under it; the rider beside it, inside the picture
        expect(s, r).toBeGreaterThan(0.3);
        expect(cx - s / 2, r).toBeGreaterThan(0.03);
        expect(cx + s / 2, r).toBeLessThan(0.97);
        expect(cy + (s * 9) / 16 / 2, r).toBeLessThan(l.arc - 0.1);
        expect(l.rider[0] + l.rider[2] / 2, r).toBeLessThanOrEqual(1.01);
        // the rider (hovering up 6% of its height) never covers the screen; it stays above the posters' arc
        const b = riderBoxOf(l.rider);
        const lift = 0.06 * (b.bottom - b.top);
        const clear = b.left >= cx + s / 2 || b.top - lift >= cy + (s * 9) / 16 / 2;
        expect(clear, r).toBe(true);
        expect(b.bottom, r).toBeLessThan(l.arc + 0.03);
      }
    }
    expect(roomOf('p1', 'red')).toBe(roomOf('p1', 'red'));
    expect(roomPicture(roomOf('p1', 'red'))).toMatch(/^\/planets\/mars-room\/room-[a-h]-red\.webp$/);
    expect(existsSync(join(PUB, 'planets/mars-room/room-01.webp'))).toBe(false);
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
