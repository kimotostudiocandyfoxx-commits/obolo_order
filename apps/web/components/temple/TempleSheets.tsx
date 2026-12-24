'use client';

import type { ReactNode } from 'react';
import { PlateButton, Backdrop } from '@/components/profile/ui';
import { FONT } from '@/components/profile/theme';
import { TEMPLE_TOKENS } from './templeTheme';

/**
 * The Temple's 2D sheets (over the 3D hall, same look as the front door's sheets: components/enter/InviteSheet.tsx). The invite sheet itself is the existing one (components/enter/InviteSheet).
 *   (マナ opens the stage 6A-2 screen components/profile/ManaHistory.tsx as it is: balance, history, the dates mana ends on.)
 *   RulesSheet: plain links to the pages that exist (terms, privacy, notice, account).
 *   NoteSheet: one calm line (feature off / core not answering).
 */
const T = TEMPLE_TOKENS;

export function SheetFrame({ id, title, onClose, children, closeLabel = 'もどる' }: { id: string; title: string; onClose: () => void; children: ReactNode; closeLabel?: string }) {
  return (
    <div data-temple-sheet={id} role="dialog" aria-label={title} style={{ position: 'fixed', inset: 0, zIndex: 50, display: 'flex', flexDirection: 'column', background: T.bg, color: T.ink, fontFamily: FONT, overflow: 'hidden' }}>
      <Backdrop t={T} />
      <div style={{ position: 'relative', zIndex: 1, flex: 1, minHeight: 0, width: '100%', maxWidth: 520, margin: '0 auto', padding: 'max(18px,env(safe-area-inset-top)) 22px max(18px,env(safe-area-inset-bottom))', display: 'flex', flexDirection: 'column', gap: 12, overflowY: 'auto' }}>
        <h1 style={{ margin: '8px 4px 0', fontWeight: 900, fontSize: 30 }}>{title}</h1>
        {children}
        <div style={{ marginTop: 'auto', paddingTop: 8 }}>
          <PlateButton t={T} seed={75} primary={false} onClick={onClose} data-cta="temple-sheet-close">{closeLabel}</PlateButton>
        </div>
      </div>
    </div>
  );
}

export function NoteSheet({ title, text, onClose }: { title: string; text: string; onClose: () => void }) {
  return <SheetFrame id="note" title={title} onClose={onClose}><p data-temple-note style={{ margin: '0 4px', fontWeight: 700, fontSize: 18, lineHeight: 1.7 }}>{text}</p></SheetFrame>;
}

/** the pages that exist today (stage 5C legal pages and the account page); each is a plain page with its own way back */
export const RULES_LINKS = [
  { id: 'terms', label: 'りようの きまり', href: '/terms-core' },
  { id: 'privacy', label: 'こじんじょうほうの こと', href: '/privacy-core' },
  { id: 'notice', label: 'おしらせ', href: '/notice-core' },
  { id: 'account', label: 'わたしの アカウント', href: '/account' },
] as const;

export function RulesSheet({ onClose }: { onClose: () => void }) {
  return (
    <SheetFrame id="rules" title="しつもん・きまり" onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 6 }}>
        {RULES_LINKS.map((l, i) => <PlateButton key={l.id} t={T} seed={81 + i} primary={false} onClick={() => window.location.assign(l.href)} data-cta={`temple-rules-${l.id}`}>{l.label}</PlateButton>)}
      </div>
    </SheetFrame>
  );
}
