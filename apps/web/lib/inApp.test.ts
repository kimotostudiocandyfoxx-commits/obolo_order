import { describe, expect, it } from 'vitest';
import { guideWords, inAppPlan } from './inApp';

const UA = {
  safari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  lineIos: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/14.19.0',
  lineAndroid: 'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Line/14.19.1/IAB',
  instagram: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.0 (iPhone15,2; iOS 18_1; ja_JP)',
  tiktokAndroid: 'Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 musical_ly_2023 BytedanceWebview/d8a21c6',
  twitter: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Twitter for iPhone/10.70',
  androidChrome: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
};
const at = (path: string) => `https://oboloorder-web.vercel.app${path}`;
const plan = (ua: string, path: string, o: { lineTried?: boolean; dismissed?: boolean } = {}) => inAppPlan({ href: at(path), ua, lineTried: !!o.lineTried, dismissed: !!o.dismissed });

describe('out of the in-app browsers (client 2026-12-01)', () => {
  it('the phone’s own browsers: nothing', () => {
    for (const ua of [UA.safari, UA.androidChrome]) expect(plan(ua, '/invite/ABC')).toMatchObject({ redirect: null, guide: false });
  });
  it('LINE: the same address once more with openExternalBrowser=1 (path, query, hash kept), no guide meanwhile', () => {
    const p = inAppPlan({ href: at('/invite/ABC?x=1#a'), ua: UA.lineIos, lineTried: false, dismissed: false });
    expect(p.redirect).toBe(at('/invite/ABC?x=1&openExternalBrowser=1#a'));
    expect(p.guide).toBe(false);
    expect(plan(UA.lineAndroid, '/moon').redirect).toBe(at('/moon?openExternalBrowser=1'));
  });
  it('LINE stayed here anyway (tried in this tab, or the address has it): the guide, no loop', () => {
    expect(plan(UA.lineIos, '/moon', { lineTried: true })).toMatchObject({ redirect: null, guide: true });
    expect(plan(UA.lineIos, '/moon?openExternalBrowser=1')).toMatchObject({ redirect: null, guide: true });
    // Android: 〔Chromeで開く〕 too
    expect(plan(UA.lineAndroid, '/moon', { lineTried: true }).intent).toMatch(/^intent:\/\/oboloorder-web\.vercel\.app\/moon#Intent;scheme=https;package=com\.android\.chrome;/);
  });
  it('a payment coming back is never sent away, nor guided', () => {
    expect(plan(UA.lineIos, '/pay/return?p=1')).toMatchObject({ redirect: null, guide: false });
  });
  it('Instagram / X / TikTok: the guide on the invitation, the card and the app — not on the top page or the legal pages', () => {
    for (const ua of [UA.instagram, UA.twitter, UA.tiktokAndroid]) {
      expect(plan(ua, '/invite/ABC').guide).toBe(true);
      expect(plan(ua, '/dachi/AbCdEfGhIjKlMnOpQrStUvWx').guide).toBe(true);
      expect(plan(ua, '/moon').guide).toBe(true);
      expect(plan(ua, '/').guide).toBe(false);
      expect(plan(ua, '/terms').guide).toBe(false);
    }
    expect(plan(UA.instagram, '/moon').intent).toBeNull();
    expect(plan(UA.tiktokAndroid, '/moon').intent).toMatch(/^intent:/);
  });
  it('〔このまま続ける〕: not again in this tab', () => {
    expect(plan(UA.instagram, '/moon', { dismissed: true }).guide).toBe(false);
  });
  it('the words: Safari on iPhone, Chrome on Android, X’s share button', () => {
    expect(guideWords(plan(UA.instagram, '/moon').env)).toMatchObject({ title: 'Safariで開いてね', steps: ['右上の「⋯」をタップ', '「ブラウザで開く」をえらぶ'] });
    expect(guideWords(plan(UA.tiktokAndroid, '/moon').env)).toMatchObject({ title: 'Chromeで開いてね', steps: ['右上の「⋯」をタップ', '「Chromeで開く」をえらぶ'] });
    expect(guideWords(plan(UA.twitter, '/moon').env).steps[0]).toBe('右下の「共有」をタップ');
  });
});
