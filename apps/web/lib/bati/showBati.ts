'use client';

import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { AssistShowIn, HomePlanet, ShowCmd, ShowDo, ShowMood, TimeOfDay } from '@obolo/shared';
import { duckShow, setShowLevel } from '@/lib/player/showBus';
import { holdMedia } from '@/lib/player/mediaPool';

/**
 * Client 2026-12-08 (バティは常に右下に): the shows, rides and the sky tell Bati where the member is and what can be done
 * there. A show registers while it is open (`useShowBati`); the planets' {bati} button then stands over the show (its
 * own layer above it), offers the chips that fit, and runs what was asked through the show's own handlers. While the
 * member talks to Bati the show waits: `holdShow` ducks the show's sound (lib/player/showBus), pauses its media, and the
 * shows' frame loops read `isShowHeld()` (their clock does not run). The look (mood, time of day) is kept here for the
 * visit; the overlay that draws it is ShowLookLayer.
 */

export type ShowKind = AssistShowIn['kind'];

export interface ShowNow {
  title: string;
  maker: string;
  makerId?: string | null;
}

export interface ShowReg {
  /**
   * one show's registrations share a group: the show itself (close, the beat) and the mode playing in it (what is on
   * screen, next / open …) — read together, the mode's over the show's
   */
  group?: string;
  planet: HomePlanet;
  /** the mode's id (dial / surf / race …) */
  mode: string;
  /** its name as the member sees it */
  label: string;
  kind: ShowKind;
  /** the sky's place word (図書館 / シアター街 …) */
  place?: string;
  /** what is on screen now (the work and its maker) */
  now?: ShowNow | null;
  next?: () => void;
  prev?: () => void;
  /** open the work on screen (full) */
  open?: () => void;
  /** the beat changes to this mood (the shows whose beat can change mid-way) */
  beat?: (mood: ShowMood) => void;
  /** the sky: find places by a word */
  find?: (q: string) => void;
  /** the sky: a few words to offer as chips (its places' genres) */
  suggest?: string[];
  /** the sky: おまかせ (its 〔旅〕) */
  travel?: () => void;
  /** leave the show (before Bati takes the member somewhere else) */
  close?: () => void;
  /** how high Bati stands from the bottom (px above the safe area) to stay clear of the show's controls */
  batiLift?: number | string;
}

type Sub = () => void;
const subs = new Set<Sub>();
const emit = () => subs.forEach((f) => f());
const subscribe = (f: Sub) => (subs.add(f), () => void subs.delete(f));

let stack: { id: number; ref: { current: ShowReg } }[] = [];
let seq = 0;
let version = 0;
let held = false;
let releaseMedia: (() => void) | null = null;
let mood: ShowMood | null = null;
let time: TimeOfDay | null = null;

/** the open show (the last one registered, with the rest of its group under it), its handlers as they are now */
export function currentShow(): ShowReg | null {
  const live = stack.filter((s) => s.ref.current);
  if (!live.length) return null;
  const top = live[live.length - 1].ref.current;
  if (!top.group) return top;
  const out: Record<string, unknown> = {};
  for (const s of live) {
    const r = s.ref.current;
    if (r.group !== top.group) continue;
    // a getter (what is on screen now) is read here, at the moment Bati uses it
    for (const k of Object.keys(r) as (keyof ShowReg)[]) {
      const v = r[k];
      if (v !== undefined) out[k] = v;
    }
  }
  return out as unknown as ShowReg;
}

/** what the open show has (the request's here.show) */
export function canOf(r: ShowReg): ShowDo[] {
  const can: ShowDo[] = ['mood', 'time', 'volume'];
  if (r.next) can.push('next');
  if (r.prev) can.push('prev');
  if (r.open && r.now) can.push('open');
  if (r.now?.makerId && r.kind !== 'sky') can.push('maker');
  if (r.find) can.push('find');
  return can;
}

export function showIn(r: ShowReg | null): AssistShowIn | null {
  return r ? { kind: r.kind, label: r.label.slice(0, 40), can: canOf(r), ...(r.place ? { place: r.place } : {}) } : null;
}

export function registerShow(ref: { current: ShowReg }): () => void {
  const id = ++seq;
  stack = [...stack, { id, ref }];
  version++;
  emit();
  return () => {
    stack = stack.filter((s) => s.id !== id);
    version++;
    // the show is gone: nothing waits on Bati any more
    if (!stack.length && held) holdShow(false);
    emit();
  };
}

/** a show / ride / the sky registers itself while open; `reg` is read fresh on every use */
export function useShowBati(reg: ShowReg | null) {
  const ref = useRef<ShowReg | null>(reg);
  // a show going away keeps its last handlers until its effect lets go (a render in between must not read null)
  if (reg) ref.current = reg;
  const on = !!reg;
  useEffect(() => {
    if (!on) return;
    return registerShow(ref as { current: ShowReg });
  }, [on]);
  // the chips follow what is on screen
  const key = reg ? `${reg.mode}|${reg.now?.title ?? ''}|${reg.now?.maker ?? ''}` : '';
  useEffect(() => {
    if (!on) return;
    version++;
    emit();
  }, [key, on]);
}

/** is a show open (the button stands over it) — and the change counter, so the chips follow it */
export function useShowOpen(): ShowReg | null {
  useSyncExternalStore(subscribe, () => version, () => 0);
  return currentShow();
}

// --- the hold: the show waits while the member talks to Bati --------------------------------------------------

export function isShowHeld(): boolean {
  return held;
}

export function holdShow(on: boolean) {
  if (held === on) return;
  held = on;
  duckShow(on);
  if (on) releaseMedia = holdMedia();
  else {
    releaseMedia?.();
    releaseMedia = null;
  }
  emit();
}

export function useShowHeld(): boolean {
  return useSyncExternalStore(subscribe, () => held, () => false);
}

// --- the look: the mood and the time of day (kept for the visit) --------------------------------------------------

export function showLook(): { mood: ShowMood | null; time: TimeOfDay | null } {
  return { mood, time };
}

let lookSnap: { mood: ShowMood | null; time: TimeOfDay | null } = { mood, time };
export function useShowLook(): { mood: ShowMood | null; time: TimeOfDay | null } {
  return useSyncExternalStore(
    subscribe,
    () => (lookSnap.mood === mood && lookSnap.time === time ? lookSnap : (lookSnap = { mood, time })),
    () => lookSnap,
  );
}

export function setShowMood(m: ShowMood | null) {
  mood = m;
  emit();
}
export function setShowTime(t: TimeOfDay | null) {
  time = t;
  emit();
}

/**
 * the real time of day (for step 4: the homes follow it; the shows keep their own best time with the sky nudged)
 * 朝 5–10 時 · 昼 10–16 時 · 夕 16–19 時 · 夜 19–5 時
 */
export function realTimeOfDay(d: Date = new Date()): TimeOfDay {
  const h = d.getHours();
  if (h >= 5 && h < 10) return 'morning';
  if (h >= 10 && h < 16) return 'day';
  if (h >= 16 && h < 19) return 'evening';
  return 'night';
}

/**
 * run a show command on the open show. Returns false when it cannot (no show, or the show lacks it). The look and the
 * sound are Bati's own; the rest goes to the show's handlers. `maker` is the button's (it needs the navigation).
 */
export function runShowCmd(cmd: ShowCmd): boolean {
  const r = currentShow();
  if (!r) return false;
  switch (cmd.do) {
    case 'mood':
      setShowMood(cmd.mood);
      r.beat?.(cmd.mood);
      return true;
    case 'time':
      setShowTime(cmd.time);
      return true;
    case 'volume':
      setShowLevel(cmd.level);
      return true;
    case 'next':
      if (!r.next) return false;
      r.next();
      return true;
    case 'prev':
      if (!r.prev) return false;
      r.prev();
      return true;
    case 'open':
      if (!r.open) return false;
      r.open();
      return true;
    case 'find':
      if (!r.find) return false;
      r.find(cmd.query);
      return true;
    case 'maker':
      return false;
  }
}

/**
 * the chips under Bati inside a show: no typing needed, and run right here (no request, no model) — each is the same
 * command the words would become (showRuleAct). The sky offers its own words (`suggest`) and おまかせ (its 〔旅〕).
 */
export type ShowChip = { label: string; cmd: ShowCmd } | { label: string; travel: true };

export function showChips(r: ShowReg, look = showLook()): ShowChip[] {
  const can = canOf(r);
  const out: ShowChip[] = [];
  if (r.kind === 'sky') {
    for (const w of (r.suggest ?? []).slice(0, 3)) out.push({ label: w, cmd: { do: 'find', query: w } });
    if (r.travel) out.push({ label: 'おまかせ', travel: true });
    out.push(look.time === 'night' ? { label: '明るくして', cmd: { do: 'time', time: 'day' } } : { label: '夜にして', cmd: { do: 'time', time: 'night' } });
    return out.slice(0, 6);
  }
  if (look.mood !== 'up') out.push({ label: 'アゲて', cmd: { do: 'mood', mood: 'up' } });
  if (look.mood !== 'chill') out.push({ label: 'チルにして', cmd: { do: 'mood', mood: 'chill' } });
  out.push(look.time === 'night' ? { label: '明るくして', cmd: { do: 'time', time: 'day' } } : { label: '夜にして', cmd: { do: 'time', time: 'night' } });
  if (can.includes('next')) out.push({ label: '次の人', cmd: { do: 'next' } });
  if (can.includes('open')) out.push({ label: 'この作品をもっと', cmd: { do: 'open' } });
  if (can.includes('maker')) out.push({ label: 'この人のほかの作品', cmd: { do: 'maker' } });
  out.push({ label: '音小さく', cmd: { do: 'volume', level: 'small' } });
  return out.slice(0, 7);
}
