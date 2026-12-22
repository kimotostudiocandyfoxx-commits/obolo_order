// Cut a 3-view sheet (front | side | back in one row) into front/side/back squares for Tripo multiview, with a CLEAR MARGIN on every side.
//   node scripts/moonassets/furniture-split.mjs <item dir> [fill 0.6] [order 0,1,2: which drawn view becomes front,side,back]    env: M3D_TOOLS
// Why: Tripo's reconstruction volume clips an object that fills its picture (the batch-1/2 lamp, flower and mailbox came back with FLAT-CUT tops). Here every view is placed on a square white canvas so that the
// object's UNION bounding box (all three views, one common scale, so the views stay consistent) fills only `fill` of the canvas height, centred, with white all round.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
export async function splitSheet(sharp, sheetPng, outDir, fill = 0.6, log = console.log, order = [0, 1, 2]) {
  const meta = await sharp(sheetPng).metadata();
  const W = meta.width, H = meta.height;
  const { data, info } = await sharp(sheetPng).flatten({ background: '#fff' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const nonWhite = (i) => data[i] < 244 || data[i + 1] < 244 || data[i + 2] < 244;
  const col = new Array(W).fill(0);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (nonWhite((y * W + x) * info.channels)) col[x]++;
  const runs = []; let st = -1, gap = 0;
  for (let x = 0; x < W; x++) { if (col[x] > 3) { if (st < 0) st = x; gap = 0; } else if (st >= 0 && ++gap > 24) { runs.push([st, x - gap]); st = -1; gap = 0; } }
  if (st >= 0) runs.push([st, W - 1]);
  // when the views touch (found != 3 runs) cut each boundary at the emptiest column within 90 px of the thirds, never through the middle of an object
  const quietNear = (c) => { let best = c, bv = 1e9; for (let x = Math.max(1, c - 90); x < Math.min(W - 1, c + 90); x++) { const v = col[x] * 1000 + Math.abs(x - c); if (v < bv) { bv = v; best = x; } } return best; };
  const cuts = runs.length === 3 ? [0, Math.round((runs[0][1] + runs[1][0]) / 2), Math.round((runs[1][1] + runs[2][0]) / 2), W] : [0, quietNear(Math.round(W / 3)), quietNear(Math.round(2 * W / 3)), W];
  log(`split: ${runs.length === 3 ? 'by content columns' : `fallback: emptiest columns near the thirds (found ${runs.length} runs)`} ${JSON.stringify(cuts)}`);
  // each view's own content box inside its slab
  const boxes = [];
  for (let i = 0; i < 3; i++) {
    let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = cuts[i]; x < cuts[i + 1]; x++) if (nonWhite((y * W + x) * info.channels)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    boxes.push({ x0, x1, y0, y1 });
  }
  const Y0 = Math.min(...boxes.map((b) => b.y0)), Y1 = Math.max(...boxes.map((b) => b.y1));
  const objH = Y1 - Y0 + 1, objW = Math.max(...boxes.map((b) => b.x1 - b.x0 + 1));
  const S = Math.ceil(Math.max(objH, objW) / fill);
  log(`object union ${objW}x${objH}px, canvas ${S}px (fill ${fill}), margin top ${Math.round((S - objH) / 2)}px`);
  const names = ['front', 'side', 'back'], out = {};
  for (let i = 0; i < 3; i++) {
    const b = boxes[order[i]];
    const w = b.x1 - b.x0 + 1;
    const piece = await sharp(sheetPng).flatten({ background: '#fff' }).extract({ left: b.x0, top: Y0, width: w, height: objH }).png().toBuffer();
    const l = Math.floor((S - w) / 2), t = Math.floor((S - objH) / 2);
    const ext = await sharp(piece).extend({ left: l, right: S - w - l, top: t, bottom: S - objH - t, background: '#ffffff' }).png().toBuffer(); // (sharp resizes BEFORE it extends, so two steps)
    const sq = await sharp(ext).resize(1024, 1024).png().toBuffer();
    writeFileSync(`${outDir}/${names[i]}.png`, sq);
    writeFileSync(`${outDir}/${names[i]}.webp`, await sharp(sq).webp({ quality: 88 }).toBuffer());
    out[names[i]] = b;
  }
  return out;
}
if (process.argv[1] && process.argv[1].endsWith('furniture-split.mjs') && process.argv[2]) {
  const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
  const dir = process.argv[2];
  await splitSheet(sharp, `${dir}/sheet.png`, dir, Number(process.argv[3] ?? 0.6), console.log, (process.argv[4] ?? '0,1,2').split(',').map(Number));
}
