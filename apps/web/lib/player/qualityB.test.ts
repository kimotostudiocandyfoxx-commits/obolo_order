import { describe, expect, it } from 'vitest';
import { MODE_TITLES, modeLogoSrc, modeTitleOf } from './modeTitles';
import { emptyOf } from './emptyState';
import { coverTemplate } from './neptuneArcade';
import { clearMilk } from '../planetTemplate/glassBubble';

const PLANETS = ['saturn', 'jupiter', 'mercury', 'mars', 'venus', 'neptune', 'pluto', 'uranus'];

describe('mode titles (client 2026-12-08: a logo per mode)', () => {
  it('has both modes on all 8 planets, each with its own plate', () => {
    const ids = new Set<string>();
    for (const p of PLANETS)
      for (const m of ['watch', 'play'] as const) {
        const t = modeTitleOf(p, m);
        expect(t, `${p} ${m}`).not.toBeNull();
        expect(t!.title.length).toBeGreaterThan(1);
        expect(modeLogoSrc(t!)).toBe(`/planets/mode-logos/logo-${p}-${t!.id.split('-')[2]}.webp`);
        ids.add(t!.id);
      }
    expect(ids.size).toBe(16);
    expect(Object.keys(MODE_TITLES).sort()).toEqual([...PLANETS].sort());
  });
  it('names the modes as the app does', () => {
    expect(modeTitleOf('uranus', 'play')!.title).toBe('風船さんぽ');
    expect(modeTitleOf('mars', 'watch')!.title).toBe('空のドライブインシアター');
    expect(modeTitleOf('nowhere', 'watch')).toBeNull();
  });
});

describe('empty states', () => {
  it('sends each planet to the atelier for its own kind of work', () => {
    expect(emptyOf('pluto')).toMatchObject({ noun: '本', href: '/moon/atelier?kind=novel', src: '/planets/empty/empty-pluto.webp' });
    expect(emptyOf('neptune').href).toBe('/moon/atelier?kind=game');
    expect(emptyOf('saturn').href).toBe('/moon/atelier?kind=voice');
    for (const p of PLANETS) expect(emptyOf(p).href.startsWith('/moon/atelier?kind=')).toBe(true);
  });
});

describe('Neptune cover templates', () => {
  it('follows the game genre, else a stable pick from the id', () => {
    expect(coverTemplate({ id: 'g1', tags: { main: 'レース' } })).toBe('/planets/game-covers/cover-race.webp');
    expect(coverTemplate({ id: 'g1', tags: { main: 'クイズ' } })).toBe('/planets/game-covers/cover-quiz.webp');
    const a = coverTemplate({ id: 'abc' });
    expect(a).toMatch(/^\/planets\/game-covers\/cover-(action|puzzle|race|rhythm|shooting|quiz)\.webp$/);
    expect(coverTemplate({ id: 'abc', tags: { main: null } })).toBe(a);
  });
});

describe('glass bubble', () => {
  it('clears the milk inside the bubble but not the figure in it', () => {
    const w = 64;
    const h = 64;
    const px = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 4;
        const d = Math.hypot(x - 31.5, y - 31.5);
        if (d > 31) continue;
        // milk everywhere in the bubble, a dark figure (a square) in the middle
        const fig = Math.abs(x - 31.5) < 8 && Math.abs(y - 31.5) < 8;
        px.set(fig ? [40, 80, 30, 255] : [236, 238, 242, 255], o);
      }
    const n = clearMilk(px, w, h);
    expect(n).toBeGreaterThan(1000);
    const at = (x: number, y: number) => px[(y * w + x) * 4 + 3];
    expect(at(32, 32)).toBe(255); // the figure stays solid
    expect(at(32, 10)).toBeLessThan(80); // the milk is see-through
    expect(at(32, 1)).toBe(255); // the rim keeps its sheen
  });
});
