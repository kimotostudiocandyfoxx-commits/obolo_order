/**
 * The seashell console's input model (NEPTUNE-DESIGN-V2 section 8b). The lower shell's keys and the keyboard feed ONE state that is handed to the game the way the game maker's harness already reads input
 * (packages/shared/src/craft.ts: G.input left / right / up / down / action / x / y / pressed / tapped; keys ArrowLeft|KeyA, ArrowRight|KeyD, ArrowUp|KeyW, ArrowDown|KeyS, Space|Enter). Pure, tested.
 */
export type KeyId = 'left' | 'right' | 'up' | 'down' | 'a' | 'b';
export type ShellInput = { left: boolean; right: boolean; up: boolean; down: boolean; /** A (Space / Enter / tap on the screen) */ action: boolean; /** B: an extra pearl for games that use two buttons (mapped to action too until the harness has a second button) */ b: boolean; tapped: boolean };
export const emptyInput = (): ShellInput => ({ left: false, right: false, up: false, down: false, action: false, b: false, tapped: false });
/** keyboard codes -> key ids (the harness' own map, plus KeyZ / KeyX for A / B) */
export const KEY_OF_CODE: Readonly<Record<string, KeyId>> = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', Space: 'a', Enter: 'a', KeyZ: 'a', KeyX: 'b' };
export function press(s: ShellInput, k: KeyId, down: boolean): void {
  if (k === 'a') { if (down && !s.action) s.tapped = true; s.action = down; } else if (k === 'b') { if (down && !s.b) s.tapped = true; s.b = down; } else s[k] = down;
}
/** the message the host posts INTO the sandboxed frame each change (the frame has allow-scripts only, so it cannot read the host's keys: the harness listens for this and sets its own I.*): one proposal for the maker lane */
export type GameInputMessage = { obolo: 'input'; left: boolean; right: boolean; up: boolean; down: boolean; action: boolean; tapped: boolean };
export const messageOf = (s: ShellInput): GameInputMessage => ({ obolo: 'input', left: s.left, right: s.right, up: s.up, down: s.down, action: s.action || s.b, tapped: s.tapped });
/** the game screen's aspect by the window: the screen rectangle is the upper shell's, so on a phone in portrait it is about square and on an iPad / landscape the shell turns (screen left, keys right). Returns the shell's turn in quarter turns (0 or 1) */
export const shellTurn = (w: number, h: number): 0 | 1 => (w > h * 1.15 ? 1 : 0);
/** the open / close animation: 0 closed .. 1 open, eased; `reduced` = a cut */
export const OPEN_SEC = 0.8;
export function stepOpen(t: number, opening: boolean, dt: number, reduced: boolean): number { if (reduced) return opening ? 1 : 0; const k = dt / OPEN_SEC; return Math.max(0, Math.min(1, t + (opening ? k : -k))); }
export const ease = (t: number): number => t * t * (3 - 2 * t);
