'use client';

import { MicMark } from '@/components/dachi/ChatDock';
import type { DachiGroupView, DachiHistoryRow } from '@obolo/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getApi } from '@/lib/api';
import { CHARACTER_AVATAR } from '@/lib/dachi/useDachiThreads';
import { groupThreadId } from '@/lib/dachi/groupThread';
import { MoonLetter } from '@/components/dachi/MoonLetter';
import { GroupLantern } from '@/components/dachi/GroupSheets';
import { playSfx } from '@/components/dachi/ChatFx';

const DISPLAY = '"Shippori Mincho", "Hiragino Mincho ProN", "Yu Mincho", serif';
const PIN_KEY = 'obolo.dachi.pinned';

/** a round face in a glowing orb: an icon fills it; a standing figure shows its head (the top of the picture) */
function Orb({ src, name, glow }: { src?: string; name: string; glow?: boolean }) {
  const stand = !!src && /\/stand|talk\//.test(src);
  return (
    <span className={`relative block h-12 w-12 shrink-0 rounded-full ${glow ? 'motion-safe:animate-[scroll-orb-pulse_2.2s_ease-in-out_infinite]' : ''}`} style={{ boxShadow: glow ? '0 0 0 1.5px #f2c46b, 0 0 18px rgba(242,196,107,.55)' : '0 0 0 1px rgba(240,215,150,.3), 0 0 14px rgba(150,170,255,.18)' }} data-orb="">
      <span className="absolute inset-0 overflow-hidden rounded-full bg-[radial-gradient(circle_at_50%_30%,#34407e,#0f1438)]">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" className={stand ? 'absolute left-1/2 top-[4%] h-[260%] w-auto max-w-none -translate-x-1/2 object-contain' : 'h-full w-full object-cover'} />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-[17px] text-amber-100/85">{[...name][0]}</span>
        )}
      </span>
      {/* the orb's glass: a soft highlight at the top */}
      <span className="pointer-events-none absolute inset-0 rounded-full" style={{ background: 'radial-gradient(120% 70% at 50% 0%,rgba(255,255,255,.22),rgba(255,255,255,0) 55%)' }} />
    </span>
  );
}

/** when the last message came, as a small moon: today full, this week waning, older a thin crescent */
export function moonAge(iso: string | null, now = new Date()): 0 | 1 | 2 | 3 {
  if (!iso) return 3;
  const days = (now.getTime() - new Date(iso).getTime()) / 86_400_000;
  return days < 1 ? 0 : days < 3 ? 1 : days < 8 ? 2 : 3;
}
function MoonPhase({ age }: { age: 0 | 1 | 2 | 3 }) {
  // the lit part shrinks with age (a circle cut by a second, offset circle)
  const off = [99, 7, 4, 2.2][age];
  return (
    <svg viewBox="0 0 12 12" className="h-3 w-3 shrink-0" aria-hidden>
      <defs>
        <mask id={`mp${age}`}>
          <circle cx="6" cy="6" r="5" fill="#fff" />
          <circle cx={6 - off} cy="6" r="5" fill="#000" />
        </mask>
      </defs>
      <circle cx="6" cy="6" r="5" fill="rgba(240,215,150,.16)" />
      <circle cx="6" cy="6" r="5" fill="#f0d796" mask={`url(#mp${age})`} />
    </svg>
  );
}

/** when the last message came: today → 14:05, this year → 11/24, else 2025/11/24 */
export function whenShort(iso: string | null, now = new Date()): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  if (d.toDateString() === now.toDateString()) return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return d.getFullYear() === now.getFullYear() ? `${d.getMonth() + 1}/${d.getDate()}` : `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
}

/** one row of the scroll: a ダチ's talk or a group's */
type Row = { id: string; name: string; lastAt: string | null; unread: boolean; line: string; voice?: boolean; fromMe: boolean; who?: string; face?: string; group?: DachiGroupView };

const readPins = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(PIN_KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
};

/**
 * client 2026-12-08 — 星の帳 (the ダチ tab's ≡): every talk, a ダチ's or a group's, as a constellation unrolled from the top
 * left with a soft sweep of light. Each row: the face in a glowing orb, the last line as an ink line, the time as a small
 * moon. Unread: the orb breathes gold and a sealed moon-letter waits (never who heard what; no typing shown). Pinned
 * talks sit at the top under a crescent (a long press pins). The rune field filters with a shimmer. A tap: the orb flies
 * down to the plaza and the talk opens. More come as it is scrolled (GET /dachi/history, a cursor). Reduced motion: a
 * plain list.
 */
export function DachiHistory({ onClose, onOpen, groups = [] }: { onClose: () => void; onOpen: (id: string) => void; groups?: DachiGroupView[] }) {
  const [rows, setRows] = useState<DachiHistoryRow[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pins, setPins] = useState<string[]>([]);
  const [leaving, setLeaving] = useState<{ id: string; x: number; y: number; src?: string } | null>(null);
  const more = useRef<HTMLDivElement>(null);
  const load = async (cursor: string | null) => {
    setBusy(true);
    try {
      const p = await getApi().dachiHistory(cursor);
      setRows((r) => [...(cursor ? (r ?? []) : []), ...p.items]);
      setNext(p.next);
    } catch {
      setRows((r) => r ?? []);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    void load(null);
    setPins(readPins());
    playSfx('chime');
  }, []);
  useEffect(() => {
    const el = more.current;
    if (!el || !next) return;
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && !busy && void load(next));
    io.observe(el);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [next, busy]);
  const [q, setQ] = useState('');
  const all: Row[] = useMemo(() => {
    const people: Row[] = (rows ?? []).map((t) => {
      const p = t.preview;
      return { id: t.id, name: t.name, lastAt: t.lastAt, unread: t.unread, voice: p?.kind === 'voice', line: !p ? 'まだ、話していない' : p.kind === 'voice' ? p.text : p.kind === 'work' ? `✦ ${p.text}` : p.text, fromMe: !!p?.fromMe, face: t.pic ?? CHARACTER_AVATAR[t.kind] ?? t.talk?.stand ?? undefined };
    });
    const gs: Row[] = groups.map((g) => ({ id: groupThreadId(g.id), name: g.name, lastAt: g.lastAt, unread: g.unread > 0, line: g.preview?.text || 'まだ、話していない', fromMe: !!g.preview?.fromMe, who: g.preview && !g.preview.fromMe ? g.preview.who : undefined, group: g }));
    return [...people, ...gs].sort((a, b) => (b.lastAt ?? '').localeCompare(a.lastAt ?? ''));
  }, [rows, groups]);
  const needle = q.trim().toLowerCase();
  const shown = all.filter((t) => !needle || t.name.toLowerCase().includes(needle) || t.line.toLowerCase().includes(needle));
  const pinned = shown.filter((t) => pins.includes(t.id));
  const rest = shown.filter((t) => !pins.includes(t.id));
  const unreadN = all.filter((t) => t.unread).length;
  const togglePin = (id: string) => {
    const nextPins = pins.includes(id) ? pins.filter((p) => p !== id) : [id, ...pins].slice(0, 5);
    setPins(nextPins);
    try {
      localStorage.setItem(PIN_KEY, JSON.stringify(nextPins));
    } catch {
      /* private mode: this visit */
    }
  };
  const reduced = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  /** the orb flies down to the plaza, then the talk opens */
  const open = (t: Row, el: HTMLElement) => {
    if (reduced) return onOpen(t.id);
    const r = (el.querySelector('[data-orb]') ?? el).getBoundingClientRect();
    setLeaving({ id: t.id, x: r.left + r.width / 2, y: r.top + r.height / 2, src: t.face });
    playSfx('chime');
    setTimeout(() => onOpen(t.id), 420);
  };
  const press = useRef<{ t: number; id: string } | null>(null);
  const rowOf = (t: Row, i: number) => (
    <button
      key={t.id}
      onPointerDown={() => {
        const id = t.id;
        press.current = { id, t: window.setTimeout(() => (togglePin(id), (press.current = null)), 550) };
      }}
      onPointerUp={() => press.current && clearTimeout(press.current.t)}
      onPointerLeave={() => press.current && clearTimeout(press.current.t)}
      onClick={(e) => press.current !== null && (clearTimeout(press.current.t), open(t, e.currentTarget))}
      onContextMenu={(e) => e.preventDefault()}
      className={`relative flex min-h-[68px] w-full items-center gap-3 rounded-2xl py-2 pl-1 pr-2 text-left transition active:bg-white/5 ${leaving?.id === t.id ? 'opacity-40' : ''}`}
      style={reduced ? undefined : { animation: `scroll-row-in .42s cubic-bezier(.2,.8,.2,1) ${Math.min(i, 10) * 40 + 160}ms both` }}
      data-testid="dachi-history-row"
    >
      {t.group ? <GroupLantern group={t.group} size={48} label={false} /> : <Orb src={t.face} name={t.name} glow={t.unread} />}
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <b className="min-w-0 flex-1 truncate text-[15px] text-[#f6f1ff]" style={{ fontFamily: t.group ? DISPLAY : undefined }}>
            {t.name}
          </b>
          <span className={`flex shrink-0 items-center gap-1 text-[11.5px] ${t.unread ? 'font-bold text-amber-200' : 'text-white/45'}`}>
            <MoonPhase age={moonAge(t.lastAt)} />
            {whenShort(t.lastAt)}
          </span>
        </span>
        <span className="mt-0.5 flex items-center gap-2">
          {/* the ink line */}
          <span className={`min-w-0 flex-1 truncate text-[13.5px] ${t.unread ? 'font-bold text-[#f4f1ff]' : 'text-[#c9cdf0]/60'}`}>
            {t.fromMe ? 'あなた：' : t.who ? `${t.who}：` : ''}
            {t.voice && <MicMark className="mr-1" />}
            {t.line}
          </span>
          {t.unread && <MoonLetter size={20} label="新しい便り" />}
        </span>
      </span>
    </button>
  );
  return (
    <div className="absolute inset-0 z-40 bg-[rgba(4,6,20,.42)]" onClick={onClose}>
      <style>{`
@keyframes scroll-unroll{from{clip-path:inset(0 0 100% 0 round 0 0 28px 0);opacity:.6}to{clip-path:inset(0 0 0 0 round 0 0 28px 0);opacity:1}}
@keyframes scroll-sweep{from{transform:translateY(-30%)}to{transform:translateY(130%)}}
@keyframes scroll-row-in{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
@keyframes scroll-orb-pulse{0%,100%{box-shadow:0 0 0 1.5px #f2c46b,0 0 10px rgba(242,196,107,.4)}50%{box-shadow:0 0 0 1.5px #f2c46b,0 0 22px rgba(242,196,107,.75)}}
@keyframes scroll-shimmer{from{opacity:.35;filter:blur(1.5px)}to{opacity:1;filter:none}}
@keyframes scroll-fly{to{transform:translate(var(--fx),var(--fy)) scale(.4);opacity:0}}
`}</style>
      <aside
        aria-label="ダチとの会話"
        onClick={(e) => e.stopPropagation()}
        className="pt-safe pb-safe absolute left-0 top-0 flex h-full w-[86%] max-w-sm flex-col overflow-hidden px-3 pt-4"
        style={{
          background: 'linear-gradient(180deg,rgba(24,30,74,.97),rgba(9,12,36,.98))',
          borderRight: '1px solid rgba(240,215,150,.28)',
          borderBottomRightRadius: 28,
          boxShadow: '12px 0 40px rgba(0,0,0,.45), inset -1px 0 0 rgba(255,240,200,.06)',
          animation: reduced ? undefined : 'scroll-unroll .5s cubic-bezier(.2,.8,.2,1) both',
        }}
        data-testid="dachi-scroll"
      >
        {/* the soft light that sweeps down once as it unrolls */}
        {!reduced && <span className="pointer-events-none absolute inset-x-0 top-0 h-1/3" style={{ background: 'linear-gradient(180deg,rgba(255,230,170,0),rgba(255,230,170,.10),rgba(255,230,170,0))', animation: 'scroll-sweep .9s ease-out .1s both' }} />}
        <div className="flex shrink-0 items-baseline gap-2 pb-1">
          <p className="text-[19px] tracking-[0.18em] text-[#f6eccd]" style={{ fontFamily: DISPLAY }}>
            星の帳
          </p>
          <span className="text-[11.5px] tracking-[0.1em] text-[#c9cdf0]/60">ダチとの会話</span>
          {unreadN > 0 && <span className="ml-auto rounded-full bg-[linear-gradient(180deg,#fff3cf,#e8c77c)] px-2 py-0.5 text-[11px] font-bold text-[#1a1430]">便り {unreadN}</span>}
        </div>
        {/* the rune field */}
        {all.length > 5 && (
          <label className="my-2 flex h-11 shrink-0 items-center gap-2 rounded-full border border-[rgba(240,215,150,.3)] bg-[rgba(10,14,44,.6)] px-3.5 shadow-[inset_0_0_12px_rgba(150,170,255,.12)]">
            <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-amber-100/70" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" aria-hidden>
              <path d="M12 3v18M7 7l10 10M17 7 7 17" opacity=".5" />
              <circle cx="12" cy="12" r="4" />
            </svg>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="なまえ・ことばでさがす" aria-label="会話をさがす" className="min-w-0 flex-1 bg-transparent text-[15px] text-[#f4f1ff] outline-none placeholder:text-[#b9bde6]/55" data-testid="dachi-history-search" />
          </label>
        )}
        <div key={needle} className="no-scrollbar relative min-h-0 flex-1 overflow-y-auto pb-6" style={needle && !reduced ? { animation: 'scroll-shimmer .3s ease-out both' } : undefined} data-testid="dachi-history">
          {/* the constellation's thread behind the orbs */}
          <span className="pointer-events-none absolute bottom-0 left-[28px] top-0 w-px" style={{ background: 'linear-gradient(180deg,rgba(240,215,150,0),rgba(240,215,150,.28) 8%,rgba(240,215,150,.12) 92%,rgba(240,215,150,0))' }} />
          {rows === null && <p className="py-8 text-center text-xs text-white/45">…</p>}
          {rows !== null && all.length === 0 && <p className="py-8 text-center text-xs text-white/45">まだ、話していない</p>}
          {rows !== null && !!all.length && !shown.length && <p className="py-8 text-center text-xs text-white/55">みつからなかった</p>}
          {pinned.length > 0 && (
            <>
              <p className="flex items-center gap-1.5 px-1 pb-1 pt-1 text-[11px] tracking-[0.2em] text-[#efd79a]/80">
                <svg viewBox="0 0 12 12" className="h-3 w-3" aria-hidden>
                  <path d="M8.5 1.5a5 5 0 1 0 2 8 4 4 0 1 1-2-8z" fill="#efd79a" />
                </svg>
                ピン
              </p>
              {pinned.map(rowOf)}
              <span className="mx-2 my-1 block h-px bg-[rgba(240,215,150,.14)]" />
            </>
          )}
          {rest.map((t, i) => rowOf(t, i + pinned.length))}
          {next && <div ref={more} className="py-4 text-center text-xs text-white/40">…</div>}
          {all.length > 0 && <p className="pt-3 text-center text-[11px] text-[#c9cdf0]/40">長押しで、上にピン留め</p>}
        </div>
      </aside>
      {/* the orb flying down to the plaza */}
      {leaving && (
        <span
          className="pointer-events-none fixed z-50 block h-12 w-12 rounded-full"
          style={{
            left: leaving.x - 24,
            top: leaving.y - 24,
            background: leaving.src ? `center 8% / 260% auto no-repeat url("${leaving.src}"), radial-gradient(circle,#34407e,#0f1438)` : 'radial-gradient(circle,#fff3cf,#e8c77c)',
            boxShadow: '0 0 24px rgba(255,214,140,.8)',
            ['--fx' as string]: `${(typeof window !== 'undefined' ? window.innerWidth / 2 : 0) - leaving.x}px`,
            ['--fy' as string]: `${(typeof window !== 'undefined' ? window.innerHeight * 0.62 : 0) - leaving.y}px`,
            animation: 'scroll-fly .42s cubic-bezier(.5,0,.3,1) forwards',
          }}
        />
      )}
    </div>
  );
}
