'use client';

import type { HomeWork } from '@obolo/shared';
import { useState } from 'react';
import { getApi } from '@/lib/api';
import { Theater } from './Theater';
import { PillGlyph } from './controls/GlowPill';

/**
 * M-R412 (client 2026-12-04): everyone has one theater on their profile — 「〇〇のシアター」 (one's own: マイシアター).
 * Client 2026-12-05 (phase 2): it opens their flying theater room (TheaterRoom) — their films as posters, one tapped plays
 * on the room's square screen; no warp (the warp is for a UFO tapped on the Mars home). `works` given (a home's profile already has them): played as they
 * are; none: loaded (GET /planet-home/mars/person/:id).
 */
export function MyTheaterButton({ personId, name, mine = false, works, className = '' }: { personId: string; name: string; mine?: boolean; works?: readonly HomeWork[]; className?: string }) {
  const [list, setList] = useState<readonly HomeWork[] | null>(null);
  const [empty, setEmpty] = useState(false);
  const [busy, setBusy] = useState(false);
  const label = mine ? 'マイシアター' : `${name}のシアター`;
  const open = async () => {
    if (busy) return;
    let ws = works ?? null;
    if (!ws) {
      setBusy(true);
      try {
        ws = (await getApi().planetPerson('mars', personId)).works;
      } catch {
        ws = [];
      } finally {
        setBusy(false);
      }
    }
    if (!ws.length) {
      setEmpty(true);
      setTimeout(() => setEmpty(false), 2400);
      return;
    }
    setList(ws);
  };
  return (
    <>
      <button
        type="button"
        className={className || 'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-pink-300/60 bg-pink-500/20 px-3.5 py-1.5 text-xs font-black text-pink-100'}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          void open();
        }}
        data-testid="my-theater"
      >
        <PillGlyph kind="theater" size={15} />
        <span>{label}</span>
      </button>
      {empty && (
        <span className="ml-2 text-xs text-white/70" data-testid="my-theater-empty">
          まだ、上映する作品がありません
        </span>
      )}
      {list && <Theater work={null} maker={name} personId={personId} mine={mine} more={list} warp={false} onBack={() => setList(null)} />}
    </>
  );
}
