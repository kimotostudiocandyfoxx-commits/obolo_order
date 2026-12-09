'use client';

import { useEffect, useState } from 'react';
import { MoonDjBooth } from '@/components/dj/MoonDjBooth';
import type { DjTrack } from '@/components/dj/DjController';

/** the Venus DJ's demo songs (the same as /kakunin-…/dj): the lab never asks the server */
const DEMO: DjTrack[] = [
  { title: 'デモ：釜山（写真MV）', url: '/dj-demo/busan-photo.mp3', bpm: 128, videoUrl: '/dj-demo/busan-photo.mp4' },
  { title: 'デモ：水星ポップ（MVなし）', url: '/dj-demo/mercury-pop.mp3', bpm: 115, coverUrl: '/art/cover-candy.jpg' },
];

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
        tracks={DEMO}
      />
    </div>
  );
}
