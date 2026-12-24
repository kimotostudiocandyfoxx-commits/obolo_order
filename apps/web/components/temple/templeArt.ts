import * as THREE from 'three';
import { canvasTex, rng } from '@/components/moon3d/paint';

/**
 * The hall's painted textures: small canvases made ONCE at load (no per-frame cost), colours sampled from the concept art (design/concepts/earth-temple/hq/hall.webp): cream marble,
 * lavender, pale gold, pink, pale sky blue. Flat storybook gouache feel: soft washes, no gradients that read as glow, no bloom.
 */
export const PAL = {
  cream: '#f4ebdd', creamD: '#e6d9c8', marble: '#efe4d4', lav: '#cdbfe3', lavD: '#b3a2d6', lavL: '#e4dcf1', gold: '#e3c47c', goldD: '#c9a45a', pink: '#f1b9c6', pinkD: '#e29aab',
  sky: '#bcdaf3', skyL: '#e3f0fa', mint: '#a3d1a8', leaf: '#86bd8f', teal: '#7cc4ba', rocketPink: '#eba9b6', ink: '#7a6a8c',
} as const;

const wrap = <T,>(g: CanvasRenderingContext2D, W: number, H: number, f: () => T) => { for (const ox of [-W, 0, W]) for (const oy of [-H, 0, H]) { g.save(); g.translate(ox, oy); f(); g.restore(); } };

/** the pale matte floor tile: 2 x 2 large tiles (cream / lavender-washed), soft veins, hair-line grout, faint vertical sheen streaks (the "soft reflection" without any mirror) */
export function floorTex(): THREE.CanvasTexture {
  const S = 512;
  const t = canvasTex(S, S, (g) => {
    const r = rng(11);
    const C = S / 2;
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const lav = (i + j) % 2 === 1;
      g.fillStyle = lav ? '#e7dff3' : '#f5ecdf';
      g.fillRect(i * C, j * C, C, C);
      // washes
      for (let n = 0; n < 7; n++) {
        const x = i * C + r() * C, y = j * C + r() * C, rad = 40 + r() * 90;
        g.globalAlpha = 0.14 + r() * 0.1; g.fillStyle = lav ? (r() < 0.5 ? '#cdbfe3' : '#e9e2f4') : (r() < 0.5 ? '#f8f1e6' : '#ebddc9');
        wrap(g, S, S, () => { g.beginPath(); g.ellipse(x, y, rad, rad * (0.5 + r() * 0.5), r() * 3, 0, 6.3); g.fill(); });
      }
      g.globalAlpha = 1;
      // veins
      for (let v = 0; v < 3; v++) {
        g.strokeStyle = lav ? 'rgba(160,140,200,0.22)' : 'rgba(190,165,140,0.2)'; g.lineWidth = 1.2; g.beginPath();
        let x = i * C + r() * C, y = j * C + r() * C; g.moveTo(x, y);
        for (let k = 0; k < 6; k++) { x += (r() - 0.3) * 50; y += (r() - 0.5) * 50; g.lineTo(x, y); }
        g.stroke();
      }
    }
    // faint vertical sheen: lighter soft bands (what a polished floor would carry from the columns), blended in, very low contrast
    for (let n = 0; n < 5; n++) { const x = r() * S, w = 18 + r() * 34; const gr = g.createLinearGradient(x - w, 0, x + w, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.16)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; wrap(g, S, S, () => g.fillRect(x - w, 0, w * 2, S)); }
    // grout
    g.strokeStyle = 'rgba(165,150,170,0.5)'; g.lineWidth = 2.4;
    for (const k of [0, C]) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, S); g.stroke(); g.beginPath(); g.moveTo(0, k); g.lineTo(S, k); g.stroke(); }
    g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 1;
    for (const k of [3, C + 3]) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, S); g.stroke(); g.beginPath(); g.moveTo(0, k); g.lineTo(S, k); g.stroke(); }
    // grain
    for (let n = 0; n < 5000; n++) { g.fillStyle = r() < 0.5 ? 'rgba(150,130,160,0.06)' : 'rgba(255,255,255,0.14)'; g.fillRect(r() * S, r() * S, 1.5, 1.5); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** the round inlay in front of the dais: concentric pale-gold rings, a lavender field, an eight-point star (transparent outside the disc) */
export function medallionTex(): THREE.CanvasTexture {
  const S = 512, c = S / 2;
  return canvasTex(S, S, (g) => {
    g.clearRect(0, 0, S, S);
    const disc = (R: number, col: string) => { g.fillStyle = col; g.beginPath(); g.arc(c, c, R, 0, 6.3); g.fill(); };
    disc(c - 4, '#f6eee1');
    disc(c - 26, '#e3d9f0');
    disc(c - 90, '#f3ebf8');
    disc(c - 150, '#d9cdea');
    for (const [R, w, col] of [[c - 8, 5, PAL.gold], [c - 30, 3, PAL.goldD], [c - 94, 3, PAL.gold], [c - 154, 4, PAL.gold]] as const) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(c, c, R, 0, 6.3); g.stroke(); }
    // ticks between the outer rings
    g.strokeStyle = PAL.goldD; g.lineWidth = 2;
    for (let k = 0; k < 48; k++) { const a = (k / 48) * 6.283; g.beginPath(); g.moveTo(c + Math.cos(a) * (c - 60), c + Math.sin(a) * (c - 60)); g.lineTo(c + Math.cos(a) * (c - 84), c + Math.sin(a) * (c - 84)); g.stroke(); }
    // eight-point star
    g.fillStyle = PAL.gold; g.beginPath();
    for (let k = 0; k < 16; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 8, rr = k % 2 ? 34 : (k % 4 === 0 ? 142 : 96); g.lineTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr); }
    g.closePath(); g.fill();
    g.fillStyle = '#fff6df'; g.beginPath(); g.arc(c, c, 16, 0, 6.3); g.fill();
  });
}

/** a wall bay: cream stucco, a lavender wainscot, one tall arched window onto pale sky with soft clouds and treetops, gold trim. Tiled along the wall (one tile per column bay) */
export function wallTex(): THREE.CanvasTexture {
  const W = 400, H = 1024;
  const t = canvasTex(W, H, (g) => {
    const r = rng(5);
    g.fillStyle = '#f5ecdf'; g.fillRect(0, 0, W, H);
    for (let n = 0; n < 40; n++) { g.globalAlpha = 0.1; g.fillStyle = r() < 0.5 ? '#eadcc9' : '#fbf5ea'; g.beginPath(); g.ellipse(r() * W, r() * H, 30 + r() * 80, 20 + r() * 60, r() * 3, 0, 6.3); g.fill(); }
    g.globalAlpha = 1;
    // wainscot
    g.fillStyle = '#d7cbe9'; g.fillRect(0, H - 250, W, 250);
    g.fillStyle = PAL.gold; g.fillRect(0, H - 254, W, 8);
    g.strokeStyle = 'rgba(150,130,190,0.5)'; g.lineWidth = 3; g.strokeRect(50, H - 215, W - 100, 170);
    // the window: arch top
    const x0 = 70, x1 = W - 70, y0 = 190, y1 = H - 330, cx = W / 2, rad = (x1 - x0) / 2;
    const path = () => { g.beginPath(); g.moveTo(x0, y1); g.lineTo(x0, y0 + rad); g.arc(cx, y0 + rad, rad, Math.PI, 0); g.lineTo(x1, y1); g.closePath(); };
    g.save(); path(); g.clip();
    const sg = g.createLinearGradient(0, y0, 0, y1); sg.addColorStop(0, '#a9d0f0'); sg.addColorStop(0.55, '#d3e8f7'); sg.addColorStop(1, '#f6efe3');
    g.fillStyle = sg; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    for (let n = 0; n < 5; n++) { g.fillStyle = 'rgba(255,255,255,0.8)'; const cx2 = x0 + r() * (x1 - x0), cy2 = y0 + 40 + r() * 280; for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(cx2 + k * 16 - 24, cy2 + (k % 2) * 6, 22 + r() * 10, 0, 6.3); g.fill(); } }
    // distant treetops + towers
    for (let n = 0; n < 7; n++) { g.fillStyle = n % 2 ? '#9fcfa6' : '#b4dcb4'; g.beginPath(); g.arc(x0 + n * 34 + r() * 10, y1 - 10, 38 + r() * 24, 0, 6.3); g.fill(); }
    g.restore();
    // glazing bars + trim
    g.strokeStyle = PAL.gold; g.lineWidth = 6; path(); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.moveTo(cx, y0); g.lineTo(cx, y1); g.moveTo(x0, y0 + rad + 120); g.lineTo(x1, y0 + rad + 120); g.stroke();
    // a gold dado line near the top and a soft cornice band
    g.fillStyle = PAL.gold; g.fillRect(0, 60, W, 6); g.fillStyle = '#eadfce'; g.fillRect(0, 0, W, 54);
  });
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4;
  return t;
}

/** the far wall: a great glazed arch onto pale sky, soft clouds, far treetops and a few pastel towers, gold mullions (the halo ring emblem is 3D, in front of it) */
export function backWallTex(): THREE.CanvasTexture {
  const W = 1024, H = 1024;
  return canvasTex(W, H, (g) => {
    const r = rng(9);
    g.fillStyle = '#f5ecdf'; g.fillRect(0, 0, W, H);
    const cx = W / 2, rad = 400, y0 = 90, y1 = H - 40;
    const path = () => { g.beginPath(); g.moveTo(cx - rad, y1); g.lineTo(cx - rad, y0 + rad); g.arc(cx, y0 + rad, rad, Math.PI, 0); g.lineTo(cx + rad, y1); g.closePath(); };
    g.save(); path(); g.clip();
    const sg = g.createLinearGradient(0, y0, 0, y1); sg.addColorStop(0, '#a6cdee'); sg.addColorStop(0.5, '#d4e8f7'); sg.addColorStop(1, '#f8efe2');
    g.fillStyle = sg; g.fillRect(0, 0, W, H);
    for (let n = 0; n < 9; n++) { g.fillStyle = 'rgba(255,255,255,0.78)'; const px = cx - rad + r() * rad * 2, py = y0 + 60 + r() * 520; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(px + k * 22 - 44, py + (k % 2) * 8, 26 + r() * 14, 0, 6.3); g.fill(); } }
    // towers
    for (const [x, h, col] of [[cx - 250, 150, '#cfc2e6'], [cx - 160, 110, '#e5c9d6'], [cx + 190, 130, '#cfc2e6'], [cx + 280, 90, '#e5c9d6']] as const) { g.fillStyle = col; g.fillRect(x - 22, y1 - 220 - h, 44, h + 40); g.beginPath(); g.moveTo(x - 26, y1 - 220 - h); g.lineTo(x, y1 - 262 - h); g.lineTo(x + 26, y1 - 220 - h); g.fill(); }
    for (let n = 0; n < 16; n++) { g.fillStyle = n % 2 ? '#9fcfa6' : '#b9deb8'; g.beginPath(); g.arc(cx - rad + n * 52 + r() * 14, y1 - 150 + r() * 24, 56 + r() * 30, 0, 6.3); g.fill(); }
    g.fillStyle = '#c9e3c3'; g.fillRect(0, y1 - 120, W, 140);
    g.restore();
    g.strokeStyle = PAL.gold; g.lineWidth = 9; path(); g.stroke();
    g.lineWidth = 4; for (const k of [-0.5, 0, 0.5]) { g.beginPath(); g.moveTo(cx + rad * k, y0 + rad - Math.sqrt(Math.max(0, rad * rad - (rad * k) ** 2))); g.lineTo(cx + rad * k, y1); g.stroke(); }
    g.beginPath(); g.moveTo(cx - rad, y0 + rad + 220); g.lineTo(cx + rad, y0 + rad + 220); g.stroke();
  });
}

/** a soft daytime sky (gradient + a few cloud puffs) for the sky dome behind the glass */
export function daySkyTex(): THREE.CanvasTexture {
  const W = 512, H = 256;
  return canvasTex(W, H, (g) => {
    const r = rng(3);
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#9cc7ec'); gr.addColorStop(0.45, '#cfe5f6'); gr.addColorStop(0.75, '#f3ecf4'); gr.addColorStop(1, '#f8ead9');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (let n = 0; n < 16; n++) { g.fillStyle = 'rgba(255,255,255,0.7)'; const x = r() * W, y = 40 + r() * 120; for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(x + k * 20, y + (k % 2) * 5, 30 + r() * 20, 12 + r() * 8, 0, 0, 6.3); g.fill(); } }
  });
}

/** a lavender banner with a gold star and a crescent, a cream fringe */
export function bannerTex(): THREE.CanvasTexture {
  const W = 128, H = 384;
  return canvasTex(W, H, (g) => {
    g.fillStyle = '#c2b3e0'; g.beginPath(); g.moveTo(0, 0); g.lineTo(W, 0); g.lineTo(W, H - 40); g.lineTo(W / 2, H); g.lineTo(0, H - 40); g.closePath(); g.fill();
    g.strokeStyle = PAL.gold; g.lineWidth = 5; g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(10, 0, 22, H);
    g.fillStyle = PAL.gold;
    const star = (x: number, y: number, R: number) => { g.beginPath(); for (let k = 0; k < 8; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 4, rr = k % 2 ? R * 0.34 : R; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); };
    star(W / 2, 110, 38); star(W / 2, 200, 16);
    g.beginPath(); g.arc(W / 2, 285, 26, 0.6, Math.PI * 2 - 0.6); g.arc(W / 2 + 12, 285, 20, Math.PI * 2 - 1, 1, true); g.closePath(); g.fill();
  });
}

/** the monban's one eye emblem: a pale-gold circle, an eye, a pearl (transparent around it) */
export function eyeTex(): THREE.CanvasTexture {
  const S = 256, c = S / 2;
  return canvasTex(S, S, (g) => {
    g.clearRect(0, 0, S, S);
    g.strokeStyle = PAL.gold; g.fillStyle = 'rgba(0,0,0,0)';
    g.lineWidth = 10; g.beginPath(); g.ellipse(c, c, 100, 56, 0, 0, 6.3); g.stroke();
    g.lineWidth = 6; g.beginPath(); g.moveTo(c - 100, c); g.quadraticCurveTo(c, c - 80, c + 100, c); g.quadraticCurveTo(c, c + 80, c - 100, c); g.stroke();
    g.fillStyle = PAL.gold; g.beginPath(); g.arc(c, c, 30, 0, 6.3); g.fill();
    g.fillStyle = '#fff4d4'; g.beginPath(); g.arc(c - 6, c - 7, 12, 0, 6.3); g.fill();
    g.strokeStyle = PAL.gold; g.lineWidth = 7; g.beginPath(); g.moveTo(c, c - 84); g.lineTo(c, c - 122); g.moveTo(c - 52, c - 70); g.lineTo(c - 72, c - 100); g.moveTo(c + 52, c - 70); g.lineTo(c + 72, c - 100); g.stroke();
  });
}

/** the tabard on the monban's cloak: cream with a lavender stripe and three gold stars */
export function tabardTex(): THREE.CanvasTexture {
  const W = 128, H = 256;
  return canvasTex(W, H, (g) => {
    g.fillStyle = '#f7efe0'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#bfaee0'; g.fillRect(W / 2 - 18, 0, 36, H);
    g.fillStyle = PAL.gold;
    for (const y of [60, 130, 200]) { g.beginPath(); for (let k = 0; k < 8; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 4, rr = k % 2 ? 4 : 13; g.lineTo(W / 2 + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); }
    g.strokeStyle = PAL.goldD; g.lineWidth = 3; g.strokeRect(2, 2, W - 4, H - 4);
  });
}

/** a small round pink-white lantern glow-free paper texture (vertical ribs) */
export function lanternTex(): THREE.CanvasTexture {
  return canvasTex(64, 64, (g) => {
    g.fillStyle = '#f6c6d1'; g.fillRect(0, 0, 64, 64);
    g.strokeStyle = 'rgba(230,150,170,0.7)'; g.lineWidth = 2; for (let x = 4; x < 64; x += 8) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 64); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(0, 18, 64, 10);
  });
}
