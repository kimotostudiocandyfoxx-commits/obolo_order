import type { StickerMade } from '@/lib/onboarding/made';

/**
 * The square art (the type keeps its old name StickerMade: one record per art — its words and its picture) and the
 * spell helpers, kept from the day-4 Jupiter lesson of before (the lesson screen itself is gone: M-R401 teaches the
 * magic in {bati}'s chat).
 */

/** KIMORIN⭐︎'s 『プリプリ・ボカン』 */
export const KIMORIN_JACKET: StickerMade = { text: 'プリプリ・ボカン', url: '/onboarding/s/jacket-puripuri.jpg' };

/** Words → small spell cards, one word each (M-R145); the art's shape card closes the spell. */
export function spellCards(words: string, style: string[] = []): string[] {
  const parts = words
    .split(/[、。！？!?\s　…・]+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, 3)
    .map((p) => (p.length > 10 ? `${p.slice(0, 10)}…` : p));
  return [...parts, ...style, '正方形のアート'];
}

/** 〔📖 記す〕: the spell's cards into the spellbook (on this device until the server keeps it) */
export function saveSpell(cards: string[]) {
  try {
    const book = JSON.parse(localStorage.getItem('obolo.spellbook') ?? '[]') as string[][];
    localStorage.setItem('obolo.spellbook', JSON.stringify([...book, cards].slice(-60)));
  } catch {
    /* private mode */
  }
}

/** A square art: the picture (or a soft colour) with the words. */
export function Sticker({ s, size = 140, spin = false }: { s: StickerMade; size?: number; spin?: boolean }) {
  const h = [...s.text].reduce((x, c) => (x * 31 + c.charCodeAt(0)) >>> 0, 7) % 360;
  return (
    <div className={`relative shrink-0 overflow-hidden rounded-[6px] bg-white shadow-[0_8px_22px_rgba(40,25,10,0.4)] ${spin ? 'animate-[spin_9s_linear_infinite]' : ''}`} style={{ width: size, height: size }}>
      <div className="absolute inset-0" style={{ background: `linear-gradient(140deg, hsl(${h} 70% 88%), hsl(${(h + 40) % 360} 55% 66%))` }}>
        {s.url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={s.url} alt="" className="h-full w-full object-cover" />
        )}
      </div>
      {s.text && (
        <div className={`absolute inset-x-[7%] ${s.url ? 'bottom-[7%]' : 'top-1/2 -translate-y-1/2'} text-center`}>
          <span className="inline-block max-w-full rounded-sm bg-white/85 px-2 py-0.5 font-bold leading-snug text-stone-700 [word-break:keep-all]" style={{ fontSize: Math.max(9, size * 0.08) }}>
            {s.text}
          </span>
        </div>
      )}
    </div>
  );
}
export const Jacket = Sticker;
