import type { AtelierKind } from '@/lib/atelier/unlock';
import { KIND_NOUN } from './intent';
import type { Talk } from './shelf';

/**
 * Client 2026-12-09 (「ロビーと魔法の部屋」): {bati}'s ordinary talk is the LOBBY (small talk, look-ups, advice, web pictures,
 * the compass, the spell book). Asking it to make something opens a MAGIC ROOM — a talk of its own for that one work:
 * the request goes in with it, and the spell, the confirm, the cast and the result all happen there. A room is a saved
 * talk with `room` set (shelf.ts); its own messages are its whole context (the history sent to the model is that room's
 * only, so the prompts stay small). The ≡ lists the rooms under 「つくってるもの」, newest first, apart from the lobby's
 * days. Opening a room again goes on with that work (「続き」, a variation). A room whose work finished while it was not
 * open glows in the list, and the lobby says 「〇〇ができたよ」 once.
 *
 * Talks are kept on this device and, since 2026-12-09, also on the server for 88 days with a bookmark per room that
 * stays after (talkSync.ts) — the history sent to the model is still that room's only.
 */

/** the kinds that get a room (a look-up, a web picture stay in the lobby) */
export const ROOM_KINDS: readonly AtelierKind[] = ['look', 'bati', 'voice', 'art', 'song', 'video', 'radio', 'novel', 'game', 'goods'];
export const isRoomKind = (k: AtelierKind) => ROOM_KINDS.includes(k);

export type Room = {
  kind: AtelierKind;
  /** the work's title once known (「よるのステップ」); before that the room is 「曲の部屋」 */
  title?: string;
  /** its newest work (id, picture) */
  workId?: string;
  thumb?: string;
  /** the newest work finished at (ISO) */
  doneAt?: string;
  /** the room was opened after that (no glow) */
  seenAt?: string;
  /** the lobby has said 「〇〇ができたよ」 for this finish */
  toldAt?: string;
  /** client 2026-12-09 (talkSync.ts): from the server's bookmark — the room's short summary and spell (a device that lost the talk goes on from them) */
  summary?: string;
  spell?: string[];
};

/** PROVISIONAL wording (the story chat may move the first one into the story) */
export const ROOM_LINES = {
  open: '新しい魔法の部屋を開くね',
  first: '魔法ごとに、部屋ができるよ。続きを作りたくなったら、いつでもこの部屋を開いてね',
  done: (name: string) => `「${name}」ができたよ`,
  offer: (name: string) => `「${name}」の部屋で、続きができるよ。開く？`,
  section: 'つくってるもの',
  /** client 2026-12-09: a room whose talk this device no longer has (from the server's bookmark) */
  recap: '前の話のまとめ',
  recapGo: 'ここから、続きを作れるよ。どうする？',
} as const;

/** the words of the chip that opens a room (tapped, it comes back as the member's words) */
export const roomChip = (name: string) => `「${name}」の部屋へ`;
const CHIP = /^「(.+)」の部屋へ$/;
export function chipRoom(text: string, all: Talk[]): Talk | null {
  const m = CHIP.exec(text.trim());
  if (!m) return null;
  return roomsOf(all).find((t) => roomName(t.room!) === m[1]) ?? null;
}

export function roomName(r: Room): string {
  const noun = KIND_NOUN[r.kind] ?? '魔法';
  return r.title ? `${r.title}（${noun}）` : `${noun}の部屋`;
}

export const isRoom = (t: Pick<Talk, 'room'> | null | undefined) => !!t?.room;

/** the rooms, the active (unfinished or newest) first */
export function roomsOf(all: Talk[]): Talk[] {
  return all.filter((t) => t.room).sort((a, b) => (b.room!.doneAt ?? b.at).localeCompare(a.room!.doneAt ?? a.at));
}
export const lobbyTalks = (all: Talk[]) => all.filter((t) => !t.room);

/** a room's work finished and the room not opened since */
export const roomGlows = (r: Room) => !!r.doneAt && (!r.seenAt || r.seenAt < r.doneAt);
/** finished rooms the lobby has not told about yet */
export const roomsToTell = (all: Talk[]) => roomsOf(all).filter((t) => roomGlows(t.room!) && (!t.room!.toldAt || t.room!.toldAt < t.room!.doneAt!));

/** a new room for `kind`, carrying the member's request (`said` as they said it, `content` what to make) */
export function newRoom(kind: AtelierKind, said: string, content: string, now = new Date(), id = `room-${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 6)}`): Talk {
  const at = now.toISOString();
  return { id, at, room: { kind }, carry: { kind, content }, msgs: said ? [{ id: `${id}-me`, who: 'me', text: said }] : [] };
}

/** the lobby handing a making over: never in a story step, never inside a room, only for the kinds with rooms */
export const opensRoom = (o: { story: boolean; inRoom: boolean; kind: AtelierKind; canOpen: boolean }) => !o.story && !o.inRoom && o.canOpen && isRoomKind(o.kind);

const KIND_WORDS: [AtelierKind, RegExp][] = [
  ['song', /曲|うた|歌|ソング|ミュージック/],
  ['art', /絵|え(?=の|を)|イラスト|アート|画像/],
  ['video', /動画|どうが|映像|ムービー|MV/i],
  ['radio', /ラジオ|放送/],
  ['voice', /コロリン|ころりん|声/],
  ['novel', /本|小説|物語|ノベル/],
  ['game', /ゲーム|げーむ/],
  ['look', /ペルソナ|自分の見た目|プロフィール/],
  ['bati', /着せかえ|きせかえ|着替え/],
  ['goods', /グッズ/],
];
const CONTINUE = /続き|つづき|続けて|つづけて|さっきの|前の|この前の|あの(?=曲|歌|絵|動画|ラジオ|本|ゲーム)|もう一回(?:いじ|直)|部屋/;

/**
 * In the lobby: 「さっきの歌の続き」「前の絵をもう少し」「動画の部屋」 → the newest room of that kind (or the newest room at all
 * when no kind is named and the words clearly point back). null when the words are not about going back to a work.
 */
export function continueAsk(text: string, all: Talk[]): { room: Talk; kind: AtelierKind | null } | null {
  const t = text.replace(/\s+/g, '');
  if (!CONTINUE.test(t)) return null;
  // 「続きを作って」 with no kind and no pointing back is a making request, not a way back
  const pointsBack = /さっき|前の|この前|あの|部屋|続き|つづき/.test(t);
  if (!pointsBack) return null;
  const rooms = roomsOf(all);
  // the work named by its title (「よるのステップの続き」)
  const titled = rooms.find((r) => r.room!.title && t.includes(r.room!.title.replace(/\s+/g, '')));
  if (titled) return { room: titled, kind: titled.room!.kind };
  const kind = KIND_WORDS.find(([, re]) => re.test(t))?.[0] ?? null;
  if (!kind && !/さっき|前の|この前|部屋|続き|つづき/.test(t)) return null;
  const room = (kind ? rooms.find((r) => r.room!.kind === kind) : rooms[0]) ?? null;
  // no such room yet: the words go on as always (a making, a talk)
  if (!room) return null;
  return { room, kind };
}
