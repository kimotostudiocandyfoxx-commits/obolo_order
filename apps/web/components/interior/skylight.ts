import * as THREE from 'three';
import { C, canvas, rng, stroke, tex } from './paint';
import { INK, brushFlow, inkLine } from './paintBrush';
import { HI_W, LATCH_H, createSkyFx, portholeHi, skyTexHi } from './skylightHi';

/**
 * The oshi room's skylight (the top-floor way out): a round window set in the dome, with two glazed sashes that swing open outward for the
 * exit cinematic (owner 12/19). One mesh, one draw (it replaced the old single window card): the frame + the view behind it, and the two
 * sashes, whose vertices turn round their outer hinges in the vertex shader (uOpen 0..1). Its own 1024 x 512 canvas texture.
 *
 * Placement (fixes the window cut off at its top): centred in the dome's far slope LOW enough that the whole disc stays in front of the
 * dome (the old card stood partly behind the dome surface, which hid its top), see roomScene SKY.
 */
export const SKY_R = 1.45;
const IN_R = 1.12;

function skyTex() {
  const [c, g] = canvas(1024, 512);
  const R = rng(61);
  // cell A (0..512): the view (sky, clouds, hills, a far tree) inside the wooden ring; outside the ring transparent
  g.save();
  g.beginPath();
  g.arc(256, 256, 206, 0, Math.PI * 2);
  g.clip();
  const sk = g.createLinearGradient(0, 50, 0, 460);
  sk.addColorStop(0, '#86bdf2');
  sk.addColorStop(0.6, '#cfe0f6');
  sk.addColorStop(1, '#fde3c6');
  g.fillStyle = sk;
  g.fillRect(0, 0, 512, 512);
  brushFlow(g, 512, 300, { n: 160, seed: 62, len: [20, 50], wid: [5, 10], angle: (x, y) => 0.25 * Math.sin(x * 0.02 + y * 0.03), light: 'rgba(255,255,255,1)', dark: 'rgba(120,170,230,1)', a: 0.18 });
  for (let i = 0; i < 5; i++) {
    const x = 90 + R() * 330, y = 120 + R() * 100;
    for (let k = 0; k < 5; k++) {
      g.fillStyle = k % 2 ? '#ffffff' : '#f5f1ff';
      g.beginPath();
      g.arc(x + k * 20 - 40, y + Math.sin(k * 1.7) * 7, 20 + R() * 10, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.fillStyle = '#b6e462';
  g.beginPath();
  g.ellipse(150, 480, 300, 140, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = C.grass;
  g.beginPath();
  g.ellipse(410, 505, 280, 150, 0, 0, Math.PI * 2);
  g.fill();
  brushFlow(g, 512, 140, { n: 120, seed: 63, len: [12, 30], wid: [4, 8], angle: () => -0.2, light: 'rgba(220,245,150,1)', dark: 'rgba(80,150,60,1)', a: 0.3, y0: 370 });
  g.fillStyle = '#9a6a40';
  g.fillRect(350, 318, 12, 50);
  g.fillStyle = C.leaf1;
  g.beginPath();
  g.arc(356, 306, 38, 0, Math.PI * 2);
  g.fill();
  g.restore();
  // the ring: honey wood with grain, ink rims, pegs, ivy
  g.save();
  g.beginPath();
  g.arc(256, 256, 250, 0, Math.PI * 2);
  g.arc(256, 256, 200, 0, Math.PI * 2, true);
  g.clip();
  g.fillStyle = '#b07038';
  g.fillRect(0, 0, 512, 512);
  brushFlow(g, 512, 512, { n: 420, seed: 64, len: [16, 40], wid: [3, 7], angle: (x, y) => Math.atan2(y - 256, x - 256) + Math.PI / 2, light: 'rgba(240,196,130,1)', dark: 'rgba(100,55,22,1)', a: 0.35 });
  g.fillStyle = 'rgba(255,226,170,.35)';
  g.beginPath();
  g.arc(256, 256, 238, Math.PI * 0.95, Math.PI * 1.65);
  g.arc(256, 256, 226, Math.PI * 1.65, Math.PI * 0.95, true);
  g.fill();
  g.restore();
  const ring = (r: number, w: number, sd: number) => inkLine(g, Array.from({ length: 56 }, (_, i) => { const a = (i / 56) * Math.PI * 2; return [256 + Math.cos(a) * r, 256 + Math.sin(a) * r] as [number, number]; }), w, sd, INK, true);
  ring(249, 6, 65);
  ring(201, 5, 66);
  for (const a of [0.25, 0.75, 1.25, 1.75]) {
    g.fillStyle = '#6e4122';
    g.beginPath();
    g.arc(256 + Math.cos(a * Math.PI) * 225, 256 + Math.sin(a * Math.PI) * 225, 7, 0, Math.PI * 2);
    g.fill();
  }
  // ivy over the top-left of the ring
  for (let i = 0; i < 16; i++) {
    const t = i / 15, a = Math.PI * (0.95 + t * 0.6);
    const x = 256 + Math.cos(a) * 236, y = 256 + Math.sin(a) * 236;
    stroke(g, x, y, 26, 12, a + (i % 2 ? 0.9 : -0.9), [C.leaf1, C.leaf2, C.leaf3][i % 3], 0.95);
  }
  // cells B (512..768) and C (768..1024): the left / right sash: a half disc of glass in a thin frame with one glazing bar
  for (const side of [-1, 1]) {
    const ox = side < 0 ? 512 : 768;
    g.save();
    g.beginPath();
    // the half disc: radius 206 (in the 512 scale: the sash cell is 256 wide = the half of a 512 disc)
    if (side < 0) g.arc(ox + 256, 256, 206, Math.PI / 2, Math.PI * 1.5);
    else g.arc(ox, 256, 206, -Math.PI / 2, Math.PI / 2);
    g.closePath();
    g.fillStyle = 'rgba(214,232,250,1)';
    g.fill();
    g.clip();
    // the glass: pale sky tint with soft streaks (opaque card: the view shows when the sashes open)
    const gl = g.createLinearGradient(ox, 50, ox + 256, 460);
    gl.addColorStop(0, '#cfe3f7');
    gl.addColorStop(1, '#eef3fb');
    g.fillStyle = gl;
    g.fillRect(ox, 0, 256, 512);
    brushFlow(g, 256, 512, { n: 60, seed: 70 + side, len: [40, 90], wid: [6, 12], angle: () => -0.8, light: 'rgba(255,255,255,1)', dark: 'rgba(170,200,235,1)', a: 0.35, x0: ox });
    stroke(g, ox + 128, 190, 150, 14, -0.8, 'rgba(255,255,255,.55)');
    g.restore();
    // the sash frame and its glazing bar
    const cx = side < 0 ? ox + 256 : ox;
    g.lineWidth = 16;
    g.strokeStyle = '#a8693a';
    g.beginPath();
    if (side < 0) g.arc(cx, 256, 198, Math.PI / 2, Math.PI * 1.5);
    else g.arc(cx, 256, 198, -Math.PI / 2, Math.PI / 2);
    g.stroke();
    g.fillStyle = '#a8693a';
    g.fillRect(side < 0 ? cx - 12 : cx, 52, 12, 408);
    g.fillRect(side < 0 ? ox + 50 : ox, 250, 206, 12);
    inkLine(g, Array.from({ length: 28 }, (_, i) => { const a = (side < 0 ? Math.PI / 2 : -Math.PI / 2) + (i / 27) * Math.PI; return [cx + Math.cos(a) * 206, 256 + Math.sin(a) * 206] as [number, number]; }), 4, 72 + side, INK);
    inkLine(g, [[side < 0 ? cx - 1 : cx + 1, 52], [side < 0 ? cx - 1 : cx + 1, 460]], 3, 74 + side, INK);
    // a little knob near the meeting edge
    g.fillStyle = C.gold;
    g.beginPath();
    g.arc(side < 0 ? cx - 26 : cx + 26, 300, 9, 0, Math.PI * 2);
    g.fill();
  }
  return tex(c, { mips: true });
}

/** `paint` (a planet's room theme, roomTheme.ts) may repaint the texture, given the Jupiter painter (Mercury: a brass porthole onto the sea) */
export function createSkylight(keep: <T extends { dispose(): void }>(x: T) => T, paint?: (base: () => THREE.Texture) => THREE.Texture, hi = false) {
  const pos: number[] = [], uv: number[] = [], sash: number[] = [], idx: number[] = [];
  // the old texture is 1024 wide (cells of 512 / 256 / 256); the new one 1280 (+ the latch cell)
  const U = hi ? 512 / HI_W : 0.5;
  const quad = (x0: number, x1: number, y0: number, y1: number, z: number, u0: number, u1: number, s: number, v0 = 0, v1 = 1) => {
    const b = pos.length / 3;
    pos.push(x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z);
    uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    sash.push(s, s, s, s);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  const S = SKY_R;
  quad(-S, S, -S, S, 0, 0, U, 0);
  // the sashes cover the opening (the ring's inside, radius 206/256 of S) just in front of the view
  const r = S * (206 / 256);
  quad(-S, 0, -S, S, 0.02, U, U * 1.5, -1);
  quad(0, S, -S, S, 0.02, U * 1.5, U * 2, 1);
  // new: the turn latch on the meeting line (it turns first, then swings away with the left sash)
  const latchY = -S * (24 / 256);
  const latchX = -0.12;
  if (hi) quad(latchX - LATCH_H, latchX + LATCH_H, latchY - LATCH_H, latchY + LATCH_H, 0.04, U * 2, 1, 2, 0.5, 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aSash', new THREE.Float32BufferAttribute(sash, 1));
  g.setIndex(idx);
  keep(g);
  // (Mercury's painter repaints Jupiter's window as a porthole; new: then clean porthole sashes, the clamp dogs and the shell rim)
  const t = keep(hi ? (paint ? portholeHi(paint(() => skyTexHi(true))) : skyTexHi()) : paint ? paint(skyTex) : skyTex());
  const uOpen = { value: 0 }, uHinge = { value: r }, uLatch = { value: 0 }, uLatchP = { value: new THREE.Vector2(latchX, latchY) };
  const mat = keep(new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide }));
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uOpen = uOpen;
    sh.uniforms.uHinge = uHinge;
    sh.uniforms.uLatch = uLatch;
    sh.uniforms.uLatchP = uLatchP;
    sh.uniforms.uIn = { value: hi ? 1 : 0 };
    sh.vertexShader = 'attribute float aSash;\nuniform float uOpen;\nuniform float uHinge;\nuniform float uLatch;\nuniform vec2 uLatchP;\nuniform float uIn;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
  float sa = aSash;
  if (sa > 1.5) {
    // the latch (on the left sash, its lever over the right one's keeper): turns round its own centre, then rides on the left sash
    vec2 q = transformed.xy - uLatchP;
    float c = cos(uLatch), s = sin(uLatch);
    transformed.xy = uLatchP + vec2(c * q.x - s * q.y, s * q.x + c * q.y);
    sa = -1.0;
  }
  if (sa != 0.0) {
    // turn round the outer hinge (x = sa * uHinge). Old: away from the room (-z), 1.95 rad (they vanish behind the painted view at once);
    // new (uIn = 1): INTO the room, 1.45 rad, so the swing is seen and the camera passes between the open sashes
    float th = uOpen * mix(1.95, 1.45, uIn);
    float dx = (transformed.x - sa * uHinge) * -sa;
    transformed.x = sa * uHinge - sa * dx * cos(th);
    transformed.z = transformed.z + mix(-1.0, 1.0, uIn) * dx * sin(th);
  }`,
    );
  };
  mat.customProgramCacheKey = () => (hi ? 'skylight-hi' : 'skylight');
  const mesh = new THREE.Mesh(g, mat);
  // new: the contact shadow, the light shafts and the drifting leaves / petals (one small transparent mesh riding on the window)
  const fx = hi ? createSkyFx(keep, S, r, !!paint) : null;
  if (fx) mesh.add(fx.mesh);
  return { mesh, uOpen, uLatch, inner: r, fx };
}
