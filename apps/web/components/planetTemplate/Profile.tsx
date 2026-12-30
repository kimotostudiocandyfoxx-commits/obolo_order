'use client';

import { VisitButton } from '@/components/planet/VisitButton';
import { offersVisit } from '@/lib/planet/visitLink';
import { FitText } from '@/components/player/controls/FitText';
import { RoomButtons } from '@/components/player/RoomButtons';
import { GestureHint, useGestures } from '@/components/player/useGestures';
import { isRoomTypePlanet, type HomePlanet, type HomeWork } from '@obolo/shared';
import { useRef, type ReactNode } from 'react';
import { templateConfig } from '@/lib/planetTemplate/config';
import { swallowNextClick } from '@/lib/planetTemplate/pinch';
import { personRoom } from '@/lib/player/planetRooms';
import s from './PlanetTemplate.module.css';
import { ProfileRoom, roomShelfStyle, useElementSize } from './ProfileRoom';
import { ScopeChips } from './ScopeChips';
import { InkIconButton, InkPanel } from '@/components/brushui';
import { BackGlyph, InkLine } from './InkGlyphs';

/** one person on the profile's top row (the first is always じぶん) */
export interface ProfilePerson {
  id: string;
  name: string;
  figure: string | null;
  /** Saturn: the chibi that pops out of their kororins */
  chibi?: string | null;
  works: HomeWork[];
  mine?: boolean;
  /** client 2026-11-28: a resident with the ♡ off — not on the home any more, still here (dimmed) to give the ♡ back */
  rest?: boolean;
}

/** client 2026-11-28: the ♡ of a resident on their profile (the residents are oshi from the start); null: no ♡ (members, ダチ) */
export type ProfileHeart = (p: ProfilePerson) => { on: boolean; toggle: () => void } | null;

/** what a planet's profile middle gets (02〜: Saturn's stage of kororins, Jupiter's atelier frames, Mercury's beach speakers …) */
export interface ProfileMiddle {
  planet: HomePlanet;
  person: ProfilePerson;
  /** a work tapped in the middle (opens it the planet's way) */
  open: (w: HomeWork) => void;
  /** the work opened now (from the middle), if any */
  current: string | null;
}
export type ProfileMiddleSlot = (m: ProfileMiddle) => ReactNode;

/** the default middle until the planet's own: the person's works in two columns, newest first */
export const defaultProfileMiddle: ProfileMiddleSlot = ({ person, open }) =>
  person.works.length ? (
    <div className={s.grid}>
      {person.works.map((w) => {
        const pic = w.thumbUrl || (w.kind === 'jupiter_post' ? w.url : null);
        return (
          <button key={w.id} type="button" className={s.cell} style={pic ? { backgroundImage: `url(${pic})` } : undefined} onClick={() => open(w)} aria-label={w.title || w.text || 'さくひん'}>
            {pic ? '' : w.title || w.text}
          </button>
        );
      })}
    </div>
  ) : (
    <div className={s.empty}>
      <InkLine>まだ、ここには何もないよ</InkLine>
    </div>
  );

/**
 * 3-5 the profile (per planet, the same skeleton): on top ← and the ダチ list (じぶん first, the one shown lit up);
 * at the bottom the owner's big figure (spilling over the edge) with their name beside it; the middle is the planet's.
 */
export function Profile({
  planet,
  people,
  current,
  onPick,
  onBack,
  middle = defaultProfileMiddle,
  full = false,
  onOpen,
  openedId = null,
  heart,
}: {
  heart?: ProfileHeart;
  planet: HomePlanet;
  people: ProfilePerson[];
  current: string;
  onPick: (id: string) => void;
  onBack: () => void;
  middle?: ProfileMiddleSlot;
  /** the middle takes the whole screen (under the top row and the name): Saturn's 2D stage */
  full?: boolean;
  onOpen: (person: ProfilePerson, w: HomeWork) => void;
  openedId?: string | null;
}) {
  const cfg = templateConfig(planet);
  // client 2026-12-06 (the shared gestures): the profile is a sheet that came up from below — a swipe down closes it
  // (not over the scrolling shelf, which scrolls), a double tap cheers
  const g = useGestures({ onClose: onBack, onCheer: () => undefined });
  const root = useRef<HTMLDivElement>(null);
  const size = useElementSize(root);
  const who = people.find((p) => p.id === current) ?? people[0];
  if (!who) return null;
  const hearted = heart?.(who) ?? null;
  // client 2026-12-06: on the six room planets the profile is the person's own room (a type in their member colour)
  const room = isRoomTypePlanet(planet) ? personRoom(planet, who.id, who.works[0] ?? null) : null;
  const shelf = room && isRoomTypePlanet(planet) && !full ? roomShelfStyle(planet, room, size) : undefined;
  // the room stands on the left, sideways: the works go on a panel at its right
  const side = !!room && size.w > size.h && planet !== 'saturn' && !full;
  // audit H2: a computer / big screen — the top row and the name grow (CSS .profBig), never tiny on 1080p
  const big = size.w >= 1000 && size.h >= 700;
  return (
    <div ref={root} className={`${s.prof} ${big ? s.profBig : ''} touch-manipulation`} style={room ? undefined : { backgroundImage: `url(${cfg.art.profile})` }} {...g.bind} data-testid="profile" data-planet={planet} data-has-room={room ? '' : undefined}>
      {room && isRoomTypePlanet(planet) && <ProfileRoom planet={planet} room={room} size={size} work={who.works[0] ?? null} mine={!!who.mine} onOpen={(w) => onOpen(who, w)} />}
      <div className={s.profTop}>
        {/* M-R344: one press always goes back — it answers the first touch (the click after it is swallowed so it cannot
            land on the home underneath), and the button's reach is wider than its circle; the click stays for keyboards */}
        <InkIconButton
          label="もどる"
          size={40}
          sound="cancel"
          className={s.profBack}
          onPointerDownCapture={(e) => {
            if (e.button > 0) return;
            e.stopPropagation();
            swallowNextClick();
            onBack();
          }}
          onClick={onBack}
          data-testid="profile-back"
        >
          <BackGlyph />
        </InkIconButton>
        <div className={s.profList}>
          {people.map((p) => (
            <button key={p.id} type="button" className={`${p.id === who.id ? s.cur : ''} ${p.rest ? s.rest : ''}`} onClick={() => onPick(p.id)} aria-current={p.id === who.id} data-rest={p.rest ? '1' : undefined}>
              {p.figure ? <img src={p.figure} alt="" draggable={false} /> : <i className={s.blank} />}
              <FitText text={p.mine ? 'じぶん' : p.name} max={big ? 13 : 9} min={7} className={s.listName} />
            </button>
          ))}
        </div>
      </div>
      <div className={`${s.profMid} ${full ? s.profFull : ''} ${side ? s.profSide : ''} ${side && !who.works.length ? s.profSideEmpty : ''}`} style={shelf} data-gesture-skip>
        {side ? (
          // shared layout round 2 (iPad sideways: the right half was only a dark blur): the works on a painted panel
          // beside the room, and a word when there are none yet
          <InkPanel title={who.mine ? 'じぶんの作品' : `${who.name}の作品`} appear={false} className={s.sidePanel} id={`side-${who.id}`}>
            {who.works.length ? middle({ planet, person: who, open: (w) => onOpen(who, w), current: openedId }) : <p className={s.sideNone}>{who.mine ? `作ったら、ここに並ぶよ` : 'まだ作品がないよ'}</p>}
          </InkPanel>
        ) : (
          middle({ planet, person: who, open: (w) => onOpen(who, w), current: openedId })
        )}
      </div>
      {/* M-R352: one's own works — who may see each (みんな / ダチ / 自分だけ), changed here */}
      {who.mine && <ScopeChips works={who.works} />}
      <div className={s.profWho}>
        {who.figure ? <img src={who.figure} alt="" draggable={false} /> : null}
        {/* client 2026-12-06: the name on its own line (never 〔えびす / け〕), the rooms in one row under it */}
        <div className={s.whoText}>
          <FitText text={who.name} max={big ? 28 : 18} min={12} className={s.whoName} testId="profile-name" />
          {/* M-R412 追記2・3 (client 2026-12-04): the person's rooms — 〔マイアイランド〕… or 〔〇〇のシアター〕…, in the trip's order,
              each once they have a work of its kind */}
          {offersVisit(who, planet) && <VisitButton userId={who.id} planet={planet} style={{ marginTop: 6, height: 34, minWidth: 56, fontSize: 12 }} />}
          <RoomButtons personId={who.id} name={who.name} mine={!!who.mine} known={{ planet, works: who.works }} className={s.whoRooms} />
        </div>
        {hearted && (
          <button
            type="button"
            className={`${s.heartBtn} ${hearted.on ? s.on : ''}`}
            onClick={hearted.toggle}
            aria-label={hearted.on ? '推しをはずす' : '推す'}
            aria-pressed={hearted.on}
            data-testid="profile-oshi"
          >
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="M12 20.3s-7.6-4.6-7.6-10.2A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.6 2.7c0 5.6-7.6 10.2-7.6 10.2z" />
            </svg>
            <b>{hearted.on ? '推し' : '推す'}</b>
          </button>
        )}
      </div>
      {!who.mine && g.hearts}
      {/* below the top row (never over its names) */}
      {/* shared layout round 2: on one's own page there is no one to cheer — only the close */}
      {who.mine ? (
        <GestureHint id="profile-own" text="下にスワイプで閉じる" top="calc(env(safe-area-inset-top) + 104px)" />
      ) : (
        <GestureHint id="profile" text="下にスワイプで閉じる・ダブルタップで応援" top="calc(env(safe-area-inset-top) + 104px)" />
      )}
    </div>
  );
}
