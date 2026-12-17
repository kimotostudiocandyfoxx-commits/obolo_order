/**
 * The planet's CONTENT shown by magic (client 2026-12-17, design/spec/planet-content-objects.md §9): a large round
 * thumbnail disc behind and a little above Bati and the member, always facing the camera, its outline a hand-painted
 * ink-brush ring (dry brush, slow drift, drawn in stroke by stroke; no glow). The ring's marks tell the content type
 * (Jupiter gilded frame with tiny wings, Mercury grooves + notes, Mars film perforations, Venus wave arcs, Uranus ribbon
 * bow, Pluto page edges, Neptune bubble dots, Saturn record grooves).
 *
 * One textured circle + one ring quad (a small shader: stroke reveal + drift) per visible disc. Crowd LOD: the target
 * person gets the big disc, the next few a small disc, then only a tiny ring, far ones nothing.
 * Moments: idle, tap preview (the disc comes to the front and its picture plays), keep (the ring unwinds into one brush
 * stroke that pulls the disc into Bluena at the bottom right).
 */
import * as THREE from 'three';

export type ContentPlanet = 'jupiter' | 'mercury' | 'mars' | 'venus' | 'uranus' | 'pluto' | 'neptune' | 'saturn' | 'none';
export type DiscAct = 'idle' | 'preview' | 'keep';

const INK = '#3a2630';
/** per planet: the ring's paint colour (the content's icon colour at distance) */
const RING_COL: Record<ContentPlanet, string> = {
  jupiter: '#c89a3e', mercury: '#6a5ab0', mars: '#b0504a', venus: '#d07a9a', uranus: '#4f8ac0', pluto: '#7a5a8a', neptune: '#3f9aa8', saturn: '#5a4a6a', none: '#8a7a9a',
};

// ---------- painted canvases ----------
let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/** a dry-brush stroke along a circle: several overlapping jittered passes with gaps (painted, not a clean line) */
function brushArc(x: CanvasRenderingContext2D, cx: number, cy: number, r: number, w: number, col: string, a0 = 0, a1 = Math.PI * 2) {
  x.lineCap = 'round';
  for (let pass = 0; pass < 5; pass++) {
    x.strokeStyle = col; x.globalAlpha = 0.35 + 0.15 * rnd(); x.lineWidth = w * (0.45 + 0.5 * rnd());
    x.beginPath();
    const steps = 140, off = (rnd() - 0.5) * w * 0.5;
    for (let i = 0; i <= steps; i++) {
      const a = a0 + ((a1 - a0) * i) / steps, rr = r + off + Math.sin(a * 7 + pass) * w * 0.12;
      if (rnd() < 0.03) { x.stroke(); x.beginPath(); continue; } // dry-brush gaps
      const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
      if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
    }
    x.stroke();
  }
  x.globalAlpha = 1;
}

/**
 * one real-brush stroke along a circle (client 2026-12-17: "more brush-like"): thick in the middle, thin at both ends,
 * made of bristle lines with dry gaps at the edges, a soft ink bleed underneath, lively wobble
 */
function brushStroke(x: CanvasRenderingContext2D, cx: number, cy: number, r: number, w: number, col: string, a0: number, a1: number) {
  const steps = 220, N = 22;
  // ink bleed: the same path, blurred and faint (paint soaking into paper; not a glow: darker, under the stroke)
  x.save(); x.filter = 'blur(5px)'; x.globalAlpha = 0.22; x.strokeStyle = col; x.lineWidth = w * 0.9; x.beginPath();
  for (let i = 0; i <= steps; i++) { const a = a0 + ((a1 - a0) * i) / steps; const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r; if (i) x.lineTo(px, py); else x.moveTo(px, py); }
  x.stroke(); x.restore();
  const wob = rnd() * 10;
  for (let b = 0; b < N; b++) {
    const o = (b / (N - 1) - 0.5), edge = Math.abs(o) * 2; // 0 centre .. 1 edge bristle
    x.strokeStyle = col; x.globalAlpha = 0.55 + 0.4 * (1 - edge) * rnd(); x.lineWidth = (w / N) * (1.9 - edge * 0.6); x.lineCap = 'round';
    x.beginPath(); let pen = false;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps, a = a0 + (a1 - a0) * u;
      const taper = Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, u * 1.08 - 0.02))), 0.55); // thick to thin
      if (edge > taper + 0.05 || rnd() < 0.012 + edge * edge * 0.09) { if (pen) x.stroke(); x.beginPath(); pen = false; continue; } // dry bristle gaps
      const rr = r + o * w * taper + Math.sin(a * 5 + wob) * w * 0.08 + Math.sin(a * 13 + wob * 2) * w * 0.03;
      const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
      if (!pen) { x.moveTo(px, py); pen = true; } else x.lineTo(px, py);
    }
    if (pen) x.stroke();
  }
  x.globalAlpha = 1;
}
/** shade a hex colour (k < 1 darker, > 1 lighter) */
function shade(hex: string, k: number) { const c = new THREE.Color(hex); if (k < 1) c.multiplyScalar(k); else c.lerp(new THREE.Color(1, 1, 1), k - 1); return `#${c.getHexString()}`; }

/** the ring texture (1024, transparent): real-brush ring (2-3 overlapping strokes, paper grain, splatter) + the type's marks */
function ringCanvas(p: ContentPlanet): HTMLCanvasElement {
  seed = 7 + p.length * 31;
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d')!, cx = S / 2, R = S * 0.4, col = RING_COL[p];
  // 2-3 overlapping strokes in slightly different tones, each starting where a hand would lift and land again
  brushStroke(x, cx, cx, R, 62, col, -2.2, -2.2 + Math.PI * 2 * 0.97);
  brushStroke(x, cx, cx, R + 10, 30, shade(col, 0.72), -0.4, 2.9);
  brushStroke(x, cx, cx, R - 12, 24, shade(col, 1.35), 2.4, 2.4 + Math.PI * 1.25);
  brushStroke(x, cx, cx, R + 36, 8, INK, -1.9, -1.9 + Math.PI * 1.7);
  // paper grain on the band + a few splatter dabs
  for (let k = 0; k < 900; k++) { const a = rnd() * Math.PI * 2, rr = R + (rnd() - 0.5) * 80; x.fillStyle = rnd() < 0.5 ? 'rgba(255,250,240,0.35)' : 'rgba(60,40,50,0.12)'; x.fillRect(cx + Math.cos(a) * rr, cx + Math.sin(a) * rr, 2, 2); }
  for (let k = 0; k < 9; k++) { const a = rnd() * Math.PI * 2, rr = R + 50 + rnd() * 40; x.fillStyle = k % 3 ? col : INK; x.globalAlpha = 0.7; x.beginPath(); x.arc(cx + Math.cos(a) * rr, cx + Math.sin(a) * rr, 3 + rnd() * 7, 0, Math.PI * 2); x.fill(); }
  x.globalAlpha = 1;
  x.lineWidth = 6; x.strokeStyle = INK; x.fillStyle = col;
  const at = (a: number, r: number) => [cx + Math.cos(a) * r, cx + Math.sin(a) * r] as const;
  switch (p) {
    case 'jupiter': { // a gilded frame-like ring with two tiny wings
      brushArc(x, cx, cx, R + 40, 14, '#e8c870');
      // a small paint-brush mark at the bottom: it reads as ART, not just a fancy frame (critic c35)
      { const [bx, by] = at(Math.PI / 2, R + 30); x.save(); x.translate(bx, by); x.rotate(-0.6); x.fillStyle = '#c89a3e'; x.fillRect(-6, -70, 12, 70); x.strokeRect(-6, -70, 12, 70); x.beginPath(); x.moveTo(-10, 0); x.quadraticCurveTo(0, 46, 10, 0); x.closePath(); x.fillStyle = '#6a4a8a'; x.fill(); x.stroke(); x.restore(); }
      for (const sd of [-1, 1]) {
        const [wx, wy] = at(sd < 0 ? Math.PI : 0, R + 70);
        for (let k = 0; k < 3; k++) { x.beginPath(); x.ellipse(wx + sd * (20 + k * 26), wy - 30 + k * 22, 46 - k * 8, 18, sd * (0.5 + k * 0.25), 0, Math.PI * 2); x.fillStyle = '#fff4dc'; x.fill(); x.stroke(); }
      }
      break;
    }
    case 'mercury': case 'saturn': { // vinyl grooves (+ note marks for songs, a label dot for voice)
      for (let k = 1; k <= 4; k++) brushArc(x, cx, cx, R - 30 - k * 12, 6, INK, 0.3 + k * 0.4, 0.3 + k * 0.4 + 1.6);
      if (p === 'mercury') for (const a of [-0.9, -2.3, 0.6, 2.5]) { const [nx, ny] = at(a, R + 70); x.beginPath(); x.ellipse(nx, ny, 28, 20, -0.4, 0, Math.PI * 2); x.fillStyle = INK; x.fill(); x.fillRect(nx + 22, ny - 80, 10, 80); x.lineWidth = 10; x.beginPath(); x.moveTo(nx + 32, ny - 80); x.quadraticCurveTo(nx + 70, ny - 60, nx + 56, ny - 28); x.stroke(); x.lineWidth = 6; }
      else { const [lx, ly] = at(-0.7, R + 64); x.beginPath(); x.arc(lx, ly, 26, 0, Math.PI * 2); x.fillStyle = col; x.fill(); x.stroke(); x.beginPath(); x.arc(lx, ly, 6, 0, Math.PI * 2); x.fillStyle = INK; x.fill(); }
      break;
    }
    case 'mars': { // film perforations on the ring band
      for (let k = 0; k < 28; k++) { const a = (k / 28) * Math.PI * 2; const [hx, hy] = at(a, R); x.save(); x.translate(hx, hy); x.rotate(a); x.fillStyle = '#fff6ee'; x.beginPath(); x.roundRect(-8, -12, 16, 24, 5); x.fill(); x.lineWidth = 3; x.stroke(); x.restore(); }
      break;
    }
    case 'venus': { // radio wave arcs, top left and top right
      for (const base of [-Math.PI * 0.75, -Math.PI * 0.25]) for (let k = 0; k < 3; k++) brushArc(x, ...at(base, R + 30), 40 + k * 28, 6, k ? col : INK, base - 0.7 + Math.PI, base + 0.7 + Math.PI);
      break;
    }
    case 'uranus': { // a ribbon bow at the top
      const [bx, by] = at(-Math.PI / 2, R);
      for (const sd of [-1, 1]) { x.beginPath(); x.ellipse(bx + sd * 46, by - 10, 46, 26, sd * 0.35, 0, Math.PI * 2); x.fillStyle = '#ff8fb0'; x.fill(); x.stroke(); x.beginPath(); x.moveTo(bx, by); x.lineTo(bx + sd * 40, by + 80); x.lineTo(bx + sd * 18, by + 70); x.closePath(); x.fill(); x.stroke(); }
      x.beginPath(); x.arc(bx, by, 18, 0, Math.PI * 2); x.fillStyle = '#ff6f98'; x.fill(); x.stroke();
      break;
    }
    case 'pluto': { // page edges along the bottom
      for (let k = 0; k < 5; k++) brushArc(x, cx, cx + 6 + k * 7, R + 24 + k * 4, 4, k % 2 ? '#fff6ee' : INK, Math.PI * 0.18, Math.PI * 0.82);
      break;
    }
    case 'neptune': { // bubble dots + shell scallops along the bottom
      for (let k = 0; k < 9; k++) { const a = Math.PI * 0.2 + (k / 8) * Math.PI * 0.6; const [sx, sy] = at(a, R + 26); x.beginPath(); x.arc(sx, sy, 22, a - Math.PI / 2, a + Math.PI / 2); x.fillStyle = '#ffe6ee'; x.fill(); x.lineWidth = 5; x.stroke(); }
      for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2 + 0.2, rr = R + 40 + (k % 3) * 16; const [bx, by] = at(a, rr); x.beginPath(); x.arc(bx, by, 9 + (k % 4) * 5, 0, Math.PI * 2); x.fillStyle = 'rgba(220,245,255,0.9)'; x.fill(); x.lineWidth = 4; x.stroke(); }
      break;
    }
    case 'none': break;
  }
  return c;
}

/** a mock thumbnail (lab only; the app puts the work's real image here): a soft painted picture per content type */
function thumbCanvas(p: ContentPlanet): HTMLCanvasElement {
  seed = 99 + p.length * 13;
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d')!;
  const g = x.createLinearGradient(0, 0, 0, S);
  const sky: Record<ContentPlanet, [string, string]> = { jupiter: ['#ffd9c0', '#bfe3d6'], mercury: ['#c9b8f0', '#ffd0e4'], mars: ['#2c3a6a', '#f0a890'], venus: ['#ffd6e6', '#fff0d0'], uranus: ['#d6ecff', '#ffe6f0'], pluto: ['#3a3360', '#c8b0e8'], neptune: ['#bdf0f0', '#a8c8ff'], saturn: ['#f0e0ff', '#ffe8d6'], none: ['#f0f0f8', '#e0e0f0'] };
  g.addColorStop(0, sky[p][0]); g.addColorStop(1, sky[p][1]); x.fillStyle = g; x.fillRect(0, 0, S, S);
  for (let k = 0; k < 40; k++) { x.fillStyle = `rgba(255,255,255,${0.05 + 0.08 * rnd()})`; x.beginPath(); x.ellipse(rnd() * S, rnd() * S, 30 + rnd() * 80, 10 + rnd() * 30, rnd() * 3, 0, Math.PI * 2); x.fill(); }
  x.lineWidth = 6; x.strokeStyle = INK;
  switch (p) {
    case 'jupiter': x.fillStyle = '#fff3b0'; x.beginPath(); x.arc(360, 150, 50, 0, Math.PI * 2); x.fill(); for (const [h, col] of [[300, '#8fcf9a'], [360, '#6ab08a']] as const) { x.fillStyle = col; x.beginPath(); x.moveTo(0, S); x.quadraticCurveTo(150, h - 60, 280, h); x.quadraticCurveTo(420, h + 40, S, h - 30); x.lineTo(S, S); x.fill(); } break;
    case 'mercury': x.fillStyle = '#fff6fb'; x.beginPath(); x.arc(256, 256, 130, 0, Math.PI * 2); x.fill(); x.stroke(); x.fillStyle = INK; x.beginPath(); x.ellipse(226, 300, 34, 24, -0.4, 0, Math.PI * 2); x.fill(); x.fillRect(250, 170, 12, 130); x.beginPath(); x.moveTo(262, 170); x.quadraticCurveTo(310, 190, 296, 240); x.lineWidth = 10; x.stroke(); break;
    case 'mars': x.fillStyle = '#f4f0e8'; x.beginPath(); x.arc(380, 130, 46, 0, Math.PI * 2); x.fill(); x.fillStyle = '#c86a50'; x.beginPath(); x.moveTo(0, S); x.quadraticCurveTo(256, 280, S, 380); x.lineTo(S, S); x.fill(); x.fillStyle = 'rgba(255,255,255,0.85)'; x.beginPath(); x.moveTo(220, 210); x.lineTo(320, 260); x.lineTo(220, 310); x.closePath(); x.fill(); x.stroke(); break;
    case 'venus': x.fillStyle = '#fff'; x.beginPath(); x.roundRect(200, 140, 112, 170, 56); x.fill(); x.stroke(); x.fillRect(250, 310, 12, 70); x.fillRect(205, 380, 102, 14); for (let k = 0; k < 3; k++) { x.beginPath(); x.arc(256, 220, 100 + k * 34, -0.6, 0.6); x.stroke(); x.beginPath(); x.arc(256, 220, 100 + k * 34, Math.PI - 0.6, Math.PI + 0.6); x.stroke(); } break;
    case 'uranus': x.fillStyle = '#fff8f0'; x.beginPath(); x.roundRect(170, 190, 150, 170, 26); x.fill(); x.stroke(); x.beginPath(); x.arc(330, 270, 46, -1.2, 1.2); x.lineWidth = 16; x.stroke(); x.fillStyle = '#ffb0c8'; x.beginPath(); x.arc(245, 270, 34, 0, Math.PI * 2); x.fill(); break;
    case 'pluto': x.fillStyle = '#f6e8ff'; x.beginPath(); x.roundRect(160, 120, 200, 270, 18); x.fill(); x.stroke(); x.fillStyle = '#fff6a0'; x.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, rr = k % 2 ? 22 : 52; x.lineTo(260 + Math.cos(a) * rr, 230 + Math.sin(a) * rr); } x.closePath(); x.fill(); x.stroke(); break;
    case 'neptune': x.fillStyle = '#fff'; x.beginPath(); x.roundRect(150, 200, 212, 120, 60); x.fill(); x.stroke(); x.fillStyle = INK; x.fillRect(195, 250, 50, 14); x.fillRect(213, 232, 14, 50); for (const [bx, by] of [[310, 245], [335, 275]]) { x.beginPath(); x.arc(bx, by, 12, 0, Math.PI * 2); x.fillStyle = '#ff8fb0'; x.fill(); x.stroke(); } break;
    case 'saturn': x.lineWidth = 12; x.strokeStyle = '#7a5ab0'; x.beginPath(); for (let i = 0; i <= 60; i++) { const px = 80 + i * 6, a = Math.sin(i * 0.7) * (40 + 60 * Math.sin(i * 0.12)); if (i === 0) x.moveTo(px, 256 + a); else x.lineTo(px, 256 + a); } x.stroke(); break;
    case 'none': break;
  }
  return c;
}

/** the thumbnail inside a soft painted vignette (brushy paper edge, no glow) */
function vignette(src: HTMLCanvasElement): HTMLCanvasElement {
  const S = src.width, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d')!;
  x.drawImage(src, 0, 0);
  const g = x.createRadialGradient(S / 2, S / 2, S * 0.36, S / 2, S / 2, S * 0.5); g.addColorStop(0, 'rgba(250,244,236,0)'); g.addColorStop(1, 'rgba(250,244,236,0.6)');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  seed = 3; for (let k = 0; k < 60; k++) { const a = rnd() * Math.PI * 2, rr = S * (0.4 + 0.1 * rnd()); x.fillStyle = 'rgba(250,244,236,0.35)'; x.beginPath(); x.ellipse(S / 2 + Math.cos(a) * rr, S / 2 + Math.sin(a) * rr, 18 + rnd() * 30, 6 + rnd() * 8, a + Math.PI / 2, 0, Math.PI * 2); x.fill(); }
  return c;
}

const texCache = new Map<string, THREE.CanvasTexture>();
function tex(key: string, make: () => HTMLCanvasElement) {
  let t = texCache.get(key);
  if (!t) { t = new THREE.CanvasTexture(make()); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; texCache.set(key, t); }
  return t;
}

/** Bluena in the lab (the app's own Bluena art in the product): a white puck with a blue globe screen, painted */
function bluenaCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d')!;
  x.lineWidth = 6; x.strokeStyle = INK;
  x.fillStyle = '#f4f2f6'; x.beginPath(); x.ellipse(128, 150, 104, 60, 0, 0, Math.PI * 2); x.fill(); x.stroke();
  x.fillStyle = '#fbfaff'; x.beginPath(); x.ellipse(128, 120, 104, 56, 0, 0, Math.PI * 2); x.fill(); x.stroke();
  const g = x.createRadialGradient(118, 110, 6, 128, 120, 64); g.addColorStop(0, '#9fd0ff'); g.addColorStop(1, '#2f5fb0');
  x.fillStyle = g; x.beginPath(); x.ellipse(128, 120, 70, 36, 0, 0, Math.PI * 2); x.fill(); x.lineWidth = 4; x.stroke();
  return c;
}

/** ring shader: the painted ring is drawn in stroke by stroke (reveal by angle), drifts slowly, fades */
function ringMaterial(map: THREE.Texture) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { map: { value: map }, uReveal: { value: 1 }, uSpin: { value: 0 }, uOpacity: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D map; uniform float uReveal, uSpin, uOpacity; varying vec2 vUv;
      void main(){
        vec2 d = vUv - 0.5; float a = atan(d.y, d.x);
        float u = fract((a + 3.14159265) / 6.2831853 + 0.25);
        float rr = length(d); if (uReveal < 0.999 && u > uReveal + 0.015 * sin(rr * 90.0)) discard;
        float cs = cos(uSpin), sn = sin(uSpin); vec2 r = vec2(cs * d.x - sn * d.y, sn * d.x + cs * d.y) + 0.5;
        vec4 c = texture2D(map, r); if (c.a < 0.02) discard;
        gl_FragColor = vec4(c.rgb, c.a * uOpacity);
        #include <colorspace_fragment>
      }`,
  });
}

type Disc = { g: THREE.Group; thumb: THREE.Mesh; ring: THREE.Mesh; mat: THREE.ShaderMaterial; tmat: THREE.MeshBasicMaterial; born: number };

export function createContentDiscs(scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
  const root = new THREE.Group(); root.renderOrder = -1; scene.add(root);
  const discs: Disc[] = [];
  let planet: ContentPlanet = 'jupiter';
  // Bluena (the keep target) and the brush-stroke trail of the keep moment
  const bluena = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex('bluena', bluenaCanvas), transparent: true, depthTest: false }));
  bluena.renderOrder = 10; bluena.visible = false; scene.add(bluena);
  const trailTex = tex('trail', () => { const c = document.createElement('canvas'); c.width = 256; c.height = 32; const x = c.getContext('2d')!; seed = 5; for (let k = 0; k < 220; k++) { x.fillStyle = `rgba(58,38,48,${0.25 + 0.5 * rnd()})`; x.fillRect(rnd() * 256, 4 + rnd() * 24, 6 + rnd() * 18, 1 + rnd() * 3); } return c; });
  const trail = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ map: trailTex, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
  trail.renderOrder = 9; trail.visible = false; scene.add(trail);

  function make(): Disc {
    const g = new THREE.Group();
    const tmat = new THREE.MeshBasicMaterial({ map: tex(`thumb-${planet}`, () => vignette(thumbCanvas(planet))), transparent: true, opacity: 0.92, depthWrite: false }); // a little see-through: shown by magic
    const thumb = new THREE.Mesh(new THREE.CircleGeometry(0.78, 64), tmat);
    const mat = ringMaterial(tex(`ring-${planet}`, () => ringCanvas(planet)));
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.5), mat); ring.position.z = 0.001;
    g.add(thumb, ring); root.add(g);
    return { g, thumb, ring, mat, tmat, born: -1 };
  }
  function setPlanet(p: ContentPlanet) {
    if (p === planet && discs.length) return;
    planet = p;
    for (const d of discs) { root.remove(d.g); d.mat.dispose(); d.tmat.dispose(); }
    discs.length = 0;
  }

  const WORLD_UP = new THREE.Vector3(0, 1, 0), Z_AXIS = new THREE.Vector3(0, 0, 1);
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), tmp = new THREE.Vector3(), q = new THREE.Quaternion();
  /**
   * people: head positions (world) of everyone on screen, the target first. act/actP: the target's moment and its
   * progress 0..1 (preview: coming to the front; keep: pulled into Bluena).
   */
  function update(t: number, people: THREE.Vector3[], act: DiscAct, actP: number, still = false, facing: THREE.Vector3[] = []) {
    while (discs.length < people.length) discs.push(make());
    cam.getWorldDirection(fwd); right.crossVectors(fwd, cam.up).normalize(); up.crossVectors(right, fwd).normalize();
    const flatAway = new THREE.Vector3(fwd.x, 0, fwd.z).normalize();
    // LOD: the target is big; then by distance: small discs (3), tiny rings (4), nothing beyond
    const order = people.map((p, i) => ({ i, d: i === 0 ? -1 : p.distanceTo(cam.position) })).sort((a, b) => a.d - b.d);
    discs.forEach((d) => (d.g.visible = false));
    // the target last: it may pan the shared thumbnail texture in its preview
    order.map((o, rank) => ({ ...o, rank })).reverse().forEach(({ i, d: dist, rank }) => {
      const disc = discs[i]; const head = people[i];
      const lod = rank === 0 ? 'big' : rank <= 3 && dist < 9 ? 'small' : rank <= 7 && dist < 12 ? 'ring' : 'none';
      if (lod === 'none') return;
      disc.g.visible = true;
      const R = lod === 'big' ? 0.62 : lod === 'small' ? 0.26 : 0.14;
      // ONE placement for every planet (client 2026-12-17): slightly above the head, same offset and size ratio everywhere
      // ON THE MEMBER'S BACK and turned the way the member faces (client 2026-12-17): a real 3D plane, not a billboard.
      // fwd = where the member looks (flattened). Seen from behind, the thumbnail fades and only the brush ring stays.
      const fwd0 = (facing[i] ?? flatAway.clone().negate()).clone().setY(0).normalize();
      disc.g.position.copy(head).addScaledVector(fwd0, -(lod === 'big' ? 0.4 : 0.25)).addScaledVector(WORLD_UP, R * 0.75 + 0.12);
      disc.g.quaternion.setFromUnitVectors(Z_AXIS, fwd0);
      const front = fwd0.dot(tmp.copy(cam.position).sub(disc.g.position).setY(0).normalize()); // 1: camera in front of the member, -1: behind
      // seen from behind, the disc (now between the camera and the member) rises clear of the head: only the ring shows
      disc.g.position.addScaledVector(WORLD_UP, Math.max(0, -front) * R * 1.1);
      disc.g.scale.setScalar(R);
      disc.thumb.visible = lod !== 'ring';
      const keepThumb = disc.thumb.visible;
      // the stroke draws in when a disc appears, then the ring drifts slowly
      if (disc.born < 0 || still) disc.born = still ? t - 10 : t;
      disc.mat.uniforms.uReveal.value = Math.min(1, (t - disc.born) / 0.9);
      disc.mat.uniforms.uSpin.value = 0.05 * t + i;
      disc.mat.uniforms.uOpacity.value = lod === 'ring' ? 0.8 : 1;
      disc.tmat.opacity = 0.92;
      { const thumbA = THREE.MathUtils.smoothstep(front, -0.35, 0.05); disc.tmat.opacity = 0.92 * thumbA; if (thumbA < 0.02) disc.thumb.visible = false; disc.mat.uniforms.uOpacity.value *= THREE.MathUtils.lerp(0.55, 1, thumbA); }
      disc.thumb.scale.setScalar(1); (disc.tmat.map as THREE.Texture).offset.set(0, 0); (disc.tmat.map as THREE.Texture).repeat.set(1, 1);
      if (i === 0 && act === 'preview') {
        // the disc comes to the front of the camera and grows; its picture plays (a slow pan here, the clip in the app)
        const e = 1 - Math.pow(1 - Math.min(1, actP), 3);
        tmp.copy(cam.position).addScaledVector(fwd, 2.7).addScaledVector(up, 0.05);
        disc.g.position.lerp(tmp, e); disc.g.scale.setScalar(THREE.MathUtils.lerp(R, 0.62, e));
        disc.g.quaternion.slerp(cam.quaternion, e); disc.thumb.visible = keepThumb; disc.tmat.opacity = 0.92; // the preview turns to the viewer
        const m = disc.tmat.map as THREE.Texture; m.repeat.set(0.8, 0.8); m.offset.set(0.1 + 0.08 * Math.sin(t * 0.8), 0.1 + 0.06 * Math.cos(t * 0.6)); m.wrapS = m.wrapT = THREE.MirroredRepeatWrapping;
        disc.mat.uniforms.uSpin.value = 0.4 * t;
      }
      if (i === 0 && act === 'keep') {
        // the ring unwinds into one brush stroke that pulls the shrinking disc into Bluena (bottom right)
        const u = Math.min(1, actP);
        const bl = tmp.set(0.78, -0.72, 0.5).unproject(cam); const to = bl.clone().sub(cam.position).normalize().multiplyScalar(1.6).add(cam.position);
        bluena.visible = true; bluena.position.copy(to); bluena.scale.setScalar(0.22);
        const from = disc.g.position.clone(), e = u * u * (3 - 2 * u);
        const mid = from.clone().lerp(to, 0.5).addScaledVector(up, 0.5);
        const curve = new THREE.QuadraticBezierCurve3(from, mid, to);
        disc.g.position.copy(curve.getPoint(e)); disc.g.scale.setScalar(THREE.MathUtils.lerp(R, 0.03, e));
        disc.mat.uniforms.uReveal.value = 1 - Math.min(1, u * 1.6);
        trail.visible = u > 0.02 && u < 0.98;
        if (trail.visible) { trail.geometry.dispose(); trail.geometry = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(curve.getPoint(0), curve.getPoint(e * 0.5), curve.getPoint(e)), 24, 0.06 * (1 - u * 0.5), 6, false); (trail.material as THREE.MeshBasicMaterial).opacity = 1 - u * 0.7; }
      } else if (i === 0) { bluena.visible = false; trail.visible = false; }
      void q;
    });
  }
  function dispose() { scene.remove(root, bluena, trail); }
  return { update, setPlanet, dispose, ringColour: (p: ContentPlanet) => RING_COL[p] };
}
