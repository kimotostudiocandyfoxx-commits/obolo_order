import { BATI_VOICE_ID } from './voice';
import { babbleProfileFor, createBabblePlayer, type BabblePlayer, type BabbleProfile, type BabbleOptions } from './babble';

/**
 * The chat side of the babble voice: ONE shared player for the whole app (so the unlock from any first tap counts everywhere), the saved on/off + volume
 * setting (default ON, low), and a small controller that plays a friend's line aligned to its reveal. Rules (owner 12/21):
 *   - nothing plays before the audio is unlocked by a user gesture (iOS);
 *   - never together with the real read-aloud (speechSynthesis): while read-aloud is on, babble is off;
 *   - a new line stops the previous one; skip / close / background stop it at once;
 *   - tiny effect sounds are OFF (not wired here).
 * Pure parts (settings, gating) are tested with a mock player.
 */

const KEY_ON = 'obolo.babble.on';
const KEY_VOL = 'obolo.babble.vol';
/** the master curve is volume squared, so 0.35 was only about 0.12 of full: too quiet on an iPad speaker. 0.55 is about 0.30: soft but clearly audible. */
export const BABBLE_VOLUME_DEFAULT = 0.55;
const store = () => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };
/** default ON (only an explicit "0" turns it off) */
export function readBabbleOn(): boolean { try { return store()?.getItem(KEY_ON) !== '0'; } catch { return true; } }
export function saveBabbleOn(on: boolean): void { try { store()?.setItem(KEY_ON, on ? '1' : '0'); } catch { /* private mode */ } }
export function readBabbleVolume(): number { try { const v = Number(store()?.getItem(KEY_VOL)); return Number.isFinite(v) && store()?.getItem(KEY_VOL) != null ? Math.min(1, Math.max(0, v)) : BABBLE_VOLUME_DEFAULT; } catch { return BABBLE_VOLUME_DEFAULT; } }

export type PlayerLike = Pick<BabblePlayer, 'unlock' | 'setVolume' | 'stopAll'> & { play: (text: string, profile: BabbleProfile, opts?: BabbleOptions & { delay?: number }) => { stop: () => void } };

export type BabbleVoice = {
  /** call from a user gesture */
  unlock: () => void;
  /** a friend's / Bati's line starts to appear: babble for `seconds` (the line's reveal time) */
  say: (id: string, text: string, seconds: number) => void;
  /** stop now (skip, close, new message of yours, page hidden) */
  cancel: () => void;
  setEnabled: (on: boolean) => void;
  /** the real read-aloud is on: babble goes quiet */
  setReadAloud: (on: boolean) => void;
  dispose: () => void;
  readonly unlocked: boolean;
};

export function createBabbleVoice(o: {
  player: PlayerLike; enabled: boolean; readAloud?: boolean;
  /** the audio was already unlocked elsewhere (the app-wide first tap) */ isUnlocked?: () => boolean;
  /** an unlock that is under way right now (a tap a moment ago): a line that starts meanwhile waits for it */ pending?: () => Promise<boolean> | null;
}): BabbleVoice {
  let enabled = o.enabled; let readAloud = !!o.readAloud; let unlocked = false; let cur: { stop: () => void } | null = null; let token = 0;
  const ready = () => unlocked || !!o.isUnlocked?.();
  const stopCur = () => { token++; try { cur?.stop(); } catch { /* ignore */ } cur = null; };
  const self: BabbleVoice = {
    get unlocked() { return ready(); },
    unlock() { void o.player.unlock().then((ok) => { if (ok) unlocked = true; }).catch(() => {}); },
    say(id, text, seconds) {
      stopCur();
      if (!enabled || readAloud || !text.trim()) return;
      const go = () => { if (!enabled || readAloud) return; cur = o.player.play(text, babbleProfileFor(id), { duration: Math.max(0.2, seconds) }); };
      if (ready()) { go(); return; }
      const wait = o.pending?.(); // a tap just now: start as soon as the audio is running (only if nothing newer has started)
      if (wait) { const mine = token; void wait.then((ok) => { if (ok && mine === token) go(); }).catch(() => {}); }
    },
    cancel() { stopCur(); o.player.stopAll(); },
    setEnabled(on) { enabled = on; if (!on) self.cancel(); },
    setReadAloud(on) { readAloud = on; if (on) self.cancel(); },
    dispose() { self.cancel(); },
  };
  return self;
}

/* ---- the shared browser player: one for the whole app; a tap anywhere unlocks it ---- */
let shared: BabblePlayer | null = null;
let pendingShared: Promise<boolean> | null = null;
let installed = false;
export function sharedBabblePlayer(): BabblePlayer { return (shared ??= createBabblePlayer(readBabbleVolume())); }
/** the audio is really running right now (not a remembered flag: iOS can suspend / interrupt it again, e.g. after the mic or a phone call) */
export function babbleRunning(): boolean { return shared?.state() === 'running'; }
/** asks the shared context to start; call ONLY inside a tap handler. Every call asks again (never reuse an old pending resume: on iOS one asked outside a gesture stays pending forever). */
export function unlockShared(): Promise<boolean> {
  const p = sharedBabblePlayer().unlock();
  pendingShared = p;
  void p.then(() => { if (pendingShared === p) pendingShared = null; });
  return p;
}
/** a tap (pointerup / touchend / click / key) anywhere = the user gesture; while the audio is not running, each one asks again. The listeners stay (they do nothing once running). Returns a remover. */
export function installBabbleUnlock(): () => void {
  if (typeof document === 'undefined' || installed) return () => {};
  installed = true;
  const evs = ['pointerup', 'touchend', 'click', 'keydown'] as const;
  const on = () => { if (!babbleRunning()) void unlockShared(); };
  evs.forEach((e) => document.addEventListener(e, on, { capture: true, passive: true }));
  return () => { evs.forEach((e) => document.removeEventListener(e, on, true)); installed = false; };
}

/** the browser controller on the shared player, with a "page hidden" stop. Unlocked state follows the shared player. */
export function browserBabbleVoice(o: { enabled: boolean; readAloud?: boolean }): BabbleVoice {
  const pl = sharedBabblePlayer();
  const bv = createBabbleVoice({ player: { unlock: unlockShared, setVolume: pl.setVolume, stopAll: pl.stopAll, play: pl.play }, enabled: o.enabled, readAloud: o.readAloud, isUnlocked: babbleRunning, pending: () => pendingShared });
  const hide = () => { if (document.hidden) bv.cancel(); };
  document.addEventListener('visibilitychange', hide);
  window.addEventListener('pagehide', bv.cancel);
  const dispose = bv.dispose;
  bv.dispose = () => { document.removeEventListener('visibilitychange', hide); window.removeEventListener('pagehide', bv.cancel); dispose(); };
  return bv;
}
