'use client';

import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { InkButton } from '@/components/brushui';

/**
 * 〔Bluenaにしまう〕 of a resident's work, inside the opened work's own button column (stage 1 of the polish, client
 * 2026-12-14: on Saturn, Jupiter and Venus it floated at the bottom right and sat on 〔とじる〕 / hid the title). The home
 * provides what it does; an opener puts <OpenerKeep /> in its column. An opener without one: the home shows it alone
 * (`claim` tells the home a column took it).
 */
export interface KeepValue {
  saved: boolean;
  label: string;
  toggle: () => void;
  claim: (on: boolean) => void;
}

const Ctx = createContext<KeepValue | null>(null);

export function OpenerKeepProvider({ value, children }: { value: KeepValue | null; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function OpenerKeep({ standalone = false }: { standalone?: boolean }) {
  const k = useContext(Ctx);
  const claim = k?.claim;
  useEffect(() => {
    if (!claim || standalone) return;
    claim(true);
    return () => claim(false);
  }, [claim, standalone]);
  if (!k) return null;
  return (
    <InkButton
      variant="secondary"
      size="sm"
      strokeKey="bluena-keep"
      sound={k.saved ? 'cancel' : 'confirm'}
      aria-pressed={k.saved}
      data-testid="cast-save"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        k.toggle();
      }}
    >
      {k.label}
    </InkButton>
  );
}
