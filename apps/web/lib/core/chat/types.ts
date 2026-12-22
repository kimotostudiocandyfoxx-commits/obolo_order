/**
 * The chat API's JSON as the web reads it (the shapes of @obolo/core-types chat.ts). Declared by hand, like ../types.ts, so the web does
 * not depend on a new workspace package; the contract run in apps/core (test/webChat.contract.test.ts) feeds the adapter the real server's
 * answers and fails if these drift. No runtime code.
 */
export type ChatThreadType = 'dm' | 'group' | 'bati';
export type ChatBand = 'near' | 'mid' | 'far';
/** how a friend looks (core: LookFields in chat.ts); optional so older cores and the mock still fit */
export type CoreLook = {
  robeStyle?: 'whitish' | 'full' | null;
  avatar?: { kind: 'face'; id: null } | { kind: 'mask' | 'animal' | 'fullmask'; id: string } | null;
  glassesId?: string | null;
  glassesWear?: 'eyes' | 'forehead' | null;
  earsId?: string | null;
};
export type ChatMember = CoreLook & {
  userId: string;
  /** null = a person who left OBOLO (show 「いなくなったダチ」) */
  displayName: string | null;
  memberColor: string | null;
  headVersion: number | null;
  gone: boolean;
  role: 'member' | 'admin';
};
export type ChatMessage = {
  id: string;
  /** the ordering cursor: pass it as before / after / upTo */
  seq: string;
  threadId: string;
  senderId: string | null;
  kind: 'text' | 'image' | 'voice' | 'work' | 'system';
  text: string | null;
  media: { id: string; url: string; mime: string; kind: string } | null;
  seconds: number | null;
  workId: string | null;
  /** opaque JSON for the web to fill: the 2D image's mouth / expression fields */
  meta: Record<string, unknown>;
  createdAt: string;
  deleted: boolean;
};
export type ChatThreadSummary = {
  id: string;
  type: ChatThreadType;
  name: string | null;
  members: ChatMember[];
  memberCount: number;
  lastMessage: { id: string; seq: string; senderId: string | null; kind: string; preview: string; createdAt: string; deleted: boolean } | null;
  sortAt: string;
  unread: number;
  muted: boolean;
  rev: string;
};
export type ChatThread = ChatThreadSummary & { lastReadSeq: string | null; lastReadMessageId: string | null; retentionDays: number };
export type ChatThreadList = { items: ChatThreadSummary[]; nextCursor: string | null; unreadTotal: number; rev: string };
export type ChatChanges = { rev: string; items: ChatThreadSummary[]; removedIds: string[]; unreadTotal: number };
export type ChatPage = { items: ChatMessage[]; nextBefore: string | null; nextAfter: string | null; hasMore: boolean };
export type ChatRingFriend = CoreLook & {
  userId: string;
  displayName: string;
  memberColor: string | null;
  headVersion: number | null;
  lastChatAt: string | null;
  band: ChatBand;
  unread: number;
  threadId: string | null;
  dachiSince: string;
};
export type ChatRing = { items: ChatRingFriend[]; nextCursor: string | null; unreadTotal: number };
export type ChatSendBody =
  | { kind: 'text'; text: string; meta?: Record<string, unknown> }
  | { kind: 'image'; mediaId: string; text?: string; meta?: Record<string, unknown> }
  | { kind: 'voice'; mediaId: string; seconds: number; text?: string; meta?: Record<string, unknown> }
  | { kind: 'work'; workId: string; text?: string; meta?: Record<string, unknown> };
export type ChatReportBody = { messageId?: string; userId?: string; reason: 'spam' | 'harassment' | 'sexual' | 'violence' | 'self_harm' | 'other'; detail?: string; alsoBlock?: boolean };

/** what the Moon screen and the chat screens need; the core and the dummy-data mock both implement it (and pass the same contract) */
export interface ChatApi {
  ring(o?: { cursor?: string; limit?: number }): Promise<ChatRing>;
  threads(o?: { q?: string; unread?: boolean; type?: ChatThreadType; cursor?: string; limit?: number }): Promise<ChatThreadList>;
  changes(since: string): Promise<ChatChanges>;
  openDm(friendId: string): Promise<ChatThread>;
  openBati(topic?: string): Promise<ChatThread>;
  createGroup(name: string, memberIds: string[]): Promise<ChatThread>;
  thread(id: string): Promise<ChatThread>;
  renameGroup(id: string, name: string): Promise<ChatThread>;
  messages(id: string, o?: { before?: string; after?: string; limit?: number }): Promise<ChatPage>;
  /** polling: `etag` from the last answer; `null` page = nothing changed (HTTP 304) */
  pollMessages(id: string, o: { after?: string; limit?: number; etag?: string | null }): Promise<{ page: ChatPage | null; etag: string | null }>;
  /** the same `key` on a retry returns the first message (replay = true); make one key per message the person sends */
  send(id: string, body: ChatSendBody, key?: string): Promise<{ message: ChatMessage; replay: boolean }>;
  deleteMessage(id: string, messageId: string): Promise<void>;
  markRead(id: string, upTo?: string): Promise<{ unread: number; unreadTotal: number; rev: string }>;
  mute(id: string, muted: boolean): Promise<void>;
  addMembers(id: string, userIds: string[]): Promise<ChatThread>;
  removeMember(id: string, userId: string): Promise<void>;
  leave(id: string): Promise<void>;
  report(body: ChatReportBody): Promise<{ id: string; blocked: boolean }>;
  block(userId: string): Promise<void>;
  unblock(userId: string): Promise<void>;
  blocks(): Promise<{ items: { userId: string; displayName: string | null; since: string }[] }>;
}
