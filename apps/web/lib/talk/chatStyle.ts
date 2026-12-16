import { newestHere } from '@/lib/cosmosAfter';
/**
 * client 2026-12-13 — the chat's 演出 style, chosen per user (「チャットの演出」) and shown PER SENDER: everyone sees each
 * speaker in the style that speaker chose (mixed styles in one room; the backdrop, words, sound and cut-in follow the one
 * speaking, with a film cut between styles):
 *  - 'brush'   筆         — client 2026-12-13: the brush world's chat (a brush font for the big lines, ink effects, the
 *                           brush-touch backgrounds); free, the default where it is on (BRUSH_CHAT below)
 *  - 'anime'   アニメ     — the chat as it is now (the manga-ish anime chat: cut-in bands, word FX, gag faces); free, default
 *  - 'divine'  神々しい   — painterly majestic poses, big framed words, melody talk sound, RPG cut-in
 *  - 'manga'   バトル漫画 — the same in a bold battle-manga touch (thick inks, screentone, speed lines, SFX)
 * 神々しい / バトル漫画 are bought like sticker sets (MakeKind chatStyleDivine / chatStyleManga, the one price rule): the
 * purchase paints the buyer's three poses; after a new look 〔ポーズを描きなおす〕 costs the paintings only. Viewers never
 * pay and never start a painting. The choice lives on the server (GET/PUT /me/chat-style); this device keeps a copy
 * (localStorage) so the chat can show the viewer's own style at once. Settings lists them in CHAT_STYLES' order with a
 * preview in sample poses (synthetic people, nothing painted). The story cast's poses are made in advance.
 */
export type ChatStyle = 'live' | 'brush' | 'divine' | 'manga' | 'anime';
/**
 * client 2026-12-13: 筆 → 神々しい → バトル漫画 → アニメ (アニメ the 4th choice) when 筆 is on; without it, as before.
 * client 2026-12-14: ライブ (the new version's chat, design/spec/chat-v2.md) first where it is on.
 */
export const CHAT_STYLES_ALL: readonly ChatStyle[] = ['brush', 'divine', 'manga', 'anime'];
export const CHAT_STYLES_LIVE: readonly ChatStyle[] = ['live', 'brush', 'divine', 'manga', 'anime'];
export const CHAT_STYLES: readonly ChatStyle[] = ['anime', 'divine', 'manga'];
export const CHAT_STYLE_LABEL: Record<ChatStyle, string> = { live: 'ライブ', brush: '筆', divine: '神々しい', manga: 'バトル漫画', anime: 'アニメ' };
export const CHAT_STYLE_NOTE: Record<ChatStyle, string> = {
  live: 'あなたの姿が、表情もポーズも生きて動く。筆のことばに、見せ場の決めポーズ',
  brush: 'この世界の筆のタッチで、ことばが墨のように咲く',
  divine: 'ふつうの会話も、神話の名場面みたいに',
  manga: '太い線と集中線で、ぜんぶが決戦',
  anime: 'いままでのチャット',
};
/** the free styles (no poses painted, nothing charged) */
export const isFreeChatStyle = (s: ChatStyle): s is 'live' | 'brush' | 'anime' => s === 'live' || s === 'brush' || s === 'anime';
/** the fallback before anything is known (production stays アニメ until the client approves 筆) */
export const CHAT_STYLE_DEFAULT: ChatStyle = 'anime';
/** this browser's tester switch 〔筆のチャット〕 (lib/talk/chatStyle) */
export const BRUSH_CHAT_KEY = 'obolo.brushChat';
/** is 筆 on here: the tester switch, or the account is 〔コスモス後〕 (lib/cosmosAfter) */
export function brushChatOn(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem(BRUSH_CHAT_KEY) === '1' || newestHere();
  } catch {
    return false;
  }
}
export function setBrushChat(on: boolean) {
  try {
    if (on) localStorage.setItem(BRUSH_CHAT_KEY, '1');
    else localStorage.removeItem(BRUSH_CHAT_KEY);
    globalThis.dispatchEvent?.(new CustomEvent(CHAT_STYLE_CHANGED, { detail: null }));
  } catch {
    /* storage unavailable */
  }
}
/** client 2026-12-14: this browser's tester switch 〔ライブのチャット〕 */
export const LIVE_CHAT_KEY = 'obolo.liveChat';
/** is ライブ on here: the tester switch, or the account is 〔コスモス後〕 (the newest everywhere) */
export function liveChatOn(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem(LIVE_CHAT_KEY) === '1' || newestHere();
  } catch {
    return false;
  }
}
export function setLiveChat(on: boolean) {
  try {
    if (on) localStorage.setItem(LIVE_CHAT_KEY, '1');
    else localStorage.removeItem(LIVE_CHAT_KEY);
    globalThis.dispatchEvent?.(new CustomEvent(CHAT_STYLE_CHANGED, { detail: null }));
  } catch {
    /* storage unavailable */
  }
}
/** the styles offered here, in order */
export const chatStylesHere = (): readonly ChatStyle[] => (liveChatOn() ? CHAT_STYLES_LIVE : brushChatOn() ? CHAT_STYLES_ALL : CHAT_STYLES);
/** the default here (ライブ when it is on, else 筆 when it is on, else アニメ) */
export const chatStyleDefaultHere = (): ChatStyle => (liveChatOn() ? 'live' : brushChatOn() ? 'brush' : 'anime');
export const CHAT_STYLE_KEY = 'obolo.chatStyle';
export const CHAT_STYLE_CHANGED = 'obolo:chat-style';

export function parseChatStyle(v: unknown): ChatStyle {
  return typeof v === 'string' && (CHAT_STYLES_LIVE as readonly string[]).includes(v) ? (v as ChatStyle) : chatStyleDefaultHere();
}

export function readChatStyle(): ChatStyle {
  try {
    return parseChatStyle(globalThis.localStorage?.getItem(CHAT_STYLE_KEY));
  } catch {
    return chatStyleDefaultHere();
  }
}

export function saveChatStyle(s: ChatStyle) {
  try {
    globalThis.localStorage?.setItem(CHAT_STYLE_KEY, s);
  } catch {
    /* private mode: the choice lasts this visit only */
  }
  try {
    globalThis.dispatchEvent?.(new CustomEvent(CHAT_STYLE_CHANGED, { detail: s }));
  } catch {
    /* no window (tests) */
  }
}

/** the preview's sample poses (synthetic people p1–p8, design/style-ac/chatposes-v3): nothing painted, nothing charged */
export const SAMPLE_PEOPLE: readonly string[] = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'];
export const samplePoseUrl = (s: ChatStyle, p: string, level: 1 | 2 | 3) => (isFreeChatStyle(s) ? null : `/talk/style/sample/${s}/${p}-l${level}.webp`);

/** the pose levels a style paints for a member (anime uses the chat's existing stand / gag art: none) */
export const STYLE_LEVELS: Record<ChatStyle, readonly (1 | 2 | 3)[]> = { divine: [1, 2, 3], manga: [1, 2, 3], anime: [], brush: [], live: [] };
/** yen to paint one pose — divine on Sunburst, manga on Seedream 5.0 Flash (the lab's measured runs) */
export const POSE_YEN: Record<ChatStyle, number> = { divine: 3.7, manga: 3.1, anime: 0, brush: 0, live: 0 };
/** what a member's poses cost in a style, painted once on demand the first time a chat needs them */
export const memberStyleYen = (s: ChatStyle) => Math.round(STYLE_LEVELS[s].length * POSE_YEN[s] * 10) / 10;

/** the story cast in chats (kimorin / mikie / misako): their poses are made in advance, kept in the app */
export const CAST_POSES: readonly string[] = ['kimorin', 'mikie', 'misako'];
export const castPoseUrl = (s: ChatStyle, cast: string, level: 1 | 2 | 3) => (isFreeChatStyle(s) || !CAST_POSES.includes(cast) ? null : `/talk/style/${s}/${cast}-l${level}.webp`);

/** the mood plates of the new styles (the lab's A / B pair, design/style-ac/chatstyle) — the chat's six moods */
export const STYLE_MOODS: readonly string[] = ['celebrate', 'storm', 'love', 'surprise', 'magic', 'laugh'];
export const styleMoodPlate = (kind: string, b: boolean) => (STYLE_MOODS.includes(kind) ? `/talk/style/mood/bg-${kind}${b ? '-b' : ''}.webp` : null);

/**
 * the pose a line strikes (1 everyday, 2 a big reaction, 3 the special move): the chat's own escalation — a peak line
 * with a stinger or a slammed letter is the special move, a peak or an exclaimed / lively line is the big reaction
 */
const LIVELY_MOODS = ['joy', 'laugh', 'surprise', 'celebrate', 'praise', 'shock', 'magic', 'angry', 'moved'];
export function lineLevel(text: string, cut: { peak?: boolean; stinger?: boolean; letter?: unknown; mood?: string } | null | undefined): 1 | 2 | 3 {
  if (cut?.peak && (cut.stinger || cut.letter)) return 3;
  if (cut?.peak || /[!！]/.test(text) || (cut?.mood && LIVELY_MOODS.includes(cut.mood))) return 2;
  return 1;
}

/** where a member's pose for a style is kept (the media key the on-demand painter will write) */
export const stylePoseKey = (s: ChatStyle, member: string, level: 1 | 2 | 3) => (isFreeChatStyle(s) ? null : `chat-pose/${s}/${member}/l${level}.webp`);

/** a colour (#rgb / #rrggbb / hsl(...)) to its hue, for the styled words and cut-ins */
export const hueOfColour = (c: string | undefined | null): number => {
  if (!c) return 260;
  const m = /^hsla?\(\s*([\d.]+)/.exec(c);
  if (m) return Number(m[1]);
  let hex = c.replace('#', '');
  if (hex.length === 3) hex = [...hex].map((x) => x + x).join('');
  if (!/^[0-9a-f]{6}/i.test(hex)) return 260;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const mx = Math.max(r, g, b);
  const d = mx - Math.min(r, g, b);
  if (!d) return 260;
  const hh = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return Math.round((hh * 60 + 360) % 360);
};
