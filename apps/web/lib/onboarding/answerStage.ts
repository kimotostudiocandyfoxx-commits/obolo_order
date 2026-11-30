/**
 * Client playtest 2026-11-29: once the member's look exists, a voice answer is given on the Moon — the water-bowl
 * terrace (s/moon-bowl, shot 'answer-moon' in shots.ts) with their own cut-out look standing in it — instead of their
 * look pasted big over whatever picture was behind (often OBOLON's). Before the look exists (day 1's name, day 2 until
 * it is made) nothing changes.
 *
 * The Moon is laid OVER the stage, never put in its place: the still, the motion, the cast behind stay as they were, so
 * when the answer is sent and the step moves on, the Moon lifts and the picture before is back exactly as it was.
 */

/** the steps answered by voice: the food (egg) and a voice choice (the names are typed; a choice of buttons or pictures
 * is tapped — those no longer bring the member's look up big either) */
export const isVoiceAnswer = (step: { t: string; voice?: unknown } | undefined) => !!step && (step.t === 'egg' || (step.t === 'choice' && !!step.voice));

export interface AnswerStageInput {
  /** the step on screen now */
  step: { t: string; voice?: unknown } | undefined;
  /** the member's look as a picture (none: day 1, or day 2 before it is made) */
  look: string | null | undefined;
  /** the look is made by this point of the story */
  lookMade: boolean;
}

/** the picture to answer on: 'answer-moon' while a voice answer waits after the look exists, else null (the stage as is) */
// (whoever stands on the stage when the question is asked — OBOLON before 「好きな食べ物は？」 — steps back behind the
// Moon while the member answers, and is there again once the answer is sent)
export function answerStage({ step, look, lookMade }: AnswerStageInput): 'answer-moon' | null {
  if (!isVoiceAnswer(step)) return null;
  // client playtest 2026-11-30: the favourite food is said with the member's own egg on the screen (day 2 puts the egg
  // they chose up before the egg step), not their look on the Moon
  if (step?.t === 'egg') return null;
  if (!look || !lookMade) return null;
  return 'answer-moon';
}
