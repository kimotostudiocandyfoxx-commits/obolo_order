/**
 * The per-member 3D head (stage 3B). The job's ONLY input is the member's FINISHED figure picture (the stage 2B result: a stylised chibi with the round
 * sunglasses and the chosen animal ears painted in). It never sees, receives or stores the original photo: that is discarded inside the figure job.
 *
 * Two adapters, so tests / dev run without keys or heavy libraries and the real ones are validated by a dispatch-only lab workflow:
 *  - Head3dModeller: figure picture -> raw 3D head (the paid part: head-only front, left and back views, then Tripo 4-view)
 *  - Head3dDeriver:  raw 3D head -> tiers R / M / S (CPU only: gltf-transform + meshoptimizer)
 */
export type Head3dErrorCode = 'upstream' | 'quality' | 'timeout' | 'budget' | 'bad_figure' | 'unavailable' | 'internal';

/** a failure with a stable code; `message` never holds a key, a URL or picture bytes */
export class Head3dError extends Error {
  /** yen already paid to providers before this failure (the service counts it against the budget) */
  spentYen = 0;
  constructor(readonly code: Head3dErrorCode, message: string, readonly retryable = true) {
    super(message);
    this.name = 'Head3dError';
  }
}

export interface Head3dModelRequest {
  /** the finished figure (webp / png with alpha) */
  figure: Buffer;
  earsId: string;
}
export interface Head3dModelResult {
  /** the Tripo master (glb, ~20k triangles, 2048 texture) */
  rawGlb: Buffer;
  /** the clean head-only FRONT view (webp with alpha) the model was made from: the source of the fit, the colours and the card */
  frontView: Buffer;
  /** an adapter may hand over the fit and colours itself (the fake does); the real one leaves it to `analyse` */
  fit?: HeadFit;
  colours?: HeadColours;
  /** from the providers' own cost fields, in yen */
  yen: number;
  seconds: number;
  route: string;
  /** paid generations / Tripo calls */
  attempts: number;
}
export interface Head3dModeller {
  readonly name: string;
  model(req: Head3dModelRequest, opts?: { signal?: AbortSignal }): Promise<Head3dModelResult>;
}

export interface DerivedTiers {
  r: Buffer;
  m: Buffer;
  s: Buffer;
  /** the chin height in head units (unit-height head, neck at 0): the front-centre lowest point, as the web's chinOf measures it */
  chin: number;
  tris: { r: number; m: number; s: number };
}
export interface Head3dDeriver {
  readonly name: string;
  derive(rawGlb: Buffer): Promise<DerivedTiers>;
  /** the baked sunglasses found in the master mesh (glasses.ts), for the clean glasses the web draws over them; null = not found (the baked ones stay). Optional: the fake has none. */
  findGlasses?(rawGlb: Buffer, hint?: { l: [number, number]; r: [number, number]; rad: number } | null): Promise<import('./glasses').CleanGlasses | null>;
}

/** how the web seats the head on the canonical body (apps/web/lib/user/head3dFit.ts): scale and vertical offset (figure units, + up) */
export interface HeadFit {
  s: number;
  dy: number;
  /** sideways offset (figure units, + = to the figure's right) and a small turn about the vertical axis (radians): the 2D figure is drawn slightly three-quarter turned */
  dx: number;
  yaw: number;
  /** head tilt in the picture plane (radians, + = counter-clockwise seen from the front): the 2D figure's head is drawn tilted by up to about 8 degrees */
  roll: number;
  /** the chin height in head units when the mesh's own measure is unreliable (long hair / braids hang in front of the chin): the kit seats this chin instead */
  chin?: number;
  /** stage 3B round 4 (HEAD3D_CLEAN_GLASSES): where the baked glasses are in the unit head frame, so the plaza can draw a clean pair over them */
  glasses?: import('./glasses').CleanGlasses;
}
export interface HeadColours {
  skin: string;
  hair: string;
}

/** what the service needs from the image library (sharp): implemented in imageOps.ts, faked in tests */
export interface RgbaImage {
  data: Uint8Array;
  width: number;
  height: number;
}
export interface Head3dImageOps {
  /** decode any image to straight RGBA, optionally shrunk so the longest side is <= maxSide */
  rgba(img: Buffer, maxSide?: number): Promise<RgbaImage>;
  /** the 256 px front portrait for the `card` tier (webp, alpha kept) */
  card(frontView: Buffer): Promise<Buffer>;
}
