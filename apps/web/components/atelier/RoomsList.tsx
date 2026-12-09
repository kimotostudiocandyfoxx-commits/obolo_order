'use client';

import { useState } from 'react';
import { roomGlows, roomName, roomsOf, ROOM_LINES } from './rooms';
import type { Talk } from './shelf';
import { KindMark } from './WorkCard';

/** PROVISIONAL wording (client 2026-12-09): deleting a room / the lobby's talk from the ≡ */
export const ROOM_DELETE_WORDS = {
  menu: 'この部屋を消す',
  ask: (name: string) => `「${name}」の部屋と会話を消す？（作品はブルーナに残るよ）`,
  cancel: 'やめる',
  go: '消す',
  lobby: 'ロビーの会話を消す',
  lobbyAsk: 'バティとのロビーの会話を、ぜんぶ消す？（魔法の部屋と作品は残るよ）',
} as const;

/**
 * Client 2026-12-09 (rooms.ts): {bati}'s ≡ — 「つくってるもの」, the magic rooms (one per work), newest / just finished
 * first: the kind's mark (or the finished work's picture), the room's name, a soft glow when its work finished while it
 * was not open. A tap opens the room (the talk of that work, its own context).
 */
export function RoomsSection({ all, current, onOpen, onDelete }: { all: Talk[]; current?: string; onOpen: (t: Talk) => void; onDelete?: (t: Talk) => void }) {
  const [gone, setGone] = useState<string[]>([]);
  const [asking, setAsking] = useState<string | null>(null);
  const rooms = roomsOf(all).filter((t) => !gone.includes(t.id));
  if (!rooms.length) return null;
  return (
    <section className="shrink-0 pb-2" data-testid="rooms">
      <p className="px-1 pb-1.5 text-[12.5px] tracking-[0.22em] text-amber-100/80">{ROOM_LINES.section}</p>
      <ul className="flex max-h-[34vh] flex-col gap-1.5 overflow-y-auto pr-0.5">
        {rooms.map((t) => {
          const r = t.room!;
          const glow = roomGlows(r);
          const on = t.id === current;
          if (asking === t.id)
            return (
              <li key={t.id} className="flex items-center gap-2 rounded-2xl border border-rose-300/40 bg-rose-500/10 px-2.5 py-2" data-testid="room-delete-ask">
                <span className="min-w-0 flex-1 text-[13px] leading-snug text-rose-50">{ROOM_DELETE_WORDS.ask(roomName(r))}</span>
                <button type="button" onClick={() => setAsking(null)} className="shrink-0 rounded-full border border-white/20 px-2.5 py-1 text-[12px] text-white/75">
                  {ROOM_DELETE_WORDS.cancel}
                </button>
                <button
                  type="button"
                  data-testid="room-delete-go"
                  onClick={() => {
                    setAsking(null);
                    setGone((g) => [...g, t.id]);
                    onDelete?.(t);
                  }}
                  className="shrink-0 rounded-full bg-rose-400/90 px-2.5 py-1 text-[12px] font-bold text-slate-950"
                >
                  {ROOM_DELETE_WORDS.go}
                </button>
              </li>
            );
          return (
            <li key={t.id} className="relative">
              {onDelete && (
                <button
                  type="button"
                  aria-label={ROOM_DELETE_WORDS.menu}
                  data-testid="room-delete"
                  onClick={() => setAsking(t.id)}
                  className="absolute right-1.5 top-1/2 z-[1] grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-[16px] leading-none text-amber-100/60 active:bg-white/10"
                >
                  ⋯
                </button>
              )}
              <button
                onClick={() => onOpen(t)}
                data-testid="room-row"
                data-glow={glow ? '1' : undefined}
                className={`flex w-full items-center gap-2.5 rounded-2xl border px-2.5 py-2 text-left transition active:scale-[0.98] ${on ? 'border-amber-200/60 bg-amber-200/10' : 'border-white/10 bg-white/[0.04]'}`}
                style={glow ? { boxShadow: '0 0 0 1px rgba(255,214,140,.55), 0 0 18px rgba(255,200,110,.35)', animation: 'room-glow 2.4s ease-in-out infinite' } : undefined}
              >
                <span className="relative grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl border border-amber-200/25 bg-[#141a3f] text-amber-100/90">
                  {r.thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={r.thumb} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <KindMark kind={r.kind} className="h-5 w-5" />
                  )}
                  {r.thumb && (
                    <span className="absolute bottom-0.5 right-0.5 grid h-4 w-4 place-items-center rounded-full bg-[#0b0f24]/85 text-amber-100">
                      <KindMark kind={r.kind} className="h-2.5 w-2.5" />
                    </span>
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-bold text-amber-50">{roomName(r)}</span>
                  <span className="block truncate text-[12px] text-amber-100/65">{r.doneAt ? `${r.doneAt.slice(5, 10).replace('-', '/')} できた` : 'つくっているところ'}</span>
                </span>
                {glow && <span className="h-2 w-2 shrink-0 rounded-full bg-amber-200 shadow-[0_0_8px_rgba(255,214,140,.9)]" aria-label="できたよ" />}
                {onDelete && <span className="w-7 shrink-0" aria-hidden />}
              </button>
            </li>
          );
        })}
      </ul>
      <style>{`@keyframes room-glow{0%,100%{box-shadow:0 0 0 1px rgba(255,214,140,.45),0 0 10px rgba(255,200,110,.2)}50%{box-shadow:0 0 0 1px rgba(255,214,140,.8),0 0 22px rgba(255,200,110,.5)}}@media (prefers-reduced-motion: reduce){[data-testid="room-row"]{animation:none!important}}`}</style>
    </section>
  );
}

/** the door into a room: a ring of gold light opens from the middle and fades (transform / opacity only) */
export function RoomPortal() {
  return (
    <div className="pointer-events-none absolute inset-0 z-50 grid place-items-center overflow-hidden" aria-hidden data-testid="room-portal">
      <span className="room-portal-veil absolute inset-0 bg-[#070b1f]" />
      <span className="room-portal-ring block h-40 w-40 rounded-full" style={{ border: '2px solid rgba(255,226,160,.95)', boxShadow: '0 0 30px rgba(255,210,120,.9), inset 0 0 30px rgba(255,210,120,.6)' }} />
      <style>{`
        .room-portal-ring{animation:room-ring 1.05s cubic-bezier(.2,.7,.2,1) forwards}
        .room-portal-veil{animation:room-veil 1.05s ease forwards}
        @keyframes room-ring{0%{transform:scale(.1);opacity:0}25%{opacity:1}100%{transform:scale(7);opacity:0}}
        @keyframes room-veil{0%{opacity:0}30%{opacity:.85}60%{opacity:.85}100%{opacity:0}}
        @media (prefers-reduced-motion: reduce){.room-portal-ring{animation:none;opacity:0}.room-portal-veil{animation:room-veil 0.6s ease forwards}}
      `}</style>
    </div>
  );
}
