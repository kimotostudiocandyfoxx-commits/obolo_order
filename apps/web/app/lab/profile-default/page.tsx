'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Figure, GeneratedFigureCtx } from '@/components/profile/ui';
import { TOKENS } from '@/components/profile/theme';
import { FlatFigure } from '@/components/moonchat/FlatFigure';
import { PROFILE_ANIMAL_IDS } from '@/lib/profile/defaultProfile';
import { DEFAULT_COLOUR_OF, dpToken, type DefaultSpec } from '@/lib/profile/defaultFigure';
import { LOOK_IDS, isLookId } from '@/lib/profile/looksOverlay';
import { memberLookOf } from '@/lib/core/memberLook';
import { renderDefault, useDefaultFigureUrl } from '@/lib/profile/defaultFigureClient';
import { MEMBER_COLOR_IDS, isMemberColorId } from '@/lib/planet/memberColor';

/**
 * /lab/profile-default: how a default profile (animal x colour x look) is drawn everywhere (Phase D, design/spec/moon-core/PROFILE-FLOW.md). Not linked from the app.
 *   ?colour=ruri|own  &look=soft|normal|bold  &view=grid (8 animals, big) | list (small avatars like a friend list) | chat (the flat chat figure) | all (8 x 3 looks) | time (compose timing of every animal)
 * `own` (default) = each animal in its own colour.
 */
const T = TOKENS.night;
const specOf = (animal: (typeof PROFILE_ANIMAL_IDS)[number], colour: string | null, look: DefaultSpec['look']): DefaultSpec => ({ animal, colour: isMemberColorId(colour) ? colour : DEFAULT_COLOUR_OF[animal], look });

function Small({ spec, size }: { spec: DefaultSpec; size: number }) {
  const url = useDefaultFigureUrl(dpToken(spec));
  return (
    <span data-avatar={spec.animal} style={{ width: size, height: size, borderRadius: '50%', overflow: 'hidden', position: 'relative', background: '#fff6de', flex: 'none', display: 'block' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url && <img src={url} alt="" style={{ position: 'absolute', width: size * 1.62, left: -size * 0.31, top: 0, maxWidth: 'none' }} />}
    </span>
  );
}

function Timing() {
  const [rows, setRows] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    void (async () => {
      const out: string[] = [];
      for (const a of PROFILE_ANIMAL_IDS) {
        const spec = specOf(a, 'sakura', 'bold');
        // main-thread health while it composes: the longest gap between two animation frames (a worker keeps it near 16 ms; a page-side compose would show the whole compute time)
        let last = performance.now(), gap = 0, on = true; const tick = () => { const n = performance.now(); gap = Math.max(gap, n - last); last = n; if (on) requestAnimationFrame(tick); }; requestAnimationFrame(tick);
        const t0 = performance.now(); await renderDefault(spec); const t1 = performance.now(); on = false;
        out.push(`${a}\tfirst ${Math.round(t1 - t0)} ms, longest frame gap ${Math.round(gap)} ms`);
        const t2 = performance.now(); await renderDefault(spec); out.push(`${a}\trepeat ${Math.round(performance.now() - t2)} ms`);
        if (live) setRows([...out]);
      }
      if (live) setRows([...out, 'done']);
    })();
    return () => { live = false; };
  }, []);
  return <pre data-timing style={{ color: '#fff6de', fontSize: 14 }}>{rows.join('\n')}</pre>;
}

function Lab() {
  const q = useSearchParams();
  const colour = q.get('colour') && q.get('colour') !== 'own' ? q.get('colour') : null;
  const lk = q.get('look'); const look = isLookId(lk) ? lk : 'normal';
  const view = q.get('view') ?? 'grid';
  const specs = useMemo(() => PROFILE_ANIMAL_IDS.map((a) => specOf(a, colour, look)), [colour, look]);
  return (
    <div style={{ minHeight: '100vh', background: T.bg, color: T.ink, padding: 12, fontFamily: 'sans-serif' }}>
      {view === 'grid' && (
        <div data-grid style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 4 }}>
          {specs.map((s) => <GeneratedFigureCtx.Provider key={s.animal} value={dpToken(s)}><div data-card={s.animal} style={{ display: 'flex', justifyContent: 'center' }}><Figure t={T} spec={null} h={230} /></div></GeneratedFigureCtx.Provider>)}
        </div>
      )}
      {view === 'list' && (
        <div data-list style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {specs.map((s) => <div key={s.animal} style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 20, fontWeight: 700 }}><Small spec={s} size={56} />{s.animal}</div>)}
        </div>
      )}
      {view === 'chat' && (
        <div data-chat style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
          {specs.slice(0, 4).map((s, i) => {
            const l = memberLookOf(`u${i}`, { memberColor: s.colour, robeStyle: 'full', avatar: { kind: 'animal', id: s.animal }, avatarLook: s.look });
            return <FlatFigure key={s.animal} id="e01" h={300} plan={null} lineKey="none" mc={l.mc} acc={l.acc} figureUrl={l.figureUrl} />;
          })}
        </div>
      )}
      {view === 'all' && (
        <div data-all style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 2 }}>
          {PROFILE_ANIMAL_IDS.flatMap((a) => LOOK_IDS.map((l) => ({ spec: specOf(a, colour, l), key: `${a}-${l}` }))).map(({ spec, key }) => <GeneratedFigureCtx.Provider key={key} value={dpToken(spec)}><div data-card={key} style={{ display: 'flex', justifyContent: 'center' }}><Figure t={T} spec={null} h={150} shadow={false} /></div></GeneratedFigureCtx.Provider>)}
        </div>
      )}
      {view === 'time' && <Timing />}
      {view === 'colours' && (
        <div data-colours-grid style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 2 }}>
          {MEMBER_COLOR_IDS.map((c) => <GeneratedFigureCtx.Provider key={c} value={dpToken({ animal: (q.get('animal') as 'cat') ?? 'cat', colour: c, look })}><div style={{ display: 'flex', justifyContent: 'center' }}><Figure t={T} spec={null} h={150} shadow={false} /></div></GeneratedFigureCtx.Provider>)}
        </div>
      )}
    </div>
  );
}
export default function Page() { return <Suspense fallback={null}><Lab /></Suspense>; }
