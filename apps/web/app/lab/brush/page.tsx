'use client';

/**
 * client 2026-12-13 — the brush effects, each one on its own, over the Mars trip's canyon loop and over the Moon stage:
 *  動く筆の線 (painted speed strokes from the vanishing point) · 絵の具の粒 (drifting motes) · ムーフォーの跡 (a mover's trail) ·
 *  インクのにじみ (tap anywhere) · きらめき (the pouch) · 筆でぬりかえ (the chapter wipe) · 色調 (the painterly grade) · ふちの光 (rim light).
 * ?demo=1 plays them one after another (for the recording). /lab/brush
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

  useEffect(() => {
    const r = box.current?.getBoundingClientRect();
    brush.streaks(streaks && r ? { vanish: { x: r.width / 2, y: r.height * 0.42 }, rate: 9 } : null);
  }, [streaks, brush, scene]);
  useEffect(() => brush.motes(motes ? { dir: -Math.PI / 2 - 0.5, rate: 6, speed: 26 } : null), [motes, brush, scene]);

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
  const doGlitter = () => {
    const [x, y] = at(0.82, 0.86);
    brush.glitter(x, y, 16);
  };

  // ?demo=1: one effect after another, with its name on screen
  useEffect(() => {
    if (!new URLSearchParams(location.search).has('demo')) return;
    const steps: [number, string, () => void][] = [
      [600, '色調（絵の具の質感と金・紫の色味）', () => setGrade(true)],
      [3200, '動く筆の線（進む方向へ流れる）', () => setStreaks(true)],
      [3800, 'ムーフォーの跡', () => (setStreaks(false), setMover(true))],
      [4200, 'インクのにじみ（選んだ時）', () => (setMover(false), doBloom())],
      [1800, 'インクのにじみ', () => doBloom()],
      [2200, 'きらめき（ポーチ）', () => doGlitter()],
      [1600, 'きらめき', () => doGlitter()],
      [2200, '絵の具の粒', () => setMotes(true)],
      [3600, '筆でぬりかえ（場面が変わる時）', () => (setMotes(false), setSweep((n) => n + 1))],
      [2600, '月の神殿：絵の具の粒＋ふちの光', () => setMotes(true)],
      [3200, '月の神殿：インクのにじみ', () => doBloom()],
      [2000, '月の神殿：きらめき', () => doGlitter()],
      [2400, '神秘的：オーラ（インクの煙・ルーン・きらめき）', () => (setMotes(false), mood('mystic.aura'))],
      [2600, '神秘的：ベール（画面に流れる煙）', () => mood('mystic.veil')],
      [3400, '魔法的：詠唱（筆で描く魔法陣・渦・はじける光）', () => mood('magic.cast')],
      [2600, '魔法的：渦の跡', () => (setSpiral(true), setMover(true))],
      [3600, '神々しい：降臨（金の光の筋・光の輪・光の羽）', () => (setMover(false), setSpiral(false), mood('divine.descend', 0.5, 0.55, 140))],
      [3400, '神々しい：光の輪', () => mood('divine.halo', 0.5, 0.5, 120)],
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
        <BrushLayer ref={brush.ref} planet={S.id} />
        <BrushSweep run={sweep} planet={S.id} onCovered={() => setScene((s) => (s + 1) % SCENES.length)} />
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
        <button style={btn} onClick={() => setSweep((n) => n + 1)}>筆でぬりかえ</button>
        <button style={on(grade)} onClick={() => setGrade((v) => !v)}>色調</button>
        <button style={on(rim)} onClick={() => setRim((v) => !v)}>ふちの光</button>
        <button style={btn} onClick={() => mood('mystic.aura')}>神秘：オーラ</button>
        <button style={btn} onClick={() => mood('mystic.veil')}>神秘：ベール</button>
        <button style={btn} onClick={() => mood('magic.cast')}>魔法：詠唱</button>
        <button style={on(spiral && mover)} onClick={() => (setSpiral(true), setMover((v) => !v))}>魔法：渦の跡</button>
        <button style={btn} onClick={() => mood('divine.descend', 0.5, 0.55, 140)}>神々しい：降臨</button>
        <button style={btn} onClick={() => mood('divine.halo')}>神々しい：光の輪</button>
      </div>
    </div>
  );
}
