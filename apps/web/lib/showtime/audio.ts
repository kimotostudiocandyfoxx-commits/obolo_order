import { levelsOf, MIX_KEY, MUTE_KEY } from '@/lib/planetTemplate/sound';

/**
 * Showtime's audio hook (design/spec/showtime.md §6). The client wants BGM LATER: the hook is here and OFF by default.
 * `?showbgm=1` plays a quiet placeholder pad (two soft sine chords, synthesised, no file) that follows the app's mute and music level and
 * fades out when leaving or when the tab is hidden. Events (onSegment / onPost / onKeep / onLeave) are where the real BGM / cues plug in.
 */
export type ShowAudioEvent = { type: 'segment'; source: string } | { type: 'post'; id: string } | { type: 'keep'; id: string } | { type: 'leave' };
export type ShowAudio = { event(e: ShowAudioEvent): void; setActive(on: boolean): void; dispose(): void };

const stored = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};

export function createShowAudio(enabled: boolean): ShowAudio {
  if (!enabled || typeof window === 'undefined') return { event: () => undefined, setActive: () => undefined, dispose: () => undefined };
  const level = levelsOf(stored(MUTE_KEY), stored(MIX_KEY)).music;
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  const oscs: OscillatorNode[] = [];
  const CHORDS = [[261.6, 329.6, 392.0], [220.0, 277.2, 329.6], [246.9, 311.1, 370.0], [196.0, 246.9, 293.7]];
  let ci = 0, timer = 0;
  const start = () => {
    if (ctx || level <= 0.001) return;
    try {
      ctx = new AudioContext();
    } catch {
      return;
    }
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    for (let i = 0; i < 3; i++) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = CHORDS[0][i];
      const g = ctx.createGain();
      g.gain.value = 0.05;
      o.connect(g).connect(master);
      o.start();
      oscs.push(o);
    }
    timer = window.setInterval(() => {
      if (!ctx) return;
      ci = (ci + 1) % CHORDS.length;
      oscs.forEach((o, i) => o.frequency.setTargetAtTime(CHORDS[ci][i], ctx!.currentTime, 1.2));
    }, 6000);
  };
  const fade = (to: number) => {
    if (ctx && master) master.gain.setTargetAtTime(to * level * 0.5, ctx.currentTime, 0.6);
  };
  return {
    event(e) {
      if (e.type === 'leave') fade(0);
    },
    setActive(on) {
      if (on) (start(), void ctx?.resume().catch(() => undefined), fade(1));
      else fade(0);
    },
    dispose() {
      window.clearInterval(timer);
      fade(0);
      const c = ctx;
      window.setTimeout(() => void c?.close().catch(() => undefined), 900);
      ctx = null;
    },
  };
}
