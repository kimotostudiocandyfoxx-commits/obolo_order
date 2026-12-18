/**
 * Showtime's URL switches (lab). Pure: parse a search string.
 *   ?showtime=off      no sofa, no Showtime (the meadow as before)
 *   ?start=showtime    start seated (skips the meadow tap)
 *   ?showfast=1        short posts (1.2 s) and bumpers (0.8 s) for testing
 *   ?showms=4500       the post length (ms, 2000..15000; default 5000)
 *   ?showfx=petals|butterfly|brush   fix the entrance (default: the three in turn)
 *   ?showbgm=1         the placeholder music (default off; respects mute)
 *   ?showbreak=1       the gentle break reminder after 60 min (?showbreakmin=N to test)
 *   ?showdachi=0       no ダチ posts (the fall-through bumper); ?showempty=1 nothing at all (the empty state)
 *   ?showseen=reset    forget what was seen
 *   ?sofaglb=/path.glb a sofa model to use instead of the procedural placeholder
 */
export type ShowFx = 'petals' | 'butterfly' | 'brush';
export const SHOW_FX: readonly ShowFx[] = ['petals', 'butterfly', 'brush'];
export const SHOW_FX_NAME: Record<ShowFx, string> = { petals: '花びらにのって', butterfly: 'ちょうちょが運ぶ', brush: '筆でえがく' };

export type ShowFlags = {
  enabled: boolean;
  start: boolean;
  itemMs: number;
  bumperMs: number;
  fx: ShowFx | null;
  bgm: boolean;
  breakMin: number | null;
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
  const bm = Number(q.get('showbreakmin'));
  const glb = q.get('sofaglb');
  return {
    enabled: q.get('showtime') !== 'off',
    start: q.get('start') === 'showtime',
    itemMs: fast ? 1200 : Number.isFinite(ms) && ms >= 2000 && ms <= 15000 ? ms : 5000,
    bumperMs: fast ? 800 : 2200,
    fx: fx && (SHOW_FX as readonly string[]).includes(fx) ? fx : null,
    bgm: q.get('showbgm') === '1',
    breakMin: q.get('showbreak') === '1' ? (Number.isFinite(bm) && bm > 0 ? bm : 60) : null,
    noDachi: q.get('showdachi') === '0',
    empty: q.get('showempty') === '1',
    resetSeen: q.get('showseen') === 'reset',
    // a same-site path only (no other hosts)
    sofaGlb: glb && /^\/[\w\-./]+\.glb$/.test(glb) && !glb.includes('..') ? glb : null,
  };
}

/** the entrance of the n-th post: the fixed one, or the three in turn */
export const fxOf = (n: number, fixed: ShowFx | null): ShowFx => fixed ?? SHOW_FX[((n % 3) + 3) % 3];
