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
  // a painted parchment banner: warm paper with a ragged brush edge, a few bristle streaks, dark-ink lettering (no web pill)
  let sd = 3;
  for (let i = 0; i < text.length; i++) sd = (sd * 31 + text.charCodeAt(i)) % 9973;
  const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const W = c.width, H = c.height;
  g.beginPath();
  const N = 28;
  for (let i = 0; i <= N; i++) { const x = 10 + ((W - 20) * i) / N; g.lineTo(x, 12 + rnd() * 5); }
  g.quadraticCurveTo(W - 2, H / 2, W - 12, H - 12 - rnd() * 4);
  for (let i = N; i >= 0; i--) { const x = 10 + ((W - 20) * i) / N; g.lineTo(x, H - 12 - rnd() * 5); }
  g.quadraticCurveTo(2, H / 2, 10, 12);
  g.closePath();
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#f3e2b4');
  gr.addColorStop(1, '#dcc08a');
  g.fillStyle = gr;
  g.fill();
  g.strokeStyle = 'rgba(74,48,22,0.7)';
  g.lineWidth = 3;
  g.stroke();
  g.save();
  g.clip();
  for (let i = 0; i < 16; i++) {
    g.strokeStyle = `rgba(120,80,40,${0.05 + rnd() * 0.08})`;
    g.lineWidth = 1 + rnd() * 2;
    g.beginPath();
    const y = 14 + rnd() * (H - 28);
    g.moveTo(8, y);
    g.lineTo(W - 8, y + (rnd() - 0.5) * 6);
    g.stroke();
  }
  g.restore();
  g.fillStyle = '#2f2012';
  let fs = 36;
  g.font = `bold ${fs}px "Hiragino Mincho ProN", "Yu Mincho", serif`;
  while (g.measureText(text).width > W - 44 && fs > 18) { fs -= 2; g.font = `bold ${fs}px "Hiragino Mincho ProN", "Yu Mincho", serif`; }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, W / 2, H / 2 + 2);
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
