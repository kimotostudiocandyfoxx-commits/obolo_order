'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { BRUSH_FACE } from '@/lib/brushui/tokens';
import { ago, type Work } from '@/lib/trip3d/works';

/**
 * The hollow-tree gallery (client 2026-12-17): inside the tree the ARTWORK ITSELF has wings (a framed picture with two small painted
 * wings, flapping gently) — not the member as a butterfly. The winged artworks hover in a rising spiral round you, like an exhibition,
 * with a painted tree-hollow behind, light shafts (painted, no glow), lanterns and drifting leaves. Drag to turn the spiral; tap one and it
 * flies to the front, enlarges and shows its title and date (an ink swirl round it); tap again to send it back. At most 12 are drawn at a
 * time (the rest on further pages); thumbnails load per page; the whole scene exists only while you are inside.
 */
const PAGE = 12;
const BF = { fontFamily: BRUSH_FACE } as const;
const FRAME = '/planets/jupiter/show/frame.webp';
const ATLAS = '/rig/minis2/jupiter/atlas.webp';
const WL: [number, number, number, number] = [0, 0, 197, 359];
const WR: [number, number, number, number] = [201, 0, 197, 356];
const R_SPIRAL = 13;
const SWIRL = ['#2d3a8c', '#4a63b8', '#1d2358', '#6b86d0', '#c0453a', '#e0a040'];
const ease = (k: number) => k * k * (3 - 2 * k);

type Tex = Record<string, THREE.Texture | undefined>;
function useTextures(urls: string[]): Tex {
  const [tex, setTex] = useState<Tex>({});
  const key = urls.join('|');
  useEffect(() => {
    let live = true;
    const loader = new THREE.TextureLoader();
    const got: THREE.Texture[] = [];
    for (const u of urls)
      loader.load(u, (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        got.push(t);
        if (live) setTex((p) => ({ ...p, [u]: t }));
        else t.dispose();
      }, undefined, () => undefined);
    return () => {
      live = false;
      got.forEach((t) => t.dispose());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return tex;
}

type Api = { hit: (cx: number, cy: number) => number | null };

function Exhibit({ items, rot, sel, selK, tex, api, bg }: { items: Work[]; rot: React.MutableRefObject<{ a: number; v: number }>; sel: React.MutableRefObject<number | null>; selK: React.MutableRefObject<number>; tex: Tex; api: React.MutableRefObject<Api | null>; bg: string }) {
  const { camera, gl, size } = useThree();
  const n = items.length;
  const groups = useRef<(THREE.Group | null)[]>([]);
  const wingsL = useRef<(THREE.Mesh | null)[]>([]);
  const wingsR = useRef<(THREE.Mesh | null)[]>([]);
  const artM = useRef<(THREE.Mesh | null)[]>([]);
  const swirl = useRef<THREE.InstancedMesh>(null);
  const shafts = useRef<THREE.InstancedMesh>(null);
  const leaves = useRef<THREE.InstancedMesh>(null);
  const bgMesh = useRef<THREE.Mesh>(null);
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), s: new THREE.Vector3(), p: new THREE.Vector3(), c: new THREE.Color(), e: new THREE.Euler(), v: new THREE.Vector3() }), []);
  const wingTex = useMemo(() => {
    const at = tex[ATLAS];
    if (!at) return null;
    const mk = (r: [number, number, number, number]) => {
      const t = at.clone();
      t.needsUpdate = true;
      t.repeat.set(r[2] / at.image.width, r[3] / at.image.height);
      t.offset.set(r[0] / at.image.width, 1 - (r[1] + r[3]) / at.image.height);
      return t;
    };
    return { l: mk(WL), r: mk(WR) };
  }, [tex]);
  const swirlGeo = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  const brush = tex['/brushui/trail-0.webp'];
  const leafTex = tex['/lab/trip-jupiter/home/leaves-gold-a.webp'];

  // where each artwork sits in the spiral (a rising ring round you); `a` is the turn of the whole arrangement
  const slot = (i: number, a: number, t: number, out: THREE.Vector3) => {
    const ang = (i - (n - 1) / 2) * 0.24 + a;
    const y = (n > 1 ? i / (n - 1) - 0.5 : 0) * 7.5 + Math.sin(t * 0.7 + i * 1.7) * 0.18;
    out.set(Math.sin(ang) * R_SPIRAL, y, -Math.cos(ang) * R_SPIRAL);
    return ang;
  };

  useEffect(() => {
    api.current = {
      hit: (cx, cy) => {
        const rect = gl.domElement.getBoundingClientRect();
        const nx = ((cx - rect.left) / rect.width) * 2 - 1;
        const ny = -((cy - rect.top) / rect.height) * 2 + 1;
        let best: number | null = null;
        let bd = 0.2;
        groups.current.forEach((g, i) => {
          if (!g || !g.visible) return;
          const p = tmp.v.copy(g.position).project(camera);
          if (p.z > 1) return;
          const sc = g.scale.x;
          const d = Math.hypot((p.x - nx) * (rect.width / rect.height), p.y - ny) / Math.max(0.6, sc);
          if (d < bd) (bd = d), (best = i);
        });
        return best;
      },
    };
    return () => { api.current = null; };
  }, [api, camera, gl, tmp]);

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    (window as unknown as { __galleryInfo?: unknown }).__galleryInfo = { calls: gl.info.render.calls, tris: gl.info.render.triangles };
    const r = rot.current;
    r.a += r.v * dt;
    r.v *= Math.exp(-2.2 * Math.min(dt, 0.1));
    // the camera drifts a little (parallax against the painted hollow)
    camera.position.set(Math.sin(t * 0.21) * 0.55, Math.sin(t * 0.17) * 0.3, 0);
    camera.lookAt(Math.sin(t * 0.13) * 0.4, 0.3, -R_SPIRAL);
    const s = sel.current;
    if (s != null) selK.current = Math.min(1, selK.current + dt / 0.6);
    else selK.current = Math.max(0, selK.current - dt / 0.5);
    const k = ease(selK.current);
    for (let i = 0; i < n; i++) {
      const g = groups.current[i];
      if (!g) continue;
      const ang = slot(i, r.a, t, tmp.p);
      const front = s === i;
      if (front) {
        // flies to the front and enlarges
        g.position.set(tmp.p.x * (1 - k), tmp.p.y * (1 - k) - 0.15 * k, tmp.p.z * (1 - k) + -8 * k);
        g.rotation.set(0, -ang * (1 - k), Math.sin(t * 0.8) * 0.02);
        g.scale.setScalar(0.85 + k * 0.55);
      } else {
        g.position.copy(tmp.p);
        g.rotation.set(0, -ang, Math.sin(t * 0.8 + i) * 0.04);
        g.scale.setScalar(0.85);
      }
      g.visible = Math.cos(ang) > -0.1 || front;
      // wings flap gently (faster while it flies)
      const fl = 0.5 + 0.5 * Math.sin(t * (front && k < 1 ? 9 : 2.4) + i * 1.3);
      const w = wingsL.current[i];
      const w2 = wingsR.current[i];
      const base = 0.35 + 0.65 * fl;
      if (w) w.scale.x = base * 1.3;
      if (w2) w2.scale.x = base * 1.3;
      const am = artM.current[i];
      const tx = tex[items[i].src];
      if (am && tx) {
        const mat = am.material as THREE.MeshBasicMaterial;
        if (mat.map !== tx) (mat.map = tx), (mat.needsUpdate = true);
        mat.visible = true;
      }
    }
    // ink swirl round the artwork while it flies out / back
    if (swirl.current) {
      const cnt = swirl.current.count;
      const sk = s != null ? Math.sin(Math.PI * Math.min(1, selK.current)) : Math.sin(Math.PI * Math.min(1, selK.current));
      for (let i = 0; i < cnt; i++) {
        const ang = (i / cnt) * Math.PI * 2 + t * 3.2 * (1 + (i % 3) * 0.3);
        const rr = (1.8 + (i % 4) * 0.5) * (0.5 + selK.current);
        tmp.p.set(Math.cos(ang) * rr * 1.5, Math.sin(ang) * rr * 1.4 - 0.15, -7.8 - 0.2 * (i % 3));
        tmp.q.setFromEuler(tmp.e.set(0, 0, ang + Math.PI / 2));
        const sc = Math.max(0.0001, sk) * (0.9 + (i % 3) * 0.3);
        tmp.s.set(sc * 3, sc * 0.6, 1);
        tmp.m.compose(tmp.p, tmp.q, tmp.s);
        swirl.current.setMatrixAt(i, tmp.m);
        swirl.current.setColorAt(i, tmp.c.set(SWIRL[i % SWIRL.length]));
      }
      swirl.current.instanceMatrix.needsUpdate = true;
      if (swirl.current.instanceColor) swirl.current.instanceColor.needsUpdate = true;
    }
    // painted light shafts slanting down the hollow (normal blending, no glow) and drifting leaves
    if (shafts.current) {
      for (let i = 0; i < 6; i++) {
        tmp.p.set(-14 + i * 5.6 + Math.sin(t * 0.18 + i) * 1.2, 4, -17 - (i % 2) * 3);
        tmp.q.setFromEuler(tmp.e.set(0, 0, 0.42 + Math.sin(i * 2.1) * 0.06));
        tmp.s.set(4.2, 34, 1);
        tmp.m.compose(tmp.p, tmp.q, tmp.s);
        shafts.current.setMatrixAt(i, tmp.m);
      }
      shafts.current.instanceMatrix.needsUpdate = true;
    }
    if (leaves.current) {
      for (let i = 0; i < 14; i++) {
        const ph = (t * (0.18 + (i % 4) * 0.05) + i * 0.37) % 1;
        tmp.p.set(Math.sin(i * 12.9) * 9 + Math.sin(t * 0.6 + i) * 0.8, 7 - ph * 14, -7 - ((i * 7) % 5));
        tmp.q.setFromEuler(tmp.e.set(0, 0, t * 0.7 + i));
        tmp.s.setScalar(0.9 + (i % 3) * 0.35);
        tmp.m.compose(tmp.p, tmp.q, tmp.s);
        leaves.current.setMatrixAt(i, tmp.m);
      }
      leaves.current.instanceMatrix.needsUpdate = true;
    }
    // the painted hollow behind, covering the view, shifting a little against the camera
    if (bgMesh.current) {
      const asp = size.width / size.height;
      const H = 2 * 40 * Math.tan((50 * Math.PI) / 360) * 1.2 * Math.max(1, asp / (2 / 3));
      bgMesh.current.scale.set(H * (2 / 3), H, 1);
      bgMesh.current.position.set(-camera.position.x * 1.6, -camera.position.y * 1.6, -40);
    }
  });

  const bgTex = tex[bg];
  return (
    <>
      <mesh ref={bgMesh} position={[0, 0, -40]} renderOrder={-10}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={bgTex} color={bgTex ? '#ffffff' : '#7a5a8a'} depthWrite={false} fog={false} />
      </mesh>
      {brush ? (
        <instancedMesh ref={shafts} args={[undefined, undefined, 6]} frustumCulled={false} renderOrder={-5}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial map={brush} color="#ffe9a8" transparent opacity={0.1} depthWrite={false} side={THREE.DoubleSide} />
        </instancedMesh>
      ) : null}
      {leafTex ? (
        <instancedMesh ref={leaves} args={[undefined, undefined, 14]} frustumCulled={false} renderOrder={-4}>
          <planeGeometry args={[1.4, 1.1]} />
          <meshBasicMaterial map={leafTex} transparent alphaTest={0.05} depthWrite={false} side={THREE.DoubleSide} />
        </instancedMesh>
      ) : null}
      {items.map((w, i) => (
        <group key={w.id} ref={(g) => void (groups.current[i] = g)}>
          {wingTex ? (
            <>
              <mesh ref={(m) => void (wingsL.current[i] = m)} position={[-1.95, 0.35, -0.05]} scale={[1.3, 3.2, 1]} renderOrder={2}>
                <planeGeometry args={[1, 1]} />
                <meshBasicMaterial map={wingTex.l} transparent alphaTest={0.04} side={THREE.DoubleSide} />
              </mesh>
              <mesh ref={(m) => void (wingsR.current[i] = m)} position={[1.95, 0.35, -0.05]} scale={[1.3, 3.2, 1]} renderOrder={2}>
                <planeGeometry args={[1, 1]} />
                <meshBasicMaterial map={wingTex.r} transparent alphaTest={0.04} side={THREE.DoubleSide} />
              </mesh>
            </>
          ) : null}
          <mesh renderOrder={3}>
            <planeGeometry args={[3.2, 3.2]} />
            <meshBasicMaterial map={tex[FRAME]} transparent alphaTest={0.04} visible={!!tex[FRAME]} />
          </mesh>
          <mesh ref={(m) => void (artM.current[i] = m)} position={[0, 0, 0.01]} renderOrder={3}>
            <planeGeometry args={[2.18, 2.18]} />
            <meshBasicMaterial transparent alphaTest={0.04} visible={false} />
          </mesh>
        </group>
      ))}
      {brush ? (
        <instancedMesh ref={swirl} args={[swirlGeo, undefined, 24]} frustumCulled={false} renderOrder={6}>
          <meshBasicMaterial map={brush} transparent depthWrite={false} depthTest={false} side={THREE.DoubleSide} />
        </instancedMesh>
      ) : null}
    </>
  );
}

export function TripGallery({ title, works, big, onExit, bg }: { title: string; works: Work[]; big: boolean; onExit: () => void; bg: string }) {
  const F = big ? 1.45 : 1;
  const pages = Math.max(1, Math.ceil(works.length / PAGE));
  const [page, setPage] = useState(0);
  const items = useMemo(() => works.slice(page * PAGE, page * PAGE + PAGE), [works, page]);
  const urls = useMemo(() => [FRAME, ATLAS, '/brushui/trail-0.webp', '/lab/trip-jupiter/home/leaves-gold-a.webp', bg, ...items.map((w) => w.src)], [items, bg]);
  const tex = useTextures(urls);
  const rot = useRef({ a: 0, v: 0 });
  const sel = useRef<number | null>(null);
  const selK = useRef(0);
  const [selShown, setSelShown] = useState<number | null>(null);
  const api = useRef<Api | null>(null);
  const drag = useRef<{ x: number; x0: number; y0: number; t0: number; moved: boolean; id: number } | null>(null);
  const [hint, setHint] = useState(true);
  useEffect(() => { (window as unknown as { __galleryHit?: (x: number, y: number) => number | null }).__galleryHit = (x, y) => api.current?.hit(x, y) ?? null; }, []);
  useEffect(() => { sel.current = null; setSelShown(null); selK.current = 0; rot.current = { a: 0, v: 0 }; }, [page]);
  useEffect(() => { const id = window.setTimeout(() => setHint(false), 6000); return () => window.clearTimeout(id); }, []);

  const down = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    drag.current = { x: e.clientX, x0: e.clientX, y0: e.clientY, t0: performance.now(), moved: false, id: e.pointerId };
    setHint(false);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || sel.current != null) return;
    const dx = e.clientX - d.x;
    d.x = e.clientX;
    if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 8) d.moved = true;
    rot.current.a += dx * 0.006;
    rot.current.v = dx * 0.006 * 40;
  };
  const up = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const tap = !d.moved && performance.now() - d.t0 < 450;
    if (!tap) return;
    if (sel.current != null) {
      sel.current = null;
      setSelShown(null);
      return;
    }
    const h = api.current?.hit(e.clientX, e.clientY);
    if (h != null) {
      sel.current = h;
      setSelShown(h);
    }
  };
  const w = selShown != null ? items[selShown] : null;
  return (
    <div className="absolute inset-0 z-30 select-none" style={{ background: '#2a1f3a', touchAction: 'none' }} data-testid="trip-gallery">
      <div className="absolute inset-0" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <Canvas flat dpr={[0.75, 1.5]} gl={{ antialias: false, alpha: false }} camera={{ fov: 50, near: 0.1, far: 80 }} style={{ position: 'absolute', inset: 0, touchAction: 'none' }}>
          <Exhibit items={items} rot={rot} sel={sel} selK={selK} tex={tex} api={api} bg={bg} />
        </Canvas>
      </div>
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between px-4" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 12px)' }}>
        <div className="text-[#fff4dc] drop-shadow-[0_1px_2px_rgba(40,20,60,0.7)]" style={{ ...BF, fontSize: 20 * F }}>{title}</div>
        <button type="button" onClick={onExit} onPointerDown={(e) => e.stopPropagation()} className="pointer-events-auto rounded-full border border-[#fff4dc66] bg-[#fff4dccc] px-4 py-1.5 text-[#3b2a12]" style={{ ...BF, fontSize: 15 * F }} data-testid="gallery-exit">そとへ</button>
      </div>
      {hint && !w ? <div className="pointer-events-none absolute inset-x-0 bottom-24 text-center text-[#fff4dc] drop-shadow-[0_1px_2px_rgba(40,20,60,0.8)]" style={{ ...BF, fontSize: 16 * F }}>ドラッグでまわる・とんでいる絵をタップ</div> : null}
      {pages > 1 && !w ? (
        <div className="absolute inset-x-0 bottom-6 flex items-center justify-center gap-3" onPointerDown={(e) => e.stopPropagation()}>
          <button type="button" disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))} className="rounded-full bg-[#fff4dccc] px-4 py-1.5 text-[#3b2a12] disabled:opacity-40" style={{ fontSize: 14 * F }}>まえ</button>
          <span className="text-[#fff4dc]" style={{ ...BF, fontSize: 14 * F }}>{page + 1} / {pages}</span>
          <button type="button" disabled={page >= pages - 1} onClick={() => setPage((p) => Math.min(pages - 1, p + 1))} className="rounded-full bg-[#fff4dccc] px-4 py-1.5 text-[#3b2a12] disabled:opacity-40" style={{ fontSize: 14 * F }}>つぎ</button>
        </div>
      ) : null}
      {w ? (
        <div className="absolute inset-x-0 bottom-0 flex justify-center px-3" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 14px)' }} onPointerDown={(e) => e.stopPropagation()}>
          <div className="w-full rounded-2xl bg-[#fff4dcee] p-3 text-center text-[#3b2a12]" style={{ maxWidth: 380 * Math.min(1.4, F) }}>
            <div style={{ ...BF, fontSize: 20 * F }}>{w.title}</div>
            <div className="opacity-70" style={{ fontSize: 13 * F }}>{ago(w.createdAt)}</div>
            <button type="button" onClick={() => { sel.current = null; setSelShown(null); }} className="mt-2 rounded-full border border-[#3b2a1266] px-5 py-1.5" style={{ fontSize: 14 * F }}>もどす</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
