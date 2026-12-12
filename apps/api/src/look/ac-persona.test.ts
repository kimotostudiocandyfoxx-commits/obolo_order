import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { acCutStored, acOutfitOf, acStandOfCut, paintAcPersonaPose, parsePalm } from './ac-persona';

// client 2026-12-12 (AC art, step 3): the persona pose, end to end with a fake painter / cutter / vision model
/** a cut-out figure: a body, an arm out to the right and an open hand, on transparency */
async function figure(o: { w?: number; h?: number; edge?: boolean } = {}) {
  const w = o.w ?? 400;
  const h = o.h ?? 800;
  const svg = `<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg">
    <rect x="${w * 0.35}" y="${h * 0.05}" width="${w * 0.3}" height="${h * 0.9}" fill="#c05040"/>
    <rect x="${w * 0.65}" y="${h * 0.37}" width="${w * 0.15}" height="${h * 0.04}" fill="#e0b090"/>
    <rect x="${w * 0.8}" y="${h * 0.35}" width="${w * 0.1}" height="${h * 0.06}" fill="#e0b090"/>
    ${o.edge ? `<rect x="0" y="0" width="${w}" height="${h * 0.2}" fill="#888"/>` : ''}
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

describe('parsePalm', () => {
  it('reads the point, the no, and refuses the rest', () => {
    expect(parsePalm('```json\n{"found": true, "x": 700, "y": 400}\n```')).toEqual({ found: true, x: 0.7, y: 0.4 });
    expect(parsePalm('{"found": false}')).toEqual({ found: false });
    expect(parsePalm('{"found": true, "x": 2000, "y": 1}')).toBeNull();
    expect(parsePalm('no idea')).toBeNull();
  });
});

describe('acCutStored', () => {
  it('keeps a clean figure (trimmed, the hidden colour cleaned) and refuses one touching the frame', async () => {
    const ok = await acCutStored(await figure());
    expect(ok).toBeTruthy();
    expect(ok!.h).toBeGreaterThan(ok!.w);
    const raw = await sharp(ok!.png).raw().toBuffer();
    // a fully transparent pixel carries no colour
    const tr = (ok!.w - 1) * 4;
    expect([raw[tr], raw[tr + 1], raw[tr + 2], raw[tr + 3]]).toEqual([0, 0, 0, 0]);
    expect(await acCutStored(await figure({ edge: true }))).toBeNull();
  });
});

describe('the persona pose', () => {
  const painter = (seen: { prompt: string; refs: number }[]) => ({ name: 'fake', generate: async (prompt: string, _i: number, refs: unknown[] = []) => (seen.push({ prompt, refs: refs.length }), { data: await figure(), mime: 'image/png' }) });
  const cutter = { remove: async (img: { data: Buffer }) => ({ data: img.data, mime: 'image/png' }) };
  const look = { data: Buffer.from('look'), mime: 'image/png' };

  it('stand: the look + the two style frames, the rules in the prompt, the palm on the right hand', async () => {
    const seen: { prompt: string; refs: number }[] = [];
    const r = await paintAcPersonaPose({ painter: painter(seen) as never, cutter: cutter as never, look, type: 'test-oracle', pose: 'stand', variant: 0 });
    expect('failed' in r).toBe(false);
    if ('failed' in r) return;
    expect(seen[0].refs).toBe(3);
    expect(seen[0].prompt).toContain(acOutfitOf('test-oracle'));
    expect(seen[0].prompt).toMatch(/OPEN PALM FACING STRAIGHT UP/);
    expect(seen[0].prompt).toMatch(/holds NOTHING/);
    expect(seen[0].prompt).toMatch(/never looking up under clothing/);
    expect(r.method).toBe('silhouette');
    expect(r.palm[0]).toBeGreaterThan(0.6);
    expect(r.aspect).toBeLessThan(1);
    expect((await sharp(r.webp).metadata()).format).toBe('webp');
  });

  it('fly: the standing persona is the fourth reference; the vision model’s point wins when it is on the figure', async () => {
    const seen: { prompt: string; refs: number }[] = [];
    const perceive = async () => '{"found": true, "x": 900, "y": 420}';
    const r = await paintAcPersonaPose({ painter: painter(seen) as never, cutter: cutter as never, look, type: 'test-bard', pose: 'fly', standing: look, variant: 1, perceive });
    expect(seen[0].refs).toBe(4);
    expect(seen[0].prompt).toMatch(/FLYING/);
    expect('failed' in r ? r.failed : r.method).toBe('vision');
  });

  it('the vision model sees a held thing: failed (another try)', async () => {
    const r = await paintAcPersonaPose({ painter: painter([]) as never, cutter: cutter as never, look, type: 'test-bard', pose: 'stand', variant: 0, perceive: async () => '{"found": false}' });
    expect(r).toEqual({ failed: 'the vision check saw no empty upturned palm' });
  });

  it('an AC gacha look is the standing persona as it is (nothing painted)', async () => {
    const r = await acStandOfCut(await figure());
    expect('failed' in r).toBe(false);
  });

  it('a type that left the table still paints', () => {
    expect(acOutfitOf('gone')).toMatch(/outfit/);
  });
});
