/**
 * Client 2026-12-13 (ホーム第3弾：エフェクトの前後): the members' depth bands for their ink. Members are taken from the
 * farthest (lowest z) to the nearest; a member joins the current band when its ink box overlaps no one already in it
 * (then their order among themselves cannot show), else it starts the next band. One ink layer sits over each band: the
 * front of that band and the back of the next. Its z is the next band's lowest z, and it is drawn BEFORE the figures, so
 * at an equal z-index it stays under them (and over every figure of a lower z).
 * At most INK_MAX_LAYERS layers: past that the nearest bands share the last one.
 */
export type InkFigureBox = { fid: string; z: number; left: number; top: number; w: number; h: number };

export const INK_MAX_LAYERS = 5;

/** the room round a figure its ink can reach (orbits, rings at the feet, glints) */
export const inkReach = (f: InkFigureBox) => ({ l: f.left - f.w * 0.45, r: f.left + f.w * 1.45, t: f.top - f.h * 0.3, b: f.top + f.h * 1.22 });

const overlap = (a: InkFigureBox, b: InkFigureBox) => {
  const p = inkReach(a);
  const q = inkReach(b);
  return p.l < q.r && q.l < p.r && p.t < q.b && q.t < p.b;
};

export function inkBands(figures: InkFigureBox[], max = INK_MAX_LAYERS) {
  const sorted = [...figures].sort((a, b) => a.z - b.z);
  const bands: InkFigureBox[][] = [];
  for (const f of sorted) {
    const cur = bands[bands.length - 1];
    // it joins when it overlaps no one there, or only figures of its own z (no layer can go between those anyway)
    if (cur && cur.every((g) => g.z === f.z || !overlap(f, g)) && Math.max(...cur.map((g) => g.z)) <= f.z) cur.push(f);
    else bands.push([f]);
  }
  // too many: the nearest bands share the last layer (merged into one band)
  while (bands.length > max) {
    const last = bands.pop()!;
    bands[bands.length - 1]!.push(...last);
  }
  const band = new Map<string, number>();
  bands.forEach((b, i) => b.forEach((f) => band.set(f.fid, i)));
  // the layer over band i: under band i + 1 (its lowest z); the top one over everyone
  const layerZ = bands.map((_, i) => (i + 1 < bands.length ? Math.min(...bands[i + 1]!.map((f) => f.z)) : Math.max(...bands[i]!.map((f) => f.z)) + 2));
  return { band, layerZ, bands };
}
