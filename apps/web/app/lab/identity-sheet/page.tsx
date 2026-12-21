'use client';

import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { loadHead } from '@/lib/trip3d/friendKits';
import { KIT_CHIBI, KIT_MEMBERS, whoOf } from '@/lib/moon3d/friendSource';
import { IDENTITY_GRADE } from '@/lib/moon3d/demoFriends';

/**
 * /lab/identity-sheet: each plaza head (public/lab/planet-mini/heads/<member>.glb, the very loader the plaza uses) next to the 2D chibi the flat chat shows for it (KIT_CHIBI),
 * with the audit grade (lib/moon3d/demoFriends.ts IDENTITY_GRADE). Lab only; phone friendly (two pairs per row).
 */
export default function Page() {
  const [shots, setShots] = useState<Record<string, string>>({});
  useEffect(() => {
    let dead = false;
    void (async () => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 320;
      const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true });
      r.setSize(320, 320, false);
      const cam = new THREE.OrthographicCamera(-0.62, 0.62, 1.02, -0.22, 0.1, 10);
      cam.position.set(0, 0, 3);
      const scene = new THREE.Scene();
      scene.add(new THREE.AmbientLight('#ffffff', 2.2));
      const sun = new THREE.DirectionalLight('#ffffff', 1.4); sun.position.set(0.5, 1, 2); scene.add(sun);
      const out: Record<string, string> = {};
      for (const m of KIT_MEMBERS) {
        const hp = await loadHead(`/lab/planet-mini/heads/${m}.glb`, -90);
        if (!hp || dead) continue;
        if (hp.map) hp.map.colorSpace = THREE.SRGBColorSpace;
        const mesh = new THREE.Mesh(hp.geo, new THREE.MeshStandardMaterial({ map: hp.map ?? undefined, roughness: 1 }));
        scene.add(mesh);
        r.setClearColor('#2a2d5a', 1);
        r.render(scene, cam);
        out[m] = cv.toDataURL('image/png');
        scene.remove(mesh);
      }
      if (!dead) setShots(out);
      r.dispose();
    })();
    return () => { dead = true; };
  }, []);
  const demoOf = (i: number) => Array.from({ length: 30 }, (_, k) => `f${k}`).filter((id) => whoOf(id) === i).join(' ');
  return (
    <div style={{ minHeight: '100vh', background: '#1d1633', color: '#fff6de', padding: 12, fontFamily: 'system-ui' }}>
      <h1 style={{ fontSize: 16, margin: '0 0 8px' }}>3D head vs 2D chibi (plaza identity)</h1>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(170px,1fr))', gap: 10 }}>
        {KIT_MEMBERS.map((m, i) => {
          const g = IDENTITY_GRADE[m];
          return (
            <div key={m} data-pair={m} data-grade={g.grade} style={{ border: `3px solid ${g.grade === 'good' ? '#7fd89a' : g.grade === 'rough' ? '#ffd67a' : '#ff8a8a'}`, borderRadius: 12, padding: 6 }}>
              <div style={{ display: 'flex', gap: 4, alignItems: 'flex-end' }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img alt="" src={shots[m] ?? ''} width={80} height={80} style={{ background: '#2a2d5a', borderRadius: 8 }} />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img alt="" src={`/lab/chibi2d/${KIT_CHIBI[m]}.webp`} style={{ height: 120, width: 80, objectFit: 'contain' }} />
              </div>
              <div style={{ fontSize: 12, marginTop: 4 }}><b>{m}</b> {'->'} {KIT_CHIBI[m]} : <b>{g.grade}</b></div>
              <div style={{ fontSize: 10, opacity: 0.85 }}>{g.note}</div>
              <div style={{ fontSize: 9, opacity: 0.6 }}>demo ids: {demoOf(i)}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
