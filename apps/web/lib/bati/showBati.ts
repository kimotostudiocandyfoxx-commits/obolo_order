'use client';

import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { AssistPlanet, AssistShowIn, BatiChoice, BgmMood, ChatReaction, ChatWorkKind, ShowCmd, ShowDo, ShowMood, TimeOfDay } from '@obolo/shared';
import { fxApplyEverywhere } from '@/lib/talk/chatFx';
import { chatBgmNow } from '@/lib/talk/chatBgm';
import { isTalkMuted, isTalkPlaying, setTalkMuted } from '@/lib/talk/talkSound';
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
  /** where it is (a ダチ / group talk: 'moon') */
  planet: AssistPlanet;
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
  /**
   * client 2026-12-10 (キーボードとバティ): a talk's dock — {bati} is drawn into this element (beside the small keyboard,
   * components/dachi/ChatDock) instead of standing over the screen; `null` = the dock is not shown now (the mic is
   * listening, the take's buttons, the keyboard open): {bati} waits hidden
   */
  dock?: HTMLElement | null;
  /**
   * a ダチ / group talk (kind 'chat', client 2026-12-08: バティにたのむ): the talk keeps no buttons of its own — its
   * dials (ギャグ / 演出), its sound and these go through {bati}
   */
  chat?: {
    group?: boolean;
    /** the person (or the group): their profile, with ブロック / 通報 under its 〔…〕 */
    profile?: () => void;
    /** open Bluena to hand a work over */
    bluena?: () => void;
    members?: () => void;
    invite?: () => void;
    /** client 2026-12-09: the talk's settings sheet — your mini voice (animal, pitch) and the dials */
    voice?: () => void;
    /** the talk's own dials now (the chips offer the other way) */
    fx?: () => { gag: 'strong' | 'normal' | 'calm'; show: 'strong' | 'normal' | 'calm' };
    // client 2026-12-10 (バティはチャットでも: 「あの曲送っといて」「今言ったの英語にして送って」「BGM流して」…)
    /** the talk's last lines (yours / the other's): what 「今言ったの」「これどういう意味？」 mean */
    said?: () => { mine?: string; theirs?: string };
    /** send words as your line (only after 「送る」 was tapped) */
    send?: (text: string) => void;
    react?: (r: ChatReaction) => void;
    /** your works of a kind / title to pick from (the Bluena picker, narrowed) */
    works?: (q: { work?: ChatWorkKind; query?: string }) => void;
    bgm?: (on: boolean, o: { mood?: BgmMood; query?: string; recent?: boolean }) => void;
    keyboard?: () => void;
    /** open your talk with that ダチ */
    openChat?: (p: { id: string; name: string }) => boolean;
  };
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
  if (r.kind === 'chat') {
    const can: ShowDo[] = ['volume', 'gag', 'drama'];
    if (r.chat?.profile) can.push('profile');
    if (r.chat?.bluena) can.push('bluena');
    if (r.chat?.members) can.push('members');
    if (r.chat?.invite) can.push('invite');
    if (r.chat?.voice) can.push('voice');
    can.push('settings', 'cancel');
    if (r.chat?.send) can.push('say', 'translate');
    else can.push('translate');
    if (r.chat?.works) can.push('send_work');
    if (r.chat?.react) can.push('react');
    if (r.chat?.bgm) can.push('bgm');
    if (r.chat?.keyboard) can.push('keyboard');
    if (r.chat?.openChat) can.push('open_chat');
    return can;
  }
  const can: ShowDo[] = ['mood', 'time', 'volume'];
  if (r.next) can.push('next');
  if (r.prev) can.push('prev');
  if (r.open && r.now) can.push('open');
  if (r.now?.makerId && r.kind !== 'sky') can.push('maker');
  if (r.find) can.push('find');
  return can;
}

export function showIn(r: ShowReg | null): AssistShowIn | null {
  if (!r) return null;
  const said = r.kind === 'chat' ? r.chat?.said?.() : undefined;
  const cut = (s?: string) => (s?.trim() ? s.trim().slice(0, 300) : undefined);
  return {
    kind: r.kind,
    label: r.label.slice(0, 40),
    can: canOf(r),
    ...(r.place ? { place: r.place } : {}),
    ...(said && (cut(said.mine) || cut(said.theirs)) ? { said: { ...(cut(said.mine) ? { mine: cut(said.mine) } : {}), ...(cut(said.theirs) ? { theirs: cut(said.theirs) } : {}) } } : {}),
  };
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

/** a dock element's own number (a new element — the composer drawn again — moves {bati} into it) */
const dockIds = new WeakMap<HTMLElement, number>();
let dockSeq = 0;
function dockKey(el: HTMLElement | null): string {
  if (!el) return 'none';
  let n = dockIds.get(el);
  if (!n) dockIds.set(el, (n = ++dockSeq));
  return `d${n}`;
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
  const key = reg ? `${reg.mode}|${reg.now?.title ?? ''}|${reg.now?.maker ?? ''}|${reg.dock === undefined ? '' : dockKey(reg.dock)}` : '';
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

// --- a show's own word back through Bati (client 2026-12-10) -----------------------------------------------------

/** what a show found out after Bati answered (「『夏の夜』は見つからなかった」), with buttons */
export type ShowSay = { say: string; choices: BatiChoice[]; heard?: string };
const sayers = new Set<(s: ShowSay) => void>();
/** the show tells Bati to say this (the button shows it as its answer) */
export function batiSays(s: ShowSay) {
  sayers.forEach((f) => f(s));
}
export function onBatiSays(f: (s: ShowSay) => void): () => void {
  sayers.add(f);
  return () => void sayers.delete(f);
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
  if (r.kind === 'chat') return runChatCmd(r, cmd);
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
    case 'gag':
    case 'drama':
    case 'profile':
    case 'bluena':
    case 'members':
    case 'invite':
    case 'voice':
    case 'say':
    case 'translate':
    case 'send_work':
    case 'react':
    case 'bgm':
    case 'keyboard':
    case 'open_chat':
      return false;
    case 'cancel':
      return true;
    case 'settings':
      if (typeof window !== 'undefined') window.location.assign('/settings');
      return true;
  }
}

/** a ダチ / group talk's commands: the dials (everywhere, as when asked in {bati}'s chat), the talk's sound, its sheets */
function runChatCmd(r: ShowReg, cmd: ShowCmd): boolean {
  const c = r.chat ?? {};
  switch (cmd.do) {
    case 'volume':
      setTalkMuted(cmd.level === 'off');
      return true;
    case 'gag':
      fxApplyEverywhere({ gag: cmd.level });
      return true;
    case 'drama':
      fxApplyEverywhere({ show: cmd.level });
      return true;
    case 'profile':
      return c.profile ? (c.profile(), true) : false;
    case 'bluena':
      return c.bluena ? (c.bluena(), true) : false;
    case 'members':
      return c.members ? (c.members(), true) : false;
    case 'invite':
      return c.invite ? (c.invite(), true) : false;
    case 'voice':
      return c.voice ? (c.voice(), true) : false;
    case 'settings':
      if (typeof window !== 'undefined') window.location.assign('/settings');
      return true;
    // client 2026-12-10: words go only once 「送る」 was tapped (the server asks first)
    case 'say':
      return cmd.ok && c.send ? (c.send(cmd.text), true) : false;
    // a translation only shown: Bati's bubble says it (one to send comes back as 「送る」)
    case 'translate':
      return !!cmd.out;
    case 'send_work':
      return c.works ? (c.works({ ...(cmd.work ? { work: cmd.work } : {}), ...(cmd.query ? { query: cmd.query } : {}) }), true) : false;
    case 'react':
      return c.react ? (c.react(cmd.reaction), true) : false;
    case 'bgm':
      return c.bgm ? (c.bgm(cmd.on, { mood: cmd.mood, query: cmd.query, recent: cmd.recent }), true) : false;
    case 'keyboard':
      return c.keyboard ? (c.keyboard(), true) : false;
    case 'open_chat':
      return c.openChat ? c.openChat(cmd.person) : false;
    case 'cancel':
      return true;
    default:
      return false;
  }
}

/**
 * the chips under {bati} in a ダチ / group talk: guessed for the moment — the sound first while a voice is playing
 * (or when muted, to bring it back), then the dials the other way from where they are, then the sheets
 */
export function chatChips(r: ShowReg): ShowChip[] {
  const c = r.chat ?? {};
  const out: ShowChip[] = [];
  const muted = isTalkMuted();
  if (muted) out.push({ label: '音を出す', cmd: { do: 'volume', level: 'mid' } });
  else if (isTalkPlaying()) out.push({ label: '音を消す', cmd: { do: 'volume', level: 'off' } });
  const fx = c.fx?.() ?? { gag: 'normal', show: 'normal' };
  if (c.bluena) out.push({ label: 'ブルーナから送る', cmd: { do: 'bluena' } });
  out.push(fx.show === 'calm' ? { label: '演出つよめ', cmd: { do: 'drama', level: 'strong' } } : { label: '演出ひかえめ', cmd: { do: 'drama', level: 'calm' } });
  out.push(fx.gag === 'strong' ? { label: 'ギャグひかえめ', cmd: { do: 'gag', level: 'calm' } } : { label: 'ギャグつよめ', cmd: { do: 'gag', level: 'strong' } });
  if (c.group) {
    if (c.members) out.push({ label: 'メンバーを見る', cmd: { do: 'members' } });
    if (c.invite) out.push({ label: '招待する', cmd: { do: 'invite' } });
  } else if (c.profile) out.push({ label: 'この人のプロフィール', cmd: { do: 'profile' } });
  // client 2026-12-10: the talk's BGM (on this phone)
  if (c.bgm) out.push(chatBgmNow() ? { label: 'BGMを止める', cmd: { do: 'bgm', on: false } } : { label: 'BGMを流す', cmd: { do: 'bgm', on: true, mood: 'chill' } });
  if (c.voice) out.push({ label: 'ミニ声をえらぶ', cmd: { do: 'voice' } });
  if (!muted && !isTalkPlaying()) out.push({ label: '音を消す', cmd: { do: 'volume', level: 'off' } });
  return out.slice(0, 7);
}

/**
 * the chips under Bati inside a show: no typing needed, and run right here (no request, no model) — each is the same
 * command the words would become (showRuleAct). The sky offers its own words (`suggest`) and おまかせ (its 〔旅〕).
 */
export type ShowChip = { label: string; cmd: ShowCmd } | { label: string; travel: true };

export function showChips(r: ShowReg, look = showLook()): ShowChip[] {
  if (r.kind === 'chat') return chatChips(r);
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
