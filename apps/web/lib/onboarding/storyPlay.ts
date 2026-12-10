/**
 * client 2026-12-09 (M-R421, story a1c383a6 handoff/D04-S003_first_saturn.md): the first Saturn's play, told by the story
 * — but only while the story plays it. The rides themselves are not changed: they say what happened (a kororin caught,
 * up to the sky, landed) on a window event, and read one small gate the story sets (the cloud button hidden until the
 * count is reached, then glowing with the spotlight). Outside the story nobody listens and the gate is null.
 */
export const STORY_PLAY_EVENT = 'obolo:story-play';
export type StoryPlayKind = 'pick' | 'sky' | 'land';

/** a ride: one of these happened (nobody listens outside the story) */
export function storyPlay(kind: StoryPlayKind): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<StoryPlayKind>(STORY_PLAY_EVENT, { detail: kind }));
}

/**
 * the cloud button while the story plays a ride: 'hidden' (not before the count), 'beckon' (shown, glowing, with the
 * spotlight around it and nothing else answering), null (the ride as always)
 */
export type SkyGate = 'hidden' | 'beckon' | null;
let gate: SkyGate = null;
const subs = new Set<() => void>();
export function setSkyGate(g: SkyGate): void {
  if (gate === g) return;
  gate = g;
  subs.forEach((f) => f());
}
export function skyGate(): SkyGate {
  return gate;
}
export function onSkyGate(f: () => void): () => void {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
}

/** M-R421: how many the first Saturn counts — popped on the home, sung in the cypher, caught in the race, caught after landing */
export const D4_PLAY = { pops: 5, cypher: 5, race: 5, land: 3 } as const;
/** the brother's 「ボタンを、押すんだゼ！」 when the cloud button is not pressed (3 s, then every 8 s) */
export const SKY_NUDGE_FIRST_MS = 3000;
export const SKY_NUDGE_EVERY_MS = 8000;
