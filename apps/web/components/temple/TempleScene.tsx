'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import { PlanetFollowers } from '@/components/follower/PlanetFollowers';
import { PlateButton } from '@/components/profile/ui';
import { FONT, TOKENS } from '@/components/profile/theme';
import { coreActive, coreDevUser } from '@/lib/core/flag';
import { coreSession } from '@/lib/core/session';
import { createCoreAdapter } from '@/lib/profile/coreAdapter';
import { START_PATH, entryRoute, type EntryProbe } from '@/lib/core/entry';
import { ROUTES } from '@/lib/core/newWorld';

/**
 * /temple: the front-door rules of /enter (lib/core/entry.ts entryRoute): the core flag must be on (nothing is requested otherwise), a signed-in member with a complete profile gets the
 * hall; everyone else is sent to the login page (which returns here) or sees a calm note. The 3D hall is loaded only for a member (a separate chunk).
 */
const T = TOKENS.night;
const Hall = dynamic(() => import('./TempleHall').then((m) => m.TempleHall), { ssr: false });
const loginHere = () => `${ROUTES.login}?next=/temple`;

function Page({ children }: { children: React.ReactNode }) {
  return <div data-temple-note-page style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', background: T.bg, color: T.ink, fontFamily: FONT, padding: 'max(18px,env(safe-area-inset-top)) 22px max(18px,env(safe-area-inset-bottom))' }}>{children}</div>;
}

export function TempleScene() {
  const adapter = useMemo(() => createCoreAdapter(), []);
  const [probe, setProbe] = useState<EntryProbe | null>(null);
  const [try_, setTry] = useState(0);
  useEffect(() => {
    const active = coreActive();
    const signedIn = !!coreSession.get() || !!coreDevUser();
    setProbe({ active, signedIn, profile: null });
    if (!active || !signedIn) return;
    let live = true;
    void adapter.get().then((r) => { if (live) setProbe({ active, signedIn, profile: r.ok ? { ok: true, complete: r.value.complete } : { ok: false, code: r.error.code } }); });
    return () => { live = false; };
  }, [adapter, try_]);
  const route = probe ? entryRoute(probe) : 'checking';
  useEffect(() => { if (route === 'login') window.location.replace(loginHere()); else if (route === 'start') window.location.replace(START_PATH); /* a member without a profile starts the story (/temple/start) */ }, [route]);

  if (route === 'plaza') return <><Hall /><PlanetFollowers scene="temple" /></>;
  if (route === 'off') return <Page><h1 style={{ margin: '10px 4px 12px', fontWeight: 900, fontSize: 28, lineHeight: 1.3 }} data-temple-state="off">まだ ひらいてないよ</h1><div style={{ marginTop: 'auto' }}><PlateButton t={T} seed={71} primary={false} onClick={() => window.location.assign('/')} data-cta="home">ホームへ</PlateButton></div></Page>;
  if (route === 'offline') {
    return (
      <Page>
        <h1 style={{ margin: '10px 4px 12px', fontWeight: 900, fontSize: 28, lineHeight: 1.3 }} data-temple-state="offline">つながらないよ</h1>
        <p style={{ margin: '0 4px', fontSize: 16, opacity: 0.85 }}>すこし まってから もういちど ためしてね</p>
        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <PlateButton t={T} seed={72} onClick={() => { setProbe((p) => (p ? { ...p, profile: null } : p)); setTry((n) => n + 1); }} data-cta="retry">もういちど</PlateButton>
          <PlateButton t={T} seed={73} primary={false} onClick={() => window.location.assign(ROUTES.enter)} data-cta="moon">つきへ もどる</PlateButton>
        </div>
      </Page>
    );
  }
  return <Page>{null}</Page>; // checking / on its way to the login page: a calm page, no text
}
