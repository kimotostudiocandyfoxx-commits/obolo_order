// My Saturn v1 (SATURN-DESIGN b7/b8/d5): the numbers of the world, the drive and the camera in ONE place. World units: 1 u is about one trike length / 0.6 (the trike is drawn TRIKE_LEN long).
// Pure data, no DOM, no three.js.
export const SATURN_GENRES_LOCAL = [
  { id: 'food', label: 'たべもの', hex: '#FFD6A8', tint: '#FFDEB9' },
  { id: 'pet', label: 'ペット', hex: '#FFE9A6', tint: '#FFEDB8' },
  { id: 'vent', label: 'ぐち', hex: '#CFC8E8', tint: '#D9D3ED' },
  { id: 'retire', label: 'リタイア', hex: '#CFE3C8', tint: '#D9E9D3' },
  { id: 'fan', label: '推し活', hex: '#F9C6D6', tint: '#FAD1DE' },
  { id: 'game', label: 'ゲーム', hex: '#BFDDF5', tint: '#CCE4F7' },
  { id: 'murmur', label: 'ひとりごと', hex: '#F6EBD2', tint: '#F8EFDB' },
  { id: 'voiceplay', label: '声あそび', hex: '#C4EBDD', tint: '#D0EFE4' },
] as const;
export type GenreId = (typeof SATURN_GENRES_LOCAL)[number]['id'];
export const genreOf = (id: string) => SATURN_GENRES_LOCAL.find((g) => g.id === id);

export type PlateKind = 'my' | 'oshi';
export type Plate = { id: string; kind: PlateKind; genre: GenreId | null; cx: number; cz: number; /** outer radius */ R: number; /** lane mid radius */ rMid: number; laneW: number; /** inner label radius (house / cottage stands here) */ rLabel: number; /** camera offset scale (oshi plates are smaller) */ camScale: number };

export const PLAY = {
  /** cruise speed on a record, world units / s (b7) */ cruise: 9,
  /** speed when entering a record (eases to cruise over enterEase s, b8) */ enterSpeed: 3, enterEase: 1.5,
  /** hold = coast */ coast: 3.2,
  /** a card is open: the trike idles forward very slowly */ idle: 0.7,
  /** free roaming speed off the records */ roam: 15,
  accel: 6,
  /** lane change eases over ~0.35 s: critically damped omega = 4.6 / 0.35 */ laneOmega: 13, laneOmegaReduced: 7,
  /** slower radial ease right after entering */ enterOmega: 2.2,
  hysteresis: 0.5,
  /** orb rows: spawn this far ahead along the arc, rows this far apart (b8: ~45 u) */ spawnAhead: 45, rowGap: 45, maxRows: 2,
  /** magnet radius in lane units (b2) */ magnetLanes: 0.6, pickArc: 0.8,
  /** wait after a card closes before the next row appears */ nextRowDelay: 2,
  driftSecs: 1.3, pickSecs: 0.4,
  /** Mario-Kart-item style (owner): the voice plays at once on pick; a tap on the card stores it in Bluena (while playing or in this window after the end); no tap = it fades away by itself */ collectWindow: 5,
  confirmSecs: 1.8,
  maxVoiceSecs: 60,
  orbSizes: { 1: 1.2, 2: 1.5, 3: 1.8 } as Record<1 | 2 | 3, number>,
} as const;

export const CAM = {
  sky: { fov: 46, dist: 185, pitchDeg: 52, follow: 0.25 },
  /** the b8 starting offsets (2.2 / 5.5) were for a ~1 u trike: this trike is drawn 1.7 u long, so height 3.0 / behind 6.4 keeps the middle lane's orbs clear of the rider's head (tune on a real phone) */ chase: { fov: 60, height: 3.0, behind: 6.4, ahead: 6, lookY: 0.9, laneFollow: 0.6 },
  /** critically damped omega for t: 4.6 / seconds (down 1.4 s, up 1.2 s) */ omegaDown: 4.6 / 1.4, omegaUp: 4.6 / 1.2,
  maxBankDeg: 3, bankLag: 0.5, yawLag: 0.22,
  reducedSecs: 0.6, reducedFov: 54,
  fog: { skyNear: 500, skyFar: 1200, chaseNear: 40, chaseFar: 280 },
} as const;

export const TRIKE_LEN = 1.7; // the trike is 1.0 long in its own frame; drawn this many world units long

const MY_R = 40;
export const MY_PLATE: Plate = { id: 'my', kind: 'my', genre: null, cx: 0, cz: 0, R: MY_R, rMid: 29, laneW: 2.2, rLabel: 17, camScale: 1 };
export const OSHI_R = 11;
/** the 8 favourite records, in the fixed genre order, round My Record (image A) */
export const OSHI_PLATES: Plate[] = SATURN_GENRES_LOCAL.map((g, i) => {
  const a = Math.PI / 8 + (i * Math.PI) / 4, d = 82;
  return { id: 'oshi-' + g.id, kind: 'oshi' as const, genre: g.id, cx: Math.cos(a) * d, cz: Math.sin(a) * d, R: OSHI_R, rMid: 7.2, laneW: 1.6, rLabel: 3.6, camScale: 0.8 };
});
export const ALL_PLATES: Plate[] = [MY_PLATE, ...OSHI_PLATES];
/** the trike starts parked on the sand south of My Record (z+ is toward the camera of the sky view) */
export const START_POS = { x: 0, z: 58 };
