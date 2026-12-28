// Chat stage: ONE WebGL canvas, ONE scene, ONE camera. The partner(s) stand in the middle distance; YOUR avatar is the same 3D model turned 180 deg and placed nearer the camera and lower (back view).
// Reuses lib/chat3d read-only: loadAvatar (animal3d, mouth decal), SharedRenderer (its renderer / scene / camera), Lipsync, the idle / talk poses.
import * as THREE from 'three';
import { SharedRenderer } from '@/lib/chat3d/sharedRenderer';
import { loadAvatar, type Avatar, type AvatarSpec } from '@/lib/chat3d/avatar';
import { type Emote } from '@/lib/chat3d/motion3d';
import type { MouthState } from '@/lib/chat3d/mouth';
import type { ExtraPose, WazaMarkKind as MarkKind } from './waza/types';
import { NORMAL, lerpStyle, makeStyleUniforms, patchStyle, scaleOf, setStyleUniforms, type StyleParams, type StyleUniforms } from './waza/style';
import { camAt, selfYawAt, type Slot, type StagePlan } from './layout';
import { markTexture } from './marks';
import { rigEmoteOf, type Move } from './sticker3d';
import type { BoneAdd } from './boneDance';
import type { BoneName } from '@/lib/animal3d-rig/skeleton';

export type Actor = { avatar: Avatar; shadow: THREE.Mesh; slot: Slot; /** 0..1 loudness the mouth follows (0 = closed) */ level: number; /** extra pose from a dance / reaction (model units, y up) */ extra: ExtraPose | null; /** skeletal layer of a dance / performance: per-bone additive eulers (lib/chatstage/boneDance), null = none */ bones: BoneAdd | null; forced: MouthState | null; back: boolean; /** the style the figure is morphing towards / its current (smoothed) look */ styleTo: StyleParams; style: StyleParams; su: StyleUniforms };
/** where a mark sits by the head: [x beside the centre, y above the head's top, size, tilt]; the side flips for the second mark */
const MARK_AT: Record<MarkKind, [number, number, number, number]> = { heart: [0.3, -0.12, 1, 0.2], sweat: [0.27, -0.1, 0.9, 0], lines: [0, 0.16, 1.5, 0], anger: [0.26, -0.05, 1, 0], sparkle: [0.3, 0.02, 1, 0.15], tears: [0.2, -0.35, 0.8, 0], blush: [0.2, -0.3, 1.1, 0], dust: [0.2, -1, 1.2, 0], zzz: [0.28, 0.0, 1.2, 0], star: [0.22, 0.12, 1.3, 0] };
const ZERO_HEAD = { pitch: 0, yaw: 0, rot: 0 };
export type Stage3dOpts = { w: number; h: number; dpr: number };

export class Stage3d {
  readonly sr: SharedRenderer; readonly canvas: HTMLCanvasElement; partners: Actor[] = []; self: Actor | null = null; plan: StagePlan | null = null; /** camera turn amount 0 (rest) .. 1 (in front of you) */ turn = 0; /** flat mark sprites by the heads: who ('self' | index), kind, grow k, slot index */ marks: { who: 'self' | number; kind: MarkKind; k: number; i: number; side?: 1 | -1; size?: number }[] = []; /** reduced motion: styles switch at once */ reduced = false; /** camera hint of a わざ: follow the jump / dolly out; `who` = the actor that jumps */ hint: { follow: number; zoom: number; orbit?: number; who: 'self' | number } = { follow: 0, zoom: 1, orbit: 0, who: 'self' }; private sprites = new Map<string, THREE.Sprite>();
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
    const su = makeStyleUniforms(); patchStyle(avatar.root, su);
    return { avatar, shadow, slot: { x: 0, z: 0, yaw: 0, scale: 1, y: 0 }, level: 0, extra: null, bones: null, forced: null, back, styleTo: NORMAL, style: NORMAL, su };
  }
  /** replaces the people on stage (disposes the previous ones) */
  async setCast(partners: AvatarSpec[], me: AvatarSpec) {
    for (const a of [...this.partners, ...(this.self ? [this.self] : [])]) a.avatar.dispose();
    this.partners = await Promise.all(partners.map((s, i) => this.make(s, i * 1.3, false))); this.self = await this.make(me, 0.7, true);
  }
  /** the skeleton's emote clip that goes with a look's move (nod / bounce / wave); nothing when the move has none */
  rigEmote(who: 'self' | number, move: Move) { const a = who === 'self' ? this.self : this.partners[who]; if (!a?.avatar.skinned) return; const n = rigEmoteOf(move, a.avatar.spec.kind); if (n) a.avatar.rigEmote(n); }
  setPlan(p: StagePlan) { this.plan = p; this.partners.forEach((a, i) => { if (p.partners[i]) a.slot = p.partners[i]; }); if (this.self) this.self.slot = p.self; }
  setTurn(k: number) { this.turn = k; }
  setMarks(m: Stage3d['marks']) { this.marks = m; }
  setStyle(who: 'self' | number, s: StyleParams) { const a = who === 'self' ? this.self : this.partners[who]; if (a) a.styleTo = s; }
  setHint(h: Stage3d['hint']) { this.hint = h; }
  trigger(who: 'self' | number, e: Emote, t: number) { (who === 'self' ? this.self : this.partners[who])?.avatar.trigger(e, t); }
  /** projects a point above an actor's feet to canvas CSS pixels (name plates) */
  project(a: Actor, yUp: number): { x: number; y: number } {
    const p = this.plan; if (!p) return { x: 0, y: 0 }; this.aim(); const v = new THREE.Vector3(a.slot.x, a.slot.y + yUp * a.slot.scale, a.slot.z).project(this.cam); return { x: (v.x * 0.5 + 0.5) * this.w, y: (-v.y * 0.5 + 0.5) * this.h };
  }
  private aim() {
    const p = this.plan!; const k = camAt(p, this.turn); const c = this.cam; c.fov = k.fov; c.aspect = this.w / this.h; const h = this.hint; let pos = k.pos, look = k.look;
    if (h.follow > 0 || h.zoom !== 1 || (h.orbit ?? 0) !== 0) { // a わざ' camera hint: the camera rises with the jump and dollies out about the look point (only while the camera is turned to a figure: the hint is 0 otherwise)
      const a = h.who === 'self' ? this.self : this.partners[h.who]; const dy = a ? h.follow * (a.extra?.y ?? 0) * a.slot.scale : 0; const L0 = k.look, P0 = k.pos; const z = h.zoom;
      look = [L0[0], L0[1] + dy, L0[2]]; const o = h.who === 'self' ? (h.orbit ?? 0) * Math.min(1, Math.max(0, this.turn)) : 0; const cs = Math.cos(o), sn = Math.sin(o); const vx = (P0[0] - L0[0]) * z, vz = (P0[2] - L0[2]) * z; // a swing about the figure's vertical axis
      pos = [look[0] + vx * cs + vz * sn, look[1] + (P0[1] - L0[1]) * z, look[2] - vx * sn + vz * cs];
    }
    c.position.set(...pos); c.lookAt(new THREE.Vector3(...look)); c.updateProjectionMatrix(); c.updateMatrixWorld(); }
  private place(a: Actor, t: number, dt: number) {
    const av = a.avatar; av.lipsync.feed(a.level, dt * 1000); av.clearBoneAdd(); if (a.bones) for (const k of Object.keys(a.bones) as BoneName[]) av.setBoneAdd(k, a.bones[k] ?? null); av.update(t, dt); if (a.forced && av.mouth) { av.mouth.set(a.forced); av.mouth.update(dt); }
    // the style morph: eases towards the target (a message's style is temporary: it comes in and goes back), the head pose of a わざ goes to the vertex shader
    a.style = this.reduced ? a.styleTo : lerpStyle(a.style, a.styleTo, 1 - Math.exp(-dt * 9)); patchStyle(av.root, a.su); const e = a.extra; setStyleUniforms(a.su, a.style, e?.head);
    // av.pose is the 2D chat's convention (y negative = up); the 3D scene is y up, so flip it. `extra` (dance / reaction / わざ) is already y up.
    const k = scaleOf(a.style); const b = av.pose; const s = a.slot.scale * k; const x = a.slot.x + b.x + (e?.x ?? 0) * a.slot.scale; const y = a.slot.y - b.y * s + (e?.y ?? 0) * s;
    const root = av.root; const pivot = root.children[0] as THREE.Group; const sx = (e?.sx ?? 1) * b.sx; const sy = (e?.sy ?? 1) * b.sy;
    root.position.set(x, y, a.slot.z); root.scale.set(s * sx, s * sy, s * sx); root.rotation.set(e?.bodyPitch ?? 0, a === this.self && this.plan ? selfYawAt(this.plan, this.turn) : a.slot.yaw, e?.bodyRoll ?? 0, 'YXZ');
    // skinned: the avatar's OWN pose (idle drift, talk sway, emote nod / tilt) already moved the head bone (avatar.update); only the extra (reaction / dance / waza: a nod of the whole figure, a spin) turns the pivot
    const hb = av.skinned ? ZERO_HEAD : b; const rot = hb.rot + (e?.rot ?? 0); pivot.rotation.set(hb.pitch + (e?.pitch ?? 0), hb.yaw + (e?.yaw ?? 0), -rot, 'YXZ');
    a.shadow.position.set(x, 0.002, a.slot.z); const lift = Math.max(0, e?.y ?? 0); a.shadow.scale.setScalar(s * Math.min(1.35, 0.8 + 0.2 * a.style.bodyW + 0.1 * a.style.bodyD) * (1 - Math.min(0.45, lift * 0.9)));
  }
  frame(t: number, dt: number) {
    if (!this.plan) return; const r = this.sr.renderer; this.aim(); const sc = this.sr.scene;
    const all = [...this.partners, ...(this.self ? [this.self] : [])]; const u0 = performance.now(); for (const a of all) this.place(a, t, dt); this.updMs = this.updMs * 0.9 + (performance.now() - u0) * 0.1;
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
      const key = `${m.who}:${m.kind}:${m.i}`; let sp = this.sprites.get(key);
      if (!sp) { sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: markTexture(m.kind), transparent: true, depthTest: false, depthWrite: false })); sp.renderOrder = 50; this.sprites.set(key, sp); }
      const sz0 = a.style.size; const s = a.slot.scale; const side = m.side ?? (m.i % 2 === 0 ? 1 : -1); const off = MARK_AT[m.kind]; const ground = m.kind === 'dust'; const ex = this.cam.matrixWorld.elements; const rx = ex[0], rz = ex[2]; const dx = off[0] * side * s * (0.7 + 0.3 * sz0); const py = ground ? a.slot.y + 0.05 * s : a.slot.y + (sz0 + off[1]) * s + (a.extra?.y ?? 0) * s; // beside the head on the SCREEN's side (the camera's right vector), whichever way the camera looks
      sp.position.set(a.slot.x + (a.extra?.x ?? 0) * s + rx * dx + rz * 0.0, py, a.slot.z + rz * dx + 0.0); const sz = 0.2 * s * m.k * off[2] * (m.size ?? 1) * (0.8 + 0.2 * sz0); sp.scale.set(sz, sz, 1); sp.material.rotation = off[3] * side; sc.add(sp); used.push(sp);
    }
    return used;
  }
  /** JS cost of one frame's avatar updates (the skeleton clips + head / bone layers + poses), smoothed ms */
  updMs = 0;
  info() { return this.sr.info(); }
  /** skinned avatars, their bone-texture bytes and the smoothed JS update cost (QA / lab read-out) */
  skin() { const all = [...this.partners, ...(this.self ? [this.self] : [])]; return { avatars: all.length, skinned: all.filter((a) => a.avatar.skinned).length, boneBytes: all.reduce((x, a) => x + a.avatar.boneBytes(), 0), bones: all.map((a) => a.avatar.rig?.skeleton.bones.length ?? 0), updateMs: +this.updMs.toFixed(3) }; }
  dispose() { for (const a of [...this.partners, ...(this.self ? [this.self] : [])]) a.avatar.dispose(); for (const sp of this.sprites.values()) sp.material.dispose(); this.shadowGeo.dispose(); this.shadowMat.dispose(); this.sr.dispose(); this.canvas.remove(); }
}
