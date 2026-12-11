import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { afterLearning, canLearnHalf, halfOpenFor, halfState, type HalfBornBody, type HalfScene, type HalfState } from '@obolo/shared';
import { and, eq, isNull } from 'drizzle-orm';
import { apiError } from '../common/errors';
import { Database } from '../db/db';
import { users } from '../db/schema';
import { isTester } from '../users/tester';

/** onboarding_json.half (a JSON string, like dj_booth): HALF-S001's egg, the birth, and where to resume */
export const HALF_KEY = 'half';
type HalfJson = { egg?: 'winter' | 'summer'; born?: boolean; resume?: string | null };

export function readHalfJson(raw: string | undefined): HalfJson {
  if (!raw) return {};
  try {
    const j = JSON.parse(raw) as HalfJson;
    return {
      ...(j.egg === 'winter' || j.egg === 'summer' ? { egg: j.egg } : {}),
      ...(j.born ? { born: true } : {}),
      ...(typeof j.resume === 'string' ? { resume: j.resume } : {}),
    };
  } catch {
    return {};
  }
}

/** client 2026-12-11: the 半月編 is open by default (no members yet); HALF_OPEN=off closes it to all but the testers */
export function halfOpen(u: typeof users.$inferSelect): boolean {
  return halfOpenFor({ tester: isTester(u) }, process.env.HALF_OPEN);
}
function mustBeOpen(u: typeof users.$inferSelect) {
  if (!halfOpen(u)) throw apiError(HttpStatus.FORBIDDEN, 'HALF_CLOSED', 'The half-moon arc is not open yet');
}

const WHY: Record<string, [HttpStatus, string]> = {
  not_member: [HttpStatus.FORBIDDEN, 'ORDER_REQUIRED'],
  not_born: [HttpStatus.CONFLICT, 'HALF_NOT_BORN'],
  order: [HttpStatus.CONFLICT, 'HALF_ORDER'],
  wait: [HttpStatus.CONFLICT, 'HALF_WAIT'],
  done: [HttpStatus.CONFLICT, 'HALF_DONE'],
};

/**
 * 半月編 (story P06; shared/halfMoon.ts): the rank, the eight 中級 magics in order, and the 88-minute clock — counted
 * here, on the server's time (client decision 7). Learning never charges mana (the tutorial, M-R498): the magics'
 * own endpoints (H2〜H5) make the work with the trial flag; this only moves the step.
 */
@Injectable()
export class HalfService {
  private readonly log = new Logger('Half');

  constructor(private readonly db: Database) {}

  private async load(userId: string) {
    const [u] = await this.db.read.select().from(users).where(and(eq(users.id, userId), isNull(users.deletedAt)));
    if (!u) throw apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Account not found');
    return u;
  }

  private stateOf(u: typeof users.$inferSelect, now: Date): HalfState & { egg: 'winter' | 'summer' | null } {
    const h = readHalfJson(u.onboardingJson?.[HALF_KEY]);
    return { ...halfState({ orderedAt: u.orderedAt, rank: u.rank, halfStep: u.halfStep, halfNextAt: u.halfNextAt, born: h.born, resume: h.resume }, now), egg: h.egg ?? null };
  }

  private async saveJson(u: typeof users.$inferSelect, h: HalfJson, extra: Partial<typeof users.$inferInsert> = {}) {
    const json = { ...(u.onboardingJson ?? {}), [HALF_KEY]: JSON.stringify(h) };
    await this.db.write.update(users).set({ onboardingJson: json, updatedAt: new Date(), ...extra }).where(eq(users.id, u.id));
  }

  async get(userId: string, now = new Date()) {
    return this.stateOf(await this.load(userId), now);
  }

  /** HALF-S001: the egg chosen and {bati2} born (its look and name are kept by H1's companion code) */
  async born(userId: string, body: HalfBornBody, now = new Date()) {
    const u = await this.load(userId);
    mustBeOpen(u);
    const s = this.stateOf(u, now);
    if (!s.rank) throw apiError(HttpStatus.FORBIDDEN, 'ORDER_REQUIRED', 'Obolo Order only');
    const h = readHalfJson(u.onboardingJson?.[HALF_KEY]);
    if (h.born) return s; // once: the first choice stays
    await this.saveJson(u, { ...h, egg: body.egg, born: true });
    return this.get(userId, now);
  }

  /** a 中級 magic learned: in order, and 88 minutes after the one before (the first follows the birth at once) */
  async learned(userId: string, n: number, now = new Date()) {
    const u = await this.load(userId);
    mustBeOpen(u);
    const h = readHalfJson(u.onboardingJson?.[HALF_KEY]);
    const row = { orderedAt: u.orderedAt, rank: u.rank, halfStep: u.halfStep, halfNextAt: u.halfNextAt, born: h.born };
    // the same step sent twice (a retry): already learned, nothing changes
    if (n === u.halfStep && n > 0) return this.stateOf(u, now);
    const ok = canLearnHalf(row, n, now);
    if (!ok.ok) {
      const [status, code] = WHY[ok.why];
      throw apiError(status, code, `Half step ${n}: ${ok.why}`);
    }
    const next = afterLearning(n, now);
    await this.saveJson(u, { ...h, resume: null }, { halfStep: next.halfStep, halfNextAt: next.halfNextAt, ...(next.rank ? { rank: next.rank } : {}) });
    this.log.log(`half ${userId.slice(0, 8)}…: step ${n}${next.rank ? ' → half moon' : ''}`);
    return this.get(userId, now);
  }

  /** where a scene was left (null: none) */
  async resume(userId: string, scene: HalfScene | null, now = new Date()) {
    const u = await this.load(userId);
    await this.saveJson(u, { ...readHalfJson(u.onboardingJson?.[HALF_KEY]), resume: scene });
    return this.get(userId, now);
  }

  /** the review page: the wait over now (testers only) */
  async skipWait(userId: string, now = new Date()) {
    const u = await this.load(userId);
    if (!isTester(u)) throw apiError(HttpStatus.FORBIDDEN, 'NOT_TESTER', 'Testers only');
    await this.db.write.update(users).set({ halfNextAt: null, updatedAt: new Date() }).where(eq(users.id, userId));
    return this.get(userId, now);
  }
}
