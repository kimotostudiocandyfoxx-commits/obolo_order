'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { PlateButton, Backdrop } from '@/components/profile/ui';
import { FONT, TOKENS } from '@/components/profile/theme';
import { EntryNav } from './EntryNav';
import { ProfileSheet } from './ProfileSheet';
import { ManaExpiryBanner } from '@/components/profile/ManaExpiryBanner';
import { coreActive, coreDevUser } from '@/lib/core/flag';
import { coreSession } from '@/lib/core/session';
import { logout } from '@/lib/core/authClient';
import { createCoreAdapter } from '@/lib/profile/coreAdapter';
import { NAV_PAGE, START_PATH, entryRoute, loginUrl, type EntryProbe, type NavItem } from '@/lib/core/entry';
import { entryDecision, launchedOf, progressOf } from '@/lib/temple/fp/entry';
import type { Phase } from '@/lib/moon3d/stateMachine';

/**
 * /lab/enter: the front door of the new world (stage 5A). Behind ?core=1 (or the core flag a login stored for this browser session); without it the page only says it is not open and
 * nothing is requested. Not signed in -> /lab/login (はじめて / おかえり, comes back here); profile incomplete (or the start story unfinished) -> the temple start (/temple/start); complete -> the Moon plaza
 * with the REAL friend ring, the real duo chat, my placed things, and a small navigation. Routing rules: lib/core/entry.ts (tested).
 */
const T = TOKENS.night;
/** the plaza's own queries when this page shows it: the member's placed things are on (saved by the core) */
const PLAZA_DEFAULTS = { place: '1' } as const;

const Plaza = dynamic(() => import('@/components/moon3d/Moon3DPlaza').then((m) => m.Moon3DPlaza), { ssr: false });
// a returning member (a stored core login) starts fetching the plaza's code at once, in parallel with the profile check; a visitor who will be sent to the login page downloads nothing extra
if (typeof window !== 'undefined' && coreActive() && coreSession.get()) void import('@/components/moon3d/Moon3DPlaza');

function Page({ children }: { children: React.ReactNode }) {
  return (
    <div data-enter style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', background: T.bg, color: T.ink, fontFamily: FONT, overflow: 'hidden' }}>
      <Backdrop t={T} />
      <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, width: '100%', maxWidth: 520, margin: '0 auto', padding: 'max(18px,env(safe-area-inset-top)) 22px max(18px,env(safe-area-inset-bottom))' }}>{children}</div>
    </div>
  );
}

export function EnterApp() {
  const adapter = useMemo(() => createCoreAdapter(), []);
  const [probe, setProbe] = useState<EntryProbe | null>(null);
  const [phase, setPhase] = useState<Phase>('plaza');
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [try_, setTry] = useState(0);

  useEffect(() => {
    const active = coreActive();
    const signedIn = !!coreSession.get() || !!coreDevUser();
    setProbe({ active, signedIn, profile: null });
    if (!active || !signedIn) return;
    let live = true;
    void adapter.get().then((r) => {
      if (!live) return;
      // a complete profile may still be an unfinished story (the reception's PUT already made it complete): the temple start resumes it
      const uid = coreSession.get()?.userId ?? coreDevUser() ?? 'dev';
      const resume = r.ok && r.value.complete && entryDecision({ complete: true }, progressOf(typeof localStorage === 'undefined' ? null : localStorage, uid), launchedOf(typeof localStorage === 'undefined' ? null : localStorage, uid)) === 'start';
      setProbe({ active, signedIn, profile: r.ok ? { ok: true, complete: r.value.complete, resume } : { ok: false, code: r.error.code } });
    });
    return () => { live = false; };
  }, [adapter, try_]);

  // the Moon ARRIVAL (lib/moon3d/arrival.ts) plays on the plaza: the page's buttons stay away until it is done (the plaza sends `moonArrival`)
  const [arriving, setArriving] = useState(false);
  useEffect(() => { const f = (e: Event) => setArriving(!!(e as CustomEvent<{ busy?: boolean }>).detail?.busy); window.addEventListener('moonArrival', f); return () => window.removeEventListener('moonArrival', f); }, []);
  const route = probe ? entryRoute(probe) : 'checking';
  useEffect(() => { if (route === 'login') window.location.replace(loginUrl()); else if (route === 'start') window.location.replace(START_PATH); }, [route]);

  const out = useCallback(async () => { setBusy(true); await logout(); setBusy(false); window.location.replace(loginUrl()); }, []);
  const go = useCallback((i: NavItem) => {
    if (i === 'profile') { setSheet(true); return; }
    const page = NAV_PAGE[i];
    if (page) { window.location.assign(page); return; }
    const w = window as unknown as { __moon3d?: { tap: (t: { kind: string }) => void } };
    if (i === 'chat') w.__moon3d?.tap({ kind: 'pad' }); // the plaza's own chat list (the summon pad)
    else if (i === 'bluena') { try { window.dispatchEvent(new CustomEvent('openBluena')); } catch { /* no window */ } }
  }, []);

  if (route === 'plaza') {
    return (
      <>
        <Plaza defaults={PLAZA_DEFAULTS} onPhaseChange={setPhase} />
        {phase === 'plaza' && !sheet && !arriving && <ManaExpiryBanner fixed />}
        <EntryNav visible={phase === 'plaza' && !sheet && !arriving} onGo={go} />
        {sheet && <ProfileSheet onClose={() => setSheet(false)} onLogout={() => void out()} busy={busy} />}
      </>
    );
  }
  if (route === 'off') {
    return <Page><h1 style={{ margin: '10px 4px 12px', fontWeight: 900, fontSize: 28, lineHeight: 1.3 }} data-enter-note="off">まだ ひらいてないよ</h1><div style={{ marginTop: 'auto' }}><PlateButton t={T} seed={71} primary={false} onClick={() => window.location.assign('/')} data-cta="home">ホームへ</PlateButton></div></Page>;
  }
  if (route === 'offline') {
    return (
      <Page>
        <h1 style={{ margin: '10px 4px 12px', fontWeight: 900, fontSize: 28, lineHeight: 1.3 }} data-enter-note="offline">つながらないよ</h1>
        <p style={{ margin: '0 4px', fontSize: 16, opacity: 0.85 }}>すこし まってから もういちど ためしてね</p>
        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <PlateButton t={T} seed={72} onClick={() => { setProbe((p) => (p ? { ...p, profile: null } : p)); setTry((n) => n + 1); }} data-cta="retry">もういちど</PlateButton>
          <PlateButton t={T} seed={73} primary={false} onClick={() => window.location.assign('/')} data-cta="home">ホームへ</PlateButton>
        </div>
      </Page>
    );
  }
  return <Page>{null}</Page>; // checking / on its way to the login page: a calm night page, no text
}
