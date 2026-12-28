// Chat 3D spike (CHAT-3D.md): mouth states for the profile models without touching their loaders or shaders.
// The baked ω of dog / cat / human sits in the albedo atlas (a jigsaw of small islands, so UV-space overlays are not safe: other islands would receive the glyph).
// Instead the glyph is a planar decal in OBJECT space: the fragment shader gets the object-space position and normal (two extra varyings added by patching the shader strings),
// maps them into the ω's frame (centre, half width hw, rotation from mouth.json) and draws the state glyph from a tiny procedural atlas (3 cells x 360x240 px, RGB = ink / interior / tongue coverage, opaque like the other textures).
// The baked ω is erased where it is ink (texel darker than the flat skin colour) by the amount 1 - weight(closed); weight(closed) = 1 skips everything (the baked ω is the closed state).
import * as THREE from 'three';

export const MOUTH_STATES = ['closed', 'small', 'wide', 'smile'] as const;
export type MouthState = (typeof MOUTH_STATES)[number];
/** glyph box in units of the ω's half width hw: x -1.8..1.8, y +0.7 (top) .. -1.7 (bottom), y up. Every model's ω is 2 hw wide and ~0.6 hw tall (measured: hh / hw = 0.29 on dog, cat, human). */
export const GLYPH = { w: 3.6, top: 0.7, bottom: -1.7, px: 100 } as const;
export type MouthCalibJson = { centre: [number, number, number]; hw: number; hh: number; rot: number; ink: [number, number, number]; fill: [number, number, number] };

/** paints the 3 open states (small, wide, smile) in one opaque RGB canvas: R = ink line coverage, G = interior, B = tongue */
export function paintMouthAtlas(): HTMLCanvasElement {
  const cw = GLYPH.w * GLYPH.px, ch = (GLYPH.top - GLYPH.bottom) * GLYPH.px, W = cw * 3;
  const layers = [0, 1, 2].map(() => { const c = document.createElement('canvas'); c.width = W; c.height = ch; const g = c.getContext('2d', { willReadFrequently: true })!; g.fillStyle = '#000'; g.fillRect(0, 0, W, ch); return g; });
  const P = GLYPH.px, X = (cell: number, x: number) => cell * cw + (x + GLYPH.w / 2) * P, Y = (y: number) => (GLYPH.top - y) * P;
  const LW = 0.085 * P; // ink line width: the baked ω line is 0.07-0.09 hw thick
  const path = (cell: number, pts: (string | number)[][]) => { const p = new Path2D(); for (const s of pts) { const c = s[0] as string, n = s.slice(1) as number[]; if (c === 'M') p.moveTo(X(cell, n[0]), Y(n[1])); else if (c === 'Q') p.quadraticCurveTo(X(cell, n[0]), Y(n[1]), X(cell, n[2]), Y(n[3])); else if (c === 'C') p.bezierCurveTo(X(cell, n[0]), Y(n[1]), X(cell, n[2]), Y(n[3]), X(cell, n[4]), Y(n[5])); else if (c === 'Z') p.closePath(); } return p; };
  const draw = (cell: number, outline: Path2D, tongue: [number, number, number, number] | null) => {
    const [ink, inner, tong] = layers; for (const g of layers) { g.lineJoin = 'round'; g.lineCap = 'round'; g.fillStyle = '#fff'; g.strokeStyle = '#fff'; }
    inner.fill(outline);
    if (tongue) { tong.save(); tong.clip(outline); tong.beginPath(); tong.ellipse(X(cell, tongue[0]), Y(tongue[1]), tongue[2] * P, tongue[3] * P, 0, 0, Math.PI * 2); tong.fill(); tong.restore(); }
    ink.lineWidth = LW; ink.stroke(outline);
  };
  // 0 small open: a small round "o"
  { const p = new Path2D(); p.ellipse(X(0, 0), Y(-0.3), 0.29 * P, 0.34 * P, 0, 0, Math.PI * 2); draw(0, p, null); }
  // 1 wide open: "あ", arched top lip, round bottom, tongue
  draw(1, path(1, [['M', -0.64, -0.1], ['Q', 0, 0.06, 0.64, -0.1], ['C', 0.66, -0.7, 0.34, -1.12, 0, -1.12], ['C', -0.34, -1.12, -0.66, -0.7, -0.64, -0.1], ['Z']]), [0, -0.98, 0.4, 0.26]);
  // 2 smile / happy: a wide "D" laid on its back (flat-ish top, deep bowl), tongue, corner ticks
  draw(2, path(2, [['M', -0.98, -0.02], ['Q', 0, 0.16, 0.98, -0.02], ['C', 0.9, -0.85, 0.45, -1.28, 0, -1.28], ['C', -0.45, -1.28, -0.9, -0.85, -0.98, -0.02], ['Z']]), [0, -1.12, 0.46, 0.28]);
  { const ink = layers[0]; ink.lineWidth = LW * 0.8; for (const s of [-1, 1]) { ink.beginPath(); ink.moveTo(X(2, s * 1.1), Y(-0.02)); ink.quadraticCurveTo(X(2, s * 1.2), Y(0.12), X(2, s * 1.14), Y(0.26)); ink.stroke(); } }
  const out = document.createElement('canvas'); out.width = W; out.height = ch; const og = out.getContext('2d')!; const img = og.createImageData(W, ch);
  const d = layers.map((g) => g.getImageData(0, 0, W, ch).data);
  for (let i = 0; i < W * ch; i++) { img.data[i * 4] = d[0][i * 4]; img.data[i * 4 + 1] = d[1][i * 4]; img.data[i * 4 + 2] = d[2][i * 4]; img.data[i * 4 + 3] = 255; }
  og.putImageData(img, 0, 0); return out;
}

const GLSL_FRAG_DECL = /* glsl */ `
varying vec3 vMoP; varying vec3 vMoN;
uniform sampler2D uMoAtlas; uniform vec3 uMoW; uniform float uMoE, uMoOn, uMoHw, uMoHh; uniform vec2 uMoCtr, uMoRot; uniform vec3 uMoFlat, uMoInk, uMoInt, uMoTong;
`;
const GLSL_BLOCK = /* glsl */ `
  vec3 oc = c * sh;
  if (uMoOn > 0.5 && uMoE > 0.002 && vMoN.z > 0.25) {
    vec2 d = (vMoP.xy - uMoCtr) / uMoHw; d = vec2(uMoRot.x * d.x + uMoRot.y * d.y, -uMoRot.y * d.x + uMoRot.x * d.y);
    if (abs(d.x) < 1.8 && d.y < 0.7 && d.y > -1.7) {
      if (abs(d.x) < 1.3 && abs(d.y) < uMoHh * 1.7) { float dc = length(uMoFlat * sh - oc); oc = mix(oc, uMoFlat * sh, smoothstep(0.012, 0.07, dc) * uMoE); }
      vec2 g = vec2((d.x + 1.8) / 3.6, (0.7 - d.y) / 2.4); g = clamp(g, vec2(0.004), vec2(0.996));
      vec3 a = texture2D(uMoAtlas, vec2(g.x / 3.0, g.y)).rgb * uMoW.x + texture2D(uMoAtlas, vec2((g.x + 1.0) / 3.0, g.y)).rgb * uMoW.y + texture2D(uMoAtlas, vec2((g.x + 2.0) / 3.0, g.y)).rgb * uMoW.z;
      oc = mix(oc, uMoInt * sh, a.g); oc = mix(oc, uMoTong * sh, a.b); oc = mix(oc, uMoInk * sh, a.r);
    }
  }
  gl_FragColor = vec4(oc, 1.0);`;

export type MouthDecal = {
  /** weights of closed / small / wide / smile (sum 1); closed = 1 shows the baked ω untouched */
  setWeights(w: [number, number, number, number]): void;
  /** ink colour (sRGB 0..1) and the flat skin colour used to erase the baked ω (human: follows the skin tone) */
  setColours(c: { ink?: [number, number, number]; flat?: [number, number, number] }): void;
  dispose(): void;
};
const byte3 = (a: number[]): [number, number, number] => [a[0] / 255, a[1] / 255, a[2] / 255];
let sharedAtlas: THREE.CanvasTexture | null = null;
export const mouthAtlasTexture = () => (sharedAtlas ??= (() => { const t = new THREE.CanvasTexture(paintMouthAtlas()); t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; })());

/** patches a ShaderMaterial of the animal / human loaders (their fragment shader ends with `gl_FragColor = vec4(c * sh, 1.0);` and `varying vec2 vUv` ...): additive, same file untouched */
export function installMouth(mat: THREE.ShaderMaterial, cal: MouthCalibJson): MouthDecal {
  if (!mat.fragmentShader.includes('gl_FragColor = vec4(c * sh, 1.0);') || !mat.vertexShader.includes('gl_Position =')) throw new Error('chat3d: unexpected profile shader, cannot install the mouth decal');
  let f = mat.fragmentShader, v = mat.vertexShader;
  f = f.replace(/precision highp float;/, (m) => m + GLSL_FRAG_DECL).replace('gl_FragColor = vec4(c * sh, 1.0);', GLSL_BLOCK);
  v = 'varying vec3 vMoP; varying vec3 vMoN;\n' + v.replace('gl_Position =', 'vMoP = position; vMoN = normal; gl_Position =');
  if (!f.includes('vMoP')) f = GLSL_FRAG_DECL + f;
  mat.fragmentShader = f; mat.vertexShader = v;
  const u = mat.uniforms; const flat = byte3(cal.fill);
  Object.assign(u, {
    uMoAtlas: { value: mouthAtlasTexture() }, uMoW: { value: new THREE.Vector3() }, uMoE: { value: 0 }, uMoOn: { value: 1 }, uMoHw: { value: cal.hw }, uMoHh: { value: cal.hh / cal.hw },
    uMoCtr: { value: new THREE.Vector2(cal.centre[0], cal.centre[1]) }, uMoRot: { value: new THREE.Vector2(Math.cos(cal.rot), Math.sin(cal.rot)) },
    uMoFlat: { value: new THREE.Vector3(...flat) }, uMoInk: { value: new THREE.Vector3(...byte3(cal.ink)) }, uMoInt: { value: new THREE.Vector3(0.38, 0.13, 0.15) }, uMoTong: { value: new THREE.Vector3(0.9, 0.43, 0.48) },
  });
  mat.needsUpdate = true;
  return {
    setWeights(w) { u.uMoW.value.set(w[1], w[2], w[3]); u.uMoE.value = Math.min(1, Math.max(0, 1 - w[0])); },
    setColours(c) { if (c.ink) u.uMoInk.value.set(...c.ink); if (c.flat) u.uMoFlat.value.set(...c.flat); },
    dispose() { /* the atlas is shared and lives as long as the page */ },
  };
}

/** cross-fades the 4 state weights towards a target state (exponential approach, `rate` per second): the same weights drive the shader and the lab's read-out */
export class MouthDriver {
  w: [number, number, number, number] = [1, 0, 0, 0];
  target: MouthState = 'closed';
  constructor(private decal: MouthDecal | null, public rate = 30) {}
  set(state: MouthState) { this.target = state; }
  update(dt: number) {
    const k = 1 - Math.exp(-this.rate * dt), ti = MOUTH_STATES.indexOf(this.target);
    for (let i = 0; i < 4; i++) this.w[i] += ((i === ti ? 1 : 0) - this.w[i]) * k;
    // sharpen: a cross-fade of two glyphs (or glyph and baked ω) is a grey smear for a few frames, so only the middle of the fade is blended (smoothstep 0.25..0.75)
    const sh = this.w.map((x) => { const u = Math.min(1, Math.max(0, (x - 0.25) / 0.5)); return u * u * (3 - 2 * u); }); const s = sh[0] + sh[1] + sh[2] + sh[3] || 1; const n = sh.map((x) => x / s) as [number, number, number, number];
    if (n[0] > 0.995) n[0] = 1;
    this.decal?.setWeights(n);
    return n;
  }
}
