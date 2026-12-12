'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RpgCutIn } from '@/components/talk/RpgCutIn';
import { CrystalBubble, FONT_HREF } from '@/components/talk/RuneText';
import { ImpactText, MANGA_FONT_HREF, MangaBackdrop, MangaBubble, MangaCutIn, Onomatopoeia } from '@/components/talk/StyleFx';
import { audioCtx, masterBus, unlockAudio } from '@/lib/onboarding/audio';
import { CHAT_STYLE_LABEL, CHAT_STYLE_NOTE, CHAT_STYLES, memberStyleYen, readChatStyle, saveChatStyle, type ChatStyle } from '@/lib/talk/chatStyle';
import { playImpact, playSpecial } from '@/lib/talk/impactSfx';
import { lineSeconds, melodyBus, melodyOf, playMelody, timbreOf, type Timbre } from '@/lib/talk/melody';
import type { PoseLevel } from '@/lib/talk/poseLevel';
import { isTalkMuted } from '@/lib/talk/talkSound';

/**
 * client 2026-12-13 — the chat style lab v2 (synthetic people only). Two new styles, switchable (the setting
 * 「チャットの演出」, lib/talk/chatStyle — production reads the same key later; today the real chat stays as it is):
 *  - 神々しい (divine): the AC painterly personas in JoJo-stand-level poses, melody talk sound, RPG cut-in
 *  - バトル漫画 (manga): the same people inked in a battle-manga touch, screentone + speed lines, manga cut-in, ドンッ
 * Motion: the speaker breathes and sways; the camera pushes in on them; an L2 line snap-zooms with a short shake and
 * the others jump in reaction; an L3 line plays the cut-in then FREEZES (a flash, held pose, vignette).
 * Text: L1 calm ink, L2 / L3 characters slam in with emphasis words huge; ゴゴゴ / ドドド by the speaker.
 *
 * /lab/chat-style?style=divine|manga — ▶ plays with sound. ?t=12.3 freezes a frame; the recording drives
 * window.__seek(t) and window.__renderAudio() (the whole demo's sound rendered offline as a WAV).
 */

type Look = 'divine' | 'manga';
type Cast = { id: string; name: string; type: string; hue: number };
const CAST: Cast[] = [
  { id: 'p1', name: 'みお', type: 'oracle', hue: 45 },
  { id: 'p4', name: 'けんと', type: 'battlemage', hue: 350 },
  { id: 'p8', name: 'るい', type: 'bard', hue: 275 },
  { id: 'p6', name: 'ひろし', type: 'archmage', hue: 15 },
];
type Line = { who: string; text: string; level: PoseLevel; move?: string; bg?: string; sfx?: [string, string] };
const SCRIPT: Line[] = [
  { who: 'p1', text: 'ねえ、今日のお昼なに食べた？', level: 1 },
  { who: 'p4', text: 'コンビニのおにぎり。', level: 1 },
  { who: 'p8', text: 'ツナマヨ？', level: 1 },
  { who: 'p4', text: '……シャケ！', level: 2, bg: 'bg-surprise-b', sfx: ['キラァ', 'ドドド'] },
  { who: 'p1', text: 'しぶい！最高じゃん！', level: 2, bg: 'bg-celebrate', sfx: ['ゴゴゴ', 'ゴゴゴ'] },
  { who: 'p6', text: 'わしは、カップ麺を三分待てずに食べた。', level: 1 },
  { who: 'p8', text: 'それ、ただの固い麺じゃん（笑）', level: 2, bg: 'bg-laugh', sfx: ['キラァ', 'ババーン'] },
  { who: 'p1', text: 'でも、みんなでしゃべるの大好き。', level: 2, bg: 'bg-love', sfx: ['キラァ', 'ドキィ'] },
  { who: 'p6', text: '月の魔法で、テスト範囲を覚えるのじゃ。', level: 2, bg: 'bg-magic', sfx: ['ゴゴゴ', 'ゴゴゴ'] },
  { who: 'p4', text: 'あした、テストあるの忘れてた！！！', level: 3, move: '秘奥義・忘却ノ審判', bg: 'bg-surprise', sfx: ['ゴゴゴゴ', 'ドドドド'] },
];
const MS = { 1: 60, 2: 75, 3: 85 } as const;
const CUT = 1.8; // the cut-in before an L3 line
const HOLD = 1.1;

type Beat = { line: Line; cast: Cast; t0: number; textAt: number; end: number; timbre: Timbre; ms: number };
function timeline(): { beats: Beat[]; total: number } {
  let t = 0.6;
  const beats = SCRIPT.map((line) => {
    const cast = CAST.find((c) => c.id === line.who)!;
    const ms = MS[line.level];
    const t0 = t;
    const textAt = t0 + (line.level === 3 ? CUT : line.level === 2 ? 0.45 : 0.35);
    const end = textAt + lineSeconds(line.text, ms) + HOLD + (line.level === 3 ? 0.8 : 0);
    t = end;
    return { line, cast, t0, textAt, end, timbre: timbreOf(cast.type, cast.id), ms };
  });
  return { beats, total: t + 0.6 };
}

const pose = (look: Look, c: Cast, lv: PoseLevel) => `/lab/chatstyle2/${look}/${c.id}-l${lv}.webp`;
const lookOf = (): Look => {
  if (typeof window === 'undefined') return 'divine';
  const q = new URLSearchParams(window.location.search).get('style');
  if (q === 'manga' || q === 'divine') return q;
  return readChatStyle() === 'manga' ? 'manga' : 'divine';
};

function schedule(c: BaseAudioContext, dest: AudioNode, beats: Beat[], look: Look, at: number, volume = 1) {
  const bus = melodyBus(c, dest, volume);
  for (const b of beats) {
    playMelody(c, bus, melodyOf(b.line.text, b.cast.id, b.ms), b.timbre, at + b.textAt);
    if (b.line.level === 2) playImpact(c, dest, at + b.t0 + 0.05, look);
    if (b.line.level === 3) playSpecial(c, dest, at + b.t0, at + b.t0 + 0.4, look);
  }
}

async function renderWav(look: Look): Promise<string> {
  const { beats, total } = timeline();
  const rate = 44100;
  const c = new OfflineAudioContext(2, Math.ceil(total * rate) + rate, rate);
  schedule(c, c.destination, beats, look, 0, 1.6);
  const buf = await c.startRendering();
  const n = buf.length;
  const data = new DataView(new ArrayBuffer(44 + n * 4));
  const w = (o: number, s: string) => [...s].forEach((ch, i) => data.setUint8(o + i, ch.charCodeAt(0)));
  w(0, 'RIFF');
  data.setUint32(4, 36 + n * 4, true);
  w(8, 'WAVEfmt ');
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, 2, true);
  data.setUint32(24, rate, true);
  data.setUint32(28, rate * 4, true);
  data.setUint16(32, 4, true);
  data.setUint16(34, 16, true);
  w(36, 'data');
  data.setUint32(40, n * 4, true);
  const L = buf.getChannelData(0);
  const R = buf.getChannelData(1);
  for (let i = 0; i < n; i++) {
    data.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 0x7fff, true);
    data.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 0x7fff, true);
  }
  let s = '';
  const bytes = new Uint8Array(data.buffer);
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => 1 - (1 - clamp(x)) ** 3;

export default function ChatStyleLab() {
  const { beats, total } = useMemo(timeline, []);
  const [look, setLook] = useState<Look>('divine');
  const [setting, setSetting] = useState<ChatStyle>('anime');
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [reduced, setReduced] = useState(false);
  const raf = useRef(0);

  useEffect(() => {
    setLook(lookOf());
    setSetting(readChatStyle());
    setReduced(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const q = new URLSearchParams(window.location.search).get('t');
    if (q) setT(Number(q));
  }, []);
  useEffect(() => {
    const w = window as unknown as { __seek?: (x: number) => void; __renderAudio?: () => Promise<string>; __total?: number };
    w.__seek = (x: number) => setT(x);
    w.__renderAudio = () => renderWav(look);
    w.__total = total;
  }, [total, look]);

  const play = useCallback(() => {
    const c = unlockAudio() ?? audioCtx();
    const start = performance.now();
    if (c && !isTalkMuted()) schedule(c, masterBus(c), beats, look, c.currentTime + 0.05);
    setPlaying(true);
    const tick = () => {
      const x = (performance.now() - start) / 1000;
      setT(x);
      if (x < total) raf.current = requestAnimationFrame(tick);
      else setPlaying(false);
    };
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(tick);
  }, [beats, total, look]);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const choose = (s: ChatStyle) => {
    saveChatStyle(s);
    setSetting(s);
    if (s !== 'anime') {
      setLook(s);
      setT(0);
      const u = new URL(window.location.href);
      u.searchParams.set('style', s);
      window.history.replaceState(null, '', u);
    }
  };

  const idx = Math.max(0, beats.findIndex((b) => t < b.end));
  const beat = beats[idx] ?? beats[beats.length - 1];
  const { line, cast } = beat;
  const age = t - beat.t0;
  const lv = line.level;
  const inCut = lv === 3 && t >= beat.t0 && t < beat.textAt + 0.15;
  const frozen = lv === 3 && t >= beat.textAt + 0.15;
  const enter = clamp(age / 0.3);
  const still = reduced;
  const manga = look === 'manga';

  // the camera: a slow push-in on the speaker; L2 snaps in with a short shake; L3 holds close (the freeze)
  const push = 0.05 * ease(age / Math.max(1, beat.end - beat.t0));
  const snap = lv === 2 && !still ? 0.12 * Math.exp(-age * 6) : 0;
  const cam = frozen ? 1.1 : 1 + push + snap + (lv === 2 ? 0.04 : 0);
  const shakeK = lv === 2 && !still ? Math.exp(-age * 7) : 0;
  const shake = { x: Math.sin(age * 70) * 9 * shakeK, y: Math.cos(age * 55) * 6 * shakeK };
  const freezeFlash = frozen && !still ? clamp(1 - (t - beat.textAt - 0.15) / 0.18) : 0;

  // the speaker: breathes and sways (not in the freeze)
  const breathe = frozen || still ? 1 : 1 + 0.016 * Math.sin(t * 2.4);
  const sway = frozen || still ? 0 : Math.sin(t * 1.3) * 0.9;
  const others = CAST.filter((c) => c.id !== cast.id);
  const react = lv >= 2 && !still ? Math.exp(-age * 4.5) : 0;
  const bob = (i: number) => (still ? 0 : Math.sin(t * 1.3 + i * 1.7) * 6);
  const otherSrc = (c: Cast) => (manga ? pose('manga', c, 1) : `/ac/personas/${c.id}-stand.webp`);
  const sfxWord = line.sfx ? line.sfx[manga ? 1 : 0] : null;

  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center bg-black">
      <link rel="stylesheet" href={FONT_HREF} precedence="default" />
      <link rel="stylesheet" href={MANGA_FONT_HREF} precedence="default" />
      <div className="hidden" aria-hidden>
        {(['divine', 'manga'] as Look[]).flatMap((lk) => CAST.flatMap((c) => [1, 2, 3].map((l) => <link key={`${lk}${c.id}${l}`} rel="preload" as="image" href={pose(lk, c, l as PoseLevel)} />)))}
        {SCRIPT.filter((l) => l.bg).map((l) => <link key={l.bg} rel="preload" as="image" href={`/lab/chatstyle/mood/${l.bg}.webp`} />)}
      </div>
      <div className="relative h-full max-h-[932px] w-full max-w-[430px] overflow-hidden" style={{ aspectRatio: '430 / 932', background: manga ? '#f4eedf' : '#000' }}>
        {/* the world, through the camera */}
        <div className="absolute inset-0" style={{ transform: `translate(${shake.x}px, ${shake.y}px) scale(${cam})`, transformOrigin: '50% 70%', filter: frozen ? 'saturate(1.25) contrast(1.08)' : undefined }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/talk/bg-moon-plaza.webp" alt="" className="absolute inset-0 h-full w-full object-cover" style={manga ? { filter: 'grayscale(0.9) contrast(1.5) brightness(1.15)' } : undefined} />
          {!manga && line.bg && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={`bg${idx}`}
              src={`/lab/chatstyle/mood/${line.bg}.webp`}
              alt=""
              className="absolute inset-0 h-full w-full object-cover"
              style={{ opacity: Math.min(enter, clamp((beat.end - t) / 0.4)), transform: `scale(${1.06 - 0.06 * clamp(age / 4)})` }}
            />
          )}
          {manga && <MangaBackdrop level={lv} t={t} still={still} />}
          {!manga && <div className="absolute inset-0" style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.45), transparent 40%)' }} />}

          {/* the others float in the sky and react to a big line */}
          {others.map((c, i) => {
            const hop = -18 * react * Math.abs(Math.sin(age * 11 + i));
            const lean = (i === 0 ? 1 : -1) * 8 * react;
            return (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={c.id}
                src={otherSrc(c)}
                alt={c.name}
                className="absolute h-[17%] select-none"
                style={{
                  left: `${[6, 64, 36][i]}%`,
                  top: `${[23, 19, 33][i]}%`,
                  transform: `translateY(${bob(i) + hop}px) rotate(${lean}deg) scaleX(${i === 1 ? -1 : 1})`,
                  filter: manga ? 'drop-shadow(2px 0 0 #000) drop-shadow(-2px 0 0 #000) drop-shadow(0 2px 0 #000) drop-shadow(0 -2px 0 #000)' : 'drop-shadow(0 0 10px rgba(190,200,255,0.55)) brightness(0.92)',
                }}
              />
            );
          })}

          {/* the speaker lands in the middle and strikes the pose */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={`${look}${idx}`}
            src={pose(look, cast, lv)}
            alt={cast.name}
            className="absolute bottom-[2%] left-1/2 h-[64%] max-w-none select-none"
            style={{
              transform: `translateX(-50%) translateY(${(1 - ease(enter)) * (lv >= 2 ? 60 : 24)}px) scale(${(lv >= 2 ? 1.12 - 0.12 * ease(enter) : 0.95 + 0.05 * enter) * (frozen ? 1.06 : 1)}) scaleY(${breathe}) rotate(${sway}deg)`,
              transformOrigin: '50% 100%',
              opacity: Math.min(1, enter * 1.6),
              filter: manga
                ? 'drop-shadow(3px 0 0 #000) drop-shadow(-3px 0 0 #000) drop-shadow(0 3px 0 #000) drop-shadow(0 -3px 0 #000) drop-shadow(8px 8px 0 rgba(0,0,0,.35))'
                : `drop-shadow(0 0 ${lv === 1 ? 14 : 28}px hsl(${cast.hue} 85% 65% / 0.8))`,
            }}
          />
          {!manga && <div className="absolute bottom-[1%] left-1/2 h-[6%] w-[64%] -translate-x-1/2 rounded-[50%]" style={{ background: `radial-gradient(closest-side, hsl(${cast.hue} 90% 70% / ${0.6 * enter}), transparent)` }} />}
        </div>

        {sfxWord && !inCut && <Onomatopoeia word={sfxWord} age={age} style={look} hue={cast.hue} side={idx % 2 ? 1 : -1} top={lv === 3 ? '22%' : '34%'} still={still} />}

        {/* the freeze of a special move: a flash, then a held, framed moment */}
        {frozen && (
          <>
            <div className="pointer-events-none absolute inset-0 z-10" style={{ boxShadow: manga ? 'inset 0 0 0 14px #000' : 'inset 0 0 120px 40px rgba(0,0,0,.75)' }} />
            <div className="pointer-events-none absolute inset-0 z-30 bg-white" style={{ opacity: freezeFlash }} />
          </>
        )}

        {/* the bubble */}
        {t >= beat.textAt && (
          <div className="absolute inset-x-5 top-[8%] z-20" style={{ transform: lv >= 2 && !still ? `scale(${1 + 0.08 * Math.exp(-(t - beat.textAt) * 8)})` : undefined }}>
            {manga ? (
              <MangaBubble name={cast.name} level={lv}>
                <ImpactText text={line.text} ms={(t - beat.textAt) * 1000} msPerChar={beat.ms} hue={cast.hue} level={lv} style="manga" still={still} />
              </MangaBubble>
            ) : (
              <CrystalBubble name={cast.name} hue={cast.hue} level={lv}>
                <ImpactText text={line.text} ms={(t - beat.textAt) * 1000} msPerChar={beat.ms} hue={cast.hue} level={lv} style="divine" still={still} />
              </CrystalBubble>
            )}
          </div>
        )}

        {inCut &&
          (manga ? (
            <MangaCutIn p={age / (CUT + 0.15)} pose={pose('manga', cast, 3)} name={cast.name} shout={line.move ?? ''} hue={cast.hue} still={still} />
          ) : (
            <RpgCutIn p={age / (CUT + 0.15)} pose={pose('divine', cast, 3)} name={cast.name} shout={line.move ?? ''} hue={cast.hue} still={still} />
          ))}

        {!playing && t === 0 && (
          <button type="button" onClick={play} className="absolute inset-x-0 bottom-[38%] z-50 mx-auto w-fit rounded-full border border-[#f5d27a] bg-black/70 px-6 py-3 text-[15px] font-bold text-[#f5d27a]">
            ▶ 再生（音あり）
          </button>
        )}
      </div>

      {/* 「チャットの演出」: the per-user setting (only before playing, so the recording never shows it) */}
      {!playing && t === 0 && (
        <div className="absolute bottom-3 z-50 flex gap-2 rounded-2xl bg-black/70 p-2">
          {CHAT_STYLES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => choose(s)}
              className="rounded-xl px-3 py-2 text-left text-[12px]"
              style={{ border: `1px solid ${setting === s ? '#f5d27a' : 'rgba(255,255,255,.2)'}`, color: setting === s ? '#f5d27a' : '#ddd' }}
            >
              <div className="text-[13px] font-bold">{CHAT_STYLE_LABEL[s]}</div>
              <div className="opacity-70">{CHAT_STYLE_NOTE[s]}</div>
              {s !== 'anime' && <div className="opacity-60">1人 約{memberStyleYen(s)}円（はじめて使うとき）</div>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
