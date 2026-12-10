'use client';

import type { CSSProperties, ReactNode } from 'react';
import { spellToneOf, type SpellGroup, type SpellTag, type SpellTone } from '@obolo/shared';
import { face, type TalismanLook } from './spellLooks';

/**
 * Client 2026-12-09: 「昔のスペルのデザインを使って、でも少しダサいので、もっとかっこよくおしゃれで神秘的なスペルのタグに。
 * 右上の×でいらないスペルを消せるように」.
 * The spell's talismans as slim charms, each keeping its look's soul (spellLooks.tsx: B 天符 gold on midnight for art,
 * D 光符 crystal light for songs, C ルーン amethyst and silver for videos, E 呪符 vermilion lacquer for games, A 霊符 the
 * tall paper for books): a foil frame with faceted corners and a moving sheen, an engraved hairline inside, a small sigil
 * for the word's kind (genre, mood, colour…), the word in the look's font, an inner glow. They are dealt in like cards
 * (a flip and a settle), and a × medallion at the top-right takes one off — it burns away from the right in the look's
 * light, a few motes rising. Transforms, opacity and masks only; reduced motion keeps them still.
 */

type Skin = {
  /** the foil frame */
  foil: string;
  /** the field inside */
  field: string;
  /** the engraved hairline */
  line: string;
  /** the word: a gradient clipped to the letters, or a plain colour */
  ink: { image?: string; color?: string; shadow?: string };
  /** the sigil's colour and glow */
  sigil: string;
  sigilGlow: string;
  /** the charm's glow on the night sky */
  glow: string;
  /** the burn's edge and motes */
  ember: string;
  /** the × medallion's core */
  core: string;
  blur?: boolean;
};

const STARS =
  'radial-gradient(1px 1px at 14% 26%, rgba(255,240,200,.85), transparent 60%), radial-gradient(1px 1px at 82% 34%, rgba(255,240,200,.6), transparent 60%), radial-gradient(1.1px 1.1px at 46% 80%, rgba(255,240,200,.7), transparent 60%), radial-gradient(.8px .8px at 64% 14%, rgba(255,255,255,.7), transparent 60%)';

export const CHARM_SKIN: Record<TalismanLook | 'gold', Skin> = {
  // B 天符 (art): gold leaf on a midnight plate, a few stars in it
  tenfu: {
    foil: 'linear-gradient(135deg, #fff4c8 0%, #d8a842 24%, #fbe5a4 46%, #a8782a 70%, #f3d27e 88%, #c99a3c 100%)',
    field: `${STARS}, radial-gradient(ellipse 90% 120% at 50% -20%, rgba(120,140,240,.42), transparent 70%), linear-gradient(180deg, #212c66 0%, #141b48 58%, #0c1235 100%)`,
    line: 'rgba(243,210,128,.62)',
    ink: { image: 'linear-gradient(180deg, #fffbe6 0%, #f9df8e 42%, #d9a640 74%, #f7d98a 100%)', shadow: 'drop-shadow(0 0 1.4px rgba(255,214,120,.75)) drop-shadow(0 0 6px rgba(255,190,80,.28))' },
    sigil: '#f3d27e',
    sigilGlow: 'drop-shadow(0 0 2.5px rgba(255,205,110,.9))',
    glow: 'drop-shadow(0 0 7px rgba(255,200,100,.32)) drop-shadow(0 3px 5px rgba(0,0,12,.65))',
    ember: '#ffd77a',
    core: '#121a48',
  },
  // D 光符 (song): a strip of crystal lit from within by the bowl's water
  hikari: {
    foil: 'linear-gradient(135deg, #ffffff 0%, #a6ecff 26%, #eefcff 48%, #62c8f4 72%, #e6fbff 100%)',
    field: 'radial-gradient(ellipse 55% 110% at 50% 50%, rgba(120,220,255,.26), transparent 75%), linear-gradient(180deg, rgba(10,44,96,.80) 0%, rgba(6,24,60,.86) 55%, rgba(12,48,104,.80) 100%)',
    line: 'rgba(214,248,255,.7)',
    ink: { color: '#f6feff', shadow: 'drop-shadow(0 0 1px #fff) drop-shadow(0 0 4px #8fe8ff) drop-shadow(0 0 9px rgba(50,160,255,.7))' },
    sigil: '#dffaff',
    sigilGlow: 'drop-shadow(0 0 3px #7fe3ff)',
    glow: 'drop-shadow(0 0 7px rgba(110,215,255,.55)) drop-shadow(0 0 16px rgba(60,160,255,.25))',
    ember: '#bff3ff',
    core: '#0f3a78',
    blur: true,
  },
  // C ルーン (video): an amethyst slab framed in silver, runes engraved along its edges
  rune: {
    foil: 'linear-gradient(135deg, #f7f0ff 0%, #a597c8 26%, #ffffff 48%, #8576ad 72%, #ece2fd 100%)',
    field: 'radial-gradient(ellipse 80% 120% at 50% -10%, rgba(150,110,255,.38), transparent 70%), radial-gradient(ellipse 60% 80% at 80% 120%, rgba(70,200,200,.18), transparent 70%), linear-gradient(180deg, #221543 0%, #100926 100%)',
    line: 'rgba(222,208,255,.6)',
    ink: { image: 'linear-gradient(180deg, #ffffff 0%, #f1eaff 50%, #cbbcf5 85%, #ffffff 100%)', shadow: 'drop-shadow(0 0 1.2px rgba(200,170,255,.8)) drop-shadow(0 0 6px rgba(140,100,255,.35))' },
    sigil: '#e6dcff',
    sigilGlow: 'drop-shadow(0 0 3px rgba(170,130,255,.95))',
    glow: 'drop-shadow(0 0 7px rgba(160,120,255,.42)) drop-shadow(0 3px 5px rgba(0,0,12,.6))',
    ember: '#d9c6ff',
    core: '#1d1238',
  },
  // E 呪符 (game): black lacquer, a vermilion frame, the magic circle as its sigil
  jufu: {
    foil: 'linear-gradient(135deg, #ffb7a0 0%, #c62f1b 30%, #ff6c47 52%, #8a170a 78%, #ff8c6c 100%)',
    field: 'radial-gradient(ellipse 80% 110% at 30% -10%, rgba(150,40,30,.5), transparent 65%), linear-gradient(180deg, #241716 0%, #110a0a 100%)',
    line: 'rgba(255,110,80,.55)',
    ink: { color: '#ff5f3a', shadow: 'drop-shadow(0 0 3px rgba(255,70,30,.7)) drop-shadow(0 0 8px rgba(255,40,10,.3))' },
    sigil: '#ff6a45',
    sigilGlow: 'drop-shadow(0 0 3px rgba(255,80,40,.9))',
    glow: 'drop-shadow(0 0 6px rgba(255,70,30,.35)) drop-shadow(0 3px 5px rgba(20,0,0,.6))',
    ember: '#ff9a6a',
    core: '#1a0d0c',
  },
  // A 霊符 (book): see Tall below; these colours serve its frame and ×
  reifu: {
    foil: 'linear-gradient(160deg, #fff1b8 0%, #d6a440 30%, #fae3a0 52%, #a77526 78%, #f0cd78 100%)',
    field: 'linear-gradient(180deg, #f7e08a 0%, #f0c94a 50%, #e2b030 100%)',
    line: 'rgba(179,20,11,.55)',
    ink: { color: '#ad1309', shadow: 'drop-shadow(0 0 .5px rgba(120,0,0,.6)) drop-shadow(0 0 5px rgba(255,120,60,.25))' },
    sigil: '#b3140b',
    sigilGlow: 'none',
    glow: 'drop-shadow(0 0 6px rgba(255,110,40,.4)) drop-shadow(0 3px 5px rgba(0,0,0,.55))',
    ember: '#ffb15a',
    core: '#7a120a',
  },
  // R17: the secret spell — crystal lit gold
  gold: {
    foil: 'linear-gradient(135deg, #fffbe8 0%, #ffd56a 26%, #fff2c4 48%, #e0a22a 72%, #fff0b8 100%)',
    field: 'radial-gradient(ellipse 70% 120% at 50% 50%, rgba(255,240,190,.35), transparent 75%), linear-gradient(180deg, rgba(200,140,30,.62) 0%, rgba(110,60,8,.78) 60%, rgba(190,130,30,.7) 100%)',
    line: 'rgba(255,236,180,.75)',
    ink: { color: '#fffaf0', shadow: 'drop-shadow(0 0 1px #fff) drop-shadow(0 0 4px #ffe39a) drop-shadow(0 0 9px rgba(255,160,20,.7))' },
    sigil: '#fff2c4',
    sigilGlow: 'drop-shadow(0 0 3px #ffc94a)',
    glow: 'drop-shadow(0 0 8px rgba(255,200,80,.6)) drop-shadow(0 0 18px rgba(255,160,30,.3))',
    ember: '#ffe08a',
    core: '#5a3406',
    blur: true,
  },
};

/** story plan WP1: each colour's foil (the frame), its ink for the sigil, and its glow — gold / blue / green / pink / white */
const TONE_FOIL: Record<SpellTone, string> = {
  gold: 'linear-gradient(135deg, #fff6d6 0%, #e9c46f 30%, #fff0c0 52%, #a8742a 76%, #f6dc93 100%)',
  blue: 'linear-gradient(135deg, #e6f1ff 0%, #7fb2ff 30%, #d6e8ff 52%, #3d6fd0 76%, #b8d4ff 100%)',
  green: 'linear-gradient(135deg, #eafff1 0%, #7fe0a6 30%, #d6f8e3 52%, #2f9e66 76%, #b6efcc 100%)',
  pink: 'linear-gradient(135deg, #fff0f7 0%, #ff9ccc 30%, #ffe0ef 52%, #d4508e 76%, #ffc4e0 100%)',
  white: 'linear-gradient(135deg, #ffffff 0%, #dfe6f5 30%, #ffffff 52%, #a9b4cc 76%, #f2f5fb 100%)',
};
const TONE_INK: Record<SpellTone, string> = { gold: '#fff0c0', blue: '#d6e8ff', green: '#d6f8e3', pink: '#ffe0ef', white: '#ffffff' };
const TONE_GLOW: Record<SpellTone, string> = { gold: '#ffc94a', blue: '#6aa6ff', green: '#5fd896', pink: '#ff86c0', white: '#dfe6ff' };

/** a tiny sigil per kind of word (12×12, stroked in the look's foil) */
const SIGIL: Partial<Record<SpellGroup, ReactNode>> & { default: ReactNode } = {
  default: <path d="M6 1.2 7.2 4.8 10.8 6 7.2 7.2 6 10.8 4.8 7.2 1.2 6 4.8 4.8Z" />,
  theme: <path d="M6 1.2 7.2 4.8 10.8 6 7.2 7.2 6 10.8 4.8 7.2 1.2 6 4.8 4.8Z" />,
  genre: <path d="M4.6 9.2a1.5 1.3 0 1 1-1.5-1.3h1.5V2.4l5-1v6.3a1.5 1.3 0 1 1-1.5-1.3h1.5" />,
  mood: <path d="M8.6 2.2A4.2 4.2 0 1 0 9.8 8.6 3.4 3.4 0 0 1 8.6 2.2Z" />,
  tempo: <path d="M4 10.6h4L6.9 2H5.1ZM6 8.4l2.6-4.6" />,
  instrument: <path d="M3.2 1.8c-1 2.6-1 5.2 0 8.4h5.6c1-3.2 1-5.8 0-8.4M4.8 3v6.4M6 3v6.4M7.2 3v6.4" />,
  voice: <path d="M1.5 6h1.4M4 3.6v4.8M6 1.8v8.4M8 3.6v4.8M9.6 6h1" />,
  style: <path d="M9.8 1.6 5 6.4M5 6.4c-1.4-.2-2.6 1-2.4 2.4l-.9 1.6 1.6-.8c1.4.2 2.6-1 2.4-2.4" />,
  color: <path d="M6 1.4C4 4 2.8 5.6 2.8 7.2a3.2 3.2 0 0 0 6.4 0C9.2 5.6 8 4 6 1.4Z" />,
  light: <path d="M6 3.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8M6 .8v1.4M6 9.8v1.4M.8 6h1.4M9.8 6h1.4M2.3 2.3l1 1M8.7 8.7l1 1M2.3 9.7l1-1M8.7 3.3l1-1" />,
  composition: <path d="M1.6 1.6h8.8v8.8H1.6ZM4.5 1.6v8.8M7.5 1.6v8.8M1.6 4.5h8.8M1.6 7.5h8.8" />,
  camera: <path d="M6 1.4a4.6 4.6 0 1 0 0 9.2 4.6 4.6 0 0 0 0-9.2M6 1.4 7.6 6M10.4 4.6 5.6 6.4M8.6 10 6 6M2 8.6 6.4 6.4M2.4 2.8 6 6" />,
  wear: <path d="M6 1.6 9.4 6 6 10.4 2.6 6ZM2.6 6h6.8M6 1.6v8.8" />,
  world: <path d="M6 1.2a4.8 4.8 0 1 0 0 9.6 4.8 4.8 0 0 0 0-9.6M1.2 6h9.6M6 1.2c-2 2.6-2 7 0 9.6M6 1.2c2 2.6 2 7 0 9.6" />,
  hero: <path d="M1.6 8.6 2.4 3.6l2.2 2.2L6 2.4l1.4 3.4 2.2-2.2.8 5ZM1.6 10h8.8" />,
  length: <path d="M2.8 1.4h6.4M2.8 10.6h6.4M3.4 1.4c0 3 5.2 3.2 5.2 4.6s-5.2 1.6-5.2 4.6M8.6 1.4c0 3-5.2 3.2-5.2 4.6s5.2 1.6 5.2 4.6" />,
  event: <path d="M6.8 1.2 2.8 6.6h3l-.8 4.2 4-5.4h-3Z" />,
  rule: <path d="M2.6 1.6h6.8v8.8H2.6ZM4.2 4h3.6M4.2 6h3.6M4.2 8h2.2" />,
  goal: <path d="M6 1.4a4.6 4.6 0 1 0 0 9.2 4.6 4.6 0 0 0 0-9.2M6 3.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4M6 5.6v.8" />,
  level: <path d="M2 10V7.6M5 10V5M8 10V2.4M2 10h8" />,
  purpose: <path d="M1.6 6h8.2M7 3.2 9.8 6 7 8.8" />,
  source: <path d="M5 7 7 5M4.2 5.4 2.9 6.7a1.8 1.8 0 0 0 2.5 2.5L6.6 8M7.8 6.6l1.3-1.3a1.8 1.8 0 0 0-2.5-2.5L5.4 4" />,
  scenes: <path d="M1.6 2.6h8.8v6.8H1.6ZM1.6 4.4h8.8M1.6 7.6h8.8M3.4 2.6v1.8M6 2.6v1.8M8.6 2.6v1.8M3.4 7.6v1.8M6 7.6v1.8M8.6 7.6v1.8" />,
  transition: <path d="M1.6 4.2h7.6M7.4 2.4l1.8 1.8-1.8 1.8M10.4 7.8H2.8M4.6 6 2.8 7.8l1.8 1.8" />,
  caption: <path d="M2 2.4h8M6 2.4v7.4M4.2 9.8h3.6" />,
};

/** E: the turning magic circle as the game charm's sigil */
function MiniCircle() {
  return (
    <g style={{ transformOrigin: '6px 6px', animation: 'cs-spin 14s linear infinite' }}>
      <circle cx="6" cy="6" r="4.9" />
      <circle cx="6" cy="6" r="3.6" strokeWidth=".6" />
      <path d="M6 2.4 9.1 7.8H2.9ZM6 9.6 2.9 4.2h6.2Z" strokeWidth=".7" />
    </g>
  );
}

export const CHARM_CSS = `
@property --cb{syntax:'<percentage>';inherits:true;initial-value:0%}
@keyframes cs-deal{0%{opacity:0;transform:perspective(500px) rotateY(88deg) rotate(-10deg) scale(.82)}55%{opacity:1;transform:perspective(500px) rotateY(-14deg) rotate(2deg) scale(1.05)}80%{transform:perspective(500px) rotateY(5deg) rotate(calc(var(--tilt) - 1deg)) scale(.99)}100%{opacity:1;transform:perspective(500px) rotateY(0) rotate(var(--tilt)) scale(1)}}
@keyframes cs-sheen{0%,62%{background-position:160% 0}86%,100%{background-position:-60% 0}}
@keyframes cs-breathe{0%,100%{opacity:.55}50%{opacity:1}}
@keyframes cs-spin{to{transform:rotate(360deg)}}
@keyframes cs-burn{0%{--cb:0%}100%{--cb:118%}}
@keyframes cs-away{0%,70%{opacity:1;transform:rotate(var(--tilt))}100%{opacity:0;transform:translateY(-6px) rotate(var(--tilt))}}
@keyframes cs-mote{0%{opacity:0;transform:translate(0,0) scale(.6)}20%{opacity:1}100%{opacity:0;transform:translate(var(--mx),-26px) scale(.2)}}
@keyframes cs-gone{0%,96%{max-width:240px}100%{max-width:0;margin:0;padding:0}}
@keyframes cs-x{from{opacity:0;transform:scale(.4)}to{opacity:1;transform:scale(1)}}
@media (prefers-reduced-motion: reduce){[data-charm] *, [data-charm]{animation-duration:.01ms!important;animation-iteration-count:1!important}}
`;

/** a talisman ribbon: the two ends cut in (a swallowtail notch), the corners eased */
const ribbon = (n: number) => `polygon(0 0,100% 0,calc(100% - ${n}px) 50%,100% 100%,0 100%,${n}px 50%)`;
/** faceted corners (a plate cut at its four corners) */
const facet = (c: number) => `polygon(${c}px 0,calc(100% - ${c}px) 0,100% ${c}px,100% calc(100% - ${c}px),calc(100% - ${c}px) 100%,${c}px 100%,0 calc(100% - ${c}px),0 ${c}px)`;
/** the burn eats from the right edge toward the left */
const burnMask: CSSProperties = {
  WebkitMaskImage: 'linear-gradient(270deg, transparent var(--cb), #000 calc(var(--cb) + 9%))',
  maskImage: 'linear-gradient(270deg, transparent var(--cb), #000 calc(var(--cb) + 9%))',
};

const seedOf = (s: string) => [...s].reduce((x, c) => (x * 31 + c.charCodeAt(0)) >>> 0, 7);

export type CharmMode = 'drop' | 'fall' | 'still';

/**
 * client 2026-12-09 (v2): a size per word — the words that say WHAT it is (theme, genre, subject, purpose…) larger, the
 * details (light, camera, tempo…) smaller; `mini` when the spell is long and the details must make room
 */
export type CharmSize = 'key' | 'detail' | 'mini';
const KEY_GROUPS: ReadonlySet<SpellGroup> = new Set(['theme', 'genre', 'hero', 'world', 'purpose', 'goal', 'source', 'event']);
export const charmTier = (g: SpellGroup): Exclude<CharmSize, 'mini'> => (KEY_GROUPS.has(g) ? 'key' : 'detail');
/** each tier's measures: the plate's height, the word's size, the sigil ring, the paddings */
export const TIER: Record<CharmSize, { h: number; font: number; ring: number; icon: number; pl: number; pr: number; gap: number; notch: number }> = {
  key: { h: 36, font: 17, ring: 20, icon: 13, pl: 12, pr: 17, gap: 8, notch: 7.5 },
  detail: { h: 29, font: 13.5, ring: 16, icon: 10.5, pl: 10, pr: 14, gap: 6, notch: 6.2 },
  mini: { h: 25, font: 12, ring: 14, icon: 9, pl: 9, pr: 12, gap: 5, notch: 5.4 },
};

/** the × medallion at the top-right (a 30 px touch area around a 17 px coin) */
function RemoveX({ skin, ja, onRemove, delay }: { skin: Skin; ja: string; onRemove: () => void; delay: number }) {
  return (
    <button
      type="button"
      aria-label={`${ja}を外す`}
      data-charm-x={ja}
      onClick={(e) => {
        e.stopPropagation();
        onRemove();
      }}
      className="pointer-events-auto absolute z-[3] grid h-[30px] w-[30px] place-items-center"
      style={{ top: -10, right: -9, animation: `cs-x .35s cubic-bezier(.3,1.6,.5,1) ${delay}ms both` }}
    >
      <span className="grid h-[15px] w-[15px] place-items-center rounded-full p-[1px]" style={{ background: skin.foil, boxShadow: '0 1px 3px rgba(0,0,0,.7)' }}>
        <span className="grid h-full w-full place-items-center rounded-full" style={{ background: skin.core }}>
          <svg viewBox="0 0 10 10" className="h-[6px] w-[6px]" fill="none" stroke={skin.sigil} strokeWidth="1.5" strokeLinecap="round" aria-hidden>
            <path d="M2.2 2.2 7.8 7.8M7.8 2.2 2.2 7.8" />
          </svg>
        </span>
      </span>
    </button>
  );
}

/** the burn's rising motes */
function Motes({ color, delay, n = 5 }: { color: string; delay: number; n?: number }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <span
          key={i}
          aria-hidden
          className="pointer-events-none absolute block h-[3px] w-[3px] rounded-full"
          style={{ right: `${8 + i * 17}%`, top: `${30 + ((i * 37) % 40)}%`, background: color, boxShadow: `0 0 6px 1px ${color}`, ['--mx' as string]: `${((i % 3) - 1) * 7}px`, animation: `cs-mote .9s ease-out ${delay + i * 110}ms both` }}
        />
      ))}
    </>
  );
}

/**
 * one charm. `tilt` the steady hang, `onRemove` shows the × (absent: no ×), `mode` drop (dealt in) / fall (burns away) /
 * still (no entrance)
 */
export function SpellCharm({ look, tag, mode, delay, tilt, gold, onRemove, size, kind, subject }: { look: TalismanLook; tag: SpellTag; mode: CharmMode; delay: number; tilt: number; gold?: boolean; onRemove?: () => void; /** v2: the word's tier (default from its group) */ size?: CharmSize; /** story plan WP1: the spell's kind (a song's free words are green) */ kind?: string; /** the words that are the subject ({name}, {food}): gold */ subject?: readonly string[] }) {
  const sz = TIER[size ?? charmTier(tag.group)];
  if (look === 'reifu') return <PaperCharm tag={tag} mode={mode} delay={delay} tilt={tilt} onRemove={onRemove} sz={sz} />;
  // story plan WP1 (M-R441〜445): the frame and the sigil take the word's colour; decision A — the secret spell is no longer
  // gold (gold is the subject's colour now) but the look's own skin with a glowing outline round the card
  const tone = spellToneOf(tag, kind, subject);
  const base = CHARM_SKIN[look];
  const skin: Skin = { ...base, foil: TONE_FOIL[tone], sigil: TONE_INK[tone], sigilGlow: `drop-shadow(0 0 3px ${TONE_GLOW[tone]})`, glow: gold ? `drop-shadow(0 0 2px #fffbe8) drop-shadow(0 0 7px rgba(255,236,170,.85)) drop-shadow(0 0 16px rgba(170,210,255,.55))` : base.glow };
  const seed = seedOf(tag.ja);
  const t = (tilt * 0.35).toFixed(1);
  const anim =
    mode === 'drop'
      ? `cs-deal .85s cubic-bezier(.22,.9,.3,1) ${delay}ms both`
      : mode === 'fall'
        ? `cs-away 1.05s ease-in ${delay}ms forwards, cs-burn .95s cubic-bezier(.45,.1,.6,.9) ${delay}ms forwards, cs-gone ${1050 + delay}ms linear forwards`
        : undefined;
  const sigil = look === 'jufu' ? <MiniCircle /> : (SIGIL[tag.group] ?? SIGIL.default);
  return (
    <span className="relative inline-block px-[3px] py-[5px]" style={{ ['--tilt' as string]: `${t}deg`, transform: `rotate(${t}deg)`, animation: anim, filter: skin.glow }} data-charm={look} data-fuda={mode} data-tone={tone} data-secret={gold ? '' : undefined} aria-label={tag.ja}>
      <span className="relative block" style={mode === 'fall' ? burnMask : undefined}>
        {/* the foil frame: a ribbon with notched ends */}
        <span className="relative block p-[1.2px]" style={{ clipPath: ribbon(sz.notch + 0.6), background: skin.foil }}>
          {/* the frame's own sheen */}
          <span aria-hidden className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(115deg, transparent 38%, rgba(255,255,255,.9) 50%, transparent 62%)', backgroundSize: '260% 100%', mixBlendMode: 'overlay', animation: `cs-sheen ${6.5 + (seed % 5) * 0.6}s ease-in-out ${delay + 500 + (seed % 7) * 220}ms infinite` }} />
          <span
            className="relative flex items-center"
            style={{ height: sz.h - 2.4, gap: sz.gap, paddingLeft: sz.pl, paddingRight: sz.pr, clipPath: ribbon(sz.notch), background: skin.field, ...(skin.blur ? { backdropFilter: 'blur(2px)', WebkitBackdropFilter: 'blur(2px)' } : {}) }}
          >
            {/* two engraved rules along the top and the bottom, dotted between the ends */}
            <span aria-hidden className="pointer-events-none absolute left-[9px] right-[9px] top-[3px] block h-[2.4px]" style={{ borderTop: `.7px solid ${skin.line}`, borderBottom: `.5px dotted ${skin.line}` }} />
            <span aria-hidden className="pointer-events-none absolute bottom-[3px] left-[9px] right-[9px] block h-[2.4px]" style={{ borderBottom: `.7px solid ${skin.line}`, borderTop: `.5px dotted ${skin.line}` }} />
            {/* the inner light, breathing */}
            <span aria-hidden className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(ellipse 60% 90% at 50% 50%, ${skin.line.replace(/[\d.]+\)$/, '0.16)')}, transparent 75%)`, animation: `cs-breathe ${3.4 + (seed % 5) * 0.4}s ease-in-out ${(seed % 7) * -400}ms infinite` }} />
            {/* the sigil in a small foil ring */}
            <span className="relative grid shrink-0 place-items-center rounded-full" style={{ width: sz.ring, height: sz.ring, boxShadow: `inset 0 0 0 .8px ${skin.line}, 0 0 6px ${skin.line.replace(/[\d.]+\)$/, '0.25)')}` }}>
              <svg viewBox="0 0 12 12" style={{ width: sz.icon, height: sz.icon, filter: skin.sigilGlow }} fill="none" stroke={skin.sigil} strokeWidth="1.05" strokeLinecap="round" strokeLinejoin="round" aria-hidden data-charm-sigil={tag.group}>
                {sigil}
              </svg>
            </span>
            <span
              className="relative whitespace-nowrap pt-[1px] leading-none tracking-[.08em]"
              style={{
                fontSize: sz.font,
                fontFamily: face(look),
                fontWeight: look === 'jufu' ? 700 : 400,
                ...(skin.ink.image ? { backgroundImage: skin.ink.image, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', WebkitTextFillColor: 'transparent' } : { color: skin.ink.color }),
                filter: skin.ink.shadow,
              }}
            >
              {tag.ja}
            </span>
          </span>
        </span>
      </span>
      {mode === 'fall' && <Motes color={skin.ember} delay={delay} />}
      {onRemove && mode !== 'fall' && <RemoveX skin={skin} ja={tag.ja} onRemove={onRemove} delay={mode === 'drop' ? delay + 650 : 0} />}
    </span>
  );
}

/**
 * A 霊符 (books), v2: the paper talisman laid flat (client 2026-12-09: every spell horizontal — translations do not read
 * downwards): a gold-foil frame, the 月 seal and 勅令 small at the head (left, clear of the ×), the word in red ink
 */
function PaperCharm({ tag, mode, delay, tilt, onRemove, sz }: { tag: SpellTag; mode: CharmMode; delay: number; tilt: number; onRemove?: () => void; sz: (typeof TIER)[CharmSize] }) {
  const skin = CHARM_SKIN.reifu;
  const seed = seedOf(tag.ja);
  const t = (tilt * 0.35).toFixed(1);
  const anim =
    mode === 'drop'
      ? `cs-deal .9s cubic-bezier(.22,.9,.3,1) ${delay}ms both`
      : mode === 'fall'
        ? `cs-away 1.1s ease-in ${delay}ms forwards, cs-burn 1s cubic-bezier(.45,.1,.6,.9) ${delay}ms forwards, cs-gone ${1100 + delay}ms linear forwards`
        : undefined;
  return (
    <span className="relative inline-block px-[3px] py-[5px]" style={{ ['--tilt' as string]: `${t}deg`, transform: `rotate(${t}deg)`, animation: anim, filter: skin.glow }} data-charm="reifu" data-fuda={mode} aria-label={tag.ja}>
      <span className="relative block" style={mode === 'fall' ? burnMask : undefined}>
        <span className="relative block p-[1.3px]" style={{ clipPath: facet(4), background: skin.foil }}>
          <span aria-hidden className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(115deg, transparent 38%, rgba(255,255,255,.9) 50%, transparent 62%)', backgroundSize: '260% 100%', mixBlendMode: 'overlay', animation: `cs-sheen ${7 + (seed % 5) * 0.5}s ease-in-out ${delay + 600}ms infinite` }} />
          <span className="relative flex items-center" style={{ height: sz.h - 2.6, gap: sz.gap - 1, paddingLeft: sz.pl - 2, paddingRight: sz.pl - 2, clipPath: facet(3), background: skin.field }}>
            <span aria-hidden className="pointer-events-none absolute inset-[2.4px]" style={{ clipPath: facet(2), boxShadow: `inset 0 0 0 .8px ${skin.line}` }} />
            <span className="relative grid shrink-0 place-items-center leading-none text-[#fbe6a4]" style={{ width: sz.ring * 0.72, height: sz.ring * 0.72, fontSize: sz.ring * 0.46, background: '#c21d10', rotate: `${(seed % 7) - 3}deg`, fontFamily: face('reifu'), opacity: 0.92 }}>
              月
            </span>
            {/* a long spell's small papers keep only the seal (room for the words) */}
            {sz !== TIER.mini && (
              <span className="relative block whitespace-nowrap leading-none" style={{ fontSize: Math.max(7, sz.font * 0.46), fontFamily: face('reifu'), color: skin.ink.color, opacity: 0.85 }}>
                勅令
              </span>
            )}
            <span aria-hidden className="relative block w-[1.4px] self-stretch" style={{ margin: '5px 0', background: skin.ink.color, opacity: 0.6 }} />
            <span className="relative whitespace-nowrap pt-[1px] leading-none tracking-[.06em]" style={{ fontSize: sz.font, fontFamily: face('reifu'), color: skin.ink.color, filter: skin.ink.shadow }}>
              {tag.ja}
            </span>

          </span>
        </span>
      </span>
      {mode === 'fall' && <Motes color={skin.ember} delay={delay} n={4} />}
      {onRemove && mode !== 'fall' && <RemoveX skin={skin} ja={tag.ja} onRemove={onRemove} delay={mode === 'drop' ? delay + 650 : 0} />}
    </span>
  );
}

/** each charm's size (layout), from its word: measured at 390 with the paddings above */
export function charmSize(look: TalismanLook, ja: string, size: CharmSize = 'detail'): { w: number; h: number } {
  const n = [...ja].length;
  const z = TIER[size];
  // a wide letter (kanji/kana) is about 1.08 em with the tracking; Latin letters (a translation) about .62 em
  const em = [...ja].reduce((a, c) => a + (/[\u3000-\u9fff\uff00-\uffef]/.test(c) ? 1.08 : 0.62), 0) || n;
  if (look === 'reifu') return { w: Math.round(z.pl * 2 + z.font * em + (size === 'mini' ? 0 : z.font * 0.46 * 2.1 + z.gap) + z.ring * 0.72 + z.gap * 2 + 12), h: z.h + 10 };
  return { w: Math.round(z.pl + z.pr + z.ring + z.gap + z.font * em + 9), h: z.h + 10 };
}
