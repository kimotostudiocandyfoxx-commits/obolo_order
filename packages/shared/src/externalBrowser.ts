/**
 * Out of the in-app browsers, into the phone's own browser (client 2026-12-01). The mic, the camera, the payment and a
 * kept sign-in all work badly inside LINE / Instagram / TikTok …: their web views close the mic, forget the session and
 * cannot pay. No DOM here: the web (lib/inApp.ts) and the API (invite mails) use the same rules.
 *
 * - LINE opens a link in the phone's browser when the URL carries `openExternalBrowser=1` — every link the app makes for
 *   sharing carries it (`externalLink`), and a page opened inside LINE anyway goes once to the same URL with it
 *   (`lineEscapeUrl`).
 * - Android: an in-app browser can often be left for Chrome with an `intent://` link (`chromeIntentUrl`).
 * - The others (Instagram, Facebook, X, TikTok …) cannot be forced: the web shows a guide (components/InAppGuide.tsx).
 */

export const EXTERNAL_PARAM = 'openExternalBrowser';

/** the link with `openExternalBrowser=1` (kept once, the path / other query / hash as they are); a bad URL as it is */
export function externalLink(url: string): string {
  const hashAt = url.indexOf('#');
  const head = hashAt >= 0 ? url.slice(0, hashAt) : url;
  const hash = hashAt >= 0 ? url.slice(hashAt) : '';
  const qAt = head.indexOf('?');
  const query = qAt >= 0 ? head.slice(qAt + 1) : '';
  if (query.split('&').some((p) => p === `${EXTERNAL_PARAM}=1`)) return url;
  // a stale value (=0, empty) is replaced
  const rest = query.split('&').filter((p) => p && p.split('=')[0] !== EXTERNAL_PARAM);
  const base = qAt >= 0 ? head.slice(0, qAt) : head;
  return `${base}?${[...rest, `${EXTERNAL_PARAM}=1`].join('&')}${hash}`;
}

/** LINE's own browser (its user agent says " Line/<version>") */
export function isLineApp(ua: string): boolean {
  return /\bLine\/\d/i.test(ua);
}

/**
 * Paths never sent away by the LINE redirect: a payment coming back (its result must be read on this page, in this
 * session), API / OAuth callbacks, the admin.
 */
const STAY: RegExp[] = [/^\/pay\//, /^\/api\//, /^\/auth\//, /callback/i, /^\/admin\b/];

/**
 * Where a page opened inside LINE goes (null: stay). Once only: a URL that already carries the parameter stays (LINE
 * opened it here anyway — an old LINE, or the member chose to), and so does a page whose redirect was already tried in
 * this tab (`tried`, kept in sessionStorage by the caller).
 */
export function lineEscapeUrl(o: { href: string; ua: string; tried?: boolean }): string | null {
  if (!isLineApp(o.ua) || o.tried) return null;
  let u: URL;
  try {
    u = new URL(o.href);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (STAY.some((re) => re.test(u.pathname))) return null;
  if (u.searchParams.has(EXTERNAL_PARAM)) return null;
  return externalLink(o.href);
}

/**
 * Android: the same page in Chrome (`intent://…#Intent;scheme=https;package=com.android.chrome;…`). If Chrome is not
 * there, the browser_fallback_url opens the page where it is.
 */
export function chromeIntentUrl(href: string): string | null {
  let u: URL;
  try {
    u = new URL(href);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  const scheme = u.protocol.slice(0, -1);
  const rest = `${u.host}${u.pathname}${u.search}`;
  return `intent://${rest}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(href)};end`;
}
