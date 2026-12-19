import { currentPlanet } from './current';
import { levelsOf, MIX_KEY, MUTE_KEY } from '@/lib/planetTemplate/sound';
import { sfxGain } from '@/lib/sfxVolume';

/**
 * The song player of a song planet (Mercury; DECISIONS §3a 12/19, RULEBOOK R-PLAY-03 / R-PLAY-12): ONE audio element for the whole page.
 *   - collect places (the plaza / sea tap card): an automatic short SAMPLE (`sample.tapSec`, 3 s; a work for sale `saleSec`, 5 s) from
 *     the song's best part (its first chorus line, else ~30 % in), faded in and out
 *   - enjoy places (the My-○○ room, the oshi rooms, Showtime): the WHOLE song of the front work, from its start
 * Lab mocks: a cast jacket cover (/planets/cast/<key>/jacket[-n].webp) maps to that cast member's song n (castSongsMore.json: the same
 * jackets the plaza shows, each with its mp3 and timed lyrics). Production: the work's own media (lib/planet/work.ts Media 'audio').
 * The sound follows the app's settings (the talk mute and the music mix). Nothing plays on a planet without `sample` (Jupiter).
 * Lab: ?song=off silences it.
 */
export type SongRef = { url: string; title: string; start: number; lyrics: { t: number; end?: number; text: string; chorus?: boolean }[] };
type Want = { kind: 'sample'; sec: number } | { kind: 'full' };

const COVER = /\/planets\/cast\/([a-z]+)\/jacket(?:-([2-9]))?\.webp(?:\?|$)/;
const cache = new Map<string, Promise<SongRef | null>>();

/** the song behind a lab cover picture (null = not a song cover) */
export function songOfCover(src: string | null | undefined): Promise<SongRef | null> {
  const m = src ? COVER.exec(src) : null;
  if (!m) return Promise.resolve(null);
  const key = `${m[1]}:${m[2] ?? 1}`;
  let p = cache.get(key);
  if (!p) {
    p = import('@/lib/planetTemplate/castWorks')
      .then(({ castSong, castSongId, castWorkId }) => {
        const n = Number(m[2] ?? 1);
        const v = castSong({ id: n > 1 ? castSongId(m[1], n) : castWorkId(m[1], 'mercury') });
        if (!v) return null;
        const chorus = v.lyrics.find((l) => l.chorus);
        return { url: v.url, title: v.title, start: chorus ? chorus.t : -1, lyrics: v.lyrics };
      })
      .catch(() => null);
    cache.set(key, p);
  }
  return p;
}

const stored = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const off = () => typeof window === 'undefined' || new URLSearchParams(window.location.search).get('song') === 'off';
/** the planet plays songs (it has a sample rule) */
export const songsOn = () => !!currentPlanet().sample && !off();

let el: HTMLAudioElement | null = null;
/** who wants to know when a song plays (the plaza ambience lowers itself under it) */
const subs = new Set<(on: boolean) => void>();
let playing = false;
const setPlaying = (on: boolean) => {
  if (on === playing) return;
  playing = on;
  for (const f of subs) f(on);
};
/** subscribe to "a song is playing now"; returns the unsubscribe */
export function onSongPlaying(f: (on: boolean) => void): () => void {
  subs.add(f);
  f(playing);
  return () => void subs.delete(f);
}
let token = 0;
/** the song now loaded and whether it plays whole (lyrics show only for a whole song, in the enjoy places) */
let cur: { song: SongRef; full: boolean } | null = null;
let fade: number | null = null;
let stopAt: number | null = null;
const level = () => Math.min(1, levelsOf(stored(MUTE_KEY), stored(MIX_KEY)).music * sfxGain() * 1.4);

function ramp(to: number, ms: number, then?: () => void) {
  if (!el) return;
  if (fade) window.clearInterval(fade);
  const a = el, from = a.volume, t0 = performance.now();
  fade = window.setInterval(() => {
    const u = Math.min(1, (performance.now() - t0) / ms);
    a.volume = Math.max(0, Math.min(1, from + (to - from) * u));
    if (u >= 1) {
      if (fade) window.clearInterval(fade);
      fade = null;
      then?.();
    }
  }, 40);
}

/** play the song of this cover: a sample (collect) or the whole song (enjoy). A newer call replaces an older one. */
export async function playSong(cover: string | null | undefined, want: Want): Promise<void> {
  if (!songsOn()) return;
  const my = ++token;
  const song = await songOfCover(cover);
  if (my !== token || !song) return;
  const vol = level();
  if (vol <= 0.001) return;
  if (!el) ((el = new Audio()), el.addEventListener('ended', () => setPlaying(false)));
  const a = el;
  if (stopAt) window.clearTimeout(stopAt);
  a.pause();
  cur = { song, full: want.kind === 'full' };
  a.src = song.url;
  a.preload = 'auto';
  a.volume = 0;
  const seek = () => {
    if (want.kind === 'sample') a.currentTime = song.start >= 0 ? song.start : (Number.isFinite(a.duration) ? a.duration * 0.3 : 20);
  };
  if (want.kind === 'sample') {
    if (a.readyState >= 1) seek();
    else a.addEventListener('loadedmetadata', seek, { once: true });
  }
  try {
    await a.play();
  } catch {
    return; // no user gesture yet: stay silent
  }
  if (my !== token) return;
  setPlaying(true);
  ramp(vol, 350);
  if (want.kind === 'sample') stopAt = window.setTimeout(() => my === token && stopSong(500), Math.max(600, want.sec * 1000 - 500));
}

/** fade out and stop (leaving the card / room, a swipe, a keep) */
export function stopSong(ms = 300): void {
  token++;
  if (stopAt) window.clearTimeout(stopAt);
  stopAt = null;
  if (!el || el.paused) return void setPlaying(false);
  const a = el;
  ramp(0, ms, () => (a.pause(), setPlaying(false)));
}

/** the lyric line being sung now in a WHOLE song (the rooms), '' between lines, null when no whole song plays */
export function songLine(): string | null {
  if (!el || !cur || !cur.full || el.paused || !playing) return null;
  const t = el.currentTime, L = cur.song.lyrics;
  for (let i = L.length - 1; i >= 0; i--) {
    if (t >= L[i].t) return t < (L[i].end ?? (L[i + 1]?.t ?? L[i].t + 6)) ? L[i].text : '';
  }
  return '';
}
