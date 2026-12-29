'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { PlateButton, Backdrop } from '@/components/profile/ui';
import { FONT, TOKENS } from '@/components/profile/theme';
import { CORE_URL, setCoreFlag } from '@/lib/core/flag';
import { coreSession } from '@/lib/core/session';
import { NEW_WORLD, ROUTES } from '@/lib/core/newWorld';
import { START_PATH } from '@/lib/core/entry';
import { createCoreAdapter } from '@/lib/profile/coreAdapter';
import type { Profile } from '@/lib/profile/adapter';
import { isProfileAnimalId } from '@/lib/profile/defaultProfile';
import { isLookId } from '@/lib/profile/looksOverlay';
import { isRobeId } from '@/lib/profile/robePattern';
import { isMemberColorId } from '@/lib/planet/memberColor';
import { arrivalArm } from '@/lib/moon3d/arrival';
import { DEFAULT_AVATAR, type Avatar } from '@/lib/temple/fp/flow';
import { createCoreStartApi } from '@/lib/temple/fp/coreApi';
import { entryDecision, launchedOf, markLaunched, moonAfterLaunch, progressOf, scopedStorage } from '@/lib/temple/fp/entry';

const TempleStart = dynamic(() => import('@/components/temple/TempleStart').then((m) => m.TempleStart), { ssr: false });
const T = TOKENS.night;

/** the avatar a profile wears now, in the fitting room's words (a legacy mask / face / fullmask member starts from the default animal) */
export function avatarOfProfile(p: Pick<Profile, 'avatar' | 'memberColor' | 'avatarLook' | 'avatarRobe'>): Avatar {
  if (p.avatar?.kind !== 'animal' || !isProfileAnimalId(p.avatar.id)) return DEFAULT_AVATAR;
  return { animal: p.avatar.id, colour: isMemberColorId(p.memberColor) ? p.memberColor : DEFAULT_AVATAR.colour, look: isLookId(p.avatarLook) ? p.avatarLook : DEFAULT_AVATAR.look, ...(isRobeId(p.avatarRobe) && p.avatarRobe !== 'classic' ? { robe: p.avatarRobe } : {}) };
}

type View = { k: 'checking' } | { k: 'offline' } | { k: 'nocore' } | { k: 'story'; userId: string; revisit: boolean; avatar?: Avatar };

function Page({ children }: { children: React.ReactNode }) {
  return (
    <div data-start-entry style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', background: T.bg, color: T.ink, fontFamily: FONT, overflow: 'hidden' }}>
      <Backdrop t={T} />
      <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, width: '100%', maxWidth: 520, margin: '0 auto', padding: 'max(18px,env(safe-area-inset-top)) 22px max(18px,env(safe-area-inset-bottom))' }}>{children}</div>
    </div>
  );
}

/**
 * The host of the REAL start (CONSISTENCY-PLAN G16, TEMPLE-START.md section 21). It decides who is here, then runs `TempleStart` on the core:
 *   not signed in -> /login (comes back here) · profile not complete -> the story from the gate (or where this member's saved progress says) · complete + an unfinished story of this member on this device -> resume
 *   · complete + ?revisit=1 -> the fitting-room revisit (the story starts overhead at the rocket with the avatar the profile has; 「きがえる」 opens the room; the progress is not stored)
 *   · complete, nothing to resume -> /enter (the app).
 * 「のる」 ends at the Moon: the story marks itself finished for this member, arms the Moon's arrival (the rocket lands, the animal walks out) and goes to /moon (MOON-ARRIVAL.md section 9).
 */
export function StartEntry() {
  const adapter = useMemo(() => createCoreAdapter(), []);
  const [view, setView] = useState<View>({ k: 'checking' });
  const [tryN, setTryN] = useState(0);

  useEffect(() => {
    if (!CORE_URL) { setView({ k: 'nocore' }); return; }
    setCoreFlag(true);
    const s = coreSession.get();
    if (!s) { window.location.replace(`${ROUTES.login}?next=${START_PATH}`); return; }
    let live = true;
    void adapter.get().then((r) => {
      if (!live) return;
      if (!r.ok) { if (r.error.code === 'UNAUTHENTICATED') window.location.replace(`${ROUTES.login}?next=${START_PATH}`); else setView({ k: 'offline' }); return; }
      const revisit = new URLSearchParams(window.location.search).get('revisit') === '1';
      const dec = entryDecision({ complete: r.value.complete }, progressOf(window.localStorage, s.userId), launchedOf(window.localStorage, s.userId));
      if (r.value.complete && revisit) { setView({ k: 'story', userId: s.userId, revisit: true, avatar: avatarOfProfile(r.value) }); return; }
      if (dec === 'app') { window.location.replace(ROUTES.enter); return; }
      setView({ k: 'story', userId: s.userId, revisit: false });
    });
    return () => { live = false; };
  }, [adapter, tryN]);

  if (view.k === 'story') return <Story userId={view.userId} revisit={view.revisit} avatar={view.avatar} adapter={adapter} />;
  if (view.k === 'nocore') return <Page><h1 style={{ margin: '10px 4px 12px', fontWeight: 900, fontSize: 28 }}>コアが ないよ</h1></Page>;
  if (view.k === 'offline') {
    return (
      <Page>
        <h1 style={{ margin: '10px 4px 12px', fontWeight: 900, fontSize: 28, lineHeight: 1.3 }} data-start-note="offline">つながらないよ</h1>
        <p style={{ margin: '0 4px', fontSize: 16, opacity: 0.85 }}>すこし まってから もういちど ためしてね</p>
        <div style={{ marginTop: 'auto' }}><PlateButton t={T} seed={72} onClick={() => { setView({ k: 'checking' }); setTryN((n) => n + 1); }} data-cta="retry">もういちど</PlateButton></div>
      </Page>
    );
  }
  return <Page>{null}</Page>;
}

function Story({ userId, revisit, avatar, adapter }: { userId: string; revisit: boolean; avatar?: Avatar; adapter: ReturnType<typeof createCoreAdapter> }) {
  const onAuthLost = useCallback(() => { window.location.replace(`${ROUTES.login}?next=${START_PATH}`); }, []);
  const api = useMemo(() => createCoreStartApi({ adapter, onAuthLost }), [adapter, onAuthLost]);
  // the progress lives under the member's own key; the revisit stores nothing (it is not a story to resume)
  const storage = useMemo(() => (revisit ? null : scopedStorage(userId, window.localStorage)), [revisit, userId]);
  const onLaunched = useCallback(() => {
    markLaunched(window.localStorage, userId);
    try { arrivalArm(window.sessionStorage, 'earth'); } catch { /* no storage: the Moon starts as usual */ }
    window.location.assign(moonAfterLaunch(NEW_WORLD));
  }, [userId]);
  const [showBack, setShowBack] = useState(false);
  useEffect(() => {
    if (!revisit) return;
    const id = window.setInterval(() => { const w = window as unknown as { __tstart?: { mode: () => string } }; setShowBack(w.__tstart?.mode() === 'overhead'); }, 400);
    return () => window.clearInterval(id);
  }, [revisit]);
  return (
    <>
      <TempleStart api={api} storage={storage} skippable={false} onLaunched={onLaunched} startAvatar={revisit ? avatar : undefined} />
      {revisit && showBack && <button type="button" data-start-back onClick={() => window.location.assign(ROUTES.enter)} style={{ position: 'fixed', left: 12, top: 'max(12px, env(safe-area-inset-top))', zIndex: 80, minWidth: 76, minHeight: 44, padding: '0 14px', borderRadius: 16, border: '2px solid #6b4fa3', background: '#fbf7ffee', color: '#3d2a6b', fontFamily: FONT, fontWeight: 900, fontSize: 16, cursor: 'pointer' }}>もどる</button>}
    </>
  );
}
