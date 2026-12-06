'use client';

import { useLayoutEffect, useRef } from 'react';
import { borrow, release, type MediaKind } from '@/lib/player/mediaPool';

type MediaEv = { currentTarget: HTMLMediaElement };
type Handler = (e: MediaEv) => void;
const EVENTS = {
  onPlay: 'play',
  onPause: 'pause',
  onTimeUpdate: 'timeupdate',
  onLoadedMetadata: 'loadedmetadata',
  onCanPlay: 'canplay',
  onEnded: 'ended',
  onError: 'error',
} as const;
type Handlers = Partial<Record<keyof typeof EVENTS, Handler>>;

/**
 * A <video> / <audio> that is really one of the page's kept elements (lib/player/mediaPool.ts), already unlocked for
 * sound by the first tap — so an iPhone plays the film's sound even though it starts long after that tap.
 */
export function PooledMedia({
  kind,
  src,
  poster,
  loop,
  muted,
  className,
  mediaRef,
  ...on
}: {
  kind: MediaKind;
  src: string;
  poster?: string;
  loop?: boolean;
  muted?: boolean;
  className?: string;
  mediaRef?: { current: HTMLMediaElement | null };
} & Handlers) {
  const host = useRef<HTMLDivElement>(null);
  const el = useRef<HTMLMediaElement | null>(null);
  const handlers = useRef<Handlers>(on);
  handlers.current = on;

  useLayoutEffect(() => {
    const m = borrow(kind);
    el.current = m;
    if (mediaRef) mediaRef.current = m;
    m.className = className ?? '';
    m.preload = 'auto';
    host.current?.appendChild(m);
    const offs = (Object.keys(EVENTS) as (keyof typeof EVENTS)[]).map((k) => {
      const f = () => handlers.current[k]?.({ currentTarget: m });
      m.addEventListener(EVENTS[k], f);
      return () => m.removeEventListener(EVENTS[k], f);
    });
    return () => {
      for (const off of offs) off();
      if (mediaRef && mediaRef.current === m) mediaRef.current = null;
      el.current = null;
      release(kind, m);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  useLayoutEffect(() => {
    const m = el.current;
    if (!m) return;
    if (m.getAttribute('src') !== src) m.src = src;
  }, [src]);
  useLayoutEffect(() => {
    const m = el.current;
    if (!m) return;
    if (m instanceof HTMLVideoElement) {
      if (poster) m.poster = poster;
      else m.removeAttribute('poster');
    }
    m.loop = !!loop;
    m.muted = !!muted;
    m.className = className ?? '';
  }, [poster, loop, muted, className]);

  return <div ref={host} className="contents" />;
}
