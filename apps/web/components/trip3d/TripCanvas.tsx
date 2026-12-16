'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { BL_ABSORB, BL_BACK, BL_OUT, step, type TripInput, type TripState } from '@/lib/trip3d/engine';
import { CameraFollow } from '@/lib/trip3d/follow';
import type { TripSkin } from '@/lib/trip3d/skins';

/**
 * The trip's 3D view (client 2026-12-16; design/spec/trip-engine.md). Loaded only on the trip route (dynamic import)
 * and fully disposed when you leave. Everything is a painted picture in a real 3D space: unlit MeshBasicMaterial,
 * sRGB textures, no tone mapping (`flat`), output encoded once — the paintings' own colours, never darker.
 * One loop: this canvas's useFrame steps the shared engine and then draws.
 */

export type TripView = {
  /** screen-space pick: the item under a tap, if any */
  pick: (clientX: number, clientY: number) => number | null;
  /** where your figure is on screen (for steering toward the finger) */
  anchor: () => { x: number; y: number };
  fps: () => number;
};

type Tex = Record<string, THREE.Texture | undefined>;

/** load pictures without suspending; a missing one (art still painting) just isn't drawn */
function useTextures(urls: string[], aniso: number): Tex {
  const [tex, setTex] = useState<Tex>({});
  const key = urls.join('|');
  useEffect(() => {
    let live = true;
    const loader = new THREE.TextureLoader();
    const got: Tex = {};
    for (const u of urls)
      loader.load(
        u,
        (t) => {
          t.colorSpace = THREE.SRGBColorSpace;
          t.anisotropy = aniso;
          got[u] = t;
          if (live) setTex((p) => ({ ...p, [u]: t }));
          else t.dispose();
        },
        undefined,
        () => undefined,
      );
    return () => {
      live = false;
      for (const t of Object.values(got)) t?.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, aniso]);
  return tex;
}

/** a soft painted dab (for the ink trail, motes and Bluena's swirl) — one small canvas, made once */
function makeDab(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const r = (s: number) => () => (s = (s * 16807) % 2147483647) / 2147483647;
  const rnd = r(11);
  for (let i = 0; i < 26; i++) {
    const a = rnd() * Math.PI * 2;
    const d = rnd() * 14;
    const x = 32 + Math.cos(a) * d;
    const y = 32 + Math.sin(a) * d;
    const rr = 8 + rnd() * 10;
    const gr = g.createRadialGradient(x, y, 0, x, y, rr);
    gr.addColorStop(0, 'rgba(255,255,255,0.55)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, rr, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const wrapZ = (base: number, s: number, span: number, behind: number) => {
  const rel = (((base - s) % span) + span) % span;
  return -(s + rel - behind);
};

/** a painted flat facing the camera (we always travel along −z, so facing +z is enough) */
function Flat({ map, w, h, pos, opacity = 1, depthWrite = true, renderOrder = 0, fogged = true }: { map?: THREE.Texture; w: number; h: number; pos: [number, number, number]; opacity?: number; depthWrite?: boolean; renderOrder?: number; fogged?: boolean }) {
  if (!map) return null;
  return (
    <mesh position={pos} renderOrder={renderOrder}>
      <planeGeometry args={[w, h]} />
      <meshBasicMaterial map={map} transparent alphaTest={0.04} opacity={opacity} depthWrite={depthWrite} fog={fogged} />
    </mesh>
  );
}

function World({ skin, st, inp, works, robe, onView }: { skin: TripSkin; st: TripState; inp: { current: TripInput }; works: string[]; robe: string; onView: (v: TripView) => void }) {
  const { camera, gl, size, raycaster, scene } = useThree();
  const aniso = Math.min(8, gl.capabilities.getMaxAnisotropy());
  const art = skin.art;
  const cards = art.cards ?? [];
  const urls = useMemo(
    () => [art.backdrop, ...(art.bands ?? []), ...cards.map((c) => c.src), ...(art.clouds ?? []), ...(art.carriers ?? []), art.wings?.atlas, art.frame, `/look/p7/back/kh/${robe}.webp`, '/ui/bluena/orb-closed.webp', '/ui/bluena/orb-open.webp', ...works].filter(Boolean) as string[],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [skin, robe, works.join('|')],
  );
  const tex = useTextures(urls, aniso);
  const dab = useMemo(() => makeDab(), []);
  useEffect(() => () => dab.dispose(), [dab]);

  // fog in the painting's own haze colour, so far things melt into the sky instead of popping in
  useEffect(() => {
    scene.fog = new THREE.Fog(skin.fog, 26, 70);
    scene.background = new THREE.Color(skin.sky);
    return () => {
      scene.fog = null;
      scene.background = null;
    };
  }, [scene, skin]);

  // wings: two halves cut from the minis' painted atlas (uv crop per texture copy)
  const wings = useMemo(() => {
    const at = art.wings && tex[art.wings.atlas];
    if (!at || !art.wings) return null;
    const crop = (r: [number, number, number, number]) => {
      const t = at.clone();
      const W = at.image.width as number;
      const H = at.image.height as number;
      t.repeat.set(r[2] / W, r[3] / H);
      t.offset.set(r[0] / W, 1 - (r[1] + r[3]) / H);
      t.needsUpdate = true;
      return { t, aspect: r[2] / r[3] };
    };
    return { l: crop(art.wings.left), r: crop(art.wings.right) };
  }, [tex, art.wings]);
  useEffect(() => () => (wings ? (wings.l.t.dispose(), wings.r.t.dispose()) : undefined), [wings]);

  const me = useRef<THREE.Group>(null);
  const wingL = useRef<THREE.Group>(null);
  const wingR = useRef<THREE.Group>(null);
  const bl = useRef<THREE.Group>(null);
  const blOpen = useRef<THREE.Mesh>(null);
  const blClosed = useRef<THREE.Mesh>(null);
  const swirl = useRef<THREE.InstancedMesh>(null);
  const trail = useRef<THREE.InstancedMesh>(null);
  const motes = useRef<THREE.InstancedMesh>(null);
  const itemRefs = useRef<(THREE.Group | null)[]>([]);
  const cardRefs = useRef<(THREE.Group | null)[][]>([]);
  const cloudRefs = useRef<(THREE.Mesh | null)[]>([]);
  const bandRefs = useRef<(THREE.Mesh | null)[]>([]);
  const back = useRef<THREE.Mesh>(null);
  const follow = useMemo(() => new CameraFollow({ offset: [0, 1.25, 6.2], lookAhead: [0, 0.9, -10], posRate: 4.5, lookRate: 6, sideFollow: 0.7, vertFollow: 0.75 }), []);
  const blPos = useMemo(() => new THREE.Vector3(1.1, 3.9, -0.6), []);
  const trailPts = useMemo(() => Array.from({ length: 28 }, () => ({ p: new THREE.Vector3(), age: 9 })), []);
  const trailHead = useRef(0);
  const trailAcc = useRef(0);
  const fpsRef = useRef({ n: 0, t: 0, v: 0 });
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), s: new THREE.Vector3(), p: new THREE.Vector3(), c: new THREE.Color(), v: new THREE.Vector3() }), []);
  const robeColour = useMemo(() => new THREE.Color(ROBE_HEX[robe] ?? '#c0453a'), [robe]);

  // seeded decor layout: per card kind, N copies spread along a span, recycled as you fly
  const layout = useMemo(() => {
    let s0 = 4;
    const r = () => (s0 = (s0 * 16807) % 2147483647) / 2147483647;
    return cards.map((c) => {
      const n = Math.ceil(90 / c.gap);
      return Array.from({ length: n }, (_, i) => {
        const side = c.side === 'both' ? (i % 2 ? 1 : -1) : r() < 0.5 ? -1 : 1;
        const x = side * (c.spread[0] + r() * (c.spread[1] - c.spread[0]));
        const y = c.side === 'high' ? 6 + r() * 5 : -0.6 + r() * 0.8;
        return { base: i * c.gap + r() * c.gap * 0.6, x, y, scale: 0.85 + r() * 0.35 };
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skin]);

  useEffect(() => {
    onView({
      pick: (cx, cy) => {
        const rect = gl.domElement.getBoundingClientRect();
        const ndc = new THREE.Vector2(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
        // generous: nearest item whose projected centre is within ~11% of the screen
        let best: number | null = null;
        let bd = 0.22;
        st.items.forEach((it, i) => {
          const g = itemRefs.current[i];
          if (!g || !g.visible || it.taken) return;
          const p = tmp.v.copy(g.position).project(camera);
          if (p.z > 1) return;
          const d = Math.hypot((p.x - ndc.x) * (rect.width / rect.height), p.y - ndc.y);
          if (d < bd) (bd = d), (best = it.id);
        });
        void raycaster;
        return best;
      },
      anchor: () => {
        const rect = gl.domElement.getBoundingClientRect();
        const p = tmp.p.set(st.x, st.y + 0.5, -st.s).project(camera);
        return { x: rect.left + ((p.x + 1) / 2) * rect.width, y: rect.top + ((1 - p.y) / 2) * rect.height };
      },
      fps: () => fpsRef.current.v,
    });
  }, [onView, gl, camera, raycaster, st, tmp]);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const f = fpsRef.current;
    f.n++;
    f.t += rawDt;
    if (f.t > 0.5) (f.v = Math.round(f.n / f.t)), (f.n = 0), (f.t = 0);
    step(st, inp.current, dt, skin.motion);
    const t = st.t;
    const z = -st.s;
    const moving = st.speed / skin.motion.speed;

    // you: back view of your hood, wings flapping (fast while flying, slow glide-flutter while hovering)
    if (me.current) {
      const bob = Math.sin(t * 2.1) * 0.12 + Math.sin(t * 5.3) * 0.03;
      me.current.position.set(st.x, st.y + bob, z);
      me.current.rotation.z = -st.vx * 0.05;
      me.current.rotation.x = st.vy * 0.03;
    }
    const flapHz = 1.2 + moving * 2.2;
    const ph = t * flapHz * Math.PI * 2;
    const open = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(ph));
    if (wingL.current) wingL.current.rotation.y = -(1 - open) * 1.15;
    if (wingR.current) wingR.current.rotation.y = (1 - open) * 1.15;

    // the camera: calm, behind and a little above, looking forward into the screen
    follow.update(camera, tmp.v.set(st.x, st.y, z), dt);

    // the far painting rides with the camera (no parallax: it is "infinitely far")
    if (back.current) back.current.position.set(camera.position.x * 0.92, camera.position.y * 0.6 + 7, camera.position.z - 64);
    bandRefs.current.forEach((m, i) => {
      if (!m) return;
      const span = 54;
      const zz = wrapZ(i * 27 + 18, st.s, span, -10);
      m.position.set(camera.position.x * 0.3, -2.4 - (i % 2) * 0.8, zz);
    });

    layout.forEach((arr, k) =>
      arr.forEach((d, i) => {
        const g = cardRefs.current[k]?.[i];
        if (!g) return;
        g.position.set(d.x, d.y + Math.sin(t * 0.4 + i) * (cards[k].side === 'high' ? 0.25 : 0), wrapZ(d.base, st.s, arr.length * cards[k].gap, 4));
      }),
    );
    cloudRefs.current.forEach((m, i) => {
      if (!m) return;
      m.position.set(((i * 37) % 40) - 20, 11 + (i % 3) * 2.2, wrapZ(i * 19, st.s * 0.6, 76, -20));
    });

    // the butterflies carrying works: a lazy figure-eight around their spot, wings by squash
    st.items.forEach((it, i) => {
      const g = itemRefs.current[i];
      if (!g) return;
      const d = -it.z - st.s;
      const target = st.bl.target === it.id;
      const vis = d > -4 && d < 62 && (!it.taken || (target && st.bl.phase === 'absorb'));
      g.visible = vis;
      if (!vis) return;
      const wx = Math.sin(t * 0.7 + it.phase) * 0.45;
      const wy = Math.sin(t * 1.4 + it.phase) * 0.25;
      g.position.set(it.x + wx, it.y + wy, it.z);
      const fl = Math.abs(Math.cos(t * 4.2 + it.phase));
      const bf = g.children[0] as THREE.Mesh | undefined;
      if (bf) bf.scale.set(0.35 + 0.65 * fl, 1, 1);
      // absorbing: the work card shrinks into Bluena
      if (target && st.bl.phase === 'absorb') {
        const k = st.bl.t / BL_ABSORB;
        g.scale.setScalar(Math.max(0.02, 1 - k * 1.1));
        g.position.lerp(tmp.p.set(blPos.x, blPos.y, blPos.z), Math.min(1, k * 1.2));
      } else g.scale.setScalar(1);
    });

    // Bluena: follows at your shoulder with a lag; on a tap it flies out, opens, draws the work in, comes back
    const rest = tmp.p.set(st.x + 1.0, st.y + 0.75 + Math.sin(t * 1.7) * 0.1, z + 0.2);
    const target = st.items.find((i) => i.id === st.bl.target);
    const b = st.bl;
    if (b.phase === 'idle' || !target) blPos.lerp(rest, 1 - Math.exp(-7 * dt));
    else {
      const tp = new THREE.Vector3(target.x, target.y + 0.15, target.z + 0.6);
      if (b.phase === 'out') blPos.lerpVectors(blPos, tp, Math.min(1, b.t / BL_OUT) ** 2 * 0.6 + 0.08);
      else if (b.phase === 'absorb') blPos.lerp(tp, 0.2);
      else blPos.lerp(rest, Math.min(1, 0.12 + (b.t / BL_BACK) * 0.5));
    }
    if (bl.current) {
      bl.current.position.copy(blPos);
      const pulse = b.phase === 'absorb' ? 1.15 + Math.sin((b.t / BL_ABSORB) * Math.PI) * 0.25 : 1;
      bl.current.scale.setScalar(pulse);
      bl.current.rotation.z = Math.sin(t * 1.3) * 0.08;
    }
    const isOpen = b.phase === 'out' || b.phase === 'absorb';
    if (blOpen.current) blOpen.current.visible = isOpen;
    if (blClosed.current) blClosed.current.visible = !isOpen;

    // ink swirl while absorbing: painted dabs spiralling into the orb (normal blending, no glow)
    if (swirl.current) {
      const n = swirl.current.count;
      const k = b.phase === 'absorb' ? b.t / BL_ABSORB : -1;
      for (let i = 0; i < n; i++) {
        if (k < 0) tmp.s.setScalar(0.0001);
        else tmp.s.setScalar(0.22 * (1 - k * 0.6));
        const a = i * ((Math.PI * 2) / n) + k * 9;
        const rr = k < 0 ? 0 : (1 - k) * 1.3 + 0.12;
        tmp.p.set(blPos.x + Math.cos(a) * rr, blPos.y + Math.sin(a) * rr * 0.8, blPos.z + 0.05);
        tmp.m.compose(tmp.p, tmp.q.identity(), tmp.s);
        swirl.current.setMatrixAt(i, tmp.m);
        swirl.current.setColorAt(i, tmp.c.set(i % 2 ? '#f4d27a' : robeColour));
      }
      swirl.current.instanceMatrix.needsUpdate = true;
      if (swirl.current.instanceColor) swirl.current.instanceColor.needsUpdate = true;
    }

    // a light ink trail in your robe colour while you fly
    trailAcc.current += dt * (0.2 + moving * 2.4) * 20;
    while (trailAcc.current > 1) {
      trailAcc.current -= 1;
      const p = trailPts[trailHead.current++ % trailPts.length];
      p.p.set(st.x + (Math.random() - 0.5) * 0.5, st.y + 0.2 + (Math.random() - 0.5) * 0.3, z + 0.5);
      p.age = 0;
    }
    if (trail.current) {
      trailPts.forEach((p, i) => {
        p.age += dt;
        const k = p.age / 1.1;
        tmp.s.setScalar(k >= 1 ? 0.0001 : 0.32 * (1 - k));
        tmp.m.compose(p.p, tmp.q.identity(), tmp.s);
        trail.current!.setMatrixAt(i, tmp.m);
      });
      trail.current.instanceMatrix.needsUpdate = true;
    }
    // floating motes in the forest light
    if (motes.current) {
      const n = motes.current.count;
      for (let i = 0; i < n; i++) {
        const zz = wrapZ(i * 2.7, st.s, n * 2.7, 4);
        tmp.p.set(Math.sin(i * 12.9) * 9, 1 + ((i * 3.7) % 9) + Math.sin(t * 0.8 + i) * 0.3, zz);
        tmp.s.setScalar(0.09 + (i % 3) * 0.04);
        tmp.m.compose(tmp.p, tmp.q.identity(), tmp.s);
        motes.current.setMatrixAt(i, tmp.m);
      }
      motes.current.instanceMatrix.needsUpdate = true;
    }
    void size;
    void state;
  });

  const backTex = art.backdrop ? tex[art.backdrop] : undefined;
  const hood = tex[`/look/p7/back/kh/${robe}.webp`];
  const frame = art.frame ? tex[art.frame] : undefined;
  return (
    <>
      {backTex ? (
        <mesh ref={back} renderOrder={-10}>
          <planeGeometry args={[150, 150 * (864 / 1536)]} />
          <meshBasicMaterial map={backTex} fog={false} depthWrite={false} />
        </mesh>
      ) : null}
      {(art.bands ?? []).flatMap((u, k) => [0, 1].map((j) => <mesh key={`${u}${j}`} ref={(m) => void (bandRefs.current[k * 2 + j] = m)}><planeGeometry args={[60, 60 * (864 / 1536)]} /><meshBasicMaterial map={tex[u]} transparent alphaTest={0.05} visible={!!tex[u]} /></mesh>))}
      {(art.clouds ?? []).flatMap((u, k) => [0, 1].map((j) => <mesh key={`${u}${j}`} ref={(m) => void (cloudRefs.current[k * 2 + j] = m)}><planeGeometry args={[9, 4.5]} /><meshBasicMaterial map={tex[u]} transparent opacity={0.85} depthWrite={false} visible={!!tex[u]} /></mesh>))}
      {cards.map((c, k) =>
        layout[k].map((d, i) => (
          <group key={`${k}-${i}`} ref={(g) => void ((cardRefs.current[k] ??= [])[i] = g)} scale={d.scale}>
            <Flat map={tex[c.src]} w={c.h * c.aspect} h={c.h} pos={[0, c.side === 'high' ? 0 : c.h / 2, 0]} />
          </group>
        )),
      )}
      {st.items.map((it, i) => {
        const car = (art.carriers ?? [])[it.id % Math.max(1, (art.carriers ?? []).length)];
        const w = works[it.work % works.length];
        return (
          <group key={it.id} ref={(g) => void (itemRefs.current[i] = g)} visible={false}>
            <Flat map={tex[car]} w={1.5} h={1.5} pos={[0, 0.55, 0]} />
            <Flat map={frame} w={1.25} h={1.25} pos={[0, -0.45, 0.01]} />
            <Flat map={tex[w]} w={0.86} h={0.86} pos={[0, -0.45, 0.02]} />
          </group>
        );
      })}
      <group ref={me}>
        {hood ? <Flat map={hood} w={1.25} h={1.25} pos={[0, 0.25, 0.05]} renderOrder={2} fogged={false} /> : null}
        {wings ? (
          <>
            <group ref={wingL} position={[-0.06, 0.45, 0.1]}>
              <Flat map={wings.l.t} w={1.05 * wings.l.aspect * 1.7} h={1.05 * 1.7} pos={[-(1.05 * wings.l.aspect * 1.7) / 2, 0, 0]} renderOrder={3} fogged={false} />
            </group>
            <group ref={wingR} position={[0.06, 0.45, 0.1]}>
              <Flat map={wings.r.t} w={1.05 * wings.r.aspect * 1.7} h={1.05 * 1.7} pos={[(1.05 * wings.r.aspect * 1.7) / 2, 0, 0]} renderOrder={3} fogged={false} />
            </group>
          </>
        ) : null}
      </group>
      <group ref={bl}>
        <mesh ref={blClosed} renderOrder={4}>
          <planeGeometry args={[0.62, 0.62]} />
          <meshBasicMaterial map={tex['/ui/bluena/orb-closed.webp']} transparent alphaTest={0.05} fog={false} visible={!!tex['/ui/bluena/orb-closed.webp']} />
        </mesh>
        <mesh ref={blOpen} renderOrder={4} visible={false}>
          <planeGeometry args={[0.75, 0.75]} />
          <meshBasicMaterial map={tex['/ui/bluena/orb-open.webp']} transparent alphaTest={0.05} fog={false} />
        </mesh>
      </group>
      <instancedMesh ref={swirl} args={[undefined, undefined, 14]} renderOrder={5} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={dab} transparent depthWrite={false} fog={false} />
      </instancedMesh>
      <instancedMesh ref={trail} args={[undefined, undefined, 28]} renderOrder={1} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={dab} color={robeColour} transparent depthWrite={false} opacity={0.7} />
      </instancedMesh>
      <instancedMesh ref={motes} args={[undefined, undefined, 40]} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={dab} color="#fff3c4" transparent depthWrite={false} opacity={0.75} />
      </instancedMesh>
    </>
  );
}

const ROBE_HEX: Record<string, string> = { crimson: '#c0453a', teal: '#2f8c8a', cobalt: '#3a5fb0', violet: '#7a54b0', emerald: '#3f8f5a', amber: '#d08a2c', rose: '#d0708c', silver: '#9aa3ad', auto: '#c0453a' };

/** pause the whole canvas while the tab is hidden */
function PauseWhenHidden() {
  const { setFrameloop } = useThree();
  useEffect(() => {
    const on = () => setFrameloop(document.hidden ? 'never' : 'always');
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, [setFrameloop]);
  return null;
}

export const TripCanvas = memo(function TripCanvas({ skin, st, inp, works, robe, quality, onView }: { skin: TripSkin; st: TripState; inp: { current: TripInput }; works: string[]; robe: string; quality: 'hi' | 'lo'; onView: (v: TripView) => void }) {
  const dpr: [number, number] = quality === 'hi' ? [1, 2] : [0.75, 1];
  return (
    <Canvas flat dpr={dpr} gl={{ antialias: quality === 'hi', alpha: false, powerPreference: 'high-performance' }} camera={{ fov: 55, near: 0.1, far: 220 }} style={{ position: 'absolute', inset: 0, touchAction: 'none' }}>
      <PauseWhenHidden />
      <World skin={skin} st={st} inp={inp} works={works} robe={robe} onView={onView} />
    </Canvas>
  );
});
