'use client';

import { AfterStep, type AfterWhat } from '@/components/after/AfterScreens';
import type { L2What } from '@/lib/onboarding/lap2';
import type { LessonApi } from '@/lib/onboarding/lessonApi';
import type { StoryVars } from '@/lib/onboarding/script';
import { L2Screen } from './L2Screen';

/**
 * One { t: 'l2', what } screen: the days after joining (components/after), else the script's panel (L2Screen).
 * Whatever it decides comes back as answers for the story's branches and the saved chapter. M-R408 (client
 * 2026-12-04): the old second journey's makers were removed with the second journey.
 */
export function L2Step({
  what,
  vars: v,
  answers,
  lessonApi,
  fill,
  onDone,
}: {
  what: L2What;
  vars: StoryVars;
  answers: Record<string, string>;
  lessonApi?: LessonApi;
  fill: (s: string) => string;
  onDone: (a: Record<string, string>) => void;
}) {
  // the days after joining (lib/onboarding/after.ts)
  if (what.startsWith('m-')) return <AfterStep what={what as AfterWhat} vars={v} answers={answers} lessonApi={lessonApi} onDone={onDone} />;
  return <L2Screen what={what} fill={fill} onDone={onDone} />;
}
