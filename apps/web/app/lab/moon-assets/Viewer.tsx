'use client';

import { Component, Suspense, useLayoutEffect, useState, type ReactNode } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls, useGLTF } from '@react-three/drei';
import * as THREE from 'three';

/** 1 unit = 1 avatar height. Sofa A / sofa B about 3 long, ring about 4.4 wide (made by scripts/moonassets/process.mjs). */
const SOFA = '/lab/moon/sofa.glb';
const SOFA_B = '/lab/moon/sofa_b.glb';
const RING = '/lab/moon/cloudring.glb';

class Guard extends Component<{ children: ReactNode }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError() { return { bad: true }; }
  render() { return this.state.bad ? null : this.props.children; }
}

function Model({ url, wire, pos = [0, 0, 0] as [number, number, number] }: { url: string; wire: boolean; pos?: [number, number, number] }) {
  const { scene } = useGLTF(url);
  useLayoutEffect(() => {
    scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m && 'wireframe' in m) m.wireframe = wire;
    });
  }, [scene, wire]);
  return <primitive object={scene} position={pos} />;
}

/** scale dummies: the avatar (capsule, 1.0 tall) and the side stool with its box */
function Dummies({ avatar, stool }: { avatar: boolean; stool: boolean }) {
  return (
    <>
      {avatar && (
        <mesh position={[2.1, 0.5, 0.6]}>
          <capsuleGeometry args={[0.18, 0.64, 6, 12]} />
          <meshStandardMaterial color="#c9a7e8" roughness={1} />
        </mesh>
      )}
      {stool && (
        <group position={[-2.1, 0, 0.9]}>
          <mesh position={[0, 0.2, 0]}><cylinderGeometry args={[0.26, 0.26, 0.4, 20]} /><meshStandardMaterial color="#efe6d2" roughness={1} /></mesh>
          <mesh position={[0, 0.46, 0]}><boxGeometry args={[0.26, 0.12, 0.2]} /><meshStandardMaterial color="#b9d4ee" roughness={1} /></mesh>
        </group>
      )}
    </>
  );
}

type Which = 'A' | 'B' | 'both';

/** pull the camera back in the side-by-side mode */
function CameraRig({ both }: { both: boolean }) {
  const camera = useThree((s) => s.camera);
  useLayoutEffect(() => {
    if (both) camera.position.set(0, 4.2, 10.5); else camera.position.set(4.2, 2.6, 5.2);
    camera.lookAt(0, 0.7, 0);
  }, [both, camera]);
  return null;
}

export function MoonAssetsViewer() {
  const [which, setWhich] = useState<Which>('A');
  const [sofa, setSofa] = useState(true);
  const [ring, setRing] = useState(true);
  const [avatar, setAvatar] = useState(true);
  const [stool, setStool] = useState(true);
  const [wire, setWire] = useState(false);
  const [grid, setGrid] = useState(true);
  const [lift, setLift] = useState(true);
  const both = which === 'both';
  const places = which === 'A' ? [{ url: SOFA, x: 0 }] : which === 'B' ? [{ url: SOFA_B, x: 0 }] : [{ url: SOFA, x: -3.4 }, { url: SOFA_B, x: 3.4 }];
  const Btn = ({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) => (
    <button onClick={() => set(!on)} style={{ padding: '10px 14px', borderRadius: 10, border: '1px solid #b9b0c8', background: on ? '#6b5b95' : '#f4f0fa', color: on ? '#fff' : '#3a3150', fontSize: 15 }}>{label}</button>
  );
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#e4e1ea' }}>
      <Canvas camera={{ position: [4.2, 2.6, 5.2], fov: 40 }} dpr={[1, 2]}>
        <color attach="background" args={['#e4e1ea']} />
        <ambientLight intensity={1.5} />
        <directionalLight position={[3, 6, 4]} intensity={1.2} />
        <directionalLight position={[-4, 2, -3]} intensity={0.6} />
        {grid && <gridHelper args={[both ? 20 : 12, both ? 20 : 12, '#9a92ad', '#c3bdd0']} />}
        <Suspense fallback={null}>
          {places.map((p) => (
            <group key={p.url} position={[p.x, 0, 0]}>
              {sofa && <Guard><Model url={p.url} wire={wire} pos={[0, lift ? 0.35 : 0, 0]} /></Guard>}
              {ring && !both && <Guard><Model url={RING} wire={wire} /></Guard>}
              <Dummies avatar={avatar} stool={stool} />
            </group>
          ))}
        </Suspense>
        <CameraRig both={both} />
        <OrbitControls makeDefault target={[0, 0.7, 0]} />
      </Canvas>
      <div style={{ position: 'absolute', left: 12, top: 12, right: 12, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <Btn on={which === 'A'} set={() => setWhich('A')} label="ソファ A" />
        <Btn on={which === 'B'} set={() => setWhich('B')} label="ソファ B" />
        <Btn on={both} set={() => setWhich('both')} label="A / B 並べる (左 A・右 B)" />
        <Btn on={sofa} set={setSofa} label="ソファ表示" />
        <Btn on={ring} set={setRing} label="雲のリング" />
        <Btn on={avatar} set={setAvatar} label="主人公の目安" />
        <Btn on={stool} set={setStool} label="スツール" />
        <Btn on={lift} set={setLift} label="ソファを浮かせる" />
        <Btn on={wire} set={setWire} label="ワイヤー" />
        <Btn on={grid} set={setGrid} label="グリッド" />
      </div>
      <div style={{ position: 'absolute', left: 12, bottom: 12, fontSize: 13, color: '#3a3150' }}>1 マス = 1 主人公の高さ / ドラッグで回転、2 本指で拡大</div>
    </div>
  );
}
