'use client';

import { useEffect, useState } from 'react';
import { AcHomeScene, type AcMember } from '@/components/acHome/AcHomeScene';
import { SAMPLE_AC_PEOPLE, sampleFigure } from '@/lib/acHome/personas';
import { AC_STAGES } from '@/lib/acHome/stages';

/**
 * /lab/ac-home — an AC home with the sample people, for checking the motion (no video: the painting's own flow) and the
 * brush scene effects at phone width (not linked from the app). ?p=<planet>; ?acfx=calm|rich|sparse|off picks the effect
 * density; ?acflow=off stops the painting's motion; ?living=off shows the painting as it was (no living painting).
 */
const COLOURS = ['#7fb8ff', '#ff7ab6', '#7ff3d1', '#ffcf6b', '#b48cff', '#ff8a5c', '#9ef07a', '#f4f1ff'];

export default function AcHomeLab() {
  const [p, setP] = useState<string | null>(null);
  const [off, setOff] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    setP(q.get('p') ?? 'moon');
    setOff(q.get('living') === 'off');
  }, []);
  if (!p) return <main className="h-svh bg-[#140f22]" />;
  const base = (AC_STAGES[p as keyof typeof AC_STAGES] ?? AC_STAGES.moon)!;
  const stage = off ? { ...base, living: undefined } : base;
  // client 2026-12-13 (ほかの惑星がミニキャラじゃなく等身大になっている): a crowd planet shows each sample person's planet
  // mini (/ac/sample/<planet>/), as the app does with the sample on — never their life-size persona picture
  const crowd = !!stage.figures && stage.figures !== 'fullsize';
  const members: AcMember[] = SAMPLE_AC_PEOPLE.map((s, i) => ({
    id: s.id,
    name: s.name,
    persona: crowd ? null : s.persona,
    figure: crowd ? sampleFigure(s.id, p) : null,
    dot: COLOURS[i % COLOURS.length],
  }));
  return (
    <main className="relative h-svh overflow-hidden bg-[#140f22]">
      <AcHomeScene stage={stage} members={members} onOpen={() => {}} testId="ac-home-lab" />
    </main>
  );
}
