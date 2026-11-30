import sharp from 'sharp';

/**
 * Client 2026-11-30 (R28 playtest: 「金髪にしてほしい」 came back looking the same): how much a step changed the FIGURE —
 * the mean colour difference (0…1) between the figure it was painted from and the figure painted. The painter answers a
 * square with its own framing (the cut-out it starts from is not square), so each picture's figure is found against its
 * own background (the colour of its corners), cropped to its box and scaled to W × H before the two are compared — the
 * framing, the size and the shade of the key never count, only what the figure looks like.
 * (design/refs/2026-11-30-look-steps: R28's unchanged 「金髪」 against the visible changes of the new prompt)
 */
const W = 32;
const H = 64;
const SCAN = 256;
/** a pixel this far (0–255 per channel, summed) from the corners' colour is the figure */
const FIGURE = 90;

async function figure(img: Buffer): Promise<Buffer> {
  const { data, info } = await sharp(img).flatten({ background: '#ffffff' }).resize(SCAN, SCAN, { fit: 'inside' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const at = (x: number, y: number) => (y * w + x) * 3;
  // the background: the mean of the four corners' small squares
  const bg = [0, 0, 0];
  let n = 0;
  for (const [cx, cy] of [[0, 0], [w - 4, 0], [0, h - 4], [w - 4, h - 4]])
    for (let y = cy; y < cy + 4; y++)
      for (let x = cx; x < cx + 4; x++) {
        for (let c = 0; c < 3; c++) bg[c] += data[at(x, y) + c];
        n++;
      }
  for (let c = 0; c < 3; c++) bg[c] /= n;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = at(x, y);
      if (Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) > FIGURE) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  const box = x1 < x0 ? { left: 0, top: 0, width: w, height: h } : { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
  return sharp(data, { raw: { width: w, height: h, channels: 3 } }).extract(box).resize(W, H, { fit: 'fill' }).raw().toBuffer();
}

export async function pictureChange(before: Buffer, after: Buffer): Promise<number> {
  const [a, b] = await Promise.all([figure(before), figure(after)]);
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  return sum / a.length / 255;
}

/**
 * below this a step "changed nothing" (it is painted once more with a stronger instruction, and never paid for when it
 * still changes nothing) — from the lab pictures (design/refs/2026-11-30-look-steps, scored by change.test.ts: R28 unchanged 「金髪」 0.061; the
 * visible changes 0.116–0.224)
 */
export const LOOK_STEP_MIN_CHANGE = 0.085;
