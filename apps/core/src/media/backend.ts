import { CoreError } from '../errors';

/**
 * What the core needs from the object store (R2 in production). An INTERFACE: M2 ships a fake for tests and the lab; the real R2 adapter (a
 * presigned PUT and an ffprobe-style read of the stored object, never a conversion) is a later step. Nothing here talks to the cloud.
 */
export interface ProbeMeta {
  mime: string;
  /** image / video */
  width?: number;
  height?: number;
  /** audio / video, seconds */
  seconds?: number;
  /** bits per second */
  videoBitrate?: number;
  audioBitrate?: number;
  fps?: number;
  /** e.g. 'h264' */
  videoCodec?: string;
  /** e.g. 'aac' */
  audioCodec?: string;
  pixFmt?: string;
  /** image only: true if EXIF/GPS is still in the file */
  hasExif?: boolean;
}
export interface ProbeResult {
  /** the size of the stored object (the stored size is the uploaded size) */
  bytes: number;
  meta: ProbeMeta;
}
export interface MediaBackend {
  /** a short-lived URL the client PUTs the file to */
  presignPut(key: string, mime: string, bytes: number): Promise<string>;
  /** reads the stored object and reports what it is; null when nothing was uploaded under the key. Never converts. */
  probe(key: string, kind: string): Promise<ProbeResult | null>;
  /** the SERVER writes a finished file itself (a generated figure); the file is public-readable under `key` like every media object */
  putObject(key: string, bytes: Buffer, mime: string): Promise<void>;
  /** reads back a file the server itself wrote (the finished figure, for a 3D-head retry); null when it is not there. Optional: a backend without it makes a retry start from a fresh figure instead. */
  getObject?(key: string): Promise<Buffer | null>;
  /** best-effort removal of a rejected upload */
  remove(key: string): Promise<void>;
}

/** used when no backend is wired: uploads answer 503 instead of pretending */
export class UnconfiguredBackend implements MediaBackend {
  async presignPut(): Promise<string> {
    throw new CoreError('UPSTREAM_UNAVAILABLE', 'Media storage is not configured');
  }
  async probe(): Promise<ProbeResult | null> {
    throw new CoreError('UPSTREAM_UNAVAILABLE', 'Media storage is not configured');
  }
  async putObject(): Promise<void> {
    throw new CoreError('UPSTREAM_UNAVAILABLE', 'Media storage is not configured');
  }
  async remove(): Promise<void> {}
}

/** in-memory backend: tests and the local lab put "uploaded" objects with `put` */
export class FakeMediaBackend implements MediaBackend {
  readonly objects = new Map<string, ProbeResult>();
  readonly removed: string[] = [];
  /** the bytes the server itself wrote (generated figures), for tests and the local lab */
  readonly written = new Map<string, { bytes: Buffer; mime: string }>();
  async putObject(key: string, bytes: Buffer, mime: string): Promise<void> {
    this.written.set(key, { bytes, mime });
    this.objects.set(key, { bytes: bytes.length, meta: { mime } });
  }
  async getObject(key: string): Promise<Buffer | null> {
    return this.written.get(key)?.bytes ?? null;
  }
  put(key: string, r: ProbeResult): void {
    this.objects.set(key, r);
  }
  async presignPut(key: string): Promise<string> {
    return `https://upload.fake.invalid/${key}`;
  }
  async probe(key: string): Promise<ProbeResult | null> {
    return this.objects.get(key) ?? null;
  }
  async remove(key: string): Promise<void> {
    this.removed.push(key);
    this.objects.delete(key);
  }
}
