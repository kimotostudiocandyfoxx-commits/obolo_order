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
  /** orb rows: spawn this far ahead along the arc, rows this far apart (b8: ~45 u) */ spawnAhead: 36, /** on a favourite record (a small circle) the row appears this far ahead (rad): inside the picture, ~4 s before the pick */ oshiArc: 1.6, rowGap: 33, maxRows: 2,
  /** magnet radius in lane units (b2) */ magnetLanes: 0.6, pickArc: 0.8,
  /** wait after a card closes before the next row appears */ nextRowDelay: 2,
  driftSecs: 1.3, pickSecs: 0.4,
  /** Mario-Kart-item style (owner): the voice plays at once on pick; a tap on the card stores it in Bluena (while playing or in this window after the end); 2027-01-02, as Jupiter: 3 s after the voice ends it is kept by itself, a swipe throws it away */ keepAfter: 3,
  confirmSecs: 1.8,
  /** jump (owner 2026-12-29: swipe up): a fixed auto-landing arc, no fail, the speed is unchanged; reduced motion = shorter and softer */ jump: { secs: 0.95, height: 2.3, secsReduced: 0.6, heightReduced: 1.2 },
  /** an air orb floats this high above the lane; it can only be picked while the trike is in the air (jump height >= airMin), a ground orb only while it is not (< groundMax) */ airOrbY: 2.4, airMin: 1.0, groundMax: 0.8,
  maxVoiceSecs: 60,
  orbSizes: { 1: 1.2, 2: 1.5, 3: 1.8 } as Record<1 | 2 | 3, number>,
} as const;

export const CAM = {
  /** owner 2026-12-29: the normal camera is Jupiter's (components/meadow/MeadowCanvas.tsx: FOV 38, pitch 33 deg, dist 30 for a ~1.2 u figure, focus 8.6 u ahead of the hero, bend 0.011) scaled to our 1.7 u rider: dist 42, ahead 12, bend 0.0056 (same curvature in figure heights) */
  sky: { fov: 54, dist: 33, pitchDeg: 19, ahead: 13, lag: 0.25 },
  /** the b8 starting offsets (2.2 / 5.5) were for a ~1 u trike: this trike is drawn 1.7 u long, so height 3.0 / behind 6.4 keeps the middle lane's orbs clear of the rider's head (tune on a real phone) */
  chase: { fov: 62, height: 3.0, behind: 6.4, ahead: 9.5, lookY: 1.4, laneFollow: 0.6 },
  /** critically damped omega for t: 4.6 / seconds (down 1.4 s, up 1.2 s) */ omegaDown: 4.6 / 1.4, omegaUp: 4.6 / 1.2,
  maxBankDeg: 3, bankLag: 0.5,
  /** the camera heading follows the trike's with a long lag (it leads into the curve less than the trike turns: the trike is seen a little turned in, the world rotates slowly), and sits outside the lane */ yawLag: 0.55, outward: 1.6,
  reducedSecs: 0.6, reducedFov: 54,
  fog: { skyNear: 170, skyFar: 520, chaseNear: 60, chaseFar: 330 },
  /** the spherical ground (Jupiter's bend: y -= k * dist^2 from the look-at): k in the sky view and in race mode */
  bend: { sky: 0.0030, chase: 0.004 },
  /** the race on a favourite record: the circle is small, so the camera looks along the chord to the lane ahead (turned `inward` rad from the heading) from behind and above the rider: the row of 3 stands right above the rider's head, the cottage at the inner side */
  oshiChase: { behind: 6.4, height: 4.1, inward: 0.6, ahead: 6.5, lookY: 0.9 },
  /** arriving at a favourite record's door: the cottage whole, its door to the camera, the rider on the bridge in front of it; seen a little from the right so the rider never covers the door */
  door: { x: 7.6, y: 7.4, z: 16, lookY: 4.1, lookZ: 1.2, fov: 50, secs: 0.55 },
  /** behind My Record the follow camera would stand inside the gramophone: it rises over the house */
  over: { near: 12, far: 25, lift: 21 },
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
export const START_POS = { x: 0, z: 29 };
/** SHOWTIME on Saturn = a RECORD PLAYER (owner 2026-12-30): the sofa stands beside the tonearm's pivot on the sand at the right of My Record's bridge; normally the arm is RAISED; sitting swings it out and lowers the needle onto the outer lane ring, the plate turns slowly, and the voice orb that touches the needle plays by itself. */
export const ARM = { /** pivot post on the sand just outside the rim (x, z); y of the pivot ball. Owner 2026-12-30: a SHORT arm, the sofa right at the rim */ px: 14.7, pz: 9.5, py: 2.3 };
/** the needle's landing point: the OUTER lane ring (u = -1) at this angle from the plate's centre (angle = atan2(z, x)) */
export const NEEDLE = { angle: 0.3927, r: 13, x: Math.cos(0.3927) * 13, z: Math.sin(0.3927) * 13, /** the tip's height when down (the plate top) */ y: 0.34 };
/** the arm's length on the ground plane (pivot -> needle) and its yaw (rotation.y that points the model's +z at the needle) */
export const ARM_LEN = Math.hypot(NEEDLE.x - ARM.px, NEEDLE.z - ARM.pz);
export const ARM_YAW = Math.atan2(NEEDLE.x - ARM.px, NEEDLE.z - ARM.pz);
/** the sofa: right beside the pivot (on the far side from the ramp), facing the needle; the trike parks in front of it, also facing the needle */
export const SEAT = { x: 12.1, z: 15.3, yaw: Math.atan2(-(NEEDLE.x - 12.1), -(NEEDLE.z - 15.3)) };
const sd = Math.hypot(NEEDLE.x - SEAT.x, NEEDLE.z - SEAT.z);
export const SEAT_PARK = { x: SEAT.x + ((NEEDLE.x - SEAT.x) / sd) * 2.2, z: SEAT.z + ((NEEDLE.z - SEAT.z) / sd) * 2.2, heading: Math.atan2(NEEDLE.x - SEAT.x, NEEDLE.z - SEAT.z) };

/** where the door view stands for a record: a little to the right; at the record in front of My Record on the right, a little to the left, so My Record's gramophone is never behind its cottage */
export const doorCam = (p: Plate) => ({ x: p.cx + CAM.door.x * (p.cx > 0 && p.cz > 20 ? -1 : 1), z: p.cz + CAM.door.z });
/** top surface of every record plate above the sand */
export const PLATE_TOP = 0.3;
/**
 * The entrance BRIDGE of a record (owner 2026-12-29, rounds 4-5), ONE parametrised piece for My Record and the 8 favourite records: a fan-shaped deck (narrow at the door, wide at the ramp foot) with low handrails, a ramp that starts just outside
 * the rim, a flat span over the lanes, a short descent onto the house's / cottage's PLINTH. The race lanes run UNDER the span (underside >= rider 1.9 + plate 0.3 + margin), so the lane race never touches it; the trike takes it only by the door route.
 * All numbers are LOCAL to the plate: +z = toward the camera (the entrance side), x = across. y is absolute (sand 0, plate top 0.3).
 */
export type BridgeSpec = { plate: Plate; /** deck top over the lanes */ top: number; thick: number; plinthH: number; /** the plinth's top surface */ plinthTop: number; /** plinth radius = the label radius */ zPlinth: number; /** the descent starts here (just inside the lanes) */ zDescent: number; /** and ends here, at the plinth top */ zLand: number; zRampTop: number; zFoot: number; zDoor: number; wHouse: number; wRamp: number; rail: number; /** half angle (rad) of the lane arc that runs under / beside the bridge */ zoneHalf: number };
const THICK = 0.4, TOP = 2.9;
export function bridgeSpec(p: Plate): BridgeSpec {
  const my = p.kind === 'my';
  const plinthH = my ? 1.6 : 2.08, zRampTop = p.R + 0.2, inner = p.rMid - p.laneW * 1.5;
  return { plate: p, top: TOP, thick: THICK, plinthH, plinthTop: PLATE_TOP + plinthH, zPlinth: p.rLabel, zDescent: inner + (my ? 0.5 : 0.3), zLand: my ? 6.2 : 2.3, zRampTop, zFoot: zRampTop + 8.5, zDoor: my ? 5.6 : 2.25, wHouse: my ? 3.4 : 2.2, wRamp: my ? 4.8 : 3.4, rail: 0.55, zoneHalf: 0.62 };
}
/** the specs of every record, by plate id */
export const BRIDGES: Record<string, BridgeSpec> = Object.fromEntries(ALL_PLATES.map((p) => [p.id, bridgeSpec(p)]));
/** deck TOP height at local z (sand 0.04 at the foot, the ramp, the flat span, the descent, the plinth top at the door) */
export function deckYAt(b: BridgeSpec, z: number): number {
  if (z >= b.zFoot) return 0.04; if (z >= b.zRampTop) { const t = (z - b.zRampTop) / (b.zFoot - b.zRampTop); return b.top - (b.top - 0.04) * t * t * (3 - 2 * t); /* a smoothstep: flat where it meets the deck, flat where it meets the sand (owner 2026-12-30: the foot must start ON the ground) */ }
  if (z >= b.zDescent) return b.top; if (z > b.zLand) return b.plinthTop + (b.top - b.plinthTop) * ((z - b.zLand) / (b.zDescent - b.zLand)); return b.plinthTop;
}
export function halfWAt(b: BridgeSpec, z: number): number { const k = Math.max(0, Math.min(1, (z - b.zPlinth) / (b.zFoot - b.zPlinth))); return (b.wHouse + (b.wRamp - b.wHouse) * k) / 2; }
/** is the LOCAL point on the bridge (deck, ramp, or the plinth top in front of the door)? */
export const onBridgeAt = (b: BridgeSpec, lx: number, lz: number, pad = 0): boolean => lz >= b.zDoor - 1 && lz <= b.zFoot + 1 && Math.abs(lx) <= halfWAt(b, lz) + pad;
/** the bridge a world point is on (any record), with its local coordinates */
export function bridgeAt(x: number, z: number, pad = 0): { b: BridgeSpec; lx: number; lz: number } | null { for (const p of ALL_PLATES) { const b = BRIDGES[p.id], lx = x - p.cx, lz = z - p.cz; if (onBridgeAt(b, lx, lz, pad)) return { b, lx, lz }; } return null; }
/** the ground height the trike stands on when it is NOT racing: the deck on a bridge, else 0 (the caller adds the plate top) */
export const deckHeightAt = (x: number, z: number, pad = 0.4): number | null => { const h = bridgeAt(x, z, pad); return h ? deckYAt(h.b, h.lz) : null; };
/** the arc of a record's lanes that runs under / beside its bridge (theta from +x toward +z; the bridge lies on theta = PI/2). No jump, no air orb, no leaving the record here. */
export const bridgeZoneOf = (plateId: string) => ({ center: Math.PI / 2, half: BRIDGES[plateId]?.zoneHalf ?? 0.62 });
export const inZoneOf = (plateId: string, theta: number, pad = 0): boolean => { const z = bridgeZoneOf(plateId); let d = (theta - z.center) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return Math.abs(d) <= z.half + pad; };
/** the way to a record's door: a leading point on the sand 4 u beyond the ramp foot on the centre line, then straight along the centre line up the bridge to the door */
export const doorRoute = (plateId: string): { x: number; z: number }[] => { const p = ALL_PLATES.find((q) => q.id === plateId)!, b = BRIDGES[plateId]; return [{ x: p.cx, z: p.cz + b.zFoot + 2.5 }, { x: p.cx, z: p.cz + b.zDoor }]; };
/** the ceiling the chase camera must stay under while it is under / beside a deck (underside minus a margin); Infinity elsewhere */
export function cameraCeiling(x: number, z: number): number { for (const p of ALL_PLATES) { const b = BRIDGES[p.id], lx = x - p.cx, lz = z - p.cz; if (lz >= b.zDescent - 0.5 && lz <= b.zRampTop + 2.5 && Math.abs(lx) <= halfWAt(b, lz) + 8) return b.top - b.thick - 0.25; /* the camera at the deck's own height would see its top edge-on as a wall: it ducks below the underside from 8 u before the deck */ } return Infinity; }

// ---- My Record's bridge under the names the rest of the code already uses ----
const MYB = BRIDGES.my;
export const BRIDGE = { x: 0, top: MYB.top, thick: MYB.thick, wHouse: MYB.wHouse, wRamp: MYB.wRamp, zPlinth: MYB.zPlinth, zRampTop: MYB.zRampTop, zFoot: MYB.zFoot, zDoor: MYB.zDoor, rail: MYB.rail, plinthH: MYB.plinthH, door: { x: 0, z: 4.6 } } as const;
export const deckY = (z: number): number => deckYAt(MYB, z);
export const deckHalfW = (z: number): number => halfWAt(MYB, z);
export const onBridge = (x: number, z: number, pad = 0): boolean => onBridgeAt(MYB, x, z, pad);
export const BRIDGE_ZONE = bridgeZoneOf('my');
export const inBridgeZone = (theta: number, pad = 0): boolean => inZoneOf('my', theta, pad);
export const ROAD = { x: 0, zStart: MYB.zFoot - 1, zDoor: MYB.zDoor, width: MYB.wHouse } as const;
export const HOUSE_ROUTE: readonly { x: number; z: number }[] = doorRoute('my');
/** the way to the park spot: down the sand outside the ramp apron, then north past the pivot, then in from the west (never over the ramp, never through the sofa) */
export const SEAT_ROUTE = [{ x: 6.8, z: 27.0 }, { x: 8.6, z: 18.6 }, { x: SEAT_PARK.x, z: SEAT_PARK.z }];
