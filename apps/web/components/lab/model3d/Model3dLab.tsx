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

const SHEETS = [
  { id: 'tree', ja: '木（木星）' },
  { id: 'balloon', ja: '気球（天王星）' },
  { id: 'shop', ja: 'お店（天王星）' },
];

/** the A/B/C side-by-side sheets made by scripts/model3d/compare.mjs, and the manifests' numbers */
function Compare({ onScene }: { onScene: () => void }) {
  const [mans, setMans] = useState<Manifest[]>([]);
  useEffect(() => {
    Promise.all(['jupiter', 'uranus'].map((p) => fetch(`/models3d/${p}/manifest.json`).then((r) => r.json()).catch(() => null))).then((m) => setMans(m.filter(Boolean) as Manifest[]));
  }, []);
  return (
    <div style={{ position: 'fixed', inset: 0, overflow: 'auto', background: '#f6efe2', color: '#3b2230', padding: 12, fontSize: 13 }}>
      <button onClick={onScene} style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid #0004', background: '#3b2230', color: '#fff' }}>場面で見る</button>
      <h2 style={{ margin: '10px 0 4px' }}>3Dモデルの作り方を比べる</h2>
      <p style={{ margin: '0 0 8px' }}>A=絵1枚から　B=4方向の絵から　C=Bの形に、描いた絵を貼り直す。上から: 近く（40度）、近く（うしろ寄り）、ゲームの距離。</p>
      {SHEETS.map((s) => (
        <div key={s.id} style={{ marginBottom: 14 }}>
          <b>{s.ja}</b>
          <div style={{ overflowX: 'auto' }}>
            <img src={`/lab/model3d/compare/${s.id}.jpg`} alt={s.ja} style={{ width: 1300, maxWidth: 'none', display: 'block' }} />
          </div>
        </div>
      ))}
      <h3>使えるモデル（manifest.json）</h3>
      <table style={{ borderCollapse: 'collapse', fontSize: 12 }}>
        <thead><tr>{['星', '名前', '種類', '三角形', 'KB', '入れ方'].map((h) => <th key={h} style={{ textAlign: 'left', padding: '2px 8px', borderBottom: '1px solid #0003' }}>{h}</th>)}</tr></thead>
        <tbody>
          {mans.flatMap((m) => m.models.map((e) => (
            <tr key={m.planet + e.name}>
              <td style={{ padding: '2px 8px' }}>{m.planet}</td><td style={{ padding: '2px 8px' }}>{e.name}</td><td style={{ padding: '2px 8px' }}>{e.kind}</td>
              <td style={{ padding: '2px 8px' }}>{e.tris}</td><td style={{ padding: '2px 8px' }}>{Math.round((e.bytes ?? 0) / 1024)}</td>
              <td style={{ padding: '2px 8px' }}>最大{e.instancing?.max} / 色ゆれ{e.instancing?.colorVariation} / ゆれ{e.instancing?.sway}{e.instancing?.far === 'impostor' ? ' / 遠くは絵2枚' : ''}</td>
            </tr>
          )))}
        </tbody>
      </table>
    </div>
  );
}

export function Model3dLab() {
  const q = typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search);
  const [compare, setCompare] = useState(q.get('view') === 'compare');
  const [scene, setScene] = useState<SceneId>((q.get('scene') as SceneId) === 'uranus' ? 'uranus' : 'jupiter');
  const [variant, setVariant] = useState(q.get('var') ?? 'C');
  const [paint, setPaint] = useState(q.get('look') !== 'raw');
  const [man, setMan] = useState<Manifest | null>(null);
  const [fps, setFps] = useState('');
  const freeze = q.get('t') ? Number(q.get('t')) : null;
  const look: Look = { paint, ink: q.get('ink') !== '0', sway: q.get('sway') === '0' ? 0 : 1, variation: q.get('v') ? Number(q.get('v')) : 0.3, fog: q.get('fog') !== '0', far: q.get('far') === '1' };

  useEffect(() => {
    setMan(null);
    const get = (u: string, dir: string) => fetch(u).then((r) => r.json()).then((m: Manifest) => m.models.map((e) => ({ ...e, dir }))).catch(() => []);
    Promise.all([get(`/models3d/${PLANET[scene]}/manifest.json`, `/models3d/${PLANET[scene]}`), get(`/lab/model3d/variants/${PLANET[scene]}/manifest.json`, `/lab/model3d/variants/${PLANET[scene]}`)]).then(([a, b]) => setMan({ planet: scene, models: [...a, ...b] }));
  }, [scene]);

  const tris = man ? man.models.filter((m) => (variant === 'C' ? !/-(A|B)$/.test(m.name) : m.name.endsWith('-' + variant))).map((m) => `${m.kind} ${m.tris}`).join(' · ') : '';
  const btn = (on: boolean) => ({ padding: '6px 10px', borderRadius: 8, border: '1px solid #0004', background: on ? '#3b2230' : '#fff8', color: on ? '#fff' : '#3b2230', fontSize: 13 });
  if (compare) return <Compare onScene={() => setCompare(false)} />;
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
          <button style={btn(false)} onClick={() => setCompare(true)}>比べる</button>
        </div>
        <div style={{ position: 'absolute', left: 8, bottom: 8, right: 8, fontSize: 12, color: '#3b2230', background: '#fff9', padding: 6, borderRadius: 8 }}>{fps} · {tris}</div>
      </div>
    </div>
  );
}
