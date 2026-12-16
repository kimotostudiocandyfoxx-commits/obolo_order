import * as THREE from 'three';
import type { GoodsKind } from '@obolo/shared';
import { fitArt, maskOf, outlineOf } from './shape';

/**
 * 3D goods (client 2026-12-16, グッズを3Dで作る魔法): the standard goods as code templates — ¥0 an item. Every model is
 * built here from three.js primitives (self-made, MIT, this repository; no downloaded models, so no third-party
 * licence), low-poly and UV-mapped, with the member's art as a texture on the print area and a base colour that can be
 * recoloured. One world unit ≈ the item's height; the item stands centred on the origin, its base at y = -0.5.
 *
 * Kinds that exist in the app today (PLANET_GOODS_KINDS) map to templates with templateOfKind(); キャップ, キャンバス
 * and スマホケース are new kinds the craft flow can add later.
 */

export type GoodsTemplateId = 'tshirt' | 'mug' | 'tote' | 'cap' | 'acrylic' | 'sticker' | 'badge' | 'canvas' | 'phonecase';

export type GoodsTemplate = {
  id: GoodsTemplateId;
  ja: string;
  /** colours the member can pick for the item's body (the first is the default) */
  bases: string[];
  /** needs a cut-out art (its alpha shapes the item): アクスタ, ステッカー */
  cutout?: boolean;
};

export const GOODS_TEMPLATES: GoodsTemplate[] = [
  { id: 'tshirt', ja: 'Tシャツ', bases: ['#f7f5ef', '#2b2a33', '#c9d6e8', '#e8c9cf', '#d7e3c4'] },
  { id: 'mug', ja: 'マグカップ', bases: ['#f6f3ec', '#26232b', '#e9d9bf', '#cfe0ea'] },
  { id: 'tote', ja: 'トート', bases: ['#ebe3cf', '#2d2a30', '#c8d3c0'] },
  { id: 'cap', ja: 'キャップ', bases: ['#f1eee6', '#2c2a33', '#b9c9de', '#d9b8a8'] },
  { id: 'acrylic', ja: 'アクスタ', bases: ['#eef6ff'], cutout: true },
  { id: 'sticker', ja: 'ステッカー', bases: ['#ffffff'], cutout: true },
  { id: 'badge', ja: '缶バッジ', bases: ['#c9ccd2'] },
  { id: 'canvas', ja: 'キャンバス', bases: ['#efe6d4'] },
  { id: 'phonecase', ja: 'スマホケース', bases: ['#f4f1ea', '#29262d', '#d8c3e6', '#c6e0d8'] },
];

export const templateOf = (id: GoodsTemplateId) => GOODS_TEMPLATES.find((t) => t.id === id)!;

/** today's goods kinds → their template */
export function templateOfKind(kind: GoodsKind | string): GoodsTemplateId {
  switch (kind) {
    case 'Tシャツ':
      return 'tshirt';
    case 'マグカップ':
      return 'mug';
    case 'トート':
      return 'tote';
    case 'ステッカー':
      return 'sticker';
    case 'アクスタ':
      return 'acrylic';
    case '缶バッジ':
      return 'badge';
    default:
      return 'canvas';
  }
}

export type ArtSource = HTMLImageElement | HTMLCanvasElement | ImageBitmap;
export type BuildOptions = {
  template: GoodsTemplateId;
  art: ArtSource;
  /** body colour (defaults to the template's first) */
  base?: string;
  /** a thin ink line round the item (our painted look); off for snapshots of tiny icons if wanted */
  ink?: boolean;
};

const artSize = (a: ArtSource) => ({ w: 'naturalWidth' in a && a.naturalWidth ? a.naturalWidth : a.width, h: 'naturalHeight' in a && a.naturalHeight ? a.naturalHeight : a.height });

const tex = (src: TexImageSource | HTMLCanvasElement, opts: { repeat?: [number, number]; offset?: [number, number]; wrap?: boolean } = {}) => {
  const t = new THREE.Texture(src as HTMLImageElement);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (opts.wrap) t.wrapS = THREE.RepeatWrapping;
  if (opts.repeat) t.repeat.set(...opts.repeat);
  if (opts.offset) t.offset.set(...opts.offset);
  t.needsUpdate = true;
  return t;
};

const canvasOf = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
};

const cloth = (color: string, rough = 0.92) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0 });

/** a soft dark ink line: the mesh drawn again, pushed out along its normals, back faces only */
const inkOf = (thickness: number) => {
  const m = new THREE.MeshBasicMaterial({ color: '#2b211c', side: THREE.BackSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed += normalize(normal) * ${thickness.toFixed(4)};`);
  };
  return m;
};
const withInk = (g: THREE.Group, on: boolean, thickness = 0.006) => {
  if (!on) return g;
  const ink = inkOf(thickness);
  const add: THREE.Mesh[] = [];
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.userData.noInk) return;
    const line = new THREE.Mesh(m.geometry, ink);
    line.position.copy(m.position);
    line.quaternion.copy(m.quaternion);
    line.scale.copy(m.scale);
    line.userData.ink = true;
    line.renderOrder = -1;
    add.push(line);
    (line.userData as { parent?: THREE.Object3D }).parent = m.parent ?? g;
  });
  for (const l of add) ((l.userData as { parent: THREE.Object3D }).parent).add(l);
  return g;
};

/** the art as a canvas cropped to a cover-fit window, with optional rounded corners (cases, canvases) */
const coverCanvas = (art: ArtSource, area: { w: number; h: number }, px: number, radius = 0, ground = '#fbf7ef') => {
  const s = artSize(art);
  // a cut-out art (transparent round its subject) is shown whole on a paper ground; a painting fills edge to edge
  const f = fitArt(s, area, hasAlpha(art) ? 'contain' : 'cover');
  const c = canvasOf(px, (px * area.h) / area.w);
  const ctx = c.getContext('2d')!;
  if (radius > 0) {
    const r = (radius / area.w) * c.width;
    ctx.beginPath();
    ctx.roundRect(0, 0, c.width, c.height, r);
    ctx.clip();
  }
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, c.width, c.height);
  if (hasAlpha(art)) {
    const k = Math.min(c.width / s.w, c.height / s.h) * 0.9;
    ctx.drawImage(art as CanvasImageSource, (c.width - s.w * k) / 2, (c.height - s.h * k) / 2, s.w * k, s.h * k);
    return c;
  }
  // uv.y is from the bottom (GL); the canvas is top-down
  ctx.drawImage(art as CanvasImageSource, f.uv.x * s.w, (1 - f.uv.y - f.uv.h) * s.h, f.uv.w * s.w, f.uv.h * s.h, 0, 0, c.width, c.height);
  return c;
};

const alphaCache = new WeakMap<object, boolean>();
/** whether an art is a cut-out (a real share of transparent pixels), read once at a small size */
export function hasAlpha(art: ArtSource): boolean {
  const hit = alphaCache.get(art);
  if (hit !== undefined) return hit;
  const c = canvasOf(48, 48);
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(art as CanvasImageSource, 0, 0, 48, 48);
  const d = ctx.getImageData(0, 0, 48, 48).data;
  let clear = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 128) clear++;
  const v = clear > 48 * 48 * 0.05;
  alphaCache.set(art, v);
  return v;
}

/** a flat print (decal) of the art, contain-fitted inside an area, slightly in front of a surface */
const printPlane = (art: ArtSource, area: { w: number; h: number }) => {
  const f = fitArt(artSize(art), area, 'contain');
  const mat = new THREE.MeshStandardMaterial({ map: tex(art as TexImageSource), transparent: true, alphaTest: 0.02, roughness: 0.88, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(f.w, f.h), mat);
  m.userData.noInk = true;
  return m;
};

function tshirt(art: ArtSource, base: string) {
  const g = new THREE.Group();
  // the silhouette of the app's 2D mock-up (GoodsMock's T-shirt path, viewBox 0..100), in world units
  const P = (x: number, y: number) => new THREE.Vector2((x - 50) / 100, (50 - y) / 100);
  const s = new THREE.Shape();
  s.moveTo(P(31, 8).x, P(31, 8).y);
  s.lineTo(P(42, 4).x, P(42, 4).y);
  s.quadraticCurveTo(P(50, 13).x, P(50, 13).y, P(58, 4).x, P(58, 4).y);
  for (const [x, y] of [[69, 8], [95, 25], [83, 41], [74, 35], [74, 97], [26, 97], [26, 35], [17, 41], [5, 25], [31, 8]]) s.lineTo(P(x, y).x, P(x, y).y);
  const depth = 0.1;
  const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.018, bevelSegments: 4, curveSegments: 10 });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  g.add(new THREE.Mesh(geo, cloth(base)));
  // the print on the chest
  const print = printPlane(art, { w: 0.36, h: 0.4 });
  print.position.set(0, 0.07, depth / 2 + 0.036);
  g.add(print);
  return g;
}

function mug(art: ArtSource, base: string) {
  const g = new THREE.Group();
  const r = 0.34;
  const h = 0.78;
  // the body's outside is one wrap texture: the base colour all round, the art (contain) on the front 150°
  const W = 2048;
  const H = Math.round((W * h) / (2 * Math.PI * r));
  const c = canvasOf(W, H);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);
  const band = { w: W * (150 / 360), h: H * 0.82 };
  const s = artSize(art);
  const f = fitArt(s, band, 'contain');
  ctx.drawImage(art as CanvasImageSource, W / 2 - f.w / 2, H / 2 - f.h / 2, f.w, f.h);
  // thetaStart -π puts u = 0.5 (the canvas centre) at +z, facing the viewer
  const outer = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.97, h, 64, 1, true, -Math.PI), new THREE.MeshStandardMaterial({ map: tex(c), roughness: 0.5, metalness: 0 }));
  g.add(outer);
  const inside = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.93, r * 0.9, h * 0.96, 48, 1, true), new THREE.MeshStandardMaterial({ color: base, roughness: 0.45, side: THREE.BackSide }));
  inside.position.y = h * 0.02;
  inside.userData.noInk = true;
  g.add(inside);
  const bottomIn = new THREE.Mesh(new THREE.CircleGeometry(r * 0.9, 40), new THREE.MeshStandardMaterial({ color: new THREE.Color(base).multiplyScalar(0.82), roughness: 0.5 }));
  bottomIn.rotation.x = -Math.PI / 2;
  bottomIn.position.y = -h * 0.43;
  bottomIn.userData.noInk = true;
  g.add(bottomIn);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.965, 0.022, 10, 64), new THREE.MeshStandardMaterial({ color: base, roughness: 0.38 }));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = h / 2;
  g.add(rim);
  const foot = new THREE.Mesh(new THREE.CircleGeometry(r * 0.97, 40), new THREE.MeshStandardMaterial({ color: base, roughness: 0.6 }));
  foot.rotation.x = Math.PI / 2;
  foot.position.y = -h / 2;
  g.add(foot);
  // the handle on the right
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.045, 14, 32, Math.PI), new THREE.MeshStandardMaterial({ color: base, roughness: 0.38 }));
  handle.rotation.z = -Math.PI / 2;
  handle.scale.set(1, 0.85, 1);
  handle.position.set(r - 0.01, 0.02, 0);
  g.add(handle);
  g.scale.setScalar(1.05);
  return g;
}

function tote(art: ArtSource, base: string) {
  const g = new THREE.Group();
  const w = 0.82;
  const h = 0.82;
  const d = 0.07;
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d, 1, 1, 1), cloth(base));
  body.position.y = -0.09;
  g.add(body);
  const print = printPlane(art, { w: 0.62, h: 0.6 });
  print.position.set(0, -0.08, d / 2 + 0.002);
  g.add(print);
  const strap = cloth(new THREE.Color(base).multiplyScalar(0.9).getStyle());
  for (const z of [d / 2 - 0.012, -d / 2 + 0.012]) {
    const hnd = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.016, 8, 28, Math.PI), strap);
    hnd.scale.set(1, 1.25, 1);
    hnd.position.set(0, h / 2 - 0.09, z);
    g.add(hnd);
  }
  return g;
}

function cap(art: ArtSource, base: string) {
  const g = new THREE.Group();
  const R = 0.42;
  // the crown's texture: base colour all round, the art on the front panel (u = 0.25 faces +z on a three.js sphere)
  const W = 2048;
  const H = 512;
  const c = canvasOf(W, H);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);
  // panel seams, a quiet darker line every 60°
  ctx.strokeStyle = new THREE.Color(base).multiplyScalar(0.8).getStyle();
  ctx.lineWidth = 6;
  for (let i = 0; i < 6; i++) {
    const x = (W * (i + 0.5)) / 6;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  const panel = { w: W * (76 / 360), h: H * 0.66 };
  const f = fitArt(artSize(art), panel, 'contain');
  // v = 1 is the crown's top, v = 0 its edge: the panel sits a little below the middle of that band
  ctx.drawImage(art as CanvasImageSource, W * 0.25 - f.w / 2, H * 0.6 - f.h / 2, f.w, f.h);
  const crown = new THREE.Mesh(new THREE.SphereGeometry(R, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex(c), roughness: 0.9, metalness: 0 }));
  crown.scale.set(1, 0.92, 1.06);
  g.add(crown);
  const button = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 8), cloth(base));
  button.position.y = R * 0.92;
  g.add(button);
  // the brim: half an ellipse in front, slightly curved down
  const bs = new THREE.Shape();
  bs.absellipse(0, 0, R * 0.92, R * 1.05, 0, Math.PI, false, 0);
  const brimGeo = new THREE.ExtrudeGeometry(bs, { depth: 0.018, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2, curveSegments: 24 });
  const pos = brimGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) - 0.06 * (pos.getX(i) / R) ** 2);
  brimGeo.computeVertexNormals();
  const brim = new THREE.Mesh(brimGeo, cloth(base, 0.85));
  // the brim starts under the crown's front edge and reaches out past it, dipping a little
  brim.rotation.x = Math.PI / 2 + 0.2;
  brim.position.set(0, 0.03, R * 0.22);
  g.add(brim);
  g.position.y = -0.1;
  const wrap = new THREE.Group();
  wrap.add(g);
  wrap.scale.setScalar(1.25);
  return wrap;
}

/** the art's alpha at a small size, its die-cut outline grown by `margin` (in art pixels at 256 px), in world units */
function cutShape(art: ArtSource, margin: number, height: number) {
  const s = artSize(art);
  const k = 256 / Math.max(s.w, s.h);
  const pad = margin + 4;
  const w = Math.round(s.w * k) + pad * 2;
  const h = Math.round(s.h * k) + pad * 2;
  const c = canvasOf(w, h);
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(art as CanvasImageSource, pad, pad, w - pad * 2, h - pad * 2);
  const px = ctx.getImageData(0, 0, w, h).data;
  const a = new Uint8Array(w * h);
  let opaque = 0;
  for (let i = 0; i < w * h; i++) {
    a[i] = px[i * 4 + 3];
    if (a[i] > 200) opaque++;
  }
  // an art with no alpha (a full painting): a rounded rectangle, the classic card-type acrylic
  const full = opaque > (w - pad * 2) * (h - pad * 2) * 0.97;
  const unit = height / (h - pad * 2);
  const shape = new THREE.Shape();
  if (full) {
    const ww = (w - pad * 2) * unit;
    const hh = height;
    shape.moveTo(-ww / 2, -hh / 2);
    const r = Math.min(ww, hh) * 0.06 + margin * unit;
    const e = margin * unit;
    shape.absarc(-ww / 2 + r - e, -hh / 2 + r - e, r, Math.PI, Math.PI * 1.5, false);
    shape.absarc(ww / 2 - r + e, -hh / 2 + r - e, r, Math.PI * 1.5, Math.PI * 2, false);
    shape.absarc(ww / 2 - r + e, hh / 2 - r + e, r, 0, Math.PI * 0.5, false);
    shape.absarc(-ww / 2 + r - e, hh / 2 - r + e, r, Math.PI * 0.5, Math.PI, false);
    return { shape, artW: ww, artH: hh, bottom: -hh / 2 - margin * unit };
  }
  const mask = maskOf(a, w, h, margin);
  const pts = outlineOf(mask, w, h, 1.1);
  let bottom = Infinity;
  pts.forEach(([x, y], i) => {
    const X = (x - w / 2) * unit;
    const Y = (h / 2 - y) * unit;
    bottom = Math.min(bottom, Y);
    if (i === 0) shape.moveTo(X, Y);
    else shape.lineTo(X, Y);
  });
  return { shape, artW: (w - pad * 2) * unit, artH: height, bottom };
}

function acrylic(art: ArtSource) {
  const g = new THREE.Group();
  const depth = 0.045;
  const { shape, artW, artH, bottom } = cutShape(art, 7, 0.86);
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2, curveSegments: 8 });
  geo.translate(0, 0, -depth / 2);
  const clear = new THREE.MeshStandardMaterial({ color: '#eef6ff', transparent: true, opacity: 0.24, roughness: 0.06, metalness: 0, depthWrite: false });
  const plate = new THREE.Mesh(geo, clear);
  plate.renderOrder = 2;
  plate.userData.noInk = true;
  const print = printPlane(art, { w: artW, h: artH });
  (print.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  (print.material as THREE.MeshStandardMaterial).roughness = 0.5;
  // printed on the front face (as UV-printed stands are), so the clear plate does not fog the art
  print.position.z = depth / 2 + 0.0075;
  const piece = new THREE.Group();
  piece.add(print, plate);
  g.add(piece);
  const bw = Math.min(0.72, artW * 0.75 + 0.2);
  const bs = new THREE.Shape();
  bs.absellipse(0, 0, bw / 2, 0.15, 0, Math.PI * 2, false, 0);
  const baseGeo = new THREE.ExtrudeGeometry(bs, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2, curveSegments: 32 });
  const base = new THREE.Mesh(baseGeo, clear.clone());
  base.rotation.x = -Math.PI / 2;
  base.position.y = -0.5;
  base.userData.noInk = true;
  base.renderOrder = 2;
  g.add(base);
  // the piece stands in the clear base, its lowest point sunk 3 cm into the slot
  piece.position.y = -0.5 + 0.05 - bottom - 0.03;
  return g;
}

function sticker(art: ArtSource) {
  const g = new THREE.Group();
  const { shape, artW, artH } = cutShape(art, 11, 0.8);
  const depth = 0.012;
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1, curveSegments: 8 });
  const paper = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.55 }));
  g.add(paper);
  const print = printPlane(art, { w: artW, h: artH });
  (print.material as THREE.MeshStandardMaterial).roughness = 0.42;
  print.position.z = depth + 0.0035;
  g.add(print);
  // a sticker lies a little tilted back, like one just peeled
  g.rotation.x = -0.12;
  return g;
}

function badge(art: ArtSource) {
  const g = new THREE.Group();
  const r = 0.42;
  const dome = 0.05;
  // the printed front: a ring-gridded disc pushed into a low dome, planar UVs so the print is not stretched
  const face = new THREE.RingGeometry(0, r, 72, 14);
  const pos = face.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const p = Math.hypot(pos.getX(i), pos.getY(i)) / r;
    pos.setZ(i, dome * (1 - p * p) + 0.04);
  }
  face.computeVertexNormals();
  const c = coverCanvas(art, { w: 1, h: 1 }, 1024);
  const front = new THREE.Mesh(face, new THREE.MeshStandardMaterial({ map: tex(c), roughness: 0.62, metalness: 0 }));
  g.add(front);
  // the rolled metal edge and the back
  const edge = new THREE.Mesh(new THREE.TorusGeometry(r, 0.04, 12, 72), new THREE.MeshStandardMaterial({ color: '#d5d8de', roughness: 0.3, metalness: 0.7 }));
  g.add(edge);
  const back = new THREE.Mesh(new THREE.CircleGeometry(r, 48), new THREE.MeshStandardMaterial({ color: '#c3c6cc', roughness: 0.35, metalness: 0.6 }));
  back.rotation.y = Math.PI;
  back.position.z = -0.03;
  g.add(back);
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 8), new THREE.MeshStandardMaterial({ color: '#9aa0a8', roughness: 0.3, metalness: 0.8 }));
  pin.rotation.z = Math.PI / 2;
  pin.position.set(0, 0.05, -0.05);
  g.add(pin);
  g.scale.setScalar(1.1);
  return g;
}

function canvasPanel(art: ArtSource, base: string) {
  const s = artSize(art);
  const ar = s.w / s.h;
  const h = ar > 1 ? 1 / ar : 1;
  const w = ar > 1 ? 1 : ar;
  const d = 0.06;
  const cut = hasAlpha(art);
  const front = new THREE.MeshStandardMaterial({ map: tex(cut ? coverCanvas(art, { w, h }, 1024, 0, '#f6efe2') : (art as TexImageSource)), roughness: 0.95 });
  // the sides wrap in the art's own edge colour, like a gallery-wrapped canvas
  const c = canvasOf(8, 8);
  const cx = c.getContext('2d')!;
  cx.drawImage(art as CanvasImageSource, 0, 0, 8, 8);
  const px = cx.getImageData(0, 0, 8, 8).data;
  let rr = 0, gg = 0, bb = 0, n = 0;
  for (let i = 0; i < 64; i++) {
    const x = i % 8;
    const y = (i / 8) | 0;
    if (x > 0 && x < 7 && y > 0 && y < 7) continue;
    rr += px[i * 4];
    gg += px[i * 4 + 1];
    bb += px[i * 4 + 2];
    n++;
  }
  const side = new THREE.MeshStandardMaterial({ color: cut ? '#f6efe2' : new THREE.Color(`rgb(${Math.round(rr / n)},${Math.round(gg / n)},${Math.round(bb / n)})`), roughness: 0.95 });
  const back = new THREE.MeshStandardMaterial({ color: base, roughness: 1 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [side, side, side, side, front, back]);
  const g = new THREE.Group();
  g.add(box);
  g.scale.setScalar(0.98);
  return g;
}

function phonecase(art: ArtSource, base: string) {
  const g = new THREE.Group();
  const w = 0.48;
  const h = 0.98;
  const r = 0.075;
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -h / 2);
  s.lineTo(w / 2 - r, -h / 2);
  s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  s.lineTo(w / 2, h / 2 - r);
  s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  s.lineTo(-w / 2 + r, h / 2);
  s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  s.lineTo(-w / 2, -h / 2 + r);
  s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  const depth = 0.06;
  const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 4, curveSegments: 10 });
  geo.translate(0, 0, -depth / 2);
  g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: base, roughness: 0.5 })));
  // the printed back, edge to edge (cover), rounded like the case
  const pw = w - 0.03;
  const ph = h - 0.03;
  const c = coverCanvas(art, { w: pw, h: ph }, 768, r - 0.012);
  const print = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshStandardMaterial({ map: tex(c), transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 }));
  print.position.z = depth / 2 + 0.021;
  print.userData.noInk = true;
  g.add(print);
  // the camera bump, top left
  const bump = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.17, 0.03), new THREE.MeshStandardMaterial({ color: new THREE.Color(base).multiplyScalar(0.7), roughness: 0.35 }));
  bump.position.set(-w / 2 + 0.13, h / 2 - 0.13, depth / 2 + 0.035);
  g.add(bump);
  for (const [x, y] of [[-0.04, 0.04], [0.04, -0.04]]) {
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 24), new THREE.MeshStandardMaterial({ color: '#141418', roughness: 0.15, metalness: 0.3 }));
    lens.rotation.x = Math.PI / 2;
    lens.position.set(bump.position.x + x, bump.position.y + y, bump.position.z + 0.017);
    lens.userData.noInk = true;
    g.add(lens);
  }
  return g;
}

/** one goods item as a three.js group (dispose with disposeGoods when done) */
export function buildGoods(o: BuildOptions): THREE.Group {
  const t = templateOf(o.template);
  const base = o.base ?? t.bases[0];
  let g: THREE.Group;
  switch (o.template) {
    case 'tshirt':
      g = tshirt(o.art, base);
      break;
    case 'mug':
      g = mug(o.art, base);
      break;
    case 'tote':
      g = tote(o.art, base);
      break;
    case 'cap':
      g = cap(o.art, base);
      break;
    case 'acrylic':
      g = acrylic(o.art);
      break;
    case 'sticker':
      g = sticker(o.art);
      break;
    case 'badge':
      g = badge(o.art);
      break;
    case 'phonecase':
      g = phonecase(o.art, base);
      break;
    default:
      g = canvasPanel(o.art, base);
  }
  const root = new THREE.Group();
  root.add(g);
  root.userData.template = o.template;
  withInk(root, o.ink !== false);
  return root;
}

/** frees every geometry, material and texture of an item */
export function disposeGoods(root: THREE.Object3D) {
  const seen = new Set<unknown>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    if (!seen.has(m.geometry)) seen.add(m.geometry), m.geometry.dispose();
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const mat of mats) {
      if (seen.has(mat)) continue;
      seen.add(mat);
      const mm = mat as THREE.MeshStandardMaterial;
      mm.map?.dispose();
      mat.dispose();
    }
  });
}
