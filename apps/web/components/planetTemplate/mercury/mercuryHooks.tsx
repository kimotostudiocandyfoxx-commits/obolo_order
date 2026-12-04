'use client';

import type { HomeWork, PlanetSongView } from '@obolo/shared';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MercuryRadioLayer } from '@/components/player/MercuryPlayer';
import { ShipArt, SHIP_KEYFRAMES } from '@/components/player/ShipArt';
import { djOf, shipLookOf } from '@/lib/player/ship';
import type { HomePerson } from '@/lib/planetTemplate/people';
import { songQueue } from '@/lib/player/mercury';
import { radio, useRadio } from '@/lib/player/radio';
import { PIER_PATH, SHIP_FRONT } from '@/lib/planetTemplate/mercury';
import type { TemplateHooks } from '../PlanetTemplateHome';
import type { ProfileMiddleSlot } from '../Profile';
import type { OpenWork, WorkOpener } from '../WorkView';
import { SongStage } from './SongStage';
import m from './Mercury.module.css';

/** a second tap closes (not the tap that opened it: the prototype waits 0.5 s) */
const CLOSE_AFTER_MS = 500;
/** the ship sails off to your island as it closes (popSh's close: MISLE, ×0.2, 0.35 s) */
const ISLAND = { x: 0.78, y: 0.56 };
const CLOSING_MS = 380;

/**
 * Client 2026-12-04: a ship tapped on the home opens the song player (components/player/MercuryPlayer) — its song first,
 * then 推し's, ダチ's and the others' (lib/player/mercury songQueue). The work stays open while the player shows; closed
 * (〔もどる〕), the work closes and the song goes on under the home's mini-bar.
 */
function ShipPlayer({ o, load }: { o: OpenWork; load: (w: HomeWork) => Promise<PlanetSongView | null> }) {
  const r = useRadio();
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    radio.start(songQueue(o.people ?? [o.person], { work: o.work, maker: { id: o.person.id, name: o.person.name, rel: o.person.rel } }), load, o.openProfile);
  }, [o, load]);
  const shut = useRef(o.close);
  shut.current = o.close;
  useEffect(() => {
    if (started.current && !r.open) shut.current();
  }, [r.open]);
  return null;
}

/** ▶'s view and the beach play their own song: the player's is stopped first */
function StopRadio() {
  useEffect(() => radio.stop(), []);
  return null;
}

/** 02 §2 (the home's until 2026-12-04): a ship tapped — it comes to the front, bigger; the disc, lyrics, title and the song */
export function ShipOpen({ o, load }: { o: OpenWork; load: (w: HomeWork) => Promise<PlanetSongView | null> }) {
  const [t0] = useState(() => performance.now());
  const [at, setAt] = useState<'from' | 'front' | 'gone'>(o.from ? 'from' : 'front');
  useEffect(() => {
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setAt('front')));
    return () => cancelAnimationFrame(id);
  }, []);
  const close = () => {
    if (performance.now() - t0 < CLOSE_AFTER_MS || at === 'gone') return;
    setAt('gone');
    setTimeout(o.close, CLOSING_MS);
  };
  const pos =
    at === 'from' && o.from
      ? `translate3d(${o.from.x}px, ${o.from.y}px, 0) scale(${o.from.size})`
      : at === 'gone'
        ? `translate3d(${ISLAND.x * 100}cqw, ${ISLAND.y * 100}cqh, 0) scale(0.2)`
        : `translate3d(${SHIP_FRONT.x * 100}cqw, ${SHIP_FRONT.y * 100}cqh, 0) scale(${SHIP_FRONT.size})`;
  return (
    <div className={m.open} onClick={close} data-testid="work-view" data-closing={at === 'gone' ? '1' : '0'}>
      {at !== 'gone' && <SongStage work={o.work} load={load} place="home" loop />}
      {o.figure && (
        <div className={`${m.ship} ${at === 'front' ? m.bob : ''}`} style={{ transform: pos, opacity: at === 'gone' ? 0 : 1 }} data-testid="front-ship">
          <img src={o.figure} alt="" draggable={false} />
        </div>
      )}
    </div>
  );
}

/** 02 §4: a record from the beach plays where you are (the disc, the title, the lyrics); a tap closes it */
function ProfileOpen({ o, load }: { o: OpenWork; load: (w: HomeWork) => Promise<PlanetSongView | null> }) {
  const [t0] = useState(() => performance.now());
  return (
    <div className={`${m.open} ${m.clear}`} onClick={() => performance.now() - t0 > 300 && o.close()} data-testid="work-view">
      <SongStage work={o.work} load={load} place="profile" loop titleMs={1400} />
    </div>
  );
}

/** Mercury's opener: tapped on the sea, from the beach, or in the play view (the ship there is the play view's own) */
export function mercuryOpener(load: (w: HomeWork) => Promise<PlanetSongView | null>): WorkOpener {
  const MercuryOpen: WorkOpener = (o) => {
    if (o.where === 'play')
      return (
        <>
          <StopRadio />
          <SongStage key={o.work.id} work={o.work} load={load} place="play" loop={false} startMs={0} titleMs={PIER_PATH.titleMs} onEnd={o.onDone} />
        </>
      );
    if (o.where === 'profile')
      return (
        <>
          <StopRadio />
          <ProfileOpen key={o.work.id} o={o} load={load} />
        </>
      );
    return <ShipPlayer key={o.work.id} o={o} load={load} />;
  };
  return MercuryOpen;
}

/** 02 §4 the beach: the person's records standing on stands in a row (scroll sideways); the one playing spins */
export const mercuryBeach: ProfileMiddleSlot = ({ person, open, current }) =>
  person.works.length ? (
    <div className={m.beach} data-testid="beach">
      {person.works.map((w, j) => {
        const d = 128 + (j % 3) * 20;
        return (
          <button key={w.id} type="button" className={`${m.rec} ${current === w.id ? m.on : ''}`} onClick={() => open(w)} aria-label={w.title || 'きょく'}>
            <span className={m.dk} style={{ width: d, height: d, backgroundImage: w.thumbUrl ? `url(${w.thumbUrl})` : undefined }} />
            <span className={m.stand} />
            <span className={m.t2}>{w.title}</span>
          </button>
        );
      })}
    </div>
  ) : (
    <div className={m.none}>まだ、ここには曲がないよ</div>
  );

/**
 * 水星's hooks for the common template (handoff 02): the opener (§2 / §3 / §4) and the beach (§4); the sky (06) is
 * planetHooks' (sky/skyKits.tsx). The numbers (seven ships on MSLOT, the sea only,
 * the pier at night) are lib/planetTemplate/config.ts.
 */
export function mercuryHooks(o: { load: (w: HomeWork) => Promise<PlanetSongView | null> }): TemplateHooks {
  return {
    opener: mercuryOpener(o.load),
    profileMiddle: mercuryBeach,
    overlay: (
      <>
        <style>{SHIP_KEYFRAMES}</style>
        <MercuryRadioLayer />
      </>
    ),
    personFigure: mercuryShip,
  };
}

/**
 * client 2026-12-04: a person on the Mercury home is their ship — the same as in the song player (their day-2 planet's
 * ship in their colour), small, with their DJ figure at the booth and their newest song's jacket on the sail; costs
 * nothing per song (no picture is painted for it)
 */
/** a home ship's width against the home's figure slot (104 px): ×1.4 ≈ 145 px at the middle lane on a phone */
export const HOME_SHIP_SCALE = 1.4;

export function mercuryShip(p: HomePerson): ReactNode {
  const w = p.works[0];
  const dj = w ? djOf({ work: w, maker: { id: p.id, name: p.name, rel: p.rel } }) : djOf({ work: { id: '', author: { id: p.id, name: p.name } } as HomeWork, maker: { id: p.id, name: p.name, rel: p.rel } });
  // client 2026-12-04: bigger than the home's figure slot (a few ships readable on a phone; the lanes' sizes keep the depth)
  return (
    <div className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2" style={{ width: `${HOME_SHIP_SCALE * 100}%` }}>
      <ShipArt look={shipLookOf(p.id, w?.author)} jacket={w?.thumbUrl ?? null} dj={dj} className="w-full" testid="home-ship" />
    </div>
  );
}
