/**
 * One horizontal dry-brush stroke as SVG path strings (pure, seeded: the same seed always paints the same stroke).
 * A body with wobbly top and bottom edges, and at both ends a fan of thin bristle tips of different lengths (the dry-brush ragged ends).
 * Used for the meadow cut-in's gold sweep and the ink strokes under the title / name. Tested in brushPath.test.ts.
 */
export function rng(seed: number) {
  let s = (seed >>> 0) || 1;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

export type Stroke = { body: string; bristles: string[] };
const f = (n: number) => Math.round(n * 10) / 10;

/** w x h box; `wobble` = how uneven the edges are (share of h), `bristles` = tips per end */
export function brushStroke(seed: number, w: number, h: number, opts: { wobble?: number; bristles?: number; tip?: number } = {}): Stroke {
  const R = rng(seed);
  const wob = (opts.wobble ?? 0.06) * h;
  const n = opts.bristles ?? 9;
  const tip = (opts.tip ?? 0.09) * w;
  const L = tip * 0.9;
  const Rr = w - tip * 0.9;
  const step = Math.max(14, w / 22);
  const top: [number, number][] = [];
  const bot: [number, number][] = [];
  for (let x = L; x <= Rr + 0.1; x += step) {
    top.push([x, h * 0.04 + (R() - 0.5) * wob]);
    bot.push([x, h * 0.96 + (R() - 0.5) * wob]);
  }
  top.push([Rr, h * 0.06 + (R() - 0.5) * wob]);
  bot.push([Rr, h * 0.94 + (R() - 0.5) * wob]);
  const pts = [...top, ...bot.reverse()];
  const body = `M${pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L')}Z`;
  const bristles: string[] = [];
  const bh = (h * 0.92) / n;
  for (let i = 0; i < n; i++) {
    const y0 = h * 0.04 + i * bh + bh * 0.1;
    const y1 = y0 + bh * (0.55 + R() * 0.4);
    const ym = (y0 + y1) / 2;
    // left tip: from inside the body out to a point at a random length; right tip likewise
    const lx = Math.max(0, L - tip * (0.15 + R() * 0.85));
    const rx = Math.min(w, Rr + tip * (0.15 + R() * 0.85));
    bristles.push(`M${f(L + 6)} ${f(y0)}L${f(lx)} ${f(ym + (R() - 0.5) * bh * 0.4)}L${f(L + 6)} ${f(y1)}Z`);
    bristles.push(`M${f(Rr - 6)} ${f(y0)}L${f(rx)} ${f(ym + (R() - 0.5) * bh * 0.4)}L${f(Rr - 6)} ${f(y1)}Z`);
  }
  return { body, bristles };
}
