'use client';

import { useEffect, useState } from 'react';
import { babbleDebug } from '@/lib/moonchat/babble';
import { babbleRunning, readBabbleOn, sharedBabblePlayer } from '@/lib/moonchat/babbleWire';

let shown = 0; // one status box at a time (the plaza and the chat inside it both mount this)
/** ?babbledebug=1: a tiny status box (audio state, unlocked, setting, last line, oscillators started) so it can be read on a real iPad. Nothing is shown without the flag. */
export function BabbleDebug() {
  const [on, setOn] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => {
    if (typeof window === 'undefined' || new URLSearchParams(window.location.search).get('babbledebug') !== '1' || shown > 0) return;
    shown++; setOn(true);
    const id = window.setInterval(() => tick((n) => n + 1), 300);
    return () => { shown--; window.clearInterval(id); };
  }, []);
  if (!on) return null;
  const st = sharedBabblePlayer().state();
  return (
    <div data-babble-debug style={{ position: 'fixed', left: 6, bottom: 6, zIndex: 99999, maxWidth: '92vw', padding: '4px 8px', borderRadius: 8, background: 'rgba(0,0,0,.72)', color: '#fff', font: '11px/1.4 monospace', pointerEvents: 'none', whiteSpace: 'pre-wrap' }}>
      {`audio ${st}${babbleRunning() ? ' (running)' : ''}  setting ${readBabbleOn() ? 'on' : 'off'}\nunlock calls ${babbleDebug.unlockCalls} last ${babbleDebug.lastUnlock || '-'}\nlines ${babbleDebug.lines}  blips ${babbleDebug.blips}  osc ${babbleDebug.oscStarted}\nlast: ${babbleDebug.lastText.slice(0, 24) || '-'}`}
    </div>
  );
}
