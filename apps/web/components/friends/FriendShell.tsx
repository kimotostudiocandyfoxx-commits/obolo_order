'use client';

import type { ReactNode } from 'react';
import { Backdrop, Figure, GeneratedFigureCtx, StandInCtx } from '@/components/profile/ui';
import { FONT, TOKENS } from '@/components/profile/theme';
import { memberLookOf, type MemberLookInput } from '@/lib/core/memberLook';

/** the calm night page the friend screens share (same look as the front door and the invite sheet) */
export const FT = TOKENS.night;

export function FriendPage({ children, scroll = false, ...rest }: { children: ReactNode; scroll?: boolean } & Record<string, unknown>) {
  return (
    <div {...rest} style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', background: FT.bg, color: FT.ink, fontFamily: FONT, overflow: 'hidden' }}>
      <Backdrop t={FT} />
      <div style={{ position: 'relative', zIndex: 1, flex: 1, minHeight: 0, width: '100%', maxWidth: 520, margin: '0 auto', padding: 'max(18px,env(safe-area-inset-top)) 22px max(18px,env(safe-area-inset-bottom))', display: 'flex', flexDirection: 'column', gap: 12, overflowY: scroll ? 'auto' : 'hidden' }}>{children}</div>
    </div>
  );
}

export const Title = ({ children, ...rest }: { children: ReactNode } & Record<string, unknown>) => (
  <h1 {...rest} style={{ margin: '8px 4px 0', fontWeight: 900, fontSize: 28, lineHeight: 1.35, wordBreak: 'keep-all', overflowWrap: 'anywhere' }}>{children}</h1>
);
export const Quiet = ({ children, ...rest }: { children: ReactNode } & Record<string, unknown>) => (
  <p {...rest} style={{ margin: '0 4px', fontWeight: 500, fontSize: 16, lineHeight: 1.7, opacity: 0.9, wordBreak: 'keep-all', overflowWrap: 'anywhere' }}>{children}</p>
);
export const Actions = ({ children }: { children: ReactNode }) => <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>{children}</div>;

/** a member's figure the way every other screen draws them (lib/core/memberLook.ts: the same look as the plaza and the chat) */
export function OwnerFigure({ owner, h = 'min(38vh, 300px)' }: { owner: MemberLookInput & { userId: string }; h?: string }) {
  const look = memberLookOf(owner.userId, owner);
  return (
    <div data-owner-figure data-look-key={look.key} style={{ display: 'flex', justifyContent: 'center', flex: 1, minHeight: 0, alignItems: 'center' }}>
      <StandInCtx.Provider value={look.chibi}>
        <GeneratedFigureCtx.Provider value={look.figureUrl ?? null}>
          <Figure t={FT} spec={look.mc ?? null} acc={look.acc ?? null} h={h} />
        </GeneratedFigureCtx.Provider>
      </StandInCtx.Provider>
    </div>
  );
}
