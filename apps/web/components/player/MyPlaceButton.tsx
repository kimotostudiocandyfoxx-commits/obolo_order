'use client';

import { marsColourHex, type HomeWork } from '@obolo/shared';
import { useState } from 'react';
import { getApi } from '@/lib/api';
import { memberColourOfWork } from '@/lib/player/marsRoom';
import { placeLabel, type PlacePlanet } from '@/lib/player/places';
import { showOpener } from '@/lib/player/showOpener';
import { Place } from './Place';
import { PillGlyph } from './controls/GlowPill';

/** client 2026-12-06: drawn icons, no emoji */
const ICON: Record<PlacePlanet, 'radio' | 'game' | 'book' | 'art' | 'goods'> = { venus: 'radio', neptune: 'game', pluto: 'book', jupiter: 'art', uranus: 'goods' };
const NONE: Record<PlacePlanet, string> = {
  venus: 'まだ、放送する番組がありません',
  neptune: 'まだ、遊べるゲームがありません',
  pluto: 'まだ、並べる本がありません',
  jupiter: 'まだ、飾る作品がありません',
  uranus: 'まだ、並べるグッズがありません',
};

/**
 * Client 2026-12-04: everyone has a radio station (Venus), a game center (Neptune) and a library (Pluto) on their
 * profile, like 〔〇〇のシアター〕 — one's own: マイラジオ局 / マイゲームセンター / マイ図書館. No trip from a profile.
 * `works` given (a home's profile has them): shown as they are; none: loaded (GET /planet-home/<planet>/person/:id).
 */
export function MyPlaceButton({ planet, personId, name, mine = false, works, className = '' }: { planet: PlacePlanet; personId: string; name: string; mine?: boolean; works?: readonly HomeWork[]; className?: string }) {
  const [list, setList] = useState<readonly HomeWork[] | null>(null);
  const [empty, setEmpty] = useState(false);
  const [busy, setBusy] = useState(false);
  const open = async () => {
    if (busy) return;
    let ws = works ?? null;
    if (!ws) {
      setBusy(true);
      try {
        ws = (await getApi().planetPerson(planet, personId)).works;
      } catch {
        ws = [];
      } finally {
        setBusy(false);
      }
    }
    if (!ws.length) {
      setEmpty(true);
      setTimeout(() => setEmpty(false), 2400);
      return;
    }
    setList(ws);
  };
  return (
    <>
      <button
        type="button"
        className={className || 'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-sky-300/60 bg-sky-500/20 px-3.5 py-1.5 text-xs font-black text-sky-100'}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          void open();
        }}
        data-testid={`my-place-${planet}`}
      >
        <PillGlyph kind={ICON[planet]} size={15} />
        <span>{placeLabel(planet, name, mine)}</span>
      </button>
      {empty && (
        <span className="ml-2 text-xs text-white/70" data-testid="my-place-empty">
          {NONE[planet]}
        </span>
      )}
      {list && (() => {
        // client 2026-12-06: the place glows in its owner's member colour
        const c = memberColourOfWork(list[0]);
        // client 2026-12-07 (金星・海王星・冥王星・天王星のショー): your own radio station / game center / library / shop has 〔ショー〕 while that planet's home (its show) is up
        const opener = mine && (planet === 'venus' || planet === 'neptune' || planet === 'pluto' || planet === 'uranus') ? showOpener(planet) : null;
        const onShow = opener
          ? () => {
              setList(null);
              opener();
            }
          : undefined;
        return <Place planet={planet} work={null} maker={name} more={list} trip={false} accent={c ? marsColourHex(c) : null} onShow={onShow} onBack={() => setList(null)} />;
      })()}
    </>
  );
}
