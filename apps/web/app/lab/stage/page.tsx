'use client';
import { useEffect, useState } from 'react';

/**
 * The shared player's stage parts on their own (stage 3, 2026-12-14; not linked from the app): ?v=idle (the idle screens of
 * six planets, curtain and picture), ?v=end (the end card), ?v=chrome (the fullscreen chrome with the seek bar and ⏮⏯⏭).
 * e2e/player-chrome.spec.ts checks them on the five sizes.
 */
import { EndCard, IdleScreen, SCREEN_KEYFRAMES } from '@/components/player/stage';
import { FullscreenChrome } from '@/components/player/stage/fullscreen';
import { CONTROL_KEYFRAMES, SeekBar, TransportButtons } from '@/components/player/controls';
export default function StageLab() {
  const [v, setV] = useState<string | null>(null);
  useEffect(() => setV(new URLSearchParams(location.search).get('v') ?? 'idle'), []);
  if (!v) return null;
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#1a1030', color: '#fff', overflow: 'hidden' }} data-testid="stage-lab" data-v={v}>
      <style>{SCREEN_KEYFRAMES + CONTROL_KEYFRAMES}</style>
      {v === 'idle' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, padding: 8 }}>
          {(['mars', 'venus', 'pluto', 'jupiter', 'saturn', 'uranus'] as const).map((p, i) => (
            <div key={p} style={{ position: 'relative', aspectRatio: '1', overflow: 'hidden' }}>
              <IdleScreen size={180} jacket={i % 2 ? '/planets/cast/gari/jacket.webp' : null} title="ガリガリ・ラブ" glow="#ff7ad9" planet={p} beam={p === 'mars'} lamp={p === 'venus'} testId={`idle-${p}`} />
            </div>
          ))}
        </div>
      )}
      {v === 'end' && <EndCard planet="mars" icon="/talk/user/stand.webp" maker="ガリみ♡" title="ガリガリ・ラブ" jacket="/planets/cast/gari/jacket.webp" glow="#ffb36b" onAgain={() => undefined} onNext={() => undefined} nextPic="/planets/cast/ebi/jacket.webp" onVisit={() => undefined} onBack={() => undefined} auto={false} testId="stage-end" />}
      {v === 'chrome' && (
        <div style={{ position: 'absolute', inset: 0, background: 'url(/planets/cast/gari/jacket.webp) center/cover' }}>
          <FullscreenChrome title="ガリガリ・ラブ" maker="ガリみ♡" glow="#7ad0ff" blocked onBack={() => undefined} onPlay={() => undefined}>
            <div style={{ width: '100%', maxWidth: 420 }}>
              <SeekBar sec={42} duration={180} color="#7ad0ff" onSeek={() => undefined} playing testId="seek" />
              <TransportButtons playing color="#7ad0ff" onPrev={() => undefined} onToggle={() => undefined} onNext={() => undefined} testIds={{ toggle: 'tog' }} />
            </div>
          </FullscreenChrome>
        </div>
      )}
    </div>
  );
}
