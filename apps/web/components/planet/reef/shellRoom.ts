import * as THREE from 'three';
import { PROP, canvas, rng, stroke, tex } from '@/components/interior/paint';

/**
 * Mercury's room painters (the inside of the conch My Island and of the shell oshi islands): the same room engine as the My Tree room
 * (components/interior/roomScene.ts), only its hand-painted canvas textures change (components/interior/roomTheme.ts picks them by the
 * planet's world style). A spiral shell: nacre pink / peach walls with whorl ridges and pearly painted highlights, a sandy floor with a
 * rope rug and a shell border, a spiral ceiling, a twisted pearl column with kelp, an aqua sea-glass lantern, porthole windows onto
 * the sea, coral pots, a barrel stool. Painted gouache strokes only (no glow); everything is drawn once at load, no downloads.
 */
const N = { pink: '#f6b9c8', peach: '#f9d2b5', cream: '#fff1e6', pearl: '#fbf3f6', groove: '#d98ca3', coral: '#f39a86', coralD: '#e07a8e', kelp1: '#7fbf9a', kelp2: '#5ea788', kelp3: '#a6d8b4', sand: '#f1dcb0', sandD: '#e2c58f', rope: '#d4b27a', ropeD: '#a98454', brass: '#c9944a', sea: '#7fd3c8', seaD: '#4fb3b5', sky: '#bfe6f7' };

function kelp(g: CanvasRenderingContext2D, x0: number, y0: number, len: number, R: () => number, sway = 1) {
  g.lineCap = 'round';
  for (let s = 0; s < 3; s++) {
    g.strokeStyle = [N.kelp1, N.kelp2, N.kelp3][s];
    g.lineWidth = 9 - s * 2;
    g.beginPath();
    for (let k = 0; k <= 10; k++) {
      const t = k / 10;
      g.lineTo(x0 + Math.sin(t * 5 + s + x0) * 14 * sway + s * 6, y0 + t * len);
    }
    g.stroke();
    for (let k = 1; k < 9; k += 2) {
      const t = k / 10;
      stroke(g, x0 + Math.sin(t * 5 + s + x0) * 14 * sway + s * 6 + 10, y0 + t * len, 26 + R() * 10, 9, 0.6 + R() * 0.4, [N.kelp1, N.kelp3][k % 2], 0.9);
    }
  }
}
function shell(g: CanvasRenderingContext2D, x: number, y: number, s: number, col: string, rot = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.fillStyle = col;
  g.beginPath();
  g.moveTo(0, s * 0.5);
  for (let k = 0; k <= 8; k++) {
    const a = Math.PI + (k / 8) * Math.PI;
    g.quadraticCurveTo(Math.cos(a - 0.2) * s * 1.05, Math.sin(a - 0.2) * s * 1.05 - s * 0.1, Math.cos(a) * s, Math.sin(a) * s - s * 0.1);
  }
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(160,90,90,.45)';
  g.lineWidth = Math.max(1, s * 0.08);
  for (let k = 1; k < 6; k++) {
    const a = Math.PI + (k / 6) * Math.PI;
    g.beginPath();
    g.moveTo(0, s * 0.45);
    g.lineTo(Math.cos(a) * s * 0.9, Math.sin(a) * s * 0.9 - s * 0.1);
    g.stroke();
  }
  g.restore();
}
function star(g: CanvasRenderingContext2D, x: number, y: number, r: number, col: string, rot = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.fillStyle = col;
  g.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2 - Math.PI / 2, rr = k % 2 ? r * 0.45 : r;
    g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  g.closePath();
  g.fill();
  g.fillStyle = 'rgba(255,240,220,.6)';
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
    g.beginPath();
    g.arc(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, r * 0.08, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}
function rope(g: CanvasRenderingContext2D, y: number, W: number, h = 16) {
  g.fillStyle = N.rope;
  g.fillRect(0, y, W, h);
  g.strokeStyle = N.ropeD;
  g.lineWidth = 3;
  for (let x = -h; x < W + h; x += h * 0.8) {
    g.beginPath();
    g.moveTo(x, y + h);
    g.lineTo(x + h * 0.8, y);
    g.stroke();
  }
}

/** the wall band (u round the room, repeats; v floor band): nacre whorls rising in diagonal ridges, pearly painted highlights, a coral shelf with shells, kelp, a rope baseboard */
export function shellWallTex() {
  const W = 1024, H = 512;
  const [c, g] = canvas(W, H);
  const R = rng(41);
  const grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, '#eab0c0');
  grd.addColorStop(0.4, N.pink);
  grd.addColorStop(0.7, N.peach);
  grd.addColorStop(1, '#e6a59f');
  g.fillStyle = grd;
  g.fillRect(0, 0, W, H);
  // whorl ridges: broad diagonal bands (light top edge, a groove below), the spiral of the shell
  for (let k = -4; k < 12; k++) {
    const x = k * 128;
    g.save();
    g.beginPath();
    g.moveTo(x, H);
    g.lineTo(x + 90, H);
    g.lineTo(x + 90 + 300, 0);
    g.lineTo(x + 300, 0);
    g.closePath();
    g.fillStyle = k % 2 ? 'rgba(255,236,228,.28)' : 'rgba(250,206,180,.24)';
    g.fill();
    g.restore();
    g.strokeStyle = 'rgba(205,120,140,.45)';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(x + 90, H);
    g.lineTo(x + 390, 0);
    g.stroke();
    g.strokeStyle = 'rgba(255,245,240,.5)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(x + 96, H);
    g.lineTo(x + 396, 0);
    g.stroke();
  }
  // pearly sheen painted as flat soft strokes (cream, lilac, mint), no glow
  for (let i = 0; i < 90; i++) stroke(g, R() * W, R() * H, 40 + R() * 90, 6 + R() * 8, -1.03 + (R() - 0.5) * 0.2, ['rgba(255,250,246,.35)', 'rgba(222,206,245,.28)', 'rgba(205,240,225,.22)'][i % 3]);
  // speckles
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(${R() > 0.5 ? '214,130,150' : '255,245,238'},${0.25 + R() * 0.3})`;
    g.beginPath();
    g.arc(R() * W, R() * H, 1 + R() * 2.5, 0, Math.PI * 2);
    g.fill();
  }
  // the shelf: a coral ledge with shells, pearls and small coral
  const sy = 92;
  const sh = g.createLinearGradient(0, sy + 14, 0, sy + 44);
  sh.addColorStop(0, 'rgba(150,80,90,.35)');
  sh.addColorStop(1, 'rgba(150,80,90,0)');
  g.fillStyle = sh;
  g.fillRect(0, sy + 14, W, 30);
  g.fillStyle = N.coralD;
  g.fillRect(0, sy, W, 16);
  g.fillStyle = N.coral;
  g.fillRect(0, sy, W, 6);
  for (let i = 0; i < 12; i++) {
    const px = (i / 12) * W + R() * 40;
    const k = i % 4;
    if (k === 0) shell(g, px, sy - 14, 16 + R() * 6, ['#fbe3d6', '#f6c6d2', '#e8d9f4'][i % 3], (R() - 0.5) * 0.6);
    else if (k === 1) (g.fillStyle = '#fffaf6', g.beginPath(), g.arc(px, sy - 8, 8, 0, Math.PI * 2), g.fill(), (g.fillStyle = '#fff'), g.beginPath(), g.arc(px - 2, sy - 11, 2.5, 0, Math.PI * 2), g.fill());
    else if (k === 2) for (let b = 0; b < 4; b++) stroke(g, px + b * 6 - 9, sy - 18, 30, 7, -Math.PI / 2 + (b - 1.5) * 0.35, [N.coral, '#f7b08f', '#ef88a8'][b % 3]);
    else star(g, px, sy - 12, 12, '#f2a066', R());
  }
  // kelp drapes from the ledge
  for (let i = 0; i < 5; i++) kelp(g, (i / 5) * W + 60 + R() * 100, sy + 12, 130 + R() * 110, R, 0.8);
  // the rope baseboard
  g.fillStyle = 'rgba(150,80,80,.3)';
  g.fillRect(0, H - 36, W, 36);
  rope(g, H - 30, W, 14);
  // the lantern's light: a soft wash in the middle of the band (painted)
  const lw = g.createLinearGradient(0, 0, 0, H);
  lw.addColorStop(0, 'rgba(255,236,220,0)');
  lw.addColorStop(0.5, 'rgba(255,236,220,.2)');
  lw.addColorStop(1, 'rgba(255,236,220,0)');
  g.fillStyle = lw;
  g.fillRect(0, 0, W, H);
  return tex(c, { repeat: true });
}

/** the floor: pale sand with ripple strokes, a round rope rug with a shell and starfish border, a light pool, darker toward the wall */
export function shellFloorTex() {
  const S = 1024;
  const [c, g] = canvas(S, S);
  const R = rng(43);
  g.fillStyle = N.sand;
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 260; i++) stroke(g, R() * S, R() * S, 60 + R() * 120, 4 + R() * 4, (R() - 0.5) * 0.4, R() > 0.5 ? 'rgba(255,245,220,.35)' : 'rgba(200,160,110,.22)');
  for (let i = 0; i < 300; i++) {
    g.fillStyle = `rgba(${R() > 0.5 ? '180,140,100' : '255,250,240'},${0.3 + R() * 0.3})`;
    g.beginPath();
    g.arc(R() * S, R() * S, 1 + R() * 2, 0, Math.PI * 2);
    g.fill();
  }
  const m = S / 2;
  const lp = g.createRadialGradient(m, m, 40, m, m, m);
  lp.addColorStop(0, 'rgba(255,240,220,.35)');
  lp.addColorStop(0.55, 'rgba(255,240,220,.06)');
  lp.addColorStop(1, 'rgba(160,90,90,.5)');
  g.fillStyle = lp;
  g.fillRect(0, 0, S, S);
  // the rope rug: concentric coils
  const rr = S * 0.34;
  for (let r = rr; r > 30; r -= 16) {
    g.strokeStyle = r % 32 < 16 ? N.rope : '#e3c792';
    g.lineWidth = 14;
    g.beginPath();
    g.arc(m, m, r, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = 'rgba(150,110,70,.35)';
    g.lineWidth = 2;
    g.setLineDash([8, 10]);
    g.beginPath();
    g.arc(m, m, r, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
  }
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    const x = m + Math.cos(a) * rr * 1.08, y = m + Math.sin(a) * rr * 1.08;
    if (i % 3 === 0) star(g, x, y, 16, ['#f2a066', '#ef8f9f'][i % 2], a);
    else shell(g, x, y, 15, ['#fbe3d6', '#f6c6d2', '#e8d9f4', '#d8f0e4'][i % 4], a + Math.PI / 2);
  }
  return tex(c);
}

/** the spiral ceiling (tiles round the dome): nacre whorl lines running up to the crown */
export function shellCeilTex() {
  const W = 512, H = 512;
  const [c, g] = canvas(W, H);
  const R = rng(47);
  const grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, '#f3d3dc');
  grd.addColorStop(1, '#e6a3b4');
  g.fillStyle = grd;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 50; i++) stroke(g, R() * W, R() * H, 40 + R() * 70, 4 + R() * 5, -0.7 + (R() - 0.5) * 0.2, ['rgba(255,248,244,.3)', 'rgba(222,206,245,.25)', 'rgba(200,110,140,.15)'][i % 3]);
  for (let k = -2; k < 6; k++) {
    g.strokeStyle = 'rgba(200,110,140,.45)';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(k * 128, H);
    g.lineTo(k * 128 + 260, 0);
    g.stroke();
    g.strokeStyle = 'rgba(255,245,240,.45)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(k * 128 + 7, H);
    g.lineTo(k * 128 + 267, 0);
    g.stroke();
  }
  return tex(c, { repeat: true });
}

/** the central column: a twisted pearl spire (spiral stripes) with kelp winding up */
export function shellColumnTex() {
  const W = 512, H = 512;
  const [c, g] = canvas(W, H);
  const R = rng(53);
  g.fillStyle = '#f4c7cf';
  g.fillRect(0, 0, W, H);
  for (let k = -3; k < 8; k++) {
    g.fillStyle = k % 2 ? 'rgba(255,240,232,.55)' : 'rgba(230,150,165,.35)';
    g.beginPath();
    g.moveTo(k * 96, H);
    g.lineTo(k * 96 + 48, H);
    g.lineTo(k * 96 + 48 + 220, 0);
    g.lineTo(k * 96 + 220, 0);
    g.fill();
  }
  for (let i = 0; i < 40; i++) stroke(g, R() * W, R() * H, 30 + R() * 50, 5, -1.1, 'rgba(255,252,250,.3)');
  const lg = g.createLinearGradient(0, 0, W, 0);
  lg.addColorStop(0, 'rgba(255,240,230,0)');
  lg.addColorStop(0.25, 'rgba(255,240,230,.25)');
  lg.addColorStop(0.5, 'rgba(255,240,230,0)');
  lg.addColorStop(1, 'rgba(120,60,80,.2)');
  g.fillStyle = lg;
  g.fillRect(0, 0, W, H);
  kelp(g, 120, -20, H + 40, R, 1.2);
  kelp(g, 380, -20, H + 40, R, 1.2);
  return tex(c, { repeat: true });
}

/** the lantern: the Jupiter paper lantern repainted as an aqua sea-glass globe with shells and starfish (lathe uv: u around, v up) */
export function shellLanternTex(base: () => THREE.Texture) {
  const t = base();
  const cv = t.image as HTMLCanvasElement;
  const g = cv.getContext('2d')!;
  const W = cv.width, H = cv.height;
  const R = rng(59);
  g.save();
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = '#c9eee9';
  g.fillRect(0, 0, W, H);
  g.restore();
  // cover the blossoms with glass pieces, then shells and stars
  for (let i = 0; i < 70; i++) {
    g.fillStyle = ['rgba(200,240,230,.6)', 'rgba(220,230,250,.55)', 'rgba(240,225,245,.5)'][i % 3];
    g.beginPath();
    const x = R() * W, y = H * 0.15 + R() * H * 0.7, s = 22 + R() * 30;
    g.moveTo(x, y - s);
    g.lineTo(x + s, y - s * 0.2);
    g.lineTo(x + s * 0.5, y + s);
    g.lineTo(x - s * 0.7, y + s * 0.6);
    g.closePath();
    g.fill();
  }
  for (let i = 0; i < 10; i++) {
    const x = (i / 10) * W + R() * 40, y = H * 0.35 + R() * H * 0.3;
    if (i % 2) shell(g, x, y, 22, ['#fbe3d6', '#f6c6d2'][i % 2 ? 1 : 0], R() - 0.5);
    else star(g, x, y, 20, '#f2a066', R());
  }
  t.needsUpdate = true;
  return t;
}

/** the props atlas: Jupiter's, with the window (a brass porthole onto the sea), the plant (coral in a pot), the stool (a barrel),
 *  the flower (a starfish) and the leaves (kelp) repainted for the shell */
export function shellPropsTex(base: () => THREE.Texture) {
  const t = base();
  const cv = t.image as HTMLCanvasElement;
  const g = cv.getContext('2d')!;
  const R = rng(61);
  const cell = (k: number, f: () => void) => {
    g.save();
    g.translate((k % 4) * 512, Math.floor(k / 4) * 512);
    g.clearRect(0, 0, 512, 512);
    g.beginPath();
    g.rect(0, 0, 512, 512);
    g.clip();
    f();
    g.restore();
  };
  cell(PROP.window, () => {
    g.save();
    g.beginPath();
    g.arc(256, 256, 200, 0, Math.PI * 2);
    g.clip();
    const sk = g.createLinearGradient(0, 56, 0, 300);
    sk.addColorStop(0, '#9fd3f2');
    sk.addColorStop(1, '#fde6d6');
    g.fillStyle = sk;
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4; i++) {
      g.fillStyle = 'rgba(255,255,255,.9)';
      const x = 90 + R() * 330, y = 120 + R() * 80;
      for (let k = 0; k < 4; k++) (g.beginPath(), g.arc(x + k * 22 - 30, y + Math.sin(k) * 8, 20 + R() * 10, 0, Math.PI * 2), g.fill());
    }
    const sea = g.createLinearGradient(0, 300, 0, 470);
    sea.addColorStop(0, N.seaD);
    sea.addColorStop(1, N.sea);
    g.fillStyle = sea;
    g.fillRect(0, 300, 512, 220);
    for (let i = 0; i < 26; i++) stroke(g, 60 + R() * 400, 320 + R() * 140, 40 + R() * 50, 4, 0, 'rgba(240,255,250,.55)');
    // a distant islet with a tiny conch
    g.fillStyle = N.sand;
    g.beginPath();
    g.ellipse(340, 304, 70, 14, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = N.pink;
    g.beginPath();
    g.moveTo(322, 300);
    g.lineTo(340, 250);
    g.lineTo(358, 300);
    g.fill();
    stroke(g, 190, 170, 160, 14, -0.8, 'rgba(255,255,255,.35)');
    g.restore();
    // the brass ring with rivets
    g.lineWidth = 46;
    g.strokeStyle = N.brass;
    g.beginPath();
    g.arc(256, 256, 222, 0, Math.PI * 2);
    g.stroke();
    g.lineWidth = 10;
    g.strokeStyle = '#e8bd72';
    g.beginPath();
    g.arc(256, 256, 232, Math.PI * 0.9, Math.PI * 1.7);
    g.stroke();
    g.fillStyle = '#8f6430';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.beginPath();
      g.arc(256 + Math.cos(a) * 222, 256 + Math.sin(a) * 222, 8, 0, Math.PI * 2);
      g.fill();
    }
  });
  cell(PROP.plant, () => {
    g.fillStyle = '#e9d6b8';
    g.beginPath();
    g.moveTo(170, 500);
    g.lineTo(150, 360);
    g.lineTo(362, 360);
    g.lineTo(342, 500);
    g.fill();
    rope(g, 380, 512, 14);
    g.clearRect(0, 380, 150, 20);
    g.clearRect(362, 380, 150, 20);
    for (let b = 0; b < 9; b++) {
      const x = 180 + b * 20, col = [N.coral, '#f7b08f', '#ef88a8'][b % 3];
      g.strokeStyle = col;
      g.lineCap = 'round';
      g.lineWidth = 16;
      g.beginPath();
      g.moveTo(x, 362);
      g.quadraticCurveTo(x + (b - 4) * 18, 250, x + (b - 4) * 30, 140 + (b % 3) * 30);
      g.stroke();
      g.lineWidth = 10;
      g.beginPath();
      g.moveTo(x + (b - 4) * 12, 260);
      g.lineTo(x + (b - 4) * 12 + (b % 2 ? 40 : -40), 210);
      g.stroke();
    }
  });
  cell(PROP.stool, () => {
    g.fillStyle = '#b98352';
    g.beginPath();
    g.ellipse(256, 300, 150, 50, 0, 0, Math.PI * 2);
    g.fill();
    g.fillRect(106, 300, 300, 170);
    g.beginPath();
    g.ellipse(256, 470, 150, 40, 0, 0, Math.PI);
    g.fill();
    for (const y of [340, 430]) {
      g.fillStyle = N.brass;
      g.fillRect(106, y, 300, 14);
    }
    for (let x = 130; x < 400; x += 38) stroke(g, x, 390, 150, 4, Math.PI / 2, 'rgba(110,60,25,.35)');
    g.fillStyle = '#d6a06a';
    g.beginPath();
    g.ellipse(256, 300, 140, 42, 0, 0, Math.PI * 2);
    g.fill();
  });
  cell(PROP.flower, () => star(g, 256, 256, 180, '#f2a066', 0.2));
  cell(PROP.leaves, () => {
    for (let i = 0; i < 5; i++) kelp(g, 90 + i * 80, 20, 460, R, 1.4);
  });
  t.needsUpdate = true;
  return t;
}

/** the top-floor skylight (the way out): Jupiter's round window and sashes, the view repainted as the sea under a pastel sky, the wood
 *  washed to brass (a porthole); the sash glass keeps its painted glints */
export function shellSkylightTex(base: () => THREE.Texture) {
  const t = base();
  const cv = t.image as HTMLCanvasElement;
  const g = cv.getContext('2d')!;
  const R = rng(67);
  // brass: tint every painted pixel (the ring and the sash frames), keep transparency
  g.save();
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = 'rgba(222,168,92,0.42)';
  g.fillRect(0, 0, cv.width, cv.height);
  g.restore();
  // the ring itself repainted as a brass porthole: the tint alone kept Jupiter's wood grain and its ivy, so it still read as the wooden
  // window (audit r2, 12/19). Clear the ring band (and the ivy that hangs past it), then a smooth brass band with soft rims
  g.save();
  g.beginPath();
  g.arc(256, 256, 272, 0, Math.PI * 2);
  g.arc(256, 256, 199, 0, Math.PI * 2, true);
  g.clip();
  g.clearRect(0, 0, 512, 512);
  const brass = g.createRadialGradient(236, 236, 196, 256, 256, 252);
  brass.addColorStop(0, '#f3d48e');
  brass.addColorStop(0.5, '#d9a65a');
  brass.addColorStop(1, '#a8743a');
  g.fillStyle = brass;
  g.beginPath();
  g.arc(256, 256, 250, 0, Math.PI * 2);
  g.arc(256, 256, 200, 0, Math.PI * 2, true);
  g.fill();
  // a soft paint highlight on the upper left, a calm shade on the lower right (flat paint, no glow)
  g.fillStyle = 'rgba(255,244,214,.45)';
  g.beginPath();
  g.arc(256, 256, 240, Math.PI * 0.95, Math.PI * 1.6);
  g.arc(256, 256, 226, Math.PI * 1.6, Math.PI * 0.95, true);
  g.fill();
  g.fillStyle = 'rgba(120,78,34,.25)';
  g.beginPath();
  g.arc(256, 256, 246, Math.PI * 0.05, Math.PI * 0.6);
  g.arc(256, 256, 232, Math.PI * 0.6, Math.PI * 0.05, true);
  g.fill();
  g.lineWidth = 5;
  g.strokeStyle = '#7a5226';
  for (const r of [248, 202]) (g.beginPath(), g.arc(256, 256, r, 0, Math.PI * 2), g.stroke());
  g.restore();
  // the view inside the ring (cell A, radius 206): sky, clouds, the sea, a far islet with its little conch
  g.save();
  g.beginPath();
  g.arc(256, 256, 206, 0, Math.PI * 2);
  g.clip();
  const sk = g.createLinearGradient(0, 50, 0, 330);
  sk.addColorStop(0, '#9fd3f2');
  sk.addColorStop(1, '#fde6d6');
  g.fillStyle = sk;
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4; i++) {
    const x = 90 + R() * 330, y = 110 + R() * 90;
    for (let k = 0; k < 4; k++) (g.fillStyle = '#ffffff'), g.beginPath(), g.arc(x + k * 22 - 30, y + Math.sin(k) * 8, 20 + R() * 10, 0, Math.PI * 2), g.fill();
  }
  const sea = g.createLinearGradient(0, 320, 0, 470);
  sea.addColorStop(0, N.seaD);
  sea.addColorStop(1, N.sea);
  g.fillStyle = sea;
  g.fillRect(0, 320, 512, 200);
  for (let i = 0; i < 22; i++) stroke(g, 70 + R() * 380, 340 + R() * 120, 40 + R() * 50, 4, 0, 'rgba(240,255,250,.55)');
  g.fillStyle = N.sand;
  g.beginPath();
  g.ellipse(330, 324, 60, 12, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = N.pink;
  g.beginPath();
  g.moveTo(316, 320);
  g.lineTo(330, 278);
  g.lineTo(344, 320);
  g.fill();
  g.restore();
  // rivets on the ring
  g.fillStyle = '#8f6430';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.beginPath();
    g.arc(256 + Math.cos(a) * 228, 256 + Math.sin(a) * 228, 7, 0, Math.PI * 2);
    g.fill();
  }
  t.needsUpdate = true;
  return t;
}
