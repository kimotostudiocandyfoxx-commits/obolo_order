'use client';

import { useEffect, useState } from 'react';
import { MoonDjBooth } from '@/components/dj/MoonDjBooth';

/**
 * /lab/dj-booth — operator page (not linked from the app): the radio magic's Moon DJ booth as the card opens it.
 * `?state=done` shows 「放送できたよ」 with the three actions.
 */
export default function DjBoothLab() {
  const [state, setState] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => setState(new URLSearchParams(location.search).get('state') ?? ''), []);
  if (state === null) return null;
  return (
    <div className="min-h-screen bg-[#05071a]">
      <MoonDjBooth
        open
        title="よるのステップ・ラジオ"
        ready={ready || state === 'done'}
        start={state === 'done' ? 'done' : undefined}
        onRecorded={() => window.setTimeout(() => setReady(true), 600)}
        onClose={() => undefined}
        onFly={() => undefined}
        onAgain={() => setReady(false)}
      />
    </div>
  );
}
