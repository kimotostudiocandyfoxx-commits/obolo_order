import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // the dev-only route indicator (the 「N」 at the bottom left) never ships in a build; off in dev too so review shots are clean
  devIndicators: false,
  // the story's pictures are cached by the browser (QA 12 R33: a slow line showed stills late). A day, not a year:
  // a still is sometimes redrawn under the same name
  // 2026-12-01: the app lives at www.obolo.life; the old Vercel address sends people there, path and query kept
  // (only that one host: Vercel's preview addresses stay as they are). Not permanent yet, so it can be undone.
  async redirects() {
    return [
      { source: '/:path*', has: [{ type: 'host', value: 'oboloorder-web.vercel.app' }], destination: 'https://www.obolo.life/:path*', permanent: false },
    ];
  },
  async headers() {
    return [
      { source: '/onboarding/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }] },
      // the Moon plaza's models and pictures (perf audit 2026-12-22: they were max-age=0, so every return visit asked again for ~50 files). They are replaced under the same
      // names (a rocket is redrawn), so no immutable: an hour fresh, then shown at once while a new copy is fetched in the background
      ...['/lab/moon/:path*', '/lab/moonchat/:path*', '/lab/planet-mini/heads/:path*', '/lab/chibi2d/:path*', '/planets/cast/:path*', '/art/:path*'].map((source) => ({ source, headers: [{ key: 'Cache-Control', value: 'public, max-age=3600, stale-while-revalidate=604800' }] })),
      { source: '/story/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }] },
      // the lists (the voices' manifest, the story parts) are asked again every time, so a new voice is heard at once,
      // and a voice redone under its own name comes within the hour (QA 13 R46); later rules win
      { source: '/story/:path*.json', headers: [{ key: 'Cache-Control', value: 'no-cache' }] },
      { source: '/story/voices/:path*.json', headers: [{ key: 'Cache-Control', value: 'no-cache' }] },
      { source: '/story/voices/lines/:file', headers: [{ key: 'Cache-Control', value: 'public, max-age=3600, stale-while-revalidate=86400' }] },
    ];
  },
};

export default nextConfig;
