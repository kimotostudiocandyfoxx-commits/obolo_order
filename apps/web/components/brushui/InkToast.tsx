'use client';

import { useEffect, useState } from 'react';
import { playSe } from '@/lib/brushui/sound';
import { pick } from '@/lib/brushui/sprites';
import { PLAIN_FACE } from '@/lib/brushui/tokens';
import { useUiTokens } from './BrushUi';
import { ScaledStroke } from './InkButton';

/**
 * A short note at the top of the screen, written on one long brush stroke (client 2026-12-14). It inks in from the left,
 * stays a moment (longer for longer words) and lifts off to the right. Call inkToast('しまったよ') from anywhere; one
 * <InkToastHost /> inside the kit's root shows them (at most two at once; a third waits).
 */
type Toast = { id: number; text: string; tone: 'ink' | 'light'; ms: number };
const listeners = new Set<(t: Toast) => void>();
let seq = 0;

/** how long a note stays: 1.8 s plus 70 ms a character, at most 5 s */
export const toastMs = (text: string) => Math.min(5000, 1800 + 70 * [...text].length);

export function inkToast(text: string, o: { tone?: 'ink' | 'light'; ms?: number } = {}): void {
  const t: Toast = { id: ++seq, text, tone: o.tone ?? 'ink', ms: o.ms ?? toastMs(text) };
  for (const l of listeners) l(t);
}

export function InkToastHost() {
  const [list, setList] = useState<(Toast & { out?: boolean })[]>([]);
  useEffect(() => {
    const on = (t: Toast) => {
      playSe('toast');
      setList((l) => [...l, t].slice(-2));
      setTimeout(() => setList((l) => l.map((x) => (x.id === t.id ? { ...x, out: true } : x))), t.ms);
      setTimeout(() => setList((l) => l.filter((x) => x.id !== t.id)), t.ms + 300);
    };
    listeners.add(on);
    return () => void listeners.delete(on);
  }, []);
  return (
    <div aria-live="polite" style={{ position: 'fixed', left: 0, right: 0, top: 'calc(env(safe-area-inset-top) + 14px * var(--bu, 1))', zIndex: 80, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'calc(6px * var(--bu, 1))', pointerEvents: 'none' }}>
      {list.map((t) => (
        <ToastLine key={t.id} t={t} />
      ))}
    </div>
  );
}

function ToastLine({ t }: { t: Toast & { out?: boolean } }) {
  const k = useUiTokens();
  const h = 46;
  const paint = t.tone === 'light' ? k.light : k.ink;
  const words = t.tone === 'light' ? k.textOnLight : k.text;
  return (
    <div className={t.out ? 'bu-ink-out' : 'bu-ink-in'} role="status" style={{ position: 'relative', maxWidth: 'min(92vw, calc(460px * var(--bu, 1)))', padding: 'calc(10px * var(--bu, 1)) calc(30px * var(--bu, 1))', color: words, fontFamily: PLAIN_FACE, fontWeight: 700, fontSize: 'calc(14px * var(--bu, 1))', letterSpacing: '0.04em', lineHeight: 1.45, textAlign: 'center' }}>
      <span aria-hidden style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: `calc(${h}px * var(--bu, 1))`, transform: 'translateY(-50%) rotate(-0.6deg)' }}>
        <ScaledStroke sprite={pick('band', t.text)} colour={paint} h={h} opacity={t.tone === 'light' ? 1 : 0.9} />
      </span>
      <span style={{ position: 'relative' }}>{t.text}</span>
    </div>
  );
}
