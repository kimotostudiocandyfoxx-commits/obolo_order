import type { Phase } from './stateMachine';

/**
 * What a tap does on the 3D Moon plaza. Friend: first tap = a small bubble with their latest line, the same friend again = the chat opens (and they turn
 * toward the camera). Bati: turns to the camera and the Bati chat opens. Sofa: sit. Ground: walk there. Anything else closes the bubble. Pure (tested).
 */
export type Target = { kind: 'friend'; id: string } | { kind: 'bati' } | { kind: 'sofa' } | { kind: 'ground'; x: number; z: number } | { kind: 'none' };
export type Who = { kind: 'friend'; id: string } | { kind: 'bati' };
export type TapState = { bubble: string | null; chat: Who | null };
export type Effect = { type: 'none' } | { type: 'openChat'; who: Who } | { type: 'walk'; x: number; z: number } | { type: 'sit' } | { type: 'stand' };
export const idle: TapState = { bubble: null, chat: null };

export function tap(s: TapState, t: Target, phase: Phase): { state: TapState; effect: Effect } {
  if (s.chat) return { state: s, effect: { type: 'none' } };
  if (phase === 'seated') return { state: s, effect: t.kind === 'sofa' ? { type: 'stand' } : { type: 'none' } };
  if (phase !== 'plaza') return { state: s, effect: { type: 'none' } };
  switch (t.kind) {
    case 'friend':
      if (s.bubble === t.id) {
        const who: Who = { kind: 'friend', id: t.id };
        return { state: { bubble: null, chat: who }, effect: { type: 'openChat', who } };
      }
      return { state: { ...s, bubble: t.id }, effect: { type: 'none' } };
    case 'bati': {
      const who: Who = { kind: 'bati' };
      return { state: { bubble: null, chat: who }, effect: { type: 'openChat', who } };
    }
    case 'sofa': return { state: { ...s, bubble: null }, effect: { type: 'sit' } };
    case 'ground': return { state: { ...s, bubble: null }, effect: { type: 'walk', x: t.x, z: t.z } };
    default: return { state: { ...s, bubble: null }, effect: { type: 'none' } };
  }
}
export const closeChat = (s: TapState): TapState => ({ ...s, chat: null });
