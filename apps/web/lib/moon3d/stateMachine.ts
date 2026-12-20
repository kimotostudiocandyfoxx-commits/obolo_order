/**
 * The Moon plaza's state machine.
 *   sit flow:   plaza -> seatedLoading -> seated (dome up) -> leaving (dome down) -> plaza
 *   chat flow:  plaza -> approachingChat -> chat -> leavingChat -> plaza
 *   plaza            walking around, friends / Bati tappable
 *   seatedLoading    walking to the seat and lying back; the dome's pictures are being readied
 *   seated           lying, the dome is up and the works are projected
 *   leaving          standing up, the dome lowers (about 1.2 s)
 *   approachingChat  the camera goes to the player's first-person view (about 1.4 s), the tapped friend comes to the front, the others sink
 *   chat             the friend is in front of the camera; the flat chat takes over from the 3D friend (the page mounts MoonChatView)
 *   leavingChat      the flat chat is gone, the camera goes back to Jupiter's third-person view, the friends rise again
 * The two flows never mix: a chat can only start from the plaza (not while seated or lying), and the sofa can only be used from the plaza (not during a chat).
 * Pure reducer (tested). The animation values (dome height, lying amount, chat camera) are driven by the world from the phase and the time since it began.
 */
export type Phase = 'plaza' | 'seatedLoading' | 'seated' | 'leaving' | 'approachingChat' | 'chat' | 'leavingChat';
export type SitEvent =
  | { type: 'sit'; slot?: number }
  | { type: 'settled' }
  | { type: 'stand' }
  | { type: 'domeDown' };
export type ChatEvent =
  | { type: 'chatStart'; id: string }
  | { type: 'chatArrived' }
  | { type: 'chatLeave' }
  | { type: 'chatDone' };
export type MoonEvent = SitEvent | ChatEvent;
/** chat = the friend (user id) of the chat in progress, null outside it */
export type MoonState = { phase: Phase; slot: number; chat: string | null };
export const initial = (forceDome = false): MoonState => ({ phase: forceDome ? 'seated' : 'plaza', slot: 0, chat: null });

export function reduce(s: MoonState, e: MoonEvent): MoonState {
  switch (e.type) {
    case 'sit': return s.phase === 'plaza' ? { ...s, phase: 'seatedLoading', slot: e.slot ?? s.slot } : s;
    case 'settled': return s.phase === 'seatedLoading' ? { ...s, phase: 'seated' } : s;
    case 'stand': return s.phase === 'seated' || s.phase === 'seatedLoading' ? { ...s, phase: 'leaving' } : s;
    case 'domeDown': return s.phase === 'leaving' ? { ...s, phase: 'plaza' } : s;
    case 'chatStart': return s.phase === 'plaza' ? { ...s, phase: 'approachingChat', chat: e.id } : s;
    case 'chatArrived': return s.phase === 'approachingChat' ? { ...s, phase: 'chat' } : s;
    case 'chatLeave': return s.phase === 'approachingChat' || s.phase === 'chat' ? { ...s, phase: 'leavingChat' } : s;
    case 'chatDone': return s.phase === 'leavingChat' ? { ...s, phase: 'plaza', chat: null } : s;
  }
}
export const interactive = (s: MoonState) => s.phase === 'plaza';
export const domeWanted = (s: MoonState) => s.phase === 'seated';
/** the camera is at (or on its way to / from) the first-person chat view */
export const inChat = (s: Pick<MoonState, 'phase'>) => s.phase === 'approachingChat' || s.phase === 'chat' || s.phase === 'leavingChat';
/** the other friends are sunk away (they rise again once the chat is leaving) */
export const othersHidden = (s: Pick<MoonState, 'phase'>) => s.phase === 'approachingChat' || s.phase === 'chat';
/** smooth ease for the dome and the camera (zero speed at both ends) */
export const ease = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * x * (x * (x * 6 - 15) + 10); };
