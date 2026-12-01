'use client';

import { externalLink } from '@obolo/shared';
import type { OboloCardAsk } from '@obolo/shared';
import { useEffect, useState } from 'react';
import { cardPng, OboloCardFace } from '@/components/dachi/OboloCardFace';
import { Asks } from '@/components/dachi/OboloCardPanel';
import { OboloScan } from '@/components/dachi/OboloScan';

const OWNER = { id: 'review-owner', displayName: 'ユウ', pic: '/planets/sample/chibi-user.webp', icon: null };
const ASKS: OboloCardAsk[] = [
  { id: '00000000-0000-0000-0000-000000000001', who: { id: 'r1', displayName: 'さくら', pic: '/puni-test/purple.png', icon: null }, at: new Date().toISOString() },
  { id: '00000000-0000-0000-0000-000000000002', who: { id: 'r2', displayName: 'ケン', pic: null, icon: null }, at: new Date().toISOString() },
];

/**
 * /kakunin-5798f28713/card — オボロカード on its own (client 2026-11-29) with a stand-in member and two stand-in requests:
 * the card's look (the ring turns, the code stays still), 〔カードを保存〕 (the real PNG), 〔見せる〕, 〔スキャン〕 (the real
 * camera; a card read is only shown here). Nothing is sent anywhere.
 */
export default function CardPreview() {
  const [token] = useState('AbCdEfGhIjKlMnOpQrStUvWx');
  const [asks, setAsks] = useState(ASKS);
  const [big, setBig] = useState(false);
  const [scan, setScan] = useState(false);
  const [read, setRead] = useState<string | null>(null);
  // the page's own origin once on the phone (the server's first picture uses the app's address)
  const [origin, setOrigin] = useState('https://oboloorder-web.vercel.app');
  useEffect(() => setOrigin(window.location.origin), []);
  const url = externalLink(`${origin}/dachi/${token}`);
  const btn = 'rounded-full border border-[#d9b45a]/40 bg-[#d9b45a]/10 px-4 py-2 text-[13px] font-bold text-[#f6ecd0]';
  const save = async () => {
    const b = await cardPng(url, OWNER);
    if (!b) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = 'obolo-card.png';
    a.click();
  };
  return (
    <main className="min-h-svh bg-[#07060d] px-4 py-6 text-white">
      <section className="card mx-auto max-w-md p-5">
        <h3 className="text-sm font-bold text-white/70">オボロカード</h3>
        <p className="mt-1 text-[12px] leading-relaxed text-white/60">あなたの名刺です。本当に知っている人に見せたり送ったりしてね。読みとった人が〔ダチになる〕を押して、あなたも押したら、ダチです</p>
        <Asks asks={asks} onAnswer={(a) => setAsks((x) => x.filter((y) => y.id !== a.id))} />
        <div className="mt-4">
          <OboloCardFace url={url} owner={OWNER} />
        </div>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <button onClick={() => void save()} className={btn}>
            カードを保存
          </button>
          <button className={btn}>送る</button>
          <button onClick={() => setBig(true)} className={btn}>
            見せる
          </button>
          <button onClick={() => setScan(true)} className={btn}>
            スキャン
          </button>
        </div>
        {read && <p className="mt-2 text-center text-[12px] text-amber-100">読みとったカード：{read}</p>}
        <p className="mt-3 text-center text-[11px] text-white/45 underline">カードを作り直す</p>
      </section>
      {big && (
        <div className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-[#05040c] px-4" onClick={() => setBig(false)}>
          <OboloCardFace url={url} owner={OWNER} big />
          <p className="mt-4 text-center text-[12px] text-white/60">画面を明るくすると、読みとりやすくなります</p>
        </div>
      )}
      {scan && <OboloScan onCard={(t) => (setScan(false), setRead(t))} onClose={() => setScan(false)} />}
    </main>
  );
}
