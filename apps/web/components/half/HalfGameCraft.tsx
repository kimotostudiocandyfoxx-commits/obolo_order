'use client';

import { HALF_GAME_STAGE_SECONDS, HALF_MAKE_MANA, HALF_MAKE_STEP, halfGameModeOf, halfGameStages, halfGameWorldOf, type HalfCraftView, type HalfGameView } from '@obolo/shared';
import { useEffect, useRef, useState } from 'react';
import { getApi } from '@/lib/api';
import type { StoryVars } from '@/lib/onboarding/script';
import { HalfRhythm, type HalfRhythmStage } from './HalfRhythm';

const uuid = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : '00000000-0000-4000-8000-' + String(Date.now()).padStart(12, '0').slice(-12));
/** the magic marked learned once it is made (the server keeps the order and the 88 minutes; a resend is a no-op) */
const learn = (n: number) => getApi().halfLearned(n).catch(() => undefined);

function Making({ label }: { label: string }) {
  return (
    <div className="fixed inset-0 z-[61] grid place-items-center bg-[radial-gradient(ellipse_at_center,rgba(40,48,96,.55),rgba(4,6,20,.88))]" data-testid="half-making">
      <div className="text-center">
        <span className="mx-auto block h-24 w-24 animate-spin rounded-full border-2 border-slate-200/70 border-t-transparent [animation-duration:2.4s]" />
        <p className="mt-5 text-[13px] tracking-[.2em] text-slate-100/85">{label}</p>
      </div>
    </div>
  );
}

function Failed({ onRetry, onLater }: { onRetry: () => void; onLater: () => void }) {
  return (
    <div className="fixed inset-0 z-[61] grid place-items-center bg-black/70 px-6" data-testid="half-make-failed">
      <div className="w-full max-w-xs rounded-2xl border border-slate-200/30 bg-[#0d1230]/95 p-5 text-center text-slate-100">
        <p className="text-[14px] leading-relaxed">うまく作れなかった……。使ったマナは、もどしてあるよ。</p>
        <div className="mt-4 flex justify-center gap-2">
          <button type="button" onClick={onRetry} className="rounded-full bg-slate-100 px-5 py-2 text-[13px] font-bold text-slate-900">
            もう一度
          </button>
          <button type="button" onClick={onLater} className="rounded-full border border-slate-200/40 px-5 py-2 text-[13px]">
            あとで
          </button>
        </div>
      </div>
    </div>
  );
}

/** HALF-S008: made (paid once), its card, then the member's songs played (stage 1 the first trip's, stage 2 the 中級 one) */
function GameMake({ said, muted, onDone }: { said: [string, string]; muted?: boolean; onDone: (r: string) => void }) {
  const [view, setView] = useState<HalfGameView | null>(null);
  const [stages, setStages] = useState<HalfRhythmStage[] | null>(null);
  const [phase, setPhase] = useState<'making' | 'card' | 'play' | 'failed'>('making');
  const [tries, setTries] = useState(0);
  const world = halfGameWorldOf(said[0], said[0].length);
  const mode = halfGameModeOf(said[1]);
  useEffect(() => {
    let off = false;
    setPhase('making');
    void Promise.all([
      getApi().halfMakeGame({ world, mode, confirm: { id: uuid(), price: HALF_MAKE_MANA.game } }),
      getApi()
        .savedSongs()
        .catch(() => []),
    ])
      .then(([v, songs]) => {
        if (off) return;
        const st = halfGameStages(songs).map(({ song, seconds }) => ({ url: song.url, bpm: song.bpm, seconds, title: song.title }));
        // a member with no song yet: one silent stage on the 中級 tempo
        setStages(st.length ? st : [{ url: null, bpm: 135, seconds: HALF_GAME_STAGE_SECONDS[1], title: '' }]);
        setView(v);
        setPhase('card');
      })
      .catch(() => !off && setPhase('failed'));
    return () => {
      off = true;
    };
  }, [world, mode, tries]);
  if (phase === 'failed') return <Failed onRetry={() => setTries((n) => n + 1)} onLater={() => onDone('failed')} />;
  if (phase === 'making' || !view || !stages) return <Making label="リズムを、ここに……" />;
  if (phase === 'play')
    return (
      <HalfRhythm
        stages={stages}
        mode={mode}
        view={view}
        muted={muted}
        onDone={() => {
          void learn(HALF_MAKE_STEP.game);
          onDone('made');
        }}
      />
    );
  return (
    <div className="fixed inset-0 z-[61] grid place-items-center bg-black/55 px-6" data-testid="half-game-card">
      <div className="w-full max-w-xs animate-[fadeUp_0.5s_ease-out] rounded-3xl border border-slate-200/40 p-5 text-center text-white shadow-[0_0_40px_rgba(200,210,255,.35)]" style={{ background: `linear-gradient(160deg, ${view.colors.bg}, #05061a)` }}>
        <p className="text-[11px] tracking-[.24em] text-slate-200/70">中級ゲーム</p>
        <p className="mt-2 text-[20px] font-bold" style={{ color: view.colors.good }}>
          {view.title}
        </p>
        <p className="mt-2 text-[12px] leading-relaxed text-slate-100/80">{view.howTo}</p>
        <p className="mt-1 text-[11px] text-slate-200/60">{stages.length}面</p>
        <p className="mt-5 text-[13px] tracking-[.2em] text-slate-100">遊んでみよう</p>
        <button type="button" onClick={() => setPhase('play')} className="mt-3 rounded-full px-8 py-2.5 text-[14px] font-bold text-slate-900" style={{ background: view.colors.good }} data-testid="half-game-play">
          遊ぶ
        </button>
      </div>
    </div>
  );
}

/** HALF-S009: made (paid once) and cut out — turning on its own with no background — then 〔マイショップに並べる〕 */
function CraftMake({ said, vars, onDone }: { said: [string, string]; vars: StoryVars; onDone: (r: string) => void }) {
  const [view, setView] = useState<HalfCraftView | null>(null);
  const [phase, setPhase] = useState<'making' | 'item' | 'shelved' | 'failed'>('making');
  const [tries, setTries] = useState(0);
  const done = useRef(false);
  const what = /^(話してみる|おまかせ)$/.test(said[0].trim()) ? '' : said[0];
  const animal = /する/.test(said[1]) && !/しない/.test(said[1]) ? vars.animal : undefined;
  useEffect(() => {
    let off = false;
    setPhase('making');
    void getApi()
      .halfMakeCraft({ said: what, ...(animal ? { animal } : {}), confirm: { id: uuid(), price: HALF_MAKE_MANA.craft } })
      .then((v) => {
        if (off) return;
        setView(v);
        setPhase('item');
      })
      .catch(() => !off && setPhase('failed'));
    return () => {
      off = true;
    };
  }, [what, animal, tries]);
  if (phase === 'failed') return <Failed onRetry={() => setTries((n) => n + 1)} onLater={() => onDone('failed')} />;
  if (phase === 'making' || !view) return <Making label="かたちを、ここに……" />;
  const shelve = () => {
    if (done.current) return;
    done.current = true;
    setPhase('shelved');
    void getApi()
      .flyGoods(view.goodsId, true)
      .catch(() => undefined)
      .finally(() => {
        void learn(HALF_MAKE_STEP.craft);
        setTimeout(() => onDone('made'), 2200);
      });
  };
  return (
    <div className="fixed inset-0 z-[61] flex flex-col items-center justify-center bg-[radial-gradient(ellipse_at_center,rgba(255,236,250,.22),rgba(10,8,30,.9))] px-6" data-testid="half-craft" data-phase={phase}>
      <div className="relative h-56 w-56 [perspective:700px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={view.url} alt={view.title} className={`absolute inset-0 h-full w-full object-contain drop-shadow-[0_14px_18px_rgba(0,0,0,.45)] ${phase === 'item' ? 'animate-[halfTurn_5s_linear_infinite]' : 'transition-all duration-700 [transform:translateY(80px)_scale(.55)]'}`} />
      </div>
      {phase === 'shelved' && <div className="mt-[-30px] h-3 w-64 rounded bg-gradient-to-b from-amber-200/90 to-amber-700/90 shadow-[0_8px_18px_rgba(0,0,0,.5)]" />}
      <p className="mt-4 text-[16px] font-bold text-white">{view.title}</p>
      {phase === 'item' ? (
        <>
          <p className="mt-4 text-[13px] tracking-[.2em] text-slate-100">お店に並べてみよう</p>
          <button type="button" onClick={shelve} className="mt-3 rounded-full bg-amber-100 px-7 py-2.5 text-[14px] font-bold text-amber-950" data-testid="half-craft-shelve">
            マイショップに並べる
          </button>
        </>
      ) : (
        <p className="mt-4 text-[12px] text-slate-200/80">マイショップの棚に、並んだ</p>
      )}
      <style>{'@keyframes halfTurn{from{transform:rotateY(0deg)}to{transform:rotateY(360deg)}}'}</style>
    </div>
  );
}

/**
 * 半月編 H5 (HALF-S008 / HALF-S009; step 'halfwork'): the 中級 game or craft, after the member's 〔使う〕 and the silver
 * circle. Paid with the server's quote (HALF_MAKE_MANA) and made once — a replay gets the same work back. A making that
 * failed was given back; the member may try again (nothing was made) or leave it for later ('failed').
 */
export function HalfGameCraft({ what, said, vars, muted, onDone }: { what: 'game' | 'craft'; said: [string, string]; vars: StoryVars; muted?: boolean; onDone: (r: 'made' | 'failed' | string) => void }) {
  return what === 'game' ? <GameMake said={said} muted={muted} onDone={onDone} /> : <CraftMake said={said} vars={vars} onDone={onDone} />;
}
