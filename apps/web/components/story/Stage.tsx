'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { spriteUrl } from '@/lib/onboarding/media';
import { MOTION } from '@/lib/story/motion';
import { Halo, type HaloSpec } from './Halo';
import LAYERS from '@/lib/story/sprite-layers.json';
import MOUTHS from '@/lib/story/sprite-mouths.json';

/** a small motion that goes with a line (lib/story/expression.ts reactFor) */
export type Reaction = 'shock' | 'stare' | 'tremble';

/**
 * The story's stage (production UI 3–4, 11–12, 2026-10-15). Layers, back to front:
 *   background (far / mid / near) → characters → effects → words → UI
 * Characters: the one speaking is lit, the others step back into the dark. When several are on stage and
 * one speaks, the camera cuts to that one's bust-up, and the background changes with the cut (blurred,
 * tinted with that character's colour). While a voice plays the speaker's mouth moves (a small bob, or a
 * mouth picture when the character has one) and now and then the eyes blink.
 * Only position, scale and opacity animate (lightness rule).
 */
export interface CharSpec {
  /** where the feet stand (from the bottom) and how tall, in % of the screen */
  bottom: number;
  height: number;
  /** the face's height in the picture (0–1 from the top): the bust-up zooms here */
  face: number;
  /** the character's colour for the bust-up background */
  tint: string;
  /** a glowing eye that blinks and pulses with the voice (x, y in the picture, 0–1) */
  eye?: [number, number];
  /** how far the bust-up may zoom (small round characters stay small) */
  bustMax?: number;
  /** cinema: where this one's face sits in the close-up, % from the top (default MOTION.cinema.faceAt) — a tall one lower */
  bustFaceAt?: number;
  /** pictures for expressions: name → file (onboarding/<file>.webp) */
  faces?: Record<string, string>;
  /**
   * how the figure holds itself (client 2026-11-27, lib/story/motion.ts MOTION.poise): 'still' never bobs, hops or
   * breathes — MONBAN stands like a statue while he speaks; 'divine' floats very slowly inside a breathing corona
   * with a few motes of light — OBOLON. Without it: the usual hop, breath and bob of a mouthless speaker
   */
  poise?: 'still' | 'divine';
  /** the expression shown when none is set (a cast with no plain standing picture: kaiser1 has only its -x- poses) */
  rest?: string;
  /**
   * a disc of light behind the head, a layer of its own (onboarding/<file>.webp): its centre in the standing picture
   * (x, y: 0–1) and its diameter as a share of the picture's height. The poses share the standing picture's canvas
   * (scripts/cast/build.py), so one place fits them all
   */
  halo?: { file: string; x: number; y: number; size: number };
  /**
   * a painting of its own for the cinema close-up (days 1–2): shown instead of the standing picture pushed in.
   * height: how tall it is drawn (% of the screen), face: where the face is in it (0–1 from the top — it lands at
   * MOTION.cinema.faceAt), halo: the halo's place in this picture, fade: from where (0–1 down the picture) it fades
   * out — the painting ends at the chest
   */
  close?: { file: string; height: number; face: number; fade: number; halo?: { x: number; y: number; size: number } };
}

/** the expression / pose pictures made so far (onboarding/<char>-x-<expr>.webp, lib/story/expression.ts) */
const facesOf = (stem: string, exprs: string[]) => Object.fromEntries(exprs.map((e) => [e, `${stem}-${e}`]));
const POSES = ['talk', 'lecture', 'joy', 'point', 'shock', 'smug', 'tears', 'think'];
/** KIMORIN's repainted looks also blush (「ア、、、アイ//？」, client 2026-11-22; scripts/kimorin/build.py) */
const KIMORIN_POSES = [...POSES, 'blush'];
/** pictures that have been cut into layers (scripts/sprite-layers.py) — for the newer casts, only those */
const madeFaces = (stem: string, exprs: string[]) => facesOf(stem, exprs.filter((e) => `${stem}-${e}` in LAYERS));
/**
 * KIMORIN after the dragon (the small wing): from the Moon on his round sunglasses are over his eyes (story
 * M-R112) — the sunglasses-on poses as they are cut, the sunglasses-up ones (eyes glowing) for the rest
 */
// joy has no sunglasses-on picture yet: it stays on the standing picture rather than lifting the glasses (M-R170,
// QA 5 N5 — the glasses go up only where the story says so, with a face step)
const KIMORIN_FACES = { ...facesOf('kimorin-x', POSES.filter((p) => p !== 'joy')), ...madeFaces('kimorin-xs', KIMORIN_POSES) };
const MONBAN_FACES = facesOf('monban-x', ['talk', 'point', 'arms', 'stop']);
const FRIEND = ['talk', 'joy', 'shock'];

const CHAR: Record<string, CharSpec> = {
  // MONBAN, repainted 2026-11-27 (design/cast/ → scripts/cast/build.py, which prints these numbers): the figure fills
  // its picture (top 0.9%, feet 98.9%), the polished-gold eye is at (0.5, 0.103) in the standing picture and every pose
  // (the same canvas, the eye in the middle column). height 62 keeps him as tall on screen as the old picture at 74
  // (that one had 16% of headroom). eye: the small light on the metal of the eye, on the standing picture only.
  // halo: the golden disc behind the hood, as in the client's design (design/story/refs/client/monban.jpg: its centre
  // on the hood's brow, its outer ring about a third of his height across). close: the close-up painting, for the cinema
  monban: {
    bottom: 9,
    height: 62,
    face: 0.12,
    tint: '#c99a4a',
    // client 2026-12-11 (AC repaint, scripts/cast/build-ac.py): the gold eye sits higher and a touch right of centre
    eye: [0.515, 0.077],
    faces: MONBAN_FACES,
    poise: 'still',
    halo: { file: 'monban-halo', x: 0.515, y: 0.068, size: 0.38 },
    close: { file: 'monban-close', height: 74, face: 0.29, fade: 0.8, halo: { x: 0.503, y: 0.138, size: 0.96 } },
  },
  // M-R382 (client 2026-12-01): in the cinema close-up he came out far too big and cut off at the left — pushed in less
  // (about 1.5×, not 2.5×), so his head and shoulders sit whole in the middle of the screen, in every scene that uses him
  'kimorin-sun': { bottom: 10, height: 58, face: 0.22, tint: '#8a3a2e', faces: KIMORIN_FACES, bustMax: 1.1 },
  // KIMORIN before the dragon (no wing) and at the gate (sunglasses on, no eye glow)
  'kimorin-n': { bottom: 10, height: 58, face: 0.22, tint: '#8a3a2e', faces: facesOf('kimorin-n', POSES) },
  'kimorin-g': { bottom: 10, height: 58, face: 0.22, tint: '#8a3a2e', faces: facesOf('kimorin-g', POSES) },
  // KIMORIN's first look, the suspicious inventor (story M-R100): goggles on at the gate, pushed up from the
  // startle in the Earth temple until the Moon
  'kimorin-i': { bottom: 10, height: 58, face: 0.22, tint: '#b8b0a0', faces: madeFaces('kimorin-i', KIMORIN_POSES) },
  'kimorin-iu': { bottom: 10, height: 58, face: 0.22, tint: '#b8b0a0', faces: madeFaces('kimorin-iu', KIMORIN_POSES) },
  kimorin: { bottom: 10, height: 58, face: 0.22, tint: '#8a3a2e' },
  'kimorin-1': { bottom: 10, height: 58, face: 0.22, tint: '#8a3a2e' },
  'kimorin-2': { bottom: 10, height: 58, face: 0.22, tint: '#8a3a2e' },
  'kimorin-3': { bottom: 10, height: 58, face: 0.22, tint: '#8a3a2e' },
  'kimorin-8': { bottom: 10, height: 58, face: 0.22, tint: '#8a3a2e' },
  'kimorin-dragon': { bottom: 14, height: 70, face: 0.2, tint: '#7a2a20' },
  // the client's own picture (design/refs/2026-11-27-story/05): a pitch-black orb — since the AC repaint (client 2026-12-11,
  // design/style-ac/charref/obolon) in a blazing gold corona
  obolon: { bottom: 38, height: 28, face: 0.5, tint: '#cfd3e6', bustMax: 1.35, poise: 'divine' },
  // at the launch pit, lower and smaller: clear of MONBAN's halo in the still behind (QA 7, R3)
  'obolon-pit': { bottom: 22, height: 21, face: 0.5, tint: '#cfd3e6', bustMax: 1.8, poise: 'divine' },
  // client 2026-12-03 (「上すぎるし、でかすぎる」): their close-up shows the whole head and the chest, the face lower
  'takoyaki-brother': { bottom: 10, height: 60, face: 0.25, tint: '#d36a2a', faces: madeFaces('takoyaki-brother-x', FRIEND), bustMax: 0.72, bustFaceAt: 40 },
  'takoyaki-sister': { bottom: 10, height: 60, face: 0.25, tint: '#d35a8a', faces: madeFaces('takoyaki-sister-x', FRIEND), bustMax: 0.72, bustFaceAt: 40 },
  'daikon-kaiser': { bottom: 8, height: 70, face: 0.2, tint: '#7aa84a', faces: madeFaces('daikon-kaiser-x', FRIEND) },
  // the Kaiser grows each journey (client 2026-10-26): 1 the stern daikon on its roots (design/story/refs/cast/kaiser-journey1*)
  kaiser1: { bottom: 6, height: 72, face: 0.35, tint: '#7aa84a', faces: madeFaces('kaiser1-x', FRIEND), rest: 'talk' },
  freezy: { bottom: 8, height: 50, face: 0.2, tint: '#5aa8d8', faces: madeFaces('freezy-x', FRIEND) },
  hipokin: { bottom: 8, height: 70, face: 0.2, tint: '#c8504a', faces: madeFaces('hipokin-x', FRIEND) },
  'unchi-pinpon': { bottom: 10, height: 26, face: 0.4, tint: '#c89a5a', bustMax: 1.4, faces: madeFaces('unchi-pinpon-x', FRIEND) },
  // Venus's gorilla bosses (client art 2026-10-05; draft 21 brings them into the first journey)
  bossg: { bottom: 6, height: 70, face: 0.18, tint: '#3a3a40' },
  hatg: { bottom: 6, height: 66, face: 0.2, tint: '#c8a030' },
  longg: { bottom: 6, height: 70, face: 0.18, tint: '#a07ac8' },
  // KIMORIN's mother (second journey): right arm a silver hook, left arm a golden gatling (M-R135)
  mikie: { bottom: 8, height: 52, face: 0.22, tint: '#d0408a' },
  // M-R407: MISAKO⭐︎ — client 2026-12-05 design (design/cast/misako/ref.jpg): a small old lady, burgundy coat, pearls, gold
  // cat-eye sunglasses; standing (no longer the floating placeholder of light)
  misako: { bottom: 8, height: 48, face: 0.2, tint: '#8a1f3a' },
  // Uranus's madam, the crocodile lady in the wine-red gown (M-R251 review)
  crocopatra: { bottom: 8, height: 64, face: 0.12, tint: '#8a2a3a' },
  // Neptune's resident, the oni monk with the boombox (M-R341; the client's picture, out/res/onimonk-ref2.jpg)
  onimonk: { bottom: 6, height: 72, face: 0.14, tint: '#2a6a9a' },
  // the seven Sushimon (M-R336): small mascots, like うんちピンポンくん
  'sushi-sapon': { bottom: 10, height: 24, face: 0.4, tint: '#f08a4a', bustMax: 1.4 },
  'sushi-gari': { bottom: 10, height: 24, face: 0.4, tint: '#f0b0a0', bustMax: 1.4 },
  'sushi-ebi': { bottom: 10, height: 24, face: 0.4, tint: '#f09a5a', bustMax: 1.4 },
  'sushi-uni': { bottom: 10, height: 24, face: 0.4, tint: '#8a5a2a', bustMax: 1.4 },
  // client 2026-12-03: the muscular gekiga いかチョロ of the MV — tall (about four heads), his head near the top
  'sushi-ika': { bottom: 10, height: 40, face: 0.12, tint: '#e8d0d8', bustMax: 0.95, bustFaceAt: 26 },
  'sushi-shari': { bottom: 10, height: 24, face: 0.4, tint: '#e8e0c8', bustMax: 1.4 },
  'sushi-kani': { bottom: 10, height: 24, face: 0.4, tint: '#e0703a', bustMax: 1.4 },
  // her cat, Mii-chan (MIKIE⭐︎'s Bati)
  mii: { bottom: 10, height: 26, face: 0.4, tint: '#c8a070', bustMax: 1.4 },
  // client 2026-12-02: the visitor's own look full length and large (it was small, high up: the '@' default) — as tall
  // as KIMORIN, standing on the floor
  '@me': { bottom: 10, height: 58, face: 0.18, tint: '#9a7ac8' },
};
/** the cinema close-up's background: the scene behind, blurred and dark */
// client 2026-12-11: soft focus with the scene still there (was 18px / 40%: a dark smear)
const CINE_BACK = 'blur(9px) brightness(0.64) saturate(0.92)';
/** behind a bust-up on a planet's home: soft focus, the home still reads (client 2026-12-11) */
const HOME_BACK = 'blur(4px) brightness(0.72)';
const DEFAULT: CharSpec = { bottom: 12, height: 58, face: 0.25, tint: '#b08a4a' };
export const charSpec = (name: string): CharSpec => CHAR[name] ?? (name.startsWith('@') ? { bottom: 30, height: 34, face: 0.45, tint: '#9a7ac8' } : DEFAULT);
/** the halo behind a character's head, placed on its standing picture and poses (the row: components/story/StoryTalk.tsx) */
export const haloOf = (name: string): HaloSpec | undefined => {
  const h = CHAR[name]?.halo;
  return h ? { src: spriteUrl(h.file), x: h.x, y: h.y, size: h.size } : undefined;
};

/** Which picture on stage is the one who speaks. */
const SPEAKER: Record<string, string[]> = {
  MONBAN: ['monban'],
  KIMORIN: ['kimorin-sun', 'kimorin-n', 'kimorin-g', 'kimorin-i', 'kimorin-iu', 'kimorin', 'kimorin-1', 'kimorin-2', 'kimorin-3', 'kimorin-8', 'kimorin-dragon'],
  'KIMORIN⭐︎': ['kimorin-sun', 'kimorin', 'kimorin-1'],
  OBOLON: ['obolon', 'obolon-pit'],
  バティ: ['@bati', '@bati-weak'],
  たこ焼きブラザー: ['takoyaki-brother'],
  たこ焼きシスター: ['takoyaki-sister'],
  大根カイザー: ['kaiser1', 'daikon-kaiser'],
  フリージー: ['freezy'],
  ヒポキン: ['hipokin'],
  'MIKIE⭐︎DRILL': ['mikie'],
  'MISAKO⭐︎': ['misako'],
  うんちピンポンくん: ['unchi-pinpon'],
  ボスG: ['bossg'],
  ハットG: ['hatg'],
  ロングG: ['longg'],
  クロコパトラ: ['crocopatra'],
  オニモンク: ['onimonk'],
  サーぽん: ['sushi-sapon'],
  'ガリみ♡': ['sushi-gari'],
  えびすけ: ['sushi-ebi'],
  ウニまる: ['sushi-uni'],
  いかチョロ: ['sushi-ika'],
  しゃりお: ['sushi-shari'],
  かにぶぅ: ['sushi-kani'],
};
/** The one speaking is not among the pictures on stage (in the video, or off screen). */
export const OFFSTAGE = '__offstage__';
export function speakerSprite(who: string | null | undefined, names: string[]): string | null {
  if (!who) return null;
  return (SPEAKER[who] ?? []).find((n) => names.includes(n)) ?? OFFSTAGE;
}

/** Blinks every few seconds (true while the eyes are shut). */
function useBlink(on: boolean) {
  const [shut, setShut] = useState(false);
  useEffect(() => {
    if (!on) return;
    let t: ReturnType<typeof setTimeout>;
    const loop = () => {
      t = setTimeout(
        () => {
          setShut(true);
          t = setTimeout(() => {
            setShut(false);
            loop();
          }, 130);
        },
        2600 + Math.random() * 3200,
      );
    };
    loop();
    return () => clearTimeout(t);
  }, [on]);
  return shut;
}

/** An open-mouth patch over a still, following the voice's loudness like a standee's mouth layer. */
export function StillMouth({ url, talking, level, className }: { url: string; talking: boolean; level?: () => number; className: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!talking || !level) return setOpen(false);
    let raf = 0;
    let last = 0;
    let cur = false;
    const tick = (t: number) => {
      const want = level() > MOTION.lip.open;
      if (want !== cur && t - last > MOTION.lip.holdMs) {
        cur = want;
        last = t;
        setOpen(want);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [talking, level]);
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt="" className={className} style={{ opacity: open ? 1 : 0 }} aria-hidden />;
}

/**
 * client 2026-12-11 (アニメ映画のように): the one speaking, bust-up on the stage (not the cinema) — large, chest up, the face
 * near the upper third, as the film's talk frames them (components/story/StoryFilm.tsx); a small round one (sushi, OBOLON)
 * keeps its own cap. Was capped per character (0.72× for the takoyaki pair: the speaker barely grew).
 */
function filmZoom(spec: CharSpec): number {
  const fill = 62 / (spec.height * Math.max(0.35, 1 - spec.face * 1.6));
  if ((spec.bustMax ?? 0) >= 1.3) return Math.min(spec.bustMax!, fill);
  return Math.min(2.4, Math.max(1.45, fill));
}

/** where the stage's bust-up puts the face (% of the stage from the top; client 2026-12-11: the upper third) */
const STAGE_FACE_AT = 33;
/** the stage's bust-up zoom: a person ~90% of the stage tall (never past it), a small round one ~40% whole */
export function stageZoom(spec: { height: number }, compact: boolean, land = false): number {
  // a phone on its side: the stage is short, so the bust-up comes closer (a person ~130%, chest up; a round one ~55%)
  if (compact) return Math.min(land ? 3 : 2.3, Math.max(1, (land ? 55 : 40) / spec.height));
  return Math.min(land ? 2.2 : 1.5, Math.max(1, (land ? 130 : 90) / spec.height));
}

/** the screen on its side (a phone in landscape) */
function useLand(): boolean {
  const [land, setLand] = useState(false);
  useEffect(() => {
    const on = () => setLand(window.innerWidth > window.innerHeight * 1.2);
    on();
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return land;
}

/** client 2026-12-02: how much bigger the one speaking is when two stand together (the camera pushes in on them too) */
const TOGETHER_SPEAKER_SCALE = 1.35;

export function Cast({
  names,
  src,
  speaking,
  talking,
  expressions = {},
  level,
  react,
  slot,
  mirror,
  className = '',
  cinema = false,
  shot,
  together = false,
  clearBack = false,
  homeBack = false,
}: {
  /** client 2026-12-02: everyone stays on screen while one speaks (no bust-up of the speaker alone) */
  together?: boolean;
  /** the background is a per-speaker plate (s/bg-*, M-R472): it stays sharp behind the bust-up (only the floor shade) */
  clearBack?: boolean;
  /**
   * the background is a planet's home (the story on the home's stage set): it goes only a little soft and dim behind the
   * bust-up — the cinema's heavy blur turned the bright homes (Saturn's pastel records) into a dark smear of colour
   */
  homeBack?: boolean;
  /** days 1–2: the speaker alone and close, the camera cutting to each new speaker (MOTION.cinema) */
  cinema?: boolean;
  /** the line's kind of shot (lib/talk/direction.ts lineKind): a shout punches in with a shake, a muse pushes in slowly */
  shot?: 'punch' | 'push' | null;
  /** this picture is shown mirrored (a pose that would face the wrong way) */
  mirror?: string | null;
  /** the voice's loudness now (lip sync) */
  level?: () => number;
  /** the speaker's reaction to the line */
  react?: Reaction;
  names: string[];
  src: (name: string) => string | null;
  /** the picture of the one speaking now (null = nobody) */
  speaking: string | null;
  /** a voice is playing */
  talking: boolean;
  /** 〔表情：…〕 per picture */
  expressions?: Record<string, string>;
  /** spreads several characters across the screen */
  slot: (k: number, n: number) => CSSProperties;
  className?: string;
}) {
  // '' keeps a slot empty (someone in the video stands there); the one speaking may be off the cast
  // (OFFSTAGE: in the video) — then everyone on the cast steps back
  const real = names.filter(Boolean);
  const bust = !together && (real.length > 1 || (MOTION.soloBust && real.includes(speaking ?? ''))) && !!speaking && speaking !== OFFSTAGE;
  const tint = speaking ? charSpec(speaking).tint : '#000';
  // MONBAN comes and goes with black smoke
  const [smoke, setSmoke] = useState(0);
  const hadMonban = useRef(real.includes('monban'));
  useEffect(() => {
    const has = real.includes('monban');
    // (not in the cinema: there he comes up close for each of his lines, and the smoke would well up every time — the
    // story's own 〔登場：煙〕 step still brings it where he really appears)
    if (has !== hadMonban.current && !cinema) setSmoke((k) => k + 1);
    hadMonban.current = has;
  }, [real, cinema]);
  return (
    <>
      {smoke > 0 && <Smoke key={smoke} />}
      {/* the bust-up's background: the scene behind goes soft and takes the speaker's colour */}
      <div
        className="pointer-events-none absolute inset-0 z-[3] transition-opacity duration-300"
        // (cinema: much softer and darker — a figure painted in the still or the motion behind becomes a blur of colour,
        // never a second copy of the one in close-up: the two KIMORINs of D03-S004c, review of M-R251)
        style={clearBack ? { opacity: bust ? 1 : 0, background: 'linear-gradient(180deg, transparent 60%, rgba(0,0,0,0.45))' } : homeBack ? { opacity: bust ? 1 : 0, backdropFilter: HOME_BACK, WebkitBackdropFilter: HOME_BACK, background: 'linear-gradient(180deg, transparent 55%, rgba(0,0,0,0.5))' } : { opacity: bust ? 1 : 0, backdropFilter: cinema ? CINE_BACK : 'blur(6px) brightness(0.72)', WebkitBackdropFilter: cinema ? CINE_BACK : 'blur(6px) brightness(0.72)', background: `radial-gradient(ellipse at 50% 38%, ${tint}55 0%, transparent 62%), linear-gradient(180deg, transparent 55%, rgba(0,0,0,0.55))` }}
        aria-hidden
      />
      {names.map((name, k) => {
        if (!name) return null;
        const url = src(name);
        if (!url) return null;
        const expr = expressions[name] ?? charSpec(name).rest;
        const face = expr ? charSpec(name).faces?.[expr] : undefined;
        return (
          <Character
            key={name}
            name={name}
            // (spriteUrl: a repainted pose carries its version, lib/onboarding/media.ts REPLACED)
            url={face ? spriteUrl(face) : url}
            posed={!!face}
            lit={!speaking || speaking === name}
            bust={bust && speaking === name}
            hidden={bust && speaking !== name}
            talking={talking && speaking === name}
            level={level}
            react={speaking === name ? react : undefined}
            flip={mirror === name}
            // beside someone in the video ('' slot): a little smaller, kept inside the screen
            // '@bati-weak' (out of mana, D08-S001): the body a little see-through
            style={{
              ...(real.length < names.length ? { left: `${names.length === 2 ? [30, 70][k] : [22, 50, 78][k] ?? 50}%` } : slot(k, names.length)),
              // client 2026-12-02 (together): the one speaking steps in, a little right of the middle; the other aside
              ...(together && speaking && real.includes(speaking) ? { left: speaking === name ? '58%' : '20%', transition: 'left .45s cubic-bezier(.2,.8,.2,1)' } : together ? { transition: 'left .45s cubic-bezier(.2,.8,.2,1)' } : {}),
              ...(name === '@bati-weak' ? { opacity: 0.5 } : {}),
            }}
            scale={real.length < names.length ? 0.74 : together && speaking === name ? TOGETHER_SPEAKER_SCALE : 1}
            className={className}
            cinema={cinema}
            shot={speaking === name ? shot : null}
          />
        );
      })}
    </>
  );
}

/** the parts a layered pose has (scripts/sprite-layers.py writes the list) */
/**
 * the visitor's own picture is a transparent cut-out (client 2026-11-27: the looks made step by step are stored as PNG
 * cut-outs) — no rounded frame round it; the old opaque portraits (JPEG / WebP) keep theirs
 */
export const isCutOut = (url: string) => /\.png(?:$|[?#])/i.test(url) || url.startsWith('data:image/png');
const stemOf = (url: string) => url.match(/\/onboarding\/([^/]+)\.webp(?:\?.*)?$/)?.[1];
const layersOf = (url: string): string[] => {
  const stem = stemOf(url);
  return (stem && (LAYERS as Record<string, string[]>)[stem]) || [];
};
/**
 * Where a small mouth patch sits on its pose (scripts/kimorin/build.py finds the mouth by differencing the open-
 * and closed-mouth paintings): left, top, width, height as fractions of the picture. Poses without an entry
 * have a mouth layer the size of the whole picture.
 */
type MouthBox = { x: number; y: number; w: number; h: number };
const mouthBoxOf = (url: string): MouthBox | undefined => (MOUTHS as Record<string, MouthBox>)[stemOf(url) ?? ''];

function Character({ name, url: standing, posed: inPose, lit, bust, hidden, talking, level, react, style, className, scale = 1, flip = false, cinema = false, shot = null }: { shot?: 'punch' | 'push' | null; name: string; url: string; posed?: boolean; lit: boolean; bust: boolean; hidden: boolean; talking: boolean; level?: () => number; react?: Reaction; style: CSSProperties; className: string; scale?: number; flip?: boolean; cinema?: boolean }) {
  const base = charSpec(name);
  const C = MOTION.cinema;
  // the cinema close-up of one who has a close-up painting: that picture, drawn at its own size with the face where
  // the cinema puts faces — instead of the standing picture pushed in 2.5×
  const close = cinema && bust ? base.close : undefined;
  const url = close ? spriteUrl(close.file) : standing;
  const posed = !!inPose || !!close;
  const spec = close ? { ...base, bottom: 100 - C.faceAt - close.height * (1 - close.face), height: close.height, face: close.face } : { ...base, height: base.height * scale };
  const halo: HaloSpec | undefined = base.halo ? { src: spriteUrl(base.halo.file), ...(close ? (close.halo ?? base.halo) : base.halo) } : undefined;
  const shut = useBlink(!!spec.eye && !posed);
  const parts = layersOf(url);
  const layer = (k: string) => (parts.includes(k) ? url.replace(/\.webp(\?.*)?$/, `-${k}.webp$1`) : null);
  const mouth = layer('mouth');
  const mouthBox = mouthBoxOf(url);
  // a pose painted with the mouth open (joy, shock): a closed-mouth patch instead, shown while the voice is quiet
  // (scripts/mouth-fix.py, client 2026-10-29)
  const shutLayer = layer('shut');
  const lips = mouth ?? shutLayer;
  // lip sync: the open-mouth patch follows the voice's loudness (held a moment so it does not flicker)
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!talking || !lips || !level) return setOpen(false);
    let raf = 0;
    let last = 0;
    let cur = false;
    const tick = (t: number) => {
      const want = level() > MOTION.lip.open;
      if (want !== cur && t - last > MOTION.lip.holdMs) {
        cur = want;
        last = t;
        setOpen(want);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [talking, lips, level]);
  // the speaker takes the floor: a small hop (once each time this one starts speaking among others)
  const [hop, setHop] = useState(0);
  const wasLit = useRef(lit);
  useEffect(() => {
    if (lit && !wasLit.current) setHop((h) => h + 1);
    wasLit.current = lit;
  }, [lit]);
  // the bust-up: the same picture, bigger, its face near the upper third of the screen
  // cinema (days 1–2): much closer — the face nearly fills the width where the picture allows — and the face set at
  // MOTION.cinema.faceAt % from the top (its place on screen, worked out from where it stands)
  const own = name.startsWith('@') && name !== '@egg';
  // tall figures held small in the cinema (takoyaki pair, 2026-12-03 「でかすぎる」): a waist-up bust now, face kept low
  // client 2026-12-11 (「見切れてる・中央じゃない・でかすぎる」): the stage's bust-up framed like the film — the face at the upper
  // third (STAGE_FACE_AT), a person the picture ~90% of the stage tall (chest up, the head never cut), a small round one
  // (sushi, OBOLON) whole at ~40% — no longer pushed past the frame
  const compactFig = (spec.bustMax ?? 0) >= 1.3;
  const land = useLand();
  const zoom = bust ? (cinema ? (close ? 1 : spec.bustMax && spec.bustMax < 1.3 ? Math.min(1.75, filmZoom(spec)) : Math.min(spec.bustMax ? spec.bustMax * C.smallBoost : own ? 1.3 : C.zoom, C.zoom)) * (shot === 'punch' ? C.punch.zoom : 1) : stageZoom(spec, compactFig, land)) : 1;
  const faceY = 100 - spec.bottom - spec.height * (1 - spec.face);
  const faceAt = cinema ? (spec.bustFaceAt ?? C.faceAt) : compactFig ? STAGE_FACE_AT + 8 : STAGE_FACE_AT;
  const lift = bust ? `${((faceAt - faceY) / spec.height) * 100}%` : '0';
  // each time this one takes the floor in cinema: the camera pushes onto them (from the side they stood on)
  const [push, setPush] = useState(0);
  const wasBust = useRef(bust);
  useEffect(() => {
    if (cinema && bust && !wasBust.current) setPush((n) => n + 1);
    wasBust.current = bust;
  }, [bust, cinema]);
  const side = Math.sign(parseFloat(String(style.left ?? '50')) - 50) || 0;
  const box: CSSProperties = {
    ...style,
    ...(bust ? { left: '50%', maxWidth: cinema ? 'none' : '96%' } : {}),
    bottom: `${spec.bottom}%`,
    height: `${spec.height}%`,
    transformOrigin: `50% ${spec.face * 100}%`,
    transform: `translateX(-50%) translateY(${lift}) scale(${zoom})`,
    opacity: hidden ? 0 : ((style.opacity as number | undefined) ?? 1),
    transition: cinema
      ? `transform ${C.push.ms}ms cubic-bezier(.16,.84,.24,1), opacity ${hidden ? C.cutMs : 200}ms ease-out, left ${C.push.ms}ms cubic-bezier(.16,.84,.24,1)`
      : 'transform 320ms cubic-bezier(.2,.8,.2,1), opacity 260ms ease-out, left 320ms ease-out',
  };
  // the push-in (a fast move that settles) and, while they hold the floor, a slow drift closer
  const camera: CSSProperties | undefined =
    cinema && bust
      ? {
          transformOrigin: `50% ${spec.face * 100}%`,
          ['--from' as string]: `${C.push.from}`,
          ['--pan' as string]: `${side * C.push.panPct}%`,
          ['--drift' as string]: `${shot === 'push' ? C.muse.scale : C.drift.scale}`,
          ['--dpx' as string]: `${C.drift.px}%`,
          animation: `cinePush ${C.push.ms}ms cubic-bezier(.16,.84,.24,1) both, cineDrift ${shot === 'push' ? C.muse.ms : C.drift.ms}ms ease-in-out ${C.push.ms}ms infinite alternate${shot === 'punch' ? `, cineShake ${C.punch.shakeMs}ms ease-in-out` : ''}`,
        }
      : undefined;
  const dim = lit ? 'none' : `brightness(${MOTION.dim.brightness}) saturate(${MOTION.dim.saturate})`;
  const img = `h-full w-auto max-w-none select-none object-contain`;
  // breathing while quiet; the reaction of the line on top
  const life: CSSProperties = {
    ['--breath' as string]: `${MOTION.breath.amount / 100}`,
    ['--hop' as string]: `${-MOTION.hop.height}%`,
    ['--jump' as string]: `${-MOTION.react.shock.jump}%`,
    ['--trem' as string]: `${MOTION.react.tremble.px}px`,
    ['--stare' as string]: `${MOTION.react.stare.zoom}`,
    transformOrigin: '50% 100%',
    animation:
      react === 'shock'
        ? `reactJump ${MOTION.react.shock.ms}ms cubic-bezier(.2,1.6,.4,1)`
        : react === 'tremble'
          ? `reactTremble ${MOTION.react.tremble.ms}ms linear 8`
          : react === 'stare'
            ? `reactStare ${MOTION.react.stare.ms}ms ease-out forwards`
            : spec.poise
              ? undefined
              : !talking && MOTION.breath.amount
                ? `stageBreathe ${MOTION.breath.period}ms ease-in-out infinite`
                : undefined,
  };
  const divine = spec.poise === 'divine';
  const P = MOTION.poise;
  return (
    <div className={`pointer-events-none absolute z-[4] aspect-auto ${className}`} style={box} aria-hidden data-bust={bust ? name : undefined}>
      <div key={`c${push}${shot ?? ''}`} className="relative h-full" style={camera}>
      <div key={hop} className="relative h-full" style={undefined /* client 2026-12-11: no hop when one takes the floor (a film, not the chats' lively look) */}>
        {/* a mouthless speaker bobs with the voice — never the poised ones (MONBAN stands still, OBOLON floats slowly) */}
        <div className={`relative h-full ${divine ? 'divine-float' : ''}`} style={{ ...life, ...(divine ? { ['--float' as string]: `${P.divine.floatPct}%`, animationDuration: `${P.divine.floatMs}ms` } : {}), /* client 2026-12-11: a mouthless speaker no longer bobs with the voice (the chats' lively look) */ }}>
          {divine && <DivineAura lit={lit} talking={talking} />}
          <div key={url} className={`relative h-full ${divine ? '' : 'drop-shadow-[0_18px_40px_rgba(0,0,0,0.6)]'} ${posed && !spec.poise ? 'animate-[fadeIn_0.3s_ease-out]' : ''}`} style={{ filter: dim, ...(flip ? { transform: 'scaleX(-1)' } : {}) }}>
            {/* the halo: behind the picture (its place in the close-up painting is that picture's own), dimmed with him
                when he steps back */}
            {halo && <Halo at={halo} lit={lit} />}
            {layer('tail') && (
              // the tail feathers sway on their own, behind the body
              // eslint-disable-next-line @next/next/no-img-element
              <img src={layer('tail')!} alt="" draggable={false} className={`absolute inset-0 ${img}`} style={{ transformOrigin: '50% 78%', animation: MOTION.tail.deg ? `tailSway ${MOTION.tail.period}ms ease-in-out infinite` : undefined, ['--tail' as string]: `${MOTION.tail.deg}deg` }} />
            )}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={layer('body') ?? url} alt="" draggable={false} className={`relative ${img} ${own && !name.startsWith('@bati') && !isCutOut(url) ? 'rounded-[2rem]' : ''}`} style={close ? { WebkitMaskImage: `linear-gradient(to bottom, #000 ${close.fade * 100}%, transparent)`, maskImage: `linear-gradient(to bottom, #000 ${close.fade * 100}%, transparent)` } : undefined} />
            {mouth && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={mouth}
                alt=""
                draggable={false}
                className={mouthBox ? 'absolute max-w-none select-none' : `absolute inset-0 ${img}`}
                style={{ opacity: open ? 1 : 0, ...(mouthBox ? { left: `${mouthBox.x * 100}%`, top: `${mouthBox.y * 100}%`, width: `${mouthBox.w * 100}%`, height: `${mouthBox.h * 100}%` } : {}) }}
              />
            )}
            {shutLayer && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={shutLayer} alt="" draggable={false} className={`absolute inset-0 ${img}`} style={{ opacity: talking && !open ? 1 : 0 }} />
            )}
            {layer('eyes') && (
              // KIMORIN's eye slits: a glow that breathes (the sunglasses poses have none). A 'still' one's would stay faint
              // and still (MONBAN's repainted poses have no glow layer at all: the eye is polished metal, client 2026-11-27)
              // eslint-disable-next-line @next/next/no-img-element
              <img src={layer('eyes')!} alt="" draggable={false} className={`absolute inset-0 ${img}`} style={spec.poise === 'still' ? { opacity: P.still.eyeLayer } : { animation: `eyeGlow ${MOTION.eyes.period}ms ease-in-out infinite`, ['--eyeMin' as string]: `${MOTION.eyes.min}`, ['--eyeMax' as string]: `${MOTION.eyes.max}` }} />
            )}
          </div>
          {spec.eye && !posed && (
            <span
              // a small light on the metal of the eye — it does not flare with the voice (client 2026-11-27)
              className="absolute h-[1.1%] w-[2.4%] -translate-x-1/2 -translate-y-1/2 rounded-full transition-opacity duration-300"
              style={{
                left: `${spec.eye[0] * 100}%`,
                top: `${spec.eye[1] * 100}%`,
                background: 'radial-gradient(circle, rgba(255,244,210,0.9) 0%, rgba(255,206,120,0.35) 45%, transparent 75%)',
                opacity: shut ? 0 : lit ? P.still.eyeLight : 0.15,
              }}
            />
          )}
        </div>
      </div>
      </div>
    </div>
  );
}

/**
 * OBOLON's light (client 2026-11-27: 神々しく、ゆっくり — no shaking; a very few mystical lights): behind the orb a thin
 * white corona that breathes slowly, and a handful of small motes drifting up around it. All CSS (globals.css
 * .divine-*): transform and opacity only; with prefers-reduced-motion nothing moves and the motes are not shown.
 */
function DivineAura({ lit, talking }: { lit: boolean; talking: boolean }) {
  const P = MOTION.poise.divine;
  // placed after mounting (random places would differ between the server's HTML and the browser)
  const [motes, setMotes] = useState<{ x: number; y: number; size: number; dur: number; delay: number; sway: number }[]>([]);
  useEffect(() => {
    setMotes(
      Array.from({ length: P.motes }, (_, k) => {
        // spread round the orb (never over the face): an angle each, a little outside the ring
        const a = ((k + Math.random() * 0.7) / P.motes) * Math.PI * 2;
        const r = 36 + Math.random() * 16;
        return { x: 50 + Math.cos(a) * r, y: 50 + Math.sin(a) * r * 0.9, size: 1.6 + Math.random() * 1.8, dur: P.moteMs * (0.8 + Math.random() * 0.5), delay: -Math.random() * P.moteMs, sway: (Math.random() - 0.5) * 2 };
      }),
    );
  }, [P.motes, P.moteMs]);
  return (
    <div className="pointer-events-none absolute inset-0" style={{ opacity: lit ? 1 : 0.35, transition: 'opacity 400ms ease', containerType: 'size' }} aria-hidden data-divine>
      {/* the corona: a soft ring of white light just outside the orb's edge (the orb is 61% of the picture) */}
      <span
        className="divine-corona absolute inset-0 rounded-full"
        style={{
          background: 'radial-gradient(circle closest-side, transparent 58%, rgba(255,255,255,0.5) 61.5%, rgba(226,232,255,0.2) 70%, rgba(200,210,255,0.07) 84%, transparent 100%)',
          animationDuration: `${P.coronaMs}ms`,
          ['--cmin' as string]: `${talking ? P.corona[0] + 0.15 : P.corona[0]}`,
          ['--cmax' as string]: `${P.corona[1]}`,
        }}
      />
      {motes.map((m, k) => (
        <span
          key={k}
          className="divine-mote absolute block rounded-full bg-white"
          style={{ left: `${m.x}%`, top: `${m.y}%`, width: m.size, height: m.size, boxShadow: '0 0 6px 1.5px rgba(235,240,255,0.75)', animationDuration: `${m.dur}ms`, animationDelay: `${m.delay}ms`, ['--sway' as string]: `${m.sway * 10}px`, ['--rise' as string]: `${-P.risePct}cqh` }}
        />
      ))}
    </div>
  );
}

/** 〔カットイン：…〕 a character slides across a gold band for a moment. */
export function CutIn({ url, onDone }: { url: string; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 1500);
    return () => clearTimeout(t);
  }, [onDone]);
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[30%] z-[8] h-[26%] overflow-hidden" aria-hidden>
      <div className="absolute inset-0 animate-[cutinSlide_1.5s_ease-out_forwards] bg-[linear-gradient(90deg,transparent,rgba(30,20,8,0.92)_12%,rgba(30,20,8,0.92)_88%,transparent)]">
        <div className="absolute inset-x-0 top-0 h-px bg-amber-200/80 shadow-[0_0_12px_rgba(255,210,120,0.9)]" />
        <div className="absolute inset-x-0 bottom-0 h-px bg-amber-200/80 shadow-[0_0_12px_rgba(255,210,120,0.9)]" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt="" className="absolute left-1/2 top-0 h-[260%] -translate-x-1/2 object-contain object-top" />
      </div>
    </div>
  );
}

/**
 * 〔ピンとくる〕 (client 2026-10-29): a white flash, then a wide picture snaps open across the middle of the screen
 * between two streaks of light, holds, and is gone — the manga moment something clicks.
 */
export function Spark({ url }: { url: string }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-[40] flex items-center" aria-hidden>
      <div className="absolute inset-0 animate-[sparkDim_1.7s_ease-out_forwards] bg-black" />
      <div className="absolute inset-0 animate-[sparkFlash_1.7s_ease-out_forwards] bg-white" />
      <div className="relative w-full animate-[sparkBand_1.7s_cubic-bezier(.2,.9,.2,1)_forwards]">
        <div className="absolute inset-x-0 -top-px h-[2px] bg-white shadow-[0_0_14px_4px_rgba(255,255,255,0.85)]" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt="" className="block aspect-video w-full object-cover" />
        <div className="absolute inset-x-0 -bottom-px h-[2px] bg-white shadow-[0_0_14px_4px_rgba(255,255,255,0.85)]" />
      </div>
    </div>
  );
}

/** 〔登場：煙〕 black smoke wells up where someone appears. */
export function Smoke() {
  return (
    <div className="pointer-events-none absolute inset-0 z-[5] overflow-hidden" aria-hidden>
      {[0, 1, 2, 3, 4].map((k) => (
        <span
          key={k}
          className="absolute bottom-[8%] block h-[46%] w-[70%] rounded-full"
          style={{
            left: `${38 + (k - 2) * 7}%`,
            background: 'radial-gradient(ellipse at center, rgba(8,6,10,0.95) 0%, rgba(20,16,24,0.7) 40%, transparent 70%)',
            animation: `smokeRise 1.8s ease-out ${k * 0.12}s forwards`,
            opacity: 0,
          }}
        />
      ))}
    </div>
  );
}

/** Gold motes drifting up (at most 150 at once — lightness rule). */
export function Motes({ count = 40 }: { count?: number }) {
  const n = Math.min(150, count);
  // placed after mounting (random positions would differ between the server's HTML and the browser)
  const [motes, setMotes] = useState<{ left: number; top: number; size: number; dur: number; delay: number }[]>([]);
  useEffect(() => {
    setMotes(
      Array.from({ length: n }, () => ({
        left: Math.random() * 100,
        top: 70 + Math.random() * 40,
        size: 1.5 + Math.random() * 2.5,
        dur: 9 + Math.random() * 10,
        delay: -Math.random() * 18,
      })),
    );
  }, [n]);
  return (
    <div className="pointer-events-none absolute inset-0 z-[5] overflow-hidden" aria-hidden>
      {motes.map((m, k) => (
        <span
          key={k}
          className="absolute block rounded-full bg-amber-100"
          style={{ left: `${m.left}%`, top: `${m.top}%`, width: m.size, height: m.size, boxShadow: '0 0 6px 1px rgba(255,214,140,0.8)', animation: `moteRise ${m.dur}s linear ${m.delay}s infinite` }}
        />
      ))}
    </div>
  );
}

/** 〔カメラ：寄る／引く／揺れ〕 on whatever is inside (the background layers). */
export function Camera({ move, focus = '50% 40%', children }: { move: 'in' | 'out' | 'shake' | null; focus?: string; children: ReactNode }) {
  return (
    <div
      className="absolute inset-0"
      style={{
        transformOrigin: focus,
        transform: move === 'in' ? 'scale(1.18)' : 'scale(1)',
        transition: 'transform 700ms cubic-bezier(.2,.7,.2,1)',
        animation: move === 'shake' ? 'camShake 0.5s ease-in-out 2' : undefined,
      }}
    >
      {children}
    </div>
  );
}
