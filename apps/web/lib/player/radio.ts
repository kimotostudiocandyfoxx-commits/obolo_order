"use client";

import type { PlanetSongView } from "@obolo/shared";
import { useSyncExternalStore } from "react";
import { trackMedia } from "@/lib/planetTemplate/sfx";
import { pickNext, prevGoesBack, type QueueSong } from "./mercury";

/**
 * Mercury's song player (client 2026-12-04): one song playing at a time for the whole Mercury home, kept outside the
 * player screen so it goes on under the home's mini-bar when the player is closed; leaving Mercury stops it (stop()).
 * Client 2026-12-05 (production R48): the queue is what has been played, plus the next song picked ahead (so its ship
 * already peeks at the side): ⏭ / a swipe / a song ending go to a random song of ANOTHER person on the home (pickNext,
 * from the pool songQueue gives), ⏮ goes back through what was played.
 */
export interface RadioState {
  queue: QueueSong[];
  i: number;
  /** the song view of the one playing (its sound, jacket, title, timed lyrics), once loaded */
  song: PlanetSongView | null;
  playing: boolean;
  /** the browser held the sound back (it waits for a tap) */
  blocked: boolean;
  sec: number;
  duration: number | null;
  /** the full player is showing (else the mini-bar, when something is queued) */
  open: boolean;
  /** every song the next one may be picked from (the songs on the home) */
  pool: QueueSong[];
}

type Load = (w: QueueSong["work"]) => Promise<PlanetSongView | null>;

const EMPTY: RadioState = {
  queue: [],
  i: 0,
  song: null,
  playing: false,
  blocked: false,
  sec: 0,
  duration: null,
  open: false,
  pool: [],
};
let state: RadioState = EMPTY;
const subs = new Set<() => void>();
let audio: HTMLAudioElement | null = null;
let load: Load | null = null;
/** the home's way to open a maker's profile (a tap on the DJ or the name, client 2026-12-04) */
let profile: ((personId: string) => void) | null = null;
/**
 * client 2026-12-06 (水星の島への行き方): where the island page was opened from — 'player' (〔〇〇の島へ行く〕 / the DJ
 * tapped in the ship player: its ← reads 〔← 船にもどる〕 and brings the player back with the song going on) or null
 * (the home's name tag: 〔← 水星の海へ〕)
 */
let islandFrom: "player" | null = null;
let token = 0;
const cache = new Map<string, Promise<PlanetSongView | null>>();

function set(p: Partial<RadioState>) {
  state = { ...state, ...p };
  subs.forEach((f) => f());
}
const songOf = (s: QueueSong) => {
  let p = cache.get(s.work.id);
  if (!p) {
    p = (load ? load(s.work) : Promise.resolve(null)).catch(() => null);
    cache.set(s.work.id, p);
  }
  return p;
};

function el(): HTMLAudioElement {
  if (audio) return audio;
  const a = trackMedia(new Audio());
  a.preload = "auto";
  a.addEventListener("timeupdate", () => set({ sec: a.currentTime }));
  a.addEventListener("durationchange", () =>
    set({ duration: Number.isFinite(a.duration) ? a.duration : null }),
  );
  a.addEventListener("play", () => set({ playing: true, blocked: false }));
  a.addEventListener("pause", () => set({ playing: false }));
  // a song that ends brings the next one by itself
  a.addEventListener("ended", () => radio.next());
  audio = a;
  return a;
}

/** the song after `i` picked ahead (once), so the next ship is already there */
function ensureAhead(i: number) {
  if (i < state.queue.length - 1 || !state.pool.length) return;
  const pick = pickNext(state.pool, state.queue[i], state.queue);
  if (pick) set({ queue: [...state.queue, pick] });
}

async function playAt(i: number) {
  if (!state.queue.length) return;
  const k = Math.max(0, Math.min(state.queue.length - 1, i));
  ensureAhead(k);
  const n = state.queue.length;
  const my = ++token;
  const a = el();
  a.pause();
  set({ i: k, song: null, sec: 0, duration: null, playing: false });
  const song = await songOf(state.queue[k]);
  if (my !== token) return;
  // the one after it, ready
  if (k + 1 < n) void songOf(state.queue[k + 1]);
  set({ song });
  const url = song?.url || state.queue[k].work.url;
  if (!url) return radio.next();
  a.src = url;
  a.currentTime = 0;
  a.play().catch(() => my === token && set({ blocked: true }));
}

export const radio = {
  /** play `queue` from its first song, the full player showing (the tap that opened it lets the sound play) */
  start(queue: QueueSong[], loader: Load, openProfile?: (personId: string) => void, pool?: QueueSong[]) {
    load = loader;
    profile = openProfile ?? null;
    // the first song, then random songs of the other people (the rest of `queue`, or `pool`, is what they are picked from)
    set({ queue: queue.slice(0, 1), pool: pool ?? queue, open: true });
    void playAt(0);
  },
  /** the song that ⏭ will play (picked ahead), or null */
  upcoming: (): QueueSong | null => state.queue[state.i + 1] ?? null,
  next() {
    if (state.i + 1 < state.queue.length) return void playAt(state.i + 1);
    // nothing else to play: the same song again
    void playAt(state.i).then(() => undefined);
  },
  /** a ship next to the middle one tapped: that song */
  goTo: (i: number) => void playAt(i),
  /** the maker's profile: the player closes (the song goes on under the mini-bar) and the profile opens */
  profile(personId: string) {
    if (!profile) return;
    islandFrom = "player";
    set({ open: false });
    profile(personId);
  },
  /** where the island page came from (see islandFrom) */
  islandFrom: (): "player" | null => islandFrom,
  setIslandFrom: (v: "player" | null) => void (islandFrom = v),
  canOpenProfile: () => !!profile,
  prev() {
    if (!prevGoesBack(state.sec)) return radio.seek(0);
    if (state.i === 0) return radio.seek(0);
    void playAt(state.i - 1);
  },
  toggle() {
    const a = el();
    if (a.paused) a.play().catch(() => set({ blocked: true }));
    else a.pause();
  },
  replay: () => radio.seek(0),
  seek(sec: number) {
    const a = el();
    a.currentTime = Math.max(0, sec);
    set({ sec: a.currentTime });
    if (a.paused) a.play().catch(() => set({ blocked: true }));
  },
  /** the full player closed: the song goes on under the mini-bar */
  hide: () => set({ open: false }),
  show: () => state.queue.length && set({ open: true }),
  /** leaving Mercury: silence and nothing queued */
  stop() {
    token++;
    if (audio) {
      audio.pause();
      audio.src = "";
    }
    set(EMPTY);
  },
};

export function useRadio(): RadioState {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => state,
    () => EMPTY,
  );
}
