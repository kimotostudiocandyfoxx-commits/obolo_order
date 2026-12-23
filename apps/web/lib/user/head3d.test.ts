import { afterEach, describe, expect, it } from 'vitest';
import { headAssetOf, registerHeadAsset } from './head3d';
import { cleanFit, clearHeadFits, headFitFor, registerHeadFit, HEAD_FIT_MAX, HEAD_FIT_MIN } from './head3dFit';

afterEach(() => clearHeadFits());

describe('head fit registry', () => {
  it('keeps a sane fit and fills dx / yaw with 0 for an older DTO', () => {
    expect(cleanFit({ s: 1.1, dy: -0.03 })).toEqual({ s: 1.1, dy: -0.03, dx: 0, yaw: 0, roll: 0 });
    expect(cleanFit({ s: 1.1, dy: -0.03, dx: 0.02, yaw: 0.05, roll: 0 })).toEqual({ s: 1.1, dy: -0.03, dx: 0.02, yaw: 0.05, roll: 0 });
  });
  it('clamps wild values and refuses garbage (a bad measurement never blows a head up)', () => {
    expect(cleanFit({ s: 9, dy: 5, dx: -5, yaw: 3 })).toEqual({ s: HEAD_FIT_MAX, dy: 0.08, dx: -0.04, yaw: 0.08, roll: 0 });
    expect(cleanFit({ s: 0.01, dy: 0 })!.s).toBe(HEAD_FIT_MIN);
    for (const bad of [null, undefined, {}, { s: 'x' }, { s: NaN }, { s: 1, dy: Infinity }, { s: 1, yaw: 'a' }]) expect(cleanFit(bad)).toBeNull();
  });
  it('register / lookup / clear by url; an invalid fit removes the entry', () => {
    registerHeadFit('/a.glb', { s: 1.2, dy: 0 });
    expect(headFitFor('/a.glb')).toMatchObject({ s: 1.2 });
    expect(headFitFor('/b.glb')).toBeNull();
    registerHeadFit('/a.glb', null);
    expect(headFitFor('/a.glb')).toBeNull();
  });
});

describe('head asset from the DTO', () => {
  const dto = { state: 'ready', version: 2, urls: { r: 'https://m/r.glb', m: 'https://m/m.glb', s: 'https://m/s.glb', card: 'https://m/c.webp' }, fit: { s: 1.13, dy: -0.04, dx: 0.01, yaw: 0.02 }, colours: { skin: '#c68a62', hair: '#2a1d16' } };
  it('a ready head gives the M and S urls and the fit; both tier files get the same fit', () => {
    const a = headAssetOf(dto)!;
    expect(a).toMatchObject({ m: 'https://m/m.glb', s: 'https://m/s.glb', version: 2, fit: { s: 1.13 } });
    registerHeadAsset(a);
    expect(headFitFor('https://m/m.glb')).toMatchObject({ s: 1.13, yaw: 0.02 });
    expect(headFitFor('https://m/s.glb')).toMatchObject({ s: 1.13 });
  });
  it('anything else keeps the stand-in: null, running, failed, no M tier', () => {
    for (const x of [null, undefined, { ...dto, state: 'running' }, { ...dto, state: 'failed' }, { ...dto, state: 'none' }, { ...dto, urls: { s: 'https://m/s.glb' } }, { ...dto, urls: null }]) expect(headAssetOf(x as never)).toBeNull();
  });
  it('a head without a usable fit is still shown (default seat)', () => {
    expect(headAssetOf({ ...dto, fit: null })!.fit).toBeNull();
    expect(headAssetOf({ ...dto, fit: { s: NaN } })!.fit).toBeNull();
  });
});
