/**
 * Bati the shape-shifting partner (design/spec/planet-mini-redesign.md, bati-partner-migration.md): the pieces shared
 * by every form and every member, all made in code (0 yen per member):
 *  - the face: ONE painted face style drawn on a canvas, 6 expressions, put on each form as a decal;
 *  - the palette: the member's colour as a 3-stop gradient map over the painted (neutral rose) body texture;
 *  - the oshi-katsu uchiwa: the favourite thing's sticker + ONLY the favourite word, big, in a plain bold font (OFL M PLUS Rounded 1c).
 */
import * as THREE from 'three';

export type Expr = 'normal' | 'happy' | 'wow' | 'sleepy' | 'effort' | 'cheer';
export const EXPRS: Expr[] = ['normal', 'happy', 'wow', 'sleepy', 'effort', 'cheer'];

/**
 * the face on a transparent canvas, 256 x 160, centred. Calm style after the forms the client liked (2026-12-17,
 * user-ref-liked-mercury-venus.png): two small dark dot eyes set wide with one small catch-light, a tiny smile,
 * soft rosy cheeks; every expression keeps those proportions.
 */
/** mouth 'catbig' (the default, owner 12/20): a cat-like ω about 15 % bigger; 'cat' the smaller one (owner 12/19); 'smile' the earlier arc;
 *  'open' a small open smile. ?batimouth=cat|catbig|smile overrides every Bati */
export type FaceMouth = 'smile' | 'open' | 'cat' | 'catbig';
const MOUTH_Q = typeof window !== 'undefined' ? (new URLSearchParams(window.location.search).get('batimouth') as FaceMouth | null) : null;
export function faceCanvas(e: Expr, light = false, mouth0: FaceMouth = 'catbig', smileK = 1): HTMLCanvasElement {
  const mouth = MOUTH_Q && mouth0 !== 'open' ? MOUTH_Q : mouth0;
  // drawn at 2x (512 x 320) for crisp eyes at 3/4 angles (client 2026-12-17: "blurry eyes"); same 256 x 160 design space
  const c = document.createElement('canvas'); c.width = 512; c.height = 320;
  const x = c.getContext('2d')!; x.scale(2, 2);
  // proportions after the Venus Bati's face (owner 12/19: the best one): round eyes with the light upper left, the mouth just under the
  // eye line, compact cheeks with a soft but visible edge, out and a little below the eyes
  const ink = light ? '#fff4e4' : '#2a1d17', EL = 78, ER = 178, EY = 70, MY = EY + 17;
  for (const cx of [EL - 22, ER + 22]) {
    const g = x.createRadialGradient(cx, EY + 16, 1, cx, EY + 16, 16);
    g.addColorStop(0, 'rgba(242,112,128,0.62)'); g.addColorStop(0.62, 'rgba(242,112,128,0.5)'); g.addColorStop(1, 'rgba(242,112,128,0)');
    x.fillStyle = g; x.save(); x.translate(cx, EY + 16); x.scale(1, 0.64); x.translate(-cx, -(EY + 16)); x.beginPath(); x.arc(cx, EY + 16, 16, 0, Math.PI * 2); x.fill(); x.restore();
  }
  x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = ink; x.fillStyle = ink;
  const dotEye = (cx: number, big = 1) => {
    x.fillStyle = ink; x.beginPath(); x.arc(cx, EY, 10 * big, 0, Math.PI * 2); x.fill();
    x.strokeStyle = 'rgba(255,246,236,0.7)'; x.lineWidth = 2; x.stroke(); x.strokeStyle = ink; // reads on dark palettes too
    x.fillStyle = light ? '#2a1d17' : '#fff'; x.beginPath(); x.arc(cx - 3.4 * big, EY - 3.6 * big, 3.3 * big, 0, Math.PI * 2); x.fill();
  };
  const arcEye = (cx: number, up: boolean) => { x.lineWidth = 5; x.beginPath(); if (up) x.arc(cx, EY + 8, 11, 1.15 * Math.PI, 1.85 * Math.PI); else x.arc(cx, EY - 4, 11, 0.15 * Math.PI, 0.85 * Math.PI); x.stroke(); };
  // the smile: its middle MY (just under the eye line, like Venus's), about a quarter of the eye spacing wide
  const smile = (w = 13) => { x.lineWidth = 4; x.beginPath(); x.arc(128, MY - w * 0.8, w, 0.22 * Math.PI, 0.78 * Math.PI); x.stroke(); };
  const cat = (w = 7, k = 1) => { x.lineWidth = 3.6 * k; x.beginPath(); x.arc(128 - w, MY - w * 0.55, w, 0.12 * Math.PI, 0.92 * Math.PI); x.stroke(); x.beginPath(); x.arc(128 + w, MY - w * 0.55, w, 0.08 * Math.PI, 0.88 * Math.PI); x.stroke(); };
  const open = (w: number, h: number) => { x.fillStyle = '#b4424d'; x.beginPath(); x.moveTo(128 - w, MY - 3); x.quadraticCurveTo(128, MY - 3 + h * 2, 128 + w, MY - 3); x.closePath(); x.fill(); x.strokeStyle = ink; x.lineWidth = 3.5; x.stroke(); };
  switch (e) {
    case 'normal': dotEye(EL); dotEye(ER); if (mouth === 'open') open(8, 6); else if (mouth === 'cat') cat(7 * smileK); else if (mouth === 'catbig') cat(7 * 1.15 * smileK, 1.15); else smile(13 * smileK); break;
    case 'happy': arcEye(EL, true); arcEye(ER, true); open(9, 7); break;
    case 'cheer': arcEye(EL, true); arcEye(ER, true); open(13, 11); break;
    case 'wow': dotEye(EL, 1.15); dotEye(ER, 1.15); x.lineWidth = 3.5; x.beginPath(); x.ellipse(128, 100, 6, 7.5, 0, 0, Math.PI * 2); x.stroke(); break;
    case 'sleepy': arcEye(EL, false); arcEye(ER, false); if (mouth === 'cat') cat(6); else if (mouth === 'catbig') cat(6.9, 1.15); else smile(10); break;
    case 'effort': x.lineWidth = 5; for (const [cx, d] of [[EL, 1], [ER, -1]] as const) { x.beginPath(); x.moveTo(cx - 10 * d, EY - 8); x.lineTo(cx + 9 * d, EY); x.lineTo(cx - 10 * d, EY + 8); x.stroke(); } x.lineWidth = 4; x.beginPath(); x.moveTo(118, 96); x.quadraticCurveTo(128, 90, 138, 96); x.stroke(); break;
  }
  return c;
}

/** one CanvasTexture per expression, shared by every Bati and every form */
const faceTex = new Map<string, THREE.CanvasTexture>();
/** light = cream lines for the dark palettes (night): the dot eyes stay readable */
export function faceTexture(e: Expr, light = false, mouth: FaceMouth = 'catbig', smileK = 1) {
  let t = faceTex.get(e + light + mouth + smileK);
  if (!t) { t = new THREE.CanvasTexture(faceCanvas(e, light, mouth, smileK)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; faceTex.set(e + light + mouth + smileK, t); }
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
  // url: the uchiwa word font (M PLUS Rounded 1c ExtraBold subset, OFL)
  fontReady ??= new FontFace('UchiwaWord', `url(${url})`).load().then((f) => { (document.fonts as unknown as { add: (f: FontFace) => void }).add(f); }).catch(() => undefined);
  return fontReady;
}
const FAN_BG = ['#ff6fa8', '#4f8ff0', '#ffb43a', '#9a6ff0', '#3fc49a', '#ff7a5a'];
const star = (x: CanvasRenderingContext2D, cx: number, cy: number, r: number) => { x.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, rr = k % 2 ? r * 0.45 : r; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } x.closePath(); };
const heart = (x: CanvasRenderingContext2D, cx: number, cy: number, r: number) => { x.beginPath(); x.moveTo(cx, cy + r * 0.9); x.bezierCurveTo(cx - r * 1.4, cy - r * 0.1, cx - r * 0.6, cy - r * 1.1, cx, cy - r * 0.35); x.bezierCurveTo(cx + r * 0.6, cy - r * 1.1, cx + r * 1.4, cy - r * 0.1, cx, cy + r * 0.9); x.closePath(); };
/**
 * the idol uchiwa face (client 2026-12-17): a bright festival fan (sunburst stripes, stars, hearts, glitter dabs; paint,
 * no glow), a small sticker of the favourite thing, and ONLY the favourite word: one line, big, centred, a plain bold
 * rounded font (M PLUS Rounded 1c ExtraBold, OFL) in dark ink with a clean white outline on a pale plate. Fits 2-8 chars.
 */
export async function uchiwaTexture(iconUrl: string, word: string, rim: string) {
  await fontReady;
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d')!, cx = S / 2, R = S / 2 - 6;
  const bg = rim;
  x.save(); x.beginPath(); x.ellipse(cx, cx, R, R * 0.96, 0, 0, Math.PI * 2); x.closePath(); x.fillStyle = bg; x.fill(); x.clip();
  x.fillStyle = 'rgba(255,255,255,0.22)';
  for (let k = 0; k < 16; k += 2) { const a0 = (k / 16) * Math.PI * 2, a1 = ((k + 1) / 16) * Math.PI * 2; x.beginPath(); x.moveTo(cx, cx); x.arc(cx, cx, R * 1.5, a0, a1); x.closePath(); x.fill(); }
  x.lineWidth = 18; x.strokeStyle = 'rgba(255,255,255,0.55)'; x.beginPath(); x.ellipse(cx, cx, R - 22, R * 0.96 - 22, 0, 0, Math.PI * 2); x.stroke();
  let seed = 7 + word.length * 13; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 60; k++) { const a = rnd() * Math.PI * 2, r = R * (0.55 + 0.43 * rnd()); x.fillStyle = ['#fff6a8', '#ffffff', '#ffd1ec', '#c8f4ff'][k % 4]; x.globalAlpha = 0.85; x.beginPath(); x.arc(cx + Math.cos(a) * r, cx + Math.sin(a) * r, 2 + rnd() * 4, 0, Math.PI * 2); x.fill(); }
  x.globalAlpha = 1;
  x.lineWidth = 4; x.strokeStyle = '#4a2a22';
  for (const [px, py, r] of [[90, 150, 28], [424, 160, 24], [96, 392, 22], [420, 396, 28]] as const) { star(x, px, py, r); x.fillStyle = '#fff36a'; x.fill(); x.stroke(); }
  for (const [px, py, r] of [[150, 64, 20], [362, 64, 22], [256, 470, 18]] as const) { heart(x, px, py, r); x.fillStyle = '#ff4f8a'; x.fill(); x.stroke(); }
  x.restore();
  x.lineWidth = 8; x.strokeStyle = '#4a2a22'; x.beginPath(); x.ellipse(cx, cx, R - 3, R * 0.96 - 3, 0, 0, Math.PI * 2); x.stroke();
  // the favourite thing, a small sticker at the top
  const img = await new Promise<HTMLImageElement | null>((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = iconUrl; });
  if (img) { const k = Math.min(110 / img.width, 84 / img.height), w = img.width * k, h = img.height * k; x.fillStyle = '#fffaf2'; x.strokeStyle = '#4a2a22'; x.lineWidth = 5; x.beginPath(); x.ellipse(cx, 112, w / 2 + 14, h / 2 + 10, 0, 0, Math.PI * 2); x.fill(); x.stroke(); x.drawImage(img, cx - w / 2, 112 - h / 2, w, h); }
  // the word: one line, as big as fits (2 chars ~ 190 px, 8 chars ~ 52 px)
  const font = (px: number) => `${px}px UchiwaWord, sans-serif`;
  let size = 200; x.font = font(size);
  while (x.measureText(word).width > 420 && size > 40) { size -= 4; x.font = font(size); }
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  const ty = 300, tw = x.measureText(word).width;
  x.fillStyle = 'rgba(255,252,244,0.92)'; x.strokeStyle = '#4a2a22'; x.lineWidth = 5;
  x.beginPath(); x.roundRect(cx - tw / 2 - 26, ty - size * 0.62, tw + 52, size * 1.24, size * 0.4); x.fill(); x.stroke();
  x.lineWidth = Math.max(10, size * 0.16); x.strokeStyle = '#ffffff'; x.strokeText(word, cx, ty + size * 0.04);
  x.fillStyle = '#2a1430'; x.fillText(word, cx, ty + size * 0.04);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
export const FAVS: { id: string; word: string; icon: string; rim: string }[] = [
  { id: 'takoyaki', word: 'たこ焼き', icon: '/lab/planet-mini/fav/takoyaki.webp', rim: '#e0607e' },
  { id: 'soccer', word: 'サッカー', icon: '/lab/planet-mini/fav/soccer.webp', rim: '#3f7fd0' },
  { id: 'ramen', word: 'ラーメン', icon: '/lab/planet-mini/fav/ramen.webp', rim: '#e08a2e' },
  { id: 'cat', word: 'ねこ', icon: '/lab/planet-mini/fav/cat.webp', rim: '#8a62c8' },
];

/**
 * a gentle family tint for the painted (asIs) forms: the member's palette mixed over the paint by `amount`, the luminance
 * squeezed into [lo, hi] of the palette ramp, a soft opal drift (pink / lilac / pale blue, from the UVs); the face lines
 * (dark paint) and strong small features (cheeks, belt, gem: saturated paint) keep their own colour.
 */
export function tintMaterial(m: THREE.Material, amount: number, lo = 0.45, hi = 0.95, opal = 0.5) {
  const old = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    old.call(m, sh, r);
    sh.uniforms.uPal = PALETTE_UNIFORM;
    sh.fragmentShader = 'uniform vec3 uPal[3];\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 c = diffuseColor.rgb; float l0 = dot(c, vec3(0.299, 0.587, 0.114));
        float l = mix(${lo.toFixed(3)}, ${hi.toFixed(3)}, clamp(l0 * 1.6, 0.0, 1.0));
        vec3 g = l < 0.5 ? mix(uPal[0], uPal[1], l * 2.0) : mix(uPal[1], uPal[2], (l - 0.5) * 2.0);
        #ifdef USE_MAP
        float w = sin(vMapUv.x * 11.0 + vMapUv.y * 7.0) * 0.5 + 0.5, w2 = sin(vMapUv.y * 13.0 - vMapUv.x * 5.0) * 0.5 + 0.5;
        g *= mix(vec3(1.0), mix(vec3(1.0, 0.86, 0.95), vec3(0.88, 0.92, 1.1), w) * mix(0.97, 1.03, w2), ${opal.toFixed(3)});
        #endif
        float sat = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
        float keep = max(1.0 - smoothstep(0.06, 0.16, l0), smoothstep(0.22, 0.4, sat / max(0.05, max(c.r, max(c.g, c.b)))));
        diffuseColor.rgb = mix(c, mix(c, g, ${amount.toFixed(3)}), 1.0 - keep); }`);
  };
  m.customProgramCacheKey = () => `tint${amount}${lo}${hi}${opal}`;
  m.needsUpdate = true;
  return m;
}
