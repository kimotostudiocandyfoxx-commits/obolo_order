import jsQR from 'jsqr';
import { describe, expect, it } from 'vitest';
import { oboloCardTokenOf } from '@obolo/shared';
import { cardCode, QUIET, rasterize } from './code';

const URLS = [
  'https://obolo.example/dachi/AbCdEfGhIjKlMnOpQrStUvWx',
  'http://localhost:3000/dachi/demo1234567890abcdef1234',
  // a longer host: a larger code, with an alignment pattern in the very middle (under the emblem)
  'https://obolo-order-web-preview-1234567890.example-cloud-run.app/dachi/AbCdEfGhIjKlMnOpQrStUvWx',
  // client 2026-12-01: the card's link as it is shared now (LINE opens it in the phone's browser)
  'https://oboloorder-web.vercel.app/dachi/AbCdEfGhIjKlMnOpQrStUvWx?openExternalBrowser=1',
  // 2026-12-01: the app moved to its own domain
  'https://www.obolo.life/dachi/AbCdEfGhIjKlMnOpQrStUvWx?openExternalBrowser=1',
];

describe('オボロカード: the decorated round code still reads as a standard QR code', () => {
  for (const url of URLS)
    it(`decodes with jsQR (${url.length} characters)`, () => {
      const code = cardCode(url);
      // from small (a card across the table) to big (shown full screen)
      for (const scale of [2, 3, 4, 6, 8, 12, 16]) {
        const img = rasterize(code, scale);
        const got = jsQR(img.data, img.width, img.height);
        expect(got?.data, `${scale} px a module`).toBe(url);
        expect(oboloCardTokenOf(got?.data)).toBe(url.split('/dachi/')[1].split('?')[0]);
      }
    }, 30_000); // 7 rasterize + jsQR decodes up to 16 px a module: slow on a busy machine

  it('the emblem takes only a few % of the modules (H keeps about 30%), and the disc keeps the quiet zone', () => {
    for (const url of URLS) {
      const code = cardCode(url);
      expect(code.cleared / (code.size * code.size)).toBeLessThan(0.05);
      // the disc reaches at least QUIET modules past every corner of the square code
      expect(code.radius - code.size * Math.SQRT1_2).toBeGreaterThanOrEqual(QUIET);
    }
  });
});
