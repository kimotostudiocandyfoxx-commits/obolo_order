import type { Step } from './script';

/**
 * M-R395 (client 2026-12-02): screens that stay up behind the script's lines, so the story can talk over them.
 *  - `homestage` (D04-S003): {neo}'s first Saturn home. The first one puts it up (from black, as it fades in); each one
 *    after it sets what the home shows or waits for, and the lines between them are said over it:
 *      empty  not one kororin yet (it goes on at once)
 *      drop   the oshi's kororins fall from the sky onto the home (it goes on when they have landed)
 *      pop    〔タップしてみよう〕: it goes on once `pops` kororins were popped (and the last one closed)
 *      play   only ▶ can be pressed (it glows); ▶ starts the cypher, and once `pops` have sung in it the view closes and
 *             it goes on
 *      pinch  the sky is allowed: two fingers pinch up to it (a small button after a while where there is no pinch)
 *      land   〔気になる広場をタップしよう〕: it goes on once a continent (広場) was landed on
 *  - `chatroom` (D04-S004): {bati}'s chat screen from black; the scene's lines are its bubbles, and the first kororin is
 *    made in it (the 'bowl' step drawn as the chat).
 * A layer lasts until a step that puts another picture up (a still, a motion, black — a black that is fading keeps it
 * under the fade).
 */
/** oshi (M-R401, days 4–6): the home with the oshi already on it (they cross the planets), behind the lines, never waiting */
// M-R411 (client 2026-12-04): 'theater' — a work opened and watched in its maker's theater (Mars, D07-S003)
/**
 * M-R421 / M-R429 / M-R431 (client 2026-12-09, story a1c383a6): the first visit's play, counted by the story only (the
 * rides themselves unchanged; lib/onboarding/storyPlay):
 *      cypher   ▶ starts by itself (no button) — once `pops` have sung, its view closes and it goes on
 *      seat     the seat's show starts by itself (Jupiter's party, Mercury's parade) — it goes on after a while, the show
 *               going on under the lines
 *      race     the vehicle's ride (Saturn's race with its 3・2・1, Jupiter's flight, Mercury's cruise): the cloud button
 *               is held back; once `pops` were caught it goes on (the ride keeps running under the lines)
 *      skybtn   the cloud button glows in the spotlight, nothing else answers; its `nudge` line comes after 3 s, then
 *               every 8 s; pressed → on
 *      raceland the sky's map: 〔広場を選ぼう〕 → landed → `pops` caught there → on (the next black ends it)
 */
export type HomeStage = 'empty' | 'oshi' | 'drop' | 'pop' | 'play' | 'pinch' | 'land' | 'theater' | 'cypher' | 'seat' | 'race' | 'skybtn' | 'raceland';

/** the steps that take a layer away (another picture over the whole screen) */
const ENDS = new Set<Step['t']>(['still', 'video', 'film', 'bgvideo', 'loop', 'black', 'arrive', 'whiteout', 'mv', 'home', 'invitation', 'ticket', 'pause']);

export interface LayerAt {
  /** the step that put it up (its key: the layer stays the same while this is the same) */
  from: number;
  /** the newest of its steps at or before now */
  at: number;
}

/** the layer of this kind on screen at step `i`, or null */
export function layerAt(steps: readonly Step[], i: number, kind: 'homestage' | 'chatroom'): LayerAt | null {
  let at: number | null = null;
  let from: number | null = null;
  for (let k = Math.min(i, steps.length - 1); k >= 0; k--) {
    const s = steps[k];
    // a black being faded in right now: the layer stays under it until it is black
    if (k === i && s.t === 'black') continue;
    if (ENDS.has(s.t)) break;
    if (s.t === kind) {
      if (at === null) at = k;
      from = k;
    }
  }
  return at === null || from === null ? null : { from, at };
}

/** the Saturn home's stage at step `i` (null: the home is not up), and whether the story waits on it now */
export function homeStageAt(steps: readonly Step[], i: number): { from: number; stage: HomeStage; waiting: boolean; front: boolean; pops?: number; planet?: StageHomePlanet; nudge?: string; nudgeWho?: string; count?: string } | null {
  const l = layerAt(steps, i, 'homestage');
  if (!l) return null;
  const s = steps[l.at];
  const stage = s.t === 'homestage' ? s.stage : 'empty';
  const h = s.t === 'homestage' ? s : null;
  const waiting = l.at === i && stage !== 'empty' && stage !== 'oshi';
  const now = steps[i];
  // M-R421: a line said over the play keeps the home in front (touchable)
  const front = waiting || (now?.t === 'say' && !!now.play);
  return { from: l.from, stage, waiting, front, pops: h?.pops, planet: h?.planet, nudge: h?.nudge?.text, nudgeWho: h?.nudge?.who, count: h?.count };
}

/** the stages from which the oshi's kororins are on the home */
export const HOME_HAS_OSHI: ReadonlySet<HomeStage> = new Set(['oshi', 'drop', 'pop', 'play', 'pinch', 'land', 'theater', 'cypher', 'seat', 'race', 'skybtn', 'raceland']);
/** M-R401: the planets whose story home is put up the same way (Saturn on day 3, then Jupiter, Mercury, Mars) */
export type StageHomePlanet = 'saturn' | 'jupiter' | 'mercury' | 'mars' | 'venus' | 'pluto' | 'neptune' | 'uranus';
/** the stages that may fly up to the sky (and stay there) */
export const HOME_SKY: ReadonlySet<HomeStage> = new Set(['pinch', 'land']);

/**
 * review pass 1 (M-R478): is the spellbook's golden page open at step `i` — the last 'golden' step before it says so
 * (a day resumed inside that stretch shows it again; the player's own state covers the live run)
 */
export function goldenAt(steps: readonly Step[], i: number): boolean {
  for (let k = Math.min(i, steps.length - 1); k >= 0; k--) {
    const s = steps[k];
    if (s.t === 'golden') return s.open;
    if (s.t === 'scene') return false;
  }
  return false;
}

/** 半月編 HALF-S010 (M-R500, H6): the golden page open at step i is the half-legible one */
export function goldenHalfAt(steps: readonly Step[], i: number): boolean {
  for (let k = Math.min(i, steps.length - 1); k >= 0; k--) {
    const s = steps[k];
    if (s.t === 'golden') return s.open && !!s.half;
    if (s.t === 'scene') return false;
  }
  return false;
}

/** 半月編 HALF-S010 (H6): the eight silver pages open at step i (a resume opens them again) */
export function silverBookAt(steps: readonly Step[], i: number): boolean {
  for (let k = Math.min(i, steps.length - 1); k >= 0; k--) {
    const s = steps[k];
    if (s.t === 'silverbook') return s.open;
    if (s.t === 'scene') return false;
  }
  return false;
}

/** 半月編 HALF-S010 (H6): the moon gem shown at step i — its phase and the one it fills from (the 'moongem' before it, else new) */
export function moonGemAt(steps: readonly Step[], i: number): { to: 'new' | 'half' | 'full'; from: 'new' | 'half' | 'full' } | null {
  let to: 'new' | 'half' | 'full' | null = null;
  let k = Math.min(i, steps.length - 1);
  for (; k >= 0; k--) {
    const s = steps[k];
    if (s.t === 'scene') return null;
    // the gem gives way to the golden page (it does not come back in the scene)
    if (s.t === 'golden') return null;
    if (s.t === 'moongem') {
      to = s.to;
      break;
    }
  }
  if (!to) return null;
  for (k--; k >= 0; k--) {
    const s = steps[k];
    if (s.t === 'scene') break;
    if (s.t === 'moongem') return { to, from: s.to };
  }
  return { to, from: to === 'full' ? 'half' : 'new' };
}
