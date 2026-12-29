import { z } from 'zod';

/**
 * Saturn's 8 genre words (design/spec/moon-core/SATURN-GENRES.md). A voice carries the poster's genre (`works.genre`, chosen when posting);
 * 推し on Saturn = the listener's followed genres (`saturn_oshi_genres`, at most 8). The ids are STABLE (stored in the database): the words
 * and colours are display data and may change without a migration. The ORDER is fixed on purpose (it is the 推しレコード slot order and the
 * post-time chip order): it is never sorted by popularity, and no count of any kind is ever attached to a genre.
 */
export const SATURN_GENRE_IDS = ['food', 'pet', 'vent', 'retire', 'fan', 'game', 'murmur', 'voiceplay'] as const;
export type SaturnGenreId = (typeof SATURN_GENRE_IDS)[number];
export const SaturnGenreIdSchema = z.enum(SATURN_GENRE_IDS);

export interface SaturnGenre {
  id: SaturnGenreId;
  /** the Japanese word shown to people (also PLANETS.saturn.oshiWords on the web) */
  label: string;
  /** the pastel of the record label / genre record, `#RRGGBB` */
  hex: string;
  /** the tint of the voice orb's glass (the pastel mixed 20% toward white), `#RRGGBB` */
  tint: string;
  /** a one-line meaning for the picker */
  note: string;
}

export const SATURN_GENRES: readonly SaturnGenre[] = [
  { id: 'food', label: 'たべもの', hex: '#FFD6A8', tint: '#FFDEB9', note: 'ごはん・おやつ・お店' },
  { id: 'pet', label: 'ペット', hex: '#FFE9A6', tint: '#FFEDB8', note: '鳴き声・ひとこと・おうちの子' },
  { id: 'vent', label: 'ぐち', hex: '#CFC8E8', tint: '#D9D3ED', note: 'ゆるくはきだす場所（人を傷つけない）' },
  { id: 'retire', label: 'リタイア', hex: '#CFE3C8', tint: '#D9E9D3', note: '定年後・のんびり暮らし・働き方' },
  { id: 'fan', label: '推し活', hex: '#F9C6D6', tint: '#FAD1DE', note: 'ライブ・グッズ・好きを語る' },
  { id: 'game', label: 'ゲーム', hex: '#BFDDF5', tint: '#CCE4F7', note: '実況・感想・ボイチャ気分' },
  { id: 'murmur', label: 'ひとりごと', hex: '#F6EBD2', tint: '#F8EFDB', note: '今日あったこと・ふと思ったこと' },
  { id: 'voiceplay', label: '声あそび', hex: '#C4EBDD', tint: '#D0EFE4', note: '朗読・ASMR・モノマネ・アフレコ' },
];

/** the display words in the fixed order (= PLANETS.saturn.oshiWords on the web) */
export const SATURN_GENRE_WORDS: readonly string[] = SATURN_GENRES.map((g) => g.label);
/** a voice posted without a pick gets this one, so posting never blocks (SATURN-GENRES §1) */
export const DEFAULT_VOICE_GENRE: SaturnGenreId = 'murmur';
/** the voices of this genre are kept out of the strangers' 'recent' slot by default (SATURN-GENRES §4) */
export const STRANGER_HIDDEN_GENRES: readonly SaturnGenreId[] = ['vent'];
/** a member follows at most this many genres as 推し (the 8 推しレコード) */
export const SATURN_OSHI_MAX = 8;

export const isSaturnGenreId = (s: unknown): s is SaturnGenreId => typeof s === 'string' && (SATURN_GENRE_IDS as readonly string[]).includes(s);
export const saturnGenreOf = (id: string): SaturnGenre | undefined => SATURN_GENRES.find((g) => g.id === id);
