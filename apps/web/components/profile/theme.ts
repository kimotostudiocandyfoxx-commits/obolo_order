import { createContext } from 'react';
import { MEMBER_COLORS, type MemberColorId } from '@/lib/planet/memberColor';

/** the two visual directions compared for the owner (2026-12-22): night = the Moon's own sky (recommended), paper = a daytime scrapbook page */
export type Look = 'night' | 'paper';
export type Tokens = { bg: string; ink: string; sub: string; plate: string; plateLine: string; plateInk: string; ring: string; ringLine: string; dotOn: string; dotOff: string; ground: string; deco: 'moon' | 'paper' };
export const TOKENS: Record<Look, Tokens> = {
  night: { bg: 'linear-gradient(180deg,#0b0a24 0%,#14123a 60%,#1c1b4a 100%)', ink: '#fff6de', sub: '#cdc6ee', plate: '#fff6de', plateLine: '#1d1633', plateInk: '#1d1633', ring: '#ffd67a', ringLine: '#1d1633', dotOn: '#fff6de', dotOff: '#8b86b8', ground: 'rgba(8,6,24,.45)', deco: 'moon' },
  paper: { bg: 'linear-gradient(180deg,#f8edd2 0%,#f3e3bd 100%)', ink: '#1d1633', sub: '#6a6190', plate: '#fffaf0', plateLine: '#1d1633', plateInk: '#1d1633', ring: '#ffb35c', ringLine: '#1d1633', dotOn: '#1d1633', dotOff: '#b9ad8c', ground: 'rgba(60,40,10,.18)', deco: 'paper' },
};
export const FONT = "'Zen Maru Gothic','M PLUS Rounded 1c','Hiragino Maru Gothic ProN','Hiragino Sans',sans-serif";

/** the planet whose disc carries each member colour (the second cue next to the colour; MEMBER-COLOR.md §14, planet-discs.md) */
export const PLANET_OF: Record<MemberColorId, { id: string; ja: string }> = {
  sakura: { id: 'mars', ja: 'マーズ' }, coral: { id: 'venus', ja: 'ビーナス' }, tamago: { id: 'saturn', ja: 'サターン' }, wakaba: { id: 'jupiter', ja: 'ジュピター' },
  mint: { id: 'mercury', ja: 'マーキュリー' }, sky: { id: 'uranus', ja: 'ウラヌス' }, fuji: { id: 'pluto', ja: 'プルート' }, ruri: { id: 'neptune', ja: 'ネプチューン' },
};
export const discUrl = (c: MemberColorId, px: 64 | 128 | 256 = 128) => `/ui/planets/wc/${PLANET_OF[c].id}-${px}.webp`;
export const colourJa = (c: MemberColorId) => MEMBER_COLORS[c].nameJa;
/** the stand-in body of the preview until the member's own figure exists (a fictional chibi; the robe is the same on all of them) */
export const STAND_IN_FIGURE = 'e05';
/** the stand-in chibi of THIS member (lib/profile/look.ts standInFor: the paired pool chibi the plaza, the chat and the lists draw); the lab / demo default is STAND_IN_FIGURE */
export const StandInCtx = createContext<string>(STAND_IN_FIGURE);
