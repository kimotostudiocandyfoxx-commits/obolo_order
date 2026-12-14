import type { HomeWork } from '@obolo/shared';
import { describe, expect, it } from 'vitest';
import { marsHomeFigure } from './marsHome';

const work = (id: string, author: Partial<HomeWork['author']> = {}) => ({ id, author: { id: 'u1', name: 'あ', ...author } }) as unknown as HomeWork;

describe('the Mars home figure (client 2026-12-14: UFO-size minis, not the full-size riders)', () => {
  it('the cast: their painted ムーフォー from the Mars trip', () => {
    expect(marsHomeFigure({ figure: null, works: [work('cast-kimorin-mars')] })).toBe('/planets/mars-trip/mufo/cast-kimorin.webp');
    expect(marsHomeFigure({ figure: '/x/kimorin-rider.webp', works: [work('story-misako-mars')] })).toBe('/planets/mars-trip/mufo/cast-misako.webp');
  });
  it('a member: their Mars planet figure (their chibi on a saucer)', () => {
    expect(marsHomeFigure({ figure: '/m/u1-mars.png', works: [work('w1')] })).toBe('/m/u1-mars.png');
  });
  it('a member not painted yet: the empty ムーフォー of their colour; nothing to tell: null', () => {
    expect(marsHomeFigure({ figure: null, works: [work('w1', { rider: { colour: 'blue' } } as unknown as Partial<HomeWork['author']>)] })).toBe('/planets/mars-trip/mufo/empty-blue.webp');
    expect(marsHomeFigure({ figure: null, works: [] })).toBeNull();
  });
});
