import { HttpStatus, Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { deleteSeedVoices } from '../voice/elevenlabs';
import { and, desc, eq, gte, isNull, or, type SQL } from 'drizzle-orm';
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';
import { deletedKey } from '../auth/auth.guard';
import { BillingService } from '../billing/billing.service';
import { apiError } from '../common/errors';
import { AppConfig, CONFIG } from '../config';
import { Database } from '../db/db';
import {
  batiRooms,
  batiTalkMessages,
  bluenaSaves,
  pouchState,
  buddyMessages,
  buddyProfiles,
  callSessions,
  castChoices,
  continentSeen,
  dachiGroupMembers,
  dachiMessages,
  dachiRequests,
  deliveries,
  dmMessages,
  follows,
  itemMarks,
  jupiterReplies,
  lineVoices,
  mediaObjects,
  moonWorks,
  personHides,
  planetReplies,
  pushSubscriptions,
  radioMessages,
  saturnPlazaMembers,
  songs,
  spellBook,
  starEvents,
  userBlocks,
  users,
  workHides,
} from '../db/schema';
import type { KvStore } from '../infra/kv';
import { KV } from '../infra/tokens';
import { MediaService } from '../media/media.service';

/** the session guard refuses a deleted member's old sessions while they could still be alive */
export { deletedKey };

/**
 * client 2026-12-09 (アカウントをけす): the rows that go with the account. Only tables nothing else points at, so the
 * deletion never breaks another member's data. Every column naming the member is listed (both sides of a follow, a
 * block, a message): a message they sent to someone goes, and so does one sent to them.
 */
export const DELETE_PLAN: { name: string; table: PgTable; cols: PgColumn[] }[] = [
  { name: 'bati_talk_messages', table: batiTalkMessages, cols: [batiTalkMessages.userId] },
  { name: 'bati_rooms', table: batiRooms, cols: [batiRooms.userId] },
  { name: 'buddy_messages', table: buddyMessages, cols: [buddyMessages.userId] },
  { name: 'buddy_profiles', table: buddyProfiles, cols: [buddyProfiles.userId] },
  { name: 'dachi_messages', table: dachiMessages, cols: [dachiMessages.senderId, dachiMessages.recipientId, dachiMessages.peerId] },
  { name: 'dm_messages', table: dmMessages, cols: [dmMessages.senderId, dmMessages.recipientId] },
  { name: 'dachi_group_members', table: dachiGroupMembers, cols: [dachiGroupMembers.userId] },
  { name: 'dachi_requests', table: dachiRequests, cols: [dachiRequests.ownerId, dachiRequests.requesterId] },
  { name: 'follows', table: follows, cols: [follows.followerId, follows.followeeId] },
  { name: 'user_blocks', table: userBlocks, cols: [userBlocks.blockerId, userBlocks.blockedId] },
  { name: 'person_hides', table: personHides, cols: [personHides.userId, personHides.hiddenId] },
  { name: 'work_hides', table: workHides, cols: [workHides.userId] },
  { name: 'push_subscriptions', table: pushSubscriptions, cols: [pushSubscriptions.userId] },
  { name: 'item_marks', table: itemMarks, cols: [itemMarks.userId] },
  { name: 'cast_choices', table: castChoices, cols: [castChoices.userId] },
  { name: 'continent_seen', table: continentSeen, cols: [continentSeen.userId] },
  { name: 'spell_book', table: spellBook, cols: [spellBook.userId] },
  { name: 'line_voices', table: lineVoices, cols: [lineVoices.userId] },
  { name: 'saturn_plaza_members', table: saturnPlazaMembers, cols: [saturnPlazaMembers.userId] },
  { name: 'bluena_saves', table: bluenaSaves, cols: [bluenaSaves.userId] },
  // client 2026-12-13: the pouch's small state goes; work_purchases are money records and stay (like the ledgers)
  { name: 'pouch_state', table: pouchState, cols: [pouchState.userId] },
  { name: 'star_events', table: starEvents, cols: [starEvents.userId] },
  { name: 'radio_messages', table: radioMessages, cols: [radioMessages.userId] },
  { name: 'planet_replies', table: planetReplies, cols: [planetReplies.userId] },
  { name: 'jupiter_replies', table: jupiterReplies, cols: [jupiterReplies.userId] },
  { name: 'deliveries', table: deliveries, cols: [deliveries.fromUserId, deliveries.toUserId] },
  { name: 'call_sessions', table: callSessions, cols: [callSessions.callerId, callSessions.calleeId] },
];

/**
 * The member's own row, kept (the money records — mana ledger, payments, earnings — must be kept by law and point at
 * it) but emptied of everything that says who they were: name, mail address, pictures, voices, birthday, answers.
 * deletedAt hides them and their works everywhere (every public list already checks it).
 */
export function scrubbedUser(userId: string, now: Date) {
  const short = userId.replace(/-/g, '').slice(0, 12);
  return {
    deletedAt: now,
    email: `deleted-${short}@deleted.obolo.invalid`,
    handle: `deleted_${short}`,
    displayName: '（退会したメンバー）',
    nameReading: null,
    bio: '',
    lookJson: null,
    puniPicUrl: null,
    chibiPicUrl: null,
    planetFigures: null,
    kororinColour: null,
    kororinFace: null,
    kororinPic: null,
    butterflyUrl: null,
    jupiterBranches: null,
    birthdate: null,
    voiceSelfId: null,
    voiceSelfUrl: null,
    voiceBatiId: null,
    voiceBatiUrl: null,
    voiceBatiState: null,
    voiceKororinId: null,
    voiceKororinUrl: null,
    voiceId: null,
    invitedByName: null,
    invitedByMessage: null,
    cardToken: null,
    virtualAccountNo: null,
    neoForm: null,
    avatarUrl: null,
    batiFood: null,
    batiImageUrl: null,
    batiName: null,
    batisJson: null,
    // 半月編 (client 2026-12-11): the rank and the 中級 steps go too
    rank: null,
    halfStep: 0,
    halfNextAt: null,
    batiId: null,
    markNamesJson: null,
    onboardingJson: {},
    atelierJson: null,
    stripeSubscriptionId: null,
  } satisfies Partial<typeof users.$inferInsert>;
}

/** the member's own data, as a JSON download (GET /me/export) */
export type AccountExport = {
  format: 'obolo-export-1';
  exportedAt: string;
  profile: Record<string, unknown>;
  djBooth: unknown;
  voiceFix: unknown;
  works: { moon: unknown[]; songs: unknown[] };
  files: unknown[];
  dachiMessagesSent: unknown[];
  groups: unknown[];
  batiRooms: unknown[];
  batiTalks: unknown[];
  /** 半月編 (client 2026-12-11): the rank, the 中級 steps, {bati2}'s egg (its look and name are in profile.batisJson; the voice seeds are in files) */
  halfMoon: unknown;
};

const EXPORT_ROWS = 5000;
const DAY = 86400_000;

@Injectable()
export class AccountService {
  private readonly log = new Logger('Account');

  constructor(
    private readonly db: Database,
    @Inject(KV) private readonly kv: KvStore,
    @Inject(CONFIG) private readonly cfg: AppConfig,
    @Optional() private readonly billing?: BillingService,
    @Optional() private readonly media?: MediaService,
  ) {}

  /** everything that is the member's own (not other members' words), at most 5000 rows of each kind */
  async exportData(userId: string, now = new Date()): Promise<AccountExport> {
    const r = this.db.read;
    const [u] = await r.select().from(users).where(and(eq(users.id, userId), isNull(users.deletedAt)));
    if (!u) throw apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Account not found');
    const { stripeCustomerId: _c, stripeSubscriptionId: _s, cardToken: _t, virtualAccountNo: _v, ...profile } = u;
    const onboarding = (u.onboardingJson ?? {}) as Record<string, unknown>;
    const since = new Date(now.getTime() - 88 * DAY);
    const [moon, songRows, files, sent, groups, rooms, talks] = await Promise.all([
      r.select().from(moonWorks).where(eq(moonWorks.userId, userId)).orderBy(desc(moonWorks.createdAt)).limit(EXPORT_ROWS),
      r.select().from(songs).where(eq(songs.userId, userId)).limit(EXPORT_ROWS),
      r
        .select({ id: mediaObjects.id, kind: mediaObjects.kind, url: mediaObjects.url, mime: mediaObjects.mime, sizeBytes: mediaObjects.sizeBytes, createdAt: mediaObjects.createdAt })
        .from(mediaObjects)
        .where(and(eq(mediaObjects.userId, userId), isNull(mediaObjects.deletedAt)))
        .limit(EXPORT_ROWS),
      r.select().from(dachiMessages).where(and(eq(dachiMessages.senderId, userId), isNull(dachiMessages.deletedAt))).limit(EXPORT_ROWS),
      r.select().from(dachiGroupMembers).where(eq(dachiGroupMembers.userId, userId)).limit(EXPORT_ROWS),
      r.select().from(batiRooms).where(eq(batiRooms.userId, userId)).limit(EXPORT_ROWS),
      r.select().from(batiTalkMessages).where(and(eq(batiTalkMessages.userId, userId), gte(batiTalkMessages.createdAt, since))).limit(EXPORT_ROWS),
    ]);
    this.log.log(`export by ${userId.slice(0, 8)}…: ${moon.length + songRows.length} works, ${files.length} files, ${sent.length} messages, ${talks.length} bati lines`);
    return {
      format: 'obolo-export-1',
      exportedAt: now.toISOString(),
      profile,
      djBooth: onboarding.dj_booth ?? null,
      // client 2026-12-10: the mic's learned mendings (heard → chosen), as kept
      voiceFix: onboarding.voice_fix ?? null,
      works: { moon, songs: songRows },
      files,
      dachiMessagesSent: sent,
      groups,
      batiRooms: rooms,
      batiTalks: talks,
      // 半月編 H3: the three voice seeds' cards (the files are in the media list; this says which seed each belongs to)
      halfMoon: { rank: u.rank ?? (u.orderedAt ? 'new' : null), step: u.halfStep, nextAt: u.halfNextAt, half: onboarding.half ?? null, seeds: onboarding.half_seeds ?? null },
    };
  }

  /**
   * The account goes: (1) the subscription is cancelled first — a Stripe failure stops here, nothing is deleted;
   * (2) in one transaction the rows of DELETE_PLAN go and the member's row is emptied (scrubbedUser); (3) their files
   * are removed from storage; (4) every old session is refused from now on. Logged without the name or address.
   */
  async deleteAccount(userId: string, now = new Date()): Promise<{ deleted: true; rows: number; files: number; subscriptionCancelled: boolean }> {
    const [u] = await this.db.write.select({ id: users.id, deletedAt: users.deletedAt }).from(users).where(eq(users.id, userId));
    if (!u || u.deletedAt) throw apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Account not found');
    const { cancelled } = this.billing ? await this.billing.cancelForDeletion(userId) : { cancelled: false };
    const rows = await this.removeRows(userId, now);
    // client 2026-12-11: the member's voice made on ElevenLabs (voice seed, after joining) goes too — none: nothing happens
    const voices = await deleteSeedVoices(this.cfg.ELEVENLABS_API_KEY, userId);
    if (voices) this.log.log(`account ${userId.slice(0, 8)}…: ${voices} ElevenLabs voice(s) removed`);
    const files = this.media ? await this.media.removeAllOf(userId).catch((e: unknown) => (this.log.error(`files of a deleted account not removed: ${String(e)}`), 0)) : 0;
    await this.kv.set(deletedKey(userId), '1', (this.cfg.SESSION_TTL_DAYS + 1) * 86400);
    this.log.log(`account deleted ${userId.slice(0, 8)}…: ${rows} rows, ${files} files, subscription ${cancelled ? 'cancelled' : 'none'}`);
    return { deleted: true, rows, files, subscriptionCancelled: cancelled };
  }

  /** DELETE_PLAN + the emptied member row, in one transaction */
  protected async removeRows(userId: string, now: Date): Promise<number> {
    return this.db.write.transaction(async (tx) => {
      let n = 0;
      for (const step of DELETE_PLAN) {
        const where: SQL | undefined = step.cols.length === 1 ? eq(step.cols[0], userId) : or(...step.cols.map((c) => eq(c, userId)));
        const gone = await tx.delete(step.table).where(where).returning();
        n += gone.length;
      }
      await tx.update(users).set(scrubbedUser(userId, now)).where(eq(users.id, userId));
      return n;
    });
  }
}
