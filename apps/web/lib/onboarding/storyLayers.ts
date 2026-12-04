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
export type HomeStage = 'empty' | 'oshi' | 'drop' | 'pop' | 'play' | 'pinch' | 'land' | 'theater';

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
export function homeStageAt(steps: readonly Step[], i: number): { from: number; stage: HomeStage; waiting: boolean; pops?: number; planet?: StageHomePlanet } | null {
  const l = layerAt(steps, i, 'homestage');
  if (!l) return null;
  const s = steps[l.at];
  const stage = s.t === 'homestage' ? s.stage : 'empty';
  return { from: l.from, stage, waiting: l.at === i && stage !== 'empty' && stage !== 'oshi', pops: s.t === 'homestage' ? s.pops : undefined, planet: s.t === 'homestage' ? s.planet : undefined };
}

/** the stages from which the oshi's kororins are on the home */
export const HOME_HAS_OSHI: ReadonlySet<HomeStage> = new Set(['oshi', 'drop', 'pop', 'play', 'pinch', 'land', 'theater']);
/** M-R401: the planets whose story home is put up the same way (Saturn on day 3, then Jupiter, Mercury, Mars) */
export type StageHomePlanet = 'saturn' | 'jupiter' | 'mercury' | 'mars' | 'venus' | 'pluto' | 'neptune' | 'uranus';
/** the stages that may fly up to the sky (and stay there) */
export const HOME_SKY: ReadonlySet<HomeStage> = new Set(['pinch', 'land']);
