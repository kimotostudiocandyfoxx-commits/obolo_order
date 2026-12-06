'use client';

import type { FigureWings, HomeWork } from '@obolo/shared';
import type { ReactNode } from 'react';
import type { HomePerson } from '@/lib/planetTemplate/people';
import { useGestures } from '@/components/player/useGestures';
import s from './PlanetTemplate.module.css';
import { PooledMedia } from '@/components/player/PooledMedia';

/** what a planet's opener gets: the person tapped, the work to show, how to close it, how to go to their profile */
export interface OpenWork {
  person: HomePerson;
  work: HomeWork;
  /** in the play view (it closes by itself; no background of its own) */
  inPlay?: boolean;
  /** where it was opened: tapped on the home, in the play view (▶), from a profile */
  where?: 'home' | 'play' | 'profile';
  /** tapped on the home: where the figure was (px) and its size, so it can come to the front from there */
  from?: { x: number; y: number; size: number; flip?: boolean } | null;
  /** the figure's picture as it floats (its figure, or the planet's stand-in) */
  figure?: string | null;
  close: () => void;
  /** the play view waits for this when the planet shows a work until it has finished (Mercury: the whole song) */
  onDone?: () => void;
  openProfile: (personId: string) => void;
  /** everyone on the home with their works (Mercury's player queues their songs, client 2026-12-04) */
  people?: readonly HomePerson[];
}
/**
 * per planet: how a floating figure is drawn (`src`: its picture; `i`: its running number; `fill`: fill its box; `wings`:
 * where the member's own figure is cut into wings and body, none for a stand-in). Jupiter: wings that flap (03 §1)
 */
export type FigureSlot = (o: { src: string; i: number; fill?: boolean; wings?: FigureWings | null }) => ReactNode;

/** 3-2 per planet: how a work opens (02〜: the scroll on Jupiter, the CD and lyrics on Mercury, the kororin popping on Saturn …) */
export type WorkOpener = (o: OpenWork) => ReactNode;

const isPicture = (w: HomeWork) => w.kind === 'jupiter_post' || /\.(webp|png|jpe?g|gif)(\?|$)/i.test(w.url ?? '');
const playable = (w: HomeWork) => !!w.url && !w.url.startsWith('tts:') && !isPicture(w);

/**
 * The default opener (until the planet's own comes): the work's picture or words big in the middle, its title, and
 * 「by 名前」 — tapping the name opens that person's profile (3-5). Anywhere else closes it. A voice / song / show plays.
 */
export const defaultOpener: WorkOpener = (o) => <DefaultOpen key={o.work.id} {...o} />;

function DefaultOpen({ person, work, inPlay, close, openProfile }: OpenWork) {
  const pic = work.thumbUrl || (isPicture(work) ? work.url : null);
  // the shared gestures (client 2026-12-06): a tap or a swipe down closes, a double tap cheers; in ▶ it closes by itself
  const g = useGestures({ onTap: close, onClose: close, onCheer: () => undefined }, { off: !!inPlay });
  return (
    <div className={`${s.work} ${inPlay ? s.inPlay : ''} touch-manipulation`} {...g.bind} data-testid="work-view">
      {pic && <div className={s.workArt} style={{ backgroundImage: `url(${pic})` }} />}
      {work.title && <div className={s.workTitle}>{work.title}</div>}
      {!pic && work.text && <div className={s.workWords}>{work.text}</div>}
      <button
        type="button"
        className={s.by}
        onClick={(e) => {
          e.stopPropagation();
          openProfile(person.id);
        }}
      >
        by {person.name}
      </button>
      {playable(work) && <PooledMedia kind="audio" src={work.url!} autoPlay />}
      {!inPlay && person.figure && <img className={s.whoFig} src={person.figure} alt="" draggable={false} />}
      {g.hearts}
    </div>
  );
}
