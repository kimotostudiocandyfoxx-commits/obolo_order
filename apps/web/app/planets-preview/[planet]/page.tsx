'use client';

import { isHomePlanet, shipSceneOf, type HomePlanet } from '@obolo/shared';
import { useParams, useSearchParams } from 'next/navigation';
import { Fragment, Suspense } from 'react';
import { VinylDisc } from '@/components/player/VinylDisc';
import type { DiscCenter, DiscEffects } from '@/lib/player/vinyl';
import { LivePlanetHome } from '@/components/planetTemplate/LivePlanetHome';
import { IslandRoom } from '@/components/player/IslandRoom';
import { Theater } from '@/components/player/Theater';
import { TheaterRoom } from '@/components/player/TheaterRoom';
import { marsColourOfWork, marsRiderPicture } from '@/lib/player/marsRoom';
import { CAST_WORKS, castMercuryWorks, castWork } from '@/lib/planetTemplate/castWorks';
import { Place } from '@/components/player/Place';
import { PlayShow } from '@/components/planetTemplate/PlayShow';
import { SaturnRecordPlace } from '@/components/player/SaturnRecord';
import { EndCard, IdleScreen, SCREEN_KEYFRAMES, Warp } from '@/components/player/stage';
import { STAGE, type StagePlanet, type WarpShape } from '@/lib/player/stage';
import { useEffect, useState } from 'react';

/** the shared stage's parts (step 2): a warp that loops in a planet's shape, the idle screen and the end card of every planet */
function StagePreview({ part, shape, planet }: { part: string; shape: WarpShape; planet: StagePlanet }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (part !== 'warp') return;
    const id = setInterval(() => setN((k) => k + 1), 1600);
    return () => clearInterval(id);
  }, [part]);
  const fig = '/planets/sample/fig-venus-gari.webp';
  if (part === 'warp') return <main className="fixed inset-0 bg-[#0b0618]"><Warp key={n} dir="in" ms={950} from={{ x: 30, y: 420, w: 140, h: 200 }} picture={fig} glow="#ff7ad9" shape={shape} testId="stage" /></main>;
  const planets = Object.keys(STAGE) as StagePlanet[];
  if (part === 'idle')
    return (
      <main className="grid min-h-svh grid-cols-2 gap-3 bg-[#070b1d] p-3 sm:grid-cols-4" data-testid="stage-idle">
        <style>{SCREEN_KEYFRAMES}</style>
        {planets.flatMap((p) => [true, false].map((j) => (
          <div key={`${p}-${j}`} className="flex flex-col items-center gap-1 text-[11px] text-white/80">
            <div className="relative aspect-square w-full overflow-hidden rounded-lg">
              <IdleScreen size={180} jacket={j ? '/planets/cast/gari/jacket.webp' : null} title="ガリガリ・ラブ" glow="#ff7ad9" planet={p} beam={p === 'mars'} testId={`idle-${p}`} />
            </div>
            {p}
          </div>
        )))}
      </main>
    );
  return (
    <main className="fixed inset-0 bg-black">
      <style>{SCREEN_KEYFRAMES}</style>
      <EndCard planet={planet} icon={fig} maker="ガリみ♡" title="ガリガリ・ラブ" jacket="/planets/cast/gari/jacket.webp" glow="#ffb36b" onAgain={() => undefined} onNext={() => undefined} nextPic="/planets/cast/ebi/jacket.webp" onVisit={() => undefined} onBack={() => undefined} testId="stage-end" />
    </main>
  );
}

/**
 * /planets-preview/<planet> — the new common planet home (handoff 01 3章) with real data, for the story session to
 * compare with the prototype. Not linked from the app; the live planet screens stay as they are until each planet is
 * switched over (M-R326: lib/planetHomes.ts, off by default). ?sample=1 forces the sample cast.
 * ?island=<cast key> (client 2026-12-05): the Mercury island page of that resident, with the cast's songs as its records
 * (a preview of the layout only).
 * ?theater=<cast key> (client 2026-12-05, Mars phase 2): that resident's theater room, their film first and the other
 * residents' films as more posters (a preview of the layout only; ⏭ picks from the others).
 * ?sample=1&day=3…10 (M-R341): the cast as it is on that day of the first journey — KIMORIN⭐︎ and that day's oshi (9 on
 * day 3 … 18 on day 10; lib/planetTemplate/roster.ts). Without a day: the journey done as an Obolo Order (all of them).
 */
function Preview() {
  const params = useParams<{ planet: string }>();
  const q = useSearchParams();
  const planet: HomePlanet = isHomePlanet(params.planet ?? '') ? (params.planet as HomePlanet) : 'jupiter';
  const forced = q.get('sample') === '1';
  const d = Number(q.get('day'));
  const day = Number.isInteger(d) && d >= 3 && d <= 10 ? d : undefined;
  const island = q.get('island');
  // ?discs=1 (client 2026-12-05): the island record's centre × effect variants side by side, for the client to pick
  if (q.get('discs') === '1') return <DiscVariants />;
  // ?stage=warp|idle|end (client 2026-12-06, step 2): the shared stage's parts in each planet's look; &shape= / &planet=
  const stage = q.get('stage');
  if (stage) return <StagePreview part={stage} shape={(q.get('shape') as WarpShape) ?? 'disc'} planet={(q.get('look') as StagePlanet) ?? 'mars'} />;
  // ?place=venus&cast=<key> (step 2): that resident's Venus radio station (the first planet on the shared stage)
  const place = q.get('place');
  if (place === 'venus') {
    const who = CAST_WORKS.find((c) => c.key === q.get('cast')) ?? CAST_WORKS[0];
    const w = castWork('venus', who, 'stranger', new Date().toISOString());
    return <Place planet="venus" work={w} maker={who.name} more={[w, { ...w, id: `${w.id}-2` }, castWork('venus', CAST_WORKS[1], 'stranger', new Date().toISOString())]} figure={w.author?.figure ?? null} trip={q.get('trip') === '1'} from={{ x: 24, y: 520, w: 150, h: 210 }} accent={q.get('accent') ? `#${q.get('accent')}` : null} onBack={() => history.back()} />;
  }
  // ?place=neptune&cast=<key> (step 3): that resident's game center — their game, one with only a chibi, one with no picture
  if (place === 'neptune') {
    const who = CAST_WORKS.find((c) => c.key === q.get('cast')) ?? CAST_WORKS[0];
    const at = new Date().toISOString();
    const w = castWork('neptune', who, 'stranger', at);
    const chibiOnly = castWork('neptune', CAST_WORKS.find((c) => !c.hasGamePic) ?? CAST_WORKS[1], 'stranger', at);
    const more = [w, { ...chibiOnly, id: `${chibiOnly.id}-as-${who.key}` }, { ...w, id: `${w.id}-3`, title: 'しんかいのたからさがし', thumbUrl: null }];
    return <Place planet="neptune" work={w} maker={who.name} more={more} figure={w.author?.figure ?? null} trip={q.get('trip') === '1'} from={{ x: 24, y: 520, w: 150, h: 210 }} accent={q.get('accent') ? `#${q.get('accent')}` : null} onBack={() => history.back()} />;
  }
  // ?place=pluto&cast=<key> (step 3): that resident's library — their picture book, another's, and a member-style book of words only
  if (place === 'pluto') {
    const who = CAST_WORKS.find((c) => c.key === q.get('cast')) ?? CAST_WORKS[0];
    const at = new Date().toISOString();
    const w = castWork('pluto', who, 'stranger', at);
    const other = castWork('pluto', CAST_WORKS[1], 'stranger', at);
    const words = '雪の夜、図書館の塔に、ひとつだけ明かりがついていた。\nだれかが、まだ本を読んでいる。\nページをめくる音が、しんとした廊下に、やさしくひびく。\nぼくは扉をそっと開けた。そこにいたのは、星の地図を広げた、小さなキツネだった。\n「やあ。きみも、眠れないの？」\nキツネはそう言って、となりの椅子をぽんぽんとたたいた。\nふたりで地図をのぞきこむと、見たことのない星座が、ゆっくりと動きはじめた。\n朝が来るまで、ぼくらは、星から星へと旅をした。';
    const more = [w, { ...other, id: `${other.id}-as-${who.key}` }, { ...w, id: `${w.id}-words`, title: '眠れない夜の星図', text: words, thumbUrl: null }];
    return <Place planet="pluto" work={w} maker={who.name} more={more} figure={w.author?.figure ?? null} trip={q.get('trip') === '1'} from={{ x: 24, y: 520, w: 150, h: 210 }} accent={q.get('accent') ? `#${q.get('accent')}` : null} background={q.get('bg') || null} onBack={() => history.back()} />;
  }
  // ?place=jupiter|uranus&cast=<key> (step 3): that resident's atelier / shop — their work, two others' (as theirs);
  // &show=1: the ▶ show over the whole screen (the cast's works one after another)
  if (place === 'jupiter' || place === 'uranus') {
    const at = new Date().toISOString();
    if (q.get('show') === '1') {
      const items = CAST_WORKS.slice(0, 5).map((c) => {
        const work = castWork(place, c, 'stranger', at);
        return { person: { id: `cast-${c.key}`, name: c.name, rel: 'stranger', works: [work], figure: work.author?.figure ?? null } as never, work };
      });
      return <PlayShow planet={place} items={items} onPick={place === 'uranus' ? () => undefined : undefined} onEnd={() => history.back()} onProfile={() => undefined} />;
    }
    const who = CAST_WORKS.find((c) => c.key === q.get('cast')) ?? CAST_WORKS[0];
    const w = castWork(place, who, 'stranger', at);
    const more = [w, ...CAST_WORKS.filter((c) => c.key !== who.key).slice(0, 3).map((c) => ({ ...castWork(place, c, 'stranger', at), id: `cast-${c.key}-as-${who.key}`, author: w.author }))];
    return <Place planet={place} work={w} maker={who.name} more={more} figure={w.author?.figure ?? null} trip={q.get('trip') === '1'} from={{ x: 24, y: 520, w: 150, h: 210 }} accent={q.get('accent') ? `#${q.get('accent')}` : null} background={q.get('bg') || null} onBack={() => history.back()} />;
  }
  // ?place=saturn&cast=<key> (Saturn as good as Mars): that resident's マイレコード — their room's record floor with their
  // kororins hopping on it (&trip=1: in through the record warp; &n=: how many kororins)
  if (place === 'saturn') {
    const who = CAST_WORKS.find((c) => c.key === q.get('cast')) ?? CAST_WORKS[0];
    const w = castWork('saturn', who, 'stranger', new Date().toISOString());
    const n = Math.max(0, Math.min(20, Number(q.get('n') ?? 9) || 0));
    const works = Array.from({ length: n }, (_, i) => ({ ...w, id: `${w.id}-${i}` }));
    return (
      <SaturnRecordPlace
        person={{ id: w.author.id, name: who.name, figure: w.author.ball ?? null, chibi: w.author.figure ?? null }}
        works={works}
        glow={q.get('accent') ? `#${q.get('accent')}` : '#ff9ad5'}
        trip={q.get('trip') === '1'}
        from={{ x: 160, y: 520, w: 70, h: 70 }}
        onBack={() => history.back()}
      />
    );
  }
  const theater = q.get('theater');
  if (theater) {
    const who = CAST_WORKS.find((c) => c.key === theater) ?? CAST_WORKS[0];
    const now = new Date().toISOString();
    const own = castWork('mars', who, 'stranger', now);
    const others = CAST_WORKS.filter((c) => c.key !== who.key).map((c) => ({ id: `cast-${c.key}`, name: c.name, works: [castWork('mars', c, 'stranger', now)] }));
    const films = [own, ...others.slice(0, 4).map((o) => ({ ...o.works[0], id: `${o.works[0].id}-as-${who.key}` }))];
    // &mine=1 (client 2026-12-06): as their own マイシアター with only their first film (the empty frames for the next ones);
    // &warp=1: opened from the home through the warp, their film playing at once
    const mine = q.get('mine') === '1';
    const list = mine ? [own] : films;
    if (q.get('warp') === '1') return <Theater work={own} maker={who.name} personId={`cast-${who.key}`} more={list} mine={mine} pool={others} onBack={() => history.back()} />;
    return <TheaterRoom personId={`cast-${who.key}`} name={who.name} mine={mine} works={list} rider={marsRiderPicture(`cast-${who.key}`, own)} colour={marsColourOfWork(`cast-${who.key}`, own)} pool={others} onBack={() => history.back()} />;
  }
  if (island) {
    const who = CAST_WORKS.find((c) => c.key === island) ?? CAST_WORKS[0];
    // client 2026-12-05: their own songs (the story team's first and their further ones)
    const songs = castMercuryWorks(who, 'stranger', new Date().toISOString());
    // &mine=1 (client 2026-12-07): as your own island, with 〔ショー〕
    const mine = q.get('mine') === '1';
    return <IslandRoom personId={`cast-${who.key}`} name={who.name} mine={mine} works={songs} onBack={() => history.back()} onShow={mine ? () => undefined : undefined} />;
  }
  // client 2026-12-07: the {bati} button with a sample {bati} (?bati=body|face, &bs=listening|hold|typing|answer|hint|tip)
  const bati = q.get('bati');
  const assistPreview = bati ? { bati: { image: '/onboarding/bati-forms/curry-1.webp', egg: 'moon' as const }, colour: q.get('accent') ? `#${q.get('accent')}` : '#7fd3ff', look: bati === 'face' ? ('face' as const) : ('body' as const), preview: (q.get('bs') || undefined) as never } : null;
  return <LivePlanetHome planet={planet} forced={forced} sampleDay={day} assistPreview={assistPreview} hrefOf={(p) => `/planets-preview/${p}${forced ? `?sample=1${day ? `&day=${day}` : ''}` : ''}${bati ? `${forced ? '&' : '?'}bati=${bati}` : ''}`} />;
}

/** the island record variants: a few ships (their scene's glow, a cast jacket) × centre none / spindle × effects none / themed */
function DiscVariants() {
  const ships = [
    { ship: 'g01-red', key: 'kimorin' },
    { ship: 'g12-purple', key: 'freezy' },
    { ship: 'g05-white', key: 'kaiser' },
    { ship: 'g06-pink', key: 'gari' },
  ];
  const variants: { center: DiscCenter; effects: DiscEffects; label: string }[] = [
    { center: 'none', effects: 'none', label: '中心なし・演出なし' },
    { center: 'spindle', effects: 'none', label: '金属の軸・演出なし' },
    { center: 'none', effects: 'themed', label: '中心なし・船ごとの演出' },
    { center: 'spindle', effects: 'themed', label: '金属の軸・船ごとの演出（標準）' },
  ];
  return (
    <main className="min-h-svh bg-[#070b1d] p-6 text-white" data-testid="disc-variants">
      <div className="grid gap-6" style={{ gridTemplateColumns: `140px repeat(${variants.length}, 1fr)` }}>
        <span />
        {variants.map((v) => (
          <b key={v.label} className="text-center text-sm">
            {v.label}
          </b>
        ))}
        {ships.map(({ ship, key }) => (
          <Fragment key={ship}>
            <b className="self-center text-sm">
              船 {ship}
              <br />
              {key}
            </b>
            {variants.map((v) => (
              <div key={v.label} className="flex items-center justify-center py-10">
                <VinylDisc pic={`/planets/cast/${key}/jacket-2.webp`} glow={shipSceneOf(ship).glow} playing size={180} ship={ship} center={v.center} effects={v.effects} />
              </div>
            ))}
          </Fragment>
        ))}
      </div>
    </main>
  );
}

export default function PlanetsPreviewPage() {
  return (
    <Suspense fallback={<main className="h-svh bg-[#04050d]" />}>
      <Preview />
    </Suspense>
  );
}
