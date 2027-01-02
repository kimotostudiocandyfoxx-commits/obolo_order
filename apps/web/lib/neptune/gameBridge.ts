import { messageOf, type ShellInput } from './shellInput';

/**
 * The input bridge for a member-made game played in the seashell console (NEPTUNE-DESIGN-V2 section 8b). The game page is the game maker's own `gameDocument` (packages/shared/src/craft.ts), untouched, in the same sandbox (`allow-scripts` only, srcdoc, the strict CSP). Its
 * harness reads the keyboard (ArrowLeft / ArrowRight / ArrowUp / ArrowDown / Space) and the pointer on its canvas, but a sandboxed frame never receives the host's keys, so the host posts the console's state INTO the frame and a tiny extra script, appended after the
 * harness inside the same srcdoc (so it runs under the same CSP, no network), turns each change into the keyboard events the harness already listens to. Nothing in packages/shared or apps/api changes; touching the game's own screen reaches the harness directly (pointer).
 * If the maker's harness should offer this listener itself, that is an additive change to craft.ts to be proposed to the owner first.
 */
export const BRIDGE_JS =
  '(function(){var K={left:"ArrowLeft",right:"ArrowRight",up:"ArrowUp",down:"ArrowDown",action:"Space"},S={};' +
  'window.addEventListener("message",function(e){if(e.source!==window.parent)return;var d=e.data;if(!d||d.obolo!=="input")return;' +
  'for(var k in K){var on=!!d[k];if(on!==!!S[k]){S[k]=on;window.dispatchEvent(new KeyboardEvent(on?"keydown":"keyup",{code:K[k],bubbles:true,cancelable:true}));}}});})();';
/** the game page with the bridge appended (null when the page has no body end to put it before) */
export function withInputBridge(doc: string): string | null {
  const at = doc.lastIndexOf('</body>'); if (at < 0) return null; return `${doc.slice(0, at)}<script>${BRIDGE_JS}</script>${doc.slice(at)}`;
}
/** the message to post into the frame when the console's input changed since `prev` (null = nothing to send) */
export function nextInputMessage(prev: string, s: ShellInput): { key: string; msg: ReturnType<typeof messageOf> } | null {
  const msg = messageOf(s); const key = `${+msg.left}${+msg.right}${+msg.up}${+msg.down}${+msg.action}`; return key === prev ? null : { key, msg };
}
