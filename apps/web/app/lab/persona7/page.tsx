'use client';

import { useEffect, useState } from 'react';
import { LookGacha } from '@/components/look/LookGacha';
import { getApi } from '@/lib/api';
import { DEMO_INVITE_CODE } from '@/lib/api/demo';
import { useAuth } from '@/lib/auth';
import { DAY2 } from '@/lib/onboarding/day2';

/**
 * client 2026-12-13 — persona v7 at the Moon Day 2 profile step, on its own (demo mode only, not linked from the app):
 * the real LookGacha with Day 2's own lines and the demo API in generation 'p7' — the face on the water, the colour,
 * the 8 personas streaming, the set toggle, the accent, the face item, 決定. The demo's personas are the lab's synthetic
 * people (public/look/p7/demo). Used by the recorded walk-through (scripts/persona7/walk.mjs).
 */
const NAME = 'あなた';
/** the in-browser demo (no API configured): the only place this page runs */
const isDemoMode = () => !(process.env.NEXT_PUBLIC_API_URL ?? '').trim();
type Line = { t: 'say'; who: string; text: string };
const say = (l: Line) => ({ name: l.who, text: l.text.replace(/\{name\}/g, NAME) });

export default function Persona7Lab() {
  const { me, signIn } = useAuth();
  const [ready, setReady] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  useEffect(() => {
    if (!isDemoMode()) return;
    if (me) return setReady(true);
    void getApi()
      .acceptInvite(DEMO_INVITE_CODE, NAME, 2000)
      .then((r) => {
        signIn(r.token, r.user);
        setReady(true);
      })
      .catch(() => undefined);
  }, [me, signIn]);
  const step = DAY2.find((s) => s.t === 'gacha') as unknown as Record<'camera' | 'noCamera' | 'words' | 'colour' | 'planet' | 'spell' | 'pick', Line> | undefined;
  if (!isDemoMode()) return <main className="p-8 text-white">demo only</main>;
  if (!ready || !step) return <main className="min-h-svh bg-black" />;
  if (done)
    return (
      <main className="flex min-h-svh flex-col items-center justify-center bg-black text-amber-50" data-testid="p7-lab-done">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={done} alt="" className="max-h-[80svh] object-contain" />
        <p className="mt-3 tracking-widest">この姿で、生きていく</p>
      </main>
    );
  return (
    <main className="relative h-svh w-full overflow-hidden bg-black">
      <LookGacha
        lines={{ camera: say(step.camera), noCamera: say(step.noCamera), words: say(step.words), colour: say(step.colour), planet: say(step.planet), spell: say(step.spell), pick: say(step.pick) }}
        onChooseForm={async () => undefined}
        onDone={(url) => setDone(url)}
      />
    </main>
  );
}
