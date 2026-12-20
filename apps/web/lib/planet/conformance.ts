import { THEMES } from '@/components/frame/themes';
import { ISLAND_BY_ID, islandsOf } from '@/lib/sky/islands';
import { buildIslandScene } from '@/lib/sky/island';
import { sameWorkMismatches } from '@/lib/sky/islandWorks';
import { itemsFromPosts } from '@/lib/showtime/source';
import { currentPlanet, setCurrentPlanet } from './current';
import { SALE_PRICE } from '@/lib/work/sale';
import { mockPlazaProvider } from './plazas';
import { MEMBER_COLOR_IDS } from './memberColor';
import { mockRoom, plazaOwnerKey } from '@/lib/interior/mock';
import { ringsView } from '@/lib/interior/rings';
import { myTreeStage, stageOf } from '@/lib/meadow/treeGrowth';
import { FRIEND_KITS, GROWTH_THRESHOLDS, PLANETS, PLANET_IDS, type PlanetConfig, type PlanetId } from './planets';

/**
 * Planet conformance (design/spec/planet-conformance.md): the checks every planet passes the same way, so a lesson learnt on Jupiter or
 * Mercury is never forgotten on the next planet. This file holds the PURE checks over the planet data (lib/planet/planets.ts, the frame
 * themes, the island pools): `conformance.test.ts` runs them for every planet, `scripts/planet-check.mjs` prints them as a table next to the
 * scene / perf checks. A planet still on Jupiter's borrowed world (world.placeholder) is 'not built': its strict items are reported, not
 * failed. Each check names the rule / owner ruling that created it.
 */
export type CheckStatus = 'pass' | 'fail' | 'warn' | 'not built';
export type CheckResult = { id: string; area: string; title: string; rule: string; status: CheckStatus; detail?: string };
type Check = {
  id: string;
  area: string;
  title: string;
  rule: string;
  /** strict: only meaningful once the planet has its own world (placeholder planets report 'not built') */
  builtOnly?: boolean;
  /** soft: a failure is a 'warn' (owner review), never a test failure */
  soft?: boolean;
  /** soft for these planets only: a part of the planet that a later slice builds (Venus: Showtime / rooms after the plaza); a failure is a 'warn' */
  softFor?: (p: PlanetConfig) => boolean;
  run: (p: PlanetConfig) => true | string;
};

export const isBuilt = (p: PlanetConfig) => !p.world.placeholder;
/** kinds whose works play in time (a sample on the tap card; the full work only where works are enjoyed), R-PLAY-12 */
const TIMED = new Set(['voice', 'song', 'radio', 'video']);
const EMOJI = /\p{Extended_Pictographic}/u;
const AI_WORD = /(^|[^A-Za-z])AI([^A-Za-z]|$)/;
const lum = (hex: string) => {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** warm and light enough to read as cream (R-LOOK-09: the cream name plate, shared by every planet) */
const isCream = (hex: string) => {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return lum(hex) > 0.82 && r >= b;
};
const strings = (p: PlanetConfig) => [p.nameJa, p.nameEn, p.kindJa, p.magic, p.home.name, p.home.oshiName, ...(p.oshiWords ?? []), THEMES[p.theme]?.label ?? ''];

export const CHECKS: Check[] = [
  // ---- config completeness (planet = data + player, R-BASE-01 / R-PLANET-01)
  { id: 'cfg.names', area: 'config', title: 'names: 惑星名, 中身, 魔法, マイ○○ / 推し○○', rule: 'DECISIONS §1 (12/19 table), R-BASE-06', run: (p) => (p.nameJa && p.nameEn && p.kindJa && p.magic.endsWith('魔法') && p.home.name.startsWith('マイ') && p.home.oshiName.startsWith('推し') ? true : 'a name is missing or not in the マイ○○ / 推し○○ form') },
  { id: 'cfg.counts', area: 'config', title: 'template counts 88 / 8 / 88 / 88 h, growth thresholds', rule: 'R-PLANET-02, R-DATA-05/06/11/12; growth 12/19', run: (p) => (p.caps.display === 88 && p.caps.oshi === 8 && p.caps.perOshi === 88 && p.caps.freshHours === 88 && p.growth.stages === 8 && p.growth.thresholds.join() === GROWTH_THRESHOLDS.join() ? true : 'a count differs from the template') },
  { id: 'cfg.theme', area: 'config', title: 'its own frame theme exists', rule: 'R-LOOK-08 (material per planet)', run: (p) => (THEMES[p.theme] ? true : `no theme '${p.theme}' (falls back to Jupiter's)`) },
  { id: 'cfg.rider', area: 'config', title: 'rider: its own Bati / member form + a friend kit', rule: 'R-PLANET-01 (forms are per planet), planet-characters.md', run: (p) => (p.rider.form === p.id && (FRIEND_KITS as readonly string[]).includes(p.rider.friendKit) ? true : 'the hero form is not the planet\'s own, or an unknown friend kit') },
  { id: 'cfg.friendkit', area: 'config', title: 'its own simplified friend kit (not the borrowed winged one)', rule: 'planet-characters.md §2 (12/19)', builtOnly: true, run: (p) => (p.id === 'jupiter' || p.rider.friendKit !== 'winged' ? true : 'friends still ride Jupiter\'s winged kit') },
  { id: 'cfg.words', area: 'config', title: '8 unique oshi words, one list (sails / rooms / seat Showtime)', rule: 'Mercury audit #1 (12/19), R-BASE-06', builtOnly: true, run: (p) => {
    if (p.id === 'jupiter') return true; // Jupiter's words are its 8 categories
    const w = p.oshiWords ?? [];
    return w.length === 8 && new Set(w).size === 8 ? true : `oshiWords has ${w.length} (unique ${new Set(w).size})`;
  } },
  { id: 'cfg.wordlen', area: 'config', title: 'oshi words short enough for a sail / uchiwa (<= 6 characters)', rule: 'fan words one line (iPad feedback 12/18)', soft: true, run: (p) => {
    const long = (p.oshiWords ?? []).filter((w) => [...w].length > 6);
    return long.length ? `long: ${long.join(', ')}` : true;
  } },
  { id: 'cfg.sample', area: 'config', title: 'timed works: tap sample 3 s, for-sale teaser 5 s, Showtime chorus ~15 s, full only in rooms / Moon', rule: 'DECISIONS §3a (12/19), R-PLAY-03 / R-PLAY-12', builtOnly: true, run: (p) => {
    if (!TIMED.has(p.kind)) return true;
    const s = p.sample;
    return s && s.tapSec === 3 && s.saleSec === 5 && s.showSec === 15 && s.fullIn.length > 0 && !(s.fullIn as readonly string[]).includes('showtime') ? true : 'no sample config (3 s / 5 s / Showtime 15 s, full only in rooms / Moon) for a timed kind';
  } },
  { id: 'cfg.look', area: 'config', title: 'world look: its own ground, wake, style (not borrowed)', rule: 'R-PLANET-01, R-PLANET-03', builtOnly: true, run: (p) => (p.id === 'jupiter' || (p.world.groundTexDir && !p.world.groundTexDir.includes('trip-jupiter')) ? true : 'still Jupiter\'s ground tiles') },
  { id: 'cfg.disc', area: 'config', title: 'its sky disc is its own, or another planet as painted (the warp target), never Jupiter tinted', rule: 'Mercury audit #8 (12/19)', builtOnly: true, soft: true, run: (p) => (p.id === 'jupiter' || (p.world.skyDisc.planet !== p.id && !p.world.discTint) ? true : 'the sky disc is Jupiter\'s painter with a tint') },
  { id: 'cfg.showtime', area: 'config', title: 'Showtime background and seat match the world', rule: 'R-PLAY-11, Mercury audit #3 (12/19)', builtOnly: true, softFor: (p) => p.world.style === 'dome', run: (p) => (p.id === 'jupiter' || p.world.style === 'meadow' || p.world.style === undefined || p.showtime?.background === p.world.style ? true : `world '${p.world.style}' but Showtime background '${p.showtime?.background ?? 'meadow'}'`) },
  { id: 'cfg.explore', area: 'config', title: 'exploration: hidden gate, or its own explore scene with its own islands', rule: 'Mercury audit #6, sea-explore.md (12/19)', run: (p) => {
    if (p.world.explore === false) return true;
    if (p.id === 'jupiter') return true;
    const sky = p.world.sky;
    if (!sky) return isBuilt(p) ? 'the gate leads into Jupiter\'s sky' : true;
    const bad = sky.islands.filter((id) => !ISLAND_BY_ID.has(id));
    return bad.length ? `unknown island ids: ${bad.join(', ')}` : sky.islands.length >= 3 ? true : 'fewer than 3 island kinds';
  } },
  { id: 'cfg.skyisl', area: 'config', title: 'explore islands are its own (no other planet\'s categories)', rule: 'sea-explore.md §1 (12/19)', run: (p) => {
    const sky = p.world.sky;
    if (!sky) return true;
    const others = PLANET_IDS.filter((o) => o !== p.id).flatMap((o) => PLANETS[o].world.sky?.islands ?? (o === 'jupiter' ? ['ramen', 'kpop', 'game', 'cat'] : []));
    const shared = sky.islands.filter((i) => others.includes(i));
    return shared.length ? `shares ${shared.join(', ')}` : true;
  } },
  { id: 'sky.samework', area: 'frame', title: 'sky islands: idle frame = tap card = Showtime (same art, same round / 8 shape, same price)', rule: 'owner 12/19 (Mercury sea trip: head art and card differed)', run: (p) => {
    const sky = p.world.sky ?? (p.id === 'jupiter' ? { islands: ['ramen', 'kpop', 'game', 'cat'] } : null);
    if (!sky) return true;
    const was = currentPlanet().id;
    setCurrentPlanet(p.id);
    try {
      const now = Date.UTC(2026, 11, 19, 12);
      const r = sameWorkMismatches(islandsOf(sky.islands), (id) => {
        const sc = buildIslandScene(ISLAND_BY_ID.get(id)!, { now });
        return { posts: sc.posts, srcs: sc.srcs, friends: sc.st.friends, showItems: (ids) => itemsFromPosts(ids.map((i) => sc.posts.get(i)!).filter(Boolean)) };
      });
      if (!r.figures) return 'no figures sampled';
      return r.bad.length ? `${r.bad.length} mismatches: ${r.bad.slice(0, 3).join('; ')}` : true;
    } finally {
      setCurrentPlanet(was);
    }
  } },
  { id: 'cfg.planetColor', area: 'config', title: 'its own planet colour, one of the 8 member colours, no two planets the same', rule: 'owner 12/19 (member colour = planet colour mapping)', run: (p) => {
    if (!MEMBER_COLOR_IDS.includes(p.planetColor)) return `planetColor ${p.planetColor} is not a member colour`;
    const same = PLANET_IDS.filter((id) => id !== p.id && PLANETS[id].planetColor === p.planetColor);
    return same.length ? `shares ${p.planetColor} with ${same.join(', ')}` : true;
  } },
  { id: 'growth.match', area: 'config', title: "a plaza's My-○○ size = the works inside it (own and visited: plaza data = room = stage)", rule: 'owner 12/19 (a visited tree did not match its works)', run: (p) => {
    const was = currentPlanet().id;
    setCurrentPlanet(p.id);
    try {
      const now = Date.UTC(2026, 11, 19, 12);
      const users = [...mockPlazaProvider.list(p.id), ...['u:ナギ', 'who:2', 'x1', 'x2', 'x3'].map((id) => mockPlazaProvider.get(id, p.id)!)];
      const bad: string[] = [];
      for (const u of users) {
        const inside = ringsView(mockRoom(plazaOwnerKey(u.userId, u.worksCount), now), p.id, now).total;
        const shown = myTreeStage({ search: '', planet: p.id, visiting: true, worksInside: () => inside });
        if (inside !== Math.min(88, u.worksCount)) bad.push(`${u.userId}: plaza ${u.worksCount} vs room ${inside}`);
        if (shown !== stageOf(u.worksCount, p.id)) bad.push(`${u.userId}: stage ${shown} vs ${stageOf(u.worksCount, p.id)}`);
      }
      return bad.length ? bad.slice(0, 3).join('; ') : true;
    } finally {
      setCurrentPlanet(was);
    }
  } },
  { id: 'cfg.consumed', area: 'config', title: 'when its works are enjoyed (tap / later) is in the config', rule: 'DECISIONS §3 "Enjoy now or later" (12/19), R-PLAY-12', run: (p) => {
    if (!p.consumedAt) return 'consumedAt is not encoded';
    const want = p.kind === 'art' || p.kind === 'voice' ? 'tap' : 'later';
    return p.consumedAt === want ? true : `consumedAt is ${p.consumedAt}, the owner's table says ${want}`;
  } },
  // ---- frame (winged frame kit)
  { id: 'frame.unique', area: 'frame', title: 'frame shape not shared with another planet', rule: 'R-PLANET-05 (12/19), R-OPEN-07', soft: true, run: (p) => {
    const k = THEMES[p.theme]?.ring.kind;
    const same = PLANET_IDS.filter((o) => o !== p.id && THEMES[PLANETS[o].theme]?.ring.kind === k);
    return same.length ? `same ring kind '${k}' as ${same.join(', ')}` : true;
  } },
  { id: 'frame.plate', area: 'frame', title: 'cream round name plate (shape and colour shared)', rule: 'R-LOOK-09, Mercury audit #10 (12/19)', soft: true, run: (p) => {
    const t = THEMES[p.theme];
    return !t ? 'no theme' : isCream(t.plate.bg[0]) && isCream(t.plate.bg[1]) ? true : `plate ${t.plate.bg.join(' -> ')} is not cream`;
  } },
  { id: 'frame.noblack', area: 'frame', title: 'no true black in the ring', rule: 'R-LOOK-01 (gouache, umber ink), Mercury audit #10', soft: true, run: (p) => {
    const t = THEMES[p.theme];
    const dark = t ? [...t.ring.palette, t.ring.edge].filter((c) => lum(c) < 0.03) : [];
    return dark.length ? `near-black: ${dark.join(', ')}` : true;
  } },
  { id: 'frame.sale8', area: 'frame', title: 'for sale = flat 8 yen, one source', rule: 'R-DATA-14 (12/19)', run: () => (SALE_PRICE === 8 ? true : `SALE_PRICE is ${SALE_PRICE}`) },
  // ---- words on screen
  { id: 'ui.noemoji', area: 'look', title: 'no emoji, no "AI" word in the planet\'s names and words', rule: 'R-LOOK-03', run: (p) => {
    const bad = strings(p).filter((s) => EMOJI.test(s) || AI_WORD.test(s));
    return bad.length ? `found in: ${bad.join(', ')}` : true;
  } },
];

/** every check for one planet */
export function checkPlanet(id: PlanetId): CheckResult[] {
  const p = PLANETS[id];
  const built = isBuilt(p);
  return CHECKS.map((c) => {
    const base = { id: c.id, area: c.area, title: c.title, rule: c.rule };
    if (c.builtOnly && !built) return { ...base, status: 'not built' as const };
    const r = c.run(p);
    if (r === true) return { ...base, status: 'pass' as const };
    return { ...base, status: c.soft || c.softFor?.(p) || !built ? ('warn' as const) : ('fail' as const), detail: r };
  });
}
