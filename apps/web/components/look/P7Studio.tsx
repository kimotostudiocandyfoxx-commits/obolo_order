'use client';

import {
  P7_ACCENTS,
  P7_FACES,
  P7_SETS,
  P7_START_FACES,
  isP7Start,
  p7Accent,
  p7AccentOfColour,
  p7BackdropOf,
  p7Body,
  p7Face,
  p7FaceLayerOf,
  p7PreviewOf,
  type LookGachaCandidate,
  type Me,
  type P7AccentId,
  type P7Face,
  type P7Set,
} from '@obolo/shared';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { getApi } from '@/lib/api';
import { spriteUrl } from '@/lib/onboarding/media';
import type { StepLine } from './LookSteps';

/**
 * Client 2026-12-13 (persona v7, shared persona7.ts): the Moon Day 2 profile step after the face was shown (LookGacha's
 * camera) — the 8 personas of one set painted from the member's face, each landing as it is ready on its own place; the
 * toggle かっこいい系 / きれい系 (never a gender) at any time; one picked, then the outfit accent (8 + おまかせ, previewed live
 * with the very blend the server paints) and a face item (masks of the world, sunglasses, a cloth mask: a light preview
 * shape; painted into the head on 決定); 決定 makes it the member's look. Friendly words for: no face, too long, a failure.
 */
const SERIF = '"Shippori Mincho", "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';
/** the whole making's longest wait */
const MAKE_MAX_MS = 240_000;
/** the start look's usual making time (one painted head, then the swap; lab 2026-12-14: 100–110 s): its brush progress fills over this */
const START_EXPECT_MS = 100_000;
/** the start look's own robe colour (KIMORIN's red, the おまかせ swatch there) */
const START_RED = '#8f2a22';
const LINES = {
  making: '筆が、あなたの姿を描いている……',
  startMaking: '筆が、あなたの顔を描いている……',
  startReady: 'キモリンとおそろい。色を選んでね',
  hood: 'フードの色',
  pick: 'さあ、どの姿で生きる？',
  accent: '差し色を選ぼう',
  face: '顔をかくすものも、つけられるよ',
  saving: '姿を仕上げている……',
  noFace: '顔がうまく見えなかった……明るい所で、顔をまっすぐ写してね',
  slow: '時間がかかりすぎた……もう一度ためしてね',
  failed: 'うまく描けなかった……もう一度ためしてね',
  saveFailed: 'うまく仕上がらなかった……もう一度「決定」を押してね',
} as const;

type Meta = { face: [number, number, number, number]; lm: [number, number][] };

export function P7Studio({
  photo,
  colour,
  planet,
  guide,
  onRetake,
  onDone,
}: {
  photo: { mime: 'image/jpeg'; data: string };
  colour: string;
  planet: string;
  /** who speaks (OBOLON / KIMORIN / Bati: the story's line owner) */
  guide: StepLine;
  /** back to the camera (no face found) */
  onRetake: () => void;
  onDone: (url: string, me: Me | null, card: number) => void;
}) {
  const [set, setSet] = useState<P7Set | null>(null);
  const [cands, setCands] = useState<LookGachaCandidate[]>([]);
  const [making, setMaking] = useState(true);
  const [err, setErr] = useState<{ text: string; retake?: boolean } | null>(null);
  const [view, setView] = useState<'grid' | 'pick' | 'dress' | 'saving'>('grid');
  const [at, setAt] = useState(0);
  // the start look's hood begins in the colour just picked at the water bowl
  const [accent, setAccent] = useState<P7AccentId>(() => p7AccentOfColour(colour));
  const [face, setFace] = useState<string | null>(null);
  /** client 2026-12-14: KIMORIN's hood first (one picture, straight to the colour); the 16 types only once unlocked */
  const [start, setStart] = useState<boolean | null>(null);
  const [t0, setT0] = useState(() => Date.now());
  const pullId = useRef(0);
  useEffect(() => {
    let live = true;
    getApi()
      .me()
      .then((m) => live && setStart((cur) => cur ?? m.story?.['sys.p7types'] !== '1'))
      .catch(() => live && setStart((cur) => cur ?? true));
    return () => {
      live = false;
    };
  }, []);
  // the server has the last word: what it painted decides the screen
  const seen = (c: LookGachaCandidate) => {
    const s = isP7Start(c.archetype);
    setStart(s);
    if (s) {
      setAt(0);
      setView('dress');
    }
  };

  const pull = async (want?: P7Set) => {
    const me = ++pullId.current;
    const mine = () => me === pullId.current;
    setErr(null);
    setCands([]);
    setMaking(true);
    setView('grid');
    setT0(Date.now());
    let got = 0;
    const late = setTimeout(() => {
      if (!mine()) return;
      pullId.current++;
      setMaking(false);
      if (!got) setErr({ text: LINES.slow });
    }, MAKE_MAX_MS);
    try {
      const r = await getApi().lookGacha({ photo, via: 'camera', colour: colour as never, planet: planet as never, ...(want ? { set: want } : {}) }, (c) => {
        if (!mine()) return;
        got++;
        seen(c);
        setCands((cs) => (cs.some((x) => x.id === c.id) ? cs : [...cs, c].sort((a, b) => (a.place ?? 0) - (b.place ?? 0))));
      });
      if (!mine()) return;
      if (r.set) setSet(r.set);
      if (r.candidates[0]) seen(r.candidates[0]);
      setCands((cs) => [...cs, ...r.candidates.filter((c) => !cs.some((x) => x.id === c.id))].sort((a, b) => (a.place ?? 0) - (b.place ?? 0)));
      if (!r.candidates.length) setErr({ text: LINES.failed });
    } catch (e) {
      if (!mine()) return;
      const code = (e as { code?: string })?.code;
      setErr(code === 'P7_NO_FACE' ? { text: LINES.noFace, retake: true } : { text: LINES.failed });
    } finally {
      clearTimeout(late);
      if (mine()) setMaking(false);
    }
  };
  useEffect(() => {
    void pull();
    return () => {
      pullId.current++;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggle = (s: P7Set) => {
    if (s === set && (making || cands.length)) return;
    setSet(s);
    void pull(s);
  };
  const picked = cands[at] ?? null;
  const decide = async () => {
    if (!picked) return;
    setView('saving');
    setErr(null);
    try {
      const r = await getApi().lookP7Wear({ id: picked.id, body: picked.archetype, accent, face, photo });
      onDone(r.stand.url, r.me ?? null, (picked.place ?? at) + 1);
    } catch {
      setErr({ text: LINES.saveFailed });
      setView('dress');
    }
  };

  const line = err
    ? err.text
    : start !== false && view === 'grid'
      ? LINES.startMaking
      : view === 'grid'
        ? making
          ? LINES.making
          : LINES.pick
        : view === 'pick'
          ? LINES.pick
          : view === 'saving'
            ? LINES.saving
            : start !== false
              ? LINES.startReady
              : LINES.accent;
  const faces = start !== false ? P7_START_FACES : P7_FACES;
  return (
    <div className="absolute inset-0 z-[30] overflow-hidden bg-[#0b0a14] text-amber-50" data-testid="p7-studio" data-view={view} style={{ fontFamily: SERIF }}>
      <style>{P7_CSS}</style>
      <InkSky busy={making || view === 'saving'} />
      <Guide line={{ ...guide, text: line }} />
      {/* the set toggle: never a gender, switchable at any time */}
      {start === false && (view === 'grid' || view === 'pick') && (
        <div className="absolute inset-x-0 top-[9.6rem] z-20 flex justify-center" data-testid="p7-sets">
          <div className="flex rounded-full border border-amber-200/40 bg-black/50 p-1 backdrop-blur-sm">
            {P7_SETS.map((s) => (
              <button
                key={s.id}
                type="button"
                data-testid={`p7-set-${s.id}`}
                onClick={() => toggle(s.id)}
                className={`min-h-[40px] rounded-full px-4 text-[13px] tracking-wider transition ${set === s.id ? 'bg-amber-200 text-black' : 'text-amber-50/80'}`}
              >
                {s.ja}
              </button>
            ))}
          </div>
        </div>
      )}
      {view === 'grid' && start !== false && (
        <StartMaking t0={t0} busy={making} err={err} onRetake={onRetake} onAgain={() => void pull()} />
      )}
      {view === 'grid' && start === false && (
        <div className="absolute inset-x-0 bottom-0 top-[13rem] z-10 overflow-y-auto px-3 pb-8">
          <div className="mx-auto grid max-w-md grid-cols-4 gap-2" data-testid="p7-grid">
            {Array.from({ length: 8 }, (_, i) => {
              const c = cands.find((x) => (x.place ?? -1) === i) ?? null;
              return (
                <button key={i} type="button" disabled={!c} onClick={() => c && (setAt(cands.indexOf(c)), setView('pick'))} className="relative aspect-[2/3] overflow-hidden rounded-xl border border-amber-200/25 bg-black/40" data-testid={c ? 'p7-card' : 'p7-card-wait'}>
                  {c ? <Persona c={c} small /> : <span aria-hidden className="p7-ink absolute inset-0" style={{ animationDelay: `${i * 0.35}s` }} />}
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-center text-[12px] tracking-wider text-amber-50/70" data-testid="p7-progress">
            {making ? `${cands.length} / 8` : cands.length ? 'さわって、大きく見る' : ''}
          </p>
          {err && (
            <div className="mx-auto mt-4 flex max-w-sm flex-col gap-2">
              {err.retake ? <Btn gold onClick={onRetake}>撮りなおす</Btn> : <Btn gold onClick={() => void pull(set ?? undefined)}>もう一度</Btn>}
            </div>
          )}
        </div>
      )}
      {view === 'pick' && picked && (
        <div className="absolute inset-x-0 bottom-0 top-[13rem] z-10 flex flex-col items-center px-4 pb-6">
          <div className="relative min-h-0 w-full max-w-sm flex-1">
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="relative aspect-[2/3] h-full max-w-full overflow-hidden rounded-2xl border border-amber-200/30">
                <Persona c={picked} />
              </div>
            </div>
            <button type="button" aria-label="前の姿" onClick={() => setAt((at + cands.length - 1) % cands.length)} className="absolute left-0 top-1/2 h-12 w-10 -translate-y-1/2 rounded-full bg-black/50 text-2xl">‹</button>
            <button type="button" aria-label="次の姿" onClick={() => setAt((at + 1) % cands.length)} className="absolute right-0 top-1/2 h-12 w-10 -translate-y-1/2 rounded-full bg-black/50 text-2xl">›</button>
          </div>
          <p className="mt-2 text-[15px] tracking-widest">{p7Body(picked.archetype)?.ja ?? ''}</p>
          <div className="mt-3 flex w-full max-w-sm flex-col gap-2">
            <Btn gold onClick={() => setView('dress')} testId="p7-this">この姿にする</Btn>
            <Btn onClick={() => setView('grid')}>ほかの姿も見る</Btn>
          </div>
        </div>
      )}
      {(view === 'dress' || view === 'saving') && picked && (
        <div className="absolute inset-x-0 bottom-0 top-[9rem] z-10 flex flex-col items-center px-3 pb-5">
          <div className="relative min-h-0 w-full max-w-sm flex-1">
            <div className="absolute inset-0 flex items-center justify-center">
              <div className={`relative aspect-[2/3] h-full max-w-full overflow-hidden rounded-2xl border border-amber-200/30 ${view === 'saving' ? 'p7-saving' : ''}`} data-testid="p7-preview">
                <Persona c={picked} accent={accent} face={face} />
              </div>
            </div>
          </div>
          <p className="mt-2 text-[12px] tracking-widest text-amber-50/80">{start !== false ? LINES.hood : '差し色'}</p>
          <div className="mt-1 flex max-w-full gap-0.5 overflow-x-auto px-1 pb-1 sm:gap-2" data-testid="p7-accents">
            {P7_ACCENTS.map((a) => (
              <button key={a.id} type="button" disabled={view === 'saving'} aria-label={a.id === 'auto' && start !== false ? 'キモリンの赤' : a.ja} data-testid={`p7-accent-${a.id}`} onClick={() => setAccent(a.id)} className={`flex h-9 min-w-9 shrink-0 items-center justify-center rounded-full border-2 text-[10px] ${accent === a.id ? 'border-amber-100' : 'border-transparent'}`}>
                {a.id === 'auto' ? (
                  start !== false ? (
                    // the start look's own colour: KIMORIN's red
                    <span className="h-7 w-7 rounded-full" style={{ background: START_RED }} />
                  ) : (
                    <span className="rounded-full bg-black/60 px-2 py-1">おまかせ</span>
                  )
                ) : (
                  <span className="h-7 w-7 rounded-full" style={{ background: a.hex }} />
                )}
              </button>
            ))}
          </div>
          <p className="mt-2 text-[12px] tracking-widest text-amber-50/80">{LINES.face}</p>
          <div className="mt-1 flex max-w-full gap-2 overflow-x-auto px-1 pb-1" data-testid="p7-faces">
            {[null, ...faces].map((f) => (
              <button
                key={f?.id ?? 'none'}
                type="button"
                disabled={view === 'saving'}
                data-testid={`p7-face-${f?.id ?? 'none'}`}
                onClick={() => setFace(f?.id ?? null)}
                className={`min-h-[40px] shrink-0 rounded-full border px-3 text-[12px] ${face === (f?.id ?? null) ? 'border-amber-100 bg-amber-100 text-black' : 'border-amber-200/40 bg-black/50'}`}
              >
                {f ? f.ja : 'なし'}
              </button>
            ))}
          </div>
          <div className="mt-3 flex w-full max-w-sm flex-col gap-2">
            <Btn gold onClick={() => void decide()} disabled={view === 'saving'} testId="p7-decide">
              {view === 'saving' ? '仕上げている……' : '決定'}
            </Btn>
            {view === 'dress' && start === false && <Btn onClick={() => setView('pick')}>姿を選びなおす</Btn>}
          </div>
        </div>
      )}
    </div>
  );
}

/** one persona on its own place: the backdrop, the figure, the live accent and the face item's preview shape */
export function Persona({ c, small, accent, face }: { c: LookGachaCandidate; small?: boolean; accent?: P7AccentId; face?: string | null }) {
  const a = p7Accent(accent);
  const prev = p7PreviewOf(c.archetype);
  const [meta, setMeta] = useState<Meta | null>(null);
  useEffect(() => {
    if (!face) return;
    let live = true;
    fetch(prev.meta)
      .then((r) => (r.ok ? r.json() : null))
      .then((m) => live && setMeta(m))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [face, prev.meta]);
  const [layer, setLayer] = useState<string | null>(null);
  useEffect(() => {
    setLayer(null);
    if (!face) return;
    let live = true;
    const url = p7FaceLayerOf(c.archetype, face);
    const im = new Image();
    im.onload = () => live && setLayer(url);
    im.src = url;
    return () => {
      live = false;
    };
  }, [face, c.archetype]);
  // the mask sits exactly where the figure is drawn (object-contain): contain, centred, never stretched (a box that is not
  // 2:3, as on a tablet, would otherwise slide the colour off the robe)
  const mask: CSSProperties = {
    WebkitMaskImage: `url(${prev.accent})`,
    maskImage: `url(${prev.accent})`,
    WebkitMaskSize: 'contain',
    maskSize: 'contain',
    WebkitMaskPosition: 'center',
    maskPosition: 'center',
    WebkitMaskRepeat: 'no-repeat',
    maskRepeat: 'no-repeat',
    mixBlendMode: 'color',
    background: a.hex,
  };
  const f = p7Face(face);
  return (
    <div className={`absolute inset-0 ${small ? 'p7-land' : ''}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={p7BackdropOf(c.archetype)} alt="" className="absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-0" style={{ isolation: 'isolate' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={c.url} alt={p7Body(c.archetype)?.ja ?? ''} className="absolute inset-0 h-full w-full object-contain" />
        {/* the face item painted once on this body: its shadow on the skin (black at the darkening's opacity), then the item (the server lays the very same) */}
        {layer && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={layer.replace(/\.webp$/, '.shade.webp')} alt="" aria-hidden className="absolute inset-0 h-full w-full object-contain" onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={layer} alt="" aria-hidden data-testid="p7-face-layer" className="p7-face-in absolute inset-0 h-full w-full object-contain" />
          </>
        )}
        {a.id !== 'auto' && <span aria-hidden data-testid="p7-accent-layer" className="absolute inset-0" style={mask} />}
      </div>
      {f && meta && !layer && <FaceShape f={f} meta={meta} />}
    </div>
  );
}

/** the face item's light preview (the real one is painted into the head on 決定) */
export function FaceShape({ f, meta }: { f: P7Face; meta: Meta }) {
  const [re, le, nose, rm, lm] = meta.lm.map(([x, y]) => [x * 1000, y * 1500] as [number, number]);
  const ed = Math.hypot(le[0] - re[0], le[1] - re[1]);
  const cx = (re[0] + le[0]) / 2;
  const ey = (re[1] + le[1]) / 2;
  const my = (rm[1] + lm[1]) / 2;
  const tilt = (Math.atan2(le[1] - re[1], le[0] - re[0]) * 180) / Math.PI;
  const [c0, c1] = f.colours;
  const shape = (() => {
    if (f.region === 'eyes') return <ellipse cx={cx} cy={ey} rx={ed * 1.15} ry={ed * 0.42} />;
    if (f.region === 'lower') return <path d={`M ${cx - ed * 1.05} ${nose[1] - ed * 0.2} Q ${cx} ${nose[1] - ed * 0.45} ${cx + ed * 1.05} ${nose[1] - ed * 0.2} L ${cx + ed * 0.8} ${my + ed * 0.8} Q ${cx} ${my + ed * 1.25} ${cx - ed * 0.8} ${my + ed * 0.8} Z`} />;
    if (f.region === 'upper') return <path d={`M ${cx - ed * 1.2} ${ey - ed * 0.75} Q ${cx} ${ey - ed * 1.3} ${cx + ed * 1.2} ${ey - ed * 0.75} L ${cx + ed * 1.0} ${nose[1] + ed * 0.3} Q ${cx} ${nose[1] + ed * 0.55} ${cx - ed * 1.0} ${nose[1] + ed * 0.3} Z`} />;
    return <ellipse cx={cx} cy={(ey + my) / 2 - ed * 0.1} rx={ed * 1.2} ry={ed * 1.55} />;
  })();
  const eyes = f.region !== 'lower' && f.kind !== 'shades';
  return (
    <svg aria-hidden data-testid="p7-face-layer" viewBox="0 0 1000 1500" preserveAspectRatio="xMidYMid meet" className="pointer-events-none absolute inset-0 h-full w-full">
      <g transform={`rotate(${tilt} ${cx} ${ey})`} opacity={0.93}>
        <g fill={c0} stroke={c1} strokeWidth={ed * 0.09}>{shape}</g>
        {eyes && (
          <g fill="#0a0a10">
            <ellipse cx={re[0]} cy={re[1]} rx={ed * 0.22} ry={ed * 0.1} />
            <ellipse cx={le[0]} cy={le[1]} rx={ed * 0.22} ry={ed * 0.1} />
          </g>
        )}
      </g>
    </svg>
  );
}

/**
 * The start look's making (one painted head, then the swap: about 100 s): KIMORIN's hood waits on its place as an
 * underpainting (blurred, muted) that sharpens and warms with the usual time (never quite finished before the picture
 * lands) while brush passes sweep over it, so the wait reads as painting, not loading.
 */
function StartMaking({ t0, busy, err, onRetake, onAgain }: { t0: number; busy: boolean; err: { text: string; retake?: boolean } | null; onRetake: () => void; onAgain: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!busy) return;
    const id = setInterval(() => setNow(Date.now()), 400);
    return () => clearInterval(id);
  }, [busy]);
  // eased so it slows near the end and never reaches the last stroke on its own
  const k = Math.min(0.94, 1 - Math.exp(-((now - t0) / START_EXPECT_MS) * 2.2));
  const N = 14;
  return (
    <div className="absolute inset-x-0 bottom-0 top-[11rem] z-10 flex flex-col items-center px-4 pb-8" data-testid="p7-start-making">
      <div className="relative min-h-0 w-full max-w-sm flex-1">
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="relative aspect-[2/3] h-full max-w-full overflow-hidden rounded-2xl border border-amber-200/25 bg-black/30">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p7BackdropOf('kh')} alt="" className="absolute inset-0 h-full w-full object-cover opacity-80" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/look/p7/start/kh-wait.webp"
              alt=""
              className="absolute inset-0 h-full w-full object-contain transition-[filter] duration-700"
              style={{ filter: `blur(${((1 - k) * 7).toFixed(1)}px) saturate(${(0.35 + 0.65 * k).toFixed(2)}) brightness(${(0.7 + 0.3 * k).toFixed(2)})` }}
            />
            {/* brush passes sweeping over it while it paints */}
            {busy &&
              Array.from({ length: N }, (_, i) => (
                <span
                  key={i}
                  aria-hidden
                  className="p7-dab absolute"
                  style={{ left: `${4 + ((i * 37) % 62)}%`, top: `${8 + ((i * 53) % 76)}%`, rotate: `${-24 + ((i * 41) % 48)}deg`, animationDelay: `${(i * 0.83) % 7}s` }}
                />
              ))}
          </div>
        </div>
      </div>
      <div className="mt-4 h-[3px] w-48 overflow-hidden rounded-full bg-amber-100/15" aria-hidden>
        <div className="h-full rounded-full bg-amber-200/80 transition-[width] duration-500" style={{ width: `${Math.round(k * 100)}%` }} />
      </div>
      {err && (
        <div className="mt-4 flex w-full max-w-sm flex-col gap-2">
          {err.retake ? <Btn gold onClick={onRetake}>撮りなおす</Btn> : <Btn gold onClick={onAgain}>もう一度</Btn>}
        </div>
      )}
    </div>
  );
}

/** the ink sky: brush strokes of light drifting while the brush paints */
function InkSky({ busy }: { busy: boolean }) {
  return (
    <div aria-hidden className="absolute inset-0">
      <span className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_30%,#2a2350_0%,#0b0a14_70%)]" />
      {Array.from({ length: 7 }, (_, i) => (
        <span key={i} className={`p7-stroke ${busy ? '' : 'p7-still'}`} style={{ top: `${8 + i * 13}%`, animationDelay: `${i * 0.7}s`, transform: `rotate(${-14 + i * 5}deg)` }} />
      ))}
    </div>
  );
}

function Guide({ line }: { line: StepLine }) {
  return (
    <div className="pt-safe absolute inset-x-0 top-[5.5rem] z-20 px-4">
      <div className="mx-auto flex max-w-sm items-start gap-2" data-testid="p7-line">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={line.face ?? spriteUrl('obolon')} alt={line.name} className="h-10 w-10 shrink-0 rounded-full border border-amber-200/40 bg-black/50 object-contain p-0.5" />
        <p key={line.text} className="min-w-0 flex-1 animate-[fadeIn_0.5s_ease-out] rounded-2xl rounded-tl-sm border border-amber-200/35 bg-black/60 px-3.5 py-2 text-[14px] leading-relaxed backdrop-blur-sm">
          {line.text}
        </p>
      </div>
    </div>
  );
}

function Btn({ children, onClick, gold, disabled, testId }: { children: React.ReactNode; onClick: () => void; gold?: boolean; disabled?: boolean; testId?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      data-testid={testId}
      className={`min-h-[48px] w-full rounded-full text-[15px] tracking-[0.2em] disabled:opacity-60 ${gold ? 'bg-gradient-to-b from-amber-200 to-amber-400 font-bold text-black shadow-[0_0_24px_rgba(255,200,120,0.35)]' : 'border border-amber-200/50 bg-black/40 text-amber-50'}`}
    >
      {children}
    </button>
  );
}

const P7_CSS = `
.p7-stroke{position:absolute;left:-30%;width:160%;height:34px;border-radius:40px;background:linear-gradient(90deg,transparent,rgba(255,206,130,.22),rgba(150,130,255,.18),transparent);filter:blur(6px);animation:p7brush 5.5s ease-in-out infinite}
.p7-still{animation-play-state:paused;opacity:.45}
@keyframes p7brush{0%{translate:-40% 0;opacity:0}30%{opacity:1}100%{translate:40% 0;opacity:0}}
.p7-ink{background:radial-gradient(circle at 50% 45%,rgba(255,210,140,.35),rgba(60,40,120,.25) 40%,transparent 70%);animation:p7ink 2.4s ease-in-out infinite}
@keyframes p7ink{0%,100%{opacity:.35;transform:scale(.9)}50%{opacity:1;transform:scale(1.05)}}
.p7-land{animation:p7land .7s ease-out both}
@keyframes p7land{0%{opacity:0;filter:blur(8px) brightness(1.8)}100%{opacity:1;filter:none}}
.p7-saving{animation:p7glow 1.6s ease-in-out infinite}
.p7-wait{filter:saturate(.75) brightness(.92)}
.p7-dab{width:40%;height:9%;border-radius:46% 54% 40% 60%/62% 38% 62% 38%;background:linear-gradient(100deg,rgba(30,20,52,0) 0%,rgba(46,30,80,.42) 22%,rgba(120,84,56,.32) 70%,rgba(30,20,52,0) 100%);opacity:0;transform-origin:left center;animation:p7dab 7s ease-in-out infinite;pointer-events:none}
@keyframes p7dab{0%{opacity:0;transform:scaleX(.1)}12%{opacity:.8}30%{opacity:.6;transform:scaleX(1)}55%,100%{opacity:0;transform:scaleX(1.05)}}
.p7-face-in{animation:p7land .45s ease-out both}
@keyframes p7glow{0%,100%{box-shadow:0 0 10px rgba(255,210,140,.3)}50%{box-shadow:0 0 40px rgba(255,210,140,.8)}}
`;
