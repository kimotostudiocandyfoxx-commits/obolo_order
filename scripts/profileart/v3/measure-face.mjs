// MEASURE the face parts of an original animal picture (1024x1536 front art) -> numbers in px and in head-width units (HW = head width at the eye row, origin = face centre on the eye line, dy DOWN).
//   node measure-face.mjs <animal> <image> [out.json]       (sharp from $SHARP_FROM, default /tmp/claude-0/m3d-tools/)
import { createRequire } from 'node:module'; import fs from 'node:fs';
const sharp = createRequire(process.env.SHARP_FROM ?? '/tmp/claude-0/m3d-tools/')('sharp');
const [animal, file, outFile] = process.argv.slice(2);
const { data, info } = await sharp(file).flatten({ background: '#fff' }).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const W = info.width, H = info.height;
const px = (x, y) => { const i = (y * W + x) * 3; return [data[i], data[i + 1], data[i + 2]]; };
const lum = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b;
function comps(test, x0, y0, x1, y1, min = 20) { const seen = new Uint8Array(W * H), res = []; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { if (seen[y * W + x] || !test(...px(x, y))) continue; const st = [[x, y]]; seen[y * W + x] = 1; const pts = []; while (st.length) { const [a, b] = st.pop(); pts.push(a, b); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = a + dx, v = b + dy; if (u < x0 || v < y0 || u >= x1 || v >= y1 || seen[v * W + u]) continue; if (test(...px(u, v))) { seen[v * W + u] = 1; st.push([u, v]); } } } if (pts.length / 2 >= min) { let sx = 0, sy = 0, a = 1e9, b = -1, c = 1e9, e = -1; for (let i = 0; i < pts.length; i += 2) { sx += pts[i]; sy += pts[i + 1]; a = Math.min(a, pts[i]); b = Math.max(b, pts[i]); c = Math.min(c, pts[i + 1]); e = Math.max(e, pts[i + 1]); } const n = pts.length / 2; res.push({ n, cx: sx / n, cy: sy / n, x0: a, x1: b, y0: c, y1: e, pts }); } } return res.sort((p, q) => q.n - p.n); }
const dark = (r, g, b) => r + g + b < +(process.env.DARK ?? 200);
const gold = (r, g, b) => r > 175 && g > 110 && g < 215 && b < 160 && r - b > 75 && r > g + 10;
// 1. lenses: the two biggest dark blobs that are roughly round (fill ratio of the bbox circle)
const cand = comps(dark, 150, 200, 880, 720, 3000).filter((c) => { const w = c.x1 - c.x0 + 1, h = c.y1 - c.y0 + 1; return w > 60 && h > 60 && Math.abs(w - h) < 0.3 * Math.max(w, h) && c.n / (Math.PI * w * h / 4) > 0.8; });
const lens = cand.slice(0, 2).sort((a, b) => a.cx - b.cx); if (lens.length < 2) { console.error('no lenses', animal, cand.length); process.exit(1); }
const L = lens.map((c) => ({ cx: (c.x0 + c.x1) / 2, cy: (c.y0 + c.y1) / 2, r: ((c.x1 - c.x0 + 1) + (c.y1 - c.y0 + 1)) / 4, rx: (c.x1 - c.x0 + 1) / 2, ry: (c.y1 - c.y0 + 1) / 2, cxm: c.cx, cym: c.cy }));
const eyeY = (L[0].cy + L[1].cy) / 2, cxF = (L[0].cx + L[1].cx) / 2, sep = L[1].cx - L[0].cx, R = (L[0].r + L[1].r) / 2;
// 2. rim: radial scan for the farthest gold pixel within R + 30 (median over angles = outer radius); thickness = outer - lens edge
function rim(l) { const rs = []; for (let k = 0; k < 72; k++) { const a = (k / 72) * Math.PI * 2; let far = 0; for (let r = l.r - 2; r < l.r + 30; r += 0.5) { const x = Math.round(l.cx + Math.cos(a) * r), y = Math.round(l.cy + Math.sin(a) * r); if (x < 0 || y < 0 || x >= W || y >= H) break; if (gold(...px(x, y))) far = r; } if (far) rs.push(far); } rs.sort((p, q) => p - q); return rs.length > 20 ? rs[Math.floor(rs.length / 2)] : null; }

const rimOuter = L.map(rim).filter((v) => v); const rimDetected = rimOuter.length ? rimOuter.reduce((a, b) => a + b, 0) / rimOuter.length : null;
// the glasses are the SAME model on every animal: rim = lens radius + 0.0118 head widths (median of the clean animals wolf / cat / rabbit / koala / fox: 0.0113 .0112 .0137 .0109 .0128); the detector is wrong on brown fur, so the shared value is used for all
const rimR = R + 0.0118 * 470;
// 3. bridge: gold pixels between the rims (|x - cx| < sep/2 - rimR*0.9), y within eye row +- R
const bx0 = Math.round(L[0].cx + rimR * 0.85), bx1 = Math.round(L[1].cx - rimR * 0.85); const top = [], bot = []; for (let x = bx0; x <= bx1; x++) { let t = null, b = null; for (let y = Math.round(eyeY - R); y < eyeY + R * 0.6; y++) if (gold(...px(x, y))) { if (t === null) t = y; b = y; } if (t !== null) { top.push([x, t]); bot.push([x, b]); } }
const bridge = top.length ? (() => { const mid = top[Math.floor(top.length / 2)], end = top[0], thick = top.map((p, i) => bot[i][1] - p[1] + 1).sort((a, b) => a - b)[Math.floor(top.length / 2)]; const minY = Math.min(...top.map((p) => p[1])); return { xL: bx0, xR: bx1, yEnd: (top[0][1] + top[top.length - 1][1]) / 2, yTop: minY, rise: (top[0][1] + top[top.length - 1][1]) / 2 - minY, thick, cover: top.length / (bx1 - bx0 + 1) }; })() : null;
// 4. temple stubs: gold outside the rims at the eye row band
const tl = comps(gold, 150, Math.round(eyeY - R), Math.round(L[0].cx - rimR * 0.9), Math.round(eyeY + R * 0.5), 15)[0], tr = comps(gold, Math.round(L[1].cx + rimR * 0.9), Math.round(eyeY - R), 880, Math.round(eyeY + R * 0.5), 15)[0];
const temple = { left: tl ? { x0: tl.x0, y: (tl.y0 + tl.y1) / 2, thick: tl.y1 - tl.y0 + 1 } : null, right: tr ? { x1: tr.x1, y: (tr.y0 + tr.y1) / 2, thick: tr.y1 - tr.y0 + 1 } : null };
// 5. head width at the eye row: scan outward from the outer temple tip / rim for the first dark outline pixel, then to its far edge
const row = Math.round(eyeY + R * 0.5); const scan = (dir) => { let x = Math.round(dir < 0 ? L[0].cx - rimR * 1.0 : L[1].cx + rimR * 1.0); const lim = (px_) => px_ > 2 && px_ < W - 3; let skip = 0; while (lim(x) && skip < 400) { const p = px(x, row); if (lum(...p) < 135 && !gold(...p)) break; x += dir; skip++; } while (lim(x + dir) && lum(...px(x + dir, row)) < 175) x += dir; return x; };
const hx0 = scan(-1), hx1 = scan(1); const HW = hx1 - hx0 + 1, hcx = (hx0 + hx1) / 2;
// 6. mouth: dark ink between the lenses below the bridge
const ink = (r, g, b) => lum(r, g, b) < 165 && r + g + b > 120;
const mw = comps(ink, Math.round(cxF - sep * 0.35), Math.round(eyeY + R * 1.0), Math.round(cxF + sep * 0.35), Math.round(eyeY + R * 3.0), 40)[0];
const mouth = mw ? { cx: (mw.x0 + mw.x1) / 2, cy: (mw.y0 + mw.y1) / 2, w: mw.x1 - mw.x0 + 1, h: mw.y1 - mw.y0 + 1, area: mw.n } : null; if (mouth) mouth.stroke = +(mouth.area / (mouth.w * 1.5)).toFixed(1);
// 7. cheek marks: deviation from the window's median colour (Lab-ish distance), biggest blob per side
const lab = (r, g, b) => { const f = (v) => { v /= 255; return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92; }; const R_ = f(r), G = f(g), B = f(b); const X = (0.4124 * R_ + 0.3576 * G + 0.1805 * B) / 0.95047, Y = 0.2126 * R_ + 0.7152 * G + 0.0722 * B, Z = (0.0193 * R_ + 0.1192 * G + 0.9505 * B) / 1.08883; const g3 = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116); return [116 * g3(Y) - 16, 500 * (g3(X) - g3(Y)), 200 * (g3(Y) - g3(Z))]; };
function cheek(side) { const s = side === 'L' ? -1 : 1; const cx = side === 'L' ? L[0].cx : L[1].cx; const xa = Math.round(cx - 1.5 * R), xb = Math.round(cx + 1.0 * R); const ya = Math.round(eyeY + R * 1.0), yb = Math.round(eyeY + R * 3.4); const xs = Math.min(xa, xb), xe = Math.max(xa, xb); const vals = []; for (let y = ya; y < yb; y++) for (let x = xs; x < xe; x++) vals.push(lab(...px(x, y)));
  const med = [0, 1, 2].map((k) => vals.map((v) => v[k]).sort((a, b) => a - b)[Math.floor(vals.length / 2)]); const de = (x, y) => { const v = lab(...px(x, y)); return Math.hypot((v[0] - med[0]) * 0.6, v[1] - med[1], v[2] - med[2]); };
  const test = (r, g, b) => { const v = lab(r, g, b); return Math.hypot((v[0] - med[0]) * 0.6, v[1] - med[1], v[2] - med[2]) > 9; };
  const cs = comps(test, xs, ya, xe, yb, 60).filter((c) => !(c.x1 >= xe - 2 && c.x1 - c.x0 > 0.9 * (xe - xs))); const c = cs[0]; void de; void s; return c ? { cx: c.cx, cy: c.cy, x0: c.x0, x1: c.x1, y0: c.y0, y1: c.y1, n: c.n, med: med.map((v) => +v.toFixed(1)), win: [xs, ya, xe, yb] } : { none: true, med, win: [xs, ya, xe, yb] }; }
const cheekL = cheek('L'), cheekR = cheek('R');
const u = (px_) => +(px_ / HW).toFixed(4);
const out = { animal, file, rimDetectedPx: rimDetected === null ? null : +rimDetected.toFixed(1), px: { W, H, eyeY: +eyeY.toFixed(1), cx: +cxF.toFixed(1), headCx: +hcx.toFixed(1), HW, lens: L.map((l) => ({ cx: +l.cx.toFixed(1), cy: +l.cy.toFixed(1), r: +l.r.toFixed(1), rx: +l.rx.toFixed(1), ry: +l.ry.toFixed(1) })), rimOuter: +rimR.toFixed(1), bridge, temple, mouth, cheekL, cheekR },
  hw: { eyeY_px: +eyeY.toFixed(1), headCentreOffset: u(hcx - cxF), lensDu: u(sep / 2), lensDy: u(eyeY - (L[0].cy + L[1].cy) / 2), lensR: u(R), lensAspect: +((L[0].rx + L[1].rx) / (L[0].ry + L[1].ry)).toFixed(3), rimOuter: u(rimR), rimThick: u(rimR - R), bridgeRise: bridge ? u(bridge.rise) : null, bridgeThick: bridge ? u(bridge.thick) : null, bridgeDy: bridge ? u(bridge.yEnd - eyeY) : null,
    templeOutU: temple.left && temple.right ? u(((cxF - temple.left.x0) + (temple.right.x1 - cxF)) / 2) : null, mouth: mouth ? { du: u(mouth.cx - cxF), dy: u(mouth.cy - eyeY), w: u(mouth.w), h: u(mouth.h), stroke: u(mouth.stroke) } : null,
    cheekL: cheekL.none ? null : { du: u(cheekL.cx - cxF), dy: u(cheekL.cy - eyeY), w: u(cheekL.x1 - cheekL.x0 + 1), h: u(cheekL.y1 - cheekL.y0 + 1) }, cheekR: cheekR.none ? null : { du: u(cheekR.cx - cxF), dy: u(cheekR.cy - eyeY), w: u(cheekR.x1 - cheekR.x0 + 1), h: u(cheekR.y1 - cheekR.y0 + 1) } } };
const txt = JSON.stringify(out, (k, v) => (k === 'pts' ? undefined : v), 1); if (outFile) fs.writeFileSync(outFile, txt); else console.log(txt);
