/**
 * Bati the shape-shifting partner (design/spec/planet-mini-redesign.md, bati-partner-migration.md): the pieces shared
 * by every form and every member, all made in code (0 yen per member):
 *  - the face: ONE painted face style drawn on a canvas, 6 expressions, put on each form as a decal;
 *  - the palette: the member's colour as a 3-stop gradient map over the painted (neutral rose) body texture;
 *  - the oshi-katsu uchiwa: the favourite thing's sticker + the word lettered with a real font (OFL Mochiy Pop One).
 */
import * as THREE from 'three';

export type Expr = 'normal' | 'happy' | 'wow' | 'sleepy' | 'effort' | 'cheer';
export const EXPRS: Expr[] = ['normal', 'happy', 'wow', 'sleepy', 'effort', 'cheer'];

/** the face on a transparent canvas (eyes with a catch-light, blush, the ω mouth); 256 x 160, centred */
export function faceCanvas(e: Expr): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = 256; c.height = 160;
  const x = c.getContext('2d')!;
  const ink = '#2a1d17';
  x.fillStyle = 'rgba(240,120,130,0.55)';
  for (const cx of [44, 212]) { x.beginPath(); x.ellipse(cx, 102, 30, 18, 0, 0, Math.PI * 2); x.fill(); }
  x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = ink; x.fillStyle = ink;
  const openEye = (cx: number, big = 1) => {
    x.fillStyle = ink; x.beginPath(); x.ellipse(cx, 72, 17 * big, 21 * big, 0, 0, Math.PI * 2); x.fill(); x.strokeStyle = 'rgba(255,246,236,0.85)'; x.lineWidth = 3; x.stroke(); x.strokeStyle = ink; // a thin light rim: the eyes read on dark palettes too
    x.fillStyle = '#fff'; x.beginPath(); x.arc(cx + 5 * big, 63, 6 * big, 0, Math.PI * 2); x.fill(); x.beginPath(); x.arc(cx - 6, 81, 2.5, 0, Math.PI * 2); x.fill();
  };
  const arcEye = (cx: number, up: boolean) => { x.lineWidth = 7; x.beginPath(); if (up) x.arc(cx, 82, 16, 1.15 * Math.PI, 1.85 * Math.PI); else x.arc(cx, 66, 16, 0.15 * Math.PI, 0.85 * Math.PI); x.stroke(); };
  const omega = (open = false) => {
    x.lineWidth = 6; x.beginPath(); x.arc(116, 104, 12, 0.05 * Math.PI, 0.95 * Math.PI); x.stroke(); x.beginPath(); x.arc(140, 104, 12, 0.05 * Math.PI, 0.95 * Math.PI); x.stroke();
    if (open) { x.fillStyle = '#b4424d'; x.beginPath(); x.ellipse(128, 120, 12, 9, 0, 0, Math.PI); x.fill(); x.strokeStyle = ink; x.lineWidth = 4; x.stroke(); }
  };
  switch (e) {
    case 'normal': openEye(84); openEye(172); omega(); break;
    case 'happy': arcEye(84, true); arcEye(172, true); omega(true); break;
    case 'cheer': arcEye(84, true); arcEye(172, true); x.fillStyle = '#b4424d'; x.beginPath(); x.ellipse(128, 108, 20, 16, 0, 0, Math.PI); x.fill(); x.lineWidth = 5; x.stroke(); break;
    case 'wow': openEye(84, 1.15); openEye(172, 1.15); x.lineWidth = 5; x.beginPath(); x.ellipse(128, 114, 8, 10, 0, 0, Math.PI * 2); x.stroke(); break;
    case 'sleepy': arcEye(84, false); arcEye(172, false); omega(); x.fillStyle = 'rgba(200,230,255,0.8)'; x.strokeStyle = ink; x.lineWidth = 3; x.beginPath(); x.arc(160, 118, 9, 0, Math.PI * 2); x.fill(); x.stroke(); break;
    case 'effort': x.lineWidth = 7; for (const [cx, d] of [[84, 1], [172, -1]] as const) { x.beginPath(); x.moveTo(cx - 14 * d, 62); x.lineTo(cx + 12 * d, 72); x.lineTo(cx - 14 * d, 82); x.stroke(); } x.lineWidth = 6; x.beginPath(); x.moveTo(112, 110); x.quadraticCurveTo(128, 102, 144, 110); x.stroke(); break;
  }
  return c;
}

/** one CanvasTexture per expression, shared by every Bati and every form */
const faceTex = new Map<Expr, THREE.CanvasTexture>();
export function faceTexture(e: Expr) {
  let t = faceTex.get(e);
  if (!t) { t = new THREE.CanvasTexture(faceCanvas(e)); t.colorSpace = THREE.SRGBColorSpace; faceTex.set(e, t); }
  return t;
}

/** the 12 palettes of the picker: [shadow, body, light] (a gradient map over the painted body's luminance) */
export const PALETTES: Record<string, [string, string, string]> = {
  rose: ['#b8505a', '#f0959a', '#ffe4d6'], peach: ['#c76a45', '#f7b08a', '#fff0dc'], lemon: ['#c09a2a', '#f3d86a', '#fffbe0'],
  mint: ['#4f9a6e', '#9fdbb0', '#f2fff0'], sky: ['#4a7fc0', '#9cc8f0', '#f0f8ff'], lilac: ['#7a5fb5', '#c3a8ec', '#f8f0ff'],
  night: ['#1d2457', '#3d4c9c', '#9fb4f0'], forest: ['#2f5a3a', '#5f9a5e', '#d8f0c0'], cocoa: ['#5a3a2a', '#a8735a', '#f5dcc4'],
  snow: ['#8a94a8', '#d8dde8', '#ffffff'], sunset: ['#7a2f6a', '#f08a5a', '#ffe08a'], aurora: ['#245a6a', '#5ad0b0', '#e0a8f8'],
};
export const PALETTE_UNIFORM = { value: [new THREE.Color(), new THREE.Color(), new THREE.Color()] };
export function setPalette(id: string) {
  const p = PALETTES[id] ?? PALETTES.rose;
  p.forEach((h, i) => PALETTE_UNIFORM.value[i].set(h).convertSRGBToLinear());
}
setPalette('rose');

/** patch a body material: its painted colours become the member's palette (by luminance, so the brush marks stay) */
export function paletteMaterial(m: THREE.Material) {
  const old = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    old.call(m, sh, r);
    sh.uniforms.uPal = PALETTE_UNIFORM;
    sh.fragmentShader = 'uniform vec3 uPal[3];\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { float l = clamp(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)) * 1.6, 0.0, 1.0);
        vec3 g = l < 0.5 ? mix(uPal[0], uPal[1], l * 2.0) : mix(uPal[1], uPal[2], (l - 0.5) * 2.0);
        // night ink (the Pluto wings: dark, blue-dominant paint) stays ink, every other paint takes the palette
        float ink = step(diffuseColor.r + 0.04, diffuseColor.b) * step(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)), 0.22);
        diffuseColor.rgb = mix(g, diffuseColor.rgb, ink); }`);
  };
  m.needsUpdate = true;
  return m;
}

/** the uchiwa face (drawn in code; the word with the real font), 512 px */
let fontReady: Promise<void> | null = null;
export function loadUchiwaFont(url: string) {
  fontReady ??= new FontFace('MochiyLab', `url(${url})`).load().then((f) => { (document.fonts as unknown as { add: (f: FontFace) => void }).add(f); }).catch(() => undefined);
  return fontReady;
}
export async function uchiwaTexture(iconUrl: string, word: string, rim: string) {
  await fontReady;
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d')!, cx = S / 2, R = S / 2 - 8, r2 = R - 26;
  x.fillStyle = rim; x.beginPath(); x.arc(cx, cx, R, 0, Math.PI * 2); x.fill(); x.lineWidth = 6; x.strokeStyle = '#5a3a2a'; x.stroke();
  x.fillStyle = '#fffaf2'; x.beginPath(); x.arc(cx, cx, r2, 0, Math.PI * 2); x.fill();
  const img = await new Promise<HTMLImageElement | null>((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = iconUrl; });
  if (img) { const k = Math.min((r2 * 1.25) / img.width, (r2 * 0.95) / img.height); x.drawImage(img, cx - (img.width * k) / 2, cx - r2 * 0.88, img.width * k, img.height * k); }
  const size = word.length <= 3 ? 92 : word.length <= 4 ? 76 : 62;
  x.font = `${size}px MochiyLab, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  const ty = cx + r2 * 0.45;
  x.lineJoin = 'round'; x.lineWidth = 16; x.strokeStyle = '#fff'; x.strokeText(word, cx, ty);
  x.lineWidth = 5; x.strokeStyle = '#4a2a22'; x.strokeText(word, cx, ty);
  x.fillStyle = rim; x.fillText(word, cx, ty);
  x.fillStyle = '#fff'; for (const a of [-2.6, 0.35]) { const px = cx + Math.cos(a) * (R - 13), py = cx + Math.sin(a) * (R - 13); x.beginPath(); x.arc(px, py, 7, 0, Math.PI * 2); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export const FAVS: { id: string; word: string; icon: string; rim: string }[] = [
  { id: 'takoyaki', word: 'たこ焼き', icon: '/lab/planet-mini/fav/takoyaki.webp', rim: '#e0607e' },
  { id: 'soccer', word: 'サッカー', icon: '/lab/planet-mini/fav/soccer.webp', rim: '#3f7fd0' },
  { id: 'ramen', word: 'ラーメン', icon: '/lab/planet-mini/fav/ramen.webp', rim: '#e08a2e' },
  { id: 'cat', word: 'ねこ', icon: '/lab/planet-mini/fav/cat.webp', rim: '#8a62c8' },
];
