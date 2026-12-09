import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { cutByModel, cutLadder, cutPicture } from './cutting';
import { chooseKey, keyBackground, KEY_WORDS, rankKeys } from './keying';
import { damage, decontaminate, edt, fixOverUnmix, fringeLeft, keyForWords, keyOfBorder, KORORIN_BASE, matteCut, pickKey, refineMatte } from './matte';

// Client decision M-R370 (2026-11-30): the key colour chosen per picture, the background-removal model first, the
// edge decontaminated. The same synthetic pictures as scripts/lib/test_modelcut.py.
const S = 200;
const svg = (body: string, bg?: string) =>
  sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}">${bg ? `<rect width="${S}" height="${S}" fill="${bg}"/>` : ''}${body}</svg>`))
    .png()
    .toBuffer();
const raw = async (png: Buffer) => {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { px: new Uint8Array(data.buffer, data.byteOffset, data.length).slice(), W: info.width, H: info.height };
};
/** the alpha of a soft-edged mask (white = kept), like a real model's */
const maskOf = async (shape: string, blur = 1.2) => {
  const { data } = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}"><rect width="${S}" height="${S}" fill="#000"/>${shape}</svg>`))
    .blur(blur)
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return new Uint8Array(data.buffer, data.byteOffset, data.length).slice();
};
/** a fake background-removal model whose cut keeps `shape` */
const modelOf = (shape: string) => ({
  name: 'fake',
  async remove(img: { data: Buffer }) {
    const m = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}">${shape}</svg>`)).blur(1.2).png().toBuffer();
    return { data: await sharp(img.data).ensureAlpha().composite([{ input: m, blend: 'dest-in' }]).png().toBuffer(), mime: 'image/png' };
  },
});

describe('1. the key colour, chosen per picture', () => {
  it('white / pink / orange / yellow bodies → green; a green body → magenta or red', async () => {
    for (const c of ['#fafafa', '#ffaac8', '#ff9628', '#ffe13c']) expect(await chooseKey(await svg(`<circle cx="100" cy="100" r="80" fill="${c}"/>`)), c).toBe('green');
    expect(['magenta', 'red']).toContain(await chooseKey(await svg('<circle cx="100" cy="100" r="80" fill="#3cc83c"/>')));
    // a magenta-and-green body: neither of those
    const mixed = await chooseKey(await svg('<circle cx="70" cy="100" r="60" fill="#3cc83c"/><circle cx="140" cy="100" r="50" fill="#e628c8"/>'));
    expect(['green', 'magenta']).not.toContain(mixed);
  });

  it('measures all five keys; a key whose hue the body shares is not far enough however far in OKLab', async () => {
    const ranked = await rankKeys(await svg('<circle cx="100" cy="100" r="80" fill="#aae63c"/>'));
    expect(ranked.map((r) => r.key).sort()).toEqual(['blue', 'cyan', 'green', 'magenta', 'red']);
    expect(ranked.find((r) => r.key === 'green')!.clearance).toBe(0);
    expect(pickKey([{ key: 'green', clearance: 0.1 }, { key: 'magenta', clearance: 0.3 }, { key: 'blue', clearance: 0.5 }])).toBe('magenta');
    expect(pickKey([{ key: 'green', clearance: 0.05 }, { key: 'magenta', clearance: 0.1 }, { key: 'cyan', clearance: 0.12 }])).toBe('cyan');
  });

  it('from the words when there is no picture: a kororin (green aonori on it) is never painted on green', () => {
    expect(keyForWords('a white and pink kororin')).toBe('green');
    expect(keyForWords('ピンクのリボン')).toBe('green');
    expect(keyForWords('a green frog with a lime hat')).not.toBe('green');
    expect(keyForWords('抹茶の緑のだんご')).not.toBe('green');
    expect(keyForWords('a white and pink kororin', KORORIN_BASE)).not.toBe('green');
  });

  it('the prompt names the key, flat: no gradient, no pattern, no shadow, nothing of the body that colour', () => {
    const p = keyBackground('magenta');
    expect(p).toContain(KEY_WORDS.magenta);
    expect(p).toContain('#FF00FF');
    for (const w of ['no gradient', 'no pattern', 'no shadow', 'nothing on the character is that colour']) expect(p).toContain(w);
    expect(KEY_WORDS.red).toContain('#FF0000');
    expect(KEY_WORDS.cyan).toContain('#00FFFF');
  });
});

describe('2. model first: the model decides the shape, the key only helps', () => {
  it("the Saturn case: a white ball on white — colour alone eats it, the model's cut keeps it", async () => {
    // a near-white ball (#f7f7f7) on white with an outline on its left half only
    const ball = await svg('<circle cx="100" cy="100" r="70" fill="#f7f7f7"/><path d="M100 30 A70 70 0 0 0 100 170" stroke="#5a463c" stroke-width="2" fill="none"/>', '#fafafa');
    const byColour = await cutPicture(ball, 200, 'plain');
    const byModel = await cutByModel(ball, 'image/png', modelOf('<circle cx="100" cy="100" r="70" fill="#fff"/>'), 200, 'plain');
    const inside = (c: typeof byModel) => {
      const { px, W } = c.work;
      let k = 0;
      let n = 0;
      for (let y = 45; y <= 155; y += 5)
        for (let x = 45; x <= 155; x += 5)
          if ((x - 100) ** 2 + (y - 100) ** 2 < 60 ** 2) {
            n++;
            if (px[(y * W + x) * 4 + 3] > 128) k++;
          }
      return k / n;
    };
    expect(inside(byModel)).toBeGreaterThan(0.99);
    expect(inside(byModel)).toBeGreaterThan(inside(byColour));
    expect(byModel.how).toBe('model');
  });

  it('a flat key-coloured gap the model kept is cleared (the key appears nowhere in the body)', async () => {
    const { px, W, H } = await raw(await svg('<circle cx="100" cy="100" r="60" fill="none" stroke="#c83c3c" stroke-width="14"/>', '#00ff00'));
    const m = await maskOf('<circle cx="100" cy="100" r="67" fill="#fff"/>');
    const r = refineMatte(px, W, H, m, [0, 255, 0]);
    expect(r.alpha[100 * W + 100]).toBeLessThan(0.05);
    expect(r.alpha[100 * W + 43]).toBeGreaterThan(0.95);
    expect(r.info.holes).toBeGreaterThanOrEqual(1);
  });

  it('a part the model dropped is given back when it is clearly not the key and touches the figure (a hole, an ear)', async () => {
    const { px, W, H } = await raw(await svg('<circle cx="100" cy="110" r="60" fill="#e6783c"/><circle cx="100" cy="45" r="14" fill="#e6783c"/>', '#00ff00'));
    const m = await maskOf('<circle cx="100" cy="110" r="60" fill="#fff"/><rect x="90" y="100" width="20" height="18" fill="#000"/>', 0.6);
    const r = refineMatte(px, W, H, m, [0, 255, 0]);
    expect(r.alpha[108 * W + 100]).toBeGreaterThan(0.95);
    expect(r.alpha[42 * W + 100]).toBeGreaterThan(0.95);
    expect(r.info.restored).toBeGreaterThan(0);
    expect(r.alpha[5 * W + 5]).toBeLessThan(0.01);
  });

  it('where the model is sure of the figure, a body the colour of the paper is never deleted by colour', async () => {
    const { px, W, H } = await raw(await svg('<circle cx="100" cy="100" r="60" fill="#f8f8f8"/>', '#ffffff'));
    const m = await maskOf('<circle cx="100" cy="100" r="60" fill="#fff"/>');
    const r = refineMatte(px, W, H, m, [255, 255, 255]);
    expect(r.alpha[100 * W + 100]).toBeGreaterThan(0.99);
    expect(r.alpha[100 * W + 155]).toBeGreaterThan(0.99);
  });

  it('damage: how much of the model\'s figure a cut of before lost', async () => {
    const m = await maskOf('<circle cx="100" cy="100" r="60" fill="#fff"/>', 0.3);
    const eaten = m.slice();
    for (let y = 80; y < 120; y++) for (let x = 120; x < 150; x++) eaten[y * S + x] = 0;
    expect(damage(eaten, m, S, S).lost).toBeGreaterThan(0.05);
    expect(damage(m, m, S, S).lost).toBeLessThan(0.001);
  });
});

describe("Neptune's see-through bubble: a model that drops it does not pass", () => {
  it('the model keeping only the figure inside the bubble fails the shape check and the picture is painted again', async () => {
    const bubble = await svg('<circle cx="100" cy="100" r="85" fill="#eef4fa" stroke="#9fb4c8" stroke-width="3"/><circle cx="100" cy="105" r="35" fill="#e6783c" stroke="#3a2a2a" stroke-width="3"/>', '#ffffff');
    const yes = { judge: async () => ({ ok: true, reason: '' }) };
    let asked = 0;
    const r = await cutLadder({ first: { data: bubble, mime: 'image/png', background: 'plain' }, out: 200, kind: 'neptune', opt: { bigHoles: true }, model: modelOf('<circle cx="100" cy="105" r="37" fill="#fff"/>'), judge: yes, repaint: async () => (asked++, null) });
    expect(r.ok).toBe(false);
    expect(r.tries[0].step).toBe('model');
    expect(r.tries[0].failed).toContain('shape');
    expect(asked).toBe(1);
    // the model keeping the bubble passes
    const ok = await cutLadder({ first: { data: bubble, mime: 'image/png', background: 'plain' }, out: 200, kind: 'neptune', opt: { bigHoles: true }, model: modelOf('<circle cx="100" cy="100" r="87" fill="#fff"/>'), judge: yes });
    expect(ok.ok && ok.step).toBe('model');
  });
});

describe('3. the edge: no background colour left (despill / decontamination)', () => {
  it('green spilt on the rim and the soft edge are cleaned: no pixel of the edge greener than the body', async () => {
    // a red body whose 3 px rim caught green light
    const { px, W, H } = await raw(await svg('<circle cx="100" cy="100" r="60" fill="#dc3c50"/><circle cx="100" cy="100" r="58.5" fill="none" stroke="#84a930" stroke-width="3"/>', '#00ff00'));
    const m = await maskOf('<circle cx="100" cy="100" r="60" fill="#fff"/>', 0.7);
    const info = matteCut(px, W, H, m, [0, 255, 0]);
    expect(info.fringe).toBe(0);
    let bad = 0;
    for (let i = 0; i < W * H; i++) if (px[i * 4 + 3] > 12 && px[i * 4 + 1] > px[i * 4] + 10) bad++;
    expect(bad).toBe(0);
  });

  it('un-mixed from white: a blue body has no pale halo', async () => {
    const { px, W, H } = await raw(await svg('<circle cx="100" cy="100" r="60" fill="#2850c8"/>', '#ffffff'));
    const m = await maskOf('<circle cx="100" cy="100" r="60" fill="#fff"/>', 0.8);
    const r = refineMatte(px, W, H, m, [255, 255, 255]);
    const a = decontaminate(px, r.alpha, W, H, [255, 255, 255]);
    expect(fringeLeft(px, a, W, H, [255, 255, 255])).toBeLessThan(0.02);
    for (let i = 0; i < W * H; i++) if (a[i] > 0.2 && a[i] < 0.9) expect(px[i * 4]).toBeLessThan(120);
  });
});

// client 2026-12-01: pale fabric the model left see-through, un-mixed toward the key's opposite (the gacha sheets'
// fix_overunmix). The same synthetic picture as scripts/lib/test_modelcut.py OverUnmix.
describe('4. pale fabric the model left see-through (fixOverUnmix)', () => {
  /** a white robe (with a green sleeve) on magenta; the model is unsure (alpha 110) of a patch deep inside the robe */
  const robe = () => {
    const W = 200;
    const H = 200;
    const px = new Uint8Array(W * H * 4);
    const m = new Uint8Array(W * H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const body = x >= 50 && x < 150 && y >= 30 && y < 170;
        const sleeve = body && x < 70 && y >= 60 && y < 140;
        const c = sleeve ? [60, 170, 70] : body ? [245, 245, 240] : [255, 0, 255];
        px.set([...c, 255], i * 4);
        m[i] = body ? (x >= 90 && x < 120 && y >= 80 && y < 120 ? 110 : 255) : 0;
      }
    return { px, m, W, H };
  };
  it('the patch is the robe again — solid, its own white; the green sleeve on magenta stays green', () => {
    const { px, m, W, H } = robe();
    const info = matteCut(px, W, H, m, [255, 0, 255]);
    const at = (x: number, y: number) => Array.from(px.subarray((y * W + x) * 4, (y * W + x) * 4 + 4));
    expect(info.overunmix).toBeGreaterThan(500);
    const c = at(105, 100);
    expect(c[3]).toBe(255);
    expect(Math.abs(c[0] - 245) + Math.abs(c[1] - 245) + Math.abs(c[2] - 240)).toBeLessThan(6);
    const sl = at(60, 100);
    expect(sl[3]).toBe(255);
    expect(sl[1] - Math.max(sl[0], sl[2])).toBeGreaterThan(80);
    // outside stays clear
    expect(at(10, 10)[3]).toBe(0);
  });
  it('without the fix the patch would be see-through and pushed toward green (what it repairs)', () => {
    const { px, m, W, H } = robe();
    const r = refineMatte(px, W, H, m, [255, 0, 255]);
    const a = decontaminate(px, r.alpha, W, H, [255, 0, 255]);
    const i = 100 * W + 105;
    expect(a[i]).toBeLessThan(0.6);
    expect(px[i * 4 + 1]).toBeGreaterThan(Math.min(px[i * 4], px[i * 4 + 2]));
  });
  it('only on a flat key: a picture on white paper is left alone', () => {
    const { px, m, W, H } = robe();
    const before = px.slice();
    expect(keyOfBorder([250, 250, 250])).toBeNull();
    expect(keyOfBorder([250, 10, 245])).toBe('magenta');
    expect(fixOverUnmix(before, px, W, H, [250, 250, 250])).toBe(0);
    expect(px).toEqual(before);
  });
  it('the exact distance transform (scipy distance_transform_edt)', () => {
    const W = 7;
    const H = 5;
    const mask = new Uint8Array(W * H).fill(1);
    mask[2 * W + 3] = 0;
    const d = edt(mask, W, H);
    expect(d[2 * W + 3]).toBe(0);
    expect(d[2 * W + 4]).toBe(1);
    expect(d[3 * W + 4]).toBeCloseTo(Math.SQRT2, 6);
    expect(d[0]).toBeCloseTo(Math.hypot(3, 2), 6);
  });
});

describe('chokeRim (client 2026-12-09: the hair fringe on the Moon chat)', () => {
  it('fades only the half-transparent rim next to the transparent part; solid and inner pixels stay', async () => {
    const { chokeRim, MATTE } = await import('./matte');
    // 6×3, middle row: transparent, rim (0.6), solid, a half pixel among solids, solid, solid; rows above/below solid
    // except the transparent column 0
    const a = new Float32Array([0, 1, 1, 1, 1, 1, 0, 0.6, 1, 0.6, 1, 1, 0, 1, 1, 1, 1, 1]);
    const out = chokeRim(a, 6, 3);
    expect(out[6]).toBe(0);
    expect(out[7]).toBeCloseTo(0.6 * MATTE.CHOKE_KEEP);
    expect(out[8]).toBe(1);
    expect(out[9]).toBeCloseTo(0.6);
    expect(out[10]).toBe(1);
  });
});

describe('dropKeyShade (client 2026-12-09: a dark-green floor shadow kept at the feet)', () => {
  it('drops dark key-hued pixels at the feet reached from the outside; the figure and other colours stay', async () => {
    const { dropKeyShade } = await import('./matte');
    // a 4×8 figure column (x 1–2) in red; at the feet (row 7) a dark-green shadow at x 0 and 3, touching the outside
    const W = 4;
    const H = 8;
    const px = new Uint8Array(W * H * 4);
    const a = new Float32Array(W * H);
    for (let y = 0; y < H; y++)
      for (let x = 1; x <= 2; x++) {
        const i = y * W + x;
        px.set([200, 30, 30, 255], i * 4);
        a[i] = 1;
      }
    for (const x of [0, 3]) {
      const i = 7 * W + x;
      px.set([0, 40, 2, 255], i * 4);
      a[i] = 1;
    }
    const out = dropKeyShade(px, a, W, H, [0, 255, 0]);
    expect(out[7 * W]).toBe(0);
    expect(out[7 * W + 3]).toBe(0);
    expect(out[7 * W + 1]).toBe(1);
    expect(out[1]).toBe(1);
    // on a magenta key the same green pixels are not the key's hue: kept
    expect(dropKeyShade(px, a, W, H, [255, 0, 255])[7 * W]).toBe(1);
  });
});
