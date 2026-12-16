'use client';

import type { HomeWork, PlanetSongView } from '@obolo/shared';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { IslandRoom } from '@/components/player/IslandRoom';
import { MercuryRadioLayer } from '@/components/player/MercuryPlayer';
import { MiniBoat, SHIP_KEYFRAMES } from '@/components/player/ShipArt';
import { GestureHint } from '@/components/player/useGestures';
import { miniLookOf } from '@/lib/player/ship';
import { MercuryShow } from '@/components/player/MercuryShow';
import { castMercuryWorks, castOfWork } from '@/lib/planetTemplate/castWorks';
import type { HomePerson } from '@/lib/planetTemplate/people';
import { songQueue } from '@/lib/player/mercury';
import { radio, useRadio } from '@/lib/player/radio';
import { JellyFigure } from '@/components/mercury/JellyFigure';
import { HARBOUR_MINI_SCALE, PIER_PATH } from '@/lib/planetTemplate/mercury';
import type { TemplateHooks } from '../PlanetTemplateHome';
import type { OpenWork, WorkOpener } from '../WorkView';
import { SongStage } from './SongStage';
import m from './Mercury.module.css';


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

/**
 * a resident's island has all their songs (client 2026-12-05: their first and the further DJ songs), even when the home
 * only carries their newest one
 */
function islandWorks(works: HomeWork[]): HomeWork[] {
  const c = castOfWork(works.find((w) => castOfWork(w)?.planet === 'mercury'))?.cast;
  if (!c) return works;
  const all = castMercuryWorks(c, works[0]?.rel ?? 'stranger', works[0]?.flownAt ?? new Date().toISOString());
  const seen = new Set(works.map((w) => w.id));
  return [...works, ...all.filter((w) => !seen.has(w.id))];
}

/**
 * 水星's hooks for the common template (handoff 02): the opener (§2 / §3 / §4) and the beach (§4); the sky (06) is
 * planetHooks' (sky/skyKits.tsx). The numbers (seven ships on MSLOT, the sea only,
 * the pier at night) are lib/planetTemplate/config.ts.
 */
export function mercuryHooks(o: { load: (w: HomeWork) => Promise<PlanetSongView | null> }): TemplateHooks {
  return {
    opener: mercuryOpener(o.load),
    // client 2026-12-05 (production R48): a person's page on Mercury is their island (IslandRoom), never the old beach
    // client 2026-12-06 (水星の島への行き方): opened from the ship player, the island's ← reads 〔← 船にもどる〕 and brings
    // the player back with the song going on; from the home's name tag, 〔← 水星の海へ〕
    profileRoom: ({ person, people, onPick, onBack, heart, openShow }) => {
      const from = radio.islandFrom() === 'player' ? 'player' : 'home';
      return (
        <IslandRoom
          key={person.id}
          personId={person.id}
          name={person.name}
          mine={!!person.mine}
          works={islandWorks(person.works)}
          from={from}
          onBack={() => {
            radio.setIslandFrom(null);
            onBack();
            if (from === 'player') radio.show();
          }}
          strip={{ people: people.map((p) => ({ ...p, figure: miniLookOf(p.id, p.works[0]?.author, p.works[0] ?? null).src, works: islandWorks(p.works) })), onPick }}
          heart={heart}
          onShow={openShow}
        />
      );
    },
    nameTag: { mark: <IslandMark />, onTap: () => radio.setIslandFrom(null) },
    overlay: (
      <>
        <style>{SHIP_KEYFRAMES}</style>
        {/* the first two visits: how to reach an island (over the empty sky under the 水星 logo) */}
        <TagHint />
        <MercuryRadioLayer />
      </>
    ),
    // client 2026-12-07 (水星のショー): 船のパレード / 島めぐり — everyone's songs on the night sea
    show: ({ people, own, onOpenPerson, onClose, auto }) => <MercuryShow people={people} own={own} load={o.load} onOpenPerson={onOpenPerson} onClose={onClose} auto={auto} />,
    personFigure: mercuryJelly,
    useLeavers: usePlayedLeave,
  };
}

/**
 * the first two visits (client 2026-12-06): how to reach an island — over the empty sky under the 水星 logo (upright), at
 * the top middle over the far shore (sideways: the sea starts high there)
 */
function TagHint() {
  const [land, setLand] = useState<boolean | null>(null);
  useEffect(() => {
    const f = () => setLand(window.innerWidth > window.innerHeight * 1.2);
    f();
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  if (land == null) return null;
  return <GestureHint id="mercury-island-tag" text="名前をタップすると、その人の島に行けるよ" top={land ? 'max(10px, env(safe-area-inset-top))' : 'calc(max(12px, env(safe-area-inset-top)) + 58px)'} times={2} delayMs={1200} />;
}

/** the small island mark on a home name tag (client 2026-12-06): a mound, a palm, a line of sea */
function IslandMark() {
  return (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 18c2.8-2.6 5.8-3.8 9-3.8s6.2 1.2 9 3.8" />
      <path d="M12.6 14.4c-.2-3.6.4-6.4 1.8-8.6" />
      <path d="M14.4 5.8c-1.7-1.5-4-1.6-5.9-.5 2 .1 3.8.5 5.9.5zM14.4 5.8c1.3-1.7 3.6-2.2 5.6-1.2-2 .3-3.8.7-5.6 1.2zM14.4 5.8c-.6 2.1-2.4 3.4-4.5 3.7 1.3-1.5 2.7-2.7 4.5-3.7z" />
      <path d="M2.5 21.5h19" />
    </svg>
  );
}

/**
 * client 2026-12-05 (水星のホーム): everyone whose song was played (the one tapped, and the others ⏭ / a song ending picked)
 * sails away once the full player is closed — also later, while the songs go on under the mini-bar — so the home always
 * shows eight and new people keep sailing in
 */
function usePlayedLeave(leave: (ids: string[]) => void) {
  const r = useRadio();
  const told = useRef(new Set<string>());
  const leaveRef = useRef(leave);
  leaveRef.current = leave;
  useEffect(() => {
    if (!r.queue.length) {
      told.current.clear();
      return;
    }
    if (r.open) return;
    const ids = r.queue
      .slice(0, r.i + 1)
      .map((q) => q.maker.id)
      .filter((id) => !told.current.has(id));
    if (!ids.length) return;
    ids.forEach((id) => told.current.add(id));
    leaveRef.current(ids);
  }, [r.open, r.i, r.queue]);
}

/**
 * client 2026-12-05 (水星のホーム, decided): a person on the Mercury home is their MINI — a cute deformed version of their
 * player ship with them DJing at its booth (lib/player/ship miniLookOf), bobbing with a small wake and a soft glow of the
 * ship's light colour; the boat a little bigger than the chibi. Costs nothing per song.
 */
/** a home mini's width against the home's figure slot (104 px): HARBOUR_MINI_SCALE (client 2026-12-06: bigger than other planets' residents) */
export const HOME_SHIP_SCALE = HARBOUR_MINI_SCALE;

/** client 2026-12-16 (水星のクラゲ): a person on the home is a jelly with their mini riding it (components/mercury/JellyFigure) */
export function mercuryJelly(p: HomePerson, _i?: number, far?: boolean, fill?: boolean): ReactNode {
  if (fill) return <JellyFigure id={p.id} rider={p.jellyRider} far={far} fill />;
  return (
    <div className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2" style={{ width: `${JELLY_SCALE * 100}%` }}>
      <JellyFigure id={p.id} rider={p.jellyRider} far={far} />
    </div>
  );
}
export const JELLY_SCALE = 1.75;

export function mercuryShip(p: HomePerson, _i?: number, far?: boolean): ReactNode {
  const w = p.works[0];
  const delay = -((p.id.length * 7) % 30) / 10;
  return (
    <div className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2" style={{ width: `${HOME_SHIP_SCALE * 100}%` }}>
      <MiniBoat look={miniLookOf(p.id, w?.author, w)} className="w-full" testid="home-ship" delay={delay} far={far} />
    </div>
  );
}
