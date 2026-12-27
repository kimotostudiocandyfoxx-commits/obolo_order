'use client';

import { useDefaultFigureUrl } from './defaultFigureClient';
import { parseDpToken } from './defaultFigure';
import { useHumanFigureUrl } from './human/client';
import { isHpToken, parseHpToken } from './human/spec';

/** a composed figure token: `dp:` (default animal, Phase D) or `hp:` (human maker). Both travel through the existing `figureUrl` slots and are drawn once composed. */
export const isFigureToken = (u: string | null | undefined): boolean => !!parseDpToken(u) || !!parseHpToken(u);
export const isHumanToken = (u: string | null | undefined): boolean => isHpToken(u) && !!parseHpToken(u);
/** the url to draw for a figure url: the composed picture of a token once it is ready (null until then), any other url as is */
export function useFigureTokenUrl(url: string | null | undefined, o: { preview?: boolean } = {}): string | null {
  const isDp = !!parseDpToken(url), isHp = !!parseHpToken(url);
  const dp = useDefaultFigureUrl(isDp ? url : null, o);
  const hp = useHumanFigureUrl(isHp ? url : null, o);
  return isDp ? dp : isHp ? hp : url ?? null;
}
