/**
 * The story flags of becoming Obolo Order early (M-R199 / M-R202), from the answers SYS-S002 saved — from the settings
 * (`sys.*`; M-R274: the end of day 3 no longer offers it, `d3.*` is still read for those who chose it there before). Day 8 branches on them: f_join_early = 'true' when paid before day 8 (the
 * short おかえり, no decision, no payment), f_ej_heard = 'true' when the explanation was heard (said only once).
 * (f_kimorin_back is gone: since M-R416 KIMORIN no longer walks out of SYS-S002.)
 * M-R433 (story a1c383a6): SYS-S002 itself went — nobody joins early any more. The flags are still read for members who
 * joined early before (their days 6–10 keep their branches).
 */
export function joinFlags(story: Record<string, string> | null | undefined): Record<string, string> {
  const s = story ?? {};
  const paid = s['d3.f_join_early_now'] === 'early' || s['sys.f_join_early_now'] === 'early';
  const heard = s['d3.f_ej_heard_now'] === 'true' || s['sys.f_ej_heard_now'] === 'true';
  return { ...(paid ? { f_join_early: 'true' } : {}), ...(heard ? { f_ej_heard: 'true' } : {}) };
}
