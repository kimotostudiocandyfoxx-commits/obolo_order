import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BATI_GLB, BATI_GLB_MAX_BYTES, BATI_GLB_MAX_TRIS, FLAP_AMP_IDLE, FLAP_AMP_MOVE, FLAP_HZ_MOVE, FLAP_REST, flapAngle, flapParams, moveAmount, batiOffsetScale, parseBatiSize, BATI_SIZE_DEFAULT } from './batiGlb';

const file = join(process.cwd(), 'public', BATI_GLB.replace(/^\//, ''));
const buf = readFileSync(file);
const jsonLen = buf.readUInt32LE(12);
const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8')) as { nodes: { name?: string; mesh?: number }[]; meshes: { primitives: { indices: number; material?: number }[] }[]; materials: { name?: string; doubleSided?: boolean; pbrMetallicRoughness?: { baseColorTexture?: { index: number } } }[]; accessors: { count: number }[]; images?: unknown[]; textures?: unknown[] };

describe('moon Bati GLB (asset budget)', () => {
  it('is a binary glTF within the size budget', () => {
    expect(buf.subarray(0, 4).toString('latin1')).toBe('glTF');
    expect(buf.length).toBeLessThanOrEqual(BATI_GLB_MAX_BYTES);
  });
  it('stays within the triangle budget', () => {
    const tris = gltf.meshes.reduce((n, m) => n + m.primitives.reduce((k, p) => k + gltf.accessors[p.indices].count / 3, 0), 0);
    expect(tris).toBeGreaterThan(500);
    expect(tris).toBeLessThanOrEqual(BATI_GLB_MAX_TRIS);
  });
  it('has the body and two separate wing nodes with their own meshes', () => {
    const names = gltf.nodes.map((n) => n.name);
    for (const n of ['body', 'wingL', 'wingR']) expect(names).toContain(n);
    for (const n of ['body', 'wingL', 'wingR']) expect(gltf.nodes.find((x) => x.name === n)?.mesh).toBeTypeOf('number');
    expect(gltf.textures?.length).toBe(3); // the body atlas and one own texture per wing
  });
  it('each wing has its own texture and material (front = back look), the body its atlas, all double sided', () => {
    const matOf = (name: string) => gltf.materials[gltf.meshes[gltf.nodes.find((x) => x.name === name)!.mesh!].primitives[0].material!];
    const tex = ['body', 'wingL', 'wingR'].map((n) => matOf(n).pbrMetallicRoughness?.baseColorTexture?.index);
    expect(new Set(tex).size).toBe(3);
    for (const n of ['body', 'wingL', 'wingR']) expect(matOf(n).doubleSided).toBe(true);
  });
});

describe('Bati size', () => {
  it('defaults to a third of the size (0.33) and clamps ?batisize', () => {
    expect(BATI_SIZE_DEFAULT).toBe(0.33);
    expect(parseBatiSize(null)).toBe(0.33); expect(parseBatiSize('')).toBe(0.33); expect(parseBatiSize('x')).toBe(0.33); expect(parseBatiSize('0.5')).toBe(0.5);
    expect(parseBatiSize('0.33')).toBeCloseTo(0.33, 6); expect(parseBatiSize('1')).toBe(1); expect(parseBatiSize('0.01')).toBe(0.2); expect(parseBatiSize('9')).toBe(1.5);
  });
  it('the follow offset shrinks less than the body', () => { expect(batiOffsetScale(1)).toBe(1); expect(batiOffsetScale(0.5)).toBe(0.75); expect(batiOffsetScale(0.33)).toBeGreaterThan(0.33); });
});

describe('wing flap maths', () => {
  it('moving flap is about +-17 degrees at 2-3 Hz, idle is calmer', () => {
    const m = flapParams(1, false), i = flapParams(0, false);
    expect(m.amp).toBeCloseTo(FLAP_AMP_MOVE, 6); expect(m.hz).toBeCloseTo(FLAP_HZ_MOVE, 6);
    expect(m.amp * (180 / Math.PI)).toBeGreaterThanOrEqual(15); expect(m.amp * (180 / Math.PI)).toBeLessThanOrEqual(20);
    expect(m.hz).toBeGreaterThanOrEqual(2); expect(m.hz).toBeLessThanOrEqual(3);
    expect(i.amp).toBeLessThan(m.amp); expect(i.hz).toBeLessThan(m.hz); expect(i.amp).toBe(FLAP_AMP_IDLE);
  });
  it('reduced effects freeze the wings at rest', () => {
    const c = flapParams(1, true);
    expect(c).toEqual({ amp: 0, hz: 0 });
    for (const p of [0, 0.3, 0.7]) expect(flapAngle(p, c.amp)).toBe(FLAP_REST);
  });
  it('the swing is bounded around the rest lift', () => {
    const { amp } = flapParams(1, false);
    for (let p = 0; p < 1; p += 0.01) expect(Math.abs(flapAngle(p, amp) - FLAP_REST)).toBeLessThanOrEqual(amp + 1e-9);
  });
  it('speed maps to 0..1', () => { expect(moveAmount(0)).toBe(0); expect(moveAmount(99)).toBe(1); expect(moveAmount(0.6)).toBeCloseTo(0.5, 6); });
});
