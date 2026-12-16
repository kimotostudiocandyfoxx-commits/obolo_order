import * as THREE from 'three';
import { addGoodsLights, frameDistance } from './scene';

/**
 * 3D goods (client 2026-12-16): one still of an item for shelves and lists, so lists stay 2D and light (the 3D viewer
 * opens only when a member taps one). Made once — at craft time in production, uploaded with the goods — with a
 * renderer that is thrown away at once. A slight three-quarter turn reads as an object, not a flat print.
 */
export async function snapshotGoods(item: THREE.Object3D, o: { size?: number; turn?: number; type?: 'image/webp' | 'image/png' } = {}): Promise<Blob> {
  const size = o.size ?? 512;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  try {
    renderer.setPixelRatio(1);
    renderer.setSize(size, size, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    addGoodsLights(scene);
    const holder = new THREE.Group();
    holder.add(item);
    holder.rotation.y = o.turn ?? -0.42;
    holder.rotation.x = 0.06;
    scene.add(holder);
    const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
    const { distance, center } = frameDistance(holder, 30, 1, 1.12, false);
    camera.position.set(center.x, center.y + distance * 0.08, center.z + distance);
    camera.lookAt(center);
    renderer.render(scene, camera);
    const blob = await new Promise<Blob | null>((r) => renderer.domElement.toBlob(r, o.type ?? 'image/webp', 0.9));
    holder.remove(item);
    if (!blob) throw new Error('snapshot failed');
    return blob;
  } finally {
    renderer.dispose();
    renderer.forceContextLoss();
  }
}
