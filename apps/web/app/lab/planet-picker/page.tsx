'use client';

import { useEffect, useMemo, useState } from 'react';
import { AcHomeScene, type AcMember } from '@/components/acHome/AcHomeScene';
import { BrushUi } from '@/components/brushui';
import { PlanetPicker } from '@/components/planetPicker/PlanetPicker';
import { SkyPlanetSpot } from '@/components/planetPicker/SkyPlanetSpot';
import { Warp, type WarpFrom } from '@/components/player/stage';
import { SAMPLE_AC_PEOPLE, sampleFigure } from '@/lib/acHome/personas';
import { AC_STAGES, type AcPlace } from '@/lib/acHome/stages';
import { cosmosAfterHere } from '@/lib/cosmosAfter';
import { DEMO_NEWS, PICKER_INK, PICKER_PLANETS, openPlanets, planetPicture, type PickerPlanet } from '@/lib/planetPicker/config';
import { STAGE } from '@/lib/player/stage';

/**
 * /lab/planet-picker — the sky planet picker on a home (client 2026-12-16; not linked from the app). Tap the planet in
 * the sky → the ring of nine planets; swipe; 〔ここへ行く〕 warps (the planets' own warp, components/player/stage Warp)
 * and, here in the lab, the home behind becomes that planet's.
 *   ?p=<planet> the home (default saturn) · ?open=all | saturn,jupiter,… which planets the story has opened
 *   (default: all — 〔コスモス後〕) · ?auto=1 opens the picker at once (for the recordings) · ?slow=0.1 slow motion
 */
const COLOURS = ['#7fb8ff', '#ff7ab6', '#7ff3d1', '#ffcf6b', '#b48cff', '#ff8a5c', '#9ef07a', '#f4f1ff'];
const isPlanet = (v: string | null): v is PickerPlanet => !!v && (PICKER_PLANETS as readonly string[]).includes(v);

export default function PlanetPickerLab() {
  const [p, setP] = useState<PickerPlanet | null>(null);
  const [opened, setOpened] = useState<readonly string[] | 'all'>('all');
  const [from, setFrom] = useState<{ x: number; y: number; r: number } | null>(null);
  const [show, setShow] = useState(false);
  const [slow, setSlow] = useState(1);
  const [warp, setWarp] = useState<{ to: PickerPlanet; from: WarpFrom | null } | null>(null);
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const home = q.get('p');
    setP(isPlanet(home) ? home : 'saturn');
    const o = q.get('open');
    setOpened(!o || o === 'all' || cosmosAfterHere() ? 'all' : o.split(','));
    if (q.get('auto') === '1') setShow(true);
    const sl = Number(q.get('slow'));
    if (sl > 0 && sl <= 1) setSlow(sl);
  }, []);
  const open = useMemo(() => openPlanets(opened), [opened]);
  if (!p) return <main className="h-svh bg-[#140f22]" />;
  const stage = (AC_STAGES[p as AcPlace] ?? AC_STAGES.saturn)!;
  const crowd = !!stage.figures && stage.figures !== 'fullsize';
  const members: AcMember[] = SAMPLE_AC_PEOPLE.map((s, i) => ({ id: s.id, name: s.name, persona: crowd ? null : s.persona, figure: crowd ? sampleFigure(s.id, p) : null, dot: COLOURS[i % COLOURS.length] }));
  const go = (to: PickerPlanet, rect: DOMRect | null) => {
    setWarp({ to, from: rect ? { x: rect.left, y: rect.top, w: rect.width, h: rect.height } : null });
    // the warp's dive (650 ms), then the place: in the app this is router.push(hrefOf(to)); here the home changes
    setTimeout(() => {
      setShow(false);
      setFrom(null);
      setP(to);
      history.replaceState(null, '', `?p=${to}${opened === 'all' ? '' : `&open=${opened.join(',')}`}`);
      setTimeout(() => setWarp(null), 400);
    }, 650);
  };
  return (
    <main className="relative h-svh overflow-hidden bg-[#140f22]" data-testid="picker-lab" data-home={p}>
      <AcHomeScene key={p} stage={stage} members={members} onOpen={() => {}} testId="picker-home">
        <BrushUi planet={p}>
          <SkyPlanetSpot
            stage={stage}
            place={p as AcPlace}
            hidden={show}
            onOpen={(f) => {
              setFrom(f);
              setShow(true);
            }}
          />
        </BrushUi>
      </AcHomeScene>
      {show && <PlanetPicker here={p} open={open} news={DEMO_NEWS} from={from} onGo={go} onClose={() => setShow(false)} timeScale={slow} />}
      {warp && <Warp dir="in" ms={650} from={warp.from} picture={planetPicture(warp.to)} glow={PICKER_INK[warp.to]} shape={warp.to === 'moon' ? 'disc' : STAGE[warp.to].shape} anchor={0.5} testId="picker-warp" />}
    </main>
  );
}
