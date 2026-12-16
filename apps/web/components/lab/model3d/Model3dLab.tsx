'use client';

import { useEffect, useState } from 'react';
import type { Manifest } from '@/lib/model3d/props';
import { ModelScene, type Look, type SceneId } from './Scenes';

/**
 * /lab/model3d (client 2026-12-16): the 3D modelling pipeline's results, in the scenes they are for.
 * ?scene=jupiter|uranus  ?var=A|B|C (A one picture, B four views, C four views + painted views baked onto the UVs)
 * ?look=paint|raw  ?ink=0  ?sway=0  ?fog=0  ?t=<s> freezes the camera  ?v=<0..1> per-instance colour variation
 * Everything under apps/web/public/models3d/<planet>/ with manifest.json (name, tris, size, suggested instancing).
 */
const PLANET: Record<SceneId, string> = { jupiter: 'jupiter', uranus: 'uranus' };

export function Model3dLab() {
  const q = typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search);
  const [scene, setScene] = useState<SceneId>((q.get('scene') as SceneId) === 'uranus' ? 'uranus' : 'jupiter');
  const [variant, setVariant] = useState(q.get('var') ?? 'C');
  const [paint, setPaint] = useState(q.get('look') !== 'raw');
  const [man, setMan] = useState<Manifest | null>(null);
  const [fps, setFps] = useState('');
  const freeze = q.get('t') ? Number(q.get('t')) : null;
  const look: Look = { paint, ink: q.get('ink') !== '0', sway: q.get('sway') === '0' ? 0 : 1, variation: q.get('v') ? Number(q.get('v')) : 0.3, fog: q.get('fog') !== '0', far: q.get('far') === '1' };

  useEffect(() => {
    setMan(null);
    fetch(`/models3d/${PLANET[scene]}/manifest.json`).then((r) => r.json()).then(setMan).catch(() => setMan({ planet: scene, models: [] }));
  }, [scene]);

  const tris = man ? man.models.filter((m) => m.name.endsWith('-' + variant)).map((m) => `${m.kind} ${m.tris}`).join(' · ') : '';
  const btn = (on: boolean) => ({ padding: '6px 10px', borderRadius: 8, border: '1px solid #0004', background: on ? '#3b2230' : '#fff8', color: on ? '#fff' : '#3b2230', fontSize: 13 });
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#222' }}>
      <div style={{ position: 'relative', width: 'min(100vw, 50vh)', height: '100%', maxHeight: '100dvh', margin: '0 auto', overflow: 'hidden' }}>
        {man ? <ModelScene key={scene + variant + paint + look.ink + look.fog + look.far} planet={PLANET[scene]} manifest={man} scene={scene} look={look} freeze={freeze} suffix={'-' + variant} onFps={setFps} /> : null}
        <div style={{ position: 'absolute', left: 8, right: 8, top: 8, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {(['jupiter', 'uranus'] as SceneId[]).map((s) => (
            <button key={s} style={btn(scene === s)} onClick={() => setScene(s)}>{s === 'jupiter' ? '木星の森' : '天王星の街'}</button>
          ))}
          {['A', 'B', 'C'].map((v) => (
            <button key={v} style={btn(variant === v)} onClick={() => setVariant(v)}>{v}</button>
          ))}
          <button style={btn(paint)} onClick={() => setPaint(!paint)}>筆の見た目</button>
        </div>
        <div style={{ position: 'absolute', left: 8, bottom: 8, right: 8, fontSize: 12, color: '#3b2230', background: '#fff9', padding: 6, borderRadius: 8 }}>{fps} · {tris}</div>
      </div>
    </div>
  );
}
