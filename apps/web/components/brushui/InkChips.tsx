'use client';

import { useState } from 'react';
import { haptic } from '@/lib/brushui/haptics';
import { playSe } from '@/lib/brushui/sound';
import { pick } from '@/lib/brushui/sprites';
import { PLAIN_FACE } from '@/lib/brushui/tokens';
import { useUiTokens } from './BrushUi';
import { ScaledStroke } from './InkButton';

/**
 * Choice chips (client 2026-12-14): a row of short choices, each a small stroke of paint. The chosen one is painted in the
 * planet's light with night-ink words; the others are a dry scrape of night ink. A radio group (one) or a set (many):
 * arrow keys move, the screen reader hears which is chosen. Each choice keeps its own stroke (by its label).
 */
export interface InkChip {
  id: string;
  label: string;
}

export function InkChips({ chips, value, onChange, multi = false, label, wrap = true }: { chips: readonly InkChip[]; value: string | readonly string[]; onChange: (v: string | string[]) => void; multi?: boolean; label: string; wrap?: boolean }) {
  const t = useUiTokens();
  const chosen = new Set(Array.isArray(value) ? value : [value]);
  const [down, setDown] = useState<string | null>(null);
  const toggle = (id: string) => {
    playSe('tap');
    haptic('tap');
    if (!multi) return onChange(id);
    const next = new Set(chosen);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onChange([...next]);
  };
  return (
    <div
      role={multi ? 'group' : 'radiogroup'}
      aria-label={label}
      style={{ display: 'flex', flexWrap: wrap ? 'wrap' : 'nowrap', gap: 'calc(6px * var(--bu, 1)) calc(4px * var(--bu, 1))', overflowX: wrap ? undefined : 'auto', scrollbarWidth: 'none' }}
      onKeyDown={(e) => {
        if (multi || !['ArrowRight', 'ArrowLeft'].includes(e.key)) return;
        const i = chips.findIndex((c) => chosen.has(c.id));
        const n = chips[(i + (e.key === 'ArrowRight' ? 1 : chips.length - 1)) % chips.length];
        if (n) toggle(n.id);
      }}
    >
      {chips.map((c) => {
        const on = chosen.has(c.id);
        const h = 38;
        return (
          <button
            key={c.id}
            type="button"
            role={multi ? 'checkbox' : 'radio'}
            aria-checked={on}
            tabIndex={multi || on || (!chosen.size && c === chips[0]) ? 0 : -1}
            data-down={down === c.id ? '1' : undefined}
            className="bu-press"
            onPointerDown={() => setDown(c.id)}
            onPointerUp={() => setDown(null)}
            onPointerLeave={() => setDown(null)}
            onPointerCancel={() => setDown(null)}
            onClick={() => toggle(c.id)}
            style={{
              position: 'relative',
              flex: 'none',
              minHeight: `max(44px, calc(${h}px * var(--bu, 1)))`,
              padding: '0 calc(18px * var(--bu, 1))',
              border: 0,
              background: 'transparent',
              color: on ? t.textOnLight : t.text,
              fontFamily: PLAIN_FACE,
              fontWeight: on ? 800 : 700,
              fontSize: 'calc(14px * var(--bu, 1))',
              letterSpacing: '0.04em',
              cursor: 'pointer',
              transition: 'color 160ms',
            }}
          >
            <span aria-hidden style={{ position: 'absolute', left: '-8%', right: '-8%', top: '50%', height: `calc(${h}px * var(--bu, 1))`, transform: `translateY(-50%) rotate(${on ? -1 : 0.6}deg)`, pointerEvents: 'none' }}>
              <ScaledStroke sprite={on ? pick('slab', c.label) : pick('dry', c.label)} colour={on ? t.light : t.inkLift} h={h} opacity={on ? 1 : 0.9} />
            </span>
            <span style={{ position: 'relative', whiteSpace: 'nowrap' }}>{c.label}</span>
          </button>
        );
      })}
    </div>
  );
}
