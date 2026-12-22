/**
 * Face-photo figure generation (stage 2B). The generator turns ONE photo into ONE finished figure (a full-body chibi in the approved robe,
 * round sunglasses on the eyes and the chosen animal ears) and returns only the finished files. The photo is an argument of `generate` and
 * nothing else: no adapter keeps, logs or caches it (the service drops its reference right after the attempt).
 */
export type FigureErrorCode = 'upstream' | 'quality' | 'timeout' | 'budget' | 'bad_photo' | 'unavailable';

/** a failure with a stable code; `message` never holds the photo, the key or a URL */
export class FigureError extends Error {
  /** yen already paid to the provider before this failure (the service counts it against the budget) */
  spentYen = 0;
  constructor(readonly code: FigureErrorCode, message: string, readonly retryable = true) {
    super(message);
    this.name = 'FigureError';
  }
}

export interface FigureRequest {
  /** the member's photo (jpeg / png / webp bytes, already size-limited); held in memory only */
  photo: Buffer;
  /** an animal id (core-types ANIMAL_IDS) whose ears are worn */
  earsId: string;
  /** a glasses id; today only 'round' is painted */
  glassesId: string;
}

export interface FigureFiles {
  /** webp with alpha, 512 x 768 */
  full: Buffer;
  /** webp with alpha, 256 x 384 */
  thumb: Buffer;
}

export interface FigureResult extends FigureFiles {
  /** what this attempt cost (from the provider's own cost fields), in yen; 0 for the fake */
  yen: number;
  /** wall time of the generation */
  seconds: number;
  /** which route made it: 'direct' (photo + robe reference in one picture), 'fake' */
  route: string;
  /** how many generations were paid for (1, or 2 after one re-roll inside the adapter) */
  attempts: number;
}

export interface FigureGenerator {
  readonly name: string;
  generate(req: FigureRequest, opts?: { signal?: AbortSignal }): Promise<FigureResult>;
}

/** the few image operations the real adapter needs; implemented with `sharp` (a dependency decision for the owner) or a fake */
export interface ImageOps {
  /** upright (EXIF rotation applied), metadata (EXIF / GPS) removed, longest side <= 1024, as a white-padded square JPEG for the model; throws FigureError('bad_photo') if it is not an image */
  photoForModel(photo: Buffer): Promise<Buffer>;
  /** the robe reference (or any picture) flattened on white into a 1024 square JPEG */
  flatSquare(img: Buffer): Promise<Buffer>;
  /** the generated picture as a JPEG (q92, same size) for the background cut */
  toJpeg(img: Buffer): Promise<Buffer>;
  /** a small JPEG for the critic (longest side 512) */
  small(img: Buffer): Promise<Buffer>;
  /** free local gate on the cut-out: one standing figure, not cut at the edge */
  alphaGate(png: Buffer): Promise<{ ok: boolean; why: string }>;
  /** trim to the figure and make the two assets (512x768 + 256x384 webp, feet 16 px above the bottom) */
  finish(png: Buffer): Promise<FigureFiles>;
}
