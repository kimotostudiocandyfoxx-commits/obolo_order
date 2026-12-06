'use client';

import type { HomePlanet, HomeWork } from '@obolo/shared';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { narrate, stopNarration } from '@/lib/planetTemplate/castAudio';
import { castAsset, castMv, castOfWork, castTapVoice, type CastWorks } from '@/lib/planetTemplate/castWorks';
import { MIKIE_DRILL_MV } from '@/lib/onboarding/lap2/mars';
import { soundScope } from '@/lib/planetTemplate/sfx';
import { CUP_MS } from '@/lib/planetTemplate/sound';
import c from './Cast.module.css';
import { PictureBook } from './PictureBook';
import { TapGame } from './TapGame';
import { PooledMedia } from '@/components/player/PooledMedia';

/**
 * The line a cast member says as their work opens (Jupiter: the art's title; Uranus: the goods; Neptune: the game's
 * name — handoff planets-08 §3). The tap itself starts it (lib/planetTemplate/castAudio tapVoice, inside the gesture);
 * here it is only made sure of — in ▶, where nothing was tapped, this is what starts it — and stopped when the work
 * closes. A work that is not the cast's: nothing.
 */
export function useCastVoice(planet: HomePlanet, work: Pick<HomeWork, 'id'>): void {
  const id = work.id;
  useEffect(() => {
    const m = castOfWork({ id });
    const url = m ? castTapVoice(m.cast, planet) : null;
    if (!url) return;
    narrate(url);
    return () => stopNarration();
  }, [planet, id]);
}

export interface CastViewerProps {
  planet: 'mars' | 'uranus' | 'pluto' | 'neptune';
  cast: CastWorks;
  /** the viewer's own box (the five's .vw classes and place) */
  className: string;
  /** Mars: the five's square screen */
  screenClass?: string;
  style: CSSProperties;
  /** in ▶: nothing is pressed; Mars plays the song once to its end, then `onDone` */
  playing?: boolean;
  onDone?: () => void;
  /** Pluto: the book has closed and flown away — the work closes */
  onFinish?: () => void;
  /** the title under the work (the five's own, in the work's font) */
  title: ReactNode;
}

/**
 * How the cast's works open on Mars, Uranus, Pluto and Neptune (handoff planets-08 §3 / §6, the prototype's sapViewer):
 *  - Mars: the Sushimon's short film (2.67 s, made seamless at its loop point: scripts/planet-home/mvloop.py) loops (no sound of its own) under their song; the others'
 *    Jupiter art moves slowly under their song. The song plays until the work is closed (▶: once, to its end).
 *  - Uranus: the goods item's own picture; its maker says its name and a line as it opens; a mug clinks.
 *  - Pluto: the picture book. - Neptune: the tap game, its maker saying its name.
 * (Venus needs nothing of its own: the show's picture and sound are a radio show's.)
 */
export function CastViewer({ planet, cast, className, screenClass, style, playing = false, onDone, onFinish, title }: CastViewerProps) {
  const done = useRef(onDone);
  done.current = onDone;
  const [away, setAway] = useState(false);
  // Uranus: a mug's own sound just after the shop's bell (the prototype's 420 ms)
  useEffect(() => {
    if (planet !== 'uranus' || !cast.goods.includes('マグカップ')) return;
    const sc = soundScope();
    sc.sfx('cup', CUP_MS);
    return () => sc.stop();
  }, [planet, cast]);
  // the book reads itself (title, then page after page): PictureBook owns its voice, so none is asked for here
  useCastVoice(planet, { id: planet === 'pluto' ? '' : `cast-${cast.key}-${planet}` });

  if (planet === 'mars' && cast.key === 'mikie') return <MikieDrillScreen className={className} screenClass={screenClass} style={style} playing={playing} onDone={() => done.current?.()} title={title} />;
  if (planet === 'mars') {
    const mv = castMv(cast);
    const art = castAsset(cast.key, 'art.webp');
    return (
      <div className={className} style={style} data-testid="five-viewer" data-kind="mv" data-cast={cast.key}>
        <div className={screenClass} data-testid="mv-screen">
          {mv ? <video src={mv} poster={art} muted loop playsInline autoPlay data-testid="cast-mv" /> : <i className={c.kb} style={{ backgroundImage: `url(${art})` }} data-testid="cast-mv-still" />}
        </div>
        <PooledMedia kind="audio" src={castAsset(cast.key, 'song.mp3')} autoPlay loop={!playing} onEnded={() => done.current?.()} onError={() => done.current?.()} />
        {title}
      </div>
    );
  }
  if (planet === 'uranus')
    return (
      <div className={`${className} ${c.photoWrap}`} style={style} data-testid="five-viewer" data-kind="goods" data-cast={cast.key}>
        <div className={c.photo} data-testid="cast-goods">
          <img src={castAsset(cast.key, 'goods.webp')} alt={cast.goods} draggable={false} />
        </div>
        {title}
      </div>
    );
  if (planet === 'pluto')
    return (
      <div className={`${className} ${c.bookWrap} ${playing ? '' : c.live} ${away ? c.away : ''}`} style={style} data-testid="five-viewer" data-kind="book" data-cast={cast.key}>
        {/* ▶: read to the last page, then the fly-away, then the play view's next work */}
        <PictureBook cast={cast} touch={!playing} onFinish={playing ? () => done.current?.() : onFinish} away={setAway} />
      </div>
    );
  return (
    <div className={`${className} ${c.gameWrap} ${playing ? '' : c.live}`} style={style} data-testid="five-viewer" data-kind="game" data-cast={cast.key}>
      <TapGame cast={cast} touch={!playing} />
      {title}
    </div>
  );
}

/**
 * M-R351: MIKIE⭐︎DRILL on Mars — her MV 『MIKIE⭐︎ドリル（feat. KIMORIN⭐︎）』 on the square screen (MIKIE_DRILL_MV: the video
 * once it is made; until then the song over her poster, its lines going by as in the story's SongShow). ▶: once, to its
 * end, then `onDone`.
 */
function MikieDrillScreen({ className, screenClass, style, playing, onDone, title }: { className: string; screenClass?: string; style: CSSProperties; playing: boolean; onDone: () => void; title: ReactNode }) {
  const mv = MIKIE_DRILL_MV;
  const [t, setT] = useState(0);
  const [dur, setDur] = useState(108);
  const intro = 4;
  const k = Math.min(mv.lines.length - 1, Math.max(0, Math.floor(((t - intro) / Math.max(1, dur - intro - 6)) * mv.lines.length)));
  const line = t >= intro ? mv.lines[k] : null;
  return (
    <div className={className} style={style} data-testid="five-viewer" data-kind="mv" data-cast="mikie">
      <div className={screenClass} data-testid="mv-screen" style={{ position: 'relative' }}>
        {mv.video ? (
          <video src={mv.video} poster={mv.poster} autoPlay playsInline loop={!playing} onEnded={onDone} onError={onDone} data-testid="mikie-mv" />
        ) : (
          <>
            <i className={c.kb} style={{ backgroundImage: `url(${mv.poster})` }} data-testid="cast-mv-still" />
            {line && (
              <span key={k} style={{ position: 'absolute', left: '6%', right: '6%', bottom: '6%', padding: '4px 6px', borderRadius: 8, background: 'rgba(0,0,0,0.6)', color: '#fff', fontSize: 12, fontWeight: 700, lineHeight: 1.35, textAlign: 'center' }} data-testid="mikie-line">
                {line.text.replaceAll('／', ' ')}
              </span>
            )}
          </>
        )}
      </div>
      {!mv.video && (
        <audio
          src={mv.src}
          autoPlay
          loop={!playing}
          onLoadedMetadata={(e) => Number.isFinite(e.currentTarget.duration) && setDur(e.currentTarget.duration)}
          onTimeUpdate={(e) => setT(e.currentTarget.currentTime)}
          onEnded={onDone}
          onError={onDone}
        />
      )}
      {title}
    </div>
  );
}
