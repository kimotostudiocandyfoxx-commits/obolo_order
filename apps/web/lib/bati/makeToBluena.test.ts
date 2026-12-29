import { describe, expect, it } from 'vitest';
import { createMockWorksStore, type WorksStore } from '@/lib/works/store';
import { MADE_NOTE, saveMadeImage, seedOf, type ImageGenerator } from './makeToBluena';

const gen: ImageGenerator = async ({ seed }) => ({ bytes: new Uint8Array([0xff, 0xd8, seed & 255, 0xff, 0xd9]), mime: 'image/jpeg' });

describe('a picture Bati made is saved as the member\'s own private work', () => {
  it('uploads the file, then creates kind art, not posted; the same key never makes two', async () => {
    const calls: string[] = [];
    const inner = createMockWorksStore();
    const store: WorksStore = { ...inner, uploadFile: async (f) => { calls.push(`up:${f.kind}:${f.mime}`); return inner.uploadFile(f); }, create: async (b, k) => { calls.push(`create:${b.kind}:${b.post ?? false}`); return inner.create(b, k); } };
    const a = await saveMadeImage({ title: 'つきよのねこ', key: 'bm-abcdef12', store, generate: gen });
    expect(a).toMatchObject({ ok: true, created: true });
    const b = await saveMadeImage({ title: 'つきよのねこ', key: 'bm-abcdef12', store, generate: gen });
    expect(b).toMatchObject({ ok: true, created: false });
    expect(b.ok && a.ok && b.workId).toBe(a.ok && a.workId);
    expect(calls[0]).toBe('up:image:image/jpeg');
    expect(calls[1]).toBe('create:art:false');
    const l = await store.list();
    expect(l.ok && l.value.items.length).toBe(1);
    expect(l.ok && l.value.items[0].planet).toBeNull(); // private: it is only in Bluena until the member flies it
  });
  it('a failing generator or upload is a calm failure, nothing is created', async () => {
    const inner = createMockWorksStore();
    expect(await saveMadeImage({ title: 't', key: 'bm-00000001', store: inner, generate: async () => { throw new Error('x'); } })).toEqual({ ok: false, code: 'GENERATE' });
    const down: WorksStore = { ...inner, uploadFile: async () => ({ ok: false, error: { code: 'NETWORK', status: 0 } }) };
    expect(await saveMadeImage({ title: 't', key: 'bm-00000002', store: down, generate: gen })).toEqual({ ok: false, code: 'NETWORK' });
    const l = await inner.list();
    expect(l.ok && l.value.items.length).toBe(0);
  });
  it('the words in the chat are minimal and never say AI', () => {
    expect(MADE_NOTE).toBe('ブルーナに入れました');
    expect(/AI|ＡＩ/.test(MADE_NOTE)).toBe(false);
    expect(seedOf('a')).not.toBe(seedOf('b'));
  });
});
