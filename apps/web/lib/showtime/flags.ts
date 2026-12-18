/**
 * Showtime's URL switches (lab). Pure: parse a search string.
 *   ?showtime=off      no sofa, no Showtime (the meadow as before)
 *   ?start=showtime    start seated (skips the meadow tap)
 *   ?showfast=1        short posts (1.2 s) and bumpers (0.8 s) for testing
 *   ?showms=4500       the post length (ms, 2000..15000; default 5000)
 *   ?showfx=left|right|below   fix the winged frame's arrival path (default: the three in turn)
 *   ?showbgm=1         the placeholder music (default off; respects mute)
 *   (no break reminder, by client decision: Showtime may run for hours on a big screen like interior decor)
 *   ?showdachi=0       no ダチ posts (the fall-through bumper); ?showempty=1 nothing at all (the empty state)
 *   ?showseen=reset    forget what was seen
 *   ?sofaglb=/path.glb a sofa model to use instead of the procedural placeholder
 */
/** the winged round frame's arrival path (it glides in from the left, the right, or rises from below) */
export type ShowFx = 'left' | 'right' | 'below';
export const SHOW_FX: readonly ShowFx[] = ['left', 'right', 'below'];

export type ShowFlags = {
  enabled: boolean;
  start: boolean;
  itemMs: number;
  bumperMs: number;
  fx: ShowFx | null;
  bgm: boolean;
  noDachi: boolean;
  empty: boolean;
  resetSeen: boolean;
  sofaGlb: string | null;
};

export function showFlags(search: string): ShowFlags {
  const q = new URLSearchParams(search);
  const fast = q.get('showfast') === '1';
  const ms = Number(q.get('showms'));
  const fx = q.get('showfx') as ShowFx | null;
  const glb = q.get('sofaglb');
  return {
    enabled: q.get('showtime') !== 'off',
    start: q.get('start') === 'showtime',
    itemMs: fast ? 1200 : Number.isFinite(ms) && ms >= 2000 && ms <= 15000 ? ms : 5000,
    bumperMs: fast ? 800 : 2200,
    fx: fx && (SHOW_FX as readonly string[]).includes(fx) ? fx : null,
    bgm: q.get('showbgm') === '1',
    noDachi: q.get('showdachi') === '0',
    empty: q.get('showempty') === '1',
    resetSeen: q.get('showseen') === 'reset',
    // a same-site path only (no other hosts)
    sofaGlb: glb && /^\/[\w\-./]+\.glb$/.test(glb) && !glb.includes('..') ? glb : null,
  };
}

/** the entrance of the n-th post: the fixed one, or the three in turn */
export const fxOf = (n: number, fixed: ShowFx | null): ShowFx => fixed ?? SHOW_FX[((n % 3) + 3) % 3];
