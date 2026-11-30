/**
 * Client 2026-11-30 (packages/shared/src/voicePause.ts): a story voice file with its long silences cut, in place —
 * ffmpeg decodes it (mono 16-bit PCM), cutPauses cuts, ffmpeg encodes it again at the story's 64 kbit/s. The speed is
 * not touched (tempo.json stays true). Used by story-voices.ts for every new take and by voice-pauses.ts for the files
 * made before. By path (the workflows run these without the built packages).
 */
import { spawnSync } from 'node:child_process';
import { renameSync, rmSync } from 'node:fs';
import { cutPauses, PAUSE_CUT, type PauseCut } from '../../../packages/shared/src/voicePause';

/** the story's line files are 48 kHz (loudnorm's output): cut and kept at that rate */
export const PAUSE_RATE = 48000;
/** voices/pauses.json: what each line file has had done (1 = its pauses cut) */
export const PAUSES_FILE = 'voices/pauses.json';

/**
 * Lines that are not cut: sung or hummed, or the client's own recording (KIMORIN's hum leaving the gate, day 2 — the
 * client's take, cleaned by hand: b95e1e6e). Paths as in manifest.json.
 */
export const KEEP_PAUSES = new Set<string>(['/story/voices/lines/1p53pmv1d4jsjp.mp3']);

/** the result of one file: its seconds before and after (equal: nothing was cut) */
export interface Tightened {
  before: number;
  after: number;
}

/** cut the pauses of the MP3 at `file` in place; null when ffmpeg could not read it (the file is left as it was) */
export function tightenFile(file: string, kbps = 64, c: PauseCut = PAUSE_CUT): Tightened | null {
  const dec = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', file, '-vn', '-ac', '1', '-ar', String(PAUSE_RATE), '-f', 's16le', 'pipe:1'], { maxBuffer: 1 << 28 });
  if (dec.status !== 0 || !dec.stdout?.length) return null;
  const raw = dec.stdout;
  const pcm = new Int16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + (raw.length & ~1)));
  const before = pcm.length / PAUSE_RATE;
  const cut = cutPauses(pcm, PAUSE_RATE, c);
  if (cut === pcm) return { before, after: before };
  const tmp = `${file}.p.mp3`;
  const enc = spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 's16le', '-ar', String(PAUSE_RATE), '-ac', '1', '-i', 'pipe:0', '-b:a', `${kbps}k`, '-map_metadata', '-1', tmp], { input: Buffer.from(cut.buffer, cut.byteOffset, cut.byteLength), maxBuffer: 1 << 28 });
  if (enc.status !== 0) {
    rmSync(tmp, { force: true });
    return null;
  }
  renameSync(tmp, file);
  return { before, after: cut.length / PAUSE_RATE };
}
