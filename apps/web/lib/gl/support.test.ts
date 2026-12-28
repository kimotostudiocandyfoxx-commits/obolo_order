import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { MIN_TEXTURE, checkGl, uaFamily } from './support';
import { buildGlEvent, reportGl, setGlSink } from './report';
import { Unsupported3d, UNSUPPORTED_3D } from '@/components/common/Unsupported3d';

const gl = (max: number) => ({ MAX_TEXTURE_SIZE: 3379, getParameter: () => max });
const canvas = (m: Record<string, unknown>) => () => ({ getContext: (id: string) => m[id] ?? null });

describe('checkGl', () => {
  it('WebGL2 with a big enough texture is ok', () => { expect(checkGl(canvas({ webgl2: gl(8192) }))).toEqual({ ok: true, maxTexture: 8192 }); expect(checkGl(canvas({ webgl2: gl(MIN_TEXTURE) })).ok).toBe(true); });
  it('no canvas / a throwing factory / no getContext', () => {
    expect(checkGl(() => null)).toEqual({ ok: false, reason: 'no_canvas' });
    expect(checkGl(() => { throw new Error('x'); })).toEqual({ ok: false, reason: 'no_canvas' });
    expect(checkGl(() => ({}) as never)).toEqual({ ok: false, reason: 'no_canvas' });
  });
  it('no WebGL at all, or WebGL1 only', () => {
    expect(checkGl(canvas({}))).toEqual({ ok: false, reason: 'no_webgl' });
    expect(checkGl(canvas({ webgl: gl(4096) }))).toEqual({ ok: false, reason: 'no_webgl2' });
    expect(checkGl(() => ({ getContext: () => { throw new Error('blocked'); } }))).toEqual({ ok: false, reason: 'no_webgl' });
  });
  it('a tiny texture limit is refused', () => { expect(checkGl(canvas({ webgl2: gl(MIN_TEXTURE - 1) }))).toEqual({ ok: false, reason: 'small_texture' }); expect(checkGl(canvas({ webgl2: { getParameter: () => { throw new Error('x'); } } }))).toEqual({ ok: false, reason: 'small_texture' }); });
});

describe('uaFamily: a family only, never a version or a model', () => {
  it.each([
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1', 'ios_safari'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/123.0 Mobile/15E148 Safari/604.1', 'ios_other'],
    ['Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Mobile Safari/537.36', 'android_chrome'],
    ['Mozilla/5.0 (Linux; Android 13; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/24.0 Chrome/117.0.0.0 Mobile Safari/537.36', 'android_other'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36', 'desktop_chrome'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15', 'desktop_safari'],
    ['Mozilla/5.0 (X11; Linux x86_64; rv:124.0) Gecko/20100101 Firefox/124.0', 'desktop_firefox'],
    ['', 'unknown'],
  ])('%s', (ua, fam) => expect(uaFamily(ua)).toBe(fam));
});

describe('the failure events', () => {
  it('carry only event, reason, ua family and screen', () => {
    const e = buildGlEvent('gl_unsupported', 'no_webgl', 'templestart', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) Safari/604.1');
    expect(e).toEqual({ event: 'gl_unsupported', reason: 'no_webgl', ua: 'ios_safari', screen: 'templestart' });
    expect(JSON.stringify(buildGlEvent('gl_init_fail', 'a b/c?d=1 :// x', 'screen!', 'x'))).not.toMatch(/http|\/|\?|=| /);
  });
  it('goes to the registered sink, and a throwing sink does not break the screen', () => {
    const got: unknown[] = []; setGlSink((e) => got.push(e));
    reportGl('gl_context_lost', 'n1', 'templestart'); expect(got).toHaveLength(1);
    setGlSink(() => { throw new Error('boom'); }); expect(() => reportGl('gl_context_lost', 'n2', 'templestart')).not.toThrow();
    setGlSink(null);
  });
});

describe('the notice', () => {
  it('is short, kind, plain Japanese, names the environment, and has the retry only when there is something to retry', () => {
    const html = renderToStaticMarkup(createElement(Unsupported3d, { onRetry: () => undefined, reason: 'no_webgl' }));
    for (const t of [UNSUPPORTED_3D.title, UNSUPPORTED_3D.body, UNSUPPORTED_3D.env, UNSUPPORTED_3D.retry]) expect(html).toContain(t);
    expect(html).toContain('data-unsupported3d-retry'); expect(html).toContain('iOS 15');
    expect(renderToStaticMarkup(createElement(Unsupported3d, {}))).not.toContain('data-unsupported3d-retry');
    expect(JSON.stringify(UNSUPPORTED_3D)).not.toMatch(/\bAI\b|2D|[\u{1F300}-\u{1FAFF}]/u);
  });
});
