import { z } from 'zod';
import type { HomePlanet } from './planetHomeConfig';

/**
 * M-R352 (client 2026-11-29): every work made in the Moon workshop is sent with a scope — 〔〇〇に飛ばす〕 planet (everyone),
 * 〔ダチに飛ばす〕 dachi (dachi only), 〔マイ〇〇に飛ばす〕 mine (the maker only). Whatever the scope, the work sits in the
 * maker's own place (マイ〇〇) and counts for progress, stamps and unlocks. Who sees it:
 *  - the owner: everything
 *  - a dachi: planet + dachi
 *  - anyone else: planet only (and only planet works are on a planet's home for strangers, oshi'd and ranked by them)
 * Blocked people see nothing of each other (the queries keep their own block rule on top of this one).
 * The owner can change a work's scope later from their profile (PUT /planet-works/:kind/:id/scope).
 */
export const WORK_SCOPES = ['planet', 'dachi', 'mine'] as const;
export type WorkScope = (typeof WORK_SCOPES)[number];
export const DEFAULT_WORK_SCOPE: WorkScope = 'planet';
export const WorkScopeBody = z.object({ scope: z.enum(WORK_SCOPES) });
/** an optional scope on a send (POST …/fly, …/publish): missing = planet, as before */
export const SendScopeField = { scope: z.enum(WORK_SCOPES).optional() };
/** the body of a send that takes nothing else */
export const SendScopeBody = z.object(SendScopeField).optional().transform((b) => b ?? {});

/** how the viewer stands to the maker */
export type ScopeViewer = 'owner' | 'dachi' | 'other' | 'blocked';

/** may this viewer see a work of this scope? */
export function scopeVisible(scope: WorkScope | string | null | undefined, viewer: ScopeViewer): boolean {
  const s = (WORK_SCOPES as readonly string[]).includes(scope ?? '') ? (scope as WorkScope) : DEFAULT_WORK_SCOPE;
  if (viewer === 'owner') return true;
  if (viewer === 'blocked') return false;
  if (viewer === 'dachi') return s !== 'mine';
  return s === 'planet';
}

/** the scopes a viewer may see (for an SQL IN list) */
export function scopesFor(viewer: ScopeViewer): WorkScope[] {
  return WORK_SCOPES.filter((s) => scopeVisible(s, viewer));
}

/** the own place on each planet (M-R352 「自分の場所の名前」) */
export const OWN_PLACE_NAME: Record<HomePlanet, string> = {
  saturn: 'マイレコード',
  jupiter: 'マイアトリエ',
  mercury: 'マイアイランド',
  mars: 'マイシアター',
  venus: 'マイラジオ局',
  pluto: 'マイ図書館',
  neptune: 'マイゲームセンター',
  uranus: 'マイショップ',
};

export const PLANET_NAME_JA: Record<HomePlanet, string> = {
  saturn: '土星',
  jupiter: '木星',
  mercury: '水星',
  mars: '火星',
  venus: '金星',
  pluto: '冥王星',
  neptune: '海王星',
  uranus: '天王星',
};

/** the three send buttons' words, in order planet / dachi / mine */
export function sendScopeLabels(planet: HomePlanet): Record<WorkScope, string> {
  return { planet: `${PLANET_NAME_JA[planet]}に飛ばす`, dachi: 'ダチに飛ばす', mine: `${OWN_PLACE_NAME[planet]}に飛ばす` };
}

/** a scope chip's words on the profile */
export const SCOPE_CHIP: Record<WorkScope, string> = { planet: 'みんな', dachi: 'ダチ', mine: '自分だけ' };

/**
 * The story's send-scope flags (M-R352), one per day's planet, and the flags they retire: an answer saved under the old
 * flag is read through `sendScopeOf` (fly / send / sail → planet; skip / keep → mine, as it never left Bluena).
 */
export const SEND_SCOPE_FLAGS: Record<HomePlanet, { key: string; day: number; old?: string }> = {
  saturn: { key: 'f_send_scope_d04', day: 3, old: 'f_d04_fly' },
  jupiter: { key: 'f_send_scope_d05', day: 4, old: 'f_d05_sent_jacket' },
  mercury: { key: 'f_send_scope_d06', day: 5, old: 'f_d06_sent_song' },
  mars: { key: 'f_send_scope_d07', day: 6, old: 'f_d07_sent_mv' },
  venus: { key: 'f_send_scope_d07v', day: 7, old: 'f_d07v_show' },
  pluto: { key: 'f_send_scope_pluto', day: 8, old: 'f_m_pluto_publish' },
  neptune: { key: 'f_send_scope_neptune', day: 9, old: 'f_m_neptune_publish' },
  uranus: { key: 'f_send_scope_uranus', day: 10 },
};

/**
 * the day's send scope from the story's answers (`answers`: today's, by bare key; `story`: earlier days' as "d3.key" or
 * bare) — null when nothing was sent (not yet, or nobook / nogame)
 */
export function sendScopeOf(planet: HomePlanet, answers: Record<string, string | undefined> = {}, story: Record<string, string | undefined> = {}): WorkScope | null {
  const f = SEND_SCOPE_FLAGS[planet];
  const read = (k: string) => answers[k] ?? story[`d${f.day}.${k}`] ?? story[k];
  const now = read(f.key);
  if (now && (WORK_SCOPES as readonly string[]).includes(now)) return now as WorkScope;
  if (now) return null;
  const old = f.old ? read(f.old) : undefined;
  if (old === 'fly' || old === 'send' || old === 'sail') return 'planet';
  if (old === 'skip' || old === 'keep') return 'mine';
  // day 10 before M-R352: displayed → planet, enough → mine
  if (planet === 'uranus') {
    const g = read('f_m_uranus_goods');
    if (g === 'displayed') return 'planet';
    if (g === 'enough') return 'mine';
  }
  return null;
}
