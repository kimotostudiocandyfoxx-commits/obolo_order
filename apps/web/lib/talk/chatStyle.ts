/**
 * client 2026-12-13 — the chat's 演出 style, chosen per user (「チャットの演出」):
 *  - 'divine'  神々しい   — the AC painterly personas in JoJo-stand-level majestic poses, melody talk sound, RPG cut-in
 *  - 'manga'   バトル漫画 — the same personas in a bold battle-manga touch (thick inks, screentone, speed lines, SFX)
 *  - 'anime'   アニメ     — the chat as it is now (the manga-ish anime chat: cut-in bands, word FX, gag faces); default
 * Kept on the device (localStorage) for now; production reads it with readChatStyle() and listens for
 * CHAT_STYLE_CHANGED. A member's poses for a style are painted the first time a chat needs them (on demand), so a style
 * nobody uses costs nothing. The lab (/lab/chat-style) is the only place that shows divine / manga today.
 */
export type ChatStyle = 'divine' | 'manga' | 'anime';
export const CHAT_STYLES: readonly ChatStyle[] = ['divine', 'manga', 'anime'];
export const CHAT_STYLE_LABEL: Record<ChatStyle, string> = { divine: '神々しい', manga: 'バトル漫画', anime: 'アニメ' };
export const CHAT_STYLE_NOTE: Record<ChatStyle, string> = {
  divine: 'ふつうの会話も、神話の名場面みたいに',
  manga: '太い線と集中線で、ぜんぶが決戦',
  anime: 'いまのチャット',
};
export const CHAT_STYLE_DEFAULT: ChatStyle = 'anime';
export const CHAT_STYLE_KEY = 'obolo.chatStyle';
export const CHAT_STYLE_CHANGED = 'obolo:chat-style';

export function parseChatStyle(v: unknown): ChatStyle {
  return typeof v === 'string' && (CHAT_STYLES as readonly string[]).includes(v) ? (v as ChatStyle) : CHAT_STYLE_DEFAULT;
}

export function readChatStyle(): ChatStyle {
  try {
    return parseChatStyle(globalThis.localStorage?.getItem(CHAT_STYLE_KEY));
  } catch {
    return CHAT_STYLE_DEFAULT;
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

/** the pose levels a style paints for a member (anime uses the chat's existing stand / gag art: none) */
export const STYLE_LEVELS: Record<ChatStyle, readonly (1 | 2 | 3)[]> = { divine: [1, 2, 3], manga: [1, 2, 3], anime: [] };
/** yen to paint one pose (Sunburst, 1024×1536, transparent) — divine and manga both measured on the lab runs */
export const POSE_YEN = 3.7;
/** what a member's poses cost in a style, painted once on demand the first time a chat needs them */
export const memberStyleYen = (s: ChatStyle) => Math.round(STYLE_LEVELS[s].length * POSE_YEN * 10) / 10;

/** where a member's pose for a style is kept (the media key the on-demand painter will write) */
export const stylePoseKey = (s: ChatStyle, member: string, level: 1 | 2 | 3) => (s === 'anime' ? null : `chat-pose/${s}/${member}/l${level}.webp`);
