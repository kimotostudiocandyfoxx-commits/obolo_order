import { debugOn } from '@/lib/debugHandle';
import * as THREE from 'three';
import type { AvatarClip, AvatarHandle, AvatarProvider } from '@/lib/trip3d/avatar';

/**
 * `?avatar=3d` (lab): the player is the REAL 3D mini of the planet-mini lab (the member lying on the Jupiter Bati, wings flapping, rigged
 * body, smooth face) — rendered live by that scene into a small transparent offscreen canvas and shown on the player's quad, so the trip's
 * renderer, bend and post pass stay unchanged. The 2D sprite stays as the placeholder until the model is built, and for every other flier.
 * Rough: one extra WebGL context + a 512x384 texture upload per frame; the 3D mini is seen from fixed behind, not turned with the world.
 */
export function createMini3dProvider(base: AvatarProvider): AvatarProvider & { stats: () => Record<string, number | string> } {
  const apis: { info: () => Record<string, number | string> }[] = [];
  return {
    kind: 'model',
    stats: () => (apis[0] ? apis[0].info() : {}),
    createPlayer(opts): AvatarHandle {
      const fallback = base.createPlayer(opts);
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 384;
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.generateMipmaps = false;
      tex.minFilter = THREE.LinearFilter;
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.04, fog: false, side: THREE.DoubleSide, visible: false });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
      mesh.scale.set(6.4, 4.8, 1);
      mesh.position.set(0, 1.35, 0.1);
      mesh.renderOrder = 2;
      const g = new THREE.Group();
      g.add(fallback.object, mesh);
      let ready = false;
      let gone = false;
      let api: { set: (s: Record<string, unknown>) => Promise<void>; dispose: () => void; info: () => Record<string, number | string> } | null = null;
      let lastSpeed = 1;
      let frame = 0;
      void import('@/components/lab/planetmini/scene').then(async ({ createPlanetMini, MEMBERS }) => {
        if (gone) return;
        const id = MEMBERS.find((m) => m.id === `p${opts.who}`)?.id ?? MEMBERS[0].id;
        const a = createPlanetMini(canvas, { member: id, planet: 'jupiter', clip: 'planet', view: 'behind', dist: 8.8, partner: true, ink: true, transparent: true, nofan: true, speed: 1 }) as unknown as NonNullable<typeof api> & { ready: Promise<void> };
        api = a;
        apis.push(a);
        if (debugOn()) (window as unknown as { __mini3d?: unknown }).__mini3d = a;
        await a.ready;
        if (gone) return;
        ready = true;
        mat.visible = true;
        fallback.object.visible = false;
      });
      let clip: AvatarClip = 'fly';
      return {
        object: g,
        sockets: {},
        play(c, r = 1) {
          clip = c;
          fallback.play(c, r);
        },
        update(p) {
          if (!ready) {
            fallback.update(p);
            return;
          }
          // the flap runs on the mini's own clock: faster while flying, a slow glide when idle
          const moving = p.speed / Math.max(0.001, p.speedMax);
          const sp = Math.round((clip === 'idle' ? 0.55 : 0.7 + moving * 1.1 + Math.abs(p.vy) * 0.1) * 5) / 5;
          if (sp !== lastSpeed && api) {
            lastSpeed = sp;
            void api.set({ speed: sp });
          }
          // the texture is re-uploaded every other frame (the mini itself renders at ~30 fps)
          if ((frame++ & 1) === 0) tex.needsUpdate = true;
        },
        dispose() {
          gone = true;
          fallback.dispose();
          api?.dispose();
          tex.dispose();
          mat.dispose();
          mesh.geometry.dispose();
        },
      };
    },
    createCreature: () => base.createCreature(),
    dispose: () => base.dispose(),
  };
}
