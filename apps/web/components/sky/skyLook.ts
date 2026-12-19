import { ensureWords, paintWord, wordFontSpec } from '@/components/frame/wordPaint';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PAL, canvasTex, lump, plushNormals, shadeUnder } from '@/components/meadow/look';
import type { PaintTex } from '@/components/meadow/extras';
import { rng } from '@/lib/meadow/world';
import { planetTheme } from '@/lib/planet/current';

/**
 * The sky's look kit (sky exploration phase 1, design/spec/sky-explore.md): a floating island (grass top with soft lobes, a rounded grass
 * lip, clay bands tapering to a point), the painted cloud-sea tile, and the card atlas (each island's uchiwa with its word, wooden name
 * tags). Small canvases made once, low-poly geometry; the meadow's palette (components/meadow/look.ts).
 */

/** a floating island, unit radius, grass top at y = 0, the clay tapering down to about y = -0.75 (scale x/z by its radius) */
export function floatIslandGeo(seed = 3, SEG = 40, old = false, /** a colour swap (Mercury's sand islets: lib sea style) */ recolour?: (hex: string) => string, /** sea style: no rows below this y (under the water), closed there */ cut?: number, /** how wavy the outline is (1 = the sky island; sea islets ~3: organic, not discs) */ wavy = 1) {
  const lobe = (a: number) => 1 + wavy * (0.05 * Math.sin(3 * a + seed) + 0.035 * Math.sin(5 * a + seed * 2) + 0.025 * Math.abs(Math.sin(a * 11 + seed)));
  // [radius factor, y, colour]: the top (rings in), then lip and bands down to the tip
  const TOP: [number, string][] = [[0, PAL.grassL], [0.35, PAL.grassL], [0.7, PAL.grass], [0.94, PAL.grass]];
  // client: from the sky the islands read as flat cut-outs. The meadow's own edge (look.ts cliffGeo) in miniature: the grass lip rolling
  // over, three clay bands that bulge and step in, then a deep rocky cone under it (its near side shows from above). ?skyisle=old: the first.
  const SIDE: [number, number, string][] = old
    ? [
        [1.0, -0.004, PAL.grass], [1.018, -0.02, PAL.grassD], [1.012, -0.04, '#4e9a36'], [0.985, -0.05, PAL.cliffLip],
        [0.99, -0.1, PAL.cliffLip], [0.95, -0.15, PAL.cliffLip], [0.9, -0.16, PAL.cliff1], [0.88, -0.25, PAL.cliff1], [0.8, -0.3, PAL.cliff1],
        [0.74, -0.31, PAL.cliff2], [0.66, -0.42, PAL.cliff2], [0.52, -0.5, PAL.cliff2], [0.44, -0.51, PAL.cliff3], [0.26, -0.62, PAL.cliff3], [0.04, -0.76, PAL.cliff3],
      ]
    : [
        [1.0, -0.005, PAL.grass], [1.03, -0.022, PAL.grassD], [1.028, -0.045, '#4e9a36'], [1.0, -0.058, '#4e9a36'],
        // three near-vertical clay walls (they face the high camera on the near side), each bulging and stepping in
        [0.995, -0.06, PAL.cliffLip], [1.022, -0.1, PAL.cliffLip], [1.02, -0.2, PAL.cliffLip], [0.995, -0.23, PAL.cliffLip],
        [0.978, -0.233, PAL.cliff1], [0.998, -0.27, PAL.cliff1], [0.99, -0.38, PAL.cliff1], [0.96, -0.41, PAL.cliff1],
        [0.94, -0.413, PAL.cliff2], [0.955, -0.45, PAL.cliff2], [0.93, -0.56, PAL.cliff2], [0.88, -0.6, PAL.cliff2],
        // the rocky cone, steep (it shows below the near wall)
        [0.86, -0.603, PAL.cliff3], [0.82, -0.72, PAL.cliff3], [0.72, -0.88, PAL.cliff3], [0.58, -1.04, '#9a5730'], [0.42, -1.18, '#8f502c'], [0.24, -1.3, '#86492a'], [0.06, -1.4, '#7d4427'],
      ];
  const SIDE2 = cut == null ? SIDE : [...SIDE.filter(([, y]) => y >= cut), [0.05, cut, SIDE[SIDE.length - 1][2]] as [number, number, string]];
  const P: [number, number, string][] = [...TOP.map(([f, c]) => [f, 0, c] as [number, number, string]), ...SIDE2];
  const pos: number[] = [], colr: number[] = [], idx: number[] = [];
  const c = new THREE.Color();
  for (let j = 0; j <= SEG; j++) {
    const a = (j / SEG) * Math.PI * 2, l = lobe(a), wob = Math.sin(a * 7 + seed) * 0.02;
    for (const [f, y, hex] of P) {
      // the bands wobble a little; the cone below is rockier (lumps round it and up and down)
      const rock = !old && y < -0.6 ? 0.06 * Math.sin(a * 5 + seed + y * 9) + 0.04 * Math.sin(a * 13 - seed) : 0;
      const r = Math.max(0, f * l + (y < -0.06 ? wob : 0) + rock * f);
      pos.push(Math.cos(a) * r, y + (!old && y < -0.65 ? 0.05 * Math.sin(a * 4 + seed) : 0), Math.sin(a) * r);
      c.set(recolour ? recolour(hex) : hex);
      colr.push(c.r, c.g, c.b);
    }
  }
  const n = P.length;
  for (let j = 0; j < SEG; j++)
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i, b = (j + 1) * n + i;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** the cloud sea tile (repeats): soft round cloud tops, white with lavender shade, a few warm peach glints, no hard lines */
export function seaTex() {
  return canvasTex(512, 512, (g) => {
    g.fillStyle = '#e4e1f5';
    g.fillRect(0, 0, 512, 512);
    const r = rng(29);
    const blob = (x: number, y: number, s: number, col: string, a: number) => {
      for (const ox of [-512, 0, 512])
        for (const oy of [-512, 0, 512]) {
          const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, s);
          gr.addColorStop(0, col);
          gr.addColorStop(0.65, col);
          gr.addColorStop(1, 'rgba(255,255,255,0)');
          g.globalAlpha = a;
          g.fillStyle = gr;
          g.beginPath();
          g.arc(x + ox, y + oy, s, 0, Math.PI * 2);
          g.fill();
        }
    };
    // shade lumps, then the lit tops shifted up-left (a soft cel look), then a few peach glints
    const L: [number, number, number][] = [];
    for (let i = 0; i < 34; i++) L.push([r() * 512, r() * 512, 36 + r() * 60]);
    for (const [x, y, s] of L) blob(x, y + s * 0.22, s, '#cbc7ec', 0.85);
    for (const [x, y, s] of L) blob(x - s * 0.1, y - s * 0.14, s * 0.78, '#fdfaf6', 0.92);
    for (let i = 0; i < 10; i++) blob(r() * 512, r() * 512, 20 + r() * 20, '#ffe4d2', 0.35);
    g.globalAlpha = 1;
  }, true, true);
}

export type CardCell = { u: number; v: number };
export const ATLAS_COLS = 4, ATLAS_ROWS = 3;
type FanAsset = { file: string; fan: { cx: number; cy: number; rx: number; ry: number; rotDeg: number; rect: [number, number, number, number] } };

/**
 * the card atlas (4 x 3 cells of 512): cells 0..n-1 = each island's uchiwa (the painted fan of public/lab/meadow/uchiwa cropped to the fan,
 * with the island word in the bundled round ExtraBold, a cream margin and a thin ink stroke so it stays crisp when small), cells 4.. = the
 * wooden name tags (islands, then home). Mipmapped with anisotropy; sampled with a sharper mip bias by the card material.
 */
export async function makeCardAtlas(fans: string[], tags: string[]) {
  const CELL = 512;
  const c = document.createElement('canvas');
  c.width = CELL * ATLAS_COLS;
  c.height = CELL * ATLAS_ROWS;
  const g = c.getContext('2d')!;
  let assets: Record<string, FanAsset> | null = null;
  try {
    assets = (await (await fetch('/lab/meadow/uchiwa/uchiwa.json')).json()).assets;
  } catch {
    assets = null;
  }
  // the words: the chosen face (components/frame/wordPaint.ts) with the exact glyphs loaded first, painted by paintWord (?textfx=old|a|b)
  await ensureWords([...fans, ...tags]);
  const font = (n: number) => wordFontSpec(n);
  const ids = ['u1', 'u3', 'u4', 'u6'];
  const word = (w: string, cx: number, cy: number, maxW: number, maxH: number, col = '#4a3020') => {
    let fs = Math.round(maxH);
    g.font = font(fs);
    while (g.measureText(w).width > maxW && fs > 14) g.font = font((fs -= 2));
    g.save();
    g.translate(cx, cy);
    paintWord(g, [w], fs, () => fs * 0.04, { ink: col, seed: w.length * 7 + fs });
    g.restore();
  };
  for (let i = 0; i < fans.length; i++) {
    const ox = (i % ATLAS_COLS) * CELL, oy = Math.floor(i / ATLAS_COLS) * CELL;
    const id = ids[i % ids.length];
    const a = assets?.[id];
    const im = a ? await new Promise<HTMLImageElement | null>((ok) => { const m = new Image(); m.onload = () => ok(m); m.onerror = () => ok(null); m.src = '/lab/meadow/uchiwa/' + a.file; }) : null;
    let cx = ox + CELL / 2, cy = oy + CELL / 2, rx = CELL * 0.42, ry = CELL * 0.3, rot = 0;
    if (im && a) {
      // the fan crop (its rect plus a margin for the rim) scaled to fill the cell's width
      const [x0, y0, x1, y1] = a.fan.rect;
      const pad = 0.12;
      const sx = (x0 - (x1 - x0) * pad) * im.width, sy = (y0 - (y1 - y0) * pad) * im.height;
      const sw = (x1 - x0) * (1 + 2 * pad) * im.width, sh = (y1 - y0) * (1 + 2 * pad) * im.height;
      const k = (CELL * 0.98) / Math.max(sw, sh);
      const dw = sw * k, dh = sh * k, dx = ox + (CELL - dw) / 2, dy = oy + (CELL - dh) / 2;
      g.drawImage(im, sx, sy, sw, sh, dx, dy, dw, dh);
      cx = dx + (a.fan.cx * im.width - sx) * k;
      cy = dy + (a.fan.cy * im.height - sy) * k;
      rx = a.fan.rx * im.width * k;
      ry = a.fan.ry * im.height * k;
      rot = (a.fan.rotDeg * Math.PI) / 180;
    } else {
      // fallback: a plain painted round fan
      g.fillStyle = '#f2b63c';
      g.beginPath();
      g.ellipse(cx, cy, rx * 1.12, ry * 1.16, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#fff6e0';
      g.beginPath();
      g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.save();
    g.translate(cx, cy);
    g.rotate(rot);
    word(fans[i], 0, 0, rx * 1.55, ry * 0.95);
    g.restore();
  }
  // wooden name tags: a rounded plank with two ropes, the word in cream on umber
  tags.forEach((w, j) => {
    const i = 4 + j, ox = (i % ATLAS_COLS) * CELL, oy = Math.floor(i / ATLAS_COLS) * CELL;
    const W = CELL * 0.92, H = CELL * 0.34, x = ox + (CELL - W) / 2, y = oy + CELL * 0.4;
    g.strokeStyle = '#8a5a33';
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(x + W * 0.22, y + 6);
    g.lineTo(x + W * 0.3, oy + CELL * 0.18);
    g.moveTo(x + W * 0.78, y + 6);
    g.lineTo(x + W * 0.7, oy + CELL * 0.18);
    g.stroke();
    g.fillStyle = '#6b4a2e';
    g.beginPath();
    g.roundRect(x - 4, y - 4, W + 8, H + 10, 34);
    g.fill();
    const gr = g.createLinearGradient(0, y, 0, y + H);
    gr.addColorStop(0, '#e3b072');
    gr.addColorStop(1, '#c98b55');
    g.fillStyle = gr;
    g.beginPath();
    g.roundRect(x, y, W, H, 30);
    g.fill();
    // wood grain
    g.strokeStyle = 'rgba(122,74,38,0.35)';
    g.lineWidth = 3;
    for (let k = 1; k < 4; k++) {
      g.beginPath();
      g.moveTo(x + 30, y + (H * k) / 4);
      g.bezierCurveTo(x + W * 0.4, y + (H * k) / 4 - 6, x + W * 0.6, y + (H * k) / 4 + 6, x + W - 30, y + (H * k) / 4);
      g.stroke();
    }
    word(w, ox + CELL / 2, y + H / 2, W * 0.84, H * 0.62, '#4a2e18');
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

/** a big painted cloud card for the mid-air layer (between the flier and the cloud sea; gives the height its depth) */
export function bigCloudTex() {
  return canvasTex(512, 256, (g) => {
    const r = rng(53);
    const lumps: [number, number, number][] = [];
    for (let i = 0; i < 14; i++) {
      const rad = 30 + r() * 38, t = (i + 0.5) / 14;
      lumps.push([rad + 8 + t * (496 - 2 * rad - 16), 150 - Math.sin(t * Math.PI) * 60 + r() * 30, rad * (0.55 + 0.45 * Math.sin(t * Math.PI))]);
    }
    for (const [x, y, s] of lumps) {
      g.fillStyle = 'rgba(214,212,242,0.95)';
      g.beginPath();
      g.arc(x, y + 6, s, 0, Math.PI * 2);
      g.fill();
    }
    for (const [x, y, s] of lumps) {
      g.fillStyle = 'rgba(252,249,245,0.97)';
      g.beginPath();
      g.arc(x - s * 0.08, y - s * 0.16, s * 0.88, 0, Math.PI * 2);
      g.fill();
    }
    g.globalCompositeOperation = 'destination-out';
    const gr = g.createLinearGradient(0, 200, 0, 256);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(1, 'rgba(0,0,0,1)');
    g.fillStyle = gr;
    g.fillRect(0, 200, 512, 56);
  });
}

/** a little painted butterfly (white, tinted per instance): two rounded wing pairs and a dark body, soft edge */
export function butterflyTex() {
  return canvasTex(64, 64, (g) => {
    g.translate(32, 34);
    for (const sx of [-1, 1]) {
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.ellipse(sx * 13, -8, 13, 11, sx * -0.5, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.ellipse(sx * 10, 9, 9, 8, sx * 0.5, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(160,120,200,0.35)';
      g.beginPath();
      g.arc(sx * 15, -9, 4, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#6b4a2e';
    g.beginPath();
    g.ellipse(0, 0, 2.6, 12, 0, 0, Math.PI * 2);
    g.fill();
  });
}

/** a low cloud bank seen from above (lies flat on the sea): a cluster of soft round lumps, shade on the south side, no straight edge */
export function bankTex() {
  return canvasTex(512, 320, (g) => {
    const r = rng(41);
    const L: [number, number, number][] = [];
    for (let i = 0; i < 22; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r());
      L.push([256 + Math.cos(a) * d * 170, 160 + Math.sin(a) * d * 90, 34 + r() * 40 * (1.2 - d * 0.6)]);
    }
    for (const [x, y, s] of L) {
      g.fillStyle = 'rgba(205,200,238,0.9)';
      g.beginPath();
      g.arc(x, y + s * 0.22, s, 0, Math.PI * 2);
      g.fill();
    }
    for (const [x, y, s] of L) {
      g.fillStyle = 'rgba(253,251,248,0.96)';
      g.beginPath();
      g.arc(x - s * 0.06, y - s * 0.12, s * 0.84, 0, Math.PI * 2);
      g.fill();
    }
  });
}

/** the ring's small crowns seen from high up: 3 soft lumps (~120 triangles: tiny on screen, the plush normals keep them round) */
export function smallCrownGeo() {
  const parts = [lump(0.3, 0, 0.72, 0, 5, 1), lump(0.21, 0.2, 0.6, 0.08, 6, 0), lump(0.2, -0.18, 0.62, -0.1, 7, 0)];
  return shadeUnder(plushNormals(mergeGeometries(parts.map((p) => p.toNonIndexed())), 0, 0.68, 0, 0.65));
}

/**
 * the meadow's ground paint on a floating island's grass top: the painted tile (colour-preserving: tile / its mean colour) sampled flat
 * in object space (x, z) where the surface faces up, fading out down the lip; the clay sides keep their brushed bands
 */
export function paintTop(m: THREE.Material, p: PaintTex, scale: number) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, rr) => {
    prev?.call(m, sh, rr);
    sh.uniforms.uTop = { value: p.tex };
    sh.uniforms.uTopInv = { value: p.inv };
    sh.vertexShader = 'varying vec3 vTopP;\nvarying float vTopN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvTopP = position;\nvTopN = normal.y;');
    sh.fragmentShader = 'uniform sampler2D uTop;\nuniform vec3 uTopInv;\nvarying vec3 vTopP;\nvarying float vTopN;\n' + sh.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
  { float w = smoothstep(0.55, 0.85, vTopN);
    vec3 t = texture2D(uTop, vTopP.xz * ${scale.toFixed(3)}).rgb * uTopInv;
    diffuseColor.rgb *= mix(vec3(1.0), t, w); }`,
    );
  };
  const k0 = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => k0() + 'top';
}
