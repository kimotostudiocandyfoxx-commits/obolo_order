import { describe, expect, it } from 'vitest';
import { cdnUrl, extForMime, head3dKey, mediaKey } from './index';

describe('media keys', () => {
  it('maps mime to extension', () => {
    expect(extForMime('audio/mp4')).toBe('m4a');
    expect(extForMime('audio/webm;codecs=opus')).toBe('webm');
    expect(extForMime('weird/type')).toBe('bin');
  });
  it('builds sharded keys', () => {
    const k = mediaKey('voice', 'user-1', 'audio/webm', 'abc');
    expect(k).toMatch(/^voice\/[0-9a-f]{2}\/user-1\/abc\.webm$/);
    expect(cdnUrl({ cdnHost: 'x.b-cdn.net' }, k)).toBe(`https://x.b-cdn.net/${k}`);
  });
  it('keeps 3D head tiers per user and version (glb + webp)', () => {
    expect(extForMime('model/gltf-binary')).toBe('glb');
    expect(mediaKey('head3d', 'user-1', 'model/gltf-binary', 'abc')).toMatch(/^head3d\/[0-9a-f]{2}\/user-1\/abc\.glb$/);
    expect(head3dKey('user-1', 'v3k9', 'm')).toMatch(/^head3d\/[0-9a-f]{2}\/user-1\/v3k9\/m\.glb$/);
    expect(head3dKey('user-1', 'v3k9', 'cards')).toMatch(/\/v3k9\/cards\.webp$/);
    expect(() => head3dKey('user-1', '../x', 'r')).toThrow();
  });
});
