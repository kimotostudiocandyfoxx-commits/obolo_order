import { describe, expect, it, vi } from 'vitest';
import { cleanRenderer, createGlSender, MAX_PER_LOAD, probeGl, uaMajor, type GlProbe } from './beacon';
import { buildGlEvent, reportGl, resetGlSink, setGlSink } from './report';

const probe: GlProbe = { webgl1: true, webgl2: false, maxTex: 4096, renderer: 'Apple GPU' };
const ev = (reason = 'no_webgl2', event: 'gl_unsupported' | 'gl_ok' = 'gl_unsupported') => buildGlEvent(event, reason, 'templestart', 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.4 Mobile/15E148 Safari/604.1');
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
const bodyOf = async (b: Blob) => JSON.parse(await b.text());

describe('GL beacon sender', () => {
  it('is off without a URL', () => { expect(createGlSender({ url: '', ua: null, build: 'b', probe: () => probe })).toBeNull(); });
  it('sends one beacon with only the allowed fields (a text/plain body, no user data)', async () => {
    const sent: { url: string; blob: Blob }[] = [];
    const s = createGlSender({ url: 'https://core.test/v1/telemetry/gl', ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_4 like Mac OS X) Version/15.4 Mobile Safari/604.1', build: 'abc1234', probe: () => probe, sendBeacon: (url, blob) => { sent.push({ url, blob }); return true; }, storage: mem() })!;
    s(ev());
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toBe('https://core.test/v1/telemetry/gl');
    expect(sent[0].blob.type).toMatch(/^text\/plain/);
    const p = await bodyOf(sent[0].blob);
    expect(Object.keys(p).sort()).toEqual(['build', 'event', 'major', 'maxTex', 'reason', 'renderer', 'screen', 'sid', 'ua', 'v', 'webgl1', 'webgl2']);
    expect(p).toMatchObject({ v: 1, event: 'gl_unsupported', reason: 'no_webgl2', screen: 'templestart', ua: 'ios_safari', major: 15, build: 'abc1234', maxTex: 4096, renderer: 'Apple GPU', webgl2: false });
    expect(p.sid).toMatch(/^[a-z0-9]{12,32}$/);
  });
  it('falls back to fetch keepalive (no cookies) when sendBeacon says no or throws, and a failing fetch is silent and not retried', async () => {
    const f = vi.fn(async () => { throw new Error('offline'); });
    const s = createGlSender({ url: 'https://core.test/x', ua: null, build: 'b', probe: () => probe, sendBeacon: () => { throw new Error('nope'); }, fetchFn: f, storage: mem() })!;
    expect(() => s(ev())).not.toThrow();
    await Promise.resolve();
    expect(f).toHaveBeenCalledTimes(1);
    const init = (f.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init).toMatchObject({ method: 'POST', keepalive: true, credentials: 'omit' });
    await new Promise((r) => setTimeout(r, 5));
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('dedupes the same event within a tab session (also across page loads through the storage) and keeps one session id', async () => {
    const st = mem();
    const sent: Blob[] = [];
    const mk = () => createGlSender({ url: 'u', ua: null, build: 'b', probe: () => probe, sendBeacon: (_u, b) => (sent.push(b), true), storage: st })!;
    const a = mk();
    a(ev()); a(ev()); a(ev('small_texture'));
    expect(sent).toHaveLength(2);
    const b = mk(); // "next page load" in the same tab
    b(ev()); b(ev('no_webgl'));
    expect(sent).toHaveLength(3);
    const sids = await Promise.all(sent.map(async (x) => (await bodyOf(x)).sid));
    expect(new Set(sids).size).toBe(1);
  });
  it('sends at most MAX_PER_LOAD events per page load', () => {
    const sent: Blob[] = [];
    const s = createGlSender({ url: 'u', ua: null, build: 'b', probe: () => probe, sendBeacon: (_u, b) => (sent.push(b), true), storage: null })!;
    for (let i = 0; i < 40; i++) s(ev(`r${i}`));
    expect(sent).toHaveLength(MAX_PER_LOAD);
  });
  it('never throws, even when the probe, the storage and the transport all break', () => {
    const bad = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } };
    const s = createGlSender({ url: 'u', ua: null, build: 'b', probe: () => { throw new Error('probe'); }, sendBeacon: () => { throw new Error('b'); }, fetchFn: () => { throw new Error('f'); }, storage: bad })!;
    expect(() => s(ev())).not.toThrow();
  });
});

describe('probe and helpers', () => {
  it('reads the flags, texture size and a cleaned renderer, and releases the context', () => {
    const lose = vi.fn();
    const gl = { MAX_TEXTURE_SIZE: 1, getParameter: (p: number) => (p === 1 ? 8192 : p === 77 ? 'ANGLE (Apple M1) taro@example.com' : 0), getExtension: (n: string) => (n === 'WEBGL_debug_renderer_info' ? { UNMASKED_RENDERER_WEBGL: 77 } : n === 'WEBGL_lose_context' ? { loseContext: lose } : null) };
    const p = probeGl(() => ({ getContext: (id) => (id === 'webgl2' ? gl : null) }));
    expect(p).toEqual({ webgl1: true, webgl2: true, maxTex: 8192, renderer: 'ANGLE (Apple M1)' });
    expect(lose).toHaveBeenCalled();
  });
  it('a device without GL, or a throwing canvas, gives an empty probe', () => {
    expect(probeGl(() => ({ getContext: () => null }))).toEqual({ webgl1: false, webgl2: false, maxTex: 0, renderer: '' });
    expect(probeGl(() => { throw new Error('x'); })).toEqual({ webgl1: false, webgl2: false, maxTex: 0, renderer: '' });
    expect(probeGl(() => null).webgl1).toBe(false);
  });
  it('a WebGL1-only device is reported as webgl1 true, webgl2 false', () => {
    const p = probeGl(() => ({ getContext: (id) => (id === 'webgl' ? { getParameter: () => 4096 } : null) }));
    expect(p).toMatchObject({ webgl1: true, webgl2: false, maxTex: 4096 });
  });
  it('trims the renderer to 120 chars and strips e-mail / url / serial digits', () => {
    expect(cleanRenderer('a'.repeat(300)).length).toBe(120);
    expect(cleanRenderer('GPU me@x.jp https://x.y 1234567890123')).toBe('GPU');
  });
  it('uaMajor gives only a major number', () => {
    expect(uaMajor('Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0.6099.43 Mobile Safari/537.36')).toBe(120);
    expect(uaMajor('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.2 Safari/605.1.15')).toBe(17);
    expect(uaMajor('Mozilla/5.0 (Windows NT 10.0; rv:121.0) Gecko/20100101 Firefox/121.0')).toBe(121);
    expect(uaMajor('')).toBe(0);
  });
});

describe('reportGl default sink', () => {
  it('with no core URL in the build nothing is sent and nothing throws; setGlSink(null) disables, setGlSink(fn) replaces', () => {
    resetGlSink();
    expect(() => reportGl('gl_unsupported', 'no_webgl2', 'templestart')).not.toThrow(); // node: no window, no core URL = the default sink is off
    const got: unknown[] = [];
    setGlSink((e) => got.push(e));
    reportGl('gl_ok', 'ok', 'templestart');
    expect(got).toHaveLength(1);
    setGlSink(null);
    reportGl('gl_ok', 'ok', 'templestart');
    expect(got).toHaveLength(1);
    resetGlSink();
  });
});
