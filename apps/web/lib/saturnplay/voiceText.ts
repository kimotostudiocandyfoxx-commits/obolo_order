// Every voice shows its TEXT with it (owner 2026-12-29). The work's own caption / text when it has one; else a calm placeholder from the genre (never empty, never a spinner).
import { genreOf } from './config';
import type { Orb } from './types';
const PLACEHOLDER: Record<string, string> = { food: 'おいしいものの おはなし', pet: 'うちの子の こえ', vent: 'ゆるく はきだしています', retire: 'のんびり くらしの ひとこと', fan: '好きなものの おはなし', game: 'ゲームの おはなし', murmur: 'きょうの ひとりごと', voiceplay: 'こえで あそんでいます' };
export const voiceText = (o: Pick<Orb, 'text' | 'genre'>): string => { const t = (o.text ?? '').trim(); if (t) return t.length > 90 ? t.slice(0, 89) + '…' : t; return PLACEHOLDER[o.genre] ?? genreOf(o.genre)?.label ?? 'こえ'; };
