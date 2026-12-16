/**
 * client 2026-12-13 — the chat's 演出 styles 神々しい (divine) and バトル漫画 (manga): a member's three poses per style
 * (L1 everyday stand, L2 big reaction, L3 special move). Bought like a sticker set (アニメ is free): the purchase paints the
 * buyer's own poses once (POST /me/chat-style/buy, the price of the paintings by the one mana rule); after a new look
 * 〔ポーズを描きなおす〕 paints them again at the paintings' cost only (no margin). Each member is shown in the style THEY
 * chose (mixed styles in one room); a viewer never pays and never starts a painting — they load what is stored
 * (POST /me/chat-poses). Kept in users.onboarding_json under CHAT_POSES_KEY as one JSON record per look (a new look starts
 * again from nothing) and the choice under CHAT_STYLE_KEY.
 */
import { isCosmosAfter } from './chapters';

export type ChatPoseStyle = 'divine' | 'manga';
export const CHAT_POSE_STYLES: readonly ChatPoseStyle[] = ['divine', 'manga'];
export type ChatPoseLevel = 1 | 2 | 3;
export const CHAT_POSE_LEVELS: readonly ChatPoseLevel[] = [1, 2, 3];
/** the record's key in onboarding_json */
export const CHAT_POSES_KEY = 'look.chatposes';
/** a pose is painted at most this many times in all (counted before each painting) */
export const CHAT_POSE_TRIES = 2;
/** at most this many people asked about in one call */
export const CHAT_POSE_ASK_MAX = 40;
/** the painter of each style: 神々しい on GPT-Image-2.5 Sunburst (1024×1536), バトル漫画 on Seedream 5.0 Flash */
export const CHAT_POSE_MODEL: Record<ChatPoseStyle, string> = { divine: 'openai:gpt-image@2.5-sunburst', manga: 'bytedance:seedream@5.0-flash' };
/**
 * USD a pose, the lab's measured runs (design/style-ac/chatstyle2: Sunburst at 1024×1536 with the look as reference ≈ ¥3.7,
 * Seedream 5.0 Flash ≈ ¥3.1 at 160 JPY/USD)
 */
export const CHAT_POSE_USD: Record<ChatPoseStyle, number> = { divine: 0.023, manga: 0.0193 };
/** yen a pose at the default 160 JPY/USD */
export const CHAT_POSE_YEN: Record<ChatPoseStyle, number> = { divine: 3.7, manga: 3.1 };

/**
 * the 演出 a member chose and the styles they bought. Free: 筆 (brush — client 2026-12-13: the brush world's chat, the new
 * default) and アニメ (the chat as it was). Bought: 神々しい / バトル漫画.
 * 筆 is the default only where it is switched on (the API's CHAT_BRUSH=on): elsewhere the default stays アニメ until the
 * client approves. A member who picked アニメ themselves keeps it (their choice is stored).
 * client 2026-12-14 — 'live' ライブ: the new version's chat (the member's own painted figure, moving — the 4.3-head rig with
 * expressions, lip-sync and poses — on 筆's words and ink, with the escalation and cut-ins of the others; design/spec/chat-v2.md).
 * Free; the default for 〔コスモス後〕 accounts (the newest everywhere); testers turn it on for themselves on the web.
 */
export type ChatFreeStyle = 'live' | 'brush' | 'anime';
export type ChatStyleChoice = ChatFreeStyle | ChatPoseStyle;
export const CHAT_FREE_STYLES: readonly ChatFreeStyle[] = ['live', 'brush', 'anime'];
export const CHAT_STYLE_CHOICES: readonly ChatStyleChoice[] = ['live', 'brush', 'anime', 'divine', 'manga'];
export const isChatFreeStyle = (v: unknown): v is ChatFreeStyle => v === 'live' || v === 'brush' || v === 'anime';
export const isChatStyleChoice = (v: unknown): v is ChatStyleChoice => isChatFreeStyle(v) || isChatPoseStyle(v);
export const CHAT_STYLE_KEY = 'look.chatstyle';
export type ChatStyleState = { style: ChatStyleChoice; owned: ChatPoseStyle[] };
/** the default for a member who never chose: ライブ for 〔コスモス後〕 (the newest), 筆 where its flag is on, else アニメ */
export function chatStyleDefaultOf(json: Record<string, unknown> | null | undefined, brushOn = false): ChatFreeStyle {
  if (isCosmosAfter(json as Record<string, string> | null | undefined)) return 'live';
  return brushOn ? 'brush' : 'anime';
}
/** the member's choice kept in onboarding_json (the default and nothing bought when none) */
export function chatStyleStateOf(json: Record<string, unknown> | null | undefined, def: ChatFreeStyle = 'anime'): ChatStyleState {
  const raw = json?.[CHAT_STYLE_KEY];
  try {
    const r = typeof raw === 'string' && raw ? (JSON.parse(raw) as Partial<ChatStyleState>) : null;
    const owned = Array.isArray(r?.owned) ? [...new Set(r!.owned.filter(isChatPoseStyle))] : [];
    const style = isChatStyleChoice(r?.style) && (isChatFreeStyle(r!.style) || owned.includes(r!.style)) ? r!.style : def;
    return { style, owned };
  } catch {
    return { style: def, owned: [] };
  }
}

export type ChatPoseId = `${ChatPoseStyle}-${ChatPoseLevel}`;
export const chatPoseId = (s: ChatPoseStyle, l: ChatPoseLevel): ChatPoseId => `${s}-${l}`;
export type ChatPoseRecord = {
  of: string;
  poses: Partial<Record<ChatPoseId, string>>;
  tries?: Partial<Record<ChatPoseId, number>>;
  failed?: ChatPoseId[];
  /** the styles paid for on this look (a buy or a repaint): only those are painted; a pose that failed is tried again free */
  paid?: ChatPoseStyle[];
};
/** the poses of one person in one style (the URLs made so far) */
export type ChatPoseSet = Partial<Record<ChatPoseLevel, string>>;

export const isChatPoseStyle = (v: unknown): v is ChatPoseStyle => v === 'divine' || v === 'manga';

/** the record kept in onboarding_json (null when none or unreadable) */
export function chatPoseRecordOf(json: Record<string, unknown> | null | undefined): ChatPoseRecord | null {
  const raw = json?.[CHAT_POSES_KEY];
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const r = JSON.parse(raw) as ChatPoseRecord;
    return r && typeof r.of === 'string' && r.poses && typeof r.poses === 'object' ? r : null;
  } catch {
    return null;
  }
}

/** the poses of a style made for this look */
export function chatPoseSetOf(r: ChatPoseRecord | null, look: string | null | undefined, s: ChatPoseStyle): ChatPoseSet {
  const out: ChatPoseSet = {};
  if (!r || !look || r.of !== look) return out;
  for (const l of CHAT_POSE_LEVELS) {
    const u = r.poses[chatPoseId(s, l)];
    if (typeof u === 'string' && u) out[l] = u;
  }
  return out;
}

/** the poses of a style still to paint (paid for on this look, none made, tries left, not given up) */
export function chatPosesToMake(r: ChatPoseRecord | null, look: string, s: ChatPoseStyle): ChatPoseId[] {
  const same = r && r.of === look ? r : null;
  if (!same?.paid?.includes(s)) return [];
  return CHAT_POSE_LEVELS.map((l) => chatPoseId(s, l)).filter((id) => !same?.poses[id] && (same?.tries?.[id] ?? 0) < CHAT_POSE_TRIES && !same?.failed?.includes(id));
}

/**
 * what 〔ポーズを描きなおす〕 asks for a style on this look: 'none' (all there or still painting), 'retry' (paid on this
 * look, a pose gave up: painted again free), 'repaint' (bought, but painted for an earlier look: the paintings' cost)
 */
export function chatPoseRedo(r: ChatPoseRecord | null, look: string | null | undefined, s: ChatPoseStyle): 'none' | 'retry' | 'repaint' {
  if (!look) return 'none';
  const same = r && r.of === look ? r : null;
  if (!same?.paid?.includes(s)) return 'repaint';
  return CHAT_POSE_LEVELS.some((l) => !same.poses[chatPoseId(s, l)] && same.failed?.includes(chatPoseId(s, l))) ? 'retry' : 'none';
}

/** yen for one person's poses in a style (painted once) */
export const chatPoseMemberYen = (s: ChatPoseStyle) => Math.round(CHAT_POSE_LEVELS.length * CHAT_POSE_YEN[s] * 10) / 10;
