/**
 * HOW the chat's text appears (owner, real iPad: "a bit faster, and the SOFT way it appears"). Pure numbers and names: the TypeLine component turns these into
 * CSS (transform / opacity only, one animation per character, a mask wipe per line for brush-sweep; no blur, no glow, flat). Five styles to choose from at
 * /lab/moon-chat-reveal; the default is `soft-fade`. Speed is a multiplier on the whole reveal (1 = ふつう, 1.6 = はやい (default), 2.5 = とてもはやい).
 * Measured before (R135): 140 ms between characters (cap) and a line took 0.45 s + 0.16 s per character; the gap between lines was 0.15 s.
 */
export type RevealStyle = 'soft-fade' | 'soft-wave' | 'word-bloom' | 'ink-wash' | 'brush-sweep';
export const REVEAL_STYLES: readonly RevealStyle[] = ['soft-fade', 'soft-wave', 'word-bloom', 'ink-wash', 'brush-sweep'];
export const DEFAULT_REVEAL: RevealStyle = 'soft-fade';
export const parseRevealStyle = (v: string | null | undefined): RevealStyle | null => (REVEAL_STYLES as readonly string[]).includes(v ?? '') ? (v as RevealStyle) : null;

export const STYLE_INFO: Record<RevealStyle, { label: string; blurb: string }> = {
  'soft-fade': { label: 'ふんわり', blurb: 'ひと文字ずつ、すっと うかびあがる（すこし上へ）' },
  'soft-wave': { label: 'なみ', blurb: '文字がなみのように ゆるやかに のぼって おちつく' },
  'word-bloom': { label: 'ことば', blurb: 'ことばの かたまりごとに、ひとつずつ ふわっと' },
  'ink-wash': { label: 'すみ', blurb: 'すみが かわくように、すこし こい色から いつもの色へ' },
  'brush-sweep': { label: 'ふで', blurb: 'ふでで なでるように、左から右へ やわらかく あらわれる' },
};

/** speed: 1 = ふつう, 1.6 = はやい (default), 2.5 = とてもはやい; the URL / setting accepts 0.7..2.5 */
export const SPEED_MIN = 0.7;
export const SPEED_MAX = 2.5;
export const SPEED_DEFAULT = 1.6;
export const SPEED_PRESETS = [{ id: 'normal', label: 'ふつう', speed: 1 }, { id: 'fast', label: 'はやい', speed: 1.6 }, { id: 'faster', label: 'とてもはやい', speed: 2.5 }] as const;
export const clampSpeed = (v: number): number => Math.min(SPEED_MAX, Math.max(SPEED_MIN, v));
export const parseSpeed = (v: string | null | undefined): number | null => { if (v == null || v === '') return null; const n = Number(v); return Number.isFinite(n) && n > 0 ? clampSpeed(n) : null; };

/** seconds between one character's start and the next at speed 1 (at 1.6: 35 ms; at 2.5: 22 ms) */
export const STAGGER_BASE_S = 0.056;
export const staggerOf = (speed: number): number => STAGGER_BASE_S / clampSpeed(speed);
/** the longest an entrance may take (seconds, at the style's nominal speed); characters animating at the same time are capped through it */
const NOMINAL_DUR: Record<RevealStyle, number> = { 'soft-fade': 0.22, 'soft-wave': 0.5, 'word-bloom': 0.3, 'ink-wash': 0.34, 'brush-sweep': 0.2 };
export const MAX_CONCURRENT = 16;
/** one unit's entrance length: its nominal length, shortened so that no more than MAX_CONCURRENT characters move at once */
export const unitDuration = (style: RevealStyle, speed: number): number => Math.max(0.12, Math.min(NOMINAL_DUR[style], MAX_CONCURRENT * staggerOf(speed)));

/** how long a line of `n` characters takes to finish appearing: the last character starts at (n-1) staggers and then takes one entrance (also what the line queue waits for) */
export const lineSeconds = (n: number, style: RevealStyle = DEFAULT_REVEAL, speed = SPEED_DEFAULT): number => Math.max(0, n - 1) * staggerOf(speed) + unitDuration(style, speed);

export type RevealTiming = { delays: number[]; dur: number; total: number };
/**
 * The start time of each character of a line (seconds after the line starts), the entrance length, and the total. `groups` = the phrase groups (character
 * indexes per phrase): word-bloom starts a whole phrase at the time its first character would have started; brush-sweep has no per-character delays (the line's
 * mask wipe takes `total`); the others start characters one stagger apart (the wave a little slower, the ink a touch quicker).
 */
export function revealTiming(n: number, style: RevealStyle = DEFAULT_REVEAL, speed = SPEED_DEFAULT, groups?: readonly (readonly number[])[]): RevealTiming {
  const st = staggerOf(speed);
  const dur = unitDuration(style, speed);
  let delays: number[];
  if (style === 'brush-sweep') delays = Array.from({ length: n }, () => 0);
  else if (style === 'word-bloom' && groups && groups.length) {
    delays = new Array<number>(n).fill(0);
    for (const g of groups) { const t0 = (g[0] ?? 0) * st; for (const i of g) delays[i] = t0; }
  } else {
    const k = style === 'soft-wave' ? 1.15 : style === 'ink-wash' ? 0.9 : 1;
    delays = Array.from({ length: n }, (_, i) => i * st * k);
  }
  const total = style === 'brush-sweep' ? lineSeconds(n, style, speed) : Math.max(0, ...delays) + dur;
  return { delays, dur, total };
}
/** the line wipe length for brush-sweep (same as the line's reveal time) */
export const sweepSeconds = (n: number, speed = SPEED_DEFAULT): number => lineSeconds(n, 'brush-sweep', speed);

/** the soft edge mask for brush-sweep: a 300%-wide gradient slid across the line (position 100% = hidden, 0% = shown) */
export const SWEEP_MASK = 'linear-gradient(90deg,#000 44%,rgba(0,0,0,0) 56%)';
export const SWEEP_SIZE = '300% 100%';

export const STYLE_KEY = 'obolo.moonchat.reveal';
export const SPEED_KEY = 'obolo.moonchat.revealspeed';
/** the viewer's saved style / speed (localStorage may throw or be empty) */
export const readStyle = (): RevealStyle | null => { try { return parseRevealStyle(localStorage.getItem(STYLE_KEY)); } catch { return null; } };
export const saveStyle = (s: RevealStyle): void => { try { localStorage.setItem(STYLE_KEY, s); } catch { /* not saved */ } };
export const readSpeed = (): number | null => { try { return parseSpeed(localStorage.getItem(SPEED_KEY)); } catch { return null; } };
export const saveSpeed = (v: number): void => { try { localStorage.setItem(SPEED_KEY, String(v)); } catch { /* not saved */ } };
