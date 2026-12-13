'use client';

import { useEffect, useRef, useState } from 'react';
import { loadMufoDome, type MufoDome } from '@/components/player/mufoDome';
import type { LoopGrade } from '@/lib/player/marsFilm';

/**
 * ムーフォーの描き方くらべ (client 2026-12-13): on the real neon course, the same members four ways —
 *  (a) the 2D chibi-on-UFO as painted;  (b) the same with painterly shading in code (rim light, AO, a cast shadow);
 *  (c) the client's idea: a 3D UFO (Hunyuan 3D) with a round glass dome, the member's 2D chibi inside behind the glass;
 *  (d) (c) finished in the painting: brush rim strokes, a canvas grain and the course's neon on the glass.
 * /lab/mufo-compare?bg=3 picks the course clip poster under them.
 */
const DUSK: LoopGrade = { shade: '#5a2a6a', shadeK: 0.28, rim: '#ffc46b', glow: '#ff8a5c', streak: '255,200,150' };
const NIGHT: LoopGrade = { shade: '#24205a', shadeK: 0.34, rim: '#9fe8ff', glow: '#ff6ce0', streak: '180,230,255' };
const WHO = [
  { cast: 'hatg', chibi: '/planets/sample/chibi-hatg.webp', tint: '#ff7a3c' },
  { cast: 'ebi', chibi: '/planets/sample/chibi-ebi.webp', tint: '#ff5a7a' },
  { cast: 'kani', chibi: '/planets/sample/chibi-kani.webp', tint: '#4fa8ff' },
];

function Bob({ children, i }: { children: React.ReactNode; i: number }) {
  return <div style={{ animation: `mc-bob ${2.6 + i * 0.3}s ease-in-out ${i * 0.4}s infinite alternate` }}>{children}</div>;
}

function Flat({ src, shaded, grade, i }: { src: string; shaded: boolean; grade: LoopGrade; i: number }) {
  const img = <img src={src} alt="" draggable={false} style={{ width: '100%', display: 'block' }} />;
  if (!shaded) return <Bob i={i}>{img}</Bob>;
  return (
    <Bob i={i}>
      <div style={{ position: 'relative' }}>
        <div style={{ position: 'absolute', left: '18%', right: '18%', bottom: '-16%', height: '14%', borderRadius: '50%', background: 'radial-gradient(closest-side, rgba(10,4,30,.55), transparent)', filter: 'blur(2px)' }} />
        <div style={{ filter: `drop-shadow(0 0 1.5px ${grade.rim}) drop-shadow(0 6px 10px rgba(10,4,30,.45))` }}>
          <div>
            <div style={{ position: 'relative' }}>
              {img}
              {/* ambient occlusion and the scene's light on the cut-out only (masked by its own alpha) */}
              <div style={{ position: 'absolute', inset: 0, WebkitMaskImage: `url(${src})`, maskImage: `url(${src})`, WebkitMaskSize: '100% 100%', maskSize: '100% 100%', background: `linear-gradient(180deg, ${grade.rim}33 0%, transparent 40%, ${grade.shade}aa 100%)`, mixBlendMode: 'multiply' }} />
            </div>
          </div>
        </div>
      </div>
    </Bob>
  );
}

function Dome({ dome, chibi, tint, grade, painted, i }: { dome: MufoDome | null; chibi: string; tint: string; grade: LoopGrade; painted: boolean; i: number }) {
  const c = useRef<HTMLCanvasElement>(null);
  const grain = useRef<HTMLImageElement | null>(null);
  useEffect(() => {
    const im = new Image();
    im.src = '/brush/canvas.webp';
    grain.current = im;
  }, []);
  useEffect(() => {
    if (!dome) return;
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const t = (now - t0) / 1000 + i * 1.7;
      const pic = dome.draw({ chibi, yaw: Math.sin(t * 0.5) * 0.5 + 0.25, pitch: 0.32, bank: Math.sin(t * 0.8) * 0.08, grade, tint, far: 0, t });
      const g = c.current?.getContext('2d');
      if (g && c.current) {
        g.globalCompositeOperation = 'source-over';
        g.clearRect(0, 0, c.current.width, c.current.height);
        g.drawImage(pic, 0, 0, c.current.width, c.current.height);
        if (painted && grain.current) {
          // the painting's canvas grain and brush texture, only where the ムーフォー is
          g.globalCompositeOperation = 'source-atop';
          g.globalAlpha = 0.22;
          g.drawImage(grain.current, 0, 0, c.current.width, c.current.height);
          g.globalAlpha = 1;
          g.globalCompositeOperation = 'source-over';
        }
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [dome, chibi, tint, grade, i, painted]);
  const cv = <canvas ref={c} width={360} height={300} style={{ width: '100%', display: 'block' }} />;
  if (!painted) return <Bob i={i}>{cv}</Bob>;
  return (
    <Bob i={i}>
      <div style={{ position: 'relative', filter: `drop-shadow(0 0 2px ${grade.rim}) drop-shadow(0 8px 12px rgba(10,4,30,.45))` }}>{cv}</div>
    </Bob>
  );
}

export default function MufoCompare() {
  const [dome, setDome] = useState<MufoDome | null>(null);
  const [bg, setBg] = useState({ dusk: 3, night: 6 });
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    if (q.get('dusk') || q.get('night')) setBg({ dusk: Number(q.get('dusk') ?? 3), night: Number(q.get('night') ?? 6) });
    let d: MufoDome | null = null;
    void loadMufoDome('/planets/mars-trip/mufo/dome-ufo.glb')
      .then((x) => setDome((d = x)))
      .catch(() => undefined);
    return () => d?.dispose();
  }, []);
  const cols = ['(a) 2Dのまま', '(b) 2D＋陰影', '(c) 3D＋ガラスドーム', '(d) (c)＋筆の仕上げ'];
  return (
    <div style={{ background: '#0b0716', minHeight: '100vh', color: '#f2e6c9', fontFamily: 'sans-serif', padding: 12 }} data-testid="mufo-compare">
      <style>{`@keyframes mc-bob { from { transform: translateY(-3%) } to { transform: translateY(3%) } }`}</style>
      {(['dusk', 'night'] as const).map((row) => {
        const grade = row === 'dusk' ? DUSK : NIGHT;
        return (
          <div key={row} style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: 10 }}>
            {cols.map((label, k) => (
              <div key={label} style={{ position: 'relative', aspectRatio: '9 / 16', overflow: 'hidden', borderRadius: 8, background: `url(/planets/mars-trip/course/s${bg[row]}.webp) center/cover` }}>
                <div style={{ position: 'absolute', left: 6, top: 6, fontSize: 13, textShadow: '0 1px 3px #000', zIndex: 3 }}>{label}</div>
                {WHO.map((w, i) => (
                  <div key={w.cast} style={{ position: 'absolute', width: i === 1 ? '58%' : '34%', left: ['4%', '21%', '62%'][i], top: ['30%', '52%', '34%'][i], zIndex: i === 1 ? 2 : 1 }}>
                    {k < 2 ? <Flat src={`/planets/mars-trip/mufo/cast-${w.cast}.webp`} shaded={k === 1} grade={grade} i={i} /> : <Dome dome={dome} chibi={w.chibi} tint={w.tint} grade={grade} painted={k === 3} i={i} />}
                  </div>
                ))}
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
