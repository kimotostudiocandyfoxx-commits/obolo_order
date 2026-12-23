import { createHash } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { MEMBER_COLOR_IDS } from '@obolo/core-types';
import type { CoreConfig } from '../config';
import type { Db } from '../db/db';
import { media, users } from '../db/schema';
import { CoreError } from '../errors';
import { uuidv7 } from '../ids';
import type { MediaBackend } from '../media/backend';
import { mediaUrl } from '../works/mapping';
import { figureOpen } from './service';
import { compositeRobe, type Rgba } from './robeRepaint';

/**
 * ROBE REPAINT (stage 3B round 4). After the member confirms colour + style, the image model repaints the finished figure once (about 3.5 yen); only the ROBE of that picture is
 * composited over the original figure (robeRepaint.ts: registration, robe mask from the original, face / hands protected, feathered; every pixel outside the mask stays the original byte).
 * The figure stays the base: a variant is a second file next to it, never a replacement, and each (colour, style) is made at most once per figure. A refused / failed / unregistered
 * repaint leaves nothing behind and the web falls back to the code recolour. Flag-off by default, behind the figure kill switch.
 */
export interface RobeRepainter {
  readonly name: string;
  /** the whole figure repainted (any picture format, any size, flat on white) */
  repaint(figure: Buffer, color: string, style: string, opts?: { signal?: AbortSignal }): Promise<{ image: Buffer; yen: number; seconds: number }>;
}
export interface RobeOps {
  /** decode to straight RGBA; with w and h the picture is resized to exactly that, else the longest side is at most 1024 */
  decode(buf: Buffer, w?: number, h?: number): Promise<Rgba>;
  encodeWebp(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number): Promise<Buffer>;
}
export type RobeCfg = Pick<CoreConfig, 'FACE_PHOTO_ENABLED' | 'LEGAL_GATE_L1_L12_PASSED' | 'FACE_FIGURE_ENABLED' | 'ROBE_REPAINT_ENABLED' | 'ROBE_REPAINT_MAX_PER_FIGURE' | 'ROBE_REPAINT_USER_CAP_YEN' | 'ROBE_REPAINT_TOTAL_CAP_YEN' | 'MEDIA_PUBLIC_BASE' | 'FIGURE_TIMEOUT_SECONDS'>;
export interface RobeDeps { db: Db; cfg: RobeCfg; clock: () => Date; backend: MediaBackend; repainter: RobeRepainter | null; ops: RobeOps | null; log?: (l: Record<string, unknown>) => void }
export type RobeState = 'idle' | 'running' | 'ready' | 'failed';
export interface RobeStatus { state: RobeState; url: string | null; color: string; style: string; reason?: string }

export const robeRepaintOpen = (cfg: Pick<CoreConfig, 'FACE_PHOTO_ENABLED' | 'LEGAL_GATE_L1_L12_PASSED' | 'FACE_FIGURE_ENABLED' | 'ROBE_REPAINT_ENABLED'>, wired: boolean): boolean => cfg.ROBE_REPAINT_ENABLED && figureOpen(cfg, wired);
export const robeVariantKey = (figureKey: string, color: string, style: string): string => figureKey.replace(/fig\.webp$/, `fig-${color}-${style}.webp`);
const STYLES = ['whitish', 'full'];
const running = new Map<string, Promise<void>>();

/** the variant's public url when this member has one for their CURRENT colour + style on their CURRENT figure (own / public profile DTOs) */
export function robeFigureUrlOf(r: { figureVersion?: number | null; robeFigure?: { v: number; done: Record<string, string> } | null; memberColor?: string | null; robeStyle?: string | null }, mediaBase: string): string | null {
  const k = r.memberColor && r.robeStyle ? r.robeFigure?.done[`${r.memberColor}.${r.robeStyle}`] : null;
  return k && r.robeFigure?.v === r.figureVersion ? mediaUrl(mediaBase, k) : null;
}

export async function robeStatus(d: RobeDeps, userId: string, color: string, style: string): Promise<RobeStatus> {
  const [u] = await d.db.select().from(users).where(eq(users.id, userId)).limit(1);
  const k = `${userId}|${color}.${style}`;
  const key = u?.robeFigure && u.robeFigure.v === u.figureVersion ? u.robeFigure.done[`${color}.${style}`] : null;
  if (key) return { state: 'ready', url: mediaUrl(d.cfg.MEDIA_PUBLIC_BASE, key), color, style };
  return { state: running.has(k) ? 'running' : 'idle', url: null, color, style };
}

/** starts (or reports) the repaint of the member's figure in this colour + style. Throws CoreError for caps / state; the work itself runs in the background (`done`). */
export async function startRobeRepaint(d: RobeDeps, userId: string, color: string, style: string): Promise<{ started: boolean; status: RobeStatus; done: Promise<void> }> {
  if (!(MEMBER_COLOR_IDS as readonly string[]).includes(color) || !STYLES.includes(style)) throw new CoreError('BAD_REQUEST', 'Invalid colour or style', undefined, { field: 'color', reason: 'invalid' });
  const k = `${userId}|${color}.${style}`;
  const [u] = await d.db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!u) throw new CoreError('UNAUTHENTICATED', 'Login required');
  if (!u.figureKey || u.figureVersion == null) throw new CoreError('STATE_CONFLICT', 'No figure yet', undefined, { field: 'figure', reason: 'figure_required' });
  const have = u.robeFigure && u.robeFigure.v === u.figureVersion ? u.robeFigure : null;
  if (have?.done[`${color}.${style}`]) return { started: false, status: { state: 'ready', url: mediaUrl(d.cfg.MEDIA_PUBLIC_BASE, have.done[`${color}.${style}`]), color, style }, done: Promise.resolve() };
  const live = running.get(k);
  if (live) return { started: false, status: { state: 'running', url: null, color, style }, done: live };
  if (Object.keys(have?.done ?? {}).length >= d.cfg.ROBE_REPAINT_MAX_PER_FIGURE) throw new CoreError('RATE_LIMITED', 'Repaint limit reached for this figure', undefined, { field: 'job', reason: 'figure_limit' });
  if ((have?.yen ?? 0) + 5 > d.cfg.ROBE_REPAINT_USER_CAP_YEN) throw new CoreError('RATE_LIMITED', 'Repaint budget used up', undefined, { field: 'job', reason: 'user_cap' });
  const [spent] = await d.db.select({ y: sql<number>`coalesce(sum(((${users.robeFigure}->>'yen'))::numeric), 0)::float` }).from(users);
  if ((spent?.y ?? 0) + (running.size + 1) * 5 > d.cfg.ROBE_REPAINT_TOTAL_CAP_YEN) throw new CoreError('RATE_LIMITED', 'Repaint budget used up', undefined, { field: 'job', reason: 'total_cap' });
  const figureKey = u.figureKey, version = u.figureVersion;
  const p = (async () => {
    const ac = new AbortController(), timer = setTimeout(() => ac.abort(), d.cfg.FIGURE_TIMEOUT_SECONDS * 1000);
    try {
      const figure = await d.backend.getObject?.(figureKey).catch(() => null);
      if (!figure) return;
      const r = await d.repainter!.repaint(figure, color, style, { signal: ac.signal });
      const orig = await d.ops!.decode(figure, 512, 768), rep = await d.ops!.decode(r.image);
      const c = compositeRobe(orig, rep);
      const key = robeVariantKey(figureKey, color, style);
      if (!c) { d.log?.({ msg: 'robe repaint refused', reason: 'registration' }); await addYen(d, userId, version, r.yen); return; }
      const webp = await d.ops!.encodeWebp(c.out, 512, 768);
      await d.backend.putObject(key, webp, 'image/webp');
      const now = d.clock();
      await d.db.transaction(async (tx) => {
        await tx.insert(media).values({ id: uuidv7(now.getTime()), ownerId: userId, kind: 'image', mime: 'image/webp', bytes: webp.length, sha256: createHash('sha256').update(webp).digest('hex'), storageKey: key, state: 'ready', meta: { mime: 'image/webp', width: 512, height: 768 } as never });
        const [cur] = await tx.select().from(users).where(eq(users.id, userId)).for('update').limit(1);
        const base = cur?.robeFigure && cur.robeFigure.v === cur.figureVersion ? cur.robeFigure : { v: cur?.figureVersion ?? version, done: {}, yen: 0 };
        if (cur?.figureVersion !== version) return; // the figure was made again meanwhile: this variant belongs to the old one
        await tx.update(users).set({ robeFigure: { v: version, done: { ...base.done, [`${color}.${style}`]: key }, yen: base.yen + r.yen }, updatedAt: now }).where(eq(users.id, userId));
      });
      d.log?.({ msg: 'robe repaint ready', iou: c.stats.iou, coverage: c.stats.coverage, seconds: r.seconds });
    } catch (e) {
      d.log?.({ msg: 'robe repaint failed', name: (e as Error).name });
    } finally {
      clearTimeout(timer);
    }
  })().finally(() => void running.delete(k));
  running.set(k, p);
  return { started: true, status: { state: 'running', url: null, color, style }, done: p };
}

async function addYen(d: RobeDeps, userId: string, version: number, yen: number): Promise<void> {
  await d.db.transaction(async (tx) => {
    const [cur] = await tx.select().from(users).where(eq(users.id, userId)).for('update').limit(1);
    if (!cur || cur.figureVersion !== version) return;
    const base = cur.robeFigure && cur.robeFigure.v === version ? cur.robeFigure : { v: version, done: {}, yen: 0 };
    await tx.update(users).set({ robeFigure: { ...base, yen: base.yen + yen } }).where(eq(users.id, userId));
  }).catch(() => undefined);
}
