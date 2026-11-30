import sharp from 'sharp';

/**
 * Client 2026-11-30 (R28 playtest: 「金髪にしてほしい」 came back looking the same): how much a step changed the picture —
 * the mean colour difference (0…1) between the picture it was painted from (on its key colour) and the one painted.
 * Both are laid on the same square (the painter answers square; the cut-out it starts from is not) on the key colour,
 * shrunk to SIDE × SIDE and compared channel by channel; so the key around the figure counts as no change.
 */
const SIDE = 64;

async function square(img: Buffer, bg: { r: number; g: number; b: number }): Promise<Buffer> {
  return sharp(img).flatten({ background: bg }).resize(SIDE, SIDE, { fit: 'contain', background: bg }).removeAlpha().raw().toBuffer();
}

export async function pictureChange(before: Buffer, after: Buffer, key: readonly [number, number, number]): Promise<number> {
  const bg = { r: key[0], g: key[1], b: key[2] };
  const [a, b] = await Promise.all([square(before, bg), square(after, bg)]);
  const n = Math.min(a.length, b.length);
  if (!n) return 1;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += Math.abs(a[i] - b[i]);
  return sum / n / 255;
}

/**
 * below this a step "changed nothing" (it is painted once more with a stronger instruction, and never paid for when it
 * still changes nothing) — set from the lab (design/refs/2026-11-30-look-steps: the unchanged R28 results measured
 * ≈ 0.01–0.02, a visible hair-colour change ≥ 0.03)
 */
export const LOOK_STEP_MIN_CHANGE = 0.025;
