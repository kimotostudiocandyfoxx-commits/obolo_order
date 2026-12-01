import { chromeIntentUrl, isLineApp, lineEscapeUrl } from '@obolo/shared';
import { micEnv, type MicEnv } from '@/lib/mic/core';

/**
 * Out of the in-app browsers (client 2026-12-01; the rules: packages/shared externalBrowser.ts). No DOM: the page
 * (components/InAppGuide.tsx) hands in the address, the user agent and what this tab already did.
 *
 * - inside LINE: once, the same address with `openExternalBrowser=1` (LINE then opens the phone's browser);
 * - inside an app that cannot be sent away (Instagram, Facebook, X, TikTok, the Google app, a web view — and LINE when
 *   the jump did not happen): a full-screen guide 「Safariで開いてね」 / 「Chromeで開いてね」, which can be put away for the
 *   tab (〔このまま続ける〕). Android gets 〔Chromeで開く〕 (an intent:// link) on it as well.
 *
 * Where the guide shows (my call, client asked for judgement): the invitation links, the オボロカード links and every
 * page of the app and the story (the mic, the camera, the sign-in and the payment all fail in those browsers) — not on
 * the public top page (the first look should not be a wall), the legal pages, a payment coming back or the admin.
 */
export type InAppPlan = { redirect: string | null; guide: boolean; env: MicEnv; intent: string | null };

const NO_GUIDE: RegExp[] = [/^\/$/, /^\/(privacy|terms|tokushoho)\b/, /^\/pay\//, /^\/admin\b/, /^\/api\//, /^\/auth\//];

export const LINE_TRIED_KEY = 'obolo.inapp.lineTried';
export const GUIDE_DISMISSED_KEY = 'obolo.inapp.guideOff';

export function inAppPlan(o: { href: string; ua: string; lineTried: boolean; dismissed: boolean; force?: boolean }): InAppPlan {
  const env = micEnv(o.ua);
  const redirect = lineEscapeUrl({ href: o.href, ua: o.ua, tried: o.lineTried });
  let path = '/';
  try {
    path = new URL(o.href).pathname;
  } catch {
    /* not a URL */
  }
  const inApp = env.inApp || isLineApp(o.ua);
  const guide = !redirect && !o.dismissed && (o.force || (inApp && !NO_GUIDE.some((re) => re.test(path))));
  const intent = guide && env.os === 'android' ? chromeIntentUrl(o.href) : null;
  return { redirect, guide, env, intent };
}

/** the guide's words for this phone and app */
export function guideWords(env: MicEnv): { title: string; lead: string; steps: string[]; browser: string } {
  const android = env.os === 'android';
  const browser = android ? 'Chrome' : 'Safari';
  const lead = 'アプリの中のブラウザだと、マイクや声、ログインがうまく使えないことがあります';
  // where the "open in browser" item is: X on iPhone keeps it under the share button; the rest under ⋯ at the top right
  const menu = env.browser === 'twitter' && !android ? '右下の「共有」' : '右上の「⋯」';
  const open = android ? '「Chromeで開く」' : '「ブラウザで開く」';
  return { title: `${browser}で開いてね`, lead, steps: [`${menu}をタップ`, `${open}をえらぶ`], browser };
}
