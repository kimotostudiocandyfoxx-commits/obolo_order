'use client';

import { HALF_ANGLE_JA, HALF_ANGLES, HALF_MOVIE_CUTS_MAX, HALF_PLACE_OMAKASE, halfAngleOf, type HalfAngle, type HalfBookPage, type JobView, type MvProjectView } from '@obolo/shared';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { getApi } from '@/lib/api';
import { ApiError } from '@/lib/api/types';
import type { StoryVars } from '@/lib/onboarding/script';
import { HalfWork, halfWork } from './HalfWork';

type What = 'art' | 'movie' | 'cutpick' | 'cutangle' | 'cuts' | 'animate' | 'bookbase' | 'book' | 'bookpick' | 'bookpage' | 'learn';
type Scene = { url: string; tags?: string };

/**
 * 半月編 H2 (story P06, M-R494 / M-R502): the tutorial's 中級 makings as steps of the story — the art (HALF-S003), the
 * movie and its cuts (HALF-S005), the book (HALF-S007). Each is made once (the server keeps it: no 作り直す) and charged
 * as usual; what it made is kept in the story's answers (strings), so a resumed scene finds it. 'learn' tells the server
 * the magic is learned (its order and 88-minute clock are the server's).
 */
export function HalfMake({ what, n, answers, vars, onDone }: { what: What; n?: number; answers: Record<string, string>; vars: StoryVars; onDone: (saved: Record<string, string>) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [card, setCard] = useState<ReactNode>(null);
  const [next, setNext] = useState<Record<string, string> | null>(null);
  const started = useRef(false);
  const json = <T,>(k: string, dflt: T): T => {
    try {
      return answers[k] ? (JSON.parse(answers[k]) as T) : dflt;
    } catch {
      return dflt;
    }
  };
  const scenes = json<Scene[]>('f_half_scenes', []);
  const pages = json<HalfBookPage[]>('f_book_pages', []);

  const fail = (e: unknown) => {
    const code = e instanceof ApiError ? e.code : '';
    setErr(
      code === 'NO_MANA'
        ? 'マナが足りないみたい。マナジェムが光ったら、また続きから。'
        : code === 'HALF_MADE'
          ? 'この中級は、1回だけ。もう作ってあるよ。'
          : code === 'HALF_WAIT'
            ? 'まだ、次の魔法の時間じゃないみたい。'
            : 'うまく作れなかった……。もう一回、やってみよう。',
    );
    setBusy(false);
  };

  /** a background job (the MV) until it is done */
  const waitJob = async (job: JobView): Promise<MvProjectView> => {
    let j = job;
    for (let k = 0; k < 400 && j.status !== 'done' && j.status !== 'failed'; k++) {
      await new Promise((r) => setTimeout(r, 3000));
      j = await getApi().getJob(j.id);
    }
    const mv = (j.result as { mv?: MvProjectView } | null)?.mv;
    if (j.status !== 'done' || !mv || mv.status === 'failed') throw new Error('mv failed');
    return mv;
  };
  const scenesOf = (mv: MvProjectView): Scene[] => (mv.cut?.scenes ?? []).map((s) => ({ url: s.url, ...(s.tags ? { tags: s.tags } : {}) }));
  const absolute = (u: string) => (typeof window !== 'undefined' ? new URL(u, window.location.origin).toString() : u);
  /** kept in Bluena (a Moon work); a failure here never stops the story */
  const keep = (kind: 'art' | 'novel', image: string, title: string, text?: string) =>
    getApi()
      .createMoonWork({ kind, version: { ref: null, prompt: '', title, ...(text ? { text } : {}), image: absolute(image), at: new Date().toISOString() }, materials: [] } as never)
      .catch(() => undefined);

  const go = async () => {
    setErr(null);
    setBusy(true);
    const api = getApi();
    try {
      if (what === 'learn') {
        await api.halfLearned(n ?? 0).catch(() => undefined);
        return onDone({});
      }
      if (what === 'art') {
        const said = (answers.f_place ?? '').trim();
        const place = !said || said === 'おまかせ' ? HALF_PLACE_OMAKASE[Math.floor(Math.random() * HALF_PLACE_OMAKASE.length)] : said.slice(0, 120);
        const a = halfAngleOf(answers.f_angle);
        const angle = a === 'low' || a === 'aerial' ? a : 'wide';
        const r = await api.halfArt({ place, angle, bati2Image: vars.bati2Image ?? null });
        void keep('art', r.url, place);
        setCard(<HalfWork w={halfWork('art', { id: 'half-art', title: `〈${place}〉〈${HALF_ANGLE_JA[angle]}〉`, image: r.url, prompt: place })} />);
        setNext({ f_place_made: place, f_half_art: r.url });
      } else if (what === 'movie') {
        // the review page (demo) has no saved song: a stand-in id, so the scene plays on
        const songId = answers.f_half_song || (await api.savedSongs().catch(() => []))[0]?.id || (api.mode === 'live' ? undefined : 'demo-song');
        if (!songId) throw new ApiError(409, 'NO_SONG', 'no song');
        const r = await api.halfMovie(songId);
        const mv = await waitJob(r.job);
        setCard(<Movie mv={mv} />);
        setNext({ f_half_mv: r.mvId, f_half_scenes: JSON.stringify(scenesOf(mv)) });
      } else if (what === 'cuts') {
        const ks = json<number[]>('f_half_cuts', []);
        const angles = json<HalfAngle[]>('f_half_angles', []);
        const mv = await waitJob(await api.halfCuts(answers.f_half_mv ?? '', { scenes: ks, angles }));
        setCard(<Movie mv={mv} mark={ks} />);
        setNext({ f_half_scenes: JSON.stringify(scenesOf(mv)) });
      } else if (what === 'animate') {
        // 中級ムービー魔法 (M-D001): the one redrawn cut moves (about 5 seconds) and takes its place in the MV
        const k = json<number[]>('f_half_cuts', [])[0] ?? 0;
        const mv = await waitJob(await api.halfAnimate(answers.f_half_mv ?? '', { scene: k }));
        setCard(<Movie mv={mv} mark={[k]} />);
        setNext({ f_half_scenes: JSON.stringify(scenesOf(mv)), f_half_animated: String(k) });
      } else if (what === 'book') {
        const side = (answers.f_book_side ?? '').startsWith('前') ? 'before' : 'after';
        const raw = (answers.f_book_said ?? '').trim();
        const said = !raw || raw === 'おまかせ' ? 'ふたりの、ちいさな冒険' : raw.slice(0, 400);
        const base = json<HalfBookPage[]>('f_book_base', []);
        const r = await api.halfBook({ side, said, context: base.map((p) => p.caption ?? '').filter(Boolean).slice(0, 8) });
        const all = side === 'before' ? [...r.pages, ...base] : [...base, ...r.pages];
        void keep('novel', all[0]?.image ?? '', said.slice(0, 40), JSON.stringify(all));
        setCard(<Book pages={all} />);
        setNext({ f_book_pages: JSON.stringify(all) });
      } else if (what === 'bookpage') {
        const k = Number(answers.f_book_page ?? '0');
        const p = pages[k];
        const prompt = p?.prompt ?? `A page of a picture book, the same scene drawn again with rich detail: ${p?.caption ?? 'the main character and their companion'}`;
        const r = await api.halfBookPage(prompt);
        const all = pages.map((x, i) => (i === k ? { ...x, image: r.url } : x));
        setCard(<Book pages={all} start={k} />);
        setNext({ f_book_pages: JSON.stringify(all) });
      }
      setBusy(false);
    } catch (e) {
      fail(e);
    }
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (what === 'bookbase') {
      // the MV's cuts are the book's pages as they are (no mana); no MV: the 中級 art
      const base: HalfBookPage[] = scenes.length ? scenes.map((s) => ({ kind: 'mv', image: s.url, ...(s.tags ? { caption: '', prompt: s.tags } : {}) })) : answers.f_half_art ? [{ kind: 'mv', image: answers.f_half_art }] : [];
      setCard(<Book pages={base} />);
      setNext({ f_book_base: JSON.stringify(base) });
      return;
    }
    if (what === 'cutpick' || what === 'cutangle' || what === 'bookpick') return;
    void go();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (what === 'cutpick') return <CutPick scenes={scenes} onDone={(ks) => onDone({ f_half_cuts: JSON.stringify(ks), f_half_cuts_n: String(ks.length) })} />;
  if (what === 'cutangle') return <CutAngle scenes={scenes} picked={json<number[]>('f_half_cuts', [])} onDone={(as) => onDone({ f_half_angles: JSON.stringify(as) })} />;
  if (what === 'bookpick') return <PagePick pages={pages} onDone={(k) => onDone({ f_book_page: String(k) })} />;
  if (what === 'learn') return null;

  return (
    <Panel>
      {busy && <p className="py-6 text-center text-sm text-[#e8ddb8]" data-testid="half-making">{what === 'art' ? '描いています……' : what === 'book' || what === 'bookpage' ? 'ページを描いています……' : 'MVを作っています……'}</p>}
      {err && (
        <div className="py-3 text-center" data-testid="half-error">
          <p className="text-sm text-white/85">{err}</p>
          <button type="button" className="mt-3 rounded-full border border-[rgba(240,215,150,.45)] px-5 py-2 text-sm text-[#f3e3b4]" onClick={() => void go()}>
            もう一回
          </button>
        </div>
      )}
      {card}
      {next && !busy && (
        <div className="mt-3 flex justify-center">
          <button type="button" data-testid="half-next" className="rounded-full bg-[linear-gradient(180deg,#f6dc93,#c9963f)] px-7 py-2.5 text-sm font-semibold text-[#1b1530] shadow-[0_2px_12px_rgba(240,200,120,.35)]" onClick={() => onDone(next)}>
            つぎへ
          </button>
        </div>
      )}
    </Panel>
  );
}

function Panel({ children }: { children: ReactNode }) {
  return (
    <div className="absolute inset-x-0 bottom-0 z-[40] flex justify-center px-4 pb-[calc(20px+env(safe-area-inset-bottom))]">
      <div className="w-full max-w-[420px] rounded-2xl border border-[rgba(240,215,150,.35)] bg-[rgba(14,18,52,.86)] p-3 shadow-[0_10px_40px_rgba(0,0,0,.5)] backdrop-blur-md" data-testid="half-panel">
        {children}
      </div>
    </div>
  );
}


function Strip({ scenes, mark = [], picked = [], onTap }: { scenes: Scene[]; mark?: number[]; picked?: number[]; onTap?: (k: number) => void }) {
  return (
    <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1" data-testid="half-strip">
      {scenes.map((s, k) => (
        <button
          key={k}
          type="button"
          disabled={!onTap}
          onClick={() => onTap?.(k)}
          className={`relative h-[68px] w-[48px] shrink-0 overflow-hidden rounded-md border ${picked.includes(k) ? 'border-[#f3e3b4] ring-2 ring-[#f3e3b4]' : mark.includes(k) ? 'border-[#c9d4ff] ring-2 ring-[#c9d4ff]' : 'border-white/15'}`}
          aria-label={`カット ${k + 1}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={s.url} alt="" className="h-full w-full object-cover" />
          {picked.includes(k) && <span className="absolute inset-x-0 bottom-0 bg-black/55 text-center text-[10px] text-[#f3e3b4]">{picked.indexOf(k) + 1}</span>}
        </button>
      ))}
    </div>
  );
}

function Movie({ mv, mark }: { mv: MvProjectView; mark?: number[] }) {
  const scenes: Scene[] = (mv.cut?.scenes ?? []).map((s) => ({ url: s.url }));
  return (
    <div data-testid="half-movie">
      {mv.videoUrl || mv.posterUrl ? <HalfWork w={halfWork('video', { id: `half-mv-${mv.id}`, title: '', video: mv.videoUrl ?? undefined, poster: mv.posterUrl ?? null, image: mv.videoUrl ? undefined : (mv.posterUrl ?? undefined) })} /> : null}
      <Strip scenes={scenes} mark={mark} />
    </div>
  );
}

function CutPick({ scenes, onDone }: { scenes: Scene[]; onDone: (ks: number[]) => void }) {
  const [picked, setPicked] = useState<number[]>([]);
  const tap = (k: number) => setPicked((p) => (p.includes(k) ? p.filter((x) => x !== k) : p.length >= HALF_MOVIE_CUTS_MAX ? [...p.slice(1), k] : [...p, k]));
  return (
    <Panel>
      <p className="text-center text-xs text-[#cfd3f5]">動かす場面を、タップで1つ選ぼう</p>
      <Strip scenes={scenes} picked={picked} onTap={tap} />
      <div className="mt-3 flex justify-center gap-2">
        <button type="button" className="rounded-full border border-white/25 px-5 py-2 text-sm text-white/85" onClick={() => onDone([])} data-testid="half-keep">
          このまま
        </button>
        <button type="button" disabled={!picked.length} className="rounded-full bg-[linear-gradient(180deg,#f6dc93,#c9963f)] px-6 py-2 text-sm font-semibold text-[#1b1530] disabled:opacity-40" onClick={() => onDone(picked)} data-testid="half-pick">
          これにする
        </button>
      </div>
    </Panel>
  );
}

function CutAngle({ scenes, picked, onDone }: { scenes: Scene[]; picked: number[]; onDone: (as: HalfAngle[]) => void }) {
  const [as, setAs] = useState<(HalfAngle | null)[]>(picked.map(() => null));
  return (
    <Panel>
      {picked.map((k, j) => (
        <div key={k} className="mb-2 flex items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={scenes[k]?.url} alt="" className="h-[60px] w-[42px] shrink-0 rounded object-cover" />
          <div className="flex flex-wrap gap-1.5">
            {HALF_ANGLES.map((a) => (
              <button key={a} type="button" onClick={() => setAs((x) => x.map((y, i) => (i === j ? a : y)))} className={`rounded-full border px-3 py-1.5 text-xs ${as[j] === a ? 'border-[#9db4ff] bg-[rgba(110,140,255,.25)] text-white' : 'border-white/20 text-white/80'}`}>
                {HALF_ANGLE_JA[a]}
              </button>
            ))}
          </div>
        </div>
      ))}
      <div className="mt-2 flex justify-center">
        <button type="button" disabled={as.some((a) => !a)} className="rounded-full bg-[linear-gradient(180deg,#f6dc93,#c9963f)] px-7 py-2.5 text-sm font-semibold text-[#1b1530] disabled:opacity-40" onClick={() => onDone(as as HalfAngle[])} data-testid="half-angles">
          これにする
        </button>
      </div>
    </Panel>
  );
}

/** a page: the picture, its narration box and the balloons laid on by the app (never painted: HALF-S007's note) */
function Page({ p }: { p: HalfBookPage }) {
  return (
    <div className="relative mx-auto aspect-[2/3] max-h-[50vh] overflow-hidden rounded-lg bg-black" data-testid={`half-page-${p.kind}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={p.image} alt="" className="h-full w-full object-cover" />
      {p.caption && <div className="absolute left-2 top-2 max-w-[70%] rounded-sm bg-white/90 px-2 py-1 text-[11px] leading-snug text-black">{p.caption}</div>}
      {p.bubbles?.map((b, i) => (
        <div key={i} className={`absolute max-w-[60%] rounded-[50%] border-2 border-black bg-white px-3 py-2 text-center text-[11px] font-semibold leading-snug text-black ${i % 2 ? 'right-2' : 'left-2'}`} style={{ bottom: `${12 + i * 22}%` }}>
          {b.text}
        </div>
      ))}
      {p.sfx && <div className="absolute right-3 top-3 rotate-[-8deg] text-2xl font-black text-[#ffef7a] [-webkit-text-stroke:1.5px_#000]">{p.sfx}</div>}
    </div>
  );
}

function Book({ pages, start = 0 }: { pages: HalfBookPage[]; start?: number }) {
  const [k, setK] = useState(start);
  if (!pages.length) return null;
  const p = pages[Math.min(k, pages.length - 1)];
  return (
    <div data-testid="half-book">
      <Page p={p} />
      <div className="mt-2 flex items-center justify-center gap-3 text-sm text-[#e8ddb8]">
        <button type="button" disabled={k <= 0} onClick={() => setK(k - 1)} className="px-3 disabled:opacity-30" aria-label="まえのページ">
          ‹
        </button>
        <span className="text-xs">
          {k + 1} / {pages.length}
        </span>
        <button type="button" disabled={k >= pages.length - 1} onClick={() => setK(k + 1)} className="px-3 disabled:opacity-30" aria-label="つぎのページ">
          ›
        </button>
      </div>
    </div>
  );
}

function PagePick({ pages, onDone }: { pages: HalfBookPage[]; onDone: (k: number) => void }) {
  return (
    <Panel>
      <p className="text-center text-xs text-[#cfd3f5]">中級の絵にしたいページを、1つ選ぼう</p>
      <div className="mt-2 grid grid-cols-4 gap-1.5" data-testid="half-pages">
        {pages.map((p, k) => (
          <button key={k} type="button" onClick={() => onDone(k)} className="overflow-hidden rounded-md border border-white/15" aria-label={`ページ ${k + 1}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.image} alt="" className="aspect-[2/3] w-full object-cover" />
          </button>
        ))}
      </div>
    </Panel>
  );
}
