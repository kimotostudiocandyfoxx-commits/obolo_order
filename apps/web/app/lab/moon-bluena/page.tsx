'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { createBluena } from '@/components/moon3d/bluenaModel';

/** /lab/moon-bluena?yaw=deg&k=0|1: the new Bluena 3D model on its own (close-up check; ?yaw= fixes the spin to an angle, ?k=1 the presented size) */
export default function MoonBluenaLab() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const el = host.current!;
    const r = new THREE.WebGLRenderer({ antialias: true });
    r.setPixelRatio(Math.min(2, window.devicePixelRatio));
    r.setSize(el.clientWidth, el.clientHeight);
    r.setClearColor('#cfd3dc');
    el.appendChild(r.domElement);
    const sc = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(30, el.clientWidth / el.clientHeight, 0.01, 10);
    const b = createBluena();
    sc.add(b.group);
    const yaw = q.get('yaw');
    const pres = q.get('k') === '1';
    cam.position.set(0, 0.2, 0.8 * (pres ? 3.4 / 1.5 : 1));
    cam.lookAt(0, 0.07 * (pres ? 3.4 / 1.5 : 1), 0);
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      b.tick(Math.min(0.05, (now - last) / 1000), pres ? 'presented' : 'carried'); last = now;
      if (yaw !== null) b.group.rotation.y = (Number(yaw) * Math.PI) / 180 - b.group.children[0].rotation.y;
      r.render(sc, cam);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); b.dispose(); r.dispose(); r.domElement.remove(); };
  }, []);
  return <div ref={host} style={{ position: 'fixed', inset: 0 }} />;
}
