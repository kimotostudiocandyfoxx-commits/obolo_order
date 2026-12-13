'use client';

/**
 * client 2026-12-13 — the brush effects, each one on its own, over the Mars trip's canyon loop and over the Moon stage:
 *  動く筆の線 (painted speed strokes from the vanishing point) · 絵の具の粒 (drifting motes) · ムーフォーの跡 (a mover's trail) ·
 *  インクのにじみ (tap anywhere) · きらめき (the pouch) · 筆でぬりかえ (the chapter wipe) · 色調 (the painterly grade) · ふちの光 (rim light).
 * client 2026-12-13 (2): 一筆の線 — a long stroke drawn on from its tip; every long stroke and big effect now unfolds in order.
 * client 2026-12-13 (3): the moving head is a rounded, ragged bristle front, never a straight line. ?close=1 plays the strokes,
 * the traced circle and the wipe in slow motion (?slow=0.35) for a close look at their heads.
 * ?demo=1 plays them one after another (for the recording). /lab/brush
 * client 2026-12-13 (4): big effects and the wipe are made of MANY small strokes (Van Gogh-like) — never one sprite stretched.
 * ?spiral=1 plays the glyph circle's spirals (painted from the outer tip) normal and slow, and the curling trail.
 * ?wipe=1 plays the new paint-over wipe (canyon → Moon temple and back), the descent and the glyph circle, then slow close-ups.
 * ?fps=1 counts frames into window.__brushFps (for the throttled performance check); ?noswap=1 keeps the scene.
 */
import { useEffect, useRef, useState } from 'react';
import { BrushLayer, BrushSweep, PaintGrade, RimStroke, useBrush } from '@/components/brush';
import { MAGIC_SERIF } from '@/components/player/controls';
import type { BrushPlanet } from '@/lib/brush/palette';

const SCENES: { id: BrushPlanet; label: string; still: string; video?: string }[] = [
  { id: 'mars', label: '火星の峡谷', still: '/planets/mars-film/loop-low.webp', video: '/planets/mars-film/loop-low.mp4' },
  { id: 'moon', label: '月の神殿', still: '/ac/stage/moon.webp' },
];

export default function Page() {
  const brush = useBrush();
  const [scene, setScene] = useState(0);
  const [streaks, setStreaks] = useState(false);
  const [motes, setMotes] = useState(false);
  const [mover, setMover] = useState(false);
  const [spiral, setSpiral] = useState(false);
  const [grade, setGrade] = useState(true);
  const [rim, setRim] = useState(true);
  const [sweep, setSweep] = useState(0);
  const [label, setLabel] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const ufo = useRef<HTMLImageElement>(null);
  const S = SCENES[scene];
  const [slow, setSlow] = useState(1);
  // ?noswap=1: the wipe plays without swapping the scene under it (the performance check measures the wipe alone)
  const [noSwap, setNoSwap] = useState(false);
  useEffect(() => setNoSwap(new URLSearchParams(location.search).has('noswap')), []);
  useEffect(() => {
    const v = Number(new URLSearchParams(location.search).get('slow'));
    if (v > 0 && v <= 1) setSlow(v);
  }, []);

  useEffect(() => {
    const r = box.current?.getBoundingClientRect();
    brush.streaks(streaks && r ? { vanish: { x: r.width / 2, y: r.height * 0.42 }, rate: 16 } : null);
  }, [streaks, brush, scene]);
  useEffect(() => brush.motes(motes ? { dir: -Math.PI / 2 - 0.5, rate: 9, speed: 26 } : null), [motes, brush, scene]);

  // the mover: a ムーフォー weaving across the screen, leaving its painted trail
  useEffect(() => {
    if (!mover) return;
    let raf = 0;
    const t0 = performance.now();
    brush.trailBreak();
    const go = (now: number) => {
      const r = box.current?.getBoundingClientRect();
      if (r && ufo.current) {
        const t = (now - t0) / 1000;
        const x = r.width * (0.5 + 0.36 * Math.sin(t * 1.1));
        const y = r.height * (0.48 + 0.12 * Math.sin(t * 2.2));
        ufo.current.style.transform = `translate(${x - 36}px, ${y - 36}px) rotate(${Math.cos(t * 1.1) * 12}deg)`;
        if (spiral) brush.preset('magic.trail', x, y, 70);
        else brush.trail(x, y);
      }
      raf = requestAnimationFrame(go);
    };
    raf = requestAnimationFrame(go);
    return () => cancelAnimationFrame(raf);
  }, [mover, spiral, brush]);

  const at = (fx: number, fy: number) => {
    const r = box.current?.getBoundingClientRect();
    return r ? [r.width * fx, r.height * fy] : [0, 0];
  };
  const doBloom = () => {
    const [x, y] = at(0.5, 0.5);
    brush.bloom(x, y, 240);
  };
  const mood = (name: Parameters<typeof brush.preset>[0], fx = 0.5, fy = 0.45, size = 130) => {
    const [x, y] = at(fx, fy);
    brush.preset(name, x, y, size);
  };
  // 一筆の線: two long strokes, each drawn on from its tip, one after the other
  const doStroke = () => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    brush.stroke(r.width * 0.08, r.height * 0.36, r.width * 0.92, r.height * 0.3);
    setTimeout(() => brush.stroke(r.width * 0.9, r.height * 0.44, r.width * 0.12, r.height * 0.52, { kind: 'dry' }), 450);
  };
  const doGlitter = () => {
    const [x, y] = at(0.5, 0.62);
    brush.glitter(x, y, 16);
  };

  // ?close=1: the heads close up — the strokes, the traced circle, the halo and the wipe, slowly
  useEffect(() => {
    if (!new URLSearchParams(location.search).has('close')) return;
    const st = (fy1: number, fy2: number, kind?: Parameters<typeof brush.stroke>[4]) => () => {
      const r = box.current?.getBoundingClientRect();
      if (r) brush.stroke(r.width * 0.06, r.height * fy1, r.width * 0.94, r.height * fy2, { seconds: 1.6, ...kind });
    };
    const steps: [number, string, () => void][] = [
      [500, '一筆の線（筆の先がまるく、毛先がばらけて進む）', st(0.34, 0.3)],
      [3600, 'かすれの線', st(0.5, 0.56, { kind: 'dry' })],
      [3600, '一筆の線', st(0.4, 0.42)],
      [3600, '魔法陣（筆の先が円をまわる）', () => mood('magic.cast', 0.5, 0.42, 170)],
      [5200, '光の輪', () => mood('divine.halo', 0.5, 0.45, 140)],
      [5000, '筆でぬりかえ', () => setSweep((n) => n + 1)],
      [4200, '', () => undefined],
    ];
    const timers: ReturnType<typeof setTimeout>[] = [];
    let t = 0;
    for (const [wait, name, fn] of steps) {
      t += wait;
      timers.push(setTimeout(() => (setLabel(name), fn()), t));
    }
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ?wipe=1: the new paint-over wipe and the rebuilt big effects, then slow close-ups (for the recording)
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    if (!q.has('wipe')) return;
    const steps: [number, string, () => void][] = [
      [700, '筆でぬりかえ（小さな筆の線がうずを巻いて画面をうめる）', () => setSweep((n) => n + 1)],
      [3600, '筆でぬりかえ（月の神殿から火星へ）', () => setSweep((n) => n + 1)],
      [3600, '神々しい：降臨（短い光の筆を順番に重ねる）', () => mood('divine.descend', 0.5, 0.55, 140)],
      [3800, '魔法的：詠唱（円のふちを筆でなぞる→ルーン→ひし形の光は最後）', () => mood('magic.cast', 0.5, 0.45, 150)],
      [3800, '神々しい：光の輪', () => mood('divine.halo', 0.5, 0.5, 130)],
      [3000, 'インクのにじみ（小さな筆の花びら）', () => doBloom()],
      [2400, '一筆の線（短い筆をつないで描く）', () => doStroke()],
      [2800, 'スロー：筆でぬりかえ', () => (setSlow(0.35), setSweep((n) => n + 1))],
      [6200, 'スロー：魔法陣', () => mood('magic.cast', 0.5, 0.45, 160)],
      [5600, '', () => undefined],
    ];
    const timers: ReturnType<typeof setTimeout>[] = [];
    let t = 0;
    for (const [wait, name, fn] of steps) {
      t += wait;
      timers.push(setTimeout(() => (setLabel(name), fn()), t));
    }
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ?spiral=1 (client 2026-12-13 (5)): the spirals painted from their outer tips curling inward — the circle normal speed,
  // then the curling ムーフォー trail, then the circle in slow motion (for the recording)
  useEffect(() => {
    if (!new URLSearchParams(location.search).has('spiral')) return;
    const steps: [number, string, () => void][] = [
      [600, '魔法的：詠唱（渦は先っぽから描かれて、先っぽから消える）', () => mood('magic.cast', 0.5, 0.45, 170)],
      [4200, '魔法的：渦の跡（小さな渦を先っぽから描く）', () => (setSpiral(true), setMover(true))],
      [3600, 'スロー：魔法陣と渦', () => (setMover(false), setSlow(0.3), mood('magic.cast', 0.5, 0.45, 190))],
      [8600, '', () => undefined],
    ];
    const timers: ReturnType<typeof setTimeout>[] = [];
    let t = 0;
    for (const [wait, name, fn] of steps) {
      t += wait;
      timers.push(setTimeout(() => (setLabel(name), fn()), t));
    }
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ?fps=1: count frames (the throttled performance check reads window.__brushFps)
  useEffect(() => {
    if (!new URLSearchParams(location.search).has('fps')) return;
    let raf = 0;
    const w = window as unknown as { __brushFps?: number[] };
    w.__brushFps = [];
    const go = (now: number) => {
      w.__brushFps!.push(now);
      raf = requestAnimationFrame(go);
    };
    raf = requestAnimationFrame(go);
    return () => cancelAnimationFrame(raf);
  }, []);

  // ?demo=1: one effect after another, with its name on screen
  useEffect(() => {
    if (!new URLSearchParams(location.search).has('demo')) return;
    const steps: [number, string, () => void][] = [
      [600, '色調（絵の具の質感と金・紫の色味）', () => setGrade(true)],
      [3200, '動く筆の線（進む方向へ流れる）', () => setStreaks(true)],
      [3800, 'インクのにじみ（選んだ時）', () => (setStreaks(false), doBloom())],
      [2200, 'きらめき（ポーチ）', () => doGlitter()],
      [2600, '一筆の線（筆の先から順に描かれる）', () => (setMotes(false), doStroke())],
      [3000, '一筆の線', () => doStroke()],
      [3000, '筆でぬりかえ（筆の先から塗って、しっぽから消える）', () => setSweep((n) => n + 1)],
      [2600, '月の神殿：絵の具の粒＋ふちの光', () => setMotes(true)],
      [2400, '神秘的：オーラ（インクの煙・ルーン・きらめき）', () => (setMotes(false), mood('mystic.aura'))],
      [2600, '神秘的：ベール（画面に流れる煙）', () => mood('mystic.veil')],
      [3400, '魔法的：詠唱（魔法陣を筆でなぞる→渦→はじける光）', () => mood('magic.cast')],
      [3000, '魔法的：詠唱', () => mood('magic.cast', 0.5, 0.42, 150)],
      [3600, '神々しい：降臨（光の筋が1本ずつ→光の輪→光の羽）', () => mood('divine.descend', 0.5, 0.55, 140)],
      [3600, '神々しい：光の輪（左から上を回って描かれる）', () => mood('divine.halo', 0.5, 0.5, 120)],
      [2800, '神秘的：オーラ', () => mood('mystic.aura', 0.5, 0.5, 130)],
      [2600, '', () => undefined],
    ];
    const timers: ReturnType<typeof setTimeout>[] = [];
    let t = 0;
    for (const [wait, name, fn] of steps) {
      t += wait;
      timers.push(setTimeout(() => (setLabel(name), fn()), t));
    }
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const btn: React.CSSProperties = { font: `600 12px ${MAGIC_SERIF}`, color: '#fbeed2', background: 'rgba(20,16,40,0.55)', border: '1px solid rgba(255,214,140,0.45)', borderRadius: 999, padding: '7px 11px', backdropFilter: 'none' };
  const on = (v: boolean): React.CSSProperties => (v ? { ...btn, background: 'rgba(255,190,100,0.35)' } : btn);

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#0d0b1a', overflow: 'hidden' }}>
      <div
        ref={box}
        onPointerDown={(e) => {
          const r = box.current?.getBoundingClientRect();
          if (r && e.target === e.currentTarget) brush.bloom(e.clientX - r.left, e.clientY - r.top, 200);
        }}
        style={{ position: 'absolute', inset: 0 }}
      >
        {S.video ? (
          <video key={S.id} src={S.video} poster={S.still} autoPlay muted loop playsInline style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }} />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={S.id} src={S.still} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }} />
        )}
        {grade && <PaintGrade planet={S.id} strength={0.7} />}
        <div style={{ position: 'absolute', left: '50%', top: '62%', transform: 'translateX(-50%)', pointerEvents: 'none', zIndex: 3, width: '34%' }}>
          {rim ? (
            <RimStroke side="right" planet={S.id}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/planets/mars-rider/cast-mikie.webp" alt="" style={{ width: '100%', display: 'block' }} />
            </RimStroke>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src="/planets/mars-rider/cast-mikie.webp" alt="" style={{ width: '100%', display: 'block' }} />
          )}
        </div>
        {mover && (
          // eslint-disable-next-line @next/next/no-img-element
          <img ref={ufo} src="/planets/mars-rider/cast-mikie-s.webp" alt="" style={{ position: 'absolute', left: 0, top: 0, width: 72, zIndex: 6, pointerEvents: 'none' }} />
        )}
        <BrushLayer ref={brush.ref} planet={S.id} timeScale={slow} />
        <BrushSweep run={sweep} planet={S.id} ms={1500 / slow} onCovered={() => !noSwap && setScene((s) => (s + 1) % SCENES.length)} />
      </div>
      {label && (
        <div style={{ position: 'absolute', top: 'max(14px, env(safe-area-inset-top))', left: 0, right: 0, textAlign: 'center', font: `700 15px ${MAGIC_SERIF}`, color: '#fff3d6', textShadow: '0 1px 6px rgba(0,0,0,0.8)', zIndex: 50, pointerEvents: 'none' }}>{label}</div>
      )}
      <div style={{ position: 'absolute', left: 8, right: 8, bottom: 'max(10px, env(safe-area-inset-bottom))', display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center', zIndex: 60 }}>
        <button style={on(streaks)} onClick={() => setStreaks((v) => !v)}>動く筆の線</button>
        <button style={on(motes)} onClick={() => setMotes((v) => !v)}>絵の具の粒</button>
        <button style={on(mover)} onClick={() => setMover((v) => !v)}>ムーフォーの跡</button>
        <button style={btn} onClick={doBloom}>インクのにじみ</button>
        <button style={btn} onClick={doGlitter}>きらめき</button>
        <button style={btn} onClick={doStroke}>一筆の線</button>
        <button style={btn} onClick={() => setSweep((n) => n + 1)}>筆でぬりかえ</button>
        <button style={on(grade)} onClick={() => setGrade((v) => !v)}>色調</button>
        <button style={on(rim)} onClick={() => setRim((v) => !v)}>ふちの光</button>
        <button style={btn} onClick={() => mood('mystic.aura')}>神秘：オーラ</button>
        <button style={btn} onClick={() => mood('mystic.veil')}>神秘：ベール</button>
        <button style={btn} onClick={() => mood('magic.cast')}>魔法：詠唱</button>
        <button style={on(spiral && mover)} onClick={() => (setSpiral(true), setMover((v) => !v))}>魔法：渦の跡</button>
        <button style={btn} onClick={() => mood('divine.descend', 0.5, 0.55, 140)}>神々しい：降臨</button>
        <button style={btn} onClick={() => mood('divine.halo')}>神々しい：光の輪</button>
        {/* client 2026-12-13: the world's moving elements in the brush touch (each tap = a few beats) */}
        {(
          [
            ['water.fall', '滝', 0.3, 0.25, 260],
            ['water.ripple', '波紋', 0.5, 0.8, 140],
            ['fire.flame', '炎', 0.5, 0.7, 40],
            ['ember.rise', '火の粉', 0.5, 0.7, 40],
            ['sky.cloud', '雲', 0.2, 0.2, 260],
            ['star.sparkle', '星のきらめき', 0.6, 0.15, 160],
            ['light.ray', '光の筋', 0.5, 0.1, 360],
            ['light.arc', '光の弧', 0.1, 0.3, 300],
            ['mist.veil', '霧', 0.2, 0.75, 260],
            ['weather.rain', '雨', 0.5, 0.2, 200],
            ['weather.snow', '雪', 0.5, 0.2, 200],
            ['aurora.ribbon', 'オーロラ', 0.2, 0.15, 300],
          ] as const
        ).map(([name, ja, fx, fy, size]) => (
          <button key={name} style={btn} onClick={() => [0, 350, 700, 1050].forEach((d) => window.setTimeout(() => mood(name, fx, fy, size), d))}>
            {ja}
          </button>
        ))}
      </div>
    </div>
  );
}
