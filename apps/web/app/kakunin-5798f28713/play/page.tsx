'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { PatapataWorld } from '@/components/jupiter/PatapataWorld';
import { MarsWorld } from '@/components/mars/MarsWorld';
import { VenusDj } from '@/components/dj/VenusDj';
import { MercuryWorld } from '@/components/mercury/MercuryWorld';
import { KororinWorld } from '@/components/saturn/KororinWorld';
import { DemoDay, previewMade } from '@/components/onboarding/DemoDay';
import { neoForm, JOURNEY_PAYMENT, NO_INVITER_NAME, journeyStraightOn, nextJourneyDay } from '@obolo/shared';
import { getApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { demoBati } from '@/lib/look';
import { DEFAULT_SKIP_LABEL, PREVIEW_ONLY, STORIES } from '@/lib/onboarding/stories';
import { TomorrowScreen } from '@/components/onboarding/TomorrowScreen';
import { ReviewBar } from '@/components/review/ReviewBar';
import { joinFlags } from '@/lib/onboarding/joinFlags';
import { kimorinStarOf } from '@/lib/story/kimorinStar';
import { AFTER_DAYS } from '@/lib/onboarding/after';
import { FIRST_VISITS, type FirstVisitPlanet } from '@/lib/onboarding/firstVisit';
import { HALF_STORIES } from '@/lib/onboarding/half';
import type { HalfScene } from '@obolo/shared';

/**
 * /kakunin-5798f28713/play?day=N[&at=<step type>][&gate=1: the seal E-0 every time] — plays one day's story from the start (or from its first
 * step of that type, e.g. at=jupiter) with a test name. Logged in, it runs as the members get it (the look, Bati and
 * the talk with Bati for real, saved to that account); otherwise with the browser's stand-ins.
 * look=1: a stand-in look already made (a sample cut-out), e.g. day=2&at=egg&look=1 answers on the Moon with it.
 * thru=N: each day ends on the members' own 「また明日」 screen (the 24-hour countdown, 〔明日まで待てない〕 and the clock that
 * skips it), which opens the next day, up to day N (e.g. day=1&thru=3: from the start to Saturn).
 * day=m1 | m2 | m3: the days after joining (天王星・冥王星・海王星 + the end; lib/onboarding/after.ts), each ending on a
 * button to the next (the members wait 24 hours; the review does not).
 * /kakunin-5798f28713/play?world=jupiter | saturn | mercury | mars | venus — that planet's world on its own.
 */
export default function PreviewPlayPage() {
  return (
    <Suspense fallback={<div className="fixed inset-0 bg-black" />}>
      <PreviewPlay />
    </Suspense>
  );
}

function PreviewPlay() {
  const q = useSearchParams();
  // day=m1|m2|m3: the days after joining of the eight-day journey of before (played with the Sun day's names, Bati and works)
  const afterN = Number(/^m([1-3])$/.exec(q.get('day') ?? '')?.[1] ?? 0);
  // day=fv-pluto|fv-neptune|fv-uranus: an Obolo Order's first visit to that planet (lib/onboarding/firstVisit.ts), played on
  // its own for the check (the real app plays it once, over the planet's home)
  const firstVisit = (/^fv-(pluto|neptune|uranus)$/.exec(q.get('day') ?? '')?.[1] ?? null) as FirstVisitPlanet | null;
  // day=half-S001 … half-S010: a 半月編 scene on its own (lib/onboarding/half.ts; the 88-minute wait is skipped here, client decision 7)
  const halfM = /^half-(S0(?:0[1-9]|10))$/.exec(q.get('day') ?? '');
  const halfScene = (halfM ? `HALF-${halfM[1]}` : null) as HalfScene | null;
  const day = afterN || firstVisit || halfScene ? JOURNEY_PAYMENT : Number(q.get('day'));
  const at = q.get('at');
  const [ended, setEnded] = useState(false);
  const [neo, setNeo] = useState<string | undefined>(undefined);
  const [scene, setScene] = useState<string | null>(null);
  const [reviewStory, setReviewStory] = useState<Record<string, string>>({});
  useEffect(() => {
    // a run from day 1 starts fresh
    if (day === 1)
      try {
        localStorage.removeItem(REVIEW_STORY);
      } catch {
        /* private window */
      }
    setReviewStory(loadReviewStory());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // logged in to the real API: the look and Bati are painted for real (Gemini) and saved to the account,
  // like a member's first journey; otherwise demo pictures drawn in the browser
  const { me, status, setMe } = useAuth();
  // the name typed on Day 1 (story chat 2026-10-29: never another name in captions or voices): logged in it becomes
  // the account's name, as for the members; otherwise this browser keeps it for the next days
  const [typed, setTyped] = useState<string | null>(null);
  useEffect(() => {
    try {
      setTyped(sessionStorage.getItem('kakunin.name'));
    } catch {}
  }, []);
  const onName = async (n: string, reading?: string) => {
    setTyped(n);
    try {
      sessionStorage.setItem('kakunin.name', n);
    } catch {}
    if (getApi().mode === 'live' && me) setMe(await getApi().updateMe({ displayName: n, nameReading: reading ?? null }));
  };
  // review mode (client 2026-11-21): making, publishing and paying are tests here — no real AI, money or publishing —
  // unless real=1 asks for the members' real calls on the logged-in account
  const live = getApi().mode === 'live' && !!me && q.get('real') === '1';
  const name = (live && me ? me.displayName : typed) || 'あなた';
  const guest = getApi().mode === 'live' && status === 'guest' && q.get('real') === '1';

  if (q.get('world') === 'venus') {
    return (
      <div className="fixed inset-0">
        <VenusDj backHref="/kakunin-5798f28713" />
        <BackLink />
      </div>
    );
  }
  if (q.get('world') === 'mars') {
    return (
      <div className="fixed inset-0">
        <MarsWorld />
        <BackLink />
      </div>
    );
  }
  if (q.get('world') === 'mercury') {
    return (
      <div className="fixed inset-0">
        <MercuryWorld />
        <BackLink />
      </div>
    );
  }
  if (q.get('world') === 'saturn') {
    return (
      <div className="fixed inset-0">
        <KororinWorld />
        <BackLink />
      </div>
    );
  }
  if (q.get('world') === 'jupiter') {
    return (
      <div className="fixed inset-0">
        <PatapataWorld />
        <BackLink />
      </div>
    );
  }

  if (halfScene && !HALF_STORIES[halfScene]) return <Ended text={`${halfScene} は、まだ作っていません`} />;
  const story = halfScene ? { steps: HALF_STORIES[halfScene]!, skipLabel: DEFAULT_SKIP_LABEL } : firstVisit ? { steps: FIRST_VISITS[firstVisit], skipLabel: DEFAULT_SKIP_LABEL } : afterN ? { steps: AFTER_DAYS[afterN - 1], skipLabel: DEFAULT_SKIP_LABEL } : (STORIES[day] ?? PREVIEW_ONLY[day]);
  if (!story) return <Ended text="その日のストーリーはまだありません" />;
  // thru=N: played straight through, each day handing over to the next up to day N (the client's check from the start to Saturn)
  const thru = Number(q.get('thru') ?? 0);
  // every day that has a next one ends on the countdown (client 2026-10-29: also from day 2 to day 3); thru=N stops at day N
  const upTo = thru || 99;
  // the skipped days (9, 10) are passed over like the real app (nextJourneyDay)
  const next = nextJourneyDay(day);
  const nextDay = !afterN && !firstVisit && !halfScene && upTo >= next && STORIES[next] ? `/kakunin-5798f28713/play?day=${next}${thru ? `&thru=${thru}` : ''}` : null;
  // client 2026-12-11: day 8 (the fast-forward) goes straight on to day 11 with no 24-hour countdown, as in the app (M-R461)
  if (ended && nextDay && journeyStraightOn(day)) return <GoOn href={nextDay} />;
  if (ended && nextDay)
    return (
      <>
        <ReviewBar day={day} scene={null} />
        <TomorrowScreen
          name={name}
          completedAt={null}
          skipLabel={STORIES[day]?.skipLabel ?? DEFAULT_SKIP_LABEL}
          skippedText={STORIES[day]?.skippedText}
          untilText={STORIES[day]?.untilText}
        art={STORIES[day]?.waitArt}
        music={STORIES[day]?.skipMusic}
          canSkip
        onUnlocked={() => window.location.assign(nextDay)}
        />
      </>
    );
  if (ended && halfScene) return <Ended text={`${halfScene} おわり`} again={`/kakunin-5798f28713/play?day=${q.get('day')}`} />;
  if (ended && firstVisit) return <Ended text="はじめての訪問 おわり" again={`/kakunin-5798f28713/play?day=fv-${firstVisit}`} />;
  if (ended && afterN)
    return (
      <Ended
        text={`会員${afterN}日目 おわり`}
        again={`/kakunin-5798f28713/play?day=m${afterN}`}
        next={afterN < 3 ? { href: `/kakunin-5798f28713/play?day=m${afterN + 1}`, label: `会員${afterN + 1}日目へ（24時間を飛ばす）` } : undefined}
      />
    );
  if (ended) return <Ended text={`${day}日目 おわり`} again={`/kakunin-5798f28713/play?day=${day}${at ? `&at=${at}` : ''}${thru ? `&thru=${thru}` : ''}${q.get('gate') === '1' ? '&gate=1' : ''}`} />;

  // at=<step type> (its first step) or i=<step index>
  const start = q.get('i')
    ? Number(q.get('i'))
    : at
      ? Math.max(
          0,
          story.steps.findIndex((s) => s.t === at),
        )
      : 0;
  return (
    <>
      <DemoDay
        key={`${q.get('day')}-${at}`}
        day={day}
        steps={story.steps}
        start={start}
        live={live}
        showGate={q.get('gate') === '1'}
        onNeoForm={(id) => setNeo(id)}
        onName={(n) => void onName(n)}
        onEnd={(a) => {
          // the review run remembers each day's answers for the next days (egg, joining early …), like the server does
          saveReviewStory(Object.fromEntries(Object.entries(a ?? {}).map(([k, v]) => [`${afterN ? `l2.m${afterN}` : `d${day}`}.${k}`, v])));
          setEnded(true);
        }}
        onScene={setScene}
        vars={{
          name,
          inviter: live && me?.invitedByName ? me.invitedByName : NO_INVITER_NAME,
          inviterMessage: q.get('msg') === '0' ? undefined : '宇宙で待ってる✌️ウヒョヒョ',
          // logged in: the member's own NEO and Bati (made for real on the Moon), like the members' journey
          neo: live && me && day >= 3 ? me.displayName : (neoForm(neo)?.name ?? (day >= 3 ? 'ミナト⭐︎' : undefined)),
          // ?bati=1: the stand-in {bati} on day 2 too (a start past its birth, e.g. at=batitalk)
          batiFood: live && me?.bati ? me.bati.food : day >= 3 || q.get('bati') === '1' ? 'ラーメン' : undefined,
          bati: live && me?.bati?.name ? me.bati.name : day >= 3 || q.get('bati') === '1' ? 'ぽん' : undefined,
          batiImage: live && me?.bati?.imageUrl ? me.bati.imageUrl : day >= 3 || q.get('bati') === '1' ? demoBati('ラーメン') : undefined,
          batiFaces: live ? me?.bati?.faces : undefined,
          look: live ? (me?.avatarUrl ?? undefined) : q.get('look') === '1' ? DEMO_LOOK : undefined,
          lookChibi: live ? (me?.lookChibi ?? undefined) : undefined,
          lookStandee: live ? (me?.lookStandee ?? undefined) : q.get('look') === '1' ? DEMO_LOOK : undefined,
          lookBack: live ? (me?.lookBack ?? undefined) : undefined,
          talkLook: live ? (me?.talk ?? null) : null,
          batiTalk: live ? (me?.bati?.talk ?? null) : null,
          kimorinStar: kimorinStarOf(day),
          kimorinRobe: day >= 3,
          made: previewMade(day),
          story: (() => {
            const st = { 'd1.choice1': '行きたい', 'd1.f_d01_talk': '話を聞いてみる', ...reviewStory };
            return { ...st, ...joinFlags(st) };
          })(),
        }}
      />
      <BackLink live={live} story />
      <ReviewBar day={afterN ? `会員${afterN}日目` : day} scene={scene} />
      {guest && <GuestNote />}
    </>
  );
}

/**
 * The real API but nobody logged in on this browser: the mic works, but the look, Bati and the talk with Bati are
 * the browser's stand-ins (story chat 2026-10-29: check it as the members get it — log in first, then come back).
 */
function GuestNote() {
  const [shut, setShut] = useState(false);
  if (shut) return null;
  return (
    <div className="fixed inset-x-3 top-[calc(100px+env(safe-area-inset-top))] z-[400] rounded-xl bg-black/75 px-3 py-2 text-center text-[11px] leading-relaxed text-amber-50 backdrop-blur">
      いまは仮の絵で動いています（姿の絵・バティ・バティとのおしゃべり）。本番と同じにするには、
      <a href="/" className="font-bold underline">
        先にログイン
      </a>
      してから、このページを開きなおしてください（作ったものは、そのアカウントに残ります）
      <button onClick={() => setShut(true)} className="ml-2 text-white/50" aria-label="とじる">
        ✕
      </button>
    </div>
  );
}

function BackLink({ live, story }: { live?: boolean; story?: boolean }) {
  return (
    // a small round button low on the left, clear of the worlds' tabs and titles (story chat 2026-11-02). In the story
    // it sits high on the left instead, under the top bar: low on the left it covered the start of the subtitles
    // (review of M-R251, D04-S005)
    <Link
      href="/kakunin-5798f28713"
      aria-label="確認用ページへ"
      className={`fixed ${story ? 'top-[calc(56px+env(safe-area-inset-top))]' : 'bottom-[calc(96px+env(safe-area-inset-bottom))]'} left-2 z-[400] flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-[13px] text-white/70 backdrop-blur`}
    >
      ←{live && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-emerald-400" />}
    </Link>
  );
}

function Ended({ text, again, next }: { text: string; again?: string; next?: { href: string; label: string } }) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-4 bg-[#07060d] text-white">
      <p className="tracking-[0.3em] text-amber-100">{text}</p>
      {next && (
        <a href={next.href} className="rounded-full bg-gradient-to-b from-amber-300 to-orange-500 px-7 py-3 text-[15px] font-bold text-white shadow-lg">
          {next.label}
        </a>
      )}
      {again && (
        <a href={again} className="rounded-full border border-amber-200/40 px-5 py-2 text-sm">
          もう一度
        </a>
      )}
      <Link href="/kakunin-5798f28713" className="text-sm text-white/60 underline">
        確認用ページへもどる
      </Link>
    </main>
  );
}

/** the review run's answers (d<day>.<key>, sys.<key>), kept in this browser across the days */
const REVIEW_STORY = 'obolo.review.story';
/** look=1: a sample member cut-out (the talk's stand-in figure) */
const DEMO_LOOK = '/talk/user/stand.webp';
function loadReviewStory(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(REVIEW_STORY) ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
}
function saveReviewStory(a: Record<string, string>) {
  try {
    localStorage.setItem(REVIEW_STORY, JSON.stringify({ ...loadReviewStory(), ...a }));
  } catch {
    /* private window */
  }
}

/** the straight-on days' end: the next day at once (StoryDay does the same in the app) */
function GoOn({ href }: { href: string }) {
  useEffect(() => {
    window.location.assign(href);
  }, [href]);
  return <div className="fixed inset-0 bg-black" />;
}
