'use client';

import { useState } from 'react';
import { playSe } from '@/lib/brushui/sound';

/**
 * The ONE 推す heart of every 推しの〜 (moved out of Jupiter's OshiTreeRoom, same look): top right, an icon, no words. It is the only control a 推しの〜 has besides the way out.
 * The colours are Jupiter's; a planet may pass its own paper and ink.
 */
export function Heart({ on, onPush, scale = 1, top = 'max(12px, env(safe-area-inset-top))', paper = '#fff6de', ink = '#6b4a2e', shade = '#d9c49a', testid = 'oshi-heart' }: { on: boolean; onPush: () => void; /** HUD scale on big screens (components/interior/ui hudScale) */ scale?: number; top?: string; paper?: string; ink?: string; shade?: string; testid?: string }) {
  const [pop, setPop] = useState(0);
  return (
    <button data-ui aria-label={on ? '推すのをやめる' : '推す'} onPointerDown={(e) => e.stopPropagation()} onClick={() => { playSe(on ? 'cancel' : 'confirm'); setPop((n) => n + 1); onPush(); }} data-testid={testid} data-on={on ? '1' : '0'} style={{ position: 'absolute', top, right: 12, transform: `scale(${scale})`, transformOrigin: '100% 0', width: 48, height: 48, borderRadius: 99, background: paper, border: `2px solid ${on ? '#e08a74' : `${ink}22`}`, boxShadow: `0 2px 0 ${shade}`, display: 'grid', placeItems: 'center', padding: 0, pointerEvents: 'auto' }}>
      <style>{'@keyframes pz-heart{0%{transform:scale(1)}40%{transform:scale(1.3)}100%{transform:scale(1)}}@media (prefers-reduced-motion: reduce){[data-heart]{animation:none!important}}'}</style>
      <svg key={pop} data-heart width="28" height="28" viewBox="0 0 24 24" style={{ animation: pop ? 'pz-heart .4s both' : 'none' }} aria-hidden>
        <path d="M12 20.6C5.2 15.6 3 12.2 3 9.2 3 6.6 5 4.8 7.4 4.8c1.9 0 3.5 1 4.6 2.7 1.1-1.7 2.7-2.7 4.6-2.7C19 4.8 21 6.6 21 9.2c0 3-2.2 6.4-9 11.4z" fill={on ? '#f08a73' : '#fff6de'} stroke={on ? '#c4573f' : ink} strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
