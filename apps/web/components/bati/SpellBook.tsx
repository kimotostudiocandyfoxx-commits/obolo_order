'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BOOK_MAGICS, isWordSpell, MAGIC, magicLearned, magicOfSpell, type Magic, type MagicId, type SavedSpell } from '@obolo/shared';
import { getApi } from '@/lib/api';
import { SwipeCarousel } from '@/components/SwipeCarousel';
import { MagicMark } from './MagicMark';

/**
 * M-R387 / M-R388 / M-R389 (client 2026-12-02): {bati}'s スペルブック — one page per magic of {bati}'s own (@obolo/shared
 * BOOK_MAGICS: サーチ・ボイス・アート・ソング・ムービー・ラジオ・ブック・ゲーム・クラフト; ペルソナ魔法 is OBOLON's and has no
 * page); a magic not learned yet is a sealed 「？」 medallion
 * (its name hidden). A page lists the spells cast with its magic (the spell book on the server, GET /moon/spellbook,
 * grouped by the spell's kind): the ★ ones on top, then newest first. A tap on a spell offers ★, 〔もう一度唱える〕 and
 * 〔少し変えて唱える〕 (the magic's making, with the spell filled in). Bluena keeps the works; the book keeps the spells.
 *
 * The look (client 2026-12-02, 「魔法の映画に出てくる魔法書」): a grimoire's parchment page in a gold filigree frame on old
 * leather, a painted medallion per magic (design/spellbook-art-queue.json → public/bati/spellbook, scripts/spellbook/
 * build.py) in a carousel that turns like the own-look gacha's planets (the shared SwipeCarousel): the magic in the middle
 * under a ring of light, its spells under it.
 *
 * Learned follows the journey day (magicLearned; no table of its own). The story: the book first appears on day 4
 * (D05-S007, SpellBookIntro: out of {bati}'s palm, the サーチ and ボイス pages already written, the アート page printed
 * in gold, the art's spell taken in), and from day 5 at each learning scene the book opens, the carousel glides to the
 * new medallion and it lights (SpellBookStep; before the book exists {bati} only glows).
 */

const SERIF = "[font-family:'Shippori_Mincho','Hiragino_Mincho_ProN','Yu_Mincho','Noto_Serif_JP',serif]";
const ART = '/bati/spellbook';
const INK = '#3a2212';
const GOLD = '#c99a3c';

/** a page's spells: ★ on top, then newest first */
export function pageSpells(spells: SavedSpell[], magic: MagicId): SavedSpell[] {
  const t = (s: SavedSpell) => Date.parse(s.createdAt) || 0;
  return spells.filter((s) => magicOfSpell(s.kind)?.id === magic).sort((a, b) => Number(!!b.starred) - Number(!!a.starred) || t(b) - t(a));
}

/** the page the book opens on: the newest magic learned (the one {bati} is on now) */
export function latestLearned(learned: (m: Magic) => boolean): number {
  for (let k = BOOK_MAGICS.length - 1; k >= 0; k--) if (learned(BOOK_MAGICS[k])) return k;
  return 0;
}

const CSS = `
@keyframes spellBookIn{0%{opacity:0;transform:translateY(40px) scale(.7)}100%{opacity:1;transform:none}}
@keyframes spellGlow{0%,100%{opacity:.45;transform:scale(.94)}50%{opacity:.95;transform:scale(1.06)}}
@keyframes spellTurn{to{transform:rotate(360deg)}}
@keyframes spellBurst{0%{opacity:0;transform:scale(.4)}25%{opacity:1}100%{opacity:0;transform:scale(1.9)}}
@keyframes spellLight{0%{filter:brightness(2.6) saturate(.4)}100%{filter:none}}
@keyframes spellRise{0%{opacity:0;transform:translateY(8px)}100%{opacity:1;transform:none}}
@keyframes spellOpen{0%{opacity:0;transform:scale(.86) translateY(10px)}100%{opacity:1;transform:none}}
@keyframes spellClose{0%{opacity:1;transform:none}100%{opacity:0;transform:scale(1.08) translateY(-6px)}}
@keyframes spellPalm{0%{opacity:0;transform:translateY(70px) scale(.2)}60%{opacity:1;transform:translateY(-10px) scale(1.04)}100%{opacity:1;transform:none}}
@keyframes spellAbsorb{0%{opacity:0;transform:translate(-50%,0) scale(.6)}15%{opacity:1}85%{opacity:1;transform:translate(-50%,-245px) scale(1.2)}100%{opacity:0;transform:translate(-50%,-250px) scale(.4)}}
@keyframes spellMote{0%{opacity:0;transform:translateY(0)}20%{opacity:.9}100%{opacity:0;transform:translateY(-120px)}}
.spell-page{border-style:solid;border-width:52px 50px 48px;border-image:url(${ART}/page.webp) 176 165 160 fill / 52px 50px 48px stretch}
.spell-ring{background:conic-gradient(from 0deg,transparent 0 12%,rgba(255,226,150,.95) 20%,transparent 32% 50%,rgba(255,240,200,.8) 62%,transparent 74%);-webkit-mask:radial-gradient(closest-side,transparent 86%,#000 89%,#000 95%,transparent 99%);mask:radial-gradient(closest-side,transparent 86%,#000 89%,#000 95%,transparent 99%);animation:spellTurn 7s linear infinite}
.spell-mote{position:absolute;width:4px;height:4px;border-radius:9999px;background:radial-gradient(circle,#fff6d8,rgba(255,214,130,.0) 70%);animation:spellMote 5.5s ease-in infinite}
@media (prefers-reduced-motion: reduce){[data-spellbook] *{animation:none!important}}
`;

/** a few motes of gold rising over the page */
const MOTES = [
  { left: '14%', top: '62%', d: 0 },
  { left: '28%', top: '40%', d: 2.1 },
  { left: '47%', top: '70%', d: 3.6 },
  { left: '66%', top: '48%', d: 1.2 },
  { left: '82%', top: '66%', d: 4.4 },
  { left: '74%', top: '30%', d: 2.9 },
];
function Motes() {
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {MOTES.map((m, k) => (
        <span key={k} className="spell-mote" style={{ left: m.left, top: m.top, animationDelay: `${m.d}s` }} />
      ))}
    </span>
  );
}

/**
 * A magic's painted medallion (lit) or the sealed one with a 「？」 (a magic not learned: its mark is not shown). Under the
 * pictures, the magic's line mark on its colour, in case a picture is not there.
 */
export function Medallion({ magic, lit, size, flash = 0, show = lit }: { magic: Magic; lit: boolean; size: number; /** a counter: each change lights it with a burst */ flash?: number; /** the lit picture is in the page (the story loads it before it lights) */ show?: boolean }) {
  return (
    <span className="relative block" style={{ width: size, height: size }} data-testid={`medallion-${magic.id}`} data-lit={lit ? '1' : '0'}>
      <span aria-hidden className="absolute inset-[-16%] rounded-full transition-opacity duration-700" style={{ background: `radial-gradient(closest-side, ${magic.color}aa, transparent)`, opacity: lit ? 1 : 0, animation: lit ? 'spellGlow 3.2s ease-in-out infinite' : undefined }} />
      <span aria-hidden className="absolute inset-[9%] grid place-items-center rounded-full border-2" style={lit ? { background: `radial-gradient(circle at 35% 30%, ${magic.color}, #1a1020 80%)`, borderColor: GOLD } : { background: 'radial-gradient(circle at 35% 30%, #3a3550, #0d0a16 80%)', borderColor: '#5a4a32' }}>
        {lit && <MagicMark magic={magic.id} className="h-[46%] w-[46%] text-[#fff3d0]" />}
      </span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`${ART}/m-sealed.webp`} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-700" style={{ opacity: lit ? 0 : 1 }} />
      {show && (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={flash} src={`${ART}/m-${magic.id}.webp`} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-700" style={{ opacity: lit ? 1 : 0, animation: flash ? 'spellLight 1.4s ease-out both' : undefined }} />
      )}
      {!lit && <span className={`pointer-events-none absolute inset-0 grid place-items-center leading-none text-[#e9dcff]/75 [text-shadow:0_0_10px_rgba(170,150,255,.8)] ${SERIF}`} style={{ fontSize: size * 0.34 }}>？</span>}
      {flash > 0 && <span key={`b${flash}`} aria-hidden className="pointer-events-none absolute inset-[-30%] rounded-full" style={{ background: `radial-gradient(closest-side, #fff8e0, ${magic.color}99 45%, transparent 70%)`, animation: 'spellBurst 1.3s ease-out both' }} />}
    </span>
  );
}

/** the carousel of medallions: the magic in the middle big under a turning ring of light, two either side */
function MagicCarousel({ at, onAt, lit, show = lit, flash, big = 118, reach = 2.2, className = '' }: { at: number; reach?: number; onAt?: (k: number) => void; lit: (m: Magic) => boolean; /** its lit picture loaded (the story's, before it lights) */ show?: (m: Magic) => boolean; flash?: { id: MagicId; n: number } | null; big?: number; className?: string }) {
  return (
    <SwipeCarousel
      items={BOOK_MAGICS}
      keyOf={(m) => m.id}
      labelOf={(m) => (lit(m) ? m.name : '？')}
      at={at}
      onAt={onAt}
      step={0.27}
      reach={reach}
      className={className}
      testid="spellbook-carousel"
      render={(m, { a, centre, ease }) => {
        const size = a <= 1 ? big - (big * 0.38) * a : Math.max(big * 0.36, big * 0.62 - big * 0.16 * (a - 1));
        return (
          <span className="relative block" style={{ width: big, height: big, transform: `scale(${size / big})`, transition: ease('transform') }}>
            {centre && <span aria-hidden className="spell-ring absolute inset-[-12%] rounded-full" data-testid="spellbook-cursor" />}
            <Medallion magic={m} lit={lit(m)} show={show(m)} size={big} flash={flash?.id === m.id ? flash.n : 0} />
          </span>
        );
      }}
    />
  );
}

/** a gold rule with a diamond, between the magic and its spells */
function Rule({ color = GOLD }: { color?: string }) {
  return (
    <svg viewBox="0 0 240 12" className="mx-auto h-3 w-[220px]" aria-hidden>
      <path d="M4 6h96M140 6h96" stroke={color} strokeWidth="1" strokeLinecap="round" opacity=".8" />
      <path d="M120 1l5 5-5 5-5-5z" fill={color} />
      <circle cx="106" cy="6" r="1.6" fill={color} />
      <circle cx="134" cy="6" r="1.6" fill={color} />
    </svg>
  );
}

/** the line on a page with no spell on it */
function emptyLine(magic: Magic): string {
  return magic.spellKinds.length ? 'まだ、まっさらなページ。唱えた呪文は、ここに浮かびあがる' : 'この魔法の呪文は、まだ眠っている';
}

export type CastWay = 'again' | 'change';

/**
 * The book as a sheet (from {bati}'s talk: its 〔スペルブック〕 button). `onCast`: a spell chosen to be cast again (as it
 * is / to change a little) — the caller opens that magic's making with it. `spells`: the spells already in hand (a
 * preview; otherwise they are fetched).
 */
export function SpellBookSheet({ day, told = true, onClose, onCast, spells: given, golden, half }: { day: number | null | undefined; told?: boolean; onClose: () => void; onCast?: (s: SavedSpell, way: CastWay) => void; spells?: SavedSpell[]; /** story plan WP1 (M-R478): the golden page has appeared (Mars's night) — it shines at the back of the book, unreadable */ golden?: boolean; /** 半月編 (story P06 note 7, client 2026-12-11): the 中級 spells of each page, printed in silver on its lower half (H2〜H5 pass them) */ half?: Partial<Record<MagicId, SavedSpell[]>> }) {
  const learned = (m: Magic) => magicLearned(m, day, told);
  const [at, setAt] = useState(() => latestLearned(learned));
  const [spells, setSpells] = useState<SavedSpell[] | null>(given ?? null);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    if (given) return;
    let live = true;
    getApi()
      .spellBook()
      .then((s) => live && setSpells(s))
      .catch(() => live && setSpells([]));
    return () => {
      live = false;
    };
  }, [given]);
  const m = BOOK_MAGICS[at];
  const on = learned(m);
  const list = useMemo(() => (spells ? pageSpells(spells, m.id) : null), [spells, m.id]);
  const chosen = spells?.find((s) => s.id === open) ?? null;
  const star = async (s: SavedSpell) => {
    const to = !s.starred;
    setSpells((all) => all?.map((x) => (x.id === s.id ? { ...x, starred: to } : x)) ?? all);
    if (given) return;
    try {
      const r = await getApi().starSpell(s.id, to);
      setSpells((all) => all?.map((x) => (x.id === r.id ? r : x)) ?? all);
    } catch {
      setSpells((all) => all?.map((x) => (x.id === s.id ? { ...x, starred: !to } : x)) ?? all);
    }
  };
  return (
    <div className="absolute inset-0 z-[60] overflow-hidden bg-[#140b08]" style={{ color: INK }} role="dialog" aria-label="スペルブック" data-spellbook data-testid="spellbook-sheet">
      <style>{CSS}</style>
      <div className="spell-page pt-safe absolute inset-0 flex flex-col">
        <Motes />
        <header className="relative flex items-center justify-center pb-1 pt-1">
          <b className={`text-[17px] tracking-[0.32em] ${SERIF}`} style={{ color: INK, textShadow: '0 1px 0 rgba(255,240,210,.6)' }}>
            スペルブック
          </b>
          <button onClick={onClose} aria-label="とじる" className="absolute right-[-6px] top-[-4px] grid h-[38px] w-[38px] place-items-center rounded-full border text-[#f6e3b4] shadow-[0_2px_8px_rgba(40,20,0,.45)]" style={{ borderColor: GOLD, background: 'radial-gradient(circle at 35% 30%, #6a3a22, #2a140c)' }}>
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>
        <MagicCarousel
          at={at}
          onAt={(k) => {
            setAt(k);
            setOpen(null);
          }}
          lit={learned}
          reach={1.4}
          className="mx-[-44px] h-[150px] shrink-0"
        />
        <div key={m.id} className="shrink-0 animate-[spellRise_0.4s_ease-out_both] text-center" data-testid={on ? `spellbook-page-${m.id}` : 'spellbook-page-unknown'}>
          <b className={`block text-[22px] leading-tight tracking-[0.12em] ${SERIF}`} style={{ color: on ? INK : '#6d5a4a', textShadow: on ? `0 0 14px ${m.color}, 0 1px 0 rgba(255,240,210,.7)` : undefined }}>
            {on ? m.name : '？？？'}
          </b>
          <span className={`mt-0.5 block text-[11px] tracking-[0.2em] text-[#6b4a2e] ${SERIF}`}>{on ? `第${at + 1}章` : '封じられた魔法'}</span>
        </div>
        <div className="mt-1.5 flex shrink-0 justify-center gap-[7px]" aria-hidden>
          {BOOK_MAGICS.map((q, k) => (
            <span key={q.id} className="h-[6px] w-[6px] rotate-45" style={{ background: k === at ? GOLD : learned(q) ? `${q.color}` : 'rgba(80,55,30,.25)', boxShadow: k === at ? `0 0 6px ${GOLD}` : undefined, outline: learned(q) && k !== at ? '1px solid rgba(80,55,30,.35)' : undefined }} />
          ))}
        </div>
        <div className="mt-2 shrink-0">
          <Rule />
        </div>
        <div className="no-scrollbar relative min-h-0 flex-1 overflow-y-auto px-1 pb-[112px] pt-1">
          {!on ? (
            <p className={`px-4 py-8 text-center text-[13px] leading-loose text-[#6b4a2e] ${SERIF}`}>封印されている。この魔法を覚える日に、ページはひらく</p>
          ) : list === null ? (
            <p className="py-8 text-center text-[13px] text-[#6b4a2e]">…</p>
          ) : !list.length ? (
            <p className={`px-4 py-8 text-center text-[13px] leading-loose text-[#6b4a2e] ${SERIF}`} data-testid="spellbook-empty">
              {emptyLine(m)}
            </p>
          ) : (
            <ul key={m.id} className="animate-[spellRise_0.45s_ease-out_both]">
              {list.map((s) => (
                <li key={s.id}>
                  <button
                    onClick={() => setOpen((o) => (o === s.id ? null : s.id))}
                    disabled={!onCast}
                    className="w-full border-b border-dashed px-2 py-2.5 text-left transition-colors"
                    style={{ borderColor: 'rgba(90,60,30,.25)', background: open === s.id ? `linear-gradient(90deg, transparent, ${m.color}40, transparent)` : undefined }}
                    data-testid="spellbook-spell"
                  >
                    <span className="flex items-center gap-1.5">
                      <span className="w-[14px] shrink-0 text-center text-[13px]" style={{ color: s.starred ? '#b07a12' : 'rgba(90,60,30,.35)', textShadow: s.starred ? '0 0 6px rgba(255,200,90,.8)' : undefined }}>
                        {s.starred ? '★' : '✦'}
                      </span>
                      <b className={`min-w-0 truncate text-[15px] ${SERIF}`} style={{ color: INK }}>
                        {s.name}
                      </b>
                    </span>
                    {!!s.tags.length && !isWordSpell(s.kind) && <span className="mt-0.5 block truncate pl-[20px] text-[11px] text-[#7a5a3c]">{s.tags.map((t) => `〈${t.ja}〉`).join('')}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {on && !!half?.[m.id]?.length && <SilverHalf spells={half[m.id]!} />}
          {golden && <GoldenPage />}
        </div>
      </div>
      {chosen && onCast && (
        <div className="absolute inset-x-3 bottom-[calc(14px+env(safe-area-inset-bottom))] z-10 animate-[spellRise_0.3s_ease-out_both] rounded-2xl border p-3 text-[#f6e3b4] shadow-[0_-6px_30px_rgba(20,8,0,0.6)]" style={{ borderColor: GOLD, background: 'linear-gradient(180deg, #4a2616, #26120a)' }} data-testid="spellbook-cast">
          <div className="flex items-center gap-2">
            <span className="h-7 w-7 shrink-0">
              <Medallion magic={m} lit size={28} />
            </span>
            <b className={`min-w-0 flex-1 truncate text-[15px] ${SERIF}`}>{chosen.name}</b>
            <button onClick={() => void star(chosen)} aria-label={chosen.starred ? '★をはずす' : '★をつける'} aria-pressed={!!chosen.starred} className={`grid h-9 w-9 place-items-center rounded-full text-[19px] ${chosen.starred ? 'text-amber-300 [text-shadow:0_0_8px_rgba(255,200,90,.9)]' : 'text-[#f6e3b4]/45'}`}>
              {chosen.starred ? '★' : '☆'}
            </button>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button onClick={() => onCast(chosen, 'again')} className={`rounded-full px-3 py-2.5 text-[13px] font-bold text-[#2a140c] ${SERIF}`} style={{ background: 'linear-gradient(180deg, #f8e2a6, #c99a3c)' }}>
              もう一度唱える
            </button>
            <button onClick={() => onCast(chosen, 'change')} className={`rounded-full border px-3 py-2.5 text-[13px] font-bold ${SERIF}`} style={{ borderColor: GOLD, color: '#f6e3b4' }}>
              少し変えて唱える
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * 半月編 (story P06 note 7): a page's lower half — the 中級 spells printed in silver letters (初級 above stays gold ink).
 */
export function SilverHalf({ spells }: { spells: SavedSpell[] }) {
  return (
    <section className="relative mx-2 mt-4 rounded-[6px] px-3 pb-3 pt-2" style={{ background: 'linear-gradient(180deg, rgba(220,228,245,.0), rgba(220,228,245,.35))', boxShadow: 'inset 0 1px 0 rgba(150,160,185,.55)' }} data-testid="spellbook-silver">
      <span className={`block text-center text-[11px] tracking-[0.3em] ${SERIF}`} style={{ color: '#6f7890' }}>
        中級
      </span>
      <ul>
        {spells.map((s) => (
          <li key={s.id} className={`truncate py-1.5 text-center text-[15px] ${SERIF}`} style={{ color: '#8d97ad', textShadow: '0 0 6px rgba(235,242,255,.95), 0 1px 0 rgba(255,255,255,.8)' }}>
            {s.name}
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * story plan WP1 (M-R478, Mars's night D07-S007): a page of gold that shines but cannot be read — the members' own page
 * to come (Obolo Order). Its letters are runes that do not make words; a light passes over it. `big`: the story's close-up.
 * (The story's placeholder still moon-spellbook-golden-1 is not needed: the page is drawn here.)
 */
export function GoldenPage({ big = false, half = false }: { big?: boolean; /** 半月編 HALF-S010 (M-R500, H6): exactly half of the shining pattern almost turns into letters, wavering — still not readable */ half?: boolean }) {
  const rows = 7;
  const glyphs = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';
  // the letters it is becoming (never a word: they only flicker in and out of the runes)
  const kana = 'つきみちひらくものはなかぜほしうたこころ';
  return (
    <div className={`relative mx-auto my-4 overflow-hidden rounded-[6px] ${big ? 'w-[min(84vw,340px)] p-6' : 'w-[88%] p-4'}`} style={{ background: 'linear-gradient(160deg, #fff4c9 0%, #f0c95a 30%, #fff0b8 55%, #c8932c 85%, #f6dc93 100%)', boxShadow: '0 0 0 1px rgba(120,80,10,.5), 0 0 24px rgba(255,210,110,.75), 0 0 60px rgba(255,190,70,.35)' }} data-testid="spellbook-golden" data-half={half ? '1' : '0'} aria-label={half ? '金色のページ（半分だけ、読めそう）' : '金色のページ（読めない）'}>
      <span aria-hidden className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(110deg, transparent 35%, rgba(255,255,255,.85) 50%, transparent 65%)', backgroundSize: '260% 100%', mixBlendMode: 'overlay', animation: 'goldenSheen 4.8s ease-in-out infinite' }} />
      <style>{'@keyframes goldenSheen{0%{background-position:120% 0}60%,100%{background-position:-120% 0}}@keyframes goldenAlmost{0%,100%{opacity:.15;transform:translateY(0)}45%,60%{opacity:.95;transform:translateY(-1px)}}@keyframes goldenRune{0%,100%{opacity:1}45%,60%{opacity:.1}}@media (prefers-reduced-motion: reduce){[data-testid=spellbook-golden] span{animation:none!important}}'}</style>
      {Array.from({ length: rows }, (_, r) => {
        const n = 9 - (r % 3);
        return (
          <p key={r} aria-hidden className={`relative text-center tracking-[0.3em] ${big ? 'text-[18px] leading-[2]' : 'text-[14px] leading-[1.9]'}`} style={{ color: 'rgba(110,70,8,.55)', textShadow: '0 0 6px rgba(255,250,220,.9)' }}>
            {Array.from({ length: n }, (_, k) => {
              const rune = glyphs[(r * 7 + k * 5) % glyphs.length];
              // the left half of each row (exactly half the pattern) wavers between the rune and a letter
              if (!half || k >= Math.floor(n / 2))
                return (
                  <span key={k} style={{ filter: 'blur(.6px)' }}>
                    {rune}
                  </span>
                );
              const d = `${((r * 3 + k) % 7) * 0.37}s`;
              return (
                <span key={k} className="relative inline-block" style={{ minWidth: '1em' }}>
                  <span style={{ filter: 'blur(.4px)', display: 'inline-block', animation: `goldenRune 3.2s ease-in-out ${d} infinite` }}>{rune}</span>
                  <span className="absolute inset-0 text-center" style={{ color: 'rgba(92,52,0,.9)', filter: 'blur(.35px)', textShadow: '0 0 8px rgba(255,248,210,1)', animation: `goldenAlmost 3.2s ease-in-out ${d} infinite`, opacity: 0.15 }}>
                    {kana[(r * 5 + k * 3) % kana.length]}
                  </span>
                </span>
              );
            })}
          </p>
        );
      })}
    </div>
  );
}

/**
 * 半月編 HALF-S010 (H6): the spellbook opens by itself — the eight 中級 pages, each lower half printed in silver
 * (the story's close-up; the member's own book shows their spells — SpellBookSheet's `half`)
 */
export function SilverPages({ magics }: { magics: readonly string[] }) {
  return (
    <div className="mx-auto grid w-[min(88vw,360px)] grid-cols-4 gap-2" data-testid="story-silver-book">
      {magics.map((m, i) => (
        <div key={m} className="relative overflow-hidden rounded-[4px] px-1.5 pb-2 pt-3" style={{ background: 'linear-gradient(180deg,#fbf6e6 0%,#f1e7c8 48%,#e7ecf6 52%,#dde4f2 100%)', boxShadow: '0 0 0 1px rgba(120,100,60,.35), 0 0 14px rgba(220,230,255,.55)', animation: `silverPage .6s ease-out ${0.12 * i}s both` }}>
          <span className={`block text-center text-[9px] tracking-[0.2em] ${SERIF}`} style={{ color: 'rgba(120,80,20,.75)' }}>
            {m}
          </span>
          <span aria-hidden className="mt-3 block h-px" style={{ background: 'linear-gradient(90deg,transparent,rgba(150,165,195,.8),transparent)' }} />
          <span aria-hidden className={`mt-1.5 block text-center text-[10px] tracking-[0.15em] ${SERIF}`} style={{ color: '#8d97ad', textShadow: '0 0 6px rgba(235,242,255,.95)' }}>
            ✦ 中級 ✦
          </span>
        </div>
      ))}
      <style>{'@keyframes silverPage{from{opacity:0;transform:translateY(10px) scale(.96)}to{opacity:1;transform:none}}@media (prefers-reduced-motion: reduce){[data-testid=story-silver-book] div{animation:none!important}}'}</style>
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

const bookIndex = (id: MagicId) => Math.max(0, BOOK_MAGICS.findIndex((m) => m.id === id));

/** {bati} glowing in a magic's colour (the learning scenes) */
function BatiGlow({ bati, batiImage, color, size = 96 }: { bati: string; batiImage?: string; color: string; size?: number }) {
  if (!batiImage) return null;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <span aria-hidden className="absolute inset-[-20%] rounded-full" style={{ background: `radial-gradient(closest-side, ${color}cc, transparent)`, animation: 'spellGlow 1.8s ease-in-out infinite' }} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={batiImage} alt={bati} className="relative h-full w-full object-contain drop-shadow-[0_0_14px_rgba(255,230,160,.7)]" />
    </div>
  );
}

/** the book on its stage: closed (rising), then open with light rising from the pages; `children` float in its light */
function BookStage({ opened, from = 'below', children, className = '' }: { opened: boolean; from?: 'below' | 'palm'; children?: ReactNode; className?: string }) {
  return (
    <div className={`relative w-full max-w-[360px] ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`${ART}/book-open.webp`} alt="" draggable={false} className="pointer-events-none absolute inset-x-0 bottom-0 mx-auto w-full" style={{ opacity: opened ? 1 : 0, animation: opened ? 'spellOpen 0.8s ease-out both' : undefined }} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`${ART}/book-closed.webp`} alt="" draggable={false} className="pointer-events-none absolute inset-x-0 bottom-[4%] mx-auto w-[80%]" style={{ animation: opened ? 'spellClose 0.6s ease-in both' : from === 'palm' ? 'spellPalm 1.2s cubic-bezier(.2,1.2,.4,1) both' : 'spellBookIn 0.9s ease-out both' }} />
      <div className="absolute inset-x-[-20px] top-[2%] transition-all duration-700" style={{ opacity: opened ? 1 : 0, transform: opened ? 'none' : 'translateY(60px) scale(.6)' }}>
        {children}
      </div>
    </div>
  );
}

/**
 * The story's 'spellbook' step of a learning scene. With `glow` (before the book exists: day 3's ボイス魔法, day 4's
 * アート魔法 — M-R389): {bati} only glows in the magic's colour, a burst of light. Else (day 5 on): the book floats up
 * and opens, the carousel rests on the magic before, glides to the new medallion, which lights with a burst. It goes on
 * by itself (or a tap).
 */
export function SpellBookStep({ learn, glow, bati, batiImage, onSparkle, onNext }: { learn: MagicId; glow?: boolean; bati: string; batiImage?: string; /** a medallion lights up (the story's sparkle sound) */ onSparkle?: () => void; onNext: () => void }) {
  const lm = MAGIC[learn];
  // the medallions lit before this step (the day's own magic lights up in it)
  const [lit, setLit] = useState<MagicId[]>(() => BOOK_MAGICS.filter((m) => m.id !== learn && m.day <= lm.day).map((m) => m.id));
  const [at, setAt] = useState(() => Math.max(0, bookIndex(learn) - 1));
  const [opened, setOpened] = useState(false);
  const [flash, setFlash] = useState<{ id: MagicId; n: number } | null>(null);
  // once only (a tap and the step's own timer)
  const gone = useRef(false);
  const next = () => {
    if (gone.current) return;
    gone.current = true;
    onNext();
  };
  useEffect(() => {
    const light = () => {
      setLit((l) => (l.includes(learn) ? l : [...l, learn]));
      setFlash((f) => ({ id: learn, n: (f?.n ?? 0) + 1 }));
      onSparkle?.();
    };
    const ts = glow
      ? [setTimeout(() => setFlash({ id: learn, n: 1 }), 500), setTimeout(next, 2600)]
      : [setTimeout(() => setOpened(true), 1000), setTimeout(() => setAt(bookIndex(learn)), 1900), setTimeout(light, 2600), setTimeout(next, 4600)];
    return () => ts.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const pm = BOOK_MAGICS[at];
  const on = lit.includes(pm.id);
  if (glow)
    return (
      <div className="absolute inset-0 z-[46] flex animate-[fadeIn_0.4s_ease-out] flex-col items-center justify-center overflow-hidden bg-[#05040b]/60" onClick={next} data-spellbook data-testid="spellbook-glow">
        <style>{CSS}</style>
        <Motes />
        <div className="relative">
          <BatiGlow bati={bati} batiImage={batiImage} color={lm.color} size={150} />
          {flash && <span aria-hidden className="pointer-events-none absolute inset-[-40%] rounded-full" style={{ background: `radial-gradient(closest-side, #fff8e0, ${lm.color}99 45%, transparent 70%)`, animation: 'spellBurst 1.4s ease-out both' }} />}
        </div>
      </div>
    );
  return (
    <div
      className="absolute inset-0 z-[46] flex animate-[fadeIn_0.4s_ease-out] flex-col items-center justify-center overflow-hidden bg-[#05040b]/85 px-5 text-[#f4ead2] backdrop-blur-[2px]"
      onClick={next}
      data-spellbook
      data-testid="spellbook-step"
      data-done={lit.includes(learn) ? '1' : '0'}
    >
      <style>{CSS}</style>
      <span aria-hidden className="mystic-motes absolute inset-0" />
      <Motes />
      <BatiGlow bati={bati} batiImage={batiImage} color={lm.color} />
      <b className={`relative mt-1 block text-center text-[15px] tracking-[0.24em] text-[#f6e3b4] [text-shadow:0_0_12px_rgba(255,200,120,.6)] ${SERIF}`}>{bati}の、スペルブック</b>
      <BookStage opened={opened} className="mt-1 h-[min(46svh,360px)]">
        <MagicCarousel at={at} lit={(m) => lit.includes(m.id)} show={(m) => lit.includes(m.id) || m.id === learn} flash={flash} big={108} className="h-[140px] w-full" />
      </BookStage>
      <div className="relative flex min-h-[64px] flex-col items-center justify-center">
        <b key={`${pm.id}${on}`} className={`animate-[spellRise_0.5s_ease-out_both] text-[22px] tracking-[0.12em] ${SERIF}`} style={{ color: on ? pm.color : 'rgba(244,234,210,.4)', textShadow: on ? `0 0 14px ${pm.color}aa` : undefined, opacity: opened ? undefined : 0 }}>
          {on ? pm.name : '？？？'}
        </b>
      </div>
    </div>
  );
}

export type SpellBookIntroPhase = 'appear' | 'pages' | 'absorb';
/** how long each moment of the book's first appearance holds the story (StoryPlayer goes on after it, the book still open) */
export const SPELLBOOK_INTRO_MS: Record<SpellBookIntroPhase, number> = { appear: 2200, pages: 3900, absorb: 2000 };

/**
 * M-R389 (client 2026-12-02): day 4 (D05-S007) — the スペルブック appears for the first time, as a layer under the
 * story's lines (StoryPlayer keeps it open from 'appear' to 'close'):
 *  - appear: the closed grimoire comes up out of {bati}'s palm with a flash, and opens, light rising from its pages;
 *  - pages: the medallions come out of the light — page 1 サーチ魔法 and page 2 ボイス魔法 already written (their newest
 *    spells under them: day 2's lookup, day 3's kororin), then page 3: the アート魔法 printed in gold;
 *  - absorb: the art's spell, a mote of light, flies up into the アート魔法 medallion.
 */
export function SpellBookIntro({ phase, bati, batiImage, onSparkle, giver }: { phase: SpellBookIntroPhase; bati: string; batiImage?: string; onSparkle?: () => void; /** story plan WP1 (M-R442): OBOLON hands it over — the book comes down, no {bati} palm, and it is the member's */ giver?: 'obolon' }) {
  const [opened, setOpened] = useState(phase !== 'appear');
  const [at, setAt] = useState(phase === 'absorb' ? bookIndex('art') : bookIndex('search'));
  const [lit, setLit] = useState<MagicId[]>(phase === 'absorb' ? ['search', 'voice', 'art'] : ['search', 'voice']);
  const [flash, setFlash] = useState<{ id: MagicId; n: number } | null>(null);
  const [mote, setMote] = useState(0);
  const [spells, setSpells] = useState<SavedSpell[]>([]);
  useEffect(() => {
    let live = true;
    getApi()
      .spellBook()
      .then((s) => live && setSpells(s))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    const ts: ReturnType<typeof setTimeout>[] = [];
    if (phase === 'appear') {
      setOpened(false);
      ts.push(setTimeout(() => setOpened(true), 1300));
    } else if (phase === 'pages') {
      setOpened(true);
      setAt(bookIndex('search'));
      ts.push(setTimeout(() => setAt(bookIndex('voice')), 1100));
      ts.push(setTimeout(() => setAt(bookIndex('art')), 2300));
      ts.push(
        setTimeout(() => {
          setLit((l) => (l.includes('art') ? l : [...l, 'art']));
          setFlash((f) => ({ id: 'art', n: (f?.n ?? 0) + 1 }));
          onSparkle?.();
        }, 2900),
      );
    } else {
      setOpened(true);
      setAt(bookIndex('art'));
      setLit((l) => (l.includes('art') ? l : [...l, 'art']));
      setMote((n) => n + 1);
      ts.push(
        setTimeout(() => {
          setFlash((f) => ({ id: 'art', n: (f?.n ?? 0) + 1 }));
          onSparkle?.();
        }, 1100),
      );
    }
    return () => ts.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);
  const pm = BOOK_MAGICS[at];
  const on = lit.includes(pm.id);
  const newest = on ? pageSpells(spells, pm.id)[0] : undefined;
  const showCarousel = phase !== 'appear';
  return (
    // over the scene and its people, under the line being said (the talk's bubbles sit low: the dark fades out there)
    <div className="pointer-events-none absolute inset-0 z-[11] animate-[fadeIn_0.5s_ease-out] overflow-hidden text-[#f4ead2]" data-spellbook data-testid="spellbook-intro" data-phase={phase}>
      <style>{CSS}</style>
      <span aria-hidden className="absolute inset-0" style={{ background: 'linear-gradient(to bottom, rgba(5,4,11,.88) 0%, rgba(5,4,11,.86) 58%, rgba(5,4,11,.35) 74%, transparent 84%)' }} />
      <span aria-hidden className="mystic-motes absolute inset-0" />
      <Motes />
      <div className="pt-safe absolute inset-x-0 top-0 flex flex-col items-center px-5" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 52px)' }}>
        <b className={`block text-center text-[15px] tracking-[0.24em] text-[#f6e3b4] [text-shadow:0_0_12px_rgba(255,200,120,.6)] ${SERIF}`} style={{ opacity: opened ? 1 : 0, transition: 'opacity .6s' }}>
          {giver === 'obolon' ? 'スペルブック' : `${bati}の、スペルブック`}
        </b>
        <div className="relative mt-1 flex h-[min(44svh,350px)] w-full max-w-[360px] items-end justify-center">
          {/* {bati}'s palm: the book comes up out of its light */}
          {!opened && giver !== 'obolon' && (
            <span className="absolute bottom-[-6%] left-1/2 -translate-x-1/2 opacity-80">
              <BatiGlow bati={bati} batiImage={batiImage} color="#ffd890" size={84} />
            </span>
          )}
          <BookStage opened={opened} from={giver === 'obolon' ? 'below' : 'palm'} className="h-full">
            {showCarousel && (
              <div className="animate-[spellOpen_0.7s_ease-out_both]">
                <MagicCarousel at={at} lit={(m) => lit.includes(m.id)} show={(m) => m.id === 'search' || m.id === 'voice' || m.id === 'art'} flash={flash} big={108} className="h-[140px] w-full" />
              </div>
            )}
          </BookStage>
          {mote > 0 && <span key={mote} aria-hidden className="absolute left-1/2 top-[90%] h-5 w-5 -translate-x-1/2 rounded-full" style={{ background: 'radial-gradient(circle, #fffbe8, #ffd27a 45%, transparent 72%)', boxShadow: '0 0 24px 8px rgba(255,214,130,.6)', animation: 'spellAbsorb 1.15s cubic-bezier(.5,0,.6,1) both' }} />}
        </div>
        <div className="flex min-h-[58px] flex-col items-center justify-start" style={{ opacity: showCarousel ? 1 : 0, transition: 'opacity .5s' }}>
          <b key={`${pm.id}${on}`} className={`animate-[spellRise_0.5s_ease-out_both] text-[22px] tracking-[0.12em] ${SERIF}`} style={{ color: on ? (pm.id === 'art' ? '#ffd27a' : pm.color) : 'rgba(244,234,210,.4)', textShadow: on ? `0 0 14px ${pm.id === 'art' ? '#ffc457' : pm.color}aa` : undefined }}>
            {on ? pm.name : '？？？'}
          </b>
          {newest && (
            <span key={`s${pm.id}`} className={`mt-0.5 max-w-[280px] animate-[spellRise_0.5s_ease-out_both] truncate text-[12px] text-[#f4ead2]/70 ${SERIF}`}>
              ✦ {newest.name}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
