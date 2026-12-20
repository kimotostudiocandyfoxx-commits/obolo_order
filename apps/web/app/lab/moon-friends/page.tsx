'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { YAW_STEPS, createFriendKits, loadHead, type HeadPart, type KitDraw } from '@/lib/trip3d/friendKits';
import { createMoonFriendKits } from '@/lib/trip3d/moonFriendKits';
import { createMoonWalkKits } from '@/lib/trip3d/moonWalk';
import { headOf } from '@/lib/moon/moonMock';

/**
 * /lab/moon-friends: the Jupiter simplified friend (left) and the Moon floating friend (right), side by side, the same dummy friends
 * (lib/moon/moonMock.ts: f0..f29 and their heads) in the same places. Lab only; nothing shipped reads it.
 *   ?body=glb|coded   the Moon body: the modelled chibi body (default) or the old coded one
 *   ?mode=idle|walk|run   the Moon side uses the STANDING body with the shader walk / run / idle (default: the floating body)
 *   ?strip=front|side   with ?mode: 8 figures in a row, one per eighth of the cycle, frozen (frame strip); ?only=moon hides Jupiter
 *   ?cam=front|side|back|low|high   the close view's camera (with ?close)
 *   ?off=3   start at friend f3 (which heads show)      ?close=4   four friends near (default 3)
 *   ?n=12|30   how many friends (default 12)      ?close=1   three friends, near      ?freeze=3.2   stop the clock at that time (s)
 *   window.__moonFriends.stats() -> draw calls / triangles per side
 */
const FRIEND_IDS = Array.from({ length: 30 }, (_, i) => `f${i}`);
const TREE = ['#e86a6a', '#f2a44c', '#e8cf4e', '#7fbf6a', '#5fb8c8', '#6f8fe0', '#a07ad8', '#e07ab0'];
const RAMP = () => {
  const v = [128, 128, 128, 128, 140, 180, 196, 200, 204, 230, 255, 255, 255, 255, 255, 255];
  const d = new Uint8Array(v.length * 4);
  v.forEach((x, i) => d.set([x, x, x, 255], i * 4));
  const t = new THREE.DataTexture(d, v.length, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
};
/** a stable pseudo-random in [0,1) */
const rnd = (i: number, k: number) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };

export default function MoonFriendsLab() {
  const host = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState({ mode: '', strip: '', only: false, n: 12, close: 0, off: 0, cam: 'front', body: 'glb' as 'glb' | 'coded' });
  useEffect(() => {
    const sp = new URLSearchParams(location.search);
    setQ({ n: Math.max(1, Math.min(30, Number(sp.get('n')) || 12)), mode: ['idle', 'walk', 'run'].includes(sp.get('mode') || '') ? sp.get('mode')! : '', strip: sp.get('strip') || '', only: sp.get('only') === 'moon', close: sp.has('close') ? Math.max(1, Math.min(6, Number(sp.get('close')) || 1)) * (Number(sp.get('close')) > 1 ? 1 : 3) : 0, off: Math.max(0, Math.min(20, Number(sp.get('off')) || 0)), cam: sp.get('cam') || 'front', body: sp.get('body') === 'coded' ? 'coded' : 'glb' });
  }, []);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const sp = new URLSearchParams(location.search);
    const freeze = sp.has('freeze') ? Number(sp.get('freeze')) : null;
    const N = q.strip ? 8 : q.close || q.n;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.autoClear = false;
    renderer.info.autoReset = false;
    el.appendChild(renderer.domElement);
    renderer.domElement.style.cssText = 'display:block;width:100%;height:100%';
    const kept: { dispose(): void }[] = [];
    const keep = <T extends { dispose(): void }>(x: T) => (kept.push(x), x);
    const ramp = keep(RAMP());
    const blank = keep(new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat));
    blank.needsUpdate = true;

    // the heads: the dummy friends' own heads (distinct ones, up to 12)
    const headIds: string[] = [];
    for (const id of FRIEND_IDS.slice(q.off, q.off + N)) { const h = headOf(id); if (!headIds.includes(h) && headIds.length < 12) headIds.push(h); }
    const whoOf = (i: number) => headIds.indexOf(headOf(FRIEND_IDS[q.off + i]));
    const YAW_CELL = 160, ROWS = Math.max(1, headIds.length);
    const yawRT = keep(new THREE.WebGLRenderTarget(YAW_CELL * YAW_STEPS, YAW_CELL * ROWS, { samples: 4, colorSpace: THREE.SRGBColorSpace }));
    const base = {
      keep, max: N, cardTex: blank, headCell: () => 0, gradientMap: ramp, decorate: <M extends THREE.Material>(m: M) => m,
      headScale: 0.5, headMode: 'full' as const, fullHeads: q.close || q.strip ? Math.max(3, N) : 2, fullIn: 7, fullOut: 8.5,
      yawAtlas: { tex: yawRT.texture, cols: YAW_STEPS, rows: ROWS, cell: (who: number, k: number) => (who % ROWS) * YAW_STEPS + k },
    };
    const jup = createFriendKits({ ...base, form: 'winged' });
    const moon = q.mode ? createMoonWalkKits(base) : createMoonFriendKits({ ...base, body: q.body });
    if (q.mode) for (let i = 0; i < N; i++) (moon as ReturnType<typeof createMoonWalkKits>).setMotion(i, { mode: q.mode as 'idle' | 'walk' | 'run' });

    const mkScene = (bg: string, ground: string) => {
      const s = new THREE.Scene();
      s.background = new THREE.Color(bg);
      s.add(new THREE.HemisphereLight(new THREE.Color('#dfe3ff'), new THREE.Color('#b9b2a8'), 1.55));
      const sun = new THREE.DirectionalLight(new THREE.Color('#fff1dc'), 1.65);
      sun.position.set(-0.55, 1, 0.65);
      s.add(sun);
      const g = new THREE.Mesh(new THREE.CircleGeometry(9, 48), new THREE.MeshToonMaterial({ color: ground, gradientMap: ramp }));
      g.rotation.x = -Math.PI / 2;
      g.position.y = -0.002;
      s.add(g);
      return s;
    };
    const sJ = mkScene('#cfe3f5', '#a9c98d');
    const sM = mkScene('#1d2147', '#8a8793');
    sJ.add(jup.group);
    sM.add(moon.group);

    // the friends: the same places for both sides (a loose arc, nearer ones lower on screen), facing the camera with a little variety
    const cam = new THREE.PerspectiveCamera(38, 1, 0.1, 60);
    const look = q.strip ? new THREE.Vector3(0, 0.38, 0) : q.close ? new THREE.Vector3(0, 0.55, 0) : new THREE.Vector3(0, 0.4, 0);
    const camPos = q.strip ? new THREE.Vector3(0, 0.45, 4.7) : q.close ? new THREE.Vector3(0, 0.85, 3.1) : new THREE.Vector3(0, 1.6, 8.2);
    // the close view's camera: round the friends (side / back), from below (low) or above (high); the line of friends turns with it
    const ang = q.close ? ({ side: Math.PI / 2, back: Math.PI }[q.cam] ?? 0) : 0;
    if (q.close) {
      const off = camPos.clone().sub(look).applyAxisAngle(new THREE.Vector3(0, 1, 0), ang);
      camPos.copy(look).add(off);
      if (q.cam === 'low') camPos.y = 0.02;
      if (q.cam === 'high') camPos.y = 1.9;
    }
    const axis = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), ang);
    cam.position.copy(camPos);
    cam.lookAt(look);
    const places = Array.from({ length: N }, (_, i) => {
      const o = (i - (N - 1) / 2) * 0.62;
      const x = q.strip ? (i - 3.5) * 0.5 : q.close ? axis.x * o : (rnd(i, 1) - 0.5) * 3.8;
      const z = q.strip ? 0 : q.close ? axis.z * o : -1.8 + rnd(i, 2) * 3.2;
      return { x, z, face: q.strip ? (q.strip === 'side' ? Math.PI / 2 : 0) : q.close ? 0 : (rnd(i, 3) - 0.5) * 1.3 + Math.sin(x * 0.2) * 0.3, flap: 0.8 + rnd(i, 4) * 0.5, ph: q.strip ? (i * Math.PI * 2) / 8 : rnd(i, 5) * 6.28, acc: TREE[i % TREE.length] };
    });
    const draws = (jupSide: boolean): KitDraw[] =>
      places
        .map((p, i) => ({ x: p.x, y: 0, z: p.z, face: p.face, s: 1, who: whoOf(i), kit: 'sit' as const, accent: p.acc, flap: p.flap * 6, ph: p.ph, head: 'card' as const, id: i, d: Math.hypot(p.x - camPos.x, p.z - camPos.z) }))
        .sort((a, b) => a.d! - b.d!)
        .map((d) => (jupSide ? d : { ...d, flap: d.flap / 6 }));

    let gone = false, ready = false;
    const bakeScene = new THREE.Scene();
    bakeScene.add(new THREE.HemisphereLight(new THREE.Color('#dfe3ff'), new THREE.Color('#bfe0a0'), 1.55));
    const bsun = new THREE.DirectionalLight(new THREE.Color('#fff1dc'), 1.65);
    bsun.position.set(-0.55, 1, 0.65);
    bakeScene.add(bsun);
    (async () => {
      const parts: (HeadPart | null)[] = await Promise.all(headIds.map((id) => loadHead(`/lab/planet-mini/heads/e2e/${id}/r.glb`, -90)));
      if (gone) return;
      for (const p of parts) if (p) keep(p.geo);
      jup.setHeads(parts);
      moon.setHeads(parts);
      for (let i = 0; i < headIds.length; i++) {
        const h = jup.headMesh(i);
        if (!h) continue;
        const oc = new THREE.OrthographicCamera(-0.56, 0.56, 0.56, -0.56, 0.1, 20);
        oc.position.set(0, 0.46 + Math.sin(0.49) * 6, Math.cos(0.49) * 6);
        oc.lookAt(0, 0.46, 0);
        bakeScene.add(h);
        for (let k = 0; k < YAW_STEPS; k++) {
          h.rotation.y = (k * Math.PI * 2) / YAW_STEPS;
          h.updateMatrixWorld(true);
          const x0 = k * YAW_CELL, y0 = i * YAW_CELL;
          yawRT.viewport.set(x0, y0, YAW_CELL, YAW_CELL);
          yawRT.scissor.set(x0, y0, YAW_CELL, YAW_CELL);
          yawRT.scissorTest = true;
          renderer.setRenderTarget(yawRT);
          renderer.setClearColor(0x000000, 0);
          renderer.clear();
          renderer.render(bakeScene, oc);
          yawRT.scissorTest = false;
          renderer.setRenderTarget(null);
        }
        bakeScene.remove(h);
      }
      ready = true;
    })();

    const stats = { jupiter: { calls: 0, tris: 0 }, moon: { calls: 0, tris: 0 } };
    const clock = new THREE.Clock();
    let raf = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const W = el.clientWidth, H = el.clientHeight;
      if (!W || !H) return;
      renderer.setSize(W, H, false);
      const t = freeze ?? clock.getElapsedTime();
      const half = q.only ? W : Math.floor(W / 2) - 1;
      cam.aspect = half / H;
      cam.updateProjectionMatrix();
      cam.position.copy(camPos);
      cam.lookAt(look);
      cam.updateMatrixWorld(true);
      if (ready) {
        if (!q.only) jup.update(draws(true), t, cam);
        moon.update(draws(false), t, cam);
      }
      renderer.setScissorTest(true);
      renderer.setClearColor(0x000000, 1);
      renderer.clear();
      for (const [i, sc, name] of [[0, sJ, 'jupiter'], [1, sM, 'moon']] as const) {
        if (q.only && i === 0) continue;
        const x = q.only ? 0 : i * (half + 2);
        renderer.setViewport(x, 0, half, H);
        renderer.setScissor(x, 0, half, H);
        renderer.info.reset();
        renderer.clearDepth();
        renderer.render(sc, cam);
        stats[name] = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
      }
    };
    frame();
    (window as unknown as { __moonFriends: unknown }).__moonFriends = {
      stats: () => ({ ...stats, ready, n: N, body: moon.bodyKind() === 'walk' ? 'glb' : moon.bodyKind(), chins: moon.chins(), kitTris: { jupiter: jup.tris(), moon: moon.tris() } }),
    };
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      for (const k of kept) k.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [q]);

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#111', color: '#fff', font: '13px system-ui, sans-serif' }}>
      <div ref={host} style={{ position: 'absolute', inset: 0 }} />
      <div style={{ position: 'absolute', left: 12, top: 8, letterSpacing: 1 }}>Jupiter</div>
      <div style={{ position: 'absolute', right: 12, top: 8, letterSpacing: 1 }}>Moon ({q.mode ? `stand · ${q.mode}` : q.body})</div>
      <div style={{ position: 'absolute', left: '50%', bottom: 8, transform: 'translateX(-50%)', display: 'flex', gap: 8 }}>
        {[['12', '?n=12'], ['30', '?n=30'], ['close', '?close=1'], ['body: glb', '?body=glb'], ['body: coded', '?body=coded'], ['walk', '?mode=walk&n=12'], ['run', '?mode=run&n=12'], ['idle', '?mode=idle&n=12']].map(([l, h]) => (
          <a key={l} href={h} style={{ color: '#fff', background: '#0008', padding: '4px 10px', borderRadius: 10, textDecoration: 'none' }}>{l}</a>
        ))}
      </div>
    </div>
  );
}
