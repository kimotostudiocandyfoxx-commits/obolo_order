'use client';

import type { GoodsKind } from '@obolo/shared';
import { OrbitControls, useTexture } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';

/**
 * The shop's showcase: the work you took from the shelf, in 3D. Drag to turn it, pinch (or the wheel) to come closer; it
 * arrives with a small spin. Its own small canvas, mounted only while you hold a work (the town's canvas is paused then).
 *
 * The goods here are placeholders built in code from the work's art (mug, T-shirt, tote, badge, sticker, acrylic stand).
 * The shared 3D goods viewer and templates (apps/web/lib/goods3d, components/goods3d) are being built separately: when
 * they land, `Goods` below is the one place to swap for them. Painted look: the art unlit at its own colours, the body in
 * three soft toon steps, an ink outline; sRGB textures, no tone mapping.
 */
const INK = '#3b2140';

function toonRamp() {
  const d = new Uint8Array([128, 196, 255]);
  const t = new THREE.DataTexture(d, 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}

/** the art centred on a white (or clear) card, as a texture: the decal for each kind */
function useArt(src: string, bg: string | null, aspect = 1) {
  const img = useTexture(src);
  const tex = useMemo(() => {
    const H = 512;
    const W = Math.round(H * aspect);
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d')!;
    if (bg) {
      g.fillStyle = bg;
      g.fillRect(0, 0, W, H);
    }
    const im = img.image as HTMLImageElement;
    const s = Math.min((W * 0.84) / im.width, (H * 0.84) / im.height);
    g.drawImage(im, (W - im.width * s) / 2, (H - im.height * s) / 2, im.width * s, im.height * s);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [img, bg, aspect]);
  useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}

/** the ink line round a body: its back faces pushed out along the normals, in ink */
function Ink({ geo, thick }: { geo: THREE.BufferGeometry; thick: number }) {
  const m = useMemo(() => {
    const mat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normalize(normal) * ${thick.toFixed(4)};`);
    };
    mat.customProgramCacheKey = () => `ink${thick}`;
    return mat;
  }, [thick]);
  useEffect(() => () => m.dispose(), [m]);
  return <mesh geometry={geo} material={m} />;
}

function Body({ geo, color, ramp, thick = 0.018 }: { geo: THREE.BufferGeometry; color: string; ramp: THREE.Texture; thick?: number }) {
  return (
    <>
      <mesh geometry={geo}>
        <meshToonMaterial color={color} gradientMap={ramp} />
      </mesh>
      <Ink geo={geo} thick={thick} />
    </>
  );
}

function Mug({ art, ramp }: { art: string; ramp: THREE.Texture }) {
  const tex = useArt(art, '#fbfaf5', 2.4);
  const geo = useMemo(() => {
    const pts = [new THREE.Vector2(0, -0.6), new THREE.Vector2(0.5, -0.6), new THREE.Vector2(0.52, -0.55), new THREE.Vector2(0.52, 0.6), new THREE.Vector2(0.47, 0.6), new THREE.Vector2(0.47, -0.5), new THREE.Vector2(0, -0.5)];
    return new THREE.LatheGeometry(pts, 48);
  }, []);
  const handle = useMemo(() => new THREE.TorusGeometry(0.26, 0.06, 12, 32, Math.PI * 1.25), []);
  const wrap = useMemo(() => new THREE.CylinderGeometry(0.525, 0.525, 0.9, 48, 1, true, -Math.PI * 0.55, Math.PI * 1.1), []);
  useEffect(() => () => (geo.dispose(), handle.dispose(), wrap.dispose()), [geo, handle, wrap]);
  return (
    <group>
      <Body geo={geo} color="#efe8dc" ramp={ramp} />
      <mesh geometry={wrap}>
        <meshBasicMaterial map={tex} transparent side={THREE.FrontSide} />
      </mesh>
      <group position={[-0.52, 0.02, 0]} rotation={[0, 0, Math.PI * 0.62]}>
        <Body geo={handle} color="#efe8dc" ramp={ramp} thick={0.012} />
      </group>
    </group>
  );
}

function Tee({ art, ramp }: { art: string; ramp: THREE.Texture }) {
  const tex = useArt(art, null);
  const geo = useMemo(() => {
    const s = new THREE.Shape();
    const P: [number, number][] = [[31, 8], [42, 4], [50, 10], [58, 4], [69, 8], [95, 25], [83, 41], [74, 35], [74, 97], [26, 97], [26, 35], [17, 41], [5, 25]];
    P.forEach(([x, y], i) => (i ? s.lineTo((x - 50) / 50, (50 - y) / 50) : s.moveTo((x - 50) / 50, (50 - y) / 50)));
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 3 });
    g.translate(0, 0, -0.05);
    return g;
  }, []);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <group scale={0.95}>
      <Body geo={geo} color="#fbfbf8" ramp={ramp} />
      <mesh position={[0, 0.02, 0.095]}>
        <planeGeometry args={[0.62, 0.62]} />
        <meshBasicMaterial map={tex} transparent />
      </mesh>
    </group>
  );
}

function Tote({ art, ramp }: { art: string; ramp: THREE.Texture }) {
  const tex = useArt(art, null);
  const bag = useMemo(() => new THREE.BoxGeometry(1.1, 1.2, 0.16, 2, 2, 1), []);
  const strap = useMemo(() => new THREE.TorusGeometry(0.24, 0.035, 8, 24, Math.PI), []);
  useEffect(() => () => (bag.dispose(), strap.dispose()), [bag, strap]);
  return (
    <group position={[0, -0.18, 0]}>
      <Body geo={bag} color="#efe4cf" ramp={ramp} />
      {[-0.02, 0.02].map((z) => (
        <group key={z} position={[0, 0.6, z * 3]}>
          <Body geo={strap} color="#e3d3b6" ramp={ramp} thick={0.01} />
        </group>
      ))}
      <mesh position={[0, -0.02, 0.085]}>
        <planeGeometry args={[0.86, 0.86]} />
        <meshBasicMaterial map={tex} transparent />
      </mesh>
    </group>
  );
}

function Badge({ art, ramp }: { art: string; ramp: THREE.Texture }) {
  const tex = useArt(art, '#fbfaf5');
  const body = useMemo(() => new THREE.CylinderGeometry(0.62, 0.66, 0.14, 48), []);
  useEffect(() => () => body.dispose(), [body]);
  return (
    <group rotation-x={Math.PI / 2}>
      <Body geo={body} color="#e9e6e0" ramp={ramp} />
      <mesh position={[0, 0.071, 0]} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[0.6, 48]} />
        <meshBasicMaterial map={tex} />
      </mesh>
    </group>
  );
}

function Sticker({ art, ramp }: { art: string; ramp: THREE.Texture }) {
  const tex = useArt(art, null);
  const geo = useMemo(() => {
    const s = new THREE.Shape();
    const r = 0.18;
    const w = 0.62;
    s.moveTo(-w + r, -w);
    s.lineTo(w - r, -w);
    s.quadraticCurveTo(w, -w, w, -w + r);
    s.lineTo(w, w - r);
    s.quadraticCurveTo(w, w, w - r, w);
    s.lineTo(-w + r, w);
    s.quadraticCurveTo(-w, w, -w, w - r);
    s.lineTo(-w, -w + r);
    s.quadraticCurveTo(-w, -w, -w + r, -w);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false });
    g.translate(0, 0, -0.01);
    return g;
  }, []);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <group rotation-z={-0.08}>
      <Body geo={geo} color="#ffffff" ramp={ramp} thick={0.012} />
      <mesh position={[0, 0, 0.012]}>
        <planeGeometry args={[1.12, 1.12]} />
        <meshBasicMaterial map={tex} transparent />
      </mesh>
    </group>
  );
}

function Acrylic({ art, ramp }: { art: string; ramp: THREE.Texture }) {
  const tex = useArt(art, null, 0.75);
  const panel = useMemo(() => new THREE.BoxGeometry(0.95, 1.3, 0.05), []);
  const base = useMemo(() => new THREE.BoxGeometry(0.8, 0.08, 0.45), []);
  useEffect(() => () => (panel.dispose(), base.dispose()), [panel, base]);
  return (
    <group position={[0, 0.05, 0]}>
      <mesh geometry={panel}>
        <meshBasicMaterial color="#eaf6ff" transparent opacity={0.28} depthWrite={false} />
      </mesh>
      <lineSegments>
        <edgesGeometry args={[panel]} />
        <lineBasicMaterial color={INK} transparent opacity={0.7} />
      </lineSegments>
      <mesh position={[0, 0, 0.001]}>
        <planeGeometry args={[0.9, 1.2]} />
        <meshBasicMaterial map={tex} transparent alphaTest={0.05} side={THREE.DoubleSide} />
      </mesh>
      <group position={[0, -0.69, 0]}>
        <Body geo={base} color="#dfeef7" ramp={ramp} thick={0.01} />
      </group>
    </group>
  );
}

/** the one swap point for the shared goods3d viewer/templates */
function Goods({ kind, art }: { kind: GoodsKind; art: string }) {
  const ramp = useMemo(toonRamp, []);
  useEffect(() => () => ramp.dispose(), [ramp]);
  switch (kind) {
    case 'マグカップ':
      return <Mug art={art} ramp={ramp} />;
    case 'Tシャツ':
      return <Tee art={art} ramp={ramp} />;
    case 'トート':
      return <Tote art={art} ramp={ramp} />;
    case '缶バッジ':
      return <Badge art={art} ramp={ramp} />;
    case 'ステッカー':
      return <Sticker art={art} ramp={ramp} />;
    default:
      return <Acrylic art={art} ramp={ramp} />;
  }
}

/** arrival: one and a quarter turns easing out, a little pop; then a slow idle turn until you touch it */
function Spin({ children, touched }: { children: React.ReactNode; touched: React.RefObject<boolean> }) {
  const g = useRef<THREE.Group>(null);
  const t = useRef(0);
  useFrame((_, dt) => {
    const m = g.current;
    if (!m) return;
    t.current += Math.min(dt, 0.05);
    const k = Math.min(1, t.current / 0.95);
    const e = 1 - Math.pow(1 - k, 3);
    const idle = touched.current ? 0 : Math.max(0, t.current - 0.95) * 0.35;
    m.rotation.y = -Math.PI * 2.5 * (1 - e) + idle + 0.35;
    const s = k < 1 ? 0.6 + 0.4 * e + Math.sin(k * Math.PI) * 0.1 : 1;
    m.scale.setScalar(s);
    m.position.y = Math.sin(t.current * 1.6) * 0.03;
  });
  return <group ref={g}>{children}</group>;
}

export default function Showcase({ kind, art, size }: { kind: GoodsKind; art: string; size: number }) {
  const touched = useRef(false);
  const [dpr] = useState(() => Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1));
  return (
    <div style={{ width: size, height: size, touchAction: 'none' }} data-testid="utown-showcase" data-kind={kind}>
      <Canvas flat dpr={dpr} resize={{ offsetSize: true }} gl={{ antialias: true, alpha: true }} camera={{ fov: 32, position: [0, 0.3, 4.9] }} onPointerDown={() => (touched.current = true)}>
        <ambientLight intensity={1.6} />
        <directionalLight position={[-2, 3, 2.5]} intensity={1.8} />
        <Suspense fallback={null}>
          <Spin touched={touched}>
            <Goods kind={kind} art={art} />
          </Spin>
        </Suspense>
        <OrbitControls enablePan={false} enableDamping dampingFactor={0.12} minDistance={2.4} maxDistance={6.5} minPolarAngle={0.35} maxPolarAngle={Math.PI - 0.6} rotateSpeed={0.8} />
      </Canvas>
    </div>
  );
}
