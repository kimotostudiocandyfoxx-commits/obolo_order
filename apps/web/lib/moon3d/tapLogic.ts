import { TAP } from './feel';
import type { Phase } from './stateMachine';

/**
 * What a tap does on the 3D Moon plaza: Jupiter's rules (MeadowLab.tsx tapFriend), with the card replaced by a bubble:
 *   first tap on a friend  = the player flies to it (Jupiter's dashTo); on arrival the card (st.preview) = the bubble with their latest chat line
 *   the same friend again  (while the card is up, or a double tap within 450 ms) = the chat opens, the friend turns toward the camera
 *   Bati                   = Bati turns to the camera and its chat opens
 *   the sofa               = sit (only when the press began and ended on it); when lying the sofa stands you up
 *   anywhere else          = the bubble closes (Moon only; on Jupiter the card ends when you walk 7 units away)
 * Pure (tested).
 */
export type Target = { kind: 'friend'; id: string } | { kind: 'bati' } | { kind: 'bluena' } | { kind: 'sofa' } | { kind: 'pad' } | { kind: 'furniture'; id: string } | { kind: 'planet'; id: string } | { kind: 'ground'; x: number; z: number } | { kind: 'none' };
export type Who = { kind: 'friend'; id: string } | { kind: 'bati' };
export type TapState = { last: { id: string; t: number } | null; chat: Who | null };
export type Effect = { type: 'none' } | { type: 'dash'; id: string } | { type: 'openChat'; who: Who } | { type: 'openBluena' } | { type: 'sit' } | { type: 'openPad' } | { type: 'openFurniture'; id: string } | { type: 'openPlanet'; id: string } | { type: 'stand' } | { type: 'clearPreview' };
export const idle: TapState = { last: null, chat: null };

/** preview = the friend whose card is up now (the world's st.preview); now = ms */
export function tap(s: TapState, t: Target, phase: Phase, preview: string | null, now: number): { state: TapState; effect: Effect } {
  if (s.chat) return { state: s, effect: { type: 'none' } };
  if (phase === 'seated') return { state: s, effect: t.kind === 'sofa' ? { type: 'stand' } : { type: 'none' } };
  if (phase !== 'plaza') return { state: s, effect: { type: 'none' } };
  switch (t.kind) {
    case 'friend': {
      const dbl = s.last?.id === t.id && now - s.last.t < TAP.doubleMs;
      if (preview === t.id || dbl) {
        const who: Who = { kind: 'friend', id: t.id };
        return { state: { last: null, chat: who }, effect: { type: 'openChat', who } };
      }
      return { state: { ...s, last: { id: t.id, t: now } }, effect: { type: 'dash', id: t.id } };
    }
    case 'bati': { const who: Who = { kind: 'bati' }; return { state: { last: null, chat: who }, effect: { type: 'openChat', who } }; }
    // the Bluena (Bati's cloud): opens the history (a hook for now: the host emits 'openBluena'); never starts a chat or changes the tap state
    case 'bluena': return { state: s, effect: { type: 'openBluena' } };
    case 'sofa': return { state: s, effect: { type: 'sit' } };
    case 'pad': return { state: s, effect: { type: 'openPad' } };
    // a piece of the Moon's furniture (lib/moon3d/furniture.ts): the page opens its picker (or its quiet line when it sleeps); never starts a dash or a chat
    case 'furniture': return { state: s, effect: { type: 'openFurniture', id: t.id } };
    // a planet in the sky (planets.ts): opens the planet-jump picker; never starts a dash or a chat
    case 'planet': return { state: s, effect: { type: 'openPlanet', id: t.id } };
    default: return { state: s, effect: preview ? { type: 'clearPreview' } : { type: 'none' } };
  }
}
export const closeChat = (s: TapState): TapState => ({ ...s, chat: null });
