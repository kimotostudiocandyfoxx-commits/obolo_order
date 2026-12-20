import * as THREE from 'three';

/** Flat, hand-painted look helpers for the Moon plaza: 3-step toon ramp, painted canvases (no glow, no bloom). */
export const PAL = {
  ground: '#d9d3c6', groundDark: '#bdb6a8', craterIn: '#aea799', craterRim: '#ebe6da',
  skyTop: '#0d1334', skyMid: '#232c66', skyLow: '#4a4f8e',
  shell: '#e7b39d', cushion: '#fff1e4', wood: '#d9b98a', ink: '#6b4a2e', glass: '#bfe4f6', white: '#ffffff',
};

let ramp: THREE.DataTexture | null = null;
/** the 3-tone gradient map of the toon look */
export function toonRamp(): THREE.DataTexture {
  if (ramp) return ramp;
  const d = new Uint8Array([150, 150, 150, 255, 214, 214, 214, 255, 255, 255, 255, 255]);
  ramp = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
  ramp.needsUpdate = true;
  return ramp;
}
export const toonMat = (o: THREE.MeshToonMaterialParameters = {}) => new THREE.MeshToonMaterial({ gradientMap: toonRamp(), ...o });

export function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, srgb = true): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 1;
  return t;
}
/** a small deterministic random generator (the painted textures are the same every time) */
export function rng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

/** the moon ground: soft warm grey with hand-painted dabs */
export function groundTex(): THREE.CanvasTexture {
  const t = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = PAL.ground; g.fillRect(0, 0, w, h);
    const r = rng(11);
    for (let i = 0; i < 520; i++) {
      g.fillStyle = r() < 0.5 ? PAL.groundDark : '#e8e3d7';
      g.globalAlpha = 0.18 + r() * 0.22;
      const x = r() * w, y = r() * h, rw = 6 + r() * 22, rh = 3 + r() * 9;
      g.beginPath(); g.ellipse(x, y, rw, rh, r() * 3, 0, 6.3); g.fill();
    }
    g.globalAlpha = 1;
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(80, 80);
  return t;
}

/** starry sky, equirect: deep blue to a lighter band at the horizon, painted star dabs (flat, no glow) */
export function skyTex(): THREE.CanvasTexture {
  return canvasTex(8, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, PAL.skyTop); gr.addColorStop(0.45, PAL.skyMid); gr.addColorStop(0.5, PAL.skyLow); gr.addColorStop(1, PAL.skyLow);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}

/** Jupiter, painted flat (the fallback while the watercolour icon loads, and when it fails): cream-orange bands, a rust storm dab, a tiny moon; no glow, hard brush edges */
export function jupiterTex(): THREE.CanvasTexture {
  return canvasTex(256, 256, (g) => {
    g.save();
    g.beginPath(); g.arc(128, 128, 112, 0, 6.3); g.clip();
    const bands = ['#f3dcb4', '#e2a96c', '#f7e6c6', '#c98552', '#ecc48e', '#f5dcb0', '#d79a63', '#f1d3a0'];
    const r = rng(11);
    bands.forEach((c, i) => { g.fillStyle = c; const y0 = (i / bands.length) * 256, h = 256 / bands.length + 3; g.beginPath(); g.moveTo(0, y0); for (let x = 0; x <= 256; x += 16) g.lineTo(x, y0 + Math.sin(x * 0.05 + i) * 3 + (r() - 0.5) * 2); g.lineTo(256, y0 + h); g.lineTo(0, y0 + h); g.closePath(); g.fill(); });
    g.fillStyle = '#b8603c'; g.beginPath(); g.ellipse(160, 158, 22, 12, 0, 0, 6.3); g.fill();
    g.fillStyle = '#e9a77a'; g.beginPath(); g.ellipse(160, 158, 11, 5, 0, 0, 6.3); g.fill();
    g.fillStyle = '#a0613e'; g.globalAlpha = 0.28; g.beginPath(); g.arc(128, 128, 112, -1.2, 1.9); g.arc(70, 128, 130, 1.9, -1.2, true); g.fill();
    g.restore();
    g.strokeStyle = '#b07d52'; g.lineWidth = 3; g.beginPath(); g.arc(128, 128, 111, 0, 6.3); g.stroke();
  });
}

/** dry-brush streaks (alpha only) for the projector bands: ragged edges, streaks along the length */
export function brushBandTex(seed: number): THREE.CanvasTexture {
  return canvasTex(128, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const r = rng(seed);
    for (let i = 0; i < 46; i++) {
      const x = r() * w, ww = 2 + r() * 9, y0 = r() * h * 0.3, y1 = h * (0.55 + r() * 0.45);
      g.fillStyle = `rgba(255,255,255,${0.35 + r() * 0.5})`;
      g.fillRect(x, y0, ww, y1 - y0);
    }
    // ragged side edges: erase notches
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 70; i++) { const y = r() * h, s = 2 + r() * 9; g.fillRect(0, y, s * (0.3 + r()), 1 + r() * 4); g.fillRect(w - s * (0.3 + r()), y, s, 1 + r() * 4); }
    g.globalCompositeOperation = 'source-over';
  }, false);
}

/** a four-point flat white dab */
export function dabTex(): THREE.CanvasTexture {
  return canvasTex(32, 32, (g) => {
    g.fillStyle = '#fff'; g.beginPath();
    g.moveTo(16, 2); g.lineTo(19, 13); g.lineTo(30, 16); g.lineTo(19, 19); g.lineTo(16, 30); g.lineTo(13, 19); g.lineTo(2, 16); g.lineTo(13, 13); g.closePath(); g.fill();
  }, false);
}

/** cushion fluff: soft cream with many small dabs, so the seat reads as fluffy while the outer shell stays smooth */
export function fluffTex(): THREE.CanvasTexture {
  const t = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = PAL.cushion; g.fillRect(0, 0, w, h);
    const r = rng(3);
    for (let i = 0; i < 260; i++) {
      g.fillStyle = r() < 0.5 ? '#ffffff' : '#f0cdbd'; g.globalAlpha = 0.5 + r() * 0.4;
      g.beginPath(); g.ellipse(r() * w, r() * h, 3 + r() * 5, 2 + r() * 3.5, r() * 3, 0, 6.3); g.fill();
    }
    g.globalAlpha = 1;
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
