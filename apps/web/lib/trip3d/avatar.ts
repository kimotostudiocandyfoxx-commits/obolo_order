import type * as THREE from 'three';

/**
 * The pluggable 3D body for every trip (client 2026-12-16): a trip scene never builds a character itself, it asks the
 * AvatarProvider for one. The shared 3D mini (a 2-head-tall body per planet + the member's own head) implements this and is
 * registered once with `setAvatarProvider`; until then the trip uses the provider it was given (the town's placeholder walker).
 *
 * Contract: `object` stands on y = 0 facing +z, `height` world units tall (the scene scales nothing); it is drawn by the scene
 * inside the planet's bend, so every material must be bendable (the provider is handed the `bend` patch to add to its materials).
 * `sockets` are named attachment points the scene parents things to: 'head' (hat, hood), 'handL' / 'handR' (a work held up),
 * 'back' (wings, a balloon), 'above' (a name tag). `play` blends to the clip; `update` runs once per frame.
 */
export type AvatarClip = 'idle' | 'walk';
export type AvatarSocket = 'head' | 'handL' | 'handR' | 'back' | 'above';

export interface Avatar {
  object: THREE.Object3D;
  height: number;
  sockets: Partial<Record<AvatarSocket, THREE.Object3D>>;
  /** switch clip; `speed` is the walk's pace (1 = a normal step, scales the step rate and the swing) */
  play(clip: AvatarClip, speed?: number): void;
  /** advance the animation by dt seconds */
  update(dt: number): void;
  dispose(): void;
}

export interface AvatarOptions {
  /** the member's robe colour (hex) and whose head to wear (a member id; omitted = the default placeholder) */
  robe?: string;
  member?: string;
  height?: number;
  /** adds the planet bend (vertex wrap) to a material: call it on every material you create */
  bend: (shader: THREE.WebGLProgramParametersWithUniforms) => void;
}

export interface AvatarProvider {
  id: string;
  create(opts: AvatarOptions): Promise<Avatar>;
}

let current: AvatarProvider | null = null;
/** the shared 3D mini registers itself here (the town and the other trips use whatever is registered) */
export function setAvatarProvider(p: AvatarProvider | null) {
  current = p;
}
export function getAvatarProvider(): AvatarProvider | null {
  return current;
}
