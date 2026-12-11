'use client';

import type { Me } from '@obolo/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PlanetTemplateHome, type HomeEvent, type HomeStory, type TemplateMe } from '@/components/planetTemplate/PlanetTemplateHome';
import { planetHooks } from '@/components/planetTemplate/planetHooks';
import { getApi } from '@/lib/api';
import { HOME_HAS_OSHI, HOME_SKY, type HomeStage, type StageHomePlanet } from '@/lib/onboarding/storyLayers';
import { lookOfMe } from '@/lib/planetTemplate/people';
import { grooveRide, ridePopMs, samplePast, VOICE_AFTER_POP_MS } from '@/lib/planetTemplate/saturn';
import { SKY_ART_ONLY, sampleSky, songOf } from '@/lib/planetTemplate/sky';
import { setSkyGate, SKY_NUDGE_EVERY_MS, SKY_NUDGE_FIRST_MS, STORY_PLAY_EVENT, type StoryPlayKind } from '@/lib/onboarding/storyPlay';

/** M-R429: how long the seat's show plays before its lines (about four works) */
const SEAT_SHOW_MS = 16000;
/** M-R421: a ride that never says it caught anything goes on all the same after this long */
/** a resumed ride: how long the home needs to be up before it takes the story's 'vehicle' command */
const HOME_SETTLE_MS = 1600;
/** the homes the story shows only in the first visits after joining (no tap hints there: M-R435) */
const FIRST_VISIT_HOMES: ReadonlySet<string> = new Set(['pluto', 'neptune', 'uranus']);
const RACE_FALLBACK_MS = 60000;
/** how long the story shows a picture-only sky before it goes on (ms) */
const ART_SKY_MS = 3500;
import { storyHome } from '@/lib/planetTemplate/storyCast';
import { ownBack } from '@/lib/talk/ownBack';
import { THEATER_EVENT, type TheaterSignal } from '@/lib/player/theater';

/** the oshi's kororins have fallen onto the home (the last one's drop and bounce, CSS .dropIn) */
const DROP_MS = 9 * 160 + 1300;
/** no pinch after this long (a computer's mouse, a screen that will not pinch): a small 〔空へ〕 appears */
const SKY_BUTTON_MS = 9000;
/** the last kororin popped has closed again; or, if it stays open, the story goes on after this long all the same */
const POP_SETTLE_MS = 6000;

/** ▶ → the `pops`-th kororin of the cypher has said its words (the cypher keeps flowing, one ride every 2.6 s) */
export function cypherHeardMs(pops: number): number {
  return ridePopMs(grooveRide(Math.max(1, pops) - 1)) + VOICE_AFTER_POP_MS + 2600;
}

/**
 * M-R395 (client 2026-12-02, D04-S003 「土星へようこそ／推しあい」): {neo}'s first Saturn home, up behind the script's lines
 * from the moment the MV fades out (lib/onboarding/storyLayers.ts `homestage`). It starts with no kororin; the takoyaki
 * siblings, KIMORIN and the Sushimon talk over it (the story's row stands in front); after the bond telop the nine oshi
 * (the seven Sushimon and the siblings, lib/planetTemplate/storyCast `firstHome`) fall from the sky onto it. The stages
 * that wait (`waiting`) bring it to the front and let the story go on by themselves:
 *  - pop: 〔タップしてみよう〕 until the first pop; once `pops` were popped (and the last closed) → onDone
 *  - play: only ▶ (glowing); ▶ starts the cypher, and once `pops` have sung its view is closed → onDone
 *  - pinch: two fingers pinch up to the sky (or 〔空へ〕 after a while) → onDone
 *  - land: 〔気になる広場をタップしよう〕; a continent landed on → 〔コロリンをタップしてみよう〕 (client 2026-12-03); one kororin
 *    touched there (and closed, or open a while) → onDone (the plaza stays for the lines after it)
 * Behind the lines it is drawn under the story's row and bubbles and takes no touch. Nothing is loaded or written here
 * (the sky is the sample's, as in the other story homes); {neo}'s own place and record stay hidden (M-R368: マイレコード
 * from the second visit), the sky is allowed from this first visit (M-R395).
 */
/** client 2026-12-03: how long 「ショータイム！」 stays when Jupiter's ▶ is pressed */
const SHOWTIME_TELOP_MS = 1800;

export function StorySaturnHome({ stage, waiting, front = waiting, pops = 6, neo, onDone, onFlag, planet = 'saturn', nudge, count }: { stage: HomeStage; waiting: boolean; /** M-R421: in front and touchable (waiting, or a line said over the play) */ front?: boolean; pops?: number; neo: string; onDone: () => void; /** M-R411: a flag the home sets (f_d07_misako_mv: MISAKO's MV watched to its end in her theater) */ onFlag?: (key: string) => void; /** M-R401: Jupiter / Mercury / Mars the same way, at the resident's place */ planet?: StageHomePlanet; /** M-R421 (skybtn): the line shown when the cloud button is not pressed */ nudge?: string; /** M-R429 (race / raceland): the count's telop (「蝶をつかまえよう」 → 「蝶をつかまえよう　1/3」) */ count?: string }) {
  const firstHome = HOME_HAS_OSHI.has(stage) ? 'oshi' : 'empty';
  const view = useMemo(() => storyHome(planet, planet === 'saturn' ? 'takoyaki' : 'host', { neo, firstHome }), [planet, neo, firstHome]);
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
  const me = useMemo<TemplateMe>(
    () => ({
      name: view.owner.name,
      // client 2026-12-04: {neo}'s own look only — never the sample person (lookOfMe). At a resident's place the place is
      // theirs, so no figure of {neo}'s stands there; {neo}'s first Saturn home (story-neo) is their own
      ...lookOfMe(who, planet),
      ...(view.owner.id === 'story-neo' ? {} : { figure: null }),
      back: ownBack(who), // client 2026-12-03: their own back only (lib/talk/ownBack.ts)
      standIn: null,
    }),
    [view.owner.name, view.owner.id, who, planet],
  );
  const hooks = useMemo(() => planetHooks(planet, { load: (w) => songOf(null, w), sky: sampleSky(planet), me, past: async (x) => (x.works.length || x.mine ? x.works : samplePast(x)) }), [me, planet]);

  // what the visitor did during this stage (counted afresh when a waiting stage starts)
  const [popped, setPopped] = useState(0);
  const [open, setOpen] = useState(false);
  const [cypher, setCypher] = useState(false);
  /** land: 0 = in the sky, 1 = landed on a plaza, 2 = a kororin there touched */
  const [landed, setLanded] = useState(0);
  const [skyButton, setSkyButton] = useState(false);
  // client 2026-12-04: a work watched in its maker's theater (Mars) — the story waits until it is closed
  const [inTheater, setInTheater] = useState(false);
  /** M-R411 (D07-S003, stage 'theater'): the theater was opened during this stage */
  const [theaterSeen, setTheaterSeen] = useState(false);
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<TheaterSignal>).detail;
      setInTheater(!!d?.open);
      if (d?.open) setTheaterSeen(true);
    };
    window.addEventListener(THEATER_EVENT, on);
    return () => window.removeEventListener(THEATER_EVENT, on);
  }, []);
  const [command, setCommand] = useState<HomeStory['command']>(undefined);
  // Mercury's cruise says nothing of what it collects: its counts go on by time (about one song each)
  const raceFallback = planet === 'mercury' ? 20000 : RACE_FALLBACK_MS;
  /** M-R421: the vehicle's ride was opened by the story (lines said over it keep it running) */
  const rideOpen = useRef(false);
  const mountedAt = useRef(Date.now());
  const said = useRef(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const go = () => {
    if (said.current) return;
    said.current = true;
    doneRef.current();
  };
  useEffect(() => {
    said.current = false;
    setPopped(0);
    setTheaterSeen(false);
    setCypher(false);
    setSkyButton(false);
    setLanded(0);
    if (!waiting) return;
    if (stage === 'drop') {
      const t = setTimeout(go, DROP_MS);
      return () => clearTimeout(t);
    }
    if (stage === 'pinch') {
      const t = setTimeout(() => setSkyButton(true), SKY_BUTTON_MS);
      return () => clearTimeout(t);
    }
    // M-R421: the cypher starts by itself (no button) once the pops are done. client 2026-12-11 (「古いサイファー」): it is
    // the newest cypher now — the DJ sofa's (seat), as on the real home — closed again once `pops` have sung
    if (stage === 'cypher') {
      setCypher(true);
      const wait = Math.max(60, HOME_SETTLE_MS - (Date.now() - mountedAt.current));
      const open = setTimeout(() => setCommand((c) => ({ n: (c?.n ?? 0) + 1, go: 'seat' })), wait);
      const done = setTimeout(() => {
        setCommand((c) => ({ n: (c?.n ?? 0) + 1, go: 'close' }));
        setTimeout(go, 600);
      }, wait + cypherHeardMs(pops));
      return () => (clearTimeout(open), clearTimeout(done));
    }
    // M-R429: the seat's show by itself (no tap needed), going on after a while (the show stays under the lines)
    if (stage === 'seat') {
      setCommand((c) => ({ n: (c?.n ?? 0) + 1, go: 'seat' }));
      const t = setTimeout(go, SEAT_SHOW_MS);
      return () => clearTimeout(t);
    }
    // M-R421: the vehicle's ride (3・2・1 and off), the cloud button held back; `pops` caught → on (or after a while, a
    // ride that says nothing)
    if (stage === 'race') {
      // once: a second 'race' (after a line said over it) keeps counting on the same ride
      let r: ReturnType<typeof setTimeout> | undefined;
      if (!rideOpen.current) {
        setCommand((c) => ({ n: (c?.n ?? 0) + 1, go: 'close' }));
        // resumed straight into the ride (a reload mid-race): the home is still dropping in and would miss the command, so
        // it waits until the home has been up ~1.6 s. Marked open only once sent: an effect run cut short (its timer
        // cleared) must not leave the ride unopened.
        const wait = Math.max(60, HOME_SETTLE_MS - (Date.now() - mountedAt.current));
        r = setTimeout(() => {
          rideOpen.current = true;
          setCommand((c) => ({ n: (c?.n ?? 0) + 1, go: 'vehicle' }));
        }, wait);
      }
      const t = setTimeout(go, pops > 0 ? raceFallback : 0);
      return () => (clearTimeout(r), clearTimeout(t));
    }
    if (stage === 'raceland' || stage === 'skybtn') {
      // resumed straight into the cloud button or the landing (a reload): the ride is not up, so it is opened again (its
      // cloud button is the way up)
      let r: ReturnType<typeof setTimeout> | undefined;
      if (!rideOpen.current) {
        const wait = Math.max(60, HOME_SETTLE_MS - (Date.now() - mountedAt.current));
        r = setTimeout(() => {
          rideOpen.current = true;
          setCommand((c) => ({ n: (c?.n ?? 0) + 1, go: 'vehicle' }));
        }, wait);
      }
      const t = stage === 'raceland' ? setTimeout(go, raceFallback * 2) : undefined;
      return () => (clearTimeout(r), clearTimeout(t));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, waiting]);
  // M-R421: the cloud button held back during the race, glowing in the spotlight when it is the one thing to press
  useEffect(() => {
    setSkyGate(stage === 'race' ? 'hidden' : stage === 'skybtn' ? 'beckon' : null);
  }, [stage]);
  useEffect(() => () => setSkyGate(null), []);
  // the ride's catches, its jump up and its landing (lib/onboarding/storyPlay), counted while a stage waits on them
  const [caught, setCaught] = useState(0);
  const [down, setDown] = useState(false);
  useEffect(() => {
    setCaught(0);
    setDown(false);
    if (!waiting || (stage !== 'race' && stage !== 'skybtn' && stage !== 'raceland')) return;
    const on = (e: Event) => {
      const k = (e as CustomEvent<StoryPlayKind>).detail;
      if (k === 'pick') setCaught((n) => n + 1);
      if (k === 'sky' && stage === 'skybtn') go();
      if (k === 'land') setDown(true);
    };
    window.addEventListener(STORY_PLAY_EVENT, on);
    return () => window.removeEventListener(STORY_PLAY_EVENT, on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, waiting]);
  useEffect(() => {
    if (!waiting) return;
    if (stage === 'race' && caught >= pops) go();
    if (stage === 'raceland' && down && caught >= pops) go();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, stage, caught, down, pops]);
  // M-R421: 「ボタンを、押すんだゼ！」 when the cloud button is not pressed (after 3 s, then every 8 s)
  const [nudged, setNudged] = useState(0);
  useEffect(() => {
    setNudged(0);
    if (!waiting || stage !== 'skybtn' || !nudge) return;
    const first = setTimeout(() => setNudged(1), SKY_NUDGE_FIRST_MS);
    const again = setInterval(() => setNudged((n) => n + 1), SKY_NUDGE_FIRST_MS + SKY_NUDGE_EVERY_MS);
    return () => (clearTimeout(first), clearInterval(again));
  }, [waiting, stage, nudge]);
  // pop: once `pops` were popped and the last one has closed (or has stayed open a while)
  useEffect(() => {
    if (!waiting || stage !== 'pop' || popped < pops || inTheater) return;
    if (!open) {
      const t = setTimeout(go, 500);
      return () => clearTimeout(t);
    }
    const t = setTimeout(go, POP_SETTLE_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, stage, popped, open, pops, inTheater]);
  // theater (M-R411, D07-S003 「はじめてのシアター」): a work opened, 〔シアターで観る〕 pressed (the story does not go on
  // before), and the theater left again by 〔もどる〕 (watched to its end or not)
  useEffect(() => {
    if (!waiting || stage !== 'theater' || !theaterSeen || inTheater) return;
    const t = setTimeout(go, 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, stage, theaterSeen, inTheater]);
  // land: once landed, one kororin of the plaza touched → on (client 2026-12-03: the brother's line comes after it)
  useEffect(() => {
    if (!waiting || stage !== 'land' || landed < 2 || inTheater) return;
    const t = setTimeout(go, open ? POP_SETTLE_MS : 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, stage, landed, open, inTheater]);
  // play: ▶ → once `pops` have sung in the cypher, its view closes (the story goes on when it has closed)
  useEffect(() => {
    if (!waiting || stage !== 'play' || !cypher) return;
    const t = setTimeout(() => setCommand((c) => ({ n: (c?.n ?? 0) + 1, go: 'stop' })), cypherHeardMs(pops));
    return () => clearTimeout(t);
  }, [waiting, stage, cypher, pops]);

  const onEvent = (e: HomeEvent) => {
    if (e === 'open') {
      setOpen(true);
      if (waiting && (stage === 'pop' || stage === 'theater')) setPopped((n) => n + 1);
      if (waiting && stage === 'land') setLanded((n) => (n === 1 ? 2 : n));
    }
    if (e === 'shut') setOpen(false);
    if (!waiting) return;
    if (e === 'play' && stage === 'play') setCypher(true);
    if (e === 'played' && (stage === 'play' || stage === 'cypher') && cypher) go();
    if (e === 'sky' && stage === 'pinch') go();
    if (e === 'land' && stage === 'land') {
      if (planet === 'saturn') setLanded((n) => Math.max(n, 1));
      else go();
    }
  };
  // client 2026-12-04: Mercury's sky is a picture only (no continents to land on): its 'land' stage is the view of the
  // night sea of islands for a few seconds, then the story goes on
  const artSky = SKY_ART_ONLY.includes(planet);
  useEffect(() => {
    if (!waiting || stage !== 'land' || !artSky) return;
    const t = setTimeout(go, ART_SKY_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, stage, artSky]);
  const story = useMemo<HomeStory>(() => ({ sky: HOME_SKY.has(stage), playOnly: waiting && stage === 'play' && !cypher, dropIn: true, command }), [stage, waiting, cypher, command]);
  // client 2026-12-03: on Jupiter the ▶ after the six taps starts a 〔ショータイム〕 (Saturn's is the cypher, said by the sister)
  const showtime = planet === 'jupiter' && waiting && stage === 'play';
  const [showStart, setShowStart] = useState(false);
  useEffect(() => {
    if (!showtime || !cypher) return setShowStart(false);
    setShowStart(true);
    const t = setTimeout(() => setShowStart(false), SHOWTIME_TELOP_MS);
    return () => clearTimeout(t);
  }, [showtime, cypher]);
  // client 2026-12-03 (M-R405): on Neptune the works are games — 〔ゲームを3つ、さわってみよう〕
  const games = planet === 'neptune';
  // M-R435: the first visits after joining (Pluto, Neptune, Uranus — the only story homes there) show no tap hints
  const quietPop = FIRST_VISIT_HOMES.has(planet);
  const hint =
    waiting && stage === 'pop' && quietPop
      ? null
      : waiting && stage === 'pop' && popped === 0
      ? games
        ? `ゲームを${pops}つ、さわってみよう`
        : 'タップしてみよう'
      : waiting && stage === 'pop' && planet !== 'saturn' && popped > 0 && popped < pops
        ? `あと${pops - popped}つ、${games ? 'さわってみよう' : 'タップしてみよう'}`
        : showtime && !cypher
          ? '▶を押すと、ショータイムが始まるよ'
          : waiting && stage === 'theater' && !theaterSeen
            ? open
              ? '〔シアターで観る〕を押してみよう'
              : 'タップしてみよう'
            : waiting && stage === 'race' && count
            ? `${count}　${Math.min(caught, pops)}/${pops}`
            : waiting && stage === 'raceland'
            ? !down
              ? planet === 'saturn' ? '広場を選ぼう' : '大陸を選ぼう'
              : count ? `${count}　${Math.min(caught, pops)}/${pops}` : null
            : waiting && stage === 'skybtn' && nudge && nudged > 0
            ? nudge
            : waiting && stage === 'land' && !artSky
            ? landed === 0
              ? '気になる広場をタップしよう'
              : landed === 1
                ? 'コロリンをタップしてみよう'
                : null
            : null;
  return (
    <div
      className={`absolute inset-0 overflow-hidden bg-[#04050d] ${front ? 'z-[40]' : 'pointer-events-none z-[3]'}`}
      data-testid="story-saturn-home"
      data-planet-home="new"
      data-stage={stage}
      data-waiting={waiting ? '1' : '0'}
      data-popped={popped}
      data-cypher={cypher ? '1' : '0'}
    >
      <PlanetTemplateHome planet={planet} view={view} me={me} hooks={hooks} onEvent={onEvent} firstVisit story={story} />
      {showStart && (
        <div className="pointer-events-none absolute inset-x-0 top-[38%] z-[210] text-center text-[34px] font-black tracking-[0.2em] text-amber-100 [text-shadow:0_0_18px_rgba(255,200,110,.9),0_2px_6px_#000]" style={{ animation: 'showIn .6s cubic-bezier(.2,1.6,.4,1) both' }} data-testid="story-home-showtime">
          <style>{'@keyframes showIn{from{opacity:0;transform:scale(1.6)}to{opacity:1;transform:none}}'}</style>
          ショータイム！
        </div>
      )}
      {hint && (
        <div className="pb-safe pointer-events-none absolute bottom-6 left-1/2 z-[210] -translate-x-1/2 whitespace-nowrap rounded-full bg-black/60 px-4 py-2 text-sm font-black text-white shadow" data-testid="story-home-telop">
          {hint}
        </div>
      )}
      {waiting && stage === 'pinch' && skyButton && (
        <button
          type="button"
          onClick={() => setCommand((c) => ({ n: (c?.n ?? 0) + 1, go: 'sky' }))}
          className="pb-safe absolute bottom-6 left-1/2 z-[210] -translate-x-1/2 whitespace-nowrap rounded-full border border-white/50 bg-black/55 px-5 py-2 text-sm font-black text-white shadow"
          data-testid="story-home-sky"
        >
          ✌️ 空へ
        </button>
      )}
    </div>
  );
}
