'use client';

import { useEffect, useState } from 'react';
import { AcHomeScene, type AcMember } from '@/components/acHome/AcHomeScene';
import { SAMPLE_AC_PEOPLE } from '@/lib/acHome/personas';
import { AC_STAGES } from '@/lib/acHome/stages';

/**
 * /lab/ac-home — an AC home with the sample people, for checking the motion (no video: the painting's own flow) and the
 * brush scene effects at phone width (not linked from the app). ?p=<planet>; ?acfx=calm|rich|sparse|off picks the effect
 * density; ?acflow=off stops the painting's motion.
 */
const COLOURS = ['#7fb8ff', '#ff7ab6', '#7ff3d1', '#ffcf6b', '#b48cff', '#ff8a5c', '#9ef07a', '#f4f1ff'];

export default function AcHomeLab() {
  const [p, setP] = useState<string | null>(null);
  useEffect(() => setP(new URLSearchParams(location.search).get('p') ?? 'moon'), []);
  if (!p) return <main className="h-svh bg-[#140f22]" />;
  const stage = (AC_STAGES[p as keyof typeof AC_STAGES] ?? AC_STAGES.moon)!;
  const members: AcMember[] = SAMPLE_AC_PEOPLE.map((s, i) => ({
    id: s.id,
    name: s.name,
    persona: stage.figures && stage.figures !== 'fullsize' ? null : s.persona,
    fallback: s.persona.stand.src,
    figure: s.persona.stand.src,
    dot: COLOURS[i % COLOURS.length],
  }));
  return (
    <main className="relative h-svh overflow-hidden bg-[#140f22]">
      <AcHomeScene stage={stage} members={members} onOpen={() => {}} testId="ac-home-lab" />
    </main>
  );
}
