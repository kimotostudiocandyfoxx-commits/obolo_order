'use client';

import type { GameView } from '@obolo/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { demoDocument } from '@/lib/player/gameDemo';

/**
 * Client 2026-12-07 (海王星のショー): a game playing its attract demo by itself on a cabinet's screen — the same sandbox as
 * GameFrame (sandbox="allow-scripts" only, srcdoc, the strict CSP), never touchable (the tap goes to the cabinet: play it
 * for real), silent. It fades in once the game says it is ready; until then, and if it never runs, what is under it (the
 * game's cover) stays. One at a time in the show: only the cabinet in front runs one.
 */
export function GameDemo({ game, className = '', testId = 'game-demo' }: { game: GameView; className?: string; testId?: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [state, setState] = useState<'loading' | 'ok' | 'broken'>('loading');
  const doc = useMemo(() => demoDocument(game), [game]);
  useEffect(() => {
    setState('loading');
    if (!doc) {
      setState('broken');
      return;
    }
    const onMsg = (e: MessageEvent) => {
      if (!ref.current || e.source !== ref.current.contentWindow) return;
      const d = e.data as { obolo?: string; type?: string } | null;
      if (!d || d.obolo !== 'game') return;
      if (d.type === 'ready') setState('ok');
      else if (d.type === 'error') setState('broken');
    };
    window.addEventListener('message', onMsg);
    const t = setTimeout(() => setState((s) => (s === 'loading' ? 'broken' : s)), 6000);
    return () => {
      window.removeEventListener('message', onMsg);
      clearTimeout(t);
    };
  }, [doc]);
  if (!doc || state === 'broken') return null;
  return (
    <iframe
      ref={ref}
      title={game.title}
      srcDoc={doc}
      sandbox="allow-scripts"
      referrerPolicy="no-referrer"
      allow=""
      tabIndex={-1}
      aria-hidden
      className={`pointer-events-none border-0 ${className}`}
      style={{ opacity: state === 'ok' ? 1 : 0, transition: 'opacity .45s ease' }}
      data-testid={testId}
      data-state={state}
    />
  );
}
