'use client';

import { useEffect, useRef } from 'react';
import { CREAM, FONT, INK } from '@/components/moon/art';
import { MEMBER_COLOR_IDS, MEMBER_COLORS } from '@/lib/planet/memberColor';
import { PROFILE_ANIMAL_IDS } from '@/lib/profile/defaultProfile';
import { ANIMAL_JA } from '@/lib/profile/defaultFigure';
import { LOOK_IDS, LOOK_JA } from '@/lib/profile/looksOverlay';
import { DEFAULT_ROBE, ROBE_IDS, ROBE_JA, type RobeId } from '@/lib/profile/robePattern';
import type { Avatar, Net } from '@/lib/temple/fp/flow';
import { plate } from '../TempleUi';

/**
 * The fitting room's bottom panel (TEMPLE-START.md "fitting room UI"). FIRST visit (story start; owner decision 2026-12-28, fitting room: creation = animal + colour + look): THREE tabs, どうぶつ / いろ / かお (ふんわり / ふつう / きりっと, ふつう preselected). LATER visits (revisit): the same three, and かざり / スタイル greyed 「あとで」
 * until they exist. Under the tabs a swipe row of choices, then 「もどす」 and 「きる」.
 * The 3D preview changes at once (the host calls loadAnimal3d(...).setStyle on every change); nothing is saved until 「きる」. No emoji, no glow.
 */
export type TabId = 'animal' | 'colour' | 'look' | 'robe' | 'kazari' | 'style';
export const TABS: { id: TabId; ja: string; later?: boolean }[] = [
  { id: 'animal', ja: 'どうぶつ' }, { id: 'colour', ja: 'いろ' }, { id: 'look', ja: 'かお' }, { id: 'robe', ja: 'ローブ' }, { id: 'kazari', ja: 'かざり', later: true }, { id: 'style', ja: 'スタイル', later: true },
];
const ring = (on: boolean): React.CSSProperties => ({ border: `3px solid ${on ? '#e0798f' : `${INK}33`}`, boxShadow: on ? '0 0 0 2px #fff0f3' : 'none' });

function Chip({ on, label, onClick, children, testId, compact = false }: { on: boolean; label: string; onClick: () => void; children: React.ReactNode; testId: string; compact?: boolean }) {
  return (
    <button type="button" role="radio" aria-checked={on} aria-label={label} data-chip={testId} data-on={on ? '1' : '0'} onClick={onClick}
      style={{ flex: compact ? '1 1 0' : 'none', width: compact ? undefined : 68, minWidth: 0, maxWidth: compact ? 68 : undefined, minHeight: 82, scrollSnapAlign: 'center', padding: 0, background: 'none', border: 0, display: 'grid', justifyItems: 'center', alignContent: 'start', gap: 3, fontFamily: FONT, color: INK, cursor: 'pointer', touchAction: 'manipulation' }}>
      <span style={{ width: compact ? 'min(62px, 100%)' : 62, aspectRatio: '1', borderRadius: '50%', overflow: 'hidden', background: '#fffaf0', display: 'grid', placeItems: 'center', transform: on ? 'translateY(-2px)' : 'none', transition: 'transform .12s', ...ring(on) }}>{children}</span>
      <span style={{ fontSize: 13, fontWeight: 800, lineHeight: 1.1 }}>{label}</span>
    </button>
  );
}

/** the tabs of a visit: the first one has どうぶつ / いろ / かお (the look is chosen at creation, ふつう preselected); a revisit adds the greyed かざり / スタイル (あとで) */
export const tabsFor = (revisit: boolean) => (revisit ? TABS : TABS.filter((t) => !t.later));

/** a small flat coat in the member colour showing the pattern: ぜんぶ = whole coat coloured, しろ = white with coloured trim, グラデ = white melting into the colour at the hem, こい = lighter top deepening to the colour at the hem with a cream trim, よる = lighter dusk top deepening to a dark hem with the colour in the trim */
function RobeIcon({ robe, hex }: { robe: RobeId; hex: string }) {
  const id = `rg-${robe}`; const coat = 'M18 12 L44 12 L52 52 L10 52 Z';
  const fill = robe === 'classic' ? hex : robe === 'ombre' ? `url(#${id})` : robe === 'deep' ? hex : robe === 'midnight' ? `url(#${id})` : '#fdfdfb';
  const line = robe === 'deep' ? '#fff6e2' : robe === 'classic' ? '#ffffffaa' : hex;
  return (
    <svg viewBox="0 0 62 62" width="100%" height="100%" aria-hidden>
      <rect width="62" height="62" fill="#fff4dc" />
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">{robe === 'deep' ? <><stop offset="0.1" stopColor="#ffffff" /><stop offset="1" stopColor={hex} /></> : robe === 'midnight' ? <><stop offset="0.1" stopColor="#7a7298" /><stop offset="0.9" stopColor="#2b2540" /></> : <><stop offset="0.3" stopColor="#fdfdfb" /><stop offset="1" stopColor={hex} /></>}</linearGradient>
      </defs>
      <path d={coat} fill={fill} stroke="#5b4a6e" strokeWidth="2" strokeLinejoin="round" />
      {robe === 'deep' && <path d={coat} fill={`url(#${id})`} style={{ mixBlendMode: 'multiply' }} />}
      <path d="M31 12 L31 52" stroke={line} strokeWidth={robe === 'whitish' || robe === 'midnight' ? 4 : 3} />
      {robe !== 'classic' && <path d="M12 47 L50 47" stroke={line} strokeWidth={robe === 'whitish' || robe === 'midnight' ? 4 : 2} opacity={robe === 'ombre' ? 0.6 : 1} />}
    </svg>
  );
}

export function FittingUi({ draft, tab, onTab, onPick, onSave, onRevert, onLeave, net, error, changed, revisit = false }: {
  revisit?: boolean; draft: Avatar; tab: TabId; onTab: (t: TabId) => void; onPick: (a: Partial<Avatar>) => void; onSave: () => void; onRevert: () => void; onLeave?: () => void; net: Net; error: string | null; changed: boolean;
}) {
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => { row.current?.scrollTo({ left: 0 }); }, [tab]);
  const busy = net === 'saving';
  return (
    <div data-fitting-ui style={{ position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 20, padding: '10px 0 max(12px, env(safe-area-inset-bottom))', background: `${CREAM}f4`, borderTop: `3px solid ${INK}44`, borderRadius: '22px 22px 0 0', fontFamily: FONT, color: INK }}>
      <div role="tablist" style={{ display: 'flex', justifyContent: 'center', gap: 6, padding: '0 10px' }}>
        {tabsFor(revisit).map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} aria-disabled={!!t.later} disabled={!!t.later} data-tab={t.id} onClick={() => onTab(t.id)}
            style={{ flex: 1, minHeight: 48, maxWidth: revisit ? 82 : 110, padding: '0 2px', borderRadius: 16, border: `2px solid ${tab === t.id ? `${INK}aa` : `${INK}33`}`, background: tab === t.id ? '#ffe9a8' : t.later ? `${INK}0d` : '#fffaf0', color: t.later ? `${INK}66` : INK, fontFamily: FONT, fontWeight: 900, fontSize: 13, lineHeight: 1.15, cursor: t.later ? 'default' : 'pointer', display: 'grid', alignContent: 'center', justifyItems: 'center' }}>
            <span>{t.ja}</span>{t.later && <span style={{ fontSize: 10, fontWeight: 700 }}>あとで</span>}
          </button>
        ))}
      </div>
      <div ref={row} role="radiogroup" data-chip-row={tab} style={{ display: 'flex', gap: 8, overflowX: 'auto', scrollSnapType: 'x proximity', padding: '12px 14px 6px', WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none', touchAction: 'pan-x', overscrollBehaviorX: 'contain' }}>
        {tab === 'animal' && PROFILE_ANIMAL_IDS.map((a) => (
          <Chip key={a} testId={a} on={draft.animal === a} label={ANIMAL_JA[a]} onClick={() => onPick({ animal: a })}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/profile-default/${a}.thumb.webp`} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          </Chip>
        ))}
        {tab === 'colour' && MEMBER_COLOR_IDS.map((c) => (
          <Chip key={c} testId={c} on={draft.colour === c} label={MEMBER_COLORS[c].nameJa} onClick={() => onPick({ colour: c })}>
            <span style={{ width: '100%', height: '100%', background: MEMBER_COLORS[c].hex }} />
          </Chip>
        ))}
        {tab === 'look' && LOOK_IDS.map((l) => (
          <Chip key={l} testId={l} on={draft.look === l} label={LOOK_JA[l]} onClick={() => onPick({ look: l })}>
            <svg viewBox="0 0 62 62" width="62" height="62" aria-hidden>
              <rect width="62" height="62" fill="#fff4dc" />
              {/* two eyes: soft = round and low, normal = round, bold = narrow with a lash */}
              {l === 'soft' && <><circle cx="21" cy="34" r="6.5" fill="#5b4a6e" /><circle cx="41" cy="34" r="6.5" fill="#5b4a6e" /><circle cx="14" cy="42" r="5" fill="#f5889e" opacity=".55" /><circle cx="48" cy="42" r="5" fill="#f5889e" opacity=".55" /></>}
              {l === 'normal' && <><circle cx="21" cy="32" r="5" fill="#5b4a6e" /><circle cx="41" cy="32" r="5" fill="#5b4a6e" /><path d="M24 44q7 5 14 0" stroke="#5b4a6e" strokeWidth="3" fill="none" strokeLinecap="round" /></>}
              {l === 'bold' && <><ellipse cx="21" cy="32" rx="6" ry="4" fill="#5b4a6e" /><ellipse cx="41" cy="32" rx="6" ry="4" fill="#5b4a6e" /><path d="M13 26l8 3M49 26l-8 3" stroke="#5b4a6e" strokeWidth="3.2" strokeLinecap="round" /></>}
            </svg>
          </Chip>
        ))}
        {tab === 'robe' && ROBE_IDS.map((r) => (
          <Chip key={r} compact testId={r} on={(draft.robe ?? DEFAULT_ROBE) === r} label={ROBE_JA[r]} onClick={() => onPick({ robe: r })}>
            <RobeIcon robe={r} hex={MEMBER_COLORS[draft.colour].hex} />
          </Chip>
        ))}
      </div>
      <div style={{ minHeight: 22, textAlign: 'center', fontSize: 14, fontWeight: 800 }} data-fitting-note>{error === 'save_avatar' ? 'うまく とどかなかったよ。もういちど おしてね' : '\u00a0'}</div>
      <div style={{ display: 'flex', gap: 10, padding: '0 14px' }}>
        <button type="button" data-fitting-revert disabled={busy || !changed} onClick={onRevert} style={{ ...plate(), flex: 1, opacity: busy || !changed ? 0.5 : 1 }}>もどす</button>
        <button type="button" data-fitting-save disabled={busy} onClick={onSave} style={{ ...plate(true), flex: 1.4, opacity: busy ? 0.6 : 1 }}>{busy ? '…' : error === 'save_avatar' ? 'もういちど' : 'きる'}</button>
      </div>
      {onLeave && <button type="button" data-fitting-leave onClick={onLeave} style={{ ...plate(), position: 'absolute', right: 12, top: -62, minHeight: 48 }}>でる</button>}
    </div>
  );
}
