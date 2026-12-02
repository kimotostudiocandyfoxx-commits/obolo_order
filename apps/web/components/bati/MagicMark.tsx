import type { SVGProps } from 'react';
import { MAGIC, type MagicId, type MagicMark as MarkId } from '@obolo/shared';

/**
 * M-R387: the marks of the magics (@obolo/shared MAGICS) — thin lines of one weight, as Bluena's glyphs, so a magic's
 * page in the スペルブック and the make buttons of its kind read by the same mark. No emoji.
 *   ペルソナ = mask · サーチ = magnifying glass · ボイス = sound wave · アート = brush · ソング = music note ·
 *   ムービー = clapperboard · ラジオ = microphone · ブック = book · ゲーム = game controller · クラフト = hammer
 */
const PATHS: Record<MarkId, React.ReactNode> = {
  mask: (
    <>
      <path d="M3.5 8.5c2.8-1.6 5.7-2 8.5-.6 2.8-1.4 5.7-1 8.5.6-.2 4.6-2.6 8-5.4 8-1.6 0-2.4-1.6-3.1-1.6s-1.5 1.6-3.1 1.6c-2.8 0-5.2-3.4-5.4-8z" />
      <path d="M7.2 11.2c.8-.7 1.9-.7 2.7 0M14.1 11.2c.8-.7 1.9-.7 2.7 0" />
    </>
  ),
  magnifier: (
    <>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="M15 15l5.5 5.5M8 8.6a3.2 3.2 0 0 1 2.4-1.2" />
    </>
  ),
  wave: <path d="M3 12h1.5M6.5 9v6M10 5.5v13M13.5 8v8M17 10v4M20.5 12H21" />,
  brush: (
    <>
      <path d="M20 4c-3.6 2-7.4 5.6-9.6 8.6l1.9 1.9C15.4 12.3 19 8.5 20 4z" />
      <path d="M10.4 12.6c-2 0-3.4 1.4-3.4 3.3 0 1.6-.8 2.8-2.5 3.6 3.6 1 7.8.2 7.8-3.7z" />
    </>
  ),
  note: (
    <>
      <path d="M9.5 17.5V5.5l9-2v12" />
      <circle cx="7.2" cy="17.5" r="2.3" />
      <circle cx="16.2" cy="15.5" r="2.3" />
    </>
  ),
  clapper: (
    <>
      <rect x="3.5" y="9.5" width="17" height="10.5" rx="1.2" />
      <path d="M3.5 9.5l15.6-4.4.6 2.1M7.2 8.5l2.4-3.5M11.8 7.2l2.4-3.5M16.4 5.9l2.1-2.9" />
    </>
  ),
  mic: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M6 11a6 6 0 0 0 12 0M12 17v4M8.5 21h7" />
    </>
  ),
  book: <path d="M3 6c3-1.5 6-1.5 9 .5 3-2 6-2 9-.5v12c-3-1.5-6-1.5-9 .5-3-2-6-2-9-.5zM12 6.5v12" />,
  controller: (
    <>
      <path d="M7 8h10a4.5 4.5 0 0 1 4.4 5.4l-.6 3a2.3 2.3 0 0 1-4 1L15 15.5H9l-1.8 1.9a2.3 2.3 0 0 1-4-1l-.6-3A4.5 4.5 0 0 1 7 8z" />
      <path d="M7.5 10.5v3M6 12h3M15.5 11.2h0M17.5 12.8h0" />
    </>
  ),
  hammer: (
    <>
      <path d="M13.5 4.5l6 6-2.2 2.2-2-2-7.6 7.6a1.6 1.6 0 0 1-2.2-2.2l7.6-7.6-2-2z" />
      <path d="M13.5 4.5l-1.8-.4 1-1.6 3.4 1.2" />
    </>
  ),
};

/** a magic's mark (`colored`: in the magic's own colour, else currentColor) */
export function MagicMark({ magic, colored = false, label = false, ...rest }: { magic: MagicId; colored?: boolean; label?: boolean } & SVGProps<SVGSVGElement>) {
  const m = MAGIC[magic];
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke={colored ? m.color : 'currentColor'}
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      role={label ? 'img' : undefined}
      aria-label={label ? m.name : undefined}
      aria-hidden={label ? undefined : true}
      data-magic={magic}
      {...rest}
    >
      {PATHS[m.mark]}
    </svg>
  );
}
