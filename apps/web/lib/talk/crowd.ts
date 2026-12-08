import type { TalkBeat, TalkMotion } from '@obolo/shared';

/**
 * client 2026-12-09 (演出つよめ): how a group's listeners react to a big moment of a lyric line — a surprise or a burst
 * makes them lean back, a happy slam or a shaky laugh makes them hop, a slow sad sentence makes them sway; an ordinary
 * sentence moves nobody (null). TalkScene staggers the others one after another. Pure: crowd.test.ts.
 */
export function crowdMotionOf(beat: Pick<TalkBeat, 'face' | 'in' | 'shape' | 'motion'>): TalkMotion | null {
  if (beat.face === 'surprised' || beat.shape === 'burst') return 'lean';
  if (beat.in === 'slam') return beat.face === 'smile' ? 'hop' : 'lean';
  if (beat.face === 'smile' && (beat.motion === 'hop' || beat.in === 'shake')) return 'hop';
  if (beat.face === 'sad' && beat.in === 'slow') return 'sway';
  return null;
}
