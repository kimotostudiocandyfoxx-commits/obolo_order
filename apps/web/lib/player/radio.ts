"use client";

import type { PlanetSongView } from "@obolo/shared";
import { useSyncExternalStore } from "react";
import { trackMedia } from "@/lib/planetTemplate/sfx";
import { nextIndex, prevGoesBack, prevIndex, type QueueSong } from "./mercury";

/**
 * Mercury's song player (client 2026-12-04): one song playing at a time for the whole Mercury home, kept outside the
 * player screen so it goes on under the home's mini-bar when the player is closed; leaving Mercury stops it (stop()).
 * The queue (lib/player/mercury.ts songQueue) plays on by itself: a song that ends brings the next.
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
};
let state: RadioState = EMPTY;
const subs = new Set<() => void>();
let audio: HTMLAudioElement | null = null;
let load: Load | null = null;
/** the home's way to open a maker's profile (a tap on the DJ or the name, client 2026-12-04) */
let profile: ((personId: string) => void) | null = null;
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

async function playAt(i: number) {
  const n = state.queue.length;
  if (!n) return;
  const k = ((i % n) + n) % n;
  const my = ++token;
  const a = el();
  a.pause();
  set({ i: k, song: null, sec: 0, duration: null, playing: false });
  const song = await songOf(state.queue[k]);
  if (my !== token) return;
  // the one after it, ready
  void songOf(state.queue[nextIndex(k, n)]);
  set({ song });
  const url = song?.url || state.queue[k].work.url;
  if (!url) return radio.next();
  a.src = url;
  a.currentTime = 0;
  a.play().catch(() => my === token && set({ blocked: true }));
}

export const radio = {
  /** play `queue` from its first song, the full player showing (the tap that opened it lets the sound play) */
  start(queue: QueueSong[], loader: Load, openProfile?: (personId: string) => void) {
    load = loader;
    profile = openProfile ?? null;
    set({ queue, open: true });
    void playAt(0);
  },
  next: () => void playAt(nextIndex(state.i, state.queue.length)),
  /** a ship next to the middle one tapped: that song */
  goTo: (i: number) => void playAt(i),
  /** the maker's profile: the player closes (the song goes on under the mini-bar) and the profile opens */
  profile(personId: string) {
    if (!profile) return;
    set({ open: false });
    profile(personId);
  },
  canOpenProfile: () => !!profile,
  prev() {
    if (!prevGoesBack(state.sec)) return radio.seek(0);
    void playAt(prevIndex(state.i, state.queue.length));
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
