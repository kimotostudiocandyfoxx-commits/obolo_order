'use client';

import { useEffect, useState } from 'react';
import { MoonDjBooth } from '@/components/dj/MoonDjBooth';
import type { DjTrack } from '@/components/dj/DjController';
import { BOOTH_MODES, type BoothMode } from '@/lib/dj/moonBooth';
import { WorkCard } from '@/components/atelier/WorkCard';
import type { Work } from '@/components/atelier/work';
import { firstRadioSteps, halfRadioSteps, radioGuide } from '@/lib/dj/storyRadio';

/** the Venus DJ's demo songs (the same as /kakunin-…/dj): the lab never asks the server */
const DEMO: DjTrack[] = [
  { title: 'デモ：釜山（写真MV）', url: '/dj-demo/busan-photo.mp3', bpm: 128, videoUrl: '/dj-demo/busan-photo.mp4' },
  { title: 'デモ：水星ポップ（MVなし）', url: '/dj-demo/mercury-pop.mp3', bpm: 115, coverUrl: '/art/cover-candy.jpg' },
];

/**
 * /lab/dj-booth — operator page (not linked from the app): the radio magic's Moon DJ booth as the card opens it.
 * `?state=done` shows 「放送できたよ」 with the three actions; `?mode=easy|normal|pro` opens in that mode with the lessons
 * counted as done (no lesson starts by itself); no `mode`: as a first timer ({bati} starts lesson 1). `?offer=1`: {bati}'s
 * daily challenge offer at once. `?member=1|0`: Obolo Order or not (the lessons open with Order). `?entry=1`: the radio
 * work card as the chat shows it (its 〔ラジオブースをひらく〕). `?story=first|half`: the story's shows on this booth
 * (M-R497's first radio / HALF-S006's 中級 radio, lib/dj/storyRadio.ts).
 */
export default function DjBoothLab() {
  const [q, setQ] = useState<URLSearchParams | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => setQ(new URLSearchParams(location.search)), []);
  if (q === null) return null;
  const state = q.get('state') ?? '';
  const m = q.get('mode');
  const mode = BOOTH_MODES.includes(m as BoothMode) ? (m as BoothMode) : undefined;
  if (q.get('entry') === '1') {
    const w = { id: 'lab-radio', kind: 'radio', status: 'record', title: 'よるのステップ・ラジオ', prompt: '', at: new Date().toISOString() } as unknown as Work;
    return (
      <div className="min-h-screen bg-[#05071a] p-4 pt-24">
        <div className="mx-auto max-w-sm">
          <WorkCard w={w} busy={false} onWear={() => undefined} onPick={() => undefined} onRecorded={() => undefined} />
        </div>
      </div>
    );
  }
  const sto = q.get('story');
  if (sto === 'first' || sto === 'half') {
    const steps =
      sto === 'first'
        ? firstRadioSteps(radioGuide(['{name}の番組、ボタン4つで、できちゃうよ！', 'まず、右上の、録音開始！', '左のディスクを、再生！', 'つぎ、右のディスクを、再生！', '最後に、録音停止！']))
        : halfRadioSteps(['右上の、録音開始を押して。', '左を、再生。', '終わりが近づいたら……シンクを押して。', 'パッドも、好きな所で。', '最後に、録音停止。']);
    return (
      <div className="min-h-screen bg-[#05071a]">
        <MoonDjBooth open title={sto === 'first' ? 'はじめての番組' : '中級ラジオ'} ready={ready} onRecorded={() => window.setTimeout(() => setReady(true), 600)} onClose={() => undefined} story={{ steps, decks: [DEMO[0], DEMO[1]], ...(sto === 'first' ? { circle: true } : { tempoA: 135, autoJoin: true }) }} labMember />
      </div>
    );
  }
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
        labMode={mode}
        labNoLesson={!!mode}
        labOffer={q.get('offer') === '1'}
        labMember={q.get('member') === '1' ? true : q.get('member') === '0' ? false : undefined}
      />
    </div>
  );
}
