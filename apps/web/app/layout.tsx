import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { AuthProvider } from '@/lib/auth';
import { I18nProvider } from '@/lib/i18n/client';
import { getLocale } from '@/lib/i18n/server';
import './globals.css';
import { SuspendedNotice } from '@/components/SuspendedNotice';
import { NoManaNotice } from '@/components/NoManaNotice';
import { OrderSoonNotice } from '@/components/OrderSoonNotice';
import { ConsentGate } from '@/components/ConsentGate';
import { JobToasts } from '@/components/JobToasts';
import { AudioUnlock } from '@/components/AudioUnlock';
import { MicCheck } from '@/components/mic/MicCheck';
import { OboloCardHost } from '@/components/dachi/OboloCardHost';
import { BluenaDock, FpsMeter, HalfClock, InAppGuide, NewPlanetClock, TesterBar } from '@/components/LazyHosts';
import { SessionLostHost } from '@/components/SessionLostHost';

export const metadata: Metadata = {
  title: 'Obolo Order',
  description: '完全招待制宇宙秘密結社',
  applicationName: 'Obolo Order',
  appleWebApp: { capable: true, title: 'Obolo Order', statusBarStyle: 'black-translucent' },
  // client 2026-11-27: the golden eclipse (the client's own picture) as the app icon and as the picture a shared link shows
  icons: { icon: [{ url: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { url: '/icon-512.png', sizes: '512x512', type: 'image/png' }], apple: '/apple-touch-icon.png' },
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://www.obolo.life'),
  openGraph: {
    type: 'website',
    siteName: 'Obolo Order',
    title: 'Obolo Order',
    description: '完全招待制宇宙秘密結社',
    images: [{ url: '/og.jpg', width: 1200, height: 630, alt: 'Obolo Order' }],
  },
  twitter: { card: 'summary_large_image', title: 'Obolo Order', description: '完全招待制宇宙秘密結社', images: ['/og.jpg'] },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#04050d',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await getLocale();
  return (
    <html lang={locale}>
      <head>
        {/* rounded font of the client's picture (falls back to Hiragino Maru Gothic on iPad); the talk's (M-R232/M-R243): Zen Maru Gothic, the shout Dela Gothic One, the whisper Klee One */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* the Google Fonts stylesheet no longer blocks the first paint (audit 2026-12-18: a 600+ KB render-blocking stylesheet): it is added when the page has loaded, at low priority (perf audit 2026-12-22: on a slow line its 0.68 MB shared the line with the scripts and models; display=swap, so text shows in the fallback face meanwhile); the noscript copy keeps no-JS visitors as before. Jupiter's own faces are self-hosted (public/fonts/jupiter). */}
        <script dangerouslySetInnerHTML={{ __html: "(function(){var go=function(){var l=document.createElement('link');l.rel='stylesheet';l.fetchPriority='low';l.href='https://fonts.googleapis.com/css2?family=M+PLUS+Rounded+1c:wght@500;700;800;900&family=Shippori+Mincho:wght@500;600;700&family=Shippori+Mincho+B1:wght@700;800&family=Cormorant+Garamond:wght@300;500&family=Zen+Maru+Gothic:wght@500;700;900&family=Dela+Gothic+One&family=Klee+One:wght@600&family=Yusei+Magic&family=Reggae+One&family=RocknRoll+One&family=Mochiy+Pop+One&family=Zen+Antique&family=Hachi+Maru+Pop&family=Kaisei+Decol:wght@700&display=swap';document.head.appendChild(l)};if(document.readyState==='complete')go();else window.addEventListener('load',go)})()" }} />
        <noscript><link href="https://fonts.googleapis.com/css2?family=M+PLUS+Rounded+1c:wght@500;700;800;900&family=Shippori+Mincho:wght@500;600;700&family=Shippori+Mincho+B1:wght@700;800&family=Cormorant+Garamond:wght@300;500&family=Zen+Maru+Gothic:wght@500;700;900&family=Dela+Gothic+One&family=Klee+One:wght@600&family=Yusei+Magic&family=Reggae+One&family=RocknRoll+One&family=Mochiy+Pop+One&family=Zen+Antique&family=Hachi+Maru+Pop&family=Kaisei+Decol:wght@700&display=swap" rel="stylesheet" /></noscript>
      </head>
      <body className="antialiased">
        <div className="starfield" aria-hidden />
        <div className="starfield layer2" aria-hidden />
        <I18nProvider locale={locale}>
          <AuthProvider>
            <div className="relative z-10">{children}</div>
            <SuspendedNotice />
            <NoManaNotice />
            <OrderSoonNotice />
            <ConsentGate />
            <OboloCardHost />
            {/* M-R366: day 3's countdown to the new planet, at the top right until day 4 opens */}
            <NewPlanetClock />
            {/* 半月編 HALF-CLOCK: 88 minutes between the 中級 magics, then {bati2}'s glowing card */}
            <HalfClock />
            <SessionLostHost />
            {/* the new world's one shared Bluena icon (owner 2026-12-29): any main screen, any time */}
            <BluenaDock />
            <FpsMeter />
            <JobToasts />
            {/* iPad: the first real tap lets the voices sound */}
            <AudioUnlock />
            {/* 〔マイクをためす〕: opened from the settings and from every mic notice */}
            <MicCheck />
            {/* out of LINE / Instagram / TikTok … into the phone's browser (client 2026-12-01) */}
            <InAppGuide />
            {/* the tester entrance: only for accounts on the server's allowlist (Me.tester) */}
            <TesterBar />
          </AuthProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
