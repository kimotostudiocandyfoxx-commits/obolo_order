'use client';

import { InkButton, panelMask } from '@/components/brushui';
import type { HomePlanet } from '@obolo/shared';
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent as RMouseEvent, type PointerEvent as RPointerEvent } from 'react';
import {
  DEPART_MS,
  HOME_OBJECT_KINDS,
  introLine,
  introSeen,
  LONG_PRESS_MS,
  markIntroSeen,
  OBJECT_NAME,
  OBJECT_WHAT,
  objectArt,
  objectBox,
  SIT_MS,
  type HomeObjectKind,
  type ObjectBox,
} from '@/lib/planetTemplate/homeObjects';
import { playSample } from '@/lib/planetTemplate/sfx';
import type { ObjectLight } from '@/lib/planetTemplate/homeTime';
import { armShowStart } from '@/lib/player/showStart';
import s from './HomeObjects.module.css';

/**
 * Client 2026-12-08 (ホームの設計): the seat (front left → 見て楽しむ), the vehicle (back left → 動かして遊ぶ) and your
 * own place (back right → マイ〇〇) on every planet home. No words on the screen: they breathe and glint so they read as
 * something to touch; a long press shows the name; the first visit walks through the three once (and 〔？〕 again).
 * A tap plays its little scene — you pop onto the seat / you hop in and it leaves — then `onAct` opens the mode.
 */
export function HomeObjects({
  planet,
  W,
  H,
  me,
  hidden,
  onAct,
  light = null,
  still = false,
  place,
  artOf,
  magic = false,
  tourAsk = 0,
}: {
  planet: HomePlanet;
  W: number;
  H: number;
  /** your picture on this planet (sits on the seat, gets in the vehicle) */
  me: string | null;
  /** something is over the home (a show, a work, the profile): the things step away */
  hidden: boolean;
  /** after the scene: open what it starts (the seat / the vehicle: the show in that mode; mine: your place) */
  onAct: (kind: HomeObjectKind) => void;
  /** step 4 (時間帯): the band's light on the painted cut-outs (homeTime objectLight; null: as painted) */
  light?: ObjectLight | null;
  /** client 2026-12-11: the story's home — the three on screen as painted, not pressed (the story opens them itself), no tour */
  still?: boolean;
  /** client 2026-12-11 (AC homes): where each one is on this home (px) and its layer — the AC plan (lib/acHome/layout.ts);
   * `aura`: your place stands on its painted landmark — a small one there, a pulse of light under it */
  place?: Partial<Record<HomeObjectKind, ObjectBox & { z?: number; aura?: boolean; ground?: boolean; quiet?: boolean }>>;
  /** client 2026-12-11 (AC homes): the things' own pictures (the AC repaint) */
  artOf?: (kind: HomeObjectKind) => string;
  /** client 2026-12-11 (AC homes): they float in the air with a rune circle, drifting motes and a slow bob */
  magic?: boolean;
  /** client 2026-12-11 (no 〔?〕 button — ask Bati): counts up each time Bati is asked 「使い方」; each new count starts the tour */
  tourAsk?: number;
}) {
  const [scene, setScene] = useState<HomeObjectKind | null>(null);
  const [named, setNamed] = useState<HomeObjectKind | null>(null);
  const [tour, setTour] = useState<number | null>(null);
  const press = useRef<{ kind: HomeObjectKind; timer: ReturnType<typeof setTimeout>; long: boolean } | null>(null);
  const sceneTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // the first visit: the three, one after another (once on this device)
  useEffect(() => {
    if (hidden || still || introSeen()) return;
    const id = setTimeout(() => setTour(0), 900);
    return () => clearTimeout(id);
  }, [hidden, still]);
  useEffect(() => {
    if (!tourAsk || still) return;
    setScene(null);
    setNamed(null);
    setTour(0);
  }, [tourAsk, still]);
  useEffect(() => () => {
    if (sceneTimer.current) clearTimeout(sceneTimer.current);
    if (press.current) clearTimeout(press.current.timer);
  }, []);
  // the scene is over once the show is up (client 2026-12-08, 「旅の重くてカタカタする部分」: the departed vehicle, its glows
  // and blend layers had stayed mounted and animating under the whole ride), and on the way back
  useEffect(() => {
    if (!hidden) {
      setScene(null);
      return;
    }
    const id = setTimeout(() => setScene(null), 700);
    return () => clearTimeout(id);
  }, [hidden]);
  useEffect(() => {
    if (!named) return;
    const id = setTimeout(() => setNamed(null), 1800);
    return () => clearTimeout(id);
  }, [named]);

  const act = (kind: HomeObjectKind) => {
    if (scene) return;
    // stage 1 (C13): the first-visit hint never blocks — touching a thing ends the hint and does what it does
    if (tour !== null) {
      markIntroSeen();
      setTour(null);
    }
    setNamed(null);
    if (kind === 'mine') {
      playSample('tap', 0.7);
      setScene('mine');
      sceneTimer.current = setTimeout(() => onAct('mine'), 200);
      return;
    }
    // inside the tap: the media and the audio clock are unlocked now, so the show may sound when it starts after the scene
    armShowStart(planet);
    playSample(kind === 'seat' ? 'pop' : 'warp', kind === 'seat' ? 0.8 : 0.55);
    setScene(kind);
    sceneTimer.current = setTimeout(() => onAct(kind), kind === 'seat' ? SIT_MS : DEPART_MS);
  };

  const endTour = () => {
    markIntroSeen();
    setTour(null);
  };
  const nextTour = () => {
    playSample('tap', 0.5);
    if (tour === null) return;
    if (tour >= HOME_OBJECT_KINDS.length - 1) endTour();
    else setTour(tour + 1);
  };

  /** the press: a tap plays the scene, a long press shows the name (the thing itself and its core above the residents) */
  const pressOf = (kind: HomeObjectKind) => ({
    onPointerDown: (e: RPointerEvent) => {
      e.stopPropagation();
      if (press.current) clearTimeout(press.current.timer);
      const p = { kind, long: false, timer: setTimeout(() => {
        p.long = true;
        setNamed(kind);
      }, LONG_PRESS_MS) };
      press.current = p;
    },
    onPointerUp: () => press.current && clearTimeout(press.current.timer),
    onPointerCancel: () => press.current && clearTimeout(press.current.timer),
    onPointerLeave: () => press.current && clearTimeout(press.current.timer),
    onContextMenu: (e: RMouseEvent) => e.preventDefault(),
    onClick: (e: RMouseEvent) => {
      e.stopPropagation();
      const p = press.current;
      press.current = null;
      if (p?.long && p.kind === kind) return;
      act(kind);
    },
  });

  if (hidden && !scene) return null;
  const boxes = HOME_OBJECT_KINDS.map((k) => ({ kind: k, b: place?.[k] ?? objectBox(planet, k, W, H) }));
  const pic = (kind: HomeObjectKind) => artOf?.(kind) ?? objectArt(planet, kind, W, H);
  const tourKind = tour === null ? null : HOME_OBJECT_KINDS[tour];
  const tourBox = tourKind ? boxes.find((x) => x.kind === tourKind)!.b : null;

  return (
    <>
      {boxes.map(({ kind, b }, i) => (
        <button
          key={kind}
          type="button"
          // client 2026-12-12: a thing standing on the painted floor / water (`ground`) keeps still, with a contact shadow
          className={magic && !('ground' in b && b.ground) ? `${s.obj} ${s.magic}` : s.obj}
          tabIndex={still ? -1 : undefined}
          data-aura={'aura' in b && b.aura ? '1' : undefined}
          data-quiet={'quiet' in b && b.quiet ? '1' : undefined}
          data-kind={kind}
          data-planet={planet}
          data-scene={scene === kind ? '1' : scene ? 'other' : undefined}
          data-tour={tourKind === kind ? '1' : undefined}
          data-set={b.set ? '1' : undefined}
          style={{ left: b.l, top: b.t, width: b.w, height: b.h, '--i': i, ...('z' in b && b.z != null ? { zIndex: b.z } : {}), ...(still ? { pointerEvents: 'none' } : {}) } as CSSProperties}
          aria-label={kind === 'mine' ? OBJECT_NAME[planet].mine : `${OBJECT_NAME[planet][kind]}（${OBJECT_WHAT[planet][kind]}）`}
          data-testid={`home-object-${kind}`}
          {...pressOf(kind)}
        >
          {magic && !('ground' in b && b.ground) ? <MagicUnder aura={'aura' in b && !!b.aura} /> : b.set ? null : b.pad ? <i className={s.pad} aria-hidden /> : <i className={s.shadow} aria-hidden />}
          <i className={s.glow} aria-hidden />
          <span className={s.bob}>
            {/* its own little life (the UFO's beam under it) */}
            {kind === 'ride' && planet === 'mars' && <i className={s.beam} aria-hidden />}
            {<img
              className={s.pic}
              src={pic(kind)}
              alt=""
              draggable={false}
              decoding="async"
              style={b.flip || light?.filter ? { ...(b.flip ? { transform: 'scaleX(-1)' } : {}), ...(light?.filter ? { filter: light.filter } : {}) } : undefined}
              onError={(e) => ((e.currentTarget.style.visibility = 'hidden'))}
            />}
            {/* the band's light, clipped to the thing's own shape (the same picture as its mask) */}
            {light && !magic && (
              <i
                className={s.relit}
                data-set={b.set ? '1' : undefined}
                aria-hidden
                style={{
                  background: light.wash,
                  mixBlendMode: light.blend,
                  opacity: light.alpha,
                  WebkitMaskImage: `url(${objectArt(planet, kind, W, H)})`,
                  maskImage: `url(${objectArt(planet, kind, W, H)})`,
                  ...(b.flip ? { transform: 'scaleX(-1)' } : {}),
                }}
              />
            )}
            {/* you, on the seat / in the vehicle, for the moment before it starts */}
            {scene === kind && kind !== 'mine' && me && <img className={s.me} data-kind={kind} src={me} alt="" draggable={false} />}
            {!magic && <Life planet={planet} kind={kind} flip={b.flip} />}
          </span>
          <i className={s.glint} aria-hidden />
          {named === kind && (
            <span className={s.name} data-side={b.cx > W / 2 ? 'r' : 'l'}>
              <b>{OBJECT_NAME[planet][kind]}</b>
              {kind !== 'mine' && <small>{OBJECT_WHAT[planet][kind]}</small>}
            </span>
          )}
        </button>
      ))}
      {/* each thing's core, above the residents and their name tags (a tag drifting over the boat must not take its tap) */}
      {!hidden && !scene && !still &&
        boxes.map(({ kind, b }) => (
          <button
            key={`core-${kind}`}
            type="button"
            className={s.core}
            tabIndex={-1}
            aria-hidden
            data-testid={`home-object-core-${kind}`}
            style={{ left: b.l + b.w * 0.22, top: b.t + b.h * 0.28, width: b.w * 0.56, height: b.h * 0.56 }}
            {...pressOf(kind)}
          />
        ))}
      {tourBox && tourKind && (
        <div className={s.tour} role="dialog" aria-label="つかいかた" data-testid="home-objects-tour">
          <i
            className={s.spot}
            style={{ left: tourBox.cx - Math.max(tourBox.w, tourBox.h) * 0.62, top: tourBox.t + tourBox.h / 2 - Math.max(tourBox.w, tourBox.h) * 0.62, width: Math.max(tourBox.w, tourBox.h) * 1.24, height: Math.max(tourBox.w, tourBox.h) * 1.24 }}
          />
          <p
            className={s.say}
            onClick={nextTour}
            data-at={tourBox.t + tourBox.h / 2 > H * 0.55 ? 'above' : 'below'}
            style={{
              ...panelMask(`tour-${tourKind}`),
              left: W < 340 ? W / 2 : Math.min(Math.max(tourBox.cx, 160), W - 160),
              top: tourBox.t + tourBox.h / 2 > H * 0.55 ? tourBox.t - 14 : tourBox.b + 14,
            }}
          >
            {introLine(planet, tourKind)}
            <span className={s.step}>
              {(tour ?? 0) + 1} / 3 ・ タップでつぎへ
            </span>
          </p>
          <div className={s.skip}>
            <InkButton
              variant="secondary"
              size="sm"
              sound="cancel"
              onClick={(e) => {
                e.stopPropagation();
                endTour();
              }}
              data-testid="home-objects-tour-skip"
            >
              とじる
            </InkButton>
          </div>
        </div>
      )}
    </>
  );
}

/** the AC homes' things (client 2026-12-11): a slowly turning rune circle of light under each, motes drifting up past it, a
 * faint trail; your place (painted in the stage): a soft pulse of light on it */
function MagicUnder({ aura }: { aura: boolean }) {
  return (
    <>
      <i className={aura ? s.auraRing : s.rune} aria-hidden>
        {!aura && (
          <svg viewBox="0 0 100 100" aria-hidden>
            <circle cx="50" cy="50" r="46" />
            <circle cx="50" cy="50" r="36" strokeDasharray="3 5" />
            <path d="M50 6 L88 72 L12 72 Z M50 94 L12 28 L88 28 Z" />
          </svg>
        )}
      </i>
      {[0, 1, 2, 3, 4].map((n) => (
        <i key={n} className={s.mote} style={{ '--n': n } as CSSProperties} aria-hidden />
      ))}
    </>
  );
}

/**
 * each thing's small life on top of its breath (cheap: a few transformed dots, no canvas) — the submarine's bubbles, the
 * sled's runners catching the light, the plane's wind, the boat's ripples, the lamp of your place
 */
function Life({ planet, kind, flip }: { planet: HomePlanet; kind: HomeObjectKind; flip: boolean }) {
  if (kind === 'mine') return <i className={s.lamp} aria-hidden />;
  if (kind !== 'ride') return <i className={s.warm} aria-hidden />;
  if (planet === 'neptune')
    return (
      <>
        {[0, 1, 2, 3].map((n) => (
          <i key={n} className={s.bubble} style={{ '--n': n } as CSSProperties} aria-hidden />
        ))}
      </>
    );
  if (planet === 'pluto') return <i className={s.runner} aria-hidden />;
  if (planet === 'jupiter')
    return (
      <>
        {[0, 1, 2].map((n) => (
          <i key={n} className={s.wind} data-flip={flip ? '1' : undefined} style={{ '--n': n } as CSSProperties} aria-hidden />
        ))}
      </>
    );
  if (planet === 'mercury') return <i className={s.ripple} aria-hidden />;
  return null;
}
