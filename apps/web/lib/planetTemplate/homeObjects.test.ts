import { HOME_PLANETS } from '@obolo/shared';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  boxesMeet,
  HOME_OBJECT_KINDS,
  INTRO_KEY,
  introLine,
  introSeen,
  markIntroSeen,
  OBJECT_NAME,
  objectAction,
  objectArt,
  objectBox,
  residentBoxes,
} from './homeObjects';
import { ALL_SCREENS, batiBox, stageSize, TOP_BAR_PX, uiScale } from './viewport';
import { OWN_PLACE } from './config';
import { setLayout } from './homeSet';
import { applySetMode } from './setMode';

const PUB = join(__dirname, '../../public');
describe('client 2026-12-08 (ホームの設計): the seat, the vehicle and your place on every home', () => {
  it('every planet has its three pictures, names and lines; each does what the client said', () => {
    for (const p of HOME_PLANETS) {
      for (const k of HOME_OBJECT_KINDS) {
        expect(existsSync(join(PUB, objectArt(p, k))), `${p}-${k}`).toBe(true);
        expect(OBJECT_NAME[p][k], `${p}-${k}`).toBeTruthy();
        expect(introLine(p, k).length).toBeGreaterThan(5);
      }
      // your place is named as the rooms are (マイ〇〇)
      expect(OBJECT_NAME[p].mine).toBe(OWN_PLACE[p]);
    }
    expect(objectAction('seat')).toEqual({ kind: 'show', mode: 'watch' });
    expect(objectAction('ride')).toEqual({ kind: 'show', mode: 'play' });
    expect(objectAction('mine')).toEqual({ kind: 'own' });
    // Uranus has no vehicle: you take the balloons and walk
    expect(introLine('uranus', 'ride')).toContain('ふうせん');
    expect(introLine('pluto', 'mine')).toContain('マイ図書館');
  });

  it('the tour shows once: after it, this device remembers', () => {
    const m = new Map<string, string>();
    const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    expect(introSeen(store)).toBe(false);
    markIntroSeen(store);
    expect(m.get(INTRO_KEY)).toBe('1');
    expect(introSeen(store)).toBe(true);
    // a storage that throws (a private window): never stuck showing it on every visit, never an error
    const broken = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); } };
    expect(introSeen(broken)).toBe(true);
    expect(() => markIntroSeen(broken)).not.toThrow();
  });

  for (const [name, SW, SH] of ALL_SCREENS) {
    const { W, H } = stageSize(SW, SH);
    it(`${name} ${W}×${H}: the three are on the screen, under the top bar, clear of each other, the {bati} button and every resident`, () => {
      const bati = batiBox(W, H);
      const top = TOP_BAR_PX * uiScale(W, H);
      for (const p of HOME_PLANETS) {
        // a home repainted as a stage set has its own test below (its three stand where they were painted)
        if (setLayout(p, W, H)) continue;
        const boxes = HOME_OBJECT_KINDS.map((k) => ({ k, b: objectBox(p, k, W, H) }));
        const people = residentBoxes(p, W, H);
        if (p !== 'saturn') expect(people.length, p).toBeGreaterThanOrEqual(6);
        for (const { k, b } of boxes) {
          const at = `${p}-${k}`;
          // the seat may bleed off the left edge like a set piece, but at most an eighth of it
          expect(b.l, `${at} left`).toBeGreaterThanOrEqual(k === 'seat' ? -b.w * 0.125 : 0);
          expect(b.r, `${at} right`).toBeLessThanOrEqual(W);
          expect(b.t, `${at} under the top bar`).toBeGreaterThanOrEqual(top);
          expect(b.b, `${at} on the screen`).toBeLessThanOrEqual(H);
          // big enough to see and to tap
          expect(Math.min(b.w, b.h), `${at} size`).toBeGreaterThanOrEqual(44);
          expect(boxesMeet(b, bati, 4), `${at} under the bati button`).toBe(false);
          for (const o of boxes) if (o.k !== k) expect(boxesMeet(b, o.b), `${at} meets ${o.k}`).toBe(false);
          for (const [i, r] of people.entries()) expect(boxesMeet(b, r), `${at} meets resident box ${i}`).toBe(false);
        }
      }
    });
  }

  // client 2026-12-08 (ホームの設計, 背景から作り直してよい): the homes repainted as stage sets (homeSet.ts)
  for (const [name, SW, SH] of ALL_SCREENS) {
    const { W, H } = stageSize(SW, SH);
    it(`${name} ${W}×${H}: a repainted home's three are mostly on the screen, big enough, the far two clear of the {bati} button, no resident standing in the seat`, () => {
      const bati = batiBox(W, H);
      for (const p of HOME_PLANETS) {
        if (!setLayout(p, W, H)) continue;
        applySetMode(true);
        try {
          const people = residentBoxes(p, W, H);
          for (const k of HOME_OBJECT_KINDS) {
            const b = objectBox(p, k, W, H);
            const at = `${p}-${k}`;
            expect(b.set, at).toBe(true);
            const vis = (Math.max(0, Math.min(b.r, W) - Math.max(b.l, 0)) * Math.max(0, Math.min(b.b, H) - Math.max(b.t, 0))) / (b.w * b.h);
            // (a set piece may run off an edge: the seat in the near corner, a far thing at the side of a wide picture)
            expect(vis, `${at} on the screen`).toBeGreaterThan(k === 'seat' ? 0.4 : 0.45);
            expect(Math.min(b.w, b.h), `${at} size`).toBeGreaterThanOrEqual(44);
            if (k !== 'seat') expect(boxesMeet(b, bati, 0), `${at} under the bati button`).toBe(false);
            if (k === 'seat') {
              // the seat's heart (its middle) is the seat's own: no resident's middle there
              const core = { l: b.l + b.w * 0.25, r: b.r - b.w * 0.25, t: b.t + b.h * 0.25, b: b.b - b.h * 0.2 };
              for (const [i, r] of people.entries()) {
                const cx = (r.l + r.r) / 2;
                const cy = (r.t + r.b) / 2;
                expect(cx > core.l && cx < core.r && cy > core.t && cy < core.b, `${at} holds resident box ${i}`).toBe(false);
              }
            }
          }
        } finally {
          applySetMode(false);
        }
      }
    });
  }
});
