'use client';

import type { OboloCardPeek } from '@obolo/shared';
import Link from 'next/link';
import { use, useEffect, useState } from 'react';
import { ApiError, getApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';

/**
 * Opening someone's オボロカード (client 2026-11-29) — read with 〔スキャン〕 or a phone's own camera, or by its link.
 * 〔ダチになる〕 only asks: the card's owner is asked next, and only when they press 〔ダチになる〕 too are you dachi.
 * Only for people already in space (signed in). A card made again (〔カードを作り直す〕) or an old one-time
 * 〔ダチの招待状〕 link no longer opens.
 */
export default function OboloCardPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const { me, status } = useAuth();
  const [peek, setPeek] = useState<OboloCardPeek | null>(null);
  const [gone, setGone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!me) return;
    getApi()
      .peekOboloCard(token)
      .then(setPeek)
      .catch(() => setGone(true));
  }, [me, token]);

  const yes = async () => {
    setBusy(true);
    setErr(null);
    try {
      setPeek(await getApi().askOboloCard(token));
    } catch (e) {
      if (e instanceof ApiError && e.code === 'DACHI_CARD_FULL') setErr('今は、たくさんの人が返事を待っています。少したってから、もう一度');
      else if (e instanceof ApiError && e.status === 429) setErr('今日は、もうたくさん送りました。また明日');
      else setGone(true);
    }
    setBusy(false);
  };

  const box = (body: React.ReactNode) => (
    <main className="flex min-h-svh flex-col items-center justify-center gap-5 bg-[#07060d] px-8 text-center text-amber-50" style={{ fontFamily: '"Shippori Mincho", "Hiragino Mincho ProN", serif' }}>
      <p className="text-[12px] tracking-[0.4em] text-amber-200/80">オボロカード</p>
      {body}
      <Link href="/" className="text-[12px] text-white/50 underline">
        宇宙へもどる
      </Link>
    </main>
  );

  if (status === 'loading') return box(<p className="text-white/60">……</p>);
  if (!me) return box(<p className="text-[15px] leading-loose">オボロカードは、宇宙にいる人どうしのものです。<br />宇宙に入ってから、もう一度開いてね</p>);
  if (gone) return box(<p className="text-[15px] leading-loose">このオボロカードは、もう開きません</p>);
  if (!peek) return box(<p className="text-white/60">……</p>);
  const name = peek.owner.displayName;
  const look = peek.owner.icon ?? peek.owner.pic;
  const face = look ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={look} alt="" className="h-24 w-24 rounded-full object-cover ring-2 ring-amber-200/60" />
  ) : null;
  if (peek.state === 'mine') return box(<p className="text-[15px] leading-loose">これは、あなたのオボロカードです。読みとった人が〔ダチになる〕を押すと、あなたにも聞きます</p>);
  if (peek.state === 'dachi')
    return box(
      <>
        {face}
        <p className="text-[15px] leading-loose">{name}とは、もうダチです</p>
      </>,
    );
  if (peek.state === 'sent')
    return box(
      <>
        {face}
        <p className="text-[15px] leading-loose">
          {name}に、聞いています。
          <br />
          {name}も〔ダチになる〕を押したら、ダチです
        </p>
      </>,
    );
  if (peek.state === 'later') return box(<p className="text-[15px] leading-loose">今は、{name}にダチの申しこみを送れません</p>);
  return box(
    <>
      {face}
      <p className="text-[16px] leading-loose">{name}の、オボロカードです</p>
      <button disabled={busy} onClick={() => void yes()} className="rounded-full border border-amber-200 bg-amber-200/15 px-8 py-3 text-[16px] tracking-[0.2em] shadow-[0_0_30px_rgba(255,214,140,0.4)]">
        ダチになる
      </button>
      <p className="text-[12px] text-white/50">{name}も〔ダチになる〕を押したら、ダチです。マナは使いません</p>
      {err && <p className="text-[13px] text-rose-300">{err}</p>}
    </>,
  );
}
