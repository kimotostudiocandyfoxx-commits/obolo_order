'use client';

import type { DachiHistoryRow } from '@obolo/shared';
import { useEffect, useRef, useState } from 'react';
import { getApi } from '@/lib/api';
import { CHARACTER_AVATAR } from '@/lib/dachi/useDachiThreads';
import { Drawer } from './Drawers';
import { MoonLetter } from '@/components/dachi/MoonLetter';

/** a round face: an icon fills it; a standing figure shows its head (the top of the picture) */
function FaceOf({ src, name, glow }: { src?: string; name: string; glow?: boolean }) {
  const stand = !!src && /\/stand|talk\//.test(src);
  return (
    <span className="relative block h-12 w-12 shrink-0 overflow-hidden rounded-full bg-[radial-gradient(circle_at_50%_35%,#2c3570,#10153a)]" style={{ boxShadow: glow ? '0 0 0 2px #f2c46b, 0 0 16px rgba(242,196,107,0.6)' : '0 0 0 1px rgba(240,215,150,0.28)' }}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className={stand ? 'absolute left-1/2 top-[4%] h-[260%] w-auto max-w-none -translate-x-1/2 object-contain' : 'h-full w-full object-cover'} />
      ) : (
        <span className="flex h-full w-full items-center justify-center text-[17px] text-amber-100/85">{[...name][0]}</span>
      )}
    </span>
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

/**
 * R10 (client): the ダチ tab's ≡ — every ダチ talk (KIMORIN⭐︎ too) like a chat app's list: newest first, the face, the
 * name, what was said last (words, 🎤 a voice, ✦ a work), when, and the unread dot. More come as it is scrolled down
 * (GET /dachi/history, a cursor). A row opens that talk.
 */
export function DachiHistory({ onClose, onOpen }: { onClose: () => void; onOpen: (id: string) => void }) {
  const [rows, setRows] = useState<DachiHistoryRow[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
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
  }, []);
  // the end of the list in view: the next page
  useEffect(() => {
    const el = more.current;
    if (!el || !next) return;
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && !busy && void load(next));
    io.observe(el);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [next, busy]);
  const [q, setQ] = useState('');
  const shown = (rows ?? []).filter((t) => !q.trim() || t.name.toLowerCase().includes(q.trim().toLowerCase()));
  const unreadN = (rows ?? []).filter((t) => t.unread).length;
  return (
    <Drawer side="left" onClose={onClose} label="ダチとの会話">
      <div className="flex shrink-0 items-baseline gap-2 pb-2">
        <p className="text-[15px] font-bold tracking-[0.12em] text-amber-100/95">ダチとの会話</p>
        {unreadN > 0 && <span className="rounded-full bg-amber-300/90 px-2 py-0.5 text-[11px] font-bold text-[#1a1430]">新しい便り {unreadN}</span>}
      </div>
      {/* client 2026-12-08: find a ダチ by name (the list follows the plaza's order: newest first) */}
      {(rows?.length ?? 0) > 5 && (
        <label className="mb-2 flex h-11 shrink-0 items-center gap-2 rounded-full border border-[rgba(240,215,150,.28)] bg-[rgba(16,22,64,.6)] px-3.5">
          <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-amber-100/70" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
            <circle cx="11" cy="11" r="6.5" />
            <path d="m16 16 4 4" />
          </svg>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="なまえでさがす" aria-label="ダチをさがす" className="min-w-0 flex-1 bg-transparent text-[15px] text-[#f4f1ff] outline-none placeholder:text-[#b9bde6]/60" data-testid="dachi-history-search" />
        </label>
      )}
      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto pb-6" data-testid="dachi-history">
        {rows === null && <p className="py-8 text-center text-xs text-white/45">…</p>}
        {rows?.length === 0 && <p className="py-8 text-center text-xs text-white/45">まだ、話していない</p>}
        {rows !== null && !!rows.length && !shown.length && <p className="py-8 text-center text-xs text-white/55">みつからなかった</p>}
        {shown.map((t) => {
          const p = t.preview;
          const line = !p ? 'まだ、話していない' : p.kind === 'voice' ? `🎤 ${p.text}` : p.kind === 'work' ? `✦ ${p.text}` : p.text;
          return (
            <button key={t.id} onClick={() => onOpen(t.id)} className={`flex min-h-[64px] w-full items-center gap-3 rounded-2xl px-2 py-2 text-left active:bg-white/5 ${t.unread ? 'bg-[linear-gradient(90deg,rgba(255,214,140,.14),rgba(255,214,140,0))]' : ''}`} data-testid="dachi-history-row">
              {/* the face: their own icon, a character's, else the top of their standing figure */}
              <FaceOf src={t.pic ?? CHARACTER_AVATAR[t.kind] ?? t.talk?.stand ?? undefined} name={t.name} glow={!!t.unread} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2">
                  <b className="min-w-0 flex-1 truncate text-[15px] text-[#f4f1ff]">{t.name}</b>
                  <span className={`shrink-0 text-[11.5px] ${t.unread ? 'font-bold text-amber-200' : 'text-white/45'}`}>{whenShort(t.lastAt)}</span>
                </span>
                <span className="flex items-center gap-2">
                  <span className={`min-w-0 flex-1 truncate text-[13.5px] ${t.unread ? 'font-bold text-[#f4f1ff]' : 'text-white/55'}`}>
                    {p?.fromMe ? 'あなた：' : ''}
                    {line}
                  </span>
                  {t.unread && <MoonLetter size={20} label="新しい便り" />}
                </span>
              </span>
            </button>
          );
        })}
        {next && <div ref={more} className="py-4 text-center text-xs text-white/40">…</div>}
      </div>
    </Drawer>
  );
}
