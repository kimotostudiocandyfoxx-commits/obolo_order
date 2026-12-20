import * as THREE from 'three';
import { C, canvas, leaf, rng, stroke } from './paint';
import { INK, brushFlow, inkLine } from './paintBrush';

/**
 * The skylight's NEW art and its exit effects (owner 12/19: "the window still looks like a cheap picture, it pops open"), ?exitfx=new
 * (default; old = skylight.ts skyTex and the 1.45 s glide):
 *
 *   skyTexHi    the window painted at 1.6x (2048 px wide), matte and hand-painted (owner 12/20: "shiny, plastic"): a honey-wood ring with
 *               real grain, a knot and a soft shade where it turns into the opening (no lit bevel bands), matte brass hinge straps, an ivy
 *               vine with drawn leaves and blossoms, soft ink outlines; two sashes of leaded glass where every diamond pane is its own
 *               watercolour tint (pooled edges, broad uneven washes across), thin soft wobbly lead, at most one faint flat patch of sky light (no glossy
 *               bands); grained wood frames, matte brass knuckles. No latch (12/20)
 *   portholeHi  Mercury: after its theme painter (shellRoom.shellSkylightTex) the sashes are repainted as a brass porthole's two glass
 *               halves (no leading), with clamp dogs on the ring and a scalloped shell rim round it
 *   createSkyFx one small extra mesh (one draw, transparent): the contact shadow on the ceiling round the frame, a fan of flat painted light
 *               shafts falling into the room, and a dozen leaves / petals that drift in through the opening (all moved in its vertex shader)
 */
export const HI_W = 1280;
export const HI_K = 1.6;

const brassGrad = (g: CanvasRenderingContext2D, x: number, y: number, r: number) => {
  // matte brass (owner 12/20: nothing glossy): a narrow, soft tone range
  const b = g.createRadialGradient(x - r * 0.2, y - r * 0.2, r * 0.2, x, y, r * 1.2);
  b.addColorStop(0, '#e2bd7c');
  b.addColorStop(1, '#b8874a');
  return b;
};
/** watercolour wash: a few jittered blobs at low alpha, the last one's edge a touch darker (the pigment pooling at a wet edge) */
const wash = (g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, col: [number, number, number], a: number, R: () => number) => {
  const blob = (sx: number, sy: number, k: number) => {
    g.beginPath();
    const n = 36, ph = R() * 6.28, ph2 = R() * 6.28;
    for (let i = 0; i <= n; i++) {
      // a smooth, irregular outline (no facets): two slow waves round the blob
      const t = (i / n) * Math.PI * 2, j = 1 + 0.13 * Math.sin(t * 3 + ph) + 0.07 * Math.sin(t * 5 + ph2);
      const px = x + sx + Math.cos(t) * rx * k * j, py = y + sy + Math.sin(t) * ry * k * j;
      i ? g.lineTo(px, py) : g.moveTo(px, py);
    }
    g.closePath();
  };
  for (let k = 0; k < 3; k++) {
    blob((R() - 0.5) * rx * 0.3, (R() - 0.5) * ry * 0.3, 1 - k * 0.22);
    g.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${a})`;
    g.fill();
  }
  g.lineWidth = 1.6;
  g.strokeStyle = `rgba(${col[0] - 40},${col[1] - 40},${col[2] - 40},${a * 0.9})`;
  g.stroke();
};
/** wood grain along an arc band (or a straight bar when cx is null): thin wavy darker lines, a few pale streaks, a knot; matte */
const grainArc = (g: CanvasRenderingContext2D, cx: number, cy: number, r0: number, r1: number, a0: number, a1: number, R: () => number) => {
  g.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const r = r0 + R() * (r1 - r0), s0 = a0 + R() * (a1 - a0), len = 0.25 + R() * 0.9, dark = R() < 0.72;
    g.lineWidth = dark ? 0.8 + R() * 1.1 : 2 + R() * 2;
    g.strokeStyle = dark ? `rgba(104,58,26,${0.22 + R() * 0.25})` : `rgba(236,196,136,${0.16 + R() * 0.14})`;
    g.beginPath();
    for (let k = 0; k <= 12; k++) {
      const a = s0 + (len * k) / 12, rr = r + Math.sin(k * 0.9 + i) * 1.6;
      const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
      k ? g.lineTo(px, py) : g.moveTo(px, py);
    }
    g.stroke();
  }
};
const grainBar = (g: CanvasRenderingContext2D, x0: number, y0: number, w: number, h: number, R: () => number) => {
  g.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const x = x0 + 1.5 + R() * (w - 3), dark = R() < 0.7;
    g.lineWidth = dark ? 0.8 + R() : 1.8 + R() * 1.5;
    g.strokeStyle = dark ? `rgba(104,58,26,${0.25 + R() * 0.2})` : `rgba(236,196,136,${0.18})`;
    g.beginPath();
    for (let k = 0; k <= 16; k++) {
      const y = y0 + (h * k) / 16, px = x + Math.sin(k * 0.7 + i * 2) * 1.2;
      k ? g.lineTo(px, y) : g.moveTo(px, y);
    }
    g.stroke();
  }
};
const circ = (g: CanvasRenderingContext2D, x: number, y: number, r: number) => (g.beginPath(), g.arc(x, y, r, 0, Math.PI * 2));
const arcPts = (cx: number, cy: number, r: number, a0: number, a1: number, n: number) => Array.from({ length: n }, (_, i) => { const a = a0 + ((a1 - a0) * i) / (n - 1); return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as [number, number]; });
/** a flat band between two radii over an angle range */
const band = (g: CanvasRenderingContext2D, cx: number, cy: number, r0: number, r1: number, a0: number, a1: number, col: string) => {
  g.fillStyle = col;
  g.beginPath();
  g.arc(cx, cy, r1, a0, a1);
  g.arc(cx, cy, r0, a1, a0, true);
  g.closePath();
  g.fill();
};
const rrect = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
};
/** a brass strap with two screws and an ink edge (hinges, the keeper) */
const strap = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => {
  g.fillStyle = brassGrad(g, x + w / 2, y + h / 2, Math.max(w, h) / 2);
  rrect(g, x, y, w, h, h / 2.2);
  g.fill();
  g.lineWidth = 2;
  g.strokeStyle = 'rgba(91,58,34,.8)';
  g.stroke();
  g.fillStyle = 'rgba(255,240,200,.22)';
  rrect(g, x + 3, y + 2.5, w - 6, h * 0.28, h * 0.14);
  g.fill();
  for (const sx of [x + h * 0.55, x + w - h * 0.55]) {
    g.fillStyle = '#7a5226';
    circ(g, sx, y + h / 2, h * 0.17);
    g.fill();
  }
};
const blossom = (g: CanvasRenderingContext2D, x: number, y: number, s: number, col: string) => {
  g.fillStyle = col;
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
    g.beginPath();
    g.ellipse(x + Math.cos(a) * s * 0.55, y + Math.sin(a) * s * 0.55, s * 0.5, s * 0.36, a, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#f6d36a';
  circ(g, x, y, s * 0.24);
  g.fill();
};
/** a drawn leaf: the theme's leaf shape with a soft ink edge */
const inkLeaf = (g: CanvasRenderingContext2D, x: number, y: number, s: number, a: number, col: string) => {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(s * 0.55, -s * 0.42, s, 0);
  g.quadraticCurveTo(s * 0.55, s * 0.42, 0, 0);
  g.lineWidth = 2.4;
  g.strokeStyle = 'rgba(70,90,40,.8)';
  g.stroke();
  g.restore();
  leaf(g, x, y, s, a, col);
};

/** the sky seen through the window (cell A, inside radius 206) */
function view(g: CanvasRenderingContext2D) {
  const R = rng(161);
  g.save();
  g.beginPath();
  g.arc(256, 256, 207, 0, Math.PI * 2);
  g.clip();
  const sk = g.createLinearGradient(0, 50, 0, 470);
  sk.addColorStop(0, '#7fb8ef');
  sk.addColorStop(0.55, '#cfe2f6');
  sk.addColorStop(1, '#fde6c8');
  g.fillStyle = sk;
  g.fillRect(0, 0, 512, 512);
  brushFlow(g, 512, 300, { n: 150, seed: 162, len: [22, 52], wid: [5, 10], angle: (x, y) => 0.22 * Math.sin(x * 0.02 + y * 0.03), light: 'rgba(255,255,255,1)', dark: 'rgba(120,170,230,1)', a: 0.16 });
  // clouds: layered flat puffs with a lilac underside (gouache, no blur)
  for (let i = 0; i < 4; i++) {
    const x = 110 + R() * 290, y = 120 + i * 34 + R() * 30, s = 0.8 + R() * 0.5;
    g.fillStyle = 'rgba(214,206,236,.9)';
    for (let k = 0; k < 5; k++) (circ(g, x + (k - 2) * 22 * s, y + 8 + Math.sin(k * 1.7) * 5, (17 + (k % 2) * 7) * s), g.fill());
    g.fillStyle = '#ffffff';
    for (let k = 0; k < 5; k++) (circ(g, x + (k - 2) * 22 * s - 2, y + Math.sin(k * 1.7) * 5, (17 + (k % 2) * 7) * s), g.fill());
  }
  // two birds, then the hills and a far tree
  g.lineWidth = 2.4;
  g.strokeStyle = 'rgba(90,80,110,.7)';
  for (const [bx, by] of [[330, 150], [356, 166]]) (g.beginPath(), g.moveTo(bx - 9, by - 3), g.quadraticCurveTo(bx - 4, by - 7, bx, by), g.quadraticCurveTo(bx + 4, by - 7, bx + 9, by - 3), g.stroke());
  g.fillStyle = '#b6e462';
  g.beginPath();
  g.ellipse(150, 486, 300, 140, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = C.grass;
  g.beginPath();
  g.ellipse(410, 510, 280, 150, 0, 0, Math.PI * 2);
  g.fill();
  brushFlow(g, 512, 140, { n: 110, seed: 163, len: [12, 30], wid: [4, 8], angle: () => -0.2, light: 'rgba(220,245,150,1)', dark: 'rgba(80,150,60,1)', a: 0.28, y0: 372 });
  g.fillStyle = '#9a6a40';
  g.fillRect(352, 322, 10, 46);
  for (const [dx, dy, r, col] of [[-14, 0, 26, C.leaf2], [14, -4, 26, C.leaf1], [0, -20, 28, C.leaf3]] as const) (g.fillStyle = col), circ(g, 357 + dx, 312 + dy, r), g.fill();
  // the reveal's own shadow inside the opening (the frame has depth): a crescent along the top-left edge
  band(g, 256, 256, 186, 208, Math.PI * 0.85, Math.PI * 1.85, 'rgba(70,45,30,.22)');
  band(g, 256, 256, 196, 208, Math.PI * 0.95, Math.PI * 1.75, 'rgba(70,45,30,.18)');
  g.restore();
}

/** the wooden ring with its bevels, hinge straps and ivy (cell A, 200..252) */
function ring(g: CanvasRenderingContext2D) {
  g.save();
  g.beginPath();
  g.arc(256, 256, 252, 0, Math.PI * 2);
  g.arc(256, 256, 200, 0, Math.PI * 2, true);
  g.clip();
  g.fillStyle = '#bd7d42';
  g.fillRect(0, 0, 512, 512);
  brushFlow(g, 512, 512, { n: 420, seed: 164, len: [16, 42], wid: [3, 6], angle: (x, y) => Math.atan2(y - 256, x - 256) + Math.PI / 2, light: 'rgba(232,190,130,1)', dark: 'rgba(120,70,32,1)', a: 0.22 });
  grainArc(g, 256, 256, 204, 250, 0, Math.PI * 2, rng(172));
  grainArc(g, 256, 256, 204, 250, 0, Math.PI * 2, rng(173));
  // a knot low on the right
  g.strokeStyle = 'rgba(104,58,26,.45)';
  g.lineWidth = 1.4;
  for (const k of [7, 4.5, 2]) (g.beginPath(), g.ellipse(256 + Math.cos(0.3) * 228, 256 + Math.sin(0.3) * 228, k * 1.8, k, 0.3 + Math.PI / 2, 0, Math.PI * 2), g.stroke());
  g.restore();
  // depth without plastic: only a soft shade where the lip turns into the opening (top-left) and a quiet one under the outer edge
  band(g, 256, 256, 200, 214, Math.PI * 0.8, Math.PI * 1.7, 'rgba(90,52,24,.24)');
  band(g, 256, 256, 200, 207, Math.PI * 0.9, Math.PI * 1.6, 'rgba(90,52,24,.16)');
  band(g, 256, 256, 242, 251, Math.PI * 1.8, Math.PI * 2.7, 'rgba(90,52,24,.14)');
  // the outlines: soft ink, a little uneven
  const ringL = (r: number, w: number, sd: number, col: string) => inkLine(g, arcPts(256, 256, r, 0, Math.PI * 2, 72), w, sd, col, true);
  ringL(251, 3.6, 165, 'rgba(91,58,34,.85)');
  ringL(201, 3.2, 168, 'rgba(91,58,34,.85)');
  // brass hinge straps where the sashes hang (the opening's left and right edges)
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) strap(g, 256 + sx * 226 - 26, 256 + sy * 118 - 10, 52, 20);
  // the ivy: a vine along the top-left of the ring, drawn leaves and three blossoms, one tendril hanging
  const R = rng(169);
  const vine = arcPts(256, 256, 244, Math.PI * 0.92, Math.PI * 1.62, 30).map(([x, y], i) => [x + Math.sin(i * 0.9) * 4, y + Math.cos(i * 0.9) * 4] as [number, number]);
  inkLine(g, vine, 4, 170, '#5d8a3a');
  for (let i = 0; i < 18; i++) {
    const t = i / 17, a = Math.PI * (0.92 + t * 0.7), rr = 244 + (i % 2 ? 9 : -7);
    inkLeaf(g, 256 + Math.cos(a) * rr, 256 + Math.sin(a) * rr, 24 + R() * 10, a + (i % 2 ? 1.0 : -1.0) + Math.PI / 2 * (i % 2 ? 1 : -1) * 0.4, [C.leaf1, C.leaf2, C.leaf3][i % 3]);
  }
  for (const a of [1.05, 1.32, 1.55]) blossom(g, 256 + Math.cos(a * Math.PI) * 246, 256 + Math.sin(a * Math.PI) * 246, 13, a === 1.32 ? '#fbd0dc' : C.pink);
  const tend = Array.from({ length: 9 }, (_, i) => [256 + Math.cos(Math.PI * 0.95) * 240 + Math.sin(i * 0.8) * 6, 256 + Math.sin(Math.PI * 0.95) * 240 + i * 9] as [number, number]);
  inkLine(g, tend, 3, 171, '#5d8a3a');
  inkLeaf(g, tend[8][0], tend[8][1], 20, Math.PI / 2 + 0.3, C.leaf1);
  inkLeaf(g, tend[5][0], tend[5][1], 17, -0.4, C.leaf3);
}

/** one sash (cell B = left half, C = right half), hand-painted (owner 12/20: matte, no gloss): watercolour glass in diamond panes, every pane
 *  its own soft tint, thin soft lead lines; a wood frame with grain and a soft ink edge. Mercury (porthole): one pane of sea-tinted glass in
 *  matte brass */
function sash(g: CanvasRenderingContext2D, side: -1 | 1, porthole: boolean) {
  const ox = side < 0 ? 512 : 768;
  const cx = side < 0 ? ox + 256 : ox;
  const a0 = side < 0 ? Math.PI / 2 : -Math.PI / 2, a1 = a0 + Math.PI;
  const R = rng(180 + side);
  g.save();
  g.beginPath();
  g.arc(cx, 256, 206, a0, a1);
  g.closePath();
  g.clip();
  g.clearRect(ox, 0, 256, 512);
  // the paper under the glass: a pale cool wash, uneven
  g.fillStyle = porthole ? '#dcefee' : '#e4ecef';
  g.fillRect(ox, 0, 256, 512);
  const S = 46;
  if (!porthole) {
    // the panes: each a watercolour wash of its own (sky blue, mint, a warm honey now and then, plain paper), then the pooled edge
    const tints: [number, number, number][] = [[176, 206, 232], [186, 222, 214], [238, 214, 168], [210, 222, 236], [196, 214, 238]];
    for (let i = -8; i <= 8; i++)
      for (let j = -8; j <= 8; j++) {
        const px = cx + (i - j) * S * 0.5, py = 256 + (i + j) * S * 0.5;
        if (Math.abs(px - cx) > 215 || Math.abs(py - 256) > 215) continue;
        const col = tints[R() < 0.12 ? 2 : Math.floor(R() * tints.length)];
        g.save();
        g.beginPath();
        g.moveTo(px, py - S / 2);
        g.lineTo(px + S / 2, py);
        g.lineTo(px, py + S / 2);
        g.lineTo(px - S / 2, py);
        g.closePath();
        g.clip();
        // the pane: one flat tint of its own strength, the pigment pooled a little along its edges (no drops, no shine)
        g.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${0.18 + R() * 0.18})`;
        g.fill();
        g.lineWidth = 5;
        g.strokeStyle = `rgba(${col[0] - 50},${col[1] - 40},${col[2] - 30},${0.07 + R() * 0.06})`;
        g.stroke();
        g.restore();
      }
    // over the whole sash a few broad, uneven washes (the watercolour's own unevenness across panes)
    for (let k = 0; k < 6; k++) wash(g, cx + side * (40 + R() * 150), 60 + R() * 390, 60 + R() * 60, 70 + R() * 70, tints[k % tints.length], 0.07, R);
    // the lead: thin, soft, a little wobbly (a dilute grey-violet with a softer halo), no highlight line
    const lead = (x0: number, y0: number, x1: number, y1: number) => {
      const n = 18;
      for (const [w, a] of [[4.2, 0.08], [1.8, 0.44]] as const) {
        g.lineWidth = w;
        g.strokeStyle = `rgba(96,86,98,${a})`;
        g.beginPath();
        for (let k = 0; k <= n; k++) {
          const t = k / n, wob = Math.sin(t * 11 + x0 * 0.05) * 0.7;
          const x = x0 + (x1 - x0) * t + wob, y = y0 + (y1 - y0) * t - wob;
          k ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.stroke();
      }
    };
    g.lineCap = 'round';
    for (let k = -12; k <= 12; k++) {
      const b = 256 + (k + 0.5) * S;
      lead(cx - 300, b - 300, cx + 300, b + 300);
      lead(cx - 300, b + 300, cx + 300, b - 300);
    }
  } else {
    wash(g, cx - side * -60, 230, 150, 190, [150, 210, 206], 0.16, R);
    wash(g, cx + side * 80, 330, 110, 90, [196, 232, 226], 0.18, R);
  }
  // at most one very faint, flat soft patch where the sky catches the glass (no glossy bands)
  g.fillStyle = 'rgba(255,255,255,.1)';
  g.beginPath();
  g.ellipse(cx + side * 110, 170, 46, 80, -0.5 * side, 0, Math.PI * 2);
  g.fill();
  g.restore();
  // the frame (186..206): grained wood (or matte brass), a soft shade at the glass edge, soft ink
  g.save();
  g.beginPath();
  g.arc(cx, 256, 207, a0, a1);
  g.closePath();
  g.arc(cx, 256, 186, a1, a0, true);
  g.clip();
  g.fillStyle = porthole ? '#cf9e58' : '#b97a40';
  g.fillRect(ox, 0, 256, 512);
  if (porthole) for (let i = 0; i < 40; i++) (g.fillStyle = `rgba(${R() < 0.5 ? '120,80,36' : '240,214,160'},.12)`), circ(g, ox + R() * 256, R() * 512, 3 + R() * 5), g.fill();
  else grainArc(g, cx, 256, 188, 205, a0, a1, rng(200 + side));
  g.restore();
  band(g, cx, 256, 186, 191, a0, a1, 'rgba(90,52,24,.22)');
  const stX = side < 0 ? cx - 14 : cx;
  g.fillStyle = porthole ? '#cf9e58' : '#b4763d';
  g.fillRect(stX, 50, 14, 412);
  if (!porthole) grainBar(g, stX, 52, 14, 408, rng(205 + side));
  g.fillStyle = 'rgba(90,52,24,.18)';
  g.fillRect(side < 0 ? stX : stX + 10, 52, 4, 408);
  const soft = 'rgba(91,58,34,.82)';
  inkLine(g, arcPts(cx, 256, 206, a0, a1, 32), 3.4, 210 + side, soft);
  inkLine(g, arcPts(cx, 256, 186, a0 + 0.07, a1 - 0.07, 30), 1.8, 212 + side, 'rgba(91,58,34,.55)');
  inkLine(g, [[side < 0 ? cx - 1.5 : cx + 1.5, 50], [side < 0 ? cx - 1.5 : cx + 1.5, 462]], 2.6, 214 + side, soft);
  inkLine(g, [[side < 0 ? cx - 14 : cx + 14, 70], [side < 0 ? cx - 14 : cx + 14, 442]], 1.5, 216 + side, 'rgba(91,58,34,.5)');
  // hinge knuckles on the outer edge (matte brass; the strap on the ring meets them)
  const hx = side < 0 ? ox + 50 : ox + 206;
  for (const sy of [-1, 1]) {
    g.fillStyle = brassGrad(g, hx, 256 + sy * 118, 14);
    rrect(g, hx - 8, 256 + sy * 118 - 18, 16, 36, 7);
    g.fill();
    g.lineWidth = 1.8;
    g.strokeStyle = soft;
    g.stroke();
  }
}

export function skyTexHi(porthole = false) {
  const [c, g] = canvas(Math.round(HI_W * HI_K), Math.round(512 * HI_K));
  g.scale(HI_K, HI_K);
  view(g);
  ring(g);
  sash(g, -1, porthole);
  sash(g, 1, porthole);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Mercury, after its theme painter (which washes everything brass and repaints the ring + the sea view): clean porthole sashes again,
 *  clamp dogs on the ring and a scalloped shell rim round it. Same canvas (its 1.6x transform is still set) */
export function portholeHi(t: THREE.Texture) {
  const g = (t.image as HTMLCanvasElement).getContext('2d')!;
  g.setTransform(HI_K, 0, 0, HI_K, 0, 0);
  sash(g, -1, true);
  sash(g, 1, true);
  g.clearRect(1024, 0, 256, 256);
  // the brass ring repainted matte (the theme painter's ring has a bright highlight band): flat brass, a few hammered dabs, soft rims
  g.save();
  g.beginPath();
  g.arc(256, 256, 250, 0, Math.PI * 2);
  g.arc(256, 256, 200, 0, Math.PI * 2, true);
  g.clip();
  g.fillStyle = '#d3a35c';
  g.fillRect(0, 0, 512, 512);
  const Rb = rng(231);
  for (let i = 0; i < 90; i++) (g.fillStyle = `rgba(${Rb() < 0.5 ? '130,88,40' : '238,210,150'},.14)`), circ(g, 256 + Math.cos(i * 2.4) * (204 + Rb() * 44), 256 + Math.sin(i * 2.4) * (204 + Rb() * 44), 3 + Rb() * 6), g.fill();
  g.restore();
  band(g, 256, 256, 200, 212, Math.PI * 0.8, Math.PI * 1.7, 'rgba(110,70,30,.22)');
  inkLine(g, arcPts(256, 256, 201, 0, Math.PI * 2, 72), 3, 232, 'rgba(91,58,34,.8)', true);
  // the shell rim: pearl-pink scallops round the outside, each with two grooves
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2, x = 256 + Math.cos(a) * 244, y = 256 + Math.sin(a) * 244;
    g.save();
    g.translate(x, y);
    g.rotate(a + Math.PI / 2);
    g.fillStyle = i % 2 ? '#f6b9c8' : '#f9d2b5';
    g.beginPath();
    g.moveTo(-26, 4);
    g.quadraticCurveTo(-24, -14, 0, -14);
    g.quadraticCurveTo(24, -14, 26, 4);
    g.closePath();
    g.fill();
    g.lineWidth = 2.4;
    g.strokeStyle = 'rgba(160,90,100,.8)';
    g.stroke();
    g.lineWidth = 1.6;
    g.strokeStyle = 'rgba(217,140,163,.8)';
    for (const dx of [-9, 0, 9]) (g.beginPath(), g.moveTo(dx * 0.5, 2), g.lineTo(dx, -11), g.stroke());
    g.restore();
  }
  // brass rim edge inside the scallops, the clamp dogs (a wing nut on a stud) at six points, the hinge straps
  inkLine(g, arcPts(256, 256, 231, 0, Math.PI * 2, 72), 3, 230, 'rgba(122,82,38,.9)', true);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6, x = 256 + Math.cos(a) * 216, y = 256 + Math.sin(a) * 216;
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.fillStyle = brassGrad(g, 0, 0, 12);
    rrect(g, -6, -15, 12, 30, 5);
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = INK;
    g.stroke();
    circ(g, 0, 0, 7);
    g.fill();
    g.stroke();
    g.restore();
  }
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) strap(g, 256 + sx * 218 - 22, 256 + sy * 118 - 9, 44, 18);
  t.needsUpdate = true;
  return t;
}

/** the fx texture: the contact shadow ring (0..512), the light shafts (512..768), four leaves / petals (768..1024, 2 x 2 of 128) */
function fxTex(porthole: boolean) {
  const [c, g] = canvas(1024, 512);
  // contact shadow: flat painted rings (stepped alpha, no blur), heavier toward the lower right (light from the top left)
  for (let k = 0; k < 5; k++) {
    g.fillStyle = `rgba(70,40,25,${0.09 + k * 0.03})`;
    circ(g, 256 + 4 + k * 1.5, 256 + 6 + k * 2, 252 - k * 9);
    g.fill();
  }
  g.globalCompositeOperation = 'destination-out';
  circ(g, 256, 256, 205);
  g.fill();
  g.globalCompositeOperation = 'source-over';
  // shafts: four flat cream wedges, solid near the window and stepping lighter down (no gradient glow)
  const sh = [[520, 600, 0.11], [600, 650, 0.08], [662, 716, 0.1], [728, 762, 0.07]] as const;
  for (const [x0, x1, a] of sh)
    for (let s = 0; s < 6; s++) {
      g.fillStyle = porthole ? `rgba(236,252,246,${a * (1 - s / 6)})` : `rgba(255,244,214,${a * (1 - s / 6)})`;
      const y0 = s * 85, y1 = y0 + 86, sp = (y0 / 512) * 18;
      g.beginPath();
      g.moveTo(x0 - sp, y0);
      g.lineTo(x1 + sp, y0);
      g.lineTo(x1 + sp + 3, y1);
      g.lineTo(x0 - sp - 3, y1);
      g.fill();
    }
  // the drifters
  const cols = porthole ? ['#f6b9c8', '#f9d2b5', '#fbf3f6', '#f39a86'] : [C.leaf1, C.leaf3, C.pink, C.leaf2];
  for (let i = 0; i < 4; i++) {
    const x = 768 + (i % 2) * 128 + 64, y = Math.floor(i / 2) * 128 + 64;
    if (porthole || i === 2) {
      // a petal: a soft teardrop with an ink edge
      g.fillStyle = cols[i];
      g.beginPath();
      g.moveTo(x, y - 44);
      g.bezierCurveTo(x + 40, y - 20, x + 30, y + 40, x, y + 44);
      g.bezierCurveTo(x - 30, y + 40, x - 40, y - 20, x, y - 44);
      g.fill();
      g.lineWidth = 4;
      g.strokeStyle = 'rgba(160,90,100,.75)';
      g.stroke();
      g.fillStyle = 'rgba(255,255,255,.45)';
      g.beginPath();
      g.ellipse(x - 10, y - 10, 8, 20, -0.3, 0, Math.PI * 2);
      g.fill();
    } else {
      g.lineWidth = 4;
      g.strokeStyle = 'rgba(70,90,40,.85)';
      g.beginPath();
      g.moveTo(x - 50, y);
      g.quadraticCurveTo(x, y - 40, x + 50, y);
      g.quadraticCurveTo(x, y + 40, x - 50, y);
      g.stroke();
      leaf(g, x - 50, y, 100, 0, cols[i]);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * The fx mesh, a child of the skylight (its local space: the window plane z = 0, the room on +z, +y up the slope). One draw. Uniforms:
 * uShaft 0..1 (the shafts' strength), uLeaf 0..1 (the drift's progress; each leaf has its own delay).
 */
export function createSkyFx(keep: <T extends { dispose(): void }>(x: T) => T, R0: number, inner: number, porthole: boolean) {
  const pos: number[] = [], uv: number[] = [], kind: number[] = [], seed: number[] = [], idx: number[] = [];
  const quad = (p: [number, number, number][], u0: number, u1: number, v0: number, v1: number, k: number, s: [number, number, number, number]) => {
    const b = pos.length / 3;
    for (const q of p) pos.push(...q);
    uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    for (let i = 0; i < 4; i++) kind.push(k), seed.push(...s);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  const S = R0 * 1.16;
  quad([[-S, -S, -0.04], [S, -S, -0.04], [S, S, -0.04], [-S, S, -0.04]], 0, 0.5, 0, 1, 0, [0, 0, 0, 0]);
  // the shafts: from the opening (top edge on the window) down and forward into the room, widening
  const w0 = inner * 0.9, w1 = inner * 1.9;
  quad([[-w1, -inner * 0.4 - 4.2, 5.4], [w1, -inner * 0.4 - 4.2, 5.4], [w0, inner * 0.3, 0.1], [-w0, inner * 0.3, 0.1]], 0.5, 0.75, 0, 1, 1, [0, 0, 0, 0]);
  const R = rng(240);
  for (let i = 0; i < 14; i++) {
    const cell = i % 4, u0 = 0.75 + (cell % 2) * 0.125, v1 = 1 - Math.floor(cell / 2) * 0.25, h = 0.09 + R() * 0.05;
    quad([[-h, -h, 0], [h, -h, 0], [h, h, 0], [-h, h, 0]], u0, u0 + 0.125, v1 - 0.25, v1, 2, [(R() - 0.5) * inner * 1.4, (R() - 0.3) * inner * 1.0, R() * 0.45, R() * 6.28]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 4));
  g.setIndex(idx);
  keep(g);
  const t = keep(fxTex(porthole));
  const uShaft = { value: 0 }, uLeaf = { value: 0 };
  const mat = keep(new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uShaft = uShaft;
    sh.uniforms.uLeaf = uLeaf;
    sh.vertexShader =
      'attribute float aKind;\nattribute vec4 aSeed;\nuniform float uShaft;\nuniform float uLeaf;\nvarying float vA;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
  vA = 1.0;
  if (aKind > 1.5) {
    // a drifter: in through the opening, falling, swaying, turning; each on its own delay (aSeed.z)
    float p = clamp((uLeaf - aSeed.z) / 0.55, 0.0, 1.0);
    float ang = aSeed.w + p * 7.0;
    vec2 c = vec2(cos(ang), sin(ang));
    transformed.xy = vec2(c.x * transformed.x - c.y * transformed.y, c.y * transformed.x + c.x * transformed.y) * (0.6 + 0.4 * sin(p * 9.0 + aSeed.w));
    transformed += vec3(aSeed.x + sin(p * 5.0 + aSeed.w) * 0.6 * p, aSeed.y - 2.2 * p * p - 0.4 * p, -0.15 + 4.6 * p);
    vA = (p > 0.0 ? 1.0 : 0.0) * (1.0 - smoothstep(0.75, 1.0, p));
  } else if (aKind > 0.5) {
    vA = uShaft;
  }`,
      );
    sh.fragmentShader = 'varying float vA;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.a *= vA;');
  };
  mat.customProgramCacheKey = () => 'skyfx';
  const mesh = new THREE.Mesh(g, mat);
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;
  return { mesh, uShaft, uLeaf };
}
