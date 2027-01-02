'use client';
import { useEffect } from 'react';
import { PlazaShow, useShow } from '@/components/planet/plaza/PlazaShow';
import type { ShowPool } from '@/lib/planet/plaza/show';
import { tintOfGame } from './closedShellThumb';
import { genreOf } from '@/lib/neptune/config';
import { readGame } from '@/lib/neptune/work';
import type { NeptuneGame } from '@/lib/neptune/types';
import { ShellConsole } from './ShellConsole';

/**
 * Showtime at Neptune (the shared rules in lib/planet/plaza/show.ts): the rider sits on the bench of an oshi place (or at My Bubble's door) and the fresh games come one after another, each as an OPEN shell playing its silent demo; tap = keep and next,
 * swipe aside = next, swipe down = stand up. The way of sitting and the big view are Neptune's; everything else is the shared layer.
 */
export function NeptuneShow({ pool, avatar, manual, onStood, onMaker }: { pool: ShowPool<NeptuneGame>; avatar?: { animal: string; colour: string; look?: string | null }; manual?: boolean; onStood: () => void; onMaker?: (g: NeptuneGame) => void }) {
  const show = useShow<NeptuneGame>({ works: pool, read: readGame });
  useEffect(() => { show.seated(); }, [show]);
  const phase = show.state().phase;
  useEffect(() => { if (phase === 'exiting') { show.stood(); onStood(); } }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div data-testid="neptune-show" style={{ position: 'absolute', inset: 0, zIndex: 7 }}>
      <PlazaShow show={show} onMaker={onMaker}>
        {(w) => <ShellConsole key={w.id} show tint={tintOfGame(w, (g) => genreOf(g)?.hex)} avatar={avatar} game={w} manual={manual} onClose={() => undefined} />}
      </PlazaShow>
    </div>
  );
}
