'use client';

import { ShowBack, ShowTitle } from './stage/ShowBack';
import { ShowLoading } from './stage/ShowLoading';
import { adaptiveQuality } from '@/lib/player/adaptiveQuality';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { audioCtx } from '@/lib/onboarding/audio';
import { galleryPic } from '@/lib/player/galleryPlace';
import { barSeconds, beatSeconds, nextBar, PARTY_FIRST_BARS, PARTY_RUN_BARS, partyFlipAfter, revealLength, rng, type JupiterBeat } from '@/lib/player/jupiter/show';
import { MEMBER_SHADES, shadesFor } from '@/lib/player/jupiter/shades';
import { ShowVoices, showVoiceOf } from '@/lib/player/jupiter/voice';
import { artTitleOf } from '@/lib/planetTemplate/jupiter';
import { playSample } from '@/lib/planetTemplate/sfx';
import { buzz } from '@/lib/player/haptics';
import { SfxVolumeButton } from '@/components/player/controls/SfxVolumeButton';
import { MAGIC_ROUND, MAGIC_SERIF, tint } from './controls';
import { ArtReveal, FRAME_PIC, SHOW_ASSET, ShowBeat, Sunglasses, type ShowArt } from './jupiterShared';
import { loadDecoded } from './RaceView';
import { useStageScale } from './stage';
import { InkLabel, PaintedBeam, confettiSprites, useBrushAtlas } from '@/components/jupiter/showInk';
import { BrushUi, InkButton } from '@/components/brushui';
import { PARTY_CONFETTI } from '@/lib/player/jupiter/ink';

/**
 * Jupiter ショータイム 「パーティー」 (client 2026-12-07 after R55: 「見て楽しむモード…自分は森の豪華な椅子に座っていて、
 * グラサンをかけたみんなが裏返しの額縁を持ってリズムに合わせて走ってきて、目の前でひっくり返してアートを見せる」). Hands-free:
 * you sit on the forest throne; on the bar line a maker runs in (from the left, then the right…) holding a face-down
 * frame, stops before you, flips it on the downbeat and the art reveal plays (gold frame, cut-in, their voice); the next
 * maker is already running in as it ends. Everyone wears party sunglasses (lib: shades, measured per chibi). Confetti
 * bursts and the party lights pulse on the beat.
 * Drawing: DOM pictures moved by one rAF loop through refs (transforms only), a small confetti canvas (no ctx.filter),
 * React state only when the step changes.
 */

const PIC = { party: `${SHOW_ASSET}/party.webp`, throne: `${SHOW_ASSET}/throne.webp` };
// client 2026-12-14 (木星を本番レベルに): painted bits in the forest's colours (no neon rectangles); the beams' inks
const CONFETTI = PARTY_CONFETTI;
const BEAM_INKS = ['#e98aa8', 'beat', '#fff0cc', '#8fbf55'] as const;
const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

type Stage = 'run' | 'flip' | 'reveal';
interface Step {
  i: number;
  /** audio times: running in from, the flip, the reveal's end */
  arrive: number;
  flip: number;
  end: number;
  from: 'l' | 'r';
  voice: { start: number; seconds: number } | null;
}
interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  vr: number;
  w: number;
  c: string;
  /** which painted bit (an index into the tinted sprites; -1 while the atlas loads) */
  s: number;
  life: number;
}

export function JupiterParty({ arts, pilot, beat, onAgain, onLeave }: { arts: ShowArt[]; pilot: string | null; beat: JupiterBeat; onAgain: () => void; onLeave: () => void }) {
  const [phase, setPhase] = useState<'load' | 'play' | 'end'>('load');
  const [view, setView] = useState<{ i: number; stage: Stage; from: 'l' | 'r'; k: number; out: boolean } | null>(null);
  const [seen, setSeen] = useState(0);
  const [wide, setWide] = useState(false);
  const [bgOk, setBgOk] = useState(true);
  const [throneOk, setThroneOk] = useState(true);
  const stageK = useStageScale();
  const beatRef = useRef<ShowBeat | null>(null);
  const voices = useRef(new ShowVoices());
  const wordsRef = useRef<HTMLDivElement | null>(null);
  const runner = useRef<HTMLDivElement | null>(null);
  const card = useRef<HTMLDivElement | null>(null);
  const lights = useRef<HTMLDivElement | null>(null);
  const confetti = useRef<HTMLCanvasElement | null>(null);
  const t0 = useRef(0);
  const atlas = useBrushAtlas();
  const bitSprites = useRef<HTMLCanvasElement[]>([]);
  useEffect(() => {
    if (atlas) bitSprites.current = confettiSprites(atlas, CONFETTI);
  }, [atlas]);

  useEffect(() => {
    const f = () => setWide(window.innerWidth > window.innerHeight * 1.15);
    f();
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);

  // ── load: the beat, the stage pictures, the makers' faces, the first voices ─────────────────────────────────────
  useEffect(() => {
    let alive = true;
    const b = new ShowBeat(beat);
    beatRef.current = b;
    const v = voices.current;
    const want: Promise<unknown>[] = [b.prepare()];
    want.push(loadDecoded(PIC.party).then((i) => alive && setBgOk(!!i)));
    want.push(loadDecoded(PIC.throne).then((i) => alive && setThroneOk(!!i)));
    if (pilot) want.push(loadDecoded(pilot));
    arts.slice(0, 3).forEach((a) => {
      if (a.face) want.push(loadDecoded(a.face));
      want.push(loadDecoded(galleryPic('jupiter', a.work)!));
      want.push(v.load(showVoiceOf(a.work)));
    });
    void Promise.all(want).then(() => {
      if (!alive) return;
      arts.forEach((a) => {
        if (a.face) void loadDecoded(a.face);
        void loadDecoded(galleryPic('jupiter', a.work)!);
        void v.load(showVoiceOf(a.work));
      });
      t0.current = b.start();
      playSample('riser', 0.5);
      setPhase('play');
    });
    return () => {
      alive = false;
      b.stop();
      v.stop();
    };
  }, [arts, beat, pilot]);

  // ── the show: one rAF loop on the audio clock ───────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (phase !== 'play' || !arts.length) return;
    const bar = barSeconds(beat.mode.beat);
    const bt = beatSeconds(beat.mode.beat);
    const reduced = reducedMotion();
    const rnd = rng((Date.now() & 0xffff) | 1);
    const cv = confetti.current;
    const ctx = cv?.getContext('2d') ?? null;
    let W = 0;
    let H = 0;
    let dpr = 1;
    // client 2026-12-08 (「カタカタ」): the shared adaptive quality — the confetti canvas's pixels step down, and from tier
    // 2 the full-screen blended light beams go plain (a screen blend over the whole page was the party's biggest cost)
    const q = adaptiveQuality('jupiter-party', { maxPx: 1.2e6, maxDpr: 1.5 });
    const lite = () => {
      const el = lights.current;
      if (el) el.dataset.lite = q.tier >= 2 ? '1' : '';
    };
    const fit = () => {
      if (!cv) return;
      const r = cv.getBoundingClientRect();
      W = Math.max(1, r.width);
      H = Math.max(1, r.height);
      dpr = q.dpr(W, H);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
    };
    fit();
    window.addEventListener('resize', fit);
    const bits: Bit[] = [];
    const pop = (n: number, x: number, y: number, up: boolean) => {
      if (reduced) n = Math.round(n / 4);
      for (let k = 0; k < n; k++) {
        const a = up ? -Math.PI / 2 + (rnd() - 0.5) * 1.6 : rnd() * Math.PI * 2;
        const s = (up ? 420 : 160) + rnd() * 320;
        bits.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: rnd() * 6, vr: (rnd() - 0.5) * 14, w: 5 + rnd() * 6, c: CONFETTI[Math.floor(rnd() * CONFETTI.length)], s: Math.floor(rnd() * 1e6), life: 2.4 + rnd() * 1.2 });
      }
      if (bits.length > 260) bits.splice(0, bits.length - 260);
    };

    const startAt = nextBar((audioCtx()?.currentTime ?? 0) + PARTY_FIRST_BARS * bar * 0.5, t0.current, bar);
    let n = 0;
    const plan = (flip: number, i: number): Step => ({ i, arrive: flip - PARTY_RUN_BARS * bar, flip, end: flip + revealLength(beat.mode, null), from: i % 2 ? 'r' : 'l', voice: null });
    let cur: Step = plan(Math.max(startAt + PARTY_RUN_BARS * bar, t0.current + PARTY_FIRST_BARS * bar), 0);
    let stage: Stage | null = null;
    let lastBeat = -1;
    let done = false;
    let raf = 0;
    let last = performance.now();
    const show = (st: Stage, out = false) => {
      stage = st;
      setView({ i: cur.i, stage: st, from: cur.from, k: Math.round(cur.flip * 1000), out });
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!document.hidden && q.tick(now)) {
        fit();
        lite();
      }
      const t = audioCtx()?.currentTime ?? 0;
      // the beat: lights pulse, a little confetti on every bar's downbeat
      const bi = Math.floor((t - t0.current) / bt);
      if (bi !== lastBeat && t >= t0.current) {
        lastBeat = bi;
        const ph = ((bi % 4) + 4) % 4;
        lights.current?.setAttribute('data-b', String(ph));
        if (ph === 0 && W) {
          pop(14, W * (0.1 + rnd() * 0.15) * dpr, H * dpr, true);
          pop(14, W * (0.75 + rnd() * 0.15) * dpr, H * dpr, true);
        }
      }
      const into = (t - t0.current) / bt - bi;
      // client 2026-12-08 (「カタカタ」): each beam's opacity written straight onto it (each its own compositor layer) —
      // a custom property on the parent made the four big masked gradients repaint every frame
      const hit = Math.max(0, 1 - into * 1.6);
      const beams = lights.current?.children;
      if (beams) {
        const b = lights.current!.getAttribute('data-b');
        for (let k = 0; k < beams.length; k++) {
          const dim = (b === '1' && k % 2 === 0) || (b === '3' && k % 2 === 1);
          (beams[k] as HTMLElement).style.opacity = dim ? '0.14' : (0.18 + hit * 0.5).toFixed(3);
        }
      }

      if (!done) {
        // the maker runs in (a hop on each beat), holding the face-down frame
        if (t >= cur.arrive && t < cur.flip) {
          if (stage !== 'run') show('run');
          const k = Math.min(1, (t - cur.arrive) / (cur.flip - cur.arrive - bt * 0.25));
          const e = 1 - Math.pow(1 - k, 3);
          const x = (cur.from === 'l' ? -1 : 1) * (1 - e) * 70;
          const hop = reduced ? 0 : Math.abs(Math.sin(((t - t0.current) / bt) * Math.PI)) * -2.4 * (1 - e * 0.7);
          if (runner.current) runner.current.style.transform = `translate3d(${x.toFixed(2)}vw, ${hop.toFixed(2)}vh, 0)`;
        }
        // on the downbeat: the flip (the card turns over), confetti; the reveal and the voice follow
        if (t >= cur.flip && stage === 'run') {
          if (runner.current) runner.current.style.transform = 'translate3d(0,0,0)';
          show('flip');
          pop(46, W * 0.5 * dpr, H * 0.42 * dpr, false);
          playSample('pickup', 0.8);
          buzz('cheer');
        }
        if (t >= cur.flip + bt * 0.5 && stage === 'flip') {
          const v = voices.current.play(showVoiceOf(arts[cur.i].work), t + 0.05, 1);
          cur.voice = v;
          cur.end = cur.flip + revealLength(beat.mode, v ? v.seconds + (v.start - cur.flip) : null);
          if (v) beatRef.current?.duck(v.start, v.start + v.seconds, -5);
          show('reveal');
          setSeen((s) => s + 1);
        }
        if (stage === 'reveal') {
          const v = cur.voice;
          const said = v ? (t - v.start) / Math.max(0.3, v.seconds * 0.9) : (t - cur.flip) / ((cur.end - cur.flip) * 0.55);
          wordsRef.current?.style.setProperty('--said', Math.max(0, Math.min(1, said)).toFixed(3));
          // the next maker is already on the way while this one ends
          if (t >= cur.end - 0.36) {
            n += 1;
            if (n >= arts.length) {
              done = true;
              setView((x) => (x ? { ...x, out: true } : x));
              setTimeout(() => setView(null), 360);
              pop(80, W * 0.5 * dpr, H * dpr, true);
              playSample('fanfare', 0.7);
              setTimeout(() => {
                beatRef.current?.fade(1.6);
                setPhase('end');
              }, 1400);
            } else {
              setView((x) => (x ? { ...x, out: true } : x));
              cur = plan(partyFlipAfter(cur.end, t0.current, beat.mode) + (PARTY_RUN_BARS - 1) * bar, n);
              // the run-in starts no earlier than now (so a long voice never makes the next maker jump in)
              if (cur.arrive < t) {
                cur.arrive = t;
                if (cur.flip - cur.arrive < bar * 0.75) cur = { ...cur, flip: cur.flip + bar, end: cur.end + bar };
              }
              stage = null;
            }
          }
        }
      }

      // confetti (falls, flutters)
      if (ctx && cv) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, cv.width, cv.height);
        for (const b of bits) {
          b.life -= dt;
          b.vy += 520 * dt * dpr;
          b.vx *= 1 - 1.6 * dt;
          b.vy *= 1 - 1.2 * dt;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.r += b.vr * dt;
          if (b.life <= 0) continue;
          ctx.globalAlpha = Math.min(1, b.life);
          const w = b.w * dpr;
          const sp = bitSprites.current;
          if (sp.length) {
            // a painted bit (glitter, a mote, a leaf), turning as it flutters; its flutter is a turn, never a squash
            const img = sp[b.s % sp.length];
            const k = (w * 2.2) / Math.max(img.width, img.height);
            ctx.setTransform(Math.cos(b.r) * k, Math.sin(b.r) * k, -Math.sin(b.r) * k, Math.cos(b.r) * k, b.x, b.y);
            ctx.drawImage(img, -img.width / 2, -img.height / 2);
          } else {
            ctx.fillStyle = b.c;
            ctx.setTransform(Math.cos(b.r), Math.sin(b.r) * 0.5, -Math.sin(b.r), Math.cos(b.r), b.x, b.y);
            ctx.fillRect(-w / 2, -w * 0.3, w, w * 0.6 * Math.abs(Math.cos(b.r * 1.7)) + 1);
          }
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 1;
        for (let k = bits.length - 1; k >= 0; k--) if (bits[k].life <= 0 || bits[k].y > cv.height + 40) bits.splice(k, 1);
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', fit);
      q.dispose();
    };
  }, [phase, arts, beat]);

  const leave = () => {
    beatRef.current?.fade(0.3);
    voices.current.stop();
    setTimeout(() => {
      beatRef.current?.stop();
      onLeave();
    }, 220);
  };
  const again = () => {
    beatRef.current?.stop();
    voices.current.stop();
    onAgain();
  };

  const ov = Math.min(1.6, stageK);
  const col = beat.colour;
  const a = view ? arts[view.i] : null;
  const faceShades = a ? shadesFor(a.face) : null;
  const meShades = pilot ? shadesFor(pilot) ?? MEMBER_SHADES : null;
  const flipped = view && view.stage !== 'run';
  const runnerStyle: CSSProperties = { transform: view?.stage === 'run' ? `translate3d(${view.from === 'l' ? -70 : 70}vw,0,0)` : undefined };

  return (
    <BrushUi planet="jupiter" className="contents">
    <div className="fixed inset-0 z-[1002] overflow-hidden text-white select-none" style={{ fontFamily: MAGIC_ROUND, background: '#160d1e' }} data-testid="party">
      {/* the party clearing at dusk (painted; a gradient while it loads or if it is missing) */}
      <div
        className="absolute inset-0"
        style={{
          background: bgOk ? `url(${PIC.party}) center bottom / cover no-repeat, #24142a` : 'radial-gradient(ellipse at 50% 80%, #6b3a1a 0%, #2a1530 55%, #120a18 100%)',
        }}
        aria-hidden
      />
      {/* party lights on the beat */}
      <div ref={lights} className="jpLights absolute inset-0" style={{ ['--c' as string]: col } as CSSProperties} aria-hidden>
        {/* client 2026-12-14: painted strokes of light (gold, rose, cream, leaf), not gradient beams */}
        {BEAM_INKS.map((c, k) => (
          <PaintedBeam key={k} colour={c === 'beat' ? col : c} seed={11 + k} />
        ))}
      </div>

      {/* the throne and you on it, in sunglasses */}
      <div className={`jpThrone${wide ? ' jpWide' : ''}`} data-testid="party-throne">
        {throneOk ? <img src={PIC.throne} alt="" draggable={false} className="jpSeat" /> : <div className="jpSeat jpSeatFallback" />}
        {pilot && (
          <div className="jpMe" data-testid="party-me">
            <img src={pilot} alt="あなた" draggable={false} />
            {meShades && <Sunglasses s={meShades} colour={col} />}
          </div>
        )}
      </div>

      {/* the maker running in with the frame, face-down until the flip */}
      {a && !view?.out && view?.stage !== 'reveal' && (
        <div key={view!.k} ref={runner} className={`jpRunner${wide ? ' jpWide' : ''}`} style={runnerStyle} data-testid="party-runner" data-stage={view!.stage}>
          <div className="jpMaker">
            {a.face ? <img src={a.face} alt={a.name} draggable={false} className={view!.from === 'r' ? 'jpFlipX' : ''} /> : <div className="jpNoFace">{a.name.slice(0, 1)}</div>}
            {faceShades && <Sunglasses s={view!.from === 'r' ? { ...faceShades, cx: 1 - faceShades.cx } : faceShades} colour={col} />}
          </div>
          <div ref={card} className={`jpCard${flipped ? ' jpTurn' : ''}`}>
            <div className="jpBackFace" />
            <div className="jpFrontFace">
              <img src={galleryPic('jupiter', a.work)!} alt={artTitleOf(a.work)} draggable={false} />
              <img src={FRAME_PIC} alt="" draggable={false} className="jpGold" onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} />
            </div>
          </div>
        </div>
      )}

      {/* the reveal (the same as the journey's: gold frame, rays, cut-in with the title words) */}
      {a && view?.stage === 'reveal' && <ArtReveal art={a} k={view.k} out={view.out} wide={wide} colour={col} zoom={ov} wordsRef={wordsRef} frameStyle={wide ? undefined : { marginTop: '-22vh' }} />}

      <canvas ref={confetti} className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: 6 }} aria-hidden />

      {/* top bar */}
      <div className="absolute left-0 right-0 flex items-center justify-between px-3" style={{ top: 'calc(env(safe-area-inset-top) + 10px)', zIndex: 7 }}>
        <ShowBack onClick={leave} testId="show-back" />
        <ShowTitle>
          <span className="hidden sm:inline">木星のショー ・ </span>パーティー
        </ShowTitle>
        <div className="flex items-center gap-2">
          {phase === 'play' && (
            <InkLabel h={30} size="13px" testId="show-count" seed="party-count">
              {seen}/{arts.length}
            </InkLabel>
          )}
          <SfxVolumeButton />
        </div>
      </div>

      {phase === 'load' && (
        <ShowLoading text="パーティーの準備中…" z={8} />
      )}
      {phase === 'end' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/45 px-6 text-center" style={{ zIndex: 8 }} data-testid="show-end">
          <div style={{ zoom: ov }} className="flex w-full max-w-[560px] flex-col items-center gap-3">
            <InkLabel h={64} size="clamp(20px,5.6vw,34px)" font={MAGIC_SERIF} color={col} seed="party-end">
              パーティーおしまい！
            </InkLabel>
            <InkButton onClick={again} className="mt-2" data-testid="show-again" sound="confirm">
              もう一回
            </InkButton>
            <InkButton variant="quiet" onClick={leave} sound="cancel">
              もどる
            </InkButton>
          </div>
        </div>
      )}
      <style>{PARTY_CSS}</style>
    </div>
    </BrushUi>
  );
}

const PARTY_CSS = `
.jpLights{pointer-events:none}
.jpLights[data-lite="1"]{opacity:.7}
.jpLights i{position:absolute;top:-6vh;width:30vmax;height:96vh;transform-origin:50% 0;opacity:.18;will-change:opacity;
 -webkit-mask:linear-gradient(to bottom,#000 35%,transparent 92%);mask:linear-gradient(to bottom,#000 35%,transparent 92%)}
.jpLights i:nth-child(1){left:-6vmax;transform:rotate(-24deg)}
.jpLights i:nth-child(2){left:22%;transform:rotate(-8deg)}
.jpLights i:nth-child(3){right:22%;transform:rotate(8deg)}
.jpLights i:nth-child(4){right:-6vmax;transform:rotate(24deg)}
.jpThrone{position:absolute;left:50%;bottom:calc(env(safe-area-inset-bottom) + 16vh);width:min(74vw,42vh,440px);aspect-ratio:1;transform:translateX(-50%);z-index:2}
.jpThrone.jpWide{left:30%;bottom:calc(env(safe-area-inset-bottom) + 2vh);width:min(40vw,62vh,520px)}
.jpSeat{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
.jpSeatFallback{border-radius:40% 40% 8% 8%;background:linear-gradient(#d9a43a,#7a4a14);inset:6% 16% 0 16%;width:auto;height:auto}
.jpMe{position:absolute;left:31%;top:24%;width:38%;aspect-ratio:1/1.35}
.jpMe img{width:100%;height:100%;object-fit:contain;object-position:50% 100%}
.jpRunner{position:absolute;left:50%;bottom:calc(env(safe-area-inset-bottom) + 4vh);width:min(56vw,32vh,340px);margin-left:calc(min(56vw,32vh,340px) / -2);z-index:3;display:flex;align-items:flex-end;justify-content:center;will-change:transform}
.jpRunner.jpWide{left:62%;bottom:calc(env(safe-area-inset-bottom) + 10vh);width:min(34vw,50vh,420px);margin-left:calc(min(34vw,50vh,420px) / -2)}
.jpMaker{position:relative;width:86%;aspect-ratio:1/1.25}
.jpMaker > img{width:100%;height:100%;object-fit:contain;object-position:50% 100%}
.jpFlipX{transform:scaleX(-1)}
.jpNoFace{width:100%;height:100%;display:flex;align-items:center;justify-content:center;border-radius:50%;background:#d9a43a;color:#2a1a04;font-size:3rem;font-weight:900}
.jpCard{position:absolute;left:50%;top:52%;width:44%;aspect-ratio:1;margin-left:-22%;transform-style:preserve-3d;transition:transform .42s cubic-bezier(.3,1.5,.5,1);transform:perspective(900px) rotateY(180deg)}
.jpCard.jpTurn{transform:perspective(900px) rotateY(0deg) scale(1.12)}
.jpBackFace,.jpFrontFace{position:absolute;inset:0;-webkit-backface-visibility:hidden;backface-visibility:hidden}
.jpBackFace{transform:rotateY(180deg);border:0;border-radius:0;box-shadow:none;background:url(${SHOW_ASSET}/gift.webp) 50% 60%/contain no-repeat;filter:drop-shadow(0 8px 14px rgba(0,0,0,.45))}
.jpFrontFace > img:first-child{position:absolute;left:18%;top:18%;width:65%;height:60%;object-fit:contain;background:#20140a;border-radius:3px}
.jpGold{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 6px 10px rgba(0,0,0,.45))}
@media (prefers-reduced-motion: reduce){.jpCard{transition:none}}
`;
