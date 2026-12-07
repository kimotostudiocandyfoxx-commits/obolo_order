'use client';

import type { HomeWork } from '@obolo/shared';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { CypherEngine, type CypherState } from '@/lib/player/cypher/engine';
import { CYPHER_MODES, type CypherMode } from '@/lib/player/cypher/modes';
import { PRESET_LABEL } from '@/lib/player/cypher/dsp';
import { holdMusic } from '@/lib/planetTemplate/sfx';
import { buzz } from '@/lib/player/haptics';
import { MAGIC_ROUND, MAGIC_SERIF, tint } from './controls';
import { GestureHint, useGestures } from './useGestures';
import { useWideStage } from './stage/wide';
import { RaceView } from './RaceView';

/**
 * Saturn サイファーモード (client 2026-12-07: 「もっとワクワクするエンタメ的な感じ」). Press サイファー → pick the
 * groove (アゲアゲ / ヒップホップ / エモ / チル) → the beat starts, the kororins gather in a ring on the record and take
 * turns at the mic in the middle: each one's voice on the beat, through the mode's voice (lower for rap, up and
 * auto-tuned for emo, doubled for アゲアゲ, soft lo-fi for チル). The others bob on the beat. Tap a kororin to hand it the
 * mic; ←/→ (swipe or keys) pass it on; ↓ / Esc leaves. After everyone: one more round, another groove, or back.
 * The audio is lib/player/cypher (engine / plan / dsp / beats); the beats are placeholders until the client's own.
 */
export interface CypherPerson {
  id: string;
  name: string;
  /** their kororin ball */
  figure: string | null;
  /** what pops out on the mic */
  chibi?: string | null;
  works: HomeWork[];
}

type Phase = 'pick' | 'load' | 'play' | 'end';

const voiceOfPerson = (p: CypherPerson) => p.works.find((w) => w.url && !w.url.startsWith('tts:')) ?? null;
const wordsOf = (w: HomeWork | null) => (w?.text || w?.title || '').trim();

export function CypherView({ people, onClose, picture }: { people: CypherPerson[]; onClose: () => void; /** the room / record picture behind */ picture?: string | null }) {
  const singers = useMemo(() => people.filter((p) => voiceOfPerson(p)).slice(0, 12), [people]);
  const [phase, setPhase] = useState<Phase>('pick');
  const [mode, setMode] = useState<CypherMode>(CYPHER_MODES[0]);
  const [st, setSt] = useState<CypherState | null>(null);
  // client 2026-12-07: 「レース」 next to the ring — the record race (RaceView) with the same beats and voices
  const [kind, setKind] = useState<'ring' | 'race'>('ring');
  const [race, setRace] = useState<CypherMode | null>(null);
  const engine = useRef<CypherEngine | null>(null);
  // the mode's own background once a groove is picked (ラッパー: the hip-hop night on Saturn), else the room
  const back = phase !== 'pick' && mode.background ? mode.background : picture ?? null;
  const wide = useWideStage(back, 1001);
  // the ring sits on the painted record (object-cover maps the picture's height share to the screen)
  const painted = !!mode.background && back === mode.background;
  const [vp, setVp] = useState({ W: 390, H: 844 });
  useEffect(() => {
    const fit = () => setVp({ W: window.innerWidth, H: window.innerHeight });
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  // a wide screen (a phone on its side, a computer): the ring on the left, who is on the mic on the right
  const side = vp.W > vp.H * 1.25;
  const ringTop = (() => {
    if (!painted || mode.stageY == null) return '50%';
    const ar = 864 / 1536;
    const W = Math.min(vp.W, vp.H * (16 / 9));
    const s = Math.max(W / ar, vp.H); // the picture's drawn height
    const y = (vp.H - s) / 2 + mode.stageY * s;
    const half = Math.min(0.43 * Math.min(vp.W, vp.H), 320);
    return `${Math.max(half + 70, Math.min(vp.H - half - 40, y))}px`;
  })();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // the home's music steps aside while the cypher plays
  useEffect(() => (phase === 'play' || phase === 'load' ? holdMusic(0) : undefined), [phase]);
  useEffect(() => () => engine.current?.stop(), []);

  // follow the beat on the screen
  useEffect(() => {
    if (phase !== 'play') return;
    let raf = 0;
    let lastBeat = -1;
    const loop = () => {
      const e = engine.current;
      if (e) {
        const s = e.state();
        if (s.beat !== lastBeat) {
          lastBeat = s.beat;
          setSt(s);
        } else setSt((p) => (p && p.active === s.active && Math.abs(p.beatPhase - s.beatPhase) < 0.08 ? p : s));
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [phase]);

  const begin = (m: CypherMode, from?: number) => {
    // inside the tap: open the sound (iPhone)
    CypherEngine.unlock();
    if (kind === 'race' && from == null) {
      setMode(m);
      setRace(m);
      return;
    }
    engine.current?.stop();
    setMode(m);
    setPhase('load');
    setSt(null);
    const e = new CypherEngine(
      m,
      singers.map((p) => ({ id: p.id, name: p.name, url: voiceOfPerson(p)?.url ?? null })),
      { roundEnd: () => setPhase((p) => (p === 'play' ? 'end' : p)) },
    );
    engine.current = e;
    void e.prepare().then((ok) => {
      if (engine.current !== e) return;
      if (!ok) {
        setPhase('pick');
        return;
      }
      const order = singers.map((_, i) => i);
      e.start(from != null ? [...order.slice(from), ...order.slice(0, from)] : order);
      setPhase('play');
    });
  };

  const leave = () => {
    engine.current?.stop();
    engine.current = null;
    onClose();
  };
  const pass = (d: 1 | -1) => {
    const e = engine.current;
    if (!e || phase !== 'play') return;
    const s = e.state();
    const cur = s.active >= 0 ? s.active : s.next >= 0 ? s.next : 0;
    e.jumpTo((cur + d + singers.length) % singers.length);
    buzz('tap');
  };
  const g = useGestures(
    {
      onClose: () => (phase === 'pick' ? leave() : phase === 'play' || phase === 'end' ? (engine.current?.stop(), setPhase('pick')) : undefined),
      onNext: () => pass(1),
      onPrev: () => pass(-1),
      // a cheer: the air horn and the crowd (client: もっとエンタメ)
      onCheer: () => {
        engine.current?.cheer();
        buzz('tap');
      },
    },
    {},
  );

  if (!mounted) return null;
  if (race) return <RaceView people={singers} mode={race} onClose={() => setRace(null)} />;
  const ring = singers.length;
  const active = st?.active ?? -1;
  const next = st?.next ?? -1;
  const onMic = active >= 0 ? singers[active] : null;
  const caption = onMic ? captionOf(wordsOf(voiceOfPerson(onMic)), st?.phrase ?? 0, st?.phrases ?? 1) : '';
  const beatPulse = st ? Math.pow(1 - st.beatPhase, 3) : 0;

  return createPortal(
    <div
      className="fixed inset-0 z-[1001] overflow-hidden text-white touch-manipulation select-none"
      style={{ ...wide.style, background: `radial-gradient(120% 90% at 50% 40%, ${tint(mode.colour, 0.28)} 0%, #12081f 55%, #07030d 100%), #0b0612`, fontFamily: MAGIC_ROUND }}
      {...g.bind}
      onClick={(e) => e.stopPropagation()}
      data-testid="cypher"
      data-phase={phase}
      data-mode={mode.id}
    >
      {wide.back}
      {back &&
        (back === mode.background ? (
          <img src={back} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-90" draggable={false} data-testid="cypher-bg" />
        ) : (
          <img src={back} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25 blur-[6px]" draggable={false} />
        ))}
      {back === mode.background && <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(70% 55% at 50% 50%, rgba(8,4,16,.15), rgba(8,4,16,.6))' }} />}
      <style>{CYPHER_CSS}</style>

      {/* top bar */}
      <div className="absolute left-0 right-0 flex items-center justify-between px-3" style={{ top: 'calc(env(safe-area-inset-top) + 10px)', zIndex: 5 }}>
        <button type="button" onClick={phase === 'pick' ? leave : () => (engine.current?.stop(), setPhase('pick'))} aria-label="もどる" className="min-h-[44px] min-w-[44px] rounded-full border border-white/20 bg-black/40 px-4 text-sm font-bold backdrop-blur" data-testid="cypher-back">
          ←
        </button>
        <div className="rounded-full border px-3 py-1 text-xs font-bold tracking-widest" style={{ borderColor: tint(mode.colour, 0.7), background: tint(mode.colour, 0.18), fontFamily: MAGIC_SERIF }}>
          SATURN CYPHER{phase !== 'pick' ? ` ・ ${mode.label}` : ''}
        </div>
        <div className="w-[44px]" />
      </div>

      {phase === 'pick' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-4" data-testid="cypher-pick">
          <div className="text-center" style={{ fontFamily: MAGIC_SERIF }}>
            <div className="text-[clamp(22px,6vw,40px)] font-bold tracking-[0.2em]">サイファーモード</div>
            <div className="mt-1 text-[clamp(12px,3.4vw,16px)] text-white/75">どのビートで回す？</div>
          </div>
          <div className="flex rounded-full border border-white/25 bg-black/35 p-1" role="tablist" data-testid="cypher-kind">
            {([['ring', 'サイファー'], ['race', 'レース']] as const).map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={kind === k}
                onClick={() => setKind(k)}
                className="min-h-[40px] min-w-[120px] rounded-full px-4 text-sm font-black tracking-wider transition-colors"
                style={kind === k ? { background: mode.colour, color: '#1a0c24' } : { color: 'rgba(255,255,255,.8)' }}
                data-testid={`cypher-kind-${k}`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="grid w-full max-w-[560px] grid-cols-2 gap-3">
            {CYPHER_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => begin(m)}
                className="cyCard relative min-h-[112px] overflow-hidden rounded-2xl border p-3 text-left"
                style={{ borderColor: tint(m.colour, 0.75), background: `linear-gradient(150deg, ${tint(m.colour, 0.38)}, ${tint(m.colour, 0.08)})`, boxShadow: `0 0 22px ${tint(m.colour, 0.35)}` } as CSSProperties}
                data-testid={`cypher-mode-${m.id}`}
              >
                <Eq colour={m.colour} />
                <div className="text-[clamp(17px,4.6vw,24px)] font-black tracking-wider">{m.label}</div>
                <div className="mt-1 text-[clamp(11px,3vw,13px)] leading-snug text-white/80">{m.blurb}</div>
                <div className="mt-2 text-[11px] font-bold tracking-widest text-white/60">{m.beat.bpm} BPM</div>
              </button>
            ))}
          </div>
          <div className="text-[12px] text-white/60">{kind === 'race' ? 'レコードのコースを走って、コロリンにぶつかるとマイクが回るよ' : `${ring}人のコロリンが順番にマイクを回すよ`}</div>
        </div>
      )}

      {phase === 'load' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3" data-testid="cypher-load">
          <div className="cySpin h-14 w-14 rounded-full border-4" style={{ borderColor: tint(mode.colour, 0.25), borderTopColor: mode.colour }} />
          <div className="text-sm text-white/80">{mode.label}のビートを準備中…</div>
        </div>
      )}

      {(phase === 'play' || phase === 'end') && (
        <>
          {/* the record under the ring, turning on the beat */}
          <div className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: side ? '31%' : '50%', top: side ? '54%' : ringTop, width: 'min(86vmin, 640px)', height: 'min(86vmin, 640px)' }}>
            {painted ? (
              // the painted record is the stage: only a beat glow over it
              <div className="absolute inset-[6%] rounded-full" style={{ boxShadow: `0 0 ${24 + beatPulse * 40}px ${tint(mode.colour, 0.25 + beatPulse * 0.35)}, inset 0 0 ${20 + beatPulse * 30}px ${tint(mode.colour, 0.2 + beatPulse * 0.25)}` }} />
            ) : (
              <div className="cyRecord absolute inset-0 rounded-full" style={{ animationDuration: `${(60 / mode.beat.bpm) * 8}s`, boxShadow: `0 0 ${30 + beatPulse * 40}px ${tint(mode.colour, 0.35 + beatPulse * 0.3)}` }} />
            )}
            <div className="absolute inset-[34%] rounded-full" style={{ background: `radial-gradient(circle, ${tint(mode.colour, 0.55)} 0%, ${tint(mode.colour, 0.12)} 60%, transparent 70%)`, transform: `scale(${1 + beatPulse * 0.08})` }} />
            {singers.map((p, i) => {
              const on = i === active;
              const ang = (i / Math.max(1, ring)) * Math.PI * 2 - Math.PI / 2;
              const r = 40;
              const x = on ? 50 : 50 + Math.cos(ang) * r;
              const y = on ? 50 : 50 + Math.sin(ang) * r;
              // every other kororin hops on each beat
              const hop = st && !on ? (st.beat % 2 === i % 2 ? Math.sin(Math.PI * Math.min(1, st.beatPhase * 1.6)) : 0) : 0;
              const size = on ? 34 : 15;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    engine.current?.jumpTo(i);
                    buzz('tap');
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full"
                  style={{ left: `${x}%`, top: `${y}%`, width: `${size}%`, transition: 'left .45s cubic-bezier(.2,.9,.3,1.2), top .45s cubic-bezier(.2,.9,.3,1.2), width .45s', zIndex: on ? 3 : 2 }}
                  aria-label={`${p.name}にマイクを渡す`}
                  data-testid={`cypher-kororin-${i}`}
                  data-on={on ? '1' : undefined}
                >
                  <div style={{ transform: `translateY(${-hop * 18}%) scale(${on ? 1 + beatPulse * 0.06 : 1})` }}>
                    {on && p.chibi ? (
                      <img src={p.chibi} alt="" draggable={false} className="cyPop mx-auto w-full drop-shadow-[0_8px_18px_rgba(0,0,0,.5)]" />
                    ) : (
                      <img src={p.figure ?? p.chibi ?? ''} alt="" draggable={false} className="mx-auto w-full drop-shadow-[0_6px_10px_rgba(0,0,0,.45)]" style={{ filter: i === next ? `drop-shadow(0 0 10px ${mode.colour})` : undefined }} />
                    )}
                  </div>
                  {!on && <div className="mt-0.5 truncate text-center text-[clamp(9px,2.4vmin,12px)] font-bold text-white/85">{p.name}</div>}
                </button>
              );
            })}
          </div>

          {/* who is on the mic, and their words */}
          <div
            className="pointer-events-none absolute px-5 text-center"
            style={
              side
                ? { left: '58%', right: 0, top: '50%', transform: 'translateY(-50%)', zIndex: 4 }
                : { left: 0, right: 0, bottom: 'calc(env(safe-area-inset-bottom) + 22px)', zIndex: 4 }
            }
            data-testid="cypher-mic"
          >
            {onMic ? (
              <>
                <div className="text-[clamp(14px,3.8vw,20px)] font-black tracking-wider" style={{ color: mode.colour, textShadow: `0 0 12px ${tint(mode.colour, 0.8)}` }}>
                  ON MIC ・ {onMic.name}
                  {mode.voices && engine.current && active >= 0 && <span className="ml-2 inline-block whitespace-nowrap rounded-full border px-2 py-0.5 align-middle text-[0.7em] font-bold" style={{ borderColor: tint(mode.colour, 0.7) }} data-testid="cypher-voice">{PRESET_LABEL[engine.current.voices[active]]}</span>}
                </div>
                {/* the line being rapped now (the words cut to the phrases, the current one big) */}
                <div key={`${active}-${st?.phrase ?? 0}`} className="cyLine mx-auto mt-1 line-clamp-2 max-w-[560px] text-[clamp(15px,4.2vw,22px)] font-bold text-white" style={{ fontFamily: MAGIC_SERIF, textShadow: `0 2px 10px rgba(0,0,0,.6), 0 0 14px ${tint(mode.colour, 0.5)}` }} data-testid="cypher-caption">
                  {caption}
                </div>
              </>
            ) : (
              phase === 'play' && <div className="text-[clamp(12px,3.4vw,16px)] text-white/70">{next >= 0 ? `次は ${singers[next]?.name}` : ''}</div>
            )}
          </div>
          {/* the name call-out when someone takes the mic */}
          {onMic && (
            <div key={`callout-${active}`} className="cyCallout pointer-events-none absolute left-1/2 -translate-x-1/2 text-center" style={{ top: side ? '14%' : 'calc(env(safe-area-inset-top) + 74px)', zIndex: 5 }} data-testid="cypher-callout">
              <div className="text-[11px] font-bold tracking-[0.4em] text-white/80">MIC CHECK</div>
              <div className="whitespace-nowrap text-[clamp(26px,8vw,48px)] font-black tracking-wider" style={{ color: '#fff', textShadow: `0 0 18px ${mode.colour}, 0 4px 0 ${tint(mode.colour, 0.9)}`, fontFamily: MAGIC_SERIF }}>
                {onMic.name}
              </div>
            </div>
          )}
          {phase === 'play' && <GestureHint id="saturn-cypher" text="コロリンをタップでマイクを渡す・左右で次の人へ・下にスワイプでもどる" compact top="calc(env(safe-area-inset-top) + 66px)" />}
        </>
      )}

      {phase === 'end' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/55 px-6 backdrop-blur-sm" style={{ zIndex: 6 }} data-testid="cypher-end">
          <div className="text-[clamp(20px,5.6vw,34px)] font-black tracking-[0.18em]" style={{ fontFamily: MAGIC_SERIF, color: mode.colour }}>
            ALL MIC'D UP
          </div>
          <div className="text-sm text-white/80">みんなマイクを回したよ</div>
          <button type="button" onClick={() => begin(mode)} className="min-h-[48px] w-full max-w-[320px] rounded-full font-bold" style={{ background: mode.colour, color: '#1a0c24' }} data-testid="cypher-again">
            もう1周
          </button>
          <button type="button" onClick={() => (engine.current?.stop(), setPhase('pick'))} className="min-h-[46px] w-full max-w-[320px] rounded-full border border-white/40 bg-white/10 font-bold" data-testid="cypher-modes">
            ほかのビートで
          </button>
          <button type="button" onClick={leave} className="min-h-[44px] w-full max-w-[320px] rounded-full font-bold text-white/75">
            もどる
          </button>
        </div>
      )}
      {g.hearts}
    </div>,
    document.body,
  );
}

/** a little equaliser on the mode card */
function Eq({ colour }: { colour: string }) {
  return (
    <div className="absolute right-3 top-3 flex h-6 items-end gap-[3px]" aria-hidden>
      {[0, 1, 2, 3].map((k) => (
        <i key={k} className="cyEq block w-[4px] rounded-sm" style={{ background: colour, animationDelay: `${k * 0.13}s` }} />
      ))}
    </div>
  );
}

/** the part of a post being rapped now: the words cut into as many pieces as the voice has phrases */
export function captionOf(words: string, phrase: number, phrases: number): string {
  const w = words.trim();
  if (!w || phrases <= 1) return w;
  // cut at the natural breaks first (。！？、 and spaces), then share them out over the phrases by length
  const bits = w.split(/(?<=[。！？!?、,\s])/).filter((x) => x.trim());
  if (bits.length < phrases) {
    const per = Math.ceil(w.length / phrases);
    return w.slice(phrase * per, (phrase + 1) * per) || w.slice(-per);
  }
  const total = w.length;
  const out: string[] = Array.from({ length: phrases }, () => '');
  let acc = 0;
  for (const b of bits) {
    const k = Math.min(phrases - 1, Math.floor((acc / total) * phrases));
    out[k] += b;
    acc += b.length;
  }
  return (out[Math.min(phrase, phrases - 1)] || w).trim();
}

const CYPHER_CSS = `
.cyCallout { animation: cyCall 1.4s cubic-bezier(.2,1.2,.3,1) both; }
@keyframes cyCall { 0% { opacity: 0; transform: translate(-50%, 0) scale(1.6); } 14% { opacity: 1; transform: translate(-50%, 0) scale(1); } 75% { opacity: 1; } 100% { opacity: 0; transform: translate(-50%, -8px) scale(.96); } }
.cyLine { animation: cyLineIn .22s ease-out both; }
@keyframes cyLineIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
.cyRecord { background: repeating-radial-gradient(circle at 50% 50%, #151018 0 2px, #0c080f 2px 5px); animation: cyTurn linear infinite; }
.cyRecord::after { content: ''; position: absolute; inset: 0; border-radius: 50%; background: conic-gradient(from 0deg, transparent 0 20%, rgba(255,255,255,.08) 25%, transparent 30% 70%, rgba(255,255,255,.06) 75%, transparent 80%); }
@keyframes cyTurn { to { transform: rotate(360deg); } }
.cyPop { animation: cyPopIn .35s cubic-bezier(.2,1.4,.4,1); }
@keyframes cyPopIn { from { transform: scale(.4); opacity: 0; } to { transform: scale(1); opacity: 1; } }
.cySpin { animation: cyTurn .9s linear infinite; }
.cyEq { height: 30%; animation: cyEqA .7s ease-in-out infinite alternate; }
@keyframes cyEqA { from { height: 20%; } to { height: 100%; } }
.cyCard { transition: transform .15s; }
.cyCard:active { transform: scale(.97); }
@media (hover: hover) { .cyCard:hover { transform: translateY(-2px); } }
@media (prefers-reduced-motion: reduce) { .cyRecord, .cyEq, .cyPop, .cyLine { animation: none; } .cyCallout { animation: cyCallFade 1.4s both; } @keyframes cyCallFade { 0%, 80% { opacity: 1; } 100% { opacity: 0; } } }
`;
