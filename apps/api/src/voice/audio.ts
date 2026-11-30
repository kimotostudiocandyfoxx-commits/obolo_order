import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cutPauses } from '@obolo/shared';

/**
 * Any browser recording (webm / mp4 / …) → 44.1 kHz mono MP3 with ffmpeg, trimmed to `maxSec`; `semitones`
 * shifts the pitch and keeps the speed (Saturn / the egg: your voice a little higher for {bati}).
 * iPad feedback: the input is read from a temporary file, not a pipe — an MP4 / M4A whose index (moov) is at the end
 * (iPhone / iPad recordings, the client's default {bati} voice) cannot be read from a pipe: ffmpeg then "succeeded"
 * with an empty MP3 of a few hundred bytes. A result that short is refused.
 */
export async function toMp3(input: Buffer, semitones = 0, maxSec = 30): Promise<Buffer> {
  const r = Math.pow(2, semitones / 12);
  const shift = semitones ? ['-af', `asetrate=${Math.round(44100 * r)},aresample=44100,atempo=${(1 / r).toFixed(5)}`] : [];
  const dir = await mkdtemp(join(tmpdir(), 'obolo-mp3-'));
  const src = join(dir, 'in');
  try {
    await writeFile(src, input);
    const mp3 = await new Promise<Buffer>((resolve, reject) => {
      const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', src, '-t', String(maxSec), '-vn', '-ac', '1', '-ar', '44100', ...shift, '-b:a', '128k', '-f', 'mp3', 'pipe:1']);
      const out: Buffer[] = [];
      let err = '';
      p.stdout.on('data', (d: Buffer) => out.push(d));
      p.stderr.on('data', (d: Buffer) => (err += d.toString()));
      p.on('error', reject);
      p.on('close', (code) => (code === 0 && out.length ? resolve(Buffer.concat(out)) : reject(new Error(err.slice(-300) || `ffmpeg ${code}`))));
    });
    // 128 kbit/s: a tenth of a second is about 1.6 kB; less is no sound at all
    if (mp3.length < 1000) throw new Error(`ffmpeg made no sound (${mp3.length} bytes)`);
    return mp3;
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

/**
 * How loud a recording is (ffmpeg volumedetect): the mean and the peak in dB (0 = full scale; −91 = digital silence).
 * For the logs only (a dictated take that came back with no speech: was the recording itself silent?). Null when it
 * cannot be read.
 */
export async function loudness(input: Buffer): Promise<{ meanDb: number; maxDb: number } | null> {
  const dir = await mkdtemp(join(tmpdir(), 'obolo-vol-'));
  const src = join(dir, 'in');
  try {
    await writeFile(src, input);
    const err = await new Promise<string>((resolve) => {
      const p = spawn('ffmpeg', ['-hide_banner', '-nostats', '-i', src, '-vn', '-af', 'volumedetect', '-f', 'null', '-']);
      let e = '';
      p.stderr.on('data', (d: Buffer) => (e += d.toString()));
      p.on('error', () => resolve(''));
      p.on('close', () => resolve(e));
    });
    const mean = /mean_volume:\s*(-?[\d.]+|-inf) dB/.exec(err)?.[1];
    const max = /max_volume:\s*(-?[\d.]+|-inf) dB/.exec(err)?.[1];
    if (mean === undefined || max === undefined) return null;
    const n = (s: string) => (s === '-inf' ? -91 : Number(s));
    return { meanDb: n(mean), maxDb: n(max) };
  } catch {
    return null;
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

/**
 * Client 2026-11-30 (@obolo/shared voicePause.ts): a voice service's MP3 with its long silences cut — the head, every
 * pause longer than PAUSE_CUT.overSec down to keepSec, the tail. ffmpeg only decodes (mono PCM) and encodes again
 * (`kbps` constant: callers time an MP3 by its bytes); the cut itself is @obolo/shared cutPauses, the same on every
 * ffmpeg (silenceremove changed in 6.1: the API's image has 5.1). The speed and the pitch are not touched. Never loses
 * a voice: when ffmpeg fails or is late, the take comes back as it was.
 */
export async function tightenPauses(mp3: Buffer, kbps = 128, timeoutMs = 15_000): Promise<Buffer> {
  // not a sound at all (a stub in a test, an error page): nothing to cut
  if (mp3.length < 2000) return mp3;
  const dir = await mkdtemp(join(tmpdir(), 'obolo-pause-'));
  const src = join(dir, 'in.mp3');
  try {
    await writeFile(src, mp3);
    const raw = await ffmpegPipe(decodeArgs(src), null, timeoutMs);
    // a copy: a Buffer may start at an odd offset of its memory, an Int16Array may not
    const pcm = new Int16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + (raw.length & ~1)));
    const cut = cutPauses(pcm, PAUSE_RATE);
    if (cut === pcm) return mp3;
    const out = await ffmpegPipe(encodeArgs(kbps), Buffer.from(cut.buffer, cut.byteOffset, cut.byteLength), timeoutMs);
    return out.length > 1000 ? out : mp3;
  } catch {
    return mp3;
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

/** the rate the voices are cut at (mono, 16 bit) */
export const PAUSE_RATE = 44100;
/** ffmpeg's arguments: the sound at `src` → mono 16-bit PCM on stdout */
export const decodeArgs = (src: string): string[] => ['-hide_banner', '-loglevel', 'error', '-i', src, '-vn', '-ac', '1', '-ar', String(PAUSE_RATE), '-f', 's16le', 'pipe:1'];
/** ffmpeg's arguments: mono 16-bit PCM on stdin → MP3 on stdout (constant bit rate) */
export const encodeArgs = (kbps: number): string[] => ['-hide_banner', '-loglevel', 'error', '-f', 's16le', '-ar', String(PAUSE_RATE), '-ac', '1', '-i', 'pipe:0', '-b:a', `${kbps}k`, '-map_metadata', '-1', '-f', 'mp3', 'pipe:1'];

function ffmpegPipe(args: string[], input: Buffer | null, timeoutMs: number): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const p = spawn('ffmpeg', args);
    const chunks: Buffer[] = [];
    let err = '';
    const timer = setTimeout(() => {
      p.kill('SIGKILL');
      reject(new Error('ffmpeg: too slow'));
    }, timeoutMs);
    p.stdout.on('data', (d: Buffer) => chunks.push(d));
    p.stderr.on('data', (d: Buffer) => (err += d.toString()));
    p.on('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
    p.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0 && chunks.length) resolve(Buffer.concat(chunks));
      else reject(new Error(err.slice(-300) || `ffmpeg ${code}`));
    });
    p.stdin.on('error', () => {});
    if (input) p.stdin.end(input);
    else p.stdin.end();
  });
}
