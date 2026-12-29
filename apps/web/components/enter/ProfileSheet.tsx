'use client';

import { useEffect, useMemo, useState } from 'react';
import { PlateButton, Figure, Backdrop, GeneratedFigureCtx, StandInCtx } from '@/components/profile/ui';
import { FONT, TOKENS } from '@/components/profile/theme';
import { ManaChip } from '@/components/profile/ManaChip';
import { ManaExpiryBanner } from '@/components/profile/ManaExpiryBanner';
import { createCoreAdapter } from '@/lib/profile/coreAdapter';
import type { Profile } from '@/lib/profile/adapter';
import { lookOf, standInFor } from '@/lib/profile/look';
import { coreSession } from '@/lib/core/session';
import { colourJa } from '@/components/profile/theme';
import { InviteSheet } from './InviteSheet';
import { memberInvites } from '@/lib/core/invites';
import { DRESS_PATH } from '@/lib/temple/fp/entry';

/**
 * 「プロフィール」 of the front door (stage 5A): who I am in the new world, read-only (name, member colour, my figure), and the way out (ログアウト). Editing the profile is not offered yet:
 * the profile flow runs once, for a new account (components/profile is another module and stays as it is). Opened from the navigation; 「もどる」 closes it.
 */
const T = TOKENS.night;
export function ProfileSheet({ onClose, onLogout, busy }: { onClose: () => void; onLogout: () => void; busy: boolean }) {
  const adapter = useMemo(() => createCoreAdapter(), []);
  const [p, setP] = useState<Profile | null | 'error'>(null);
  useEffect(() => { let live = true; void adapter.get().then((r) => { if (live) setP(r.ok ? r.value : 'error'); }); return () => { live = false; }; }, [adapter]);
  // 「ともだちを よぶ」 is offered only while the core has member links switched on (its routes are a 404 otherwise)
  const [canInvite, setCanInvite] = useState(false);
  const [inviting, setInviting] = useState(false);
  useEffect(() => { let live = true; void memberInvites.list().then((r) => { if (live && r.ok) setCanInvite(true); }); return () => { live = false; }; }, []);
  const look = p && p !== 'error' ? lookOf(p) : null;
  return (
    <div data-profile-sheet role="dialog" aria-label="プロフィール" style={{ position: 'fixed', inset: 0, zIndex: 40, display: 'flex', flexDirection: 'column', background: T.bg, color: T.ink, fontFamily: FONT, overflow: 'hidden' }}>
      <Backdrop t={T} />
      <div style={{ position: 'relative', zIndex: 1, flex: 1, minHeight: 0, width: '100%', maxWidth: 520, margin: '0 auto', padding: 'max(18px,env(safe-area-inset-top)) 22px max(18px,env(safe-area-inset-bottom))', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h1 style={{ margin: '8px 4px 0', fontWeight: 900, fontSize: 30 }}>プロフィール</h1>
        <ManaExpiryBanner t={T} />
        {p === null && <p style={{ margin: '0 4px', opacity: 0.8 }}>…</p>}
        {p === 'error' && <p data-profile-error style={{ margin: '0 4px', fontWeight: 700 }}>つながらないよ</p>}
        {p && p !== 'error' && (
          <div data-profile-me style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, flex: 1, minHeight: 0, justifyContent: 'center' }}>
            <StandInCtx.Provider value={coreSession.get()?.userId ? standInFor(coreSession.get()!.userId) : 'e05'}>
              <GeneratedFigureCtx.Provider value={look?.figureUrl ?? null}>
                <Figure t={T} spec={look?.mc ?? null} acc={look?.acc ?? null} h="min(44vh, 360px)" />
              </GeneratedFigureCtx.Provider>
            </StandInCtx.Provider>
            <b data-profile-name style={{ fontSize: 28 }}>{p.displayName}</b>
            {p.memberColor && <span data-profile-colour={p.memberColor} style={{ fontSize: 16, opacity: 0.85 }}>{colourJa(p.memberColor)}</span>}
            <ManaChip t={T} />
          </div>
        )}
        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {canInvite && <PlateButton t={T} seed={63} onClick={() => setInviting(true)} data-cta="invite-open">ともだちを よぶ</PlateButton>}
          {p && p !== 'error' && <PlateButton t={T} seed={64} onClick={() => window.location.assign(DRESS_PATH)} data-cta="dress">きがえる</PlateButton>}
          <PlateButton t={T} seed={61} onClick={onClose} data-cta="profile-close">ひろばへ もどる</PlateButton>
          <PlateButton t={T} seed={62} primary={false} onClick={onLogout} disabled={busy} data-cta="logout">ログアウト</PlateButton>
        </div>
      </div>
      {inviting && <InviteSheet onClose={() => setInviting(false)} />}
    </div>
  );
}
