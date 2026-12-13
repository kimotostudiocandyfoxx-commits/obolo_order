import { describe, expect, it } from 'vitest';
import { HEAD_SCALE, headPlacement, labToRgb, omakaseAccent, rgbToLab, skinShift } from './compose';

const SW = [
  { id: 'teal', hex: '#1FB5A8' },
  { id: 'crimson', hex: '#C8283C' },
  { id: 'amber', hex: '#E8A23A' },
  { id: 'cobalt', hex: '#2F5BD3' },
  { id: 'violet', hex: '#7B52C7' },
];

describe('persona v5 compositor (client 2026-12-13)', () => {
  it('Lab round-trips sRGB colours', () => {
    for (const c of [[0, 0, 0], [255, 255, 255], [200, 150, 120], [31, 181, 168], [90, 60, 45]] as const) {
      const back = labToRgb(rgbToLab(c[0], c[1], c[2]));
      back.forEach((v, i) => expect(Math.abs(v - c[i])).toBeLessThanOrEqual(1));
    }
  });
  it('puts the head on the old face: cheek point on cheek point, face width a little wider', () => {
    const p = headPlacement({ face: { cx: 320, cy: 140, w: 60, top: 100 } }, { face: { cx: 200, cy: 210, w: 120, top: 120 } });
    expect(p.s).toBeCloseTo(0.5 * HEAD_SCALE);
    expect(p.x + 200 * p.s).toBeCloseTo(320);
    expect(p.y + 210 * p.s).toBeCloseTo(140);
  });
  it('shifts the hands toward the member skin (softened)', () => {
    expect(skinShift([70, 12, 18], [50, 14, 22])).toEqual([-18, expect.closeTo(1.8), expect.closeTo(3.6)]);
  });
  it('おまかせ never picks the image colour itself and goes with it', () => {
    expect(omakaseAccent('#2F5BD3', SW)).not.toBe('cobalt');
    expect(omakaseAccent('#E03A45', SW)).not.toBe('crimson');
    expect(omakaseAccent('#F5F2EA', SW)).toBe('teal'); // a white image colour: the first swatch
  });
});
