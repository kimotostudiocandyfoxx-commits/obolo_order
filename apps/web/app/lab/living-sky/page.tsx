'use client';

/**
 * client 2026-12-13 — 「背景を生きている絵に」: Mercury's painted aurora taken out of the still (a mask edit → the clean
 * plate) and redrawn as brush ribbons with the WebGL2 brush renderer: thousands of painted dabs, all motion on the GPU.
 *   /lab/living-sky                 code aurora on the clean plate; the buttons switch to the painted one, or swap every 4 s
 *   ?view=painted|code|swap|split   start in that view (split: painted left, code right)
 *   ?n=6000                         how many dabs the aurora uses
 *   ?bench=gl|canvas&n=2000         the benchmark: that many aurora dabs, fixed density (no LOD), frames counted
 *                                   into window.__bench (the canvas side draws like BrushLayer: one drawImage per dab)
 *   ?dpr=1.5 ?lod=0                 the pixel-ratio cap; adaptive density off
 */
import { useEffect, useMemo, useState } from 'react';
import { GlBrushLayer } from '@/components/brush/GlBrushLayer';
import { MAGIC_SERIF } from '@/components/player/controls';
import { loadBrushAtlas, type BrushAtlas } from '@/lib/brush/atlas';
import { auroraLayers, auroraLooks } from '@/lib/brush/gl/aurora';

const PAINTED = '/ac/stage/mercury.webp';
const PLATE = '/ac/living/mercury-sky-clean.webp';

type View = 'painted' | 'code' | 'swap' | 'split';

declare global {
  interface Window {
    __bench?: { frames: number; t0: number; fps: number; mode: string; n: number; ready: boolean };
  }
}

export default function Page() {
  // the query is read after mount (the server has none), so the first render matches
  const [q, setQ] = useState<URLSearchParams | null>(null);
  useEffect(() => setQ(new URLSearchParams(window.location.search)), []);
  return q ? <LivingSky q={q} /> : <main style={{ position: 'fixed', inset: 0, background: '#0b1030' }} />;
}

function LivingSky({ q }: { q: URLSearchParams }) {
  const bench = q.get('bench') as 'gl' | 'canvas' | null;
  const n = Number(q.get('n')) || 6000;
  const dpr = Number(q.get('dpr')) || 1.5;
  const adaptive = !bench && q.get('lod') !== '0';
  const [view, setView] = useState<View>((q.get('view') as View) || 'code');
  const [atlas, setAtlas] = useState<BrushAtlas | null>(null);
  const [showCode, setShowCode] = useState(view !== 'painted');
  const [stats, setStats] = useState('');

  useEffect(() => {
    loadBrushAtlas().then(setAtlas, () => {});
  }, []);

  const layers = useMemo(() => (atlas ? auroraLayers({ total: n, byKind: atlas.byKind, frames: atlas.manifest.frames }) : null), [atlas, n]);
  const looks = useMemo(() => (layers ? auroraLooks(layers) : undefined), [layers]);

  // swap: painted ↔ code every 4 s, with a short cross-fade
  useEffect(() => {
    if (view === 'swap') {
      setShowCode(false);
      const id = setInterval(() => setShowCode((v) => !v), 4000);
      return () => clearInterval(id);
    }
    setShowCode(view !== 'painted');
  }, [view]);

  // the benchmark's frame counter
  useEffect(() => {
    if (!bench) return;
    const b = { frames: 0, t0: 0, fps: 0, mode: bench, n, ready: false };
    window.__bench = b;
    let raf = 0;
    const tick = (now: number) => {
      if (!b.t0) b.t0 = now;
      b.frames++;
      b.fps = (b.frames * 1000) / Math.max(1, now - b.t0);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [bench, n]);

  const codeLayer = layers && (
    <GlBrushLayer
      layers={layers}
      looks={looks}
      dprCap={dpr}
      adaptive={adaptive}
      mode={bench === 'canvas' ? 'canvas' : 'auto'}
      onStats={(s) => {
        setStats(`${s.mode} · ${s.dabs} 筆 · 描画 ${s.drawn} · LOD ${s.lod.toFixed(2)} · ${s.fps.toFixed(0)} fps`);
        if (window.__bench) window.__bench.ready = true;
      }}
    />
  );

  const fill: React.CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' };
  return (
    <main style={{ position: 'fixed', inset: 0, background: '#0b1030', overflow: 'hidden', fontFamily: MAGIC_SERIF, color: '#f4ecd8' }}>
      {view === 'split' ? (
        <>
          <div style={{ ...fill, clipPath: 'inset(0 50% 0 0)' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={PAINTED} alt="" style={fill} />
          </div>
          <div style={{ ...fill, clipPath: 'inset(0 0 0 50%)' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={PLATE} alt="" style={fill} />
            {codeLayer}
          </div>
          <div style={{ position: 'absolute', top: 0, bottom: 0, left: '50%', width: 2, background: 'rgba(255,240,210,0.7)' }} />
        </>
      ) : (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={PLATE} alt="" style={fill} />
          <div style={{ ...fill, opacity: showCode ? 1 : 0, transition: 'opacity 0.8s ease' }}>{codeLayer}</div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={PAINTED} alt="" style={{ ...fill, opacity: showCode ? 0 : 1, transition: 'opacity 0.8s ease' }} />
        </>
      )}

      {!bench && (
        <>
          <div style={{ position: 'absolute', top: 14, left: 0, right: 0, textAlign: 'center', fontSize: 15, letterSpacing: 2, textShadow: '0 1px 6px #000a' }}>
            {view === 'split' ? '左：絵のオーロラ　右：筆のオーロラ' : showCode ? '筆で描きなおしたオーロラ' : '絵に描かれたオーロラ'}
          </div>
          <div style={{ position: 'absolute', bottom: 18, left: 16, right: 16, display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
            {(
              [
                ['painted', '絵のまま'],
                ['code', '筆で描く'],
                ['swap', 'くらべる'],
                ['split', '左右で'],
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                onClick={() => setView(v)}
                style={{ padding: '8px 14px', borderRadius: 999, border: '1px solid rgba(244,236,216,0.5)', background: view === v ? 'rgba(244,236,216,0.9)' : 'rgba(11,16,48,0.55)', color: view === v ? '#1b1f3a' : '#f4ecd8', fontFamily: 'inherit', fontSize: 14 }}
              >
                {label}
              </button>
            ))}
          </div>
          {q.get('stats') === '1' && <div style={{ position: 'absolute', top: 40, left: 0, right: 0, textAlign: 'center', fontSize: 11, opacity: 0.8 }}>{stats}</div>}
        </>
      )}
    </main>
  );
}
