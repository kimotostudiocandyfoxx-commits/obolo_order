// Chat stage: ONE WebGL canvas, ONE scene, ONE camera. The partner(s) stand in the middle distance; YOUR avatar is the same 3D model turned 180 deg and placed nearer the camera and lower (back view).
// Reuses lib/chat3d read-only: loadAvatar (animal3d / human3d, mouth decal), SharedRenderer (its renderer / scene / camera), Lipsync, the idle / talk poses.
import * as THREE from 'three';
import { SharedRenderer } from '@/lib/chat3d/sharedRenderer';
import { loadAvatar, type Avatar, type AvatarSpec } from '@/lib/chat3d/avatar';
import { type Emote, type Pose3 } from '@/lib/chat3d/motion3d';
import type { MouthState } from '@/lib/chat3d/mouth';
import type { MarkKind } from '@/lib/moonchat/adapter';
import { camAt, selfYawAt, type Slot, type StagePlan } from './layout';
import { markTexture } from './marks';

export type Actor = { avatar: Avatar; shadow: THREE.Mesh; slot: Slot; /** 0..1 loudness the mouth follows (0 = closed) */ level: number; /** extra pose from a dance / reaction (model units, y up) */ extra: Pose3 | null; forced: MouthState | null; back: boolean };
/** where a mark sits by the head: [x beside the centre, y above the head's top, size, tilt]; the side flips for the second mark */
const MARK_AT: Record<MarkKind, [number, number, number, number]> = { heart: [0.3, -0.12, 1, 0.2], sweat: [0.27, -0.1, 0.9, 0], lines: [0, 0.16, 1.5, 0], anger: [0.26, -0.05, 1, 0], sparkle: [0.3, 0.02, 1, 0.15], tears: [0.2, -0.35, 0.8, 0], blush: [0.2, -0.3, 1.1, 0] };
export type Stage3dOpts = { w: number; h: number; dpr: number };

export class Stage3d {
  readonly sr: SharedRenderer; readonly canvas: HTMLCanvasElement; partners: Actor[] = []; self: Actor | null = null; plan: StagePlan | null = null; /** camera turn amount 0 (rest) .. 1 (in front of you) */ turn = 0; /** flat mark sprites by the heads: who ('self' | index), kind, grow k, slot index */ marks: { who: 'self' | number; kind: MarkKind; k: number; i: number }[] = []; private sprites = new Map<string, THREE.Sprite>();
  private cam: THREE.PerspectiveCamera; private shadowGeo = new THREE.CircleGeometry(0.34, 28); private shadowMat = new THREE.MeshBasicMaterial({ color: 0x1d1633, transparent: true, opacity: 0.3, depthWrite: false }); private cw = 0; private ch = 0; w = 0; h = 0;
  constructor(o: Stage3dOpts) {
    this.w = o.w; this.h = o.h; const rd = Math.min(2, o.dpr); this.cw = Math.round(o.w * rd); this.ch = Math.round(o.h * rd);
    // the shared renderer does not measure the 'flat' colour erasing the baked mouth until measureFill(): done once per avatar at load (below)
    this.sr = new SharedRenderer(this.cw, this.ch); this.canvas = this.sr.canvas; this.canvas.style.cssText = `position:absolute;left:0;top:0;width:${o.w}px;height:${o.h}px;display:block;touch-action:none`;
    this.cam = new THREE.PerspectiveCamera(30, o.w / o.h, 0.1, 40);
  }
  resize(w: number, h: number, dpr: number) { const rd = Math.min(2, dpr); this.w = w; this.h = h; this.cw = Math.round(w * rd); this.ch = Math.round(h * rd); this.sr.resize(this.cw, this.ch); this.canvas.style.width = `${w}px`; this.canvas.style.height = `${h}px`; }
  private async make(spec: AvatarSpec, phase: number, back: boolean): Promise<Actor> {
    const avatar = await loadAvatar(spec, { phase }); this.sr.measureFill(avatar);
    const shadow = new THREE.Mesh(this.shadowGeo, this.shadowMat); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.002; shadow.visible = true; void back;
    return { avatar, shadow, slot: { x: 0, z: 0, yaw: 0, scale: 1, y: 0 }, level: 0, extra: null, forced: null, back };
  }
  /** replaces the people on stage (disposes the previous ones) */
  async setCast(partners: AvatarSpec[], me: AvatarSpec) {
    for (const a of [...this.partners, ...(this.self ? [this.self] : [])]) a.avatar.dispose();
    this.partners = await Promise.all(partners.map((s, i) => this.make(s, i * 1.3, false))); this.self = await this.make(me, 0.7, true);
  }
  setPlan(p: StagePlan) { this.plan = p; this.partners.forEach((a, i) => { if (p.partners[i]) a.slot = p.partners[i]; }); if (this.self) this.self.slot = p.self; }
  setTurn(k: number) { this.turn = k; }
  setMarks(m: Stage3d['marks']) { this.marks = m; }
  trigger(who: 'self' | number, e: Emote, t: number) { (who === 'self' ? this.self : this.partners[who])?.avatar.trigger(e, t); }
  /** projects a point above an actor's feet to canvas CSS pixels (name plates) */
  project(a: Actor, yUp: number): { x: number; y: number } {
    const p = this.plan; if (!p) return { x: 0, y: 0 }; this.aim(); const v = new THREE.Vector3(a.slot.x, a.slot.y + yUp * a.slot.scale, a.slot.z).project(this.cam); return { x: (v.x * 0.5 + 0.5) * this.w, y: (-v.y * 0.5 + 0.5) * this.h };
  }
  private aim() { const p = this.plan!; const k = camAt(p, this.turn); const c = this.cam; c.fov = k.fov; c.aspect = this.w / this.h; c.position.set(...k.pos); c.lookAt(new THREE.Vector3(...k.look)); c.updateProjectionMatrix(); c.updateMatrixWorld(); }
  private place(a: Actor, t: number, dt: number) {
    const av = a.avatar; av.lipsync.feed(a.level, dt * 1000); av.update(t, dt); if (a.forced && av.mouth) { av.mouth.set(a.forced); av.mouth.update(dt); }
    // av.pose is the 2D chat's convention (y negative = up); the 3D scene is y up, so flip it. `extra` (dance) is already y up.
    const b = av.pose; const e = a.extra; const x = a.slot.x + b.x + (e?.x ?? 0); const y = a.slot.y - b.y * a.slot.scale + (e?.y ?? 0) * a.slot.scale;
    const root = av.root; const pivot = root.children[0] as THREE.Group; const s = a.slot.scale; const sx = (e?.sx ?? 1) * b.sx; const sy = (e?.sy ?? 1) * b.sy;
    root.position.set(x, y, a.slot.z); root.scale.set(s * sx, s * sy, s * sx); root.rotation.set(0, a === this.self && this.plan ? selfYawAt(this.plan, this.turn) : a.slot.yaw, 0);
    const rot = b.rot + (e?.rot ?? 0); pivot.rotation.set(b.pitch + (e?.pitch ?? 0), b.yaw + (e?.yaw ?? 0), -rot, 'YXZ');
    a.shadow.position.set(a.slot.x + (e?.x ?? 0), 0.002, a.slot.z); const lift = Math.max(0, e?.y ?? 0); a.shadow.scale.setScalar(a.slot.scale * (1 - Math.min(0.3, lift * 2.5)));
  }
  frame(t: number, dt: number) {
    if (!this.plan) return; const r = this.sr.renderer; this.aim(); const sc = this.sr.scene;
    const all = [...this.partners, ...(this.self ? [this.self] : [])]; for (const a of all) this.place(a, t, dt);
    r.setViewport(0, 0, this.cw, this.ch); r.setScissorTest(false); r.clear(true, true, false);
    for (const a of all) { sc.add(a.shadow); sc.add(a.avatar.root); }
    const used = this.placeMarks(sc);
    r.info.reset(); r.render(sc, this.cam); for (const a of all) { sc.remove(a.shadow); sc.remove(a.avatar.root); } for (const sp of used) sc.remove(sp);
  }
  /** flat sprites by the head (billboards: sweat, hearts ...), placed from the actor's slot; no glow, drawn over everything */
  private placeMarks(sc: THREE.Scene): THREE.Sprite[] {
    const used: THREE.Sprite[] = [];
    for (const m of this.marks) {
      const a = m.who === 'self' ? this.self : this.partners[m.who]; if (!a || m.k <= 0.01) continue;
      const key = `${m.who}:${m.kind}`; let sp = this.sprites.get(key);
      if (!sp) { sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: markTexture(m.kind), transparent: true, depthTest: false, depthWrite: false })); sp.renderOrder = 50; this.sprites.set(key, sp); }
      const s = a.slot.scale; const side = m.i % 2 === 0 ? 1 : -1; const off = MARK_AT[m.kind]; const ex = this.cam.matrixWorld.elements; const rx = ex[0], rz = ex[2]; const dx = off[0] * side * s; const py = a.slot.y + (1 + off[1]) * s + (a.extra?.y ?? 0) * s; // beside the head on the SCREEN's side (the camera's right vector), whichever way the camera looks
      sp.position.set(a.slot.x + (a.extra?.x ?? 0) + rx * dx + rz * 0.0, py, a.slot.z + rz * dx + 0.0); const sz = 0.2 * s * m.k * off[2]; sp.scale.set(sz, sz, 1); sp.material.rotation = off[3] * side; sc.add(sp); used.push(sp);
    }
    return used;
  }
  info() { return this.sr.info(); }
  dispose() { for (const a of [...this.partners, ...(this.self ? [this.self] : [])]) a.avatar.dispose(); for (const sp of this.sprites.values()) sp.material.dispose(); this.shadowGeo.dispose(); this.shadowMat.dispose(); this.sr.dispose(); this.canvas.remove(); }
}
