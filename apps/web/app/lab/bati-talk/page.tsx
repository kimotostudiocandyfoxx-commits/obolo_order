import { Suspense } from 'react';
import BatiTalk from './BatiTalk';

/**
 * /lab/bati-talk: the Bati chat (what opens when you tap Bati anywhere). Lab only: canned replies, no LLM, no cost.
 *   (the other four layouts, ?layout=1|2|3|4, were removed: the one layout is rail + Bati + one big bubble)
 *   ?play=1|0         1 (default) plays the canned exchange (price card -> result card) in real time; 0 = the finished conversation at once
 *   ?kb=<px>          simulate the on-screen keyboard covering <px> at the bottom (the real one is read from visualViewport)
 *   ?show=sheet|sel|sent   the Bluena sheet open / with 3 selected / a sent work card in the chat
 *   ?chrome=0         hide the lab switcher
 */
export default function Page() {
  return <Suspense fallback={null}><BatiTalk /></Suspense>;
}
