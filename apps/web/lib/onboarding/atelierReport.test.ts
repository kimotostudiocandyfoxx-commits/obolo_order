import { describe, expect, it } from 'vitest';
import type { Work } from '@/components/atelier/work';
import { atelierReport } from './atelierReport';

const work = (kind: string, extra: Partial<Work> = {}): Work => ({ id: `${kind}-1`, kind: kind as Work['kind'], prompt: 'x', status: 'ready', ...extra });
const mat = (kind: string) => ({ id: `${kind}-m`, kind: kind as never, title: '' });
const prior = (o: Record<string, string>) => (k: string) => o[k];

describe("what a making in {bati}'s chat tells the story (M-R401 / M-R403)", () => {
  it('art: from the kororin, a photo, or {bati}; none when nothing was made', () => {
    expect(atelierReport('art', [work('art', { materials: [mat('voice')] })], prior({}))).toEqual({ f_d05_art: 'made', f_d05_from: 'colorin' });
    expect(atelierReport('art', [work('art', { materials: [mat('image')] })], prior({})).f_d05_from).toBe('photo');
    expect(atelierReport('art', [work('art')], prior({})).f_d05_from).toBe('auto');
    expect(atelierReport('art', [work('art', { status: 'failed' })], prior({}))).toEqual({ f_d05_art: 'none' });
  });
  it('song: the jacket is the art or not', () => {
    expect(atelierReport('song', [work('song', { materials: [mat('art')] })], prior({}))).toEqual({ f_d06_song: 'made', f_d06_jacket: 'd05art' });
    expect(atelierReport('song', [], prior({}))).toEqual({ f_d06_song: 'none' });
  });
  it("video: the link of the three planets decides OBOLON's first line (D07-S007)", () => {
    const all = prior({ 'd4.f_d05_from': 'colorin', 'd5.f_d06_song': 'made', 'd5.f_d06_jacket': 'd05art' });
    const v = work('video', { materials: [mat('song')] });
    expect(atelierReport('video', [v], all).f_d07_link).toBe('all');
    expect(atelierReport('video', [v], prior({ 'd4.f_d05_from': 'auto', 'd5.f_d06_song': 'made', 'd5.f_d06_jacket': 'd05art' })).f_d07_link).toBe('jupiter');
    expect(atelierReport('video', [work('video')], all, { f_d07_song: 'auto' })).toMatchObject({ f_d07_song: 'auto', f_d07_link: 'other' });
    expect(atelierReport('video', [], all)).toEqual({ f_d07_mv: 'none' });
  });
  it('radio: with the voice, words only, or the song only', () => {
    expect(atelierReport('radio', [work('radio', { audio: '/a.mp3', text: 'hi' })], prior({})).f_d07v_voice).toBe('voice');
    expect(atelierReport('radio', [work('radio', { text: 'hi', prompt: '' })], prior({})).f_d07v_voice).toBe('text');
    expect(atelierReport('radio', [], prior({}))).toEqual({ f_d07v_show: 'none' });
  });
});
