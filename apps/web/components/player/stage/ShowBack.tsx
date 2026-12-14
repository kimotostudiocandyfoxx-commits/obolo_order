'use client';

import type { MouseEventHandler, ReactNode } from 'react';
import { InkButton, InkIconButton } from '@/components/brushui';
import { BackGlyph, InkLine } from '@/components/planetTemplate/InkGlyphs';

/**
 * A show's / ride's ← (stage 1 of the polish, client 2026-12-14, C1: every show had its own dark glass pill with a text
 * arrow): one ink blot of the brush kit with a drawn arrow, the 「もどる」 sound.
 */
export function ShowBack({ onClick, testId = 'show-back' }: { onClick: MouseEventHandler<HTMLButtonElement>; testId?: string }) {
  return (
    <InkIconButton label="もどる" size={44} sound="cancel" onClick={onClick} data-testid={testId}>
      <BackGlyph />
    </InkIconButton>
  );
}

/**
 * A show's title in its top bar (stage 1, C1/C9: a gold serif pill per show): the words in the brush face on a short
 * stroke of night ink, shrinking before it is ever cut.
 */
export function ShowTitle({ children, testId }: { children: ReactNode; testId?: string }) {
  return (
    <span className="min-w-0" style={{ display: 'inline-flex', justifyContent: 'center', maxWidth: '62vw' }} data-testid={testId}>
      <InkLine style={{ fontSize: 'calc(14px * var(--bu, 1))', whiteSpace: 'nowrap', padding: 'calc(7px * var(--bu, 1)) calc(20px * var(--bu, 1))' }}>{children}</InkLine>
    </span>
  );
}

/** a show's 〔かたむけ〕 toggle (stage 1, C1: a dark glass pill per show): the kit's quiet button, lit when on */
export function ShowTilt({ on, onPress }: { on: boolean; onPress: () => void }) {
  return (
    <InkButton variant={on ? 'primary' : 'secondary'} size="sm" strokeKey="show-tilt" aria-pressed={on} onClick={onPress} data-testid="show-tilt">
      {on ? 'かたむけ：オン' : 'かたむけ'}
    </InkButton>
  );
}
