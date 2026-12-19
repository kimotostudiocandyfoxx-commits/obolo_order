import { describe, expect, it } from 'vitest';
import { mockPlazaProvider, othersPlazaName, plazaNameOf, skyHomeName } from './plazas';

describe("the sky's home island is named after the own plaza (owner 12/19: 「マイジュピターに降りる」, never マイホーム)", () => {
  it('your own plaza: the planet\'s own-plaza name', () => {
    expect(skyHomeName('jupiter', '')).toBe('マイジュピター');
    expect(skyHomeName('mercury', '')).toBe('マイマーキュリー');
    for (const p of ['jupiter', 'mercury', 'venus', 'saturn']) expect(skyHomeName(p, '')).toBe(plazaNameOf(p));
    expect(skyHomeName('jupiter', '')).not.toContain('ホーム');
  });
  it('visiting a host: 「<名前>の<惑星名>」', () => {
    const host = mockPlazaProvider.list('jupiter')[0];
    expect(skyHomeName('jupiter', `?plaza=${host.userId}`)).toBe(othersPlazaName(host.displayName, 'jupiter'));
  });
});

import { islandLabel } from './plazas';
describe('a sky island is named 「<カテゴリ>の<惑星名>」 (owner 12/19)', () => {
  it('ラーメンのジュピター / ボカロのマーキュリー, never 〇〇の島', () => {
    expect(islandLabel('ラーメン', 'jupiter')).toBe('ラーメンのジュピター');
    expect(islandLabel('ボカロ', 'mercury')).toBe('ボカロのマーキュリー');
    expect(islandLabel('ラーメン', 'jupiter')).not.toContain('の島');
  });
});
