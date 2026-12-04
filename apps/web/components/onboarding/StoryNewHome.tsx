'use client';

import { demoGame, spellFrom, type GameView, type HomePlanet, type HomeWork, type Me } from '@obolo/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PlanetTemplateHome, type HomeEvent, type TemplateMe } from '@/components/planetTemplate/PlanetTemplateHome';
import { planetHooks } from '@/components/planetTemplate/planetHooks';
import type { Work as AtelierWork } from '@/components/atelier/work';
import { dachiWorksOn, inviterWorkOn } from '@/lib/planetTemplate/inviterWork';
import { getApi } from '@/lib/api';
import { lookOfMe, ownFigure } from '@/lib/planetTemplate/people';
import { samplePast } from '@/lib/planetTemplate/saturn';
import { sampleSky, songOf } from '@/lib/planetTemplate/sky';
import { storyHome, type StoryCastInput, type StoryPlace, type StoryPlanet } from '@/lib/planetTemplate/storyCast';
import { grooveRides, ridePopMs, VOICE_AFTER_POP_MS } from '@/lib/planetTemplate/saturn';
import { ownBack } from '@/lib/talk/ownBack';

const KIND: Record<StoryPlanet, AtelierWork['kind']> = { saturn: 'voice', jupiter: 'art', mercury: 'song', mars: 'video', venus: 'radio', pluto: 'novel', neptune: 'game', uranus: 'goods' };

/** {neo}'s own work of this morning (made in the day's atelier step) for their place: its words, title and picture */
export function storyOwnWork(planet: StoryPlanet, works: readonly AtelierWork[], kororinWords?: string): StoryCastInput['own'] {
  const w = [...works].reverse().find((x) => x.kind === KIND[planet] && x.status === 'ready');
  const image = w?.image ?? w?.poster ?? null;
  return { text: planet === 'saturn' ? (kororinWords ?? w?.text) : undefined, title: w?.title, image: image && /^(https?:|\/|data:|blob:)/.test(image) ? image : null };
}

const sampleGame = async (w: HomeWork): Promise<GameView> => {
  const tags = spellFrom('game', w.title ?? '');
  const g = demoGame(tags);
  const at = new Date().toISOString();
  return { id: w.id, title: w.title || g.title, howTo: g.howTo, tags, version: 0, code: g.code, home: 'neptune', createdAt: at, updatedAt: at };
};

/**
 * Story days 3–10 on the NEW planet homes (story session M-R330, days 8–10: M-R343; shown only when the planet's switch is on): the
 * planet's common home full screen with the people the script names (lib/planetTemplate/storyCast) — nothing is loaded
 * from the feed and nothing is written; the sky is the sample's (two fingers pinch up to it, a place is landed on, ♡).
 *  - `until: 'next'`: touch what came around (tap opens, drag throws, ▶ at the top right); 〔次へ〕 goes on.
 *  - `until: 'door'`: the script's 「扉をタップする」 — 〔次へ〕 appears once {neo}'s own place was opened.
 * {neo} is the visitor: their own figure on the planet when they have one (GET /me), else the sample's.
 */
export function StoryNewHome({
  planet,
  place,
  until,
  pops = 6,
  neo,
  inviter,
  sent,
  own,
  onDone,
}: {
  planet: StoryPlanet;
  place: StoryPlace;
  until: 'next' | 'door' | 'cypher';
  /** with `cypher`: about how many to pop on the home, then to hear in the cypher (D04-S003) */
  pops?: number;
  neo: string;
  inviter?: string;
  sent: boolean;
  own?: StoryCastInput['own'];
  onDone: () => void;
}) {
  // the inviter's real work of this planet (story 2026-11-28): they are a ダチ from day 3 on — their newest work flown
  // here is asked for; none (or not a ダチ yet, or the demo): that spot stays empty. Never a sample in their name.
  // オボロカード (client 2026-11-29): the other real ダチ come the same way, after the inviter (real friends first)
  const [inviterWork, setInviterWork] = useState<HomeWork | null>(null);
  const [dachiWorks, setDachiWorks] = useState<HomeWork[]>([]);
  useEffect(() => {
    // M-R386 (client 2026-12-01): the first Saturn visit (D04-S003, the cypher) — the inviter (a ダチ since day 2) comes
    // first with their newest kororin when they have flown one; none: the home as usual
    if (until === 'cypher' && planet === 'saturn') {
      let live = true;
      void inviterWorkOn(getApi(), 'saturn', inviter).then((w) => live && setInviterWork(w));
      return () => {
        live = false;
      };
    }
    if (place !== 'neo') return;
    let live = true;
    void dachiWorksOn(getApi(), planet as HomePlanet, inviter).then((r) => {
      if (!live) return;
      setInviterWork(r.inviter);
      setDachiWorks(r.others);
    });
    return () => {
      live = false;
    };
  }, [planet, place, inviter, until]);
  const [who, setWho] = useState<Me | null>(null);
  useEffect(() => {
    let live = true;
    getApi()
      .me()
      .then((m) => live && setWho(m))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  // client 2026-12-04: {neo}'s own figure on their own flown work too (never the sample person's)
  const ownLook = lookOfMe(who, planet as HomePlanet);
  const ownFig = planet === 'saturn' ? ownLook.chibi : ownLook.figure;
  const ownBall = planet === 'saturn' ? ownFigure(who?.planetFigures, 'saturn') : null;
  const view = useMemo(() => storyHome(planet, place, { neo, inviter, inviterWork, dachiWorks, sent, own, ownFigure: ownFig, ownBall }), [planet, place, neo, inviter, inviterWork, dachiWorks, sent, own?.text, own?.title, own?.image, ownFig, ownBall]); // eslint-disable-line react-hooks/exhaustive-deps
  const p = planet as HomePlanet;
  const me = useMemo<TemplateMe>(() => {
    // the resident's place: no figure of {neo}'s there (the place's own picture stands); {neo}'s place: their figure
    const mine = place === 'neo';
    const look = lookOfMe(who, p);
    return {
      name: view.owner.name,
      // client 2026-12-04: {neo}'s own look only — never the sample person (lookOfMe: their figure, else their look)
      ...look,
      figure: mine ? look.figure : null,
      back: ownBack(who), // client 2026-12-03: their own back only (lib/talk/ownBack.ts)
      standIn: null,
    };
  }, [view.owner.name, who, p, place]);
  // M-R369 (client 2026-11-30): {neo}'s own record holds only what they made and flew — never the sample's pile
  const hooks = useMemo(() => planetHooks(p, { load: (w) => songOf(null, w), sky: sampleSky(p), me, past: async (x) => (x.works.length || x.mine ? x.works : samplePast(x)), game: sampleGame }), [p, me]);

  const [door, setDoor] = useState(false);
  const done = useRef(false);
  const go = () => {
    if (done.current) return;
    done.current = true;
    onDone();
  };
  // M-R366 (D04-S003, until 'cypher'): client 2026-12-01 — no hand any more, words only: 「コロリンをタップしてみよう」
  // until the first pop; after about `pops` pops the words point at ▶; ▶ starts the cypher and once about `pops`
  // kororins have sung in it the story goes on by itself
  const [popped, setPopped] = useState(0);
  const [cypher, setCypher] = useState(false);
  const cypherAt = useMemo(() => {
    // the cypher's kororins (everyone but {neo}'s own) ride in the groove's order: when the `pops`-th has said its words
    const n = Math.max(1, view.around.length);
    const k = Math.min(pops, n);
    const at = grooveRides(n)
      .map(ridePopMs)
      .sort((a, b) => a - b)[k - 1];
    return at + VOICE_AFTER_POP_MS + 2600;
  }, [view.around.length, pops]);
  useEffect(() => {
    if (until !== 'cypher' || !cypher) return;
    const t = setTimeout(go, cypherAt);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cypher, cypherAt, until]);
  const onEvent = (e: HomeEvent, id?: string) => {
    if (e === 'profile' && id === view.owner.id) setDoor(true);
    if (e === 'open') setPopped((n) => n + 1);
    if (e === 'play') setCypher(true);
  };
  if (until === 'cypher')
    return (
      <div className="absolute inset-0 z-[40] overflow-hidden bg-[#04050d]" data-testid={`story-new-home-${planet}-${place}`} data-planet-home="new" data-popped={popped} data-cypher={cypher ? '1' : '0'}>
        <PlanetTemplateHome key={`${planet}-${place}`} planet={p} view={view} me={me} hooks={hooks} onEvent={onEvent} firstVisit lead={inviterWork?.author.id} />
        {/* client 2026-12-01: words only (the animated hand is gone) — first the kororins, then ▶ (top right) */}
        {!cypher && (popped === 0 || popped >= pops) && (
          <div className="pb-safe pointer-events-none absolute bottom-6 left-1/2 z-[210] -translate-x-1/2 whitespace-nowrap rounded-full bg-black/60 px-4 py-2 text-sm font-black text-white shadow" data-testid={popped === 0 ? 'hint-pop' : 'hint-play'}>
            {popped === 0 ? 'コロリンをタップしてみよう' : '右上の ▶ をタップしてみよう'}
          </div>
        )}
      </div>
    );
  const ready = until === 'next' || door;
  return (
    <div className="absolute inset-0 z-[40] overflow-hidden bg-[#04050d]" data-testid={`story-new-home-${planet}-${place}`} data-planet-home="new">
      <PlanetTemplateHome key={`${planet}-${place}`} planet={p} view={view} me={me} hooks={hooks} onEvent={onEvent} />
      {ready ? (
        <button onClick={go} data-testid="story-home-next" className="pt-safe absolute right-3 top-[104px] z-[200] rounded-full bg-white/90 px-5 py-2 text-sm font-black text-[#2a1630] shadow">
          次へ
        </button>
      ) : (
        <div className="pb-safe pointer-events-none absolute bottom-4 left-1/2 z-[200] -translate-x-1/2 whitespace-nowrap rounded-full bg-black/55 px-4 py-1.5 text-xs font-bold text-white" data-testid="story-home-hint">
          {view.owner.name}の場所をタップ
        </div>
      )}
    </div>
  );
}
