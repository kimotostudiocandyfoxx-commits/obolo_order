import * as THREE from 'three';
import type { AvatarHandle, AvatarProvider, CreatureAvatar, CreatureInfo } from '@/lib/trip3d/avatar';
import { bendCompile } from '@/lib/trip3d/bend';

/**
 * The 2D placeholder avatar provider (see lib/trip3d/avatar.ts): the player's painted mini seen from behind with a wing-warped
 * plane (the wing parts of one soft-warped plane flap, the body stays), and creature minis as one painted plane per slot that
 * shows the back / side / front picture by the way it is flying, with a small name tag. The 3D mini replaces this file's provider only.
 */
export type SpriteArt = { back: string; side: string; front: string };

export function drawTag(c: HTMLCanvasElement, text: string) {
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, c.width, c.height);
  g.fillStyle = 'rgba(255,248,230,0.92)';
  g.beginPath();
  g.roundRect(4, 4, c.width - 8, c.height - 8, 20);
  g.fill();
  g.strokeStyle = 'rgba(59,42,18,0.55)';
  g.lineWidth = 3;
  g.stroke();
  g.fillStyle = '#3b2a12';
  g.font = 'bold 34px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, c.width / 2, c.height / 2 + 2);
}

export function createSpriteAvatarProvider(art: SpriteArt, tex: (url: string) => THREE.Texture | undefined): AvatarProvider {
  const disposables: { dispose(): void }[] = [];
  return {
    kind: 'sprite',
    createPlayer({ who }): AvatarHandle {
      const geo = new THREE.PlaneGeometry(1, 1, 18, 8);
      const base = Float32Array.from(geo.attributes.position.array as ArrayLike<number>);
      const mat = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.04, fog: false, side: THREE.DoubleSide, visible: false });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.scale.set(2.15, 2.15, 1);
      mesh.position.set(0, 0.75, 0.05);
      mesh.renderOrder = 2;
      const g = new THREE.Group();
      g.add(mesh);
      let clip: 'idle' | 'fly' = 'fly';
      let rate = 1;
      let ph = 0;
      return {
        object: g,
        sockets: {},
        play(c, r = 1) {
          clip = c;
          rate = r;
        },
        update(p) {
          const t = tex(`${art.back}${who}.webp`) ?? tex(`${art.front}${who}.webp`);
          if (t && mat.map !== t) (mat.map = t), (mat.visible = true), (mat.needsUpdate = true);
          const moving = p.speed / Math.max(0.001, p.speedMax);
          const flapHz = (clip === 'idle' ? 1.1 : 1.1 + moving * 1.7 + Math.abs(p.vy) * 0.15) * rate;
          ph += p.dt * flapHz * Math.PI * 2;
          const open = 0.5 + 0.5 * Math.sin(ph);
          const pos = geo.attributes.position as THREE.BufferAttribute;
          const sx = 0.55 + 0.45 * open;
          for (let i = 0; i < pos.count; i++) {
            const bx = base[i * 3];
            const by = base[i * 3 + 1];
            const a = Math.abs(bx);
            const w = a > 0.16 ? Math.min(1, (a - 0.16) / 0.34) : 0;
            const nx = a > 0.16 ? Math.sign(bx) * (0.16 + (a - 0.16) * sx) : bx;
            pos.setXY(i, nx, by + w * w * 0.14 * (1 - open) * (by > -0.1 ? 1 : 0.3));
          }
          pos.needsUpdate = true;
        },
        dispose() {
          geo.dispose();
          mat.dispose();
        },
      };
    },
    createCreature(): CreatureAvatar {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.04, side: THREE.DoubleSide }));
      (body.material as THREE.Material).onBeforeCompile = bendCompile;
      body.renderOrder = 3;
      const tc = document.createElement('canvas');
      tc.width = 192;
      tc.height = 64;
      const tt = new THREE.CanvasTexture(tc);
      tt.colorSpace = THREE.SRGBColorSpace;
      const tag = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.5), new THREE.MeshBasicMaterial({ map: tt, transparent: true, depthWrite: false, fog: false }));
      (tag.material as THREE.Material).onBeforeCompile = bendCompile;
      tag.renderOrder = 6;
      tag.visible = false;
      g.add(body, tag);
      let tagFor = '';
      disposables.push(tt);
      return {
        object: g,
        setVisible(v) {
          g.visible = v;
        },
        apply(i: CreatureInfo) {
          const inv = 1 / Math.max(0.001, i.dist);
          const dot = i.vx * i.dx * inv + i.vz * i.dz * inv;
          const view = dot > 0.5 ? 'back' : dot < -0.5 ? 'front' : 'side';
          const url = (view === 'back' ? art.back : view === 'side' ? art.side : art.front) + i.who + '.webp';
          const t = tex(url) ?? tex(`${art.front}${i.who}.webp`);
          const mat = body.material as THREE.MeshBasicMaterial;
          if (t && mat.map !== t) (mat.map = t), (mat.needsUpdate = true);
          body.visible = !!t;
          const right = -i.dz * inv * i.vx + i.dx * inv * i.vz;
          body.scale.set(2.4 * i.grow * (view === 'side' && right > 0 ? -1 : 1) * (0.88 + 0.12 * i.flutter), 2.4 * i.grow, 1);
          tag.visible = !!i.tag;
          if (i.tag && tagFor !== i.tag) {
            tagFor = i.tag;
            drawTag(tc, i.tag);
            tt.needsUpdate = true;
          }
          tag.position.set(0, 1.9 * i.grow, 0.05);
        },
        dispose() {
          body.geometry.dispose();
          (body.material as THREE.Material).dispose();
          tag.geometry.dispose();
          (tag.material as THREE.Material).dispose();
          tt.dispose();
        },
      };
    },
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}
