import { describe, expect, it } from 'vitest';
import { glassLine, hsl, hueOfId, mainHue } from './personaColor';

const px = (rgba: number[][]) => new Uint8ClampedArray(rgba.flat());

describe('persona colour (M-R399)', () => {
  it('takes the hue most coloured pixels share', () => {
    const red = Array.from({ length: 60 }, () => [220, 40, 50, 255]);
    const blue = Array.from({ length: 20 }, () => [40, 60, 220, 255]);
    const h = mainHue(px([...red, ...blue]))!;
    expect(h < 10 || h > 350).toBe(true);
  });
  it('ignores see-through, white, black and grey pixels', () => {
    const clear = Array.from({ length: 200 }, () => [255, 0, 0, 0]);
    const greys = Array.from({ length: 200 }, () => [128, 128, 130, 255]);
    const green = Array.from({ length: 30 }, () => [40, 200, 60, 255]);
    const h = mainHue(px([...clear, ...greys, ...green]))!;
    expect(h).toBeGreaterThan(110);
    expect(h).toBeLessThan(140);
  });
  it('has no hue for a black-and-white picture', () => {
    expect(mainHue(px(Array.from({ length: 400 }, (_, k) => (k % 2 ? [250, 250, 250, 255] : [10, 10, 12, 255]))))).toBeNull();
  });
  it('makes a light colour, the same for an id every time', () => {
    expect(hsl(0, 1, 0.5)).toBe('#ff0000');
    expect(glassLine(hueOfId('abc'))).toBe(glassLine(hueOfId('abc')));
  });
});
