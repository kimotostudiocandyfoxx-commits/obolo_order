import type { ProfileAnimalId } from '../defaultProfile';
import type { HumanContour } from './spec';

/** the DERIVED web catalog (apps/web/public/profile-human/catalog.json, made by scripts/profile/hparts-web-assets.mjs from design/concepts/moon/human-parts) */
export type PartMeta = { slot: 'hair' | 'beard' | 'cover' | 'mark'; ja: string; en: string; earSit?: string; hidesHair?: false; mark?: { kind: 'lighten' | 'darken'; k: number; tint: { L?: number; C?: number; h?: number; toL?: number; k?: number; addC?: number; dh?: number } } };
export type Anchor = { lensL: { cx: number; cy: number }; lensR: { cx: number; cy: number }; r: number; blush: { cx: number; cy: number; r: number }[]; swirl: boolean };
export type ContourMeta = { ja: string; dir: string; /** the bigger the head, the bigger the ears (1 = the animals' own size) */ earScale?: number; head: { c: [number, number]; r: [number, number] }; glasses: { o: [number, number]; s: [number, number]; /** optional patterns A..E (tooling): own sprite and offset on the same base */ patterns?: Record<string, { file: string; o: [number, number]; s: [number, number] }> }; anchor: Anchor; parts: Record<string, { o: [number, number]; s: [number, number] }> };
export type EarPartMeta = { adj: number[]; k: number; side: 'L' | 'R'; mode: 'behind' | 'mid' | 'front'; uv: [number, number]; axis: number; rootPx: [number, number]; size: [number, number]; file: string };
export type EarFitEntry = Partial<Record<'rot' | 'scale' | 'dx' | 'dy' | 'sink' | 'trim' | 'trimRamp', number>> & { /** the table may move a part to another z layer (sheep flaps in front of a wide head) */ mode?: 'behind' | 'mid' | 'front' };
export type EarFitTable = Record<string, Record<string, Record<string, EarFitEntry>>>;
export type HumanCatalog = {
  v: 1; canvas: [number, number];
  lists: { hair: string[]; beard: string[]; cover: string[]; mark: string[] };
  parts: Record<string, PartMeta>;
  contours: Record<HumanContour, ContourMeta>;
  /** ear fit tables by head key: `puffy` (shared) and `puffy-<contour>` (a head with its own table wins) */
  ears: { meta: Record<ProfileAnimalId, { head: number[]; scale?: number; parts: EarPartMeta[] }>; fit: Record<string, EarFitTable> };
};
