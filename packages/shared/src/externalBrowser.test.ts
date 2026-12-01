import { describe, expect, it } from 'vitest';
import { chromeIntentUrl, externalLink, isLineApp, lineEscapeUrl } from './externalBrowser';
import { oboloCardTokenOf } from './oboloCard';

const LINE_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/14.19.0';
const LINE_ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Line/14.19.1/IAB';
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

describe('externalLink: LINE opens these in the phone’s browser', () => {
  it('adds the parameter, keeping the path, the query and the hash', () => {
    expect(externalLink('https://o.example/invite/ABC')).toBe('https://o.example/invite/ABC?openExternalBrowser=1');
    expect(externalLink('https://o.example/a?x=1#top')).toBe('https://o.example/a?x=1&openExternalBrowser=1#top');
    expect(externalLink('/dachi/tok')).toBe('/dachi/tok?openExternalBrowser=1');
  });
  it('once only; a stale value is replaced', () => {
    const once = externalLink('https://o.example/a');
    expect(externalLink(once)).toBe(once);
    expect(externalLink('https://o.example/a?openExternalBrowser=0&y=2')).toBe('https://o.example/a?y=2&openExternalBrowser=1');
  });
  it('a card link with it still gives its token (the QR / the scanner read it)', () => {
    const tok = 'AbCdEfGhIjKlMnOpQrStUvWx';
    expect(oboloCardTokenOf(externalLink(`https://o.example/dachi/${tok}`))).toBe(tok);
  });
});

describe('lineEscapeUrl: a page opened inside LINE', () => {
  it('knows LINE by its user agent (iPhone and Android), not Safari', () => {
    expect(isLineApp(LINE_IOS)).toBe(true);
    expect(isLineApp(LINE_ANDROID)).toBe(true);
    expect(isLineApp(SAFARI)).toBe(false);
    expect(isLineApp('Mozilla/5.0 Online/1.0')).toBe(false);
  });
  it('goes once to the same URL with the parameter', () => {
    expect(lineEscapeUrl({ href: 'https://o.example/invite/ABC?x=1#s', ua: LINE_IOS })).toBe('https://o.example/invite/ABC?x=1&openExternalBrowser=1#s');
    expect(lineEscapeUrl({ href: 'https://o.example/', ua: SAFARI })).toBeNull();
  });
  it('never loops: not when the parameter is there already, not twice in a tab', () => {
    expect(lineEscapeUrl({ href: 'https://o.example/?openExternalBrowser=1', ua: LINE_IOS })).toBeNull();
    expect(lineEscapeUrl({ href: 'https://o.example/', ua: LINE_IOS, tried: true })).toBeNull();
  });
  it('not on a payment coming back, an API / sign-in callback, the admin', () => {
    for (const p of ['/pay/return?p=1', '/api/x', '/auth/callback?code=1', '/oauth/callback', '/admin/invites']) expect(lineEscapeUrl({ href: `https://o.example${p}`, ua: LINE_IOS })).toBeNull();
  });
});

describe('chromeIntentUrl: Android, out to Chrome', () => {
  it('opens the same page in Chrome, with the page itself as the fallback', () => {
    const u = chromeIntentUrl('https://o.example/invite/ABC?x=1');
    expect(u).toBe(`intent://o.example/invite/ABC?x=1#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent('https://o.example/invite/ABC?x=1')};end`);
    expect(chromeIntentUrl('javascript:alert(1)')).toBeNull();
  });
});
