import { HttpStatus, Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { moderateText, type ChatTurn, type LlmProvider } from '@obolo/ai';
import {
  CLIP_WORD,
  DACHI_CHARACTER_NAMES,
  DACHI_PAGE,
  isGroupCharacter,
  pickGroupRepliers,
  type DachiCharacter,
  GROUP_MAX_MEMBERS,
  nextAdmin,
  type CreateGroupBody,
  type DachiGroupMember,
  type DachiGroupView,
  type DachiMessageView,
  type InviteGroupBody,
  type SendDachiMessageBody,
  type UpdateGroupBody, acPersonaViewOf } from '@obolo/shared';
import { and, desc, eq, gt, gte, inArray, isNull, lt, ne, or, sql } from 'drizzle-orm';
import { apiError } from '../common/errors';
import { Database } from '../db/db';
import { dachiGroupMembers, dachiGroups, dachiMessages, userBlocks, users } from '../db/schema';
import { LLM } from '../infra/tokens';
import { talkLookOf } from '../look/talk';
import { PlanetWorksService } from '../planets/planet-works.service';
import { PushService } from '../push/push.service';
import { DachiVoiceService, type KeptRef } from './dachi-voice.service';

type Msg = typeof dachiMessages.$inferSelect;
export type GroupMemberRow = { userId: string; admin: boolean; muted: boolean; joinedAt: Date; readAt: Date | null };
type GroupRow = { id: string; name: string; createdBy: string; createdAt: Date; deletedAt: Date | null; characters?: string[] | null };
/** the story characters in a group row (kimorin | mikie | misako; anything else in the column is ignored) */
const charactersOf = (g: Pick<GroupRow, 'characters'>): DachiCharacter[] => (Array.isArray(g.characters) ? g.characters.filter(isGroupCharacter) : []);
type Person = { id: string; name: string; pic: string | null; talk: DachiGroupMember['talk']; acPersona?: DachiGroupMember['acPersona'] };

const notFound = () => apiError(HttpStatus.NOT_FOUND, 'GROUP_NOT_FOUND', 'Not found');
const textOf = (j: unknown): string | null => (j && typeof j === 'object' && typeof (j as { text?: unknown }).text === 'string' ? (j as { text: string }).text : null);

/** the last line's few words for the list (no read marks anywhere: client 2026-12-08) */
export function groupPreview(r: (Pick<Msg, 'kind' | 'workJson' | 'senderId'> & { character?: string | null }) | undefined, me: string, names: Map<string, string>): DachiGroupView['preview'] {
  if (!r) return null;
  const who = (r.senderId ? names.get(r.senderId) : r.character ? names.get(r.character) : undefined) || 'ダチ';
  const card = r.workJson && typeof r.workJson === 'object' ? (r.workJson as { title?: string; file?: { kind?: keyof typeof CLIP_WORD } }) : {};
  const text = r.kind === 'work' ? `✦ ${card.title || '作品'}` : r.kind === 'file' ? `📎 ${CLIP_WORD[card.file?.kind ?? 'file'] ?? 'ファイル'}` : (textOf(r.workJson) ?? (r.kind === 'voice' ? '🎤 声のメッセージ' : ''));
  return { text, fromMe: r.senderId === me, who };
}

/**
 * client 2026-12-08 — グループの会話 (shared/dachiGroup.ts). A group is made from your ダチ (you + up to 7); anyone in it
 * asks in their own ダチ and may leave; 管理者 rename it, make others 管理者 and take someone out. A member sees the lines
 * from the time they came in (never the talk before them), and never the lines of someone blocked either way. There are
 * no read marks and no "typing" — only your own unread count.
 */
@Injectable()
export class DachiGroupService {
  private readonly log = new Logger('DachiGroup');
  constructor(
    private readonly db: Database,
    private readonly voice: DachiVoiceService,
    private readonly push: PushService,
    @Optional() @Inject(LLM) private readonly llm?: LlmProvider,
    @Optional() private readonly works?: PlanetWorksService,
  ) {}

  // ── the database (stubbed in tests) ──

  protected async group(id: string): Promise<GroupRow | null> {
    const [g] = await this.db.read.select().from(dachiGroups).where(eq(dachiGroups.id, id));
    return g && !g.deletedAt ? g : null;
  }

  protected async members(groupId: string): Promise<GroupMemberRow[]> {
    return this.db.write
      .select({ userId: dachiGroupMembers.userId, admin: dachiGroupMembers.admin, muted: dachiGroupMembers.muted, joinedAt: dachiGroupMembers.joinedAt, readAt: dachiGroupMembers.readAt })
      .from(dachiGroupMembers)
      .where(and(eq(dachiGroupMembers.groupId, groupId), isNull(dachiGroupMembers.leftAt)))
      .orderBy(dachiGroupMembers.joinedAt);
  }

  protected async groupsOf(userId: string): Promise<GroupRow[]> {
    return this.db.read
      .select({ id: dachiGroups.id, name: dachiGroups.name, createdBy: dachiGroups.createdBy, createdAt: dachiGroups.createdAt, deletedAt: dachiGroups.deletedAt, characters: dachiGroups.characters })
      .from(dachiGroupMembers)
      .innerJoin(dachiGroups, eq(dachiGroups.id, dachiGroupMembers.groupId))
      .where(and(eq(dachiGroupMembers.userId, userId), isNull(dachiGroupMembers.leftAt), isNull(dachiGroups.deletedAt)));
  }

  protected async people(ids: string[]): Promise<Person[]> {
    if (!ids.length) return [];
    const rows = await this.db.read.select({ id: users.id, displayName: users.displayName, avatarUrl: users.avatarUrl, j: users.onboardingJson }).from(users).where(inArray(users.id, ids));
    return rows.map((r) => ({ id: r.id, name: r.displayName || 'ダチ', pic: r.avatarUrl ?? null, talk: talkLookOf((r.j ?? {}) as Record<string, string>, 'me', r.avatarUrl), acPersona: acPersonaViewOf(r.j as Record<string, unknown> | null, r.avatarUrl) }));
  }

  /** everyone blocked by `userId` or blocking them (the primary: a block just made counts at once) */
  protected async blockedAround(userId: string): Promise<Set<string>> {
    const rows = await this.db.write
      .select({ a: userBlocks.blockerId, b: userBlocks.blockedId })
      .from(userBlocks)
      .where(or(eq(userBlocks.blockerId, userId), eq(userBlocks.blockedId, userId)));
    return new Set(rows.map((r) => (r.a === userId ? r.b : r.a)));
  }

  protected async isDachi(a: string, b: string): Promise<boolean> {
    return this.voice.isDachi(a, b);
  }

  protected async insertGroup(name: string, createdBy: string): Promise<GroupRow> {
    const [g] = await this.db.write.insert(dachiGroups).values({ name, createdBy }).returning();
    return g;
  }

  protected async addMember(groupId: string, userId: string, o: { admin: boolean; invitedBy: string | null }) {
    const now = new Date();
    await this.db.write
      .insert(dachiGroupMembers)
      .values({ groupId, userId, admin: o.admin, invitedBy: o.invitedBy, joinedAt: now, readAt: now })
      .onConflictDoUpdate({ target: [dachiGroupMembers.groupId, dachiGroupMembers.userId], set: { leftAt: null, admin: o.admin, muted: false, invitedBy: o.invitedBy, joinedAt: now, readAt: now } });
  }

  protected async setMember(groupId: string, userId: string, set: Partial<{ admin: boolean; muted: boolean; readAt: Date; leftAt: Date }>) {
    await this.db.write.update(dachiGroupMembers).set(set).where(and(eq(dachiGroupMembers.groupId, groupId), eq(dachiGroupMembers.userId, userId)));
  }

  protected async setGroup(groupId: string, set: Partial<{ name: string; deletedAt: Date; characters: string[] }>) {
    await this.db.write.update(dachiGroups).set(set).where(eq(dachiGroups.id, groupId));
  }

  protected async lines(groupId: string, o: { since: Date; before?: Date; limit: number }): Promise<Msg[]> {
    const conds = [eq(dachiMessages.groupId, groupId), isNull(dachiMessages.deletedAt), gte(dachiMessages.createdAt, o.since)];
    if (o.before) conds.push(lt(dachiMessages.createdAt, o.before));
    const rows = await this.db.read.select().from(dachiMessages).where(and(...conds)).orderBy(desc(dachiMessages.createdAt)).limit(o.limit);
    return rows.reverse();
  }

  /** lines after `after` that others said (blocked people left out) */
  protected async unreadCount(groupId: string, userId: string, after: Date, hide: string[]): Promise<number> {
    // client 2026-12-09: a story character's line (no sender) is someone else's too
    const conds = [eq(dachiMessages.groupId, groupId), isNull(dachiMessages.deletedAt), gt(dachiMessages.createdAt, after), or(isNull(dachiMessages.senderId), ne(dachiMessages.senderId, userId))!];
    if (hide.length) conds.push(sql`(${dachiMessages.senderId} IS NULL OR ${dachiMessages.senderId} NOT IN (${sql.join(hide.map((h) => sql`${h}`), sql`, `)}))`);
    const [r] = await this.db.read.select({ n: sql<string>`count(*)` }).from(dachiMessages).where(and(...conds));
    return Number(r?.n ?? 0);
  }

  protected async insertLine(row: typeof dachiMessages.$inferInsert): Promise<Msg> {
    const [m] = await this.db.write.insert(dachiMessages).values(row).returning();
    return m;
  }

  // ── rules ──

  /** the group and you in it (a group you are not in looks the same as none) */
  private async mine(userId: string, groupId: string) {
    const g = await this.group(groupId);
    if (!g) throw notFound();
    const all = await this.members(groupId);
    const me = all.find((m) => m.userId === userId);
    if (!me) throw notFound();
    return { g, all, me };
  }

  private async checkName(name: string) {
    if ((await moderateText(name, this.llm)).flagged) throw apiError(HttpStatus.UNPROCESSABLE_ENTITY, 'CONTENT_FLAGGED', 'This name cannot be used');
  }

  /**
   * only your own ダチ can be asked in, never someone already in, never past GROUP_MAX_MEMBERS. client 2026-12-09: a
   * story character who is your ダチ (KIMORIN⭐︎ / MIKIE⭐︎DRILL / MISAKO⭐︎) can be asked in too — `present` counts them.
   */
  private async checkInvitees(userId: string, ids: string[], present: string[]): Promise<{ users: string[]; characters: DachiCharacter[] }> {
    const fresh = [...new Set(ids.map((i) => i.toLowerCase()))].filter((i) => i !== userId && !present.includes(i));
    if (!fresh.length) throw apiError(HttpStatus.BAD_REQUEST, 'NOTHING_TO_ADD', 'Everyone is in already');
    if (present.length + fresh.length > GROUP_MAX_MEMBERS) throw apiError(HttpStatus.BAD_REQUEST, 'GROUP_FULL', `A group is ${GROUP_MAX_MEMBERS} people at most`);
    const characters = fresh.filter(isGroupCharacter);
    const people = fresh.filter((i) => !isGroupCharacter(i));
    for (const c of characters) await this.reachCharacter(userId, c);
    for (const id of people) if (!(await this.isDachi(userId, id))) throw apiError(HttpStatus.FORBIDDEN, 'NOT_DACHI', 'Only your ダチ can be asked in');
    return { users: people, characters };
  }

  /** a story character may be asked in only by someone they are a ダチ of (stubbed in tests) */
  protected async reachCharacter(userId: string, c: DachiCharacter): Promise<void> {
    await this.voice.mayReach(userId, c);
  }

  async view(userId: string, g: GroupRow, all: GroupMemberRow[], hide?: Set<string>): Promise<DachiGroupView> {
    const blocked = hide ?? (await this.blockedAround(userId));
    const me = all.find((m) => m.userId === userId)!;
    const shown = all.filter((m) => !blocked.has(m.userId));
    const people = new Map((await this.people(shown.map((m) => m.userId))).map((p) => [p.id, p]));
    const dachi = new Set<string>();
    for (const m of shown) if (m.userId !== userId && (await this.isDachi(userId, m.userId))) dachi.add(m.userId);
    const members: DachiGroupMember[] = [...shown]
      .sort((a, b) => Number(b.admin) - Number(a.admin) || a.joinedAt.getTime() - b.joinedAt.getTime())
      .map((m) => {
        const p = people.get(m.userId);
        return { id: m.userId, name: p?.name ?? 'ダチ', pic: p?.pic ?? null, ...(p?.talk ? { talk: p.talk } : {}), ...(p?.acPersona ? { acPersona: p.acPersona } : {}), admin: m.admin, me: m.userId === userId, dachi: dachi.has(m.userId) };
      });
    // client 2026-12-09: the story characters in it, after the people (their look is the talk's own character art)
    for (const c of charactersOf(g)) members.push({ id: c, name: DACHI_CHARACTER_NAMES[c], pic: null, admin: false, me: false, dachi: true, character: c });
    const last = (await this.lines(g.id, { since: me.joinedAt, limit: 12 })).filter((r) => !r.senderId || !blocked.has(r.senderId)).at(-1);
    const names = new Map(members.map((m) => [m.id, m.name]));
    return {
      id: g.id,
      name: g.name,
      members,
      unread: await this.unreadCount(g.id, userId, me.readAt ?? me.joinedAt, [...blocked]),
      lastAt: (last?.createdAt ?? g.createdAt).toISOString(),
      preview: groupPreview(last, userId, names),
      muted: me.muted,
      admin: me.admin,
      createdAt: g.createdAt.toISOString(),
    };
  }

  // ── what the talk asks ──

  /** your groups, the one talked in last first */
  async list(userId: string): Promise<DachiGroupView[]> {
    const blocked = await this.blockedAround(userId);
    const out: DachiGroupView[] = [];
    for (const g of await this.groupsOf(userId)) out.push(await this.view(userId, g, await this.members(g.id), blocked));
    return out.sort((a, b) => (b.lastAt ?? '').localeCompare(a.lastAt ?? ''));
  }

  async get(userId: string, groupId: string): Promise<DachiGroupView> {
    const { g, all } = await this.mine(userId, groupId);
    return this.view(userId, g, all);
  }

  async create(userId: string, body: CreateGroupBody): Promise<DachiGroupView> {
    await this.checkName(body.name);
    const fresh = await this.checkInvitees(userId, body.memberIds, [userId]);
    const g = await this.insertGroup(body.name, userId);
    await this.addMember(g.id, userId, { admin: true, invitedBy: null });
    for (const id of fresh.users) await this.addMember(g.id, id, { admin: false, invitedBy: userId });
    if (fresh.characters.length) {
      await this.setGroup(g.id, { characters: fresh.characters });
      g.characters = fresh.characters;
    }
    const name = await this.nameOf(userId);
    for (const id of fresh.users) this.notify(id, g.id, { title: `🏮 ${name}が、グループ「${body.name}」にさそったよ`, body: 'ひらいて話してみよう' });
    return this.view(userId, g, await this.members(g.id));
  }

  async update(userId: string, groupId: string, body: UpdateGroupBody): Promise<DachiGroupView> {
    const { g, all, me } = await this.mine(userId, groupId);
    if (!me.admin) throw apiError(HttpStatus.FORBIDDEN, 'NOT_ADMIN', 'Only a 管理者 can do this');
    if (body.name !== undefined) {
      await this.checkName(body.name);
      await this.setGroup(groupId, { name: body.name });
      g.name = body.name;
    }
    if (body.admin) {
      const who = all.find((m) => m.userId === body.admin!.userId.toLowerCase());
      if (!who) throw notFound();
      if (!body.admin.on && who.admin && all.filter((m) => m.admin).length <= 1) throw apiError(HttpStatus.BAD_REQUEST, 'LAST_ADMIN', 'A group needs one 管理者');
      await this.setMember(groupId, who.userId, { admin: body.admin.on });
    }
    return this.view(userId, g, await this.members(groupId));
  }

  async invite(userId: string, groupId: string, body: InviteGroupBody): Promise<DachiGroupView> {
    const { g, all } = await this.mine(userId, groupId);
    const fresh = await this.checkInvitees(userId, body.userIds, [...all.map((m) => m.userId), ...charactersOf(g)]);
    for (const id of fresh.users) await this.addMember(groupId, id, { admin: false, invitedBy: userId });
    if (fresh.characters.length) {
      const next = [...charactersOf(g), ...fresh.characters];
      await this.setGroup(groupId, { characters: next });
      g.characters = next;
    }
    const name = await this.nameOf(userId);
    for (const id of fresh.users) this.notify(id, groupId, { title: `🏮 ${name}が、グループ「${g.name}」にさそったよ`, body: 'ひらいて話してみよう' });
    return this.view(userId, g, await this.members(groupId));
  }

  /** leave (yourself), or — a 管理者 — take someone out. The last one out closes the group. */
  async remove(userId: string, groupId: string, target: string): Promise<{ ok: true; left: boolean }> {
    const { g, all, me } = await this.mine(userId, groupId);
    const t = target.toLowerCase();
    // client 2026-12-09: a story character taken out (管理者 only; the talk goes on)
    if (isGroupCharacter(t)) {
      if (!me.admin) throw apiError(HttpStatus.FORBIDDEN, 'NOT_ADMIN', 'Only a 管理者 can do this');
      if (!charactersOf(g).includes(t)) throw notFound();
      await this.setGroup(groupId, { characters: charactersOf(g).filter((c) => c !== t) });
      return { ok: true, left: false };
    }
    if (t !== userId) {
      if (!me.admin) throw apiError(HttpStatus.FORBIDDEN, 'NOT_ADMIN', 'Only a 管理者 can do this');
      if (!all.some((m) => m.userId === t)) throw notFound();
    }
    await this.setMember(groupId, t, { leftAt: new Date(), admin: false });
    const rest = all.filter((m) => m.userId !== t);
    if (!rest.length) await this.setGroup(groupId, { deletedAt: new Date() });
    else {
      const next = nextAdmin(rest);
      if (next) await this.setMember(groupId, next.userId, { admin: true });
    }
    return { ok: true, left: t === userId };
  }

  async mute(userId: string, groupId: string, muted: boolean): Promise<{ muted: boolean }> {
    await this.mine(userId, groupId);
    await this.setMember(groupId, userId, { muted });
    return { muted };
  }

  /** the lines since you came in, oldest first (a page: the newest `limit`, or those before `before`) */
  async messages(userId: string, groupId: string, page: { before?: string; limit?: number } = {}): Promise<DachiMessageView[]> {
    const { me } = await this.mine(userId, groupId);
    const before = page.before ? new Date(page.before) : undefined;
    const blocked = await this.blockedAround(userId);
    const rows = await this.lines(groupId, { since: me.joinedAt, before: before && !Number.isNaN(before.getTime()) ? before : undefined, limit: Math.max(1, Math.min(200, page.limit ?? DACHI_PAGE)) });
    const heard = me.readAt ?? me.joinedAt;
    return rows.filter((r) => !r.senderId || !blocked.has(r.senderId)).map((r) => this.toView(userId, r, heard));
  }

  async send(userId: string, groupId: string, body: SendDachiMessageBody, opts: { origin?: string; voiced?: boolean; replyBudget?: (c: DachiCharacter) => Promise<boolean>; rand?: () => number } = {}): Promise<DachiMessageView> {
    const { g, all } = await this.mine(userId, groupId);
    const others = all.filter((m) => m.userId !== userId);
    // a kept work goes only when everyone else in the group may see it
    const keptCard = this.works
      ? async (kept: KeptRef) => {
          let card = null;
          for (const m of others) card = await this.works!.keptCard(userId, m.userId, kept);
          if (!card) throw apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Not found');
          return card;
        }
      : null;
    const { row, cute } = await this.voice.makeRow(userId, { senderId: userId, recipientId: null, character: null, groupId }, body, { origin: opts.origin, keptCard });
    const m = await this.insertLine(row);
    await this.setMember(groupId, userId, { readAt: m.createdAt });
    const blocked = await this.blockedAround(userId);
    const name = await this.nameOf(userId);
    const words = textOf(row.workJson);
    for (const o of others) {
      if (o.muted || blocked.has(o.userId)) continue;
      this.notify(o.userId, groupId, { title: `🏮 ${g.name}｜${name}`, body: words ? (words.length > 40 ? `${words.slice(0, 40)}…` : words) : row.kind === 'voice' ? '🎤 声のメッセージ' : row.kind === 'work' ? '✦ 作品' : '📎 ファイル' });
    }
    const view: DachiMessageView = { ...this.toView(userId, m, m.createdAt), ...(cute ? { cute } : {}) };
    // client 2026-12-09: the story characters in it answer (who, and after what pause: shared pickGroupRepliers)
    const characters = charactersOf(g);
    if (!characters.length || !words) return view;
    const replies = await this.characterReplies(userId, g, all, characters, m, words, opts).catch((e: unknown) => (this.log.warn(`group replies: ${String(e)}`), []));
    return replies.length ? { ...view, replies } : view;
  }

  /**
   * The characters' answers to a member's line, one after another (the second hears the first). Each within its daily
   * limit; a character who cannot answer is skipped. Their lines are the group's like anyone's (no push for them).
   */
  private async characterReplies(
    userId: string,
    g: GroupRow,
    all: GroupMemberRow[],
    characters: DachiCharacter[],
    sent: Msg,
    words: string,
    opts: { origin?: string; voiced?: boolean; replyBudget?: (c: DachiCharacter) => Promise<boolean>; rand?: () => number },
  ): Promise<(DachiMessageView & { delayMs: number })[]> {
    const before = (await this.lines(g.id, { since: new Date(0), limit: 14 })).filter((r) => r.id !== sent.id);
    const lastSpeaker = before.at(-1)?.character ?? null;
    const picked = pickGroupRepliers(words, characters, { lastSpeaker, rand: opts.rand });
    if (!picked.length) return [];
    const people = new Map((await this.people(all.map((m) => m.userId))).map((p) => [p.id, p.name]));
    const nameOfLine = (r: Msg) => (r.senderId ? (people.get(r.senderId) ?? 'ダチ') : r.character && isGroupCharacter(r.character) ? DACHI_CHARACTER_NAMES[r.character] : 'ダチ');
    const lineText = (r: Msg) => textOf(r.workJson) ?? (r.kind === 'voice' ? '（声のメッセージ）' : r.kind === 'work' ? '（作品）' : r.kind === 'file' ? '（ファイル）' : '');
    const said: { who: string; text: string; character?: string | null }[] = [...before.map((r) => ({ who: nameOfLine(r), text: lineText(r), character: r.character })), { who: people.get(userId) ?? 'ダチ', text: words }];
    const room = { name: g.name, members: [...all.map((m) => people.get(m.userId) ?? 'ダチ'), ...characters.map((c) => DACHI_CHARACTER_NAMES[c])] };
    const out: (DachiMessageView & { delayMs: number })[] = [];
    for (const { character, delayMs } of picked) {
      if (opts.replyBudget && !(await opts.replyBudget(character))) continue;
      // this character's own past lines are its turns; everyone else's are "名前: 言葉"
      const history: ChatTurn[] = said.filter((x) => x.text).map((x) => (x.character === character ? { role: 'assistant' as const, text: x.text } : { role: 'user' as const, text: `${x.who}: ${x.text}` }));
      const row = await this.voice.characterLine(userId, character, history, { origin: opts.origin ?? '', voiced: opts.voiced ?? true, groupId: g.id, group: room }).catch((e: unknown) => (this.log.warn(`${character} group line: ${String(e)}`), null));
      if (!row) continue;
      said.push({ who: DACHI_CHARACTER_NAMES[character], text: textOf(row.workJson) ?? '', character });
      out.push({ ...this.toView(userId, row, row.createdAt), delayMs });
    }
    if (out.length) await this.setMember(g.id, userId, { readAt: new Date() });
    return out;
  }

  /** your own unread count goes to 0 (nobody else is told) */
  async markRead(userId: string, groupId: string) {
    await this.mine(userId, groupId);
    await this.setMember(groupId, userId, { readAt: new Date() });
    return { ok: true };
  }

  toView(userId: string, r: Msg, heardUntil: Date): DachiMessageView {
    const v = this.voice.toView(userId, r);
    return { ...v, senderId: r.senderId, read: r.senderId === userId || r.createdAt.getTime() <= heardUntil.getTime() };
  }

  private async nameOf(userId: string) {
    return (await this.people([userId]))[0]?.name ?? 'ダチ';
  }

  private notify(to: string, groupId: string, n: { title: string; body: string }) {
    void this.push.notify(to, { ...n, url: `/moon?tab=dachi&group=${groupId}`, tag: `group-${groupId}` }).catch((e: unknown) => this.log.warn(`push failed: ${String(e)}`));
  }
}
