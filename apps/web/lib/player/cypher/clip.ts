/**
 * A 15-second clip of a cypher to share (client 2026-12-07, cypher 3). The screen is drawn again on a canvas (the
 * page itself can't be recorded) and the cypher's own mix (engine.captureStream) is the sound; MediaRecorder makes the
 * file on the phone. Nothing is uploaded: the clip is shared through the phone's share sheet, or saved.
 */

export const CLIP_SECONDS = 15;

/** the first container this browser can record (iPhone Safari: mp4; Chrome / Android: webm) */
export function clipMime(isSupported: (t: string) => boolean = (t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)): string | null {
  for (const t of ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']) if (isSupported(t)) return t;
  return null;
}

export const canRecordClip = () =>
  typeof window !== 'undefined' && typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype && clipMime() != null;

export interface ClipRun {
  /** resolves with the clip when the time is up (or `stop` is called) */
  done: Promise<Blob | null>;
  stop: () => void;
}

/**
 * Records `seconds` of the canvas (redrawn by `draw` every frame) with the cypher's sound. `onTick` gets the seconds
 * left. A browser that can't record resolves null.
 */
export function recordClip(o: {
  canvas: HTMLCanvasElement;
  audio: MediaStream | null;
  draw: (g: CanvasRenderingContext2D, w: number, h: number) => void;
  seconds?: number;
  onTick?: (left: number) => void;
}): ClipRun {
  const mime = clipMime();
  const g = o.canvas.getContext('2d');
  if (!mime || !g || !('captureStream' in o.canvas)) return { done: Promise.resolve(null), stop: () => {} };
  const seconds = o.seconds ?? CLIP_SECONDS;
  const video = o.canvas.captureStream(30);
  const tracks = [...video.getVideoTracks(), ...(o.audio?.getAudioTracks() ?? [])];
  const rec = new MediaRecorder(new MediaStream(tracks), { mimeType: mime, videoBitsPerSecond: 3_500_000, audioBitsPerSecond: 160_000 });
  const parts: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
  let raf = 0;
  const t0 = performance.now();
  const frame = () => {
    o.draw(g, o.canvas.width, o.canvas.height);
    const left = Math.max(0, seconds - (performance.now() - t0) / 1000);
    o.onTick?.(left);
    if (left <= 0) return stop();
    raf = requestAnimationFrame(frame);
  };
  let finished = false;
  const done = new Promise<Blob | null>((ok) => {
    rec.onstop = () => {
      video.getTracks().forEach((t) => t.stop());
      ok(parts.length ? new Blob(parts, { type: mime.split(';')[0] }) : null);
    };
    rec.onerror = () => ok(null);
  });
  const stop = () => {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(raf);
    try {
      rec.stop();
    } catch {
      // already stopped
    }
  };
  rec.start(500);
  raf = requestAnimationFrame(frame);
  return { done, stop };
}

/** the clip's file name (the mode and the time, no personal data) */
export const clipName = (mode: string, blob: Blob, d = new Date()) =>
  `saturn-cypher-${mode}-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}.${blob.type.includes('mp4') ? 'mp4' : 'webm'}`;

/** share through the phone's share sheet where it can take files; else save the file */
export async function shareClip(blob: Blob, name: string): Promise<'shared' | 'saved' | 'cancelled'> {
  const file = new File([blob], name, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: 'SATURN CYPHER' });
      return 'shared';
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return 'cancelled';
    }
  }
  saveClip(blob, name);
  return 'saved';
}

export function saveClip(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** cheers → the next round's order: the most cheered first, ties in their old order (client: 応援が多い人から) */
export function orderByCheers(n: number, cheers: Record<number, number>, prev: number[] = Array.from({ length: n }, (_, i) => i)): number[] {
  return [...prev].filter((i) => i < n).sort((a, b) => (cheers[b] ?? 0) - (cheers[a] ?? 0) || prev.indexOf(a) - prev.indexOf(b));
}

/** a cheer streak: taps closer than `gapMs` keep it going */
export function nextStreak(last: { at: number; n: number } | null, now: number, gapMs = 1600): { at: number; n: number } {
  return { at: now, n: last && now - last.at <= gapMs ? last.n + 1 : 1 };
}
