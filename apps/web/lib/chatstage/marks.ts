// Chat stage: the flat mark sprites (sweat, hearts ...) drawn once on a small canvas each (cream / ink outline, flat colours, NO glow, no blur), shared by every actor.
import * as THREE from 'three';
import type { WazaMarkKind as MarkKind } from './waza/types';

const INK = '#1d1633'; const SZ = 128;
type Ctx = CanvasRenderingContext2D;
const ink = (g: Ctx, w = 7) => { g.lineWidth = w; g.strokeStyle = INK; g.lineJoin = 'round'; g.lineCap = 'round'; };
const heart = (g: Ctx, cx: number, cy: number, s: number) => { g.beginPath(); g.moveTo(cx, cy + s * 0.9); g.bezierCurveTo(cx - s * 1.5, cy - s * 0.1, cx - s * 0.8, cy - s * 1.1, cx, cy - s * 0.35); g.bezierCurveTo(cx + s * 0.8, cy - s * 1.1, cx + s * 1.5, cy - s * 0.1, cx, cy + s * 0.9); g.closePath(); };
const star4 = (g: Ctx, cx: number, cy: number, r: number, i = 0.28) => { g.beginPath(); for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4 - Math.PI / 2; const rr = k % 2 ? r * i : r; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } g.closePath(); };
const DRAW: Record<MarkKind, (g: Ctx) => void> = {
  heart: (g) => { heart(g, 64, 62, 34); ink(g); g.stroke(); g.fillStyle = '#ff6f91'; g.fill(); },
  sweat: (g) => { g.beginPath(); g.moveTo(64, 16); g.bezierCurveTo(98, 62, 98, 108, 64, 108); g.bezierCurveTo(30, 108, 30, 62, 64, 16); g.closePath(); ink(g); g.stroke(); g.fillStyle = '#8fd8ff'; g.fill(); g.beginPath(); g.arc(50, 80, 8, 0, 6.3); g.fillStyle = '#e9f8ff'; g.fill(); },
  lines: (g) => { for (const a of [-0.75, -0.25, 0.25, 0.75]) { const x0 = 64 + Math.sin(a) * 26, y0 = 112 - Math.cos(a) * 26, x1 = 64 + Math.sin(a) * 66, y1 = 112 - Math.cos(a) * 66; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); ink(g, 15); g.stroke(); g.strokeStyle = '#fff4d8'; g.lineWidth = 7; g.stroke(); } },
  anger: (g) => { g.strokeStyle = INK; g.lineWidth = 7; g.fillStyle = '#e8573d'; for (const [dx, dy, r] of [[-1, -1, 0], [1, -1, 0], [-1, 1, 0], [1, 1, 0]] as const) { void r; g.beginPath(); g.moveTo(64 + dx * 8, 64 + dy * 8); g.quadraticCurveTo(64 + dx * 30, 64 + dy * 8, 64 + dx * 42, 64 + dy * 42); g.quadraticCurveTo(64 + dx * 8, 64 + dy * 30, 64 + dx * 8, 64 + dy * 8); g.closePath(); g.stroke(); g.fill(); } },
  sparkle: (g) => { star4(g, 64, 64, 54); ink(g); g.stroke(); g.fillStyle = '#ffe27a'; g.fill(); star4(g, 98, 28, 18); g.stroke(); g.fill(); },
  tears: (g) => { for (const [x, y] of [[40, 56], [88, 70]]) { g.beginPath(); g.moveTo(x, y - 34); g.bezierCurveTo(x + 30, y + 6, x + 30, y + 40, x, y + 40); g.bezierCurveTo(x - 30, y + 40, x - 30, y + 6, x, y - 34); g.closePath(); ink(g, 6); g.stroke(); g.fillStyle = '#7fc4ff'; g.fill(); } },
  dust: (g) => { g.fillStyle = '#efe6d2'; ink(g, 6); for (const [x, y, r] of [[40, 82, 24], [70, 70, 30], [98, 86, 22], [64, 96, 20]] as const) { g.beginPath(); g.arc(x, y, r, 0, 6.3); g.stroke(); g.fill(); } g.beginPath(); g.arc(64, 90, 26, 0, 6.3); g.fillStyle = '#efe6d2'; g.fill(); },
  zzz: (g) => { const z = (x: number, y: number, s: number) => { g.beginPath(); g.moveTo(x, y); g.lineTo(x + s, y); g.lineTo(x, y + s); g.lineTo(x + s, y + s); ink(g, 15); g.stroke(); g.strokeStyle = '#d9d2ff'; g.lineWidth = 8; g.stroke(); }; z(20, 62, 40); z(66, 22, 30); },
  star: (g) => { const s5 = (cx: number, cy: number, r: number) => { g.beginPath(); for (let k = 0; k < 10; k++) { const a = (k * Math.PI) / 5 - Math.PI / 2; const rr = k % 2 ? r * 0.45 : r; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } g.closePath(); ink(g, 6); g.stroke(); g.fillStyle = '#ffe27a'; g.fill(); }; s5(40, 70, 28); s5(88, 44, 24); s5(78, 98, 16); },
  blush: (g) => { g.fillStyle = '#ff8fa8'; ink(g, 5); for (const x of [34, 64, 94]) { g.beginPath(); g.moveTo(x - 10, 92); g.lineTo(x + 8, 36); g.lineWidth = 12; g.strokeStyle = '#ff8fa8'; g.stroke(); } },
};
const cache = new Map<MarkKind, THREE.Texture>();
export function markTexture(kind: MarkKind): THREE.Texture {
  let t = cache.get(kind); if (t) return t;
  const c = document.createElement('canvas'); c.width = c.height = SZ; const g = c.getContext('2d')!; DRAW[kind](g);
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; cache.set(kind, t); return t;
}
