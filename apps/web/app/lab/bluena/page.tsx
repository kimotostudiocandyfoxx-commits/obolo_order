'use client';

import { useEffect, useState } from 'react';
import type { BluenaPlanet } from '@obolo/shared';
import { BluenaCarousel } from '@/components/bluena/BluenaCarousel';
import type { Found } from '@/lib/finds/works';
import type { Work } from '@/components/atelier/work';

/**
 * /lab/bluena — operator page (not linked from the app): Bluena's result cards in a talk, as the app shows them
 * (client 2026-12-09: several found must show at a glance). `?n=1|3|8` how many works, `?one=1` all on one planet.
 */

const SAMPLES: { title: string; kind: Work['kind']; planet: BluenaPlanet; image?: string }[] = [
  { title: 'キミとのメロディ', kind: 'song', planet: 'saturn' },
  { title: '月の猫', kind: 'art', planet: 'mercury', image: '/places/pluto-library.webp' },
  { title: 'よるのステップ', kind: 'song', planet: 'mars' },
  { title: '金星ラジオ', kind: 'radio', planet: 'venus', image: '/places/venus-radio.webp' },
  { title: 'ネオンのゲームセンター', kind: 'art', planet: 'neptune', image: '/places/neptune-arcade.webp' },
  { title: '冥王星の扉', kind: 'video', planet: 'pluto', image: '/places/pluto-door.webp' },
  { title: 'あれ1曲だけ', kind: 'song', planet: 'saturn' },
  { title: 'コロリンの歌', kind: 'song', planet: 'mercury', image: '/saturn/kororin-dachi-sing.webp' },
];

function items(n: number, one: boolean): (Found & { stars: number })[] {
  return SAMPLES.slice(0, n).map((s, k) => {
    const work = { id: `w${k}`, kind: s.kind, prompt: s.title, title: s.title, status: 'done' } as unknown as Work;
    return { kind: 'song', id: `f${k}`, planet: one ? 'saturn' : s.planet, title: s.title, image: s.image ?? null, createdAt: `2026-12-0${(k % 8) + 1}T00:00:00Z`, stars: k === 1 ? 1 : 0, mark: null, work } as unknown as Found & { stars: number };
  });
}

export default function BluenaLabPage() {
  const [q, setQ] = useState<{ n: number; one: boolean } | null>(null);
  useEffect(() => {
    const p = new URLSearchParams(location.search);
    setQ({ n: Math.max(1, Math.min(8, Number(p.get('n') ?? 3))), one: p.get('one') === '1' });
  }, []);
  if (!q) return <main className="h-svh bg-[#070a22]" />;
  return (
    <main className="relative flex h-svh flex-col overflow-hidden bg-[#070a22] text-white">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/talk/moon/temple-bati.webp" alt="" className="absolute inset-0 h-full w-full object-cover opacity-60 blur-[10px]" />
      <div className="absolute inset-0 bg-[rgba(6,8,28,.55)]" />
      <header className="relative flex h-14 shrink-0 items-center justify-center text-[17px] font-bold text-[#f4f1ff]">ブルーナ</header>
      <div className="relative flex min-h-0 flex-1 flex-col">
        <BluenaCarousel items={items(q.n, q.one)} onSend={() => undefined} onView={() => undefined} onClose={() => undefined} />
      </div>
    </main>
  );
}
