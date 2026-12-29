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
  /** cruise speed on a record, world units / s (b7: 9; owner 2026-12-29 made My Record much smaller, so the lap is ~10 s at 6.5) */ cruise: 6.5,
  /** speed when entering a record (eases to cruise over enterEase s, b8) */ enterSpeed: 2.2, enterEase: 1.5,
  /** hold = coast */ coast: 2.4,
  /** a card is open: the trike idles forward very slowly */ idle: 0.5,
  /** free roaming speed off the records */ roam: 12,
  /** owner 2026-12-29: the constant right turn on the small record must not feel sharp: the yaw rate is capped (rad/s), so the outer lane runs at ~4.9 u/s and the inner lane slower; the default lane is the OUTERMOST */ maxYawRate: 0.38,
  accel: 6,
  /** lane change eases over ~0.35 s: critically damped omega = 4.6 / 0.35 */ laneOmega: 13, laneOmegaReduced: 7,
  /** slower radial ease right after entering */ enterOmega: 2.2,
  hysteresis: 0.5,
  /** orb rows: spawn this far ahead along the arc, rows this far apart (b8: ~45 u) */ spawnAhead: 36, rowGap: 33, maxRows: 2,
  /** magnet radius in lane units (b2) */ magnetLanes: 0.6, pickArc: 0.8,
  /** wait after a card closes before the next row appears */ nextRowDelay: 2,
  driftSecs: 1.3, pickSecs: 0.4,
  /** Mario-Kart-item style (owner): the voice plays at once on pick; a tap on the card stores it in Bluena (while playing or in this window after the end); no tap = it fades away by itself */ collectWindow: 5,
  confirmSecs: 1.8,
  /** jump (owner 2026-12-29: swipe up): a fixed auto-landing arc, no fail, the speed is unchanged; reduced motion = shorter and softer */ jump: { secs: 0.95, height: 2.3, secsReduced: 0.6, heightReduced: 1.2 },
  /** an air orb floats this high above the lane; it can only be picked while the trike is in the air (jump height >= airMin), a ground orb only while it is not (< groundMax) */ airOrbY: 2.4, airMin: 1.0, groundMax: 0.8,
  maxVoiceSecs: 60,
  orbSizes: { 1: 1.2, 2: 1.5, 3: 1.8 } as Record<1 | 2 | 3, number>,
} as const;

export const CAM = {
  /** owner 2026-12-29: the normal camera is Jupiter's (components/meadow/MeadowCanvas.tsx: FOV 38, pitch 33 deg, dist 30 for a ~1.2 u figure, focus 8.6 u ahead of the hero, bend 0.011) scaled to our 1.7 u rider: dist 42, ahead 12, bend 0.0056 (same curvature in figure heights) */
  sky: { fov: 38, dist: 42, pitchDeg: 33, ahead: 13.5, lag: 0.25 },
  /** the b8 starting offsets (2.2 / 5.5) were for a ~1 u trike: this trike is drawn 1.7 u long, so height 3.0 / behind 6.4 keeps the middle lane's orbs clear of the rider's head (tune on a real phone) */
  chase: { fov: 62, height: 3.0, behind: 6.4, ahead: 9.5, lookY: 1.4, laneFollow: 0.6 },
  /** critically damped omega for t: 4.6 / seconds (down 1.4 s, up 1.2 s) */ omegaDown: 4.6 / 1.4, omegaUp: 4.6 / 1.2,
  maxBankDeg: 3, bankLag: 0.5,
  /** the camera heading follows the trike's with a long lag (it leads into the curve less than the trike turns: the trike is seen a little turned in, the world rotates slowly), and sits outside the lane */ yawLag: 0.55, outward: 1.6,
  reducedSecs: 0.6, reducedFov: 54,
  fog: { skyNear: 110, skyFar: 280, chaseNear: 45, chaseFar: 230 },
  /** the spherical ground (Jupiter's bend: y -= k * dist^2 from the look-at): k in the sky view and in race mode */
  bend: { sky: 0.0056, chase: 0.004 },
} as const;

export const TRIKE_LEN = 1.7; // the trike is 1.0 long in its own frame; drawn this many world units long

/** owner 2026-12-29: My Record much smaller: its inner edge is just outside the gramophone house (house radius ~6), 3 lane rings of 2.2 u round it */
const MY_R = 15.4;
export const MY_PLATE: Plate = { id: 'my', kind: 'my', genre: null, cx: 0, cz: 0, R: MY_R, rMid: 10.8, laneW: 2.2, rLabel: 7.1, camScale: 1 };
export const OSHI_R = 8;
/** the 8 favourite records, in the fixed genre order, round My Record (image A) */
export const OSHI_PLATES: Plate[] = SATURN_GENRES_LOCAL.map((g, i) => {
  const a = Math.PI / 8 + (i * Math.PI) / 4, d = 38;
  return { id: 'oshi-' + g.id, kind: 'oshi' as const, genre: g.id, cx: Math.cos(a) * d, cz: Math.sin(a) * d, R: OSHI_R, rMid: 5.1, laneW: 1.45, rLabel: 2.7, camScale: 0.7 };
});
export const ALL_PLATES: Plate[] = [MY_PLATE, ...OSHI_PLATES];
/** the trike starts parked on the sand south of My Record (z+ is toward the camera of the sky view) */
export const START_POS = { x: 0, z: 27 };

/** the entrance road (owner 2026-12-29): a boardwalk from the sand south of My Record, over the record's lanes, to the gramophone house's door (+z side). Low walls on both sides; a tonearm + needle at the rim. The trike follows its centre line (route), so it cannot fall onto the record. */
export const ROAD = { x: 0, zStart: 26, zRim: MY_PLATE.R + 1.6, zDoor: 5.6, width: 3.4, wall: 0.55, door: { x: 0, z: 4.6 } } as const;
/** the waypoints of the way to the door, starting from a point on the sand (see routeToHouse) */
export const HOUSE_ROUTE: readonly { x: number; z: number }[] = [{ x: ROAD.x, z: ROAD.zStart }, { x: ROAD.x, z: ROAD.zDoor }];
