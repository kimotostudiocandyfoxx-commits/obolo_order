import { describe, expect, it } from 'vitest';
import { clearRobeVariants, registerRobeVariant, robeVariantFor } from './robeVariants';

describe('robe repaint variants registry', () => {
  it('a variant is found only for the figure, colour and style it was registered for; missing parts register nothing', () => {
    clearRobeVariants();
    registerRobeVariant('/m/fig.webp', 'sky', 'full', '/m/fig-sky-full.webp');
    expect(robeVariantFor('/m/fig.webp', 'sky', 'full')).toBe('/m/fig-sky-full.webp');
    expect(robeVariantFor('/m/fig.webp', 'sky', 'whitish')).toBeNull();
    expect(robeVariantFor('/m/fig.webp', 'sakura', 'full')).toBeNull();
    expect(robeVariantFor('/other/fig.webp', 'sky', 'full')).toBeNull();
    registerRobeVariant(null, 'sky', 'full', '/x'); registerRobeVariant('/m/fig.webp', null, 'full', '/x'); registerRobeVariant('/m/fig.webp', 'sky', 'full', null);
    expect(robeVariantFor('/m/fig.webp', 'sky', 'full')).toBe('/m/fig-sky-full.webp');
  });
});
