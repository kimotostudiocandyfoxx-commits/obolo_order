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

/**
 * the face on a transparent canvas, 256 x 160, centred. Calm style after the forms the client liked (2026-12-17,
 * user-ref-liked-mercury-venus.png): two small dark dot eyes set wide with one small catch-light, a tiny smile,
 * soft rosy cheeks; every expression keeps those proportions.
 */
export function faceCanvas(e: Expr, light = false): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = 256; c.height = 160;
  const x = c.getContext('2d')!;
  const ink = light ? '#fff4e4' : '#2a1d17', EL = 78, ER = 178, EY = 70;
  for (const cx of [EL - 20, ER + 20]) { const g = x.createRadialGradient(cx, 100, 2, cx, 100, 26); g.addColorStop(0, 'rgba(240,120,130,0.6)'); g.addColorStop(1, 'rgba(240,120,130,0)'); x.fillStyle = g; x.beginPath(); x.ellipse(cx, 100, 26, 17, 0, 0, Math.PI * 2); x.fill(); }
  x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = ink; x.fillStyle = ink;
  const dotEye = (cx: number, big = 1) => {
    x.fillStyle = ink; x.beginPath(); x.ellipse(cx, EY, 11 * big, 13.5 * big, 0, 0, Math.PI * 2); x.fill();
    x.strokeStyle = 'rgba(255,246,236,0.7)'; x.lineWidth = 2; x.stroke(); x.strokeStyle = ink; // reads on dark palettes too
    x.fillStyle = light ? '#2a1d17' : '#fff'; x.beginPath(); x.arc(cx + 3.5 * big, EY - 5 * big, 3.6 * big, 0, Math.PI * 2); x.fill();
  };
  const arcEye = (cx: number, up: boolean) => { x.lineWidth = 5; x.beginPath(); if (up) x.arc(cx, EY + 8, 11, 1.15 * Math.PI, 1.85 * Math.PI); else x.arc(cx, EY - 4, 11, 0.15 * Math.PI, 0.85 * Math.PI); x.stroke(); };
  const smile = (w = 11) => { x.lineWidth = 4; x.beginPath(); x.arc(128, 90, w, 0.2 * Math.PI, 0.8 * Math.PI); x.stroke(); };
  const open = (w: number, h: number) => { x.fillStyle = '#b4424d'; x.beginPath(); x.moveTo(128 - w, 96); x.quadraticCurveTo(128, 96 + h * 2, 128 + w, 96); x.closePath(); x.fill(); x.strokeStyle = ink; x.lineWidth = 3.5; x.stroke(); };
  switch (e) {
    case 'normal': dotEye(EL); dotEye(ER); smile(); break;
    case 'happy': arcEye(EL, true); arcEye(ER, true); open(9, 7); break;
    case 'cheer': arcEye(EL, true); arcEye(ER, true); open(13, 11); break;
    case 'wow': dotEye(EL, 1.15); dotEye(ER, 1.15); x.lineWidth = 3.5; x.beginPath(); x.ellipse(128, 100, 6, 7.5, 0, 0, Math.PI * 2); x.stroke(); break;
    case 'sleepy': arcEye(EL, false); arcEye(ER, false); smile(8); break;
    case 'effort': x.lineWidth = 5; for (const [cx, d] of [[EL, 1], [ER, -1]] as const) { x.beginPath(); x.moveTo(cx - 10 * d, EY - 8); x.lineTo(cx + 9 * d, EY); x.lineTo(cx - 10 * d, EY + 8); x.stroke(); } x.lineWidth = 4; x.beginPath(); x.moveTo(118, 96); x.quadraticCurveTo(128, 90, 138, 96); x.stroke(); break;
  }
  return c;
}

/** one CanvasTexture per expression, shared by every Bati and every form */
const faceTex = new Map<string, THREE.CanvasTexture>();
/** light = cream lines for the dark palettes (night): the dot eyes stay readable */
export function faceTexture(e: Expr, light = false) {
  let t = faceTex.get(e + light);
  if (!t) { t = new THREE.CanvasTexture(faceCanvas(e, light)); t.colorSpace = THREE.SRGBColorSpace; faceTex.set(e + light, t); }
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
/** soft (0..1) pulls the painted light/dark range together: glossy Tripo paint (clam, UFO) reads as soft painted slime */
export function paletteMaterial(m: THREE.Material, soft = 0, keepInk = true) {
  const old = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    old.call(m, sh, r);
    sh.uniforms.uPal = PALETTE_UNIFORM;
    sh.fragmentShader = 'uniform vec3 uPal[3];\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { float l = clamp(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)) * 1.6, 0.0, 1.0); l = mix(l, 0.42 + 0.4 * smoothstep(0.0, 1.0, l), ${soft.toFixed(3)});
        vec3 g = l < 0.5 ? mix(uPal[0], uPal[1], l * 2.0) : mix(uPal[1], uPal[2], (l - 0.5) * 2.0);
        // night ink (the Pluto wings: dark, blue-dominant paint) stays ink, every other paint takes the palette
        float ink = step(diffuseColor.r + 0.04, diffuseColor.b) * step(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)), 0.22);
        diffuseColor.rgb = mix(g, diffuseColor.rgb, ink * ${keepInk ? '1.0' : '0.0'}); }`);
  };
  m.customProgramCacheKey = () => `pal${soft}${keepInk}`;
  m.needsUpdate = true;
  return m;
}

/** the uchiwa face (drawn in code; the word with the real font), 512 px */
let fontReady: Promise<void> | null = null;
export function loadUchiwaFont(url: string) {
  fontReady ??= new FontFace('MochiyLab', `url(${url})`).load().then((f) => { (document.fonts as unknown as { add: (f: FontFace) => void }).add(f); }).catch(() => undefined);
  return fontReady;
}
/** idol-support (oshi-katsu) phrases around the favourite thing; {w} = the favourite word. Two lines each. */
export const UCHIWA_PHRASES: [string, string][] = [['{w}', 'LOVE♡'], ['こっち', '向いて♡'], ['ファンサ', 'して！'], ['{w}', '大好き！'], ['推しは', '{w}'], ['{w}', '最高！']];
/** a few bright fan colours (the background); the lettering is white with a dark outline and a drop shadow */
const FAN_BG = ['#ff6fa8', '#4f8ff0', '#ffb43a', '#9a6ff0', '#3fc49a', '#ff7a5a'];
const star = (x: CanvasRenderingContext2D, cx: number, cy: number, r: number) => { x.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, rr = k % 2 ? r * 0.45 : r; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } x.closePath(); };
const heart = (x: CanvasRenderingContext2D, cx: number, cy: number, r: number) => { x.beginPath(); x.moveTo(cx, cy + r * 0.9); x.bezierCurveTo(cx - r * 1.4, cy - r * 0.1, cx - r * 0.6, cy - r * 1.1, cx, cy - r * 0.35); x.bezierCurveTo(cx + r * 0.6, cy - r * 1.1, cx + r * 1.4, cy - r * 0.1, cx, cy + r * 0.9); x.closePath(); };
/**
 * the idol uchiwa face (client 2026-12-17: "like supporting an idol"): a bright fan with painted stripes, stars, hearts
 * and glitter dabs (paint, no glow), a small sticker of the favourite thing, and two lines of BIG lettering
 * (the real OFL font, white fill, dark outline, drop shadow). 512 px, round-ish uchiwa shape.
 */
export async function uchiwaTexture(iconUrl: string, word: string, rim: string, phrase = 0) {
  await fontReady;
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d')!, cx = S / 2, R = S / 2 - 6;
  const bg = FAN_BG[phrase % FAN_BG.length] ?? rim;
  x.save(); x.beginPath(); x.ellipse(cx, cx, R, R * 0.96, 0, 0, Math.PI * 2); x.closePath(); x.fillStyle = bg; x.fill(); x.clip();
  // sunburst stripes, lighter
  x.fillStyle = 'rgba(255,255,255,0.22)';
  for (let k = 0; k < 16; k += 2) { const a0 = (k / 16) * Math.PI * 2, a1 = ((k + 1) / 16) * Math.PI * 2; x.beginPath(); x.moveTo(cx, cx); x.arc(cx, cx, R * 1.5, a0, a1); x.closePath(); x.fill(); }
  // an inner pale band near the rim + polka glitter dabs
  x.lineWidth = 18; x.strokeStyle = 'rgba(255,255,255,0.55)'; x.beginPath(); x.ellipse(cx, cx, R - 22, R * 0.96 - 22, 0, 0, Math.PI * 2); x.stroke();
  let seed = 7 + phrase * 13; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 70; k++) { const a = rnd() * Math.PI * 2, r = R * (0.3 + 0.68 * rnd()); x.fillStyle = ['#fff6a8', '#ffffff', '#ffd1ec', '#c8f4ff'][k % 4]; x.globalAlpha = 0.85; x.beginPath(); x.arc(cx + Math.cos(a) * r, cx + Math.sin(a) * r, 2 + rnd() * 4, 0, Math.PI * 2); x.fill(); }
  x.globalAlpha = 1;
  x.lineWidth = 4; x.strokeStyle = '#4a2a22';
  for (const [px, py, r] of [[96, 120, 30], [420, 150, 24], [80, 380, 22], [430, 400, 30]] as const) { star(x, px, py, r); x.fillStyle = '#fff36a'; x.fill(); x.stroke(); }
  for (const [px, py, r] of [[150, 70, 20], [360, 66, 22], [250, 462, 18]] as const) { heart(x, px, py, r); x.fillStyle = '#ff4f8a'; x.fill(); x.stroke(); }
  x.restore();
  x.lineWidth = 8; x.strokeStyle = '#4a2a22'; x.beginPath(); x.ellipse(cx, cx, R - 3, R * 0.96 - 3, 0, 0, Math.PI * 2); x.stroke();
  // the favourite thing, a small sticker at the top
  const img = await new Promise<HTMLImageElement | null>((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = iconUrl; });
  if (img) { const k = Math.min(130 / img.width, 100 / img.height), w = img.width * k, h = img.height * k; x.fillStyle = '#fffaf2'; x.strokeStyle = '#4a2a22'; x.lineWidth = 5; x.beginPath(); x.ellipse(cx, 100, w / 2 + 16, h / 2 + 12, 0, 0, Math.PI * 2); x.fill(); x.stroke(); x.drawImage(img, cx - w / 2, 100 - h / 2, w, h); }
  // two lines of big lettering
  const lines = (UCHIWA_PHRASES[phrase % UCHIWA_PHRASES.length] ?? UCHIWA_PHRASES[0]).map((l) => l.replace('{w}', word));
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  lines.forEach((t, i) => {
    let size = 120; x.font = `${size}px MochiyLab, sans-serif`;
    while (x.measureText(t).width > 400 && size > 50) { size -= 4; x.font = `${size}px MochiyLab, sans-serif`; }
    const ty = 250 + i * 128;
    x.fillStyle = 'rgba(60,20,40,0.55)'; x.fillText(t, cx + 7, ty + 8); // drop shadow
    x.lineWidth = 22; x.strokeStyle = '#4a2a22'; x.strokeText(t, cx, ty);
    x.lineWidth = 10; x.strokeStyle = i ? '#ffe45a' : '#ffffff'; x.strokeText(t, cx, ty);
    x.fillStyle = i ? '#ff3f7a' : bg; x.fillText(t, cx, ty);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
export const FAVS: { id: string; word: string; icon: string; rim: string }[] = [
  { id: 'takoyaki', word: 'たこ焼き', icon: '/lab/planet-mini/fav/takoyaki.webp', rim: '#e0607e' },
  { id: 'soccer', word: 'サッカー', icon: '/lab/planet-mini/fav/soccer.webp', rim: '#3f7fd0' },
  { id: 'ramen', word: 'ラーメン', icon: '/lab/planet-mini/fav/ramen.webp', rim: '#e08a2e' },
  { id: 'cat', word: 'ねこ', icon: '/lab/planet-mini/fav/cat.webp', rim: '#8a62c8' },
];
