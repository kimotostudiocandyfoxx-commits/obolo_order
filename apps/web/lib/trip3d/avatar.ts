/**
 * The avatar interface of the trip worlds (client 2026-12-16). The trip never draws a character itself: it asks an
 * AvatarProvider for (1) the player's avatar and (2) one avatar per live creature slot. Today the provider is the 2D sprite
 * placeholder (components/trip3d/spriteAvatar.ts: painted back/side/front pictures with a flapping wing warp). The shared 3D
 * mini character plugs in LATER by implementing this same interface (an Object3D / instanced mesh with sockets and the clips
 * `idle` and `fly`) and being passed to `SphereCanvas` as `avatars` — nothing else in the trip changes.
 *
 * Rules for a provider:
 *  - build objects once (pools); `update` / `apply` run every frame and must not allocate or create meshes;
 *  - `object` is added to the scene by the trip; the trip positions and turns it (the player: at the local origin, facing −z, banked by the trip);
 *    a provider only animates inside it (flap, bob, clip blends) and may use `sockets` for parts the trip attaches (wings, a balloon, a tag);
 *  - `dispose` frees geometry / materials / textures it created (never the shared ones it was handed).
 */
import type * as THREE from 'three';

/** the two clips a trip needs from a 3D mini: hover/rest, and the flying loop (wing/leg cycle; speed scales its rate) */
export type AvatarClip = 'idle' | 'fly';
/** attachment points (empty Object3Ds) the 3D mini exposes for parts the trip adds in code */
export type AvatarSocket = 'head' | 'back' | 'handL' | 'handR' | 'feet';

/** what the trip knows about the player this frame (all smooth) */
export type AvatarPose = { t: number; dt: number; speed: number; speedMax: number; yawRate: number; vy: number };

export interface AvatarHandle {
  /** the thing the trip adds to the scene */
  object: THREE.Object3D;
  /** where parts can be attached (a sprite avatar has none) */
  sockets: Partial<Record<AvatarSocket, THREE.Object3D>>;
  /** choose the clip; `rate` scales its playback (1 = normal) */
  play(clip: AvatarClip, rate?: number): void;
  /** per frame: animate from the pose */
  update(pose: AvatarPose): void;
  dispose(): void;
}

/** what the trip tells a creature avatar each frame: who it is, where the camera is relative to it and where it is heading (local flat frame), how big to draw it */
export type CreatureInfo = {
  /** the sample mini number 1..8 (the member) */
  who: number;
  /** camera → creature (flat) and the creature's unit heading (flat) */
  dx: number;
  dz: number;
  vx: number;
  vz: number;
  dist: number;
  /** draw-size multiplier (far ones are drawn larger so they stay tappable; ones at the camera shrink away) */
  grow: number;
  /** 0..1 wing / body flutter phase value */
  flutter: number;
  /** show the name tag (near and not collected) with this text */
  tag: string | null;
};

export interface CreatureAvatar {
  object: THREE.Object3D;
  /** a slot may hold a different member next frame: switch the look */
  apply(info: CreatureInfo): void;
  /** hide / show the whole avatar (the slot is empty) */
  setVisible(v: boolean): void;
  dispose(): void;
}

export interface AvatarProvider {
  /** 'sprite' = the 2D placeholder; 'model' = a real 3D mini */
  kind: 'sprite' | 'model';
  createPlayer(opts: { who: number; robe: string }): AvatarHandle;
  createCreature(): CreatureAvatar;
  dispose(): void;
}
