'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { MAGICS, MAGIC, magicLearned, magicOfSpell, type Magic, type MagicId, type SavedSpell } from '@obolo/shared';
import { getApi } from '@/lib/api';
import { MagicMark } from './MagicMark';

/**
 * M-R387 / M-R388 (client 2026-12-02): {bati}'s スペルブック — one page per magic (@obolo/shared MAGICS: ペルソナ・サーチ・
 * ボイス・アート・ソング・ムービー・ラジオ・ブック・ゲーム・クラフト); a magic not learned yet is a 「？」 page. A page lists
 * the spells cast with its magic (the spell book on the server, GET /moon/spellbook, grouped by the spell's kind), newest
 * first, the ★ ones on top. A tap on a spell offers 〔もう一度唱える〕 and 〔少し変えて唱える〕 (the magic's making, with
 * the spell filled in). Bluena keeps the works; the book keeps the spells (how they were made).
 *
 * Learned follows the journey day (magicLearned; no table of its own). The story shows it twice: day 2 (D03-S008) when
 * {bati} gets it, and each learning scene (the new page lights up) — SpellBookStep.
 */

const SERIF = "[font-family:'Shippori_Mincho','Hiragino_Mincho_ProN','Yu_Mincho','Noto_Serif_JP',serif]";

/** a page's spells: ★ on top, then newest first */
export function pageSpells(spells: SavedSpell[], magic: MagicId): SavedSpell[] {
  const t = (s: SavedSpell) => Date.parse(s.createdAt) || 0;
  return spells.filter((s) => magicOfSpell(s.kind)?.id === magic).sort((a, b) => Number(!!b.starred) - Number(!!a.starred) || t(b) - t(a));
}

/** the row of pages (tabs): each magic's mark, a 「？」 for one not learned */
function PageTabs({ learned, page, onPage, fresh }: { learned: (m: Magic) => boolean; page: MagicId; onPage?: (m: MagicId) => void; fresh?: MagicId | null }) {
  return (
    <div className="grid grid-cols-5 gap-1.5" role="tablist" aria-label="スペルブックのページ">
      {MAGICS.map((m, k) => {
        const on = learned(m);
        const now = page === m.id;
        return (
          <button
            key={m.id}
            role="tab"
            aria-selected={now}
            aria-label={on ? m.name : '？'}
            disabled={!onPage}
            onClick={() => onPage?.(m.id)}
            data-testid={`spellbook-tab-${m.id}`}
            data-learned={on ? '1' : '0'}
            className={`relative flex h-[54px] flex-col items-center justify-center rounded-xl border text-[10px] font-bold transition ${now ? 'bg-white/10' : 'bg-black/20'} ${fresh === m.id ? 'animate-[spellPageIn_1.6s_ease-out_both]' : ''}`}
            style={{ borderColor: on ? `${m.color}${now ? 'cc' : '55'}` : 'rgba(255,255,255,.12)', boxShadow: on && (now || fresh === m.id) ? `0 0 14px ${m.color}66` : undefined }}
          >
            {on ? <MagicMark magic={m.id} colored className="h-6 w-6" /> : <span className={`text-[20px] leading-none text-white/35 ${SERIF}`}>？</span>}
            <span className="mt-0.5 text-[9px] text-white/45">{k + 1}</span>
          </button>
        );
      })}
    </div>
  );
}

const CSS = `
@keyframes spellPageIn{0%{transform:scale(.6) rotateY(90deg);filter:brightness(3)}60%{transform:scale(1.12) rotateY(0);filter:brightness(1.8)}100%{transform:scale(1);filter:none}}
@keyframes spellBookIn{0%{opacity:0;transform:translateY(40px) scale(.7)}100%{opacity:1;transform:none}}
@keyframes spellGlow{0%,100%{opacity:.35;transform:scale(.92)}50%{opacity:.9;transform:scale(1.08)}}
@media (prefers-reduced-motion: reduce){[data-spellbook] *{animation:none!important}}
`;

/** one page: the magic's mark and name and its spells (or the 「？」 page) */
function Page({ magic, learned, spells, onSpell, open }: { magic: Magic; learned: boolean; spells: SavedSpell[] | null; onSpell?: (s: SavedSpell) => void; open?: string | null }) {
  if (!learned)
    return (
      <div className="flex min-h-[180px] flex-col items-center justify-center gap-2 text-white/40" data-testid="spellbook-page-unknown">
        <span className={`text-[64px] leading-none ${SERIF}`}>？</span>
        <span className="text-[11px]">まだ、覚えていない魔法</span>
      </div>
    );
  return (
    <div className="min-h-[180px]" data-testid={`spellbook-page-${magic.id}`}>
      <div className="flex items-center gap-2.5 border-b pb-2" style={{ borderColor: `${magic.color}55` }}>
        <span className="grid h-10 w-10 place-items-center rounded-full" style={{ background: `${magic.color}22`, boxShadow: `0 0 16px ${magic.color}44` }}>
          <MagicMark magic={magic.id} colored className="h-6 w-6" />
        </span>
        <b className={`text-[18px] tracking-[0.08em] ${SERIF}`} style={{ color: magic.color }}>
          {magic.name}
        </b>
      </div>
      {spells === null ? (
        <p className="py-6 text-center text-[12px] text-white/40">…</p>
      ) : !spells.length ? (
        <p className="py-6 text-center text-[12px] leading-relaxed text-white/45">{magic.spellKinds.length ? 'まだ、唱えたスペルはない' : 'この魔法のスペルは、まだ書かれていない'}</p>
      ) : (
        <ul className="mt-2 space-y-1.5">
          {spells.map((s) => (
            <li key={s.id}>
              <button onClick={() => onSpell?.(s)} disabled={!onSpell} className={`w-full rounded-xl border px-3 py-2 text-left ${open === s.id ? 'bg-white/10' : 'bg-black/20'}`} style={{ borderColor: open === s.id ? `${magic.color}aa` : 'rgba(255,255,255,.1)' }} data-testid="spellbook-spell">
                <span className="flex items-center gap-1.5">
                  {s.starred && <span className="text-[12px] text-amber-300">★</span>}
                  <b className="truncate text-[13.5px] text-[#f4f1ff]">{s.name}</b>
                </span>
                <span className="mt-0.5 block truncate text-[11px] text-white/50">{s.tags.map((t) => `〈${t.ja}〉`).join('')}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export type CastWay = 'again' | 'change';

/**
 * The book as a sheet (from {bati}'s talk: its 〔スペルブック〕 button). `onCast`: a spell chosen to be cast again (as it
 * is / to change a little) — the caller opens that magic's making with it.
 */
export function SpellBookSheet({ day, told = true, onClose, onCast }: { day: number | null | undefined; told?: boolean; onClose: () => void; onCast?: (s: SavedSpell, way: CastWay) => void }) {
  const learned = (m: Magic) => magicLearned(m, day, told);
  const [page, setPage] = useState<MagicId>('persona');
  const [spells, setSpells] = useState<SavedSpell[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    getApi()
      .spellBook()
      .then((s) => live && setSpells(s))
      .catch(() => live && setSpells([]));
    return () => {
      live = false;
    };
  }, []);
  const list = useMemo(() => (spells ? pageSpells(spells, page) : null), [spells, page]);
  const chosen = spells?.find((s) => s.id === open) ?? null;
  const star = async (s: SavedSpell) => {
    const on = !s.starred;
    setSpells((all) => all?.map((x) => (x.id === s.id ? { ...x, starred: on } : x)) ?? all);
    try {
      const r = await getApi().starSpell(s.id, on);
      setSpells((all) => all?.map((x) => (x.id === r.id ? r : x)) ?? all);
    } catch {
      setSpells((all) => all?.map((x) => (x.id === s.id ? { ...x, starred: !on } : x)) ?? all);
    }
  };
  const m = MAGIC[page];
  return (
    <div className="absolute inset-0 z-[60] flex flex-col bg-[#070b24]/95 text-[#f4f1ff] backdrop-blur" role="dialog" aria-label="スペルブック" data-spellbook data-testid="spellbook-sheet">
      <style>{CSS}</style>
      <header className="flex items-center gap-2 px-3.5 py-2.5">
        <button onClick={onClose} aria-label="とじる" className="grid h-[42px] w-[42px] place-items-center rounded-full border border-white/20 bg-white/5">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <b className={`flex-1 text-center text-[16px] tracking-[0.2em] ${SERIF}`}>スペルブック</b>
        <span className="w-[42px]" />
      </header>
      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-4 pb-6">
        <div className="rounded-2xl border border-amber-100/20 bg-gradient-to-b from-[#1a1840] to-[#0d1030] p-3 shadow-[inset_0_0_30px_rgba(0,0,0,.5)]">
          <PageTabs learned={learned} page={page} onPage={(p) => (setPage(p), setOpen(null))} />
          <div className="mt-3">
            <Page magic={m} learned={learned(m)} spells={list} open={open} onSpell={onCast ? (s) => setOpen((o) => (o === s.id ? null : s.id)) : undefined} />
          </div>
        </div>
      </div>
      {chosen && onCast && (
        <div className="absolute inset-x-3 bottom-[calc(12px+env(safe-area-inset-bottom))] rounded-2xl border border-white/15 bg-[#121a3a]/95 p-3 shadow-[0_-8px_30px_rgba(0,0,0,0.5)]" data-testid="spellbook-cast">
          <div className="flex items-center gap-2">
            <MagicMark magic={m.id} colored className="h-5 w-5 shrink-0" />
            <b className="min-w-0 flex-1 truncate text-[14px]">{chosen.name}</b>
            <button onClick={() => void star(chosen)} aria-label={chosen.starred ? '★をはずす' : '★をつける'} aria-pressed={!!chosen.starred} className={`grid h-9 w-9 place-items-center rounded-full text-[18px] ${chosen.starred ? 'text-amber-300' : 'text-white/40'}`}>
              {chosen.starred ? '★' : '☆'}
            </button>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button onClick={() => onCast(chosen, 'again')} className="rounded-full px-3 py-2 text-[13px] font-bold text-[#070b24]" style={{ background: m.color }}>
              もう一度唱える
            </button>
            <button onClick={() => onCast(chosen, 'change')} className="rounded-full border px-3 py-2 text-[13px] font-bold" style={{ borderColor: m.color, color: m.color }}>
              少し変えて唱える
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** {bati}'s talk's button for the book (the book's own mark: a closed book with a crescent) */
export function SpellBookButton({ onClick, className = '' }: { onClick: () => void; className?: string }) {
  return (
    <button onClick={onClick} aria-label="スペルブックを開く" className={className} data-testid="spellbook-button">
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M5.5 4.5h11a2 2 0 0 1 2 2v13h-11a2 2 0 0 1-2-2z" />
        <path d="M5.5 17.5a2 2 0 0 1 2-2h11M13.6 7.6a2.6 2.6 0 1 0 1.6 4.4 2.1 2.1 0 0 1-1.6-4.4z" />
      </svg>
    </button>
  );
}

/**
 * The story's 'spellbook' step: the book floats up in front of {bati}. Without `learn` (day 2, D03-S008): {bati} gets it
 * — page 1 ペルソナ魔法 and page 2 サーチ魔法 light up one after the other, the rest are 「？」; 〔次へ〕. With `learn`
 * (the learning scene): {bati} glows, a sparkle, and that magic's page lights up; it goes on by itself (or a tap).
 */
export function SpellBookStep({ learn, bati, batiImage, onSparkle, onNext }: { learn?: MagicId; bati: string; batiImage?: string; /** a page lights up (the story's sparkle sound) */ onSparkle?: () => void; onNext: () => void }) {
  // the pages lit before this step (the day's own magic lights up in it)
  const before = (m: Magic) => (learn ? m.id !== learn && m.day <= MAGIC[learn].day : false);
  const [lit, setLit] = useState<MagicId[]>(() => MAGICS.filter(before).map((m) => m.id));
  // once only (a tap and the step's own timer)
  const gone = useRef(false);
  const next = () => {
    if (gone.current) return;
    gone.current = true;
    onNext();
  };
  const order: MagicId[] = learn ? [learn] : ['persona', 'search'];
  useEffect(() => {
    const ts = order.map((id, k) =>
      setTimeout(() => {
        setLit((l) => (l.includes(id) ? l : [...l, id]));
        onSparkle?.();
      }, (learn ? 900 : 1100) + k * 900),
    );
    if (learn) ts.push(setTimeout(next, 3600));
    return () => ts.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const page: MagicId = learn ?? (lit.includes('search') ? 'search' : 'persona');
  const pm = MAGIC[page];
  return (
    <div
      className="absolute inset-0 z-[46] flex animate-[fadeIn_0.4s_ease-out] flex-col items-center justify-center gap-4 overflow-hidden bg-[#05060f]/80 px-5 text-[#f4f1ff] backdrop-blur-[2px]"
      onClick={learn ? next : undefined}
      data-spellbook
      data-testid="spellbook-step"
    >
      <style>{CSS}</style>
      <span aria-hidden className="mystic-motes absolute inset-0" />
      {batiImage && (
        <div className="relative h-[120px] w-[120px]">
          <span aria-hidden className="absolute inset-[-18px] rounded-full" style={{ background: `radial-gradient(closest-side, ${learn ? MAGIC[learn].color : '#ffe39a'}cc, transparent)`, animation: 'spellGlow 1.8s ease-in-out infinite' }} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={batiImage} alt={bati} className="relative h-full w-full object-contain drop-shadow-[0_0_14px_rgba(255,230,160,.7)]" />
        </div>
      )}
      <div className="relative w-full max-w-[340px] animate-[spellBookIn_0.9s_ease-out_both] rounded-2xl border border-amber-100/30 bg-gradient-to-b from-[#1a1840] to-[#0d1030] p-3 shadow-[0_0_40px_rgba(255,220,150,.18),inset_0_0_30px_rgba(0,0,0,.5)]">
        <b className={`mb-2 block text-center text-[15px] tracking-[0.2em] text-amber-50 ${SERIF}`}>{bati}の、スペルブック</b>
        <PageTabs learned={(m) => lit.includes(m.id)} page={page} fresh={lit.includes(page) ? page : null} />
        <div className="mt-3 flex min-h-[64px] items-center justify-center gap-2.5">
          {lit.includes(page) ? (
            <>
              <MagicMark magic={page} colored className="h-7 w-7" />
              <b className={`text-[20px] tracking-[0.08em] ${SERIF}`} style={{ color: pm.color, textShadow: `0 0 12px ${pm.color}88` }}>
                {pm.name}
              </b>
            </>
          ) : (
            <span className={`text-[28px] text-white/35 ${SERIF}`}>？</span>
          )}
        </div>
      </div>
      {!learn && (
        <button onClick={next} disabled={!lit.includes('search')} className={`relative rounded-full border border-amber-200/70 bg-black/30 px-10 py-2.5 tracking-[0.3em] text-amber-50 backdrop-blur-sm disabled:opacity-30 ${SERIF}`}>
          次へ
        </button>
      )}
    </div>
  );
}
