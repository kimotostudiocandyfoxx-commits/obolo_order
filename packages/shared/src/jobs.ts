import { z } from 'zod';
import type { MvProjectView } from './mv';
import type { SongView } from './types';
import type { GameView } from './craft';

/**
 * Long work done in the background (2026-10-09: 受付 → 順番に処理 → できたら通知): the app starts
 * it, polls GET /jobs/:id, and gets a push when it is done.
 */
/** R17: 'song-split' — a finished song split on our GPU (vocal / instrumental, line times; the member's voice) when a change first needs it */
/** R18: 'song-voice' — 君の声にする魔法 (paid): split when never split, then sung in the member's own voice */
/**
 * M-R407 (client 2026-12-04): 'song-feat' — the day-5 song sung again by KIMORIN⭐︎ (feat. KIMORIN⭐︎), a second song
 * with the same lyrics, music and jacket, made in the background after 〔歌ってもらう〕. TODO(mana): not charged yet (the
 * story session proposes no mana and not counted in the first trip; the client postponed the mana numbers)
 */
export type JobKind = 'song' | 'mv-story' | 'mv-lyrics' | 'demo' | 'game' | 'mv-edit' | 'song-split' | 'song-voice' | 'song-feat';

/** M-R407: what a KIMORIN⭐︎ version's title is shown with (its own song row: 「<title> feat. KIMORIN⭐︎」) */
export const FEAT_KIMORIN = 'feat. KIMORIN⭐︎';
export const featKimorinTitle = (title: string) => (title.includes(FEAT_KIMORIN) ? title : `${title} ${FEAT_KIMORIN}`.slice(0, 120));

/** M-R253 §4: a review stand-in job (no AI): it takes `seconds`, the first `failTimes` tries fail (to show the re-try) */
export const DemoJobBody = z.object({ seconds: z.number().int().min(3).max(240), failTimes: z.number().int().min(0).max(2).default(0) });
export type DemoJobBody = z.infer<typeof DemoJobBody>;

export interface JobView {
  id: string;
  kind: JobKind;
  status: 'queued' | 'running' | 'done' | 'failed';
  /** where the work is: warming (the GPU studio wakes up) | singing | painting | lyrics */
  stage: string | null;
  result: { song?: SongView; mv?: MvProjectView; demo?: { seconds: number }; /** client 2026-11-25: a game built (its face) */ game?: GameView } | null;
  errorCode: string | null;
  error: string | null;
  createdAt: string;
  /** M-R253 §4: when it should be done (an estimate from the kind, recent real times and the queue); null = not timed */
  etaAt?: string | null;
  /** when this try started */
  startedAt?: string | null;
  /** tries so far (a failure is tried again automatically, up to JOB_MAX_ATTEMPTS) */
  attempts?: number;
  /** the time was moved on: {bati} says it first (「ごめん、あと1分だけ」) */
  late?: boolean;
  /** a try failed and it is being made again (no error words on screen: {bati} apologises) */
  retrying?: boolean;
}
