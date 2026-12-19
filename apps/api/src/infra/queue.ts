import { Logger } from '@nestjs/common';
import { Queue } from 'bullmq';
import { scopedHandler } from '../wallet/cost-scope';
import { createRedis } from './kv';

/**
 * Background job queue (scale decision: heavy work goes through a queue).
 * - "inline": runs the handler in-process right after the request (demo / low traffic).
 * - "bullmq": pushes to Redis; `apps/api/dist/worker.js` (a separate Cloud Run service or
 *   GPU worker pool later) consumes it. Handlers are identical in both modes.
 */
export type JobName = 'buddy.summarize' | 'jobs.run' | 'voice.line' | 'bati.paint' | 'bati.repaint' | 'bati.faces' | 'bati.lines' | 'talk.look' | 'voice.bati' | 'look.chibi' | 'look.figures' | 'look.mvposes' | 'look.ship' | 'look.mini' | 'look.rider' | 'look.persona' | 'look.head3d' | 'look.chatposes' | 'song.title';

export interface JobPayloads {
  'buddy.summarize': { userId: string };
  /** a row of the jobs table (song, story MV, MV lyrics — JobsService) */
  'jobs.run': { jobId: string };
  /** a story line voiced with the member's names in it (LineVoiceService) */
  /** the Bati painted as soon as the favourite food is said (LookService.paintBati) */
  'bati.paint': { userId: string; origin: string };
  /** the egg's plain body stood in: painted again a little later (story chat, generation test 2) */
  'bati.repaint': { userId: string; origin: string };
  /** the expressions drawn again after the Bati was dressed up in its room (LookService.batiFaces) */
  'bati.faces': { userId: string; origin: string };
  /** a rare {bati}'s fixed story lines rewritten once at its birth (M-R217) */
  'bati.lines': { userId: string; batiId: string };
  /** M-R232〜M-R235: the talk's expressions and blink / mouth parts of a decided look, and (client 2026-11-25) your own look's chibi and back view (LookService.talkLook) */
  'talk.look': { userId: string; origin: string; who: 'me' | 'bati' };
  /** M-R262: the old name of 'look.figures' (a task still in a queue makes the figures of the look worn now) */
  'look.chibi': { userId: string; origin: string };
  /**
   * client 2026-11-25: the member's figures of one look on every home planet (the Saturn chibi and ball, the seven planets'
   * chibis; PlanetFiguresService.make). `look`: the look they are for (the one worn now when not given); `paid`: the
   * profile look change that paid for them (its costs are that making's), none = absorbed (the first look, the backfill)
   */
  'look.figures': { userId: string; origin: string; look?: string; paid?: { kind: 'profileLook'; job: string } };
  /** M-R398 (client 2026-12-02): the Saturn MV's pose pictures of the look confirmed on day 2 (MvPosesService); `paid`: as 'look.figures' */
  'look.mvposes': { userId: string; origin: string; look?: string; paid?: { kind: 'profileLook'; job: string } };
  'look.ship': { userId: string; origin: string; look?: string; paid?: { kind: 'profileLook'; job: string } };
  'look.mini': { userId: string; origin: string; look?: string; paid?: { kind: 'profileLook'; job: string } };
  'look.rider': { userId: string; origin: string; look?: string; paid?: { kind: 'profileLook'; job: string } };
  'look.persona': { userId: string; origin: string; look?: string; paid?: { kind: 'profileLook'; job: string } };
  /** the member's 3D head of a confirmed look (Head3dService, behind HEAD3D) */
  'look.head3d': { userId: string; origin: string; look: string };
  /** client 2026-12-13: a person's three chat poses for a 演出 style (ChatPosesService; paid by the style purchase) */
  'look.chatposes': { userId: string; origin: string; look: string; style: import('@obolo/shared').ChatPoseStyle };
  /** M-R246: the member's own voice model made from the day-2 recording (BatiVoiceService; M-R342: not {bati}'s voice) */
  'voice.bati': { userId: string; url: string; text?: string };
  /**
   * client 2026-11-25 (Mercury): a song's title read in its maker's own voice and kept (SongTitleVoiceService). `text`: the
   * title to read (the song's own when not given: a post may fly under another); `paid`: the paid song making it is part
   * of (its costs are that making's), none = absorbed ('titleVoice')
   */
  'song.title': { userId: string; songId: string; origin: string; text?: string; paid?: { kind: 'song' | 'songPremium'; job?: string } };
  'voice.line': { userId: string; hash: string; origin: string; who: string; act?: string; text: string; spec: import('@obolo/shared').StoryVoiceSpec; brief: string; model: string; tempo: number; pace?: number };
}

export type JobHandler<N extends JobName> = (payload: JobPayloads[N]) => Promise<void>;

export interface JobQueue {
  enqueue<N extends JobName>(name: N, payload: JobPayloads[N], opts?: { dedupeKey?: string }): Promise<void>;
  register<N extends JobName>(name: N, handler: JobHandler<N>): void;
  getHandler(name: string): JobHandler<JobName> | undefined;
  close(): Promise<void>;
}

export const QUEUE_NAME = 'obolo-jobs';

export class InlineQueue implements JobQueue {
  private readonly log = new Logger('InlineQueue');
  private readonly handlers = new Map<JobName, JobHandler<JobName>>();
  private readonly running = new Set<string>();
  register<N extends JobName>(name: N, handler: JobHandler<N>) {
    this.handlers.set(name, scopedHandler(name, handler) as JobHandler<JobName>);
  }
  getHandler(name: string) {
    return this.handlers.get(name as JobName);
  }
  async enqueue<N extends JobName>(name: N, payload: JobPayloads[N], opts?: { dedupeKey?: string }) {
    const h = this.handlers.get(name);
    if (!h) throw new Error(`No handler for ${name}`);
    const key = opts?.dedupeKey;
    if (key && this.running.has(key)) return;
    if (key) this.running.add(key);
    setImmediate(() => {
      h(payload)
        .catch((err) => this.log.error(`job ${name} failed: ${String(err)}`))
        .finally(() => key && this.running.delete(key));
    });
  }
  async close() {}
}

export class BullQueue implements JobQueue {
  private readonly queue: Queue;
  private readonly handlers = new Map<JobName, JobHandler<JobName>>();
  constructor(redisUrl: string) {
    this.queue = new Queue(QUEUE_NAME, { connection: createRedis(redisUrl) });
  }
  /** Handlers are registered everywhere but only executed by the worker process (src/worker.ts). */
  register<N extends JobName>(name: N, handler: JobHandler<N>) {
    this.handlers.set(name, scopedHandler(name, handler) as JobHandler<JobName>);
  }
  getHandler(name: string) {
    return this.handlers.get(name as JobName);
  }
  async enqueue<N extends JobName>(name: N, payload: JobPayloads[N], opts?: { dedupeKey?: string }) {
    await this.queue.add(name, payload, {
      jobId: opts?.dedupeKey,
      removeOnComplete: 1000,
      removeOnFail: 5000,
      attempts: 3,
      backoff: { type: 'exponential', delay: 5000 },
    });
  }
  async close() {
    await this.queue.close();
  }
}

/**
 * Cloud Tasks (client decision 2026-10-09, for scale on Cloud Run): every job becomes a task that
 * calls this API back (POST {target}/internal/jobs/{name}, signed with an OIDC token of the runtime
 * service account), so the work runs inside a request — Cloud Run gives it CPU and up to the request
 * timeout, scales out with the queue, and retries if an instance is lost. The receiving side is
 * InternalJobsController.
 */
export class CloudTasksQueue implements JobQueue {
  private readonly log = new Logger('CloudTasks');
  private readonly handlers = new Map<JobName, JobHandler<JobName>>();
  constructor(private readonly o: { queue: string; target: string; invoker: string; deadlineSeconds: number }) {}
  register<N extends JobName>(name: N, handler: JobHandler<N>) {
    this.handlers.set(name, scopedHandler(name, handler) as JobHandler<JobName>);
  }
  getHandler(name: string) {
    return this.handlers.get(name as JobName);
  }
  private async token(): Promise<string> {
    const res = await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token', { headers: { 'Metadata-Flavor': 'Google' } });
    if (!res.ok) throw new Error(`metadata token ${res.status}`);
    return ((await res.json()) as { access_token: string }).access_token;
  }
  async enqueue<N extends JobName>(name: N, payload: JobPayloads[N], opts?: { dedupeKey?: string }) {
    const url = `${this.o.target.replace(/\/$/, '')}/internal/jobs/${name}`;
    const task: Record<string, unknown> = {
      httpRequest: {
        httpMethod: 'POST',
        url,
        headers: { 'content-type': 'application/json' },
        body: Buffer.from(JSON.stringify(payload)).toString('base64'),
        oidcToken: { serviceAccountEmail: this.o.invoker, audience: this.o.target },
      },
      dispatchDeadline: `${this.o.deadlineSeconds}s`,
    };
    // a dedupe key becomes the task name (Cloud Tasks refuses a second task with the same name)
    if (opts?.dedupeKey) task.name = `${this.o.queue}/tasks/${opts.dedupeKey.replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 400)}-${Math.floor(Date.now() / 60_000)}`;
    const res = await fetch(`https://cloudtasks.googleapis.com/v2/${this.o.queue}/tasks`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${await this.token()}` },
      body: JSON.stringify({ task }),
    });
    if (res.status === 409) return; // already queued (dedupe)
    if (!res.ok) {
      const text = (await res.text()).slice(0, 300);
      this.log.error(`enqueue ${name} failed ${res.status}: ${text}`);
      throw new Error(`Cloud Tasks ${res.status}`);
    }
  }
  async close() {}
}
