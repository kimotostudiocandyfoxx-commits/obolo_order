'use client';

import { useEffect, useState } from 'react';
import { SpokenCard } from '@/components/dachi/SpokenVoice';

const HEARD = '転りんと橋でたべた。きもりんにも見せたい';

/**
 * /lab/voice-fix — operator page (not linked from the app): the composer's card after speaking, with words as the phone
 * might mishear them, so the mendings (client 2026-12-10, components/mic/VoiceFix.tsx) can be tried without a mic —
 * the free fixes at once, a tapped word's candidates, 〔キーボードで打つ〕, and 〔AIでなおす〕 (the demo's stand-in).
 * `?t=` sets the words.
 */
export default function VoiceFixLab() {
  const [caption, setCaption] = useState('');
  const [typing, setTyping] = useState(false);
  // the words are set after the page is up (the server renders none), so the card meets them as freshly heard
  useEffect(() => setCaption(new URLSearchParams(location.search).get('t') || HEARD), []);
  return (
    <main className="flex min-h-dvh flex-col justify-end bg-[radial-gradient(120%_80%_at_50%_0%,#2a2f7a_0%,#0b0f33_60%,#05071c_100%)]">
      {caption || typing ? <SpokenCard caption={caption} onCaption={setCaption} typing={typing} onTyping={setTyping} canHear busy={false} err={null} onDrop={() => setCaption('')} onSend={() => setCaption('')} /> : null}
    </main>
  );
}
