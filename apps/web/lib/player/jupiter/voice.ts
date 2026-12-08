import type { HomeWork } from '@obolo/shared';
import { audioCtx } from '@/lib/onboarding/audio';
import { showBus } from '@/lib/player/showBus';
import { castOfWork, castTapVoice } from '@/lib/planetTemplate/castWorks';

/**
 * Jupiter ショータイム's voice on a catch (client 2026-12-07 after R55: 「土星のレースでは喋っているけど、木星の方では蝶に
 * 当たった時に音声が再生されない」). Which voice an artwork has:
 *  - a resident's: the title read in their own voice — the very line their Jupiter work says when tapped on the home
 *    (castTapVoice: cast/<key>/dadv.mp3);
 *  - a member's: their work's own sound when its url is audio; a member's Jupiter art is a picture and carries no voice
 *    in the feed yet (Mercury songs have a title read in the maker's voice; Jupiter art has none), so it is silent —
 *    the cut-in still pops the title in on the beat.
 */
export function showVoiceOf(work: HomeWork): string | null {
  const c = castOfWork(work)?.cast;
  if (c) return castTapVoice(c, 'jupiter');
  const u = work.url ?? '';
  return /\.(mp3|m4a|aac|wav|ogg|opus)(\?|$)/i.test(u) ? u : null;
}

/**
 * The voices, decoded ahead into the shared AudioContext (unlocked by the スタート tap, so a catch long after it still
 * sounds on an iPhone) and played through the app's master bus. Fetch failures are just silence.
 */
export class ShowVoices {
  private bufs = new Map<string, AudioBuffer | null>();
  private wait = new Map<string, Promise<AudioBuffer | null>>();
  private src: AudioBufferSourceNode | null = null;
  private out: GainNode | null = null;

  load(url: string | null): Promise<AudioBuffer | null> {
    if (!url) return Promise.resolve(null);
    if (this.bufs.has(url)) return Promise.resolve(this.bufs.get(url) ?? null);
    const w = this.wait.get(url);
    if (w) return w;
    const c = audioCtx();
    if (!c) return Promise.resolve(null);
    const p = fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((b) => c.decodeAudioData(b))
      .catch(() => null)
      .then((buf) => {
        this.bufs.set(url, buf);
        this.wait.delete(url);
        return buf;
      });
    this.wait.set(url, p);
    return p;
  }

  /** its length in seconds when decoded (null: not ready or none) */
  seconds(url: string | null): number | null {
    const b = url ? this.bufs.get(url) : null;
    return b ? b.duration : null;
  }

  /** play it now (or at `at`, audio time); returns when it starts and how long it lasts, or null */
  play(url: string | null, at?: number, gain = 1): { start: number; seconds: number } | null {
    const c = audioCtx();
    const b = url ? this.bufs.get(url) : null;
    if (!c || !b) return null;
    this.stop();
    const out = c.createGain();
    out.gain.value = gain;
    out.connect(showBus(c));
    const s = c.createBufferSource();
    s.buffer = b;
    s.connect(out);
    const start = Math.max(c.currentTime + 0.02, at ?? 0);
    s.start(start);
    this.src = s;
    this.out = out;
    return { start, seconds: b.duration };
  }

  stop() {
    try {
      this.src?.stop();
    } catch {
      /* already stopped */
    }
    this.src?.disconnect();
    this.out?.disconnect();
    this.src = null;
    this.out = null;
  }
}
