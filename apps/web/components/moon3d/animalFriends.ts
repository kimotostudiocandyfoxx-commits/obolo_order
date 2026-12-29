import * as THREE from 'three';
import { avatarThumb } from '@/lib/avatar/thumb';
import { avatarSpecKey, type AvatarSpec } from '@/lib/avatar/spec';
import { createAnimalFig, HERO_FIG_H, type AnimalFig } from './animalHero';

/**
 * The plaza's friends that are unified 3D animals (memberLookOf tier 'animal3d'; legacy mask / face / fullmask members keep the kit's Moon body with their head).
 * CROWD BUDGET (CONSISTENCY-PLAN §3.2 / RIDER.md): only the nearest `liveMax` risen friends are LIVE skinned animals (one shared geometry per animal through the unified loader, own skeleton + own material per member,
 * the rig's idle / walk from the wander speed); every other risen friend is ONE billboard sprite of its `avatarThumb` (the device-baked idle pose of the same avatar, 1 draw, no skinning). A near friend whose model
 * is still loading shows its sprite meanwhile (the same picture, so nothing pops). Figures are drawn unbent at the plaza's bend y like the hero.
 */
export type FriendPose = { x: number; y: number; z: number; yaw: number; /** drawn height in scene units */ figH: number; /** ground speed, scene units / s */ speed: number; idle: boolean; /** distance to the hero (nearest = live) */ d: number };
export type AnimalFriends = {
  has: (userId: string) => boolean;
  begin: () => void;
  put: (userId: string, p: FriendPose) => void;
  /** after every put of the frame */
  end: (dt: number) => void;
  /** the world position of the top of a friend's head (label / bubble anchor), null when it is not drawn this frame */
  headTop: (userId: string, out: THREE.Vector3) => THREE.Vector3 | null;
  emote: (userId: string, n: 'wave' | 'nod' | 'bounce' | 'shake') => boolean;
  stats: () => { live: number; sprites: number; loaded: number; tris: number; thumbs: number };
  dispose: () => void;
};

type Ent = { spec: AvatarSpec; fig: AnimalFig | null; sprite: THREE.Sprite | null; mat: THREE.SpriteMaterial | null; pose: FriendPose | null; seen: number; liveWanted: boolean };
export type Tex = { tex: THREE.Texture | null; /** the figure's box inside the square picture: bottom / height as fractions */ foot: number; frac: number; px: number };


/** the default card: the device-baked thumbnail of the avatar (avatarThumb: idle pose, transparent), its figure's alpha box measured so the feet land on the ground whatever the framing */
async function bakeCard(spec: AvatarSpec, px: number): Promise<Tex | null> {
  const bmp = await avatarThumb(spec, px);
  const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
  const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(bmp, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data; let y0 = c.height, y1 = -1;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 40) { if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
  return y1 < 0 ? { tex, foot: 0.05, frac: 0.85, px: c.width } : { tex, foot: 1 - (y1 + 1) / c.height, frac: (y1 - y0 + 1) / c.height, px: c.width };
}

/** the billboard picture of an avatar (default: the device-baked avatarThumb, its alpha box measured); a test passes its own */
export type CardOf = (spec: AvatarSpec, px: number) => Promise<Tex | null>;
export function createAnimalFriends(scene: THREE.Object3D, o: { specOf: (userId: string) => AvatarSpec | null; liveMax: number; thumbPx?: number; liveR?: number; cardOf?: CardOf }): AnimalFriends {
  const ents = new Map<string, Ent>();
  const specs = new Map<string, AvatarSpec | null>();
  const texs = new Map<string, Promise<Tex | null>>();
  const holder = new THREE.Group(); holder.name = 'animal-friends'; scene.add(holder);
  const px = o.thumbPx ?? 160, liveR = o.liveR ?? 1e9;
  let frame = 0, gone = false, live = 0, sprites = 0;
  const cand: { id: string; p: FriendPose }[] = [];
  const v3 = new THREE.Vector3();
  const texOf = (spec: AvatarSpec): Promise<Tex | null> => {
    const k = avatarSpecKey(spec);
    let t = texs.get(k);
    if (!t) { t = (o.cardOf ?? bakeCard)(spec, px).then((x) => (gone ? null : x)).catch((e) => { console.warn('moon3d: an animal friend\'s picture could not be baked', e); return null; }); texs.set(k, t); }
    return t;
  };
  const ensure = (id: string): Ent | null => {
    let e = ents.get(id); if (e) return e;
    const spec = specs.has(id) ? specs.get(id)! : (specs.set(id, o.specOf(id)), specs.get(id)!); if (!spec) return null;
    e = { spec, fig: null, sprite: null, mat: null, pose: null, seen: 0, liveWanted: false }; ents.set(id, e);
    const ent = e;
    void texOf(spec).then((t) => {
      if (!t?.tex || gone) return;
      ent.mat = new THREE.SpriteMaterial({ map: t.tex, transparent: true, depthWrite: false, toneMapped: false, fog: false });
      const s = new THREE.Sprite(ent.mat); s.name = 'animal-friend-card'; s.visible = false; s.center.set(0.5, t.foot); s.userData.t = t; s.frustumCulled = false;
      holder.add(s); ent.sprite = s;
    });
    return e;
  };
  return {
    has: (id) => { if (!specs.has(id)) specs.set(id, o.specOf(id)); return !!specs.get(id); },
    begin() { cand.length = 0; frame++; },
    put(id, p) { const e = ensure(id); if (!e) return; e.pose = p; e.seen = frame; cand.push({ id, p }); },
    end(dt) {
      cand.sort((a, b) => a.p.d - b.p.d);
      live = 0; sprites = 0;
      cand.forEach((c, i) => {
        const e = ents.get(c.id)!; const p = c.p;
        e.liveWanted = i < o.liveMax && p.d < liveR;
        if (e.liveWanted && !e.fig) { const f = createAnimalFig(e.spec); if (f) { e.fig = f; holder.add(f.root); } }
        const f = e.fig, loaded = !!f?.loaded();
        const showLive = e.liveWanted && loaded;
        if (f) {
          f.root.visible = showLive && f.loaded();
          if (showLive) { f.root.position.set(p.x, p.y, p.z); f.root.rotation.y = p.yaw; f.root.scale.setScalar(Math.max(0.001, p.figH / HERO_FIG_H)); f.drive(dt, p.speed, p.yaw, p.figH, { idle: p.idle }); live++; }
        }
        const sp = e.sprite;
        if (sp) {
          sp.visible = !showLive;
          if (!showLive) { const t = sp.userData.t as Tex; const side = p.figH / Math.max(0.2, t.frac); sp.position.set(p.x, p.y, p.z); sp.scale.set(side, side, 1); sprites++; }
        }
      });
      for (const [id, e] of ents) {
        if (e.seen !== frame) { // not drawn this frame (sunk away / chat / hidden)
          if (e.fig) e.fig.root.visible = false;
          if (e.sprite) e.sprite.visible = false;
          if (frame - e.seen > 600 && e.fig) { e.fig.dispose(); e.fig = null; } // ~10 s unseen: free the skeleton + material
          void id;
        } else if (!e.liveWanted && e.fig && frame - e.seen < 1) { /* kept hidden for a quick return */ }
      }
      // keep at most liveMax + 2 skeletons alive: the least recently wanted go
      const have = [...ents.values()].filter((e) => e.fig && !e.liveWanted).sort((a, b) => a.seen - b.seen);
      for (let i = 0; have.length - i > 2; i++) { have[i].fig!.dispose(); have[i].fig = null; }
    },
    headTop(id, out) {
      const e = ents.get(id); if (!e?.pose || e.seen !== frame) return null;
      if (e.fig?.root.visible) { e.fig.root.updateMatrixWorld(true); return e.fig.headTop(out); }
      return out.set(e.pose.x, e.pose.y + e.pose.figH * 1.02, e.pose.z);
    },
    emote: (id, n) => !!ents.get(id)?.fig?.root.visible && ents.get(id)!.fig!.emote(n),
    stats: () => ({ live, sprites, loaded: [...ents.values()].filter((e) => e.fig?.loaded()).length, tris: [...ents.values()].reduce((a, e) => a + (e.fig?.root.visible ? e.fig.tris() : 0), 0), thumbs: texs.size }),
    dispose() {
      gone = true; holder.removeFromParent();
      for (const e of ents.values()) { e.fig?.dispose(); e.mat?.dispose(); }
      for (const t of texs.values()) void t.then((x) => x?.tex?.dispose());
      ents.clear(); void v3;
    },
  };
}
