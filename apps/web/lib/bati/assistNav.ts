'use client';

import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { AssistPersonIn, AssistPlanet, BatiAct, HomePlanet } from '@obolo/shared';

/**
 * The planets' {bati} button (client 2026-12-07, phase 1): how an act reaches the screen. The home that is open
 * listens for its planet (useBatiNav); an act for another planet waits here while the route changes and the new home
 * takes it when it opens (within NAV_WAIT_MS). Every move Bati makes is remembered, so 「戻って」 can go back.
 */

/**
 * client 2026-12-07 (fix): `my` = your own マイ〇〇 place; `place` = someone's place (「〇〇の図書館」: their Place on the
 * five place planets, their theater / island / マイレコード elsewhere); `profile` = their profile. A person Bati found
 * beyond this screen comes with their name (the home loads them).
 */
export type NavCmd = { kind: 'home' } | { kind: 'sky' } | { kind: 'my' } | { kind: 'place'; personId: string; name: string } | { kind: 'profile'; personId: string; name?: string } | { kind: 'close' } | { kind: 'watch' } | { kind: 'play' } | { kind: 'tour' };

const NAV_WAIT_MS = 15_000;
const listeners = new Map<string, (c: NavCmd) => void>();
let pending: { planet: AssistPlanet; cmd: NavCmd; at: number } | null = null;

/** run a command on a planet's home: now when it is open, else when it opens */
export function sendNav(planet: AssistPlanet, cmd: NavCmd): boolean {
  const l = listeners.get(planet);
  if (l) {
    l(cmd);
    return true;
  }
  pending = { planet, cmd, at: Date.now() };
  return false;
}

/** the open home listens for Bati's commands (and takes one that was waiting for it) */
export function useBatiNav(planet: HomePlanet, handler: (c: NavCmd) => void, ready = true) {
  const h = useRef(handler);
  h.current = handler;
  useEffect(() => {
    if (!ready) return;
    const f = (c: NavCmd) => h.current(c);
    listeners.set(planet, f);
    if (pending && pending.planet === planet && Date.now() - pending.at < NAV_WAIT_MS) {
      const c = pending.cmd;
      pending = null;
      // after the home's first frame (its people are placed, the profile can open over them)
      setTimeout(() => f(c), 60);
    }
    return () => {
      if (listeners.get(planet) === f) listeners.delete(planet);
    };
  }, [planet, ready]);
}

/** the command a go act becomes on its planet */
export function cmdOfGo(act: Extract<BatiAct, { kind: 'go' }>): NavCmd {
  if (act.place === 'sky') return { kind: 'sky' };
  if (act.place === 'my') return { kind: 'my' };
  if (act.place === 'watch') return { kind: 'watch' };
  if (act.place === 'play') return { kind: 'play' };
  if (act.place === 'person' && act.person) return { kind: 'place', personId: act.person.id, name: act.person.name };
  return { kind: 'home' };
}

// --- where Bati has taken the member (「戻って」) --------------------------------------------------------------------

export type Spot = { planet: AssistPlanet; cmd: NavCmd };
const backStack: Spot[] = [];
export function pushBack(s: Spot) {
  backStack.push(s);
  if (backStack.length > 12) backStack.shift();
}
export function popBack(): Spot | null {
  return backStack.pop() ?? null;
}

// --- what the screen shows now (what 「この人」「さっきの人」 mean, the names Bati can find) ---------------------------

export interface AssistScreen {
  planet: AssistPlanet | null;
  /** the open profile / place / work's maker */
  viewing: string | null;
  /** what the open screen is in: the spot to come back to */
  spot: NavCmd;
  people: AssistPersonIn[];
  nowPlaying: { title: string; maker: string } | null;
}
let screen: AssistScreen = { planet: null, viewing: null, spot: { kind: 'home' }, people: [], nowPlaying: null };
let recent: string | null = null;
export function setAssistScreen(s: AssistScreen) {
  if (screen.viewing && s.viewing !== screen.viewing) recent = screen.viewing;
  screen = s;
}
export function assistScreen(): AssistScreen & { recent: string | null } {
  return { ...screen, recent };
}

// --- fullscreen views hide the button (a tap shows it again) -----------------------------------------------------

let fsHolds = 0;
const fsSubs = new Set<() => void>();
/** a fullscreen layer is up (stage/fullscreen useFullscreen): returns the release */
export function holdFullscreen(): () => void {
  fsHolds++;
  fsSubs.forEach((f) => f());
  let done = false;
  return () => {
    if (done) return;
    done = true;
    fsHolds = Math.max(0, fsHolds - 1);
    fsSubs.forEach((f) => f());
  };
}
export function useAnyFullscreen(): boolean {
  return useSyncExternalStore(
    (f) => (fsSubs.add(f), () => void fsSubs.delete(f)),
    () => fsHolds > 0,
    () => false,
  );
}
