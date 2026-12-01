'use client';

import { useEffect, useState } from 'react';
import { eggMark, type BatiCard } from '@obolo/shared';
import { SmallEgg } from './SmallEgg';
import { EggMark } from '@/components/look/LookSteps';

/**
 * バティのカード (M-R217): name, birth date, egg, the favourite food as said, personality + 口ぐせ, the introduction.
 * A rare personality's card has a glowing gold edge. Exported as a picture (SNS / wallpaper) by drawing it on a canvas
 * here — no new art (the {bati}'s own picture and shapes).
 */
const eggName = (e: BatiCard['egg']) => (e === 'moon' ? '月のたまご' : '太陽のたまご');
export const bornDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
};

/** 性格 (client 2026-12-01): the trait and the way of speaking as one — e.g. 「やさしい・王道ギャルの子」 */
export const cardTrait = (card: BatiCard) => [card.trait, card.label ? `${card.label}${/子$/.test(card.label) ? '' : 'の子'}` : ''].filter(Boolean).join('・');

/**
 * client 2026-12-01: no 「バティのカード」 heading and no 〔画像にする〕; the way of speaking goes into 性格 and its row is the
 * 口ぐせ alone; the picture much larger, in a halo of light, the whole card more mystical
 */
export function BatiCardView({ card, egg, eggGrowth, mystic = false }: { card: BatiCard; /** the small egg beside the card (M-R218), no numbers */ egg?: boolean; eggGrowth?: number; /** (no longer shown: client 2026-12-01) */ onExport?: () => void; /** client 2026-11-27 (ref 08): on the Moon temple — a pane of light, the words floating */ mystic?: boolean }) {
  const trait = cardTrait(card);
  return (
    <div className="relative flex items-end gap-2">
      <div
        className={`relative w-[min(86vw,21rem)] overflow-hidden rounded-[1.75rem] border px-5 pb-5 pt-4 text-amber-50 [font-family:"Shippori_Mincho","Hiragino_Mincho_ProN","Yu_Mincho","Noto_Serif_JP",serif] ${
          mystic ? 'bati-card-mystic bg-[linear-gradient(180deg,rgba(18,24,56,0.34),rgba(6,8,24,0.66))] backdrop-blur-[3px]' : 'bg-[linear-gradient(180deg,#1b2550,#080c22)]'
        } ${card.rare ? 'border-amber-300/80 shadow-[0_0_34px_6px_rgba(255,205,90,0.4)]' : 'border-amber-100/25 shadow-[0_0_44px_rgba(190,215,255,0.2)]'}`}
      >
        {card.rare && <span className="pointer-events-none absolute inset-0 animate-pulse rounded-[1.75rem] ring-2 ring-amber-200/60" />}
        {(card.rare || card.wish) && (
          <p className="bati-card-title text-center text-[10px] tracking-[0.3em] text-amber-200/80">
            {card.rare ? '✦ めずらしい' : ''}
            {/* M-R230: the third, born from a wish */}
            {card.wish ? `${card.rare ? '　' : ''}☾ ねがいの子` : ''}
          </p>
        )}
        {/* the picture, large, in a halo of moonlight with a slowly turning ring of light behind it */}
        <div className="relative mx-auto mt-1 grid h-52 w-52 place-items-center">
          <span aria-hidden className="absolute inset-2 rounded-full bg-[radial-gradient(circle,rgba(255,236,190,0.45)_0%,rgba(170,195,255,0.18)_45%,transparent_70%)] blur-[2px]" />
          <span aria-hidden className="bati-card-ring absolute inset-0 rounded-full" />
          <span aria-hidden className="mystic-motes absolute inset-0 rounded-full" />
          {card.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={card.imageUrl} alt="" className="bati-card-pic relative h-48 w-48 object-contain drop-shadow-[0_0_18px_rgba(255,220,150,0.6)]" />
          ) : (
            <span className="relative h-40 w-40 rounded-full bg-white/5" />
          )}
        </div>
        <p className="mt-1 flex items-center justify-center gap-1.5 text-[26px] tracking-[0.12em] [text-shadow:0_0_16px_rgba(255,214,140,0.65)]">
          <span className="truncate">{card.name ?? '……'}</span>
          {/* M-R334: ♀ (the moon egg) / ♂ (the sun egg) — on every {bati}'s card */}
          <EggMark egg={card.egg} className="shrink-0" />
        </p>
        <p className="mt-0.5 text-center text-[11px] tracking-[0.2em] text-amber-100/70">
          {bornDate(card.bornAt)}生まれ　·　{eggName(card.egg)}
        </p>
        <div aria-hidden className="mx-auto my-3 flex w-4/5 items-center gap-2 text-[10px] text-amber-200/70">
          <span className="h-px flex-1 bg-gradient-to-r from-transparent to-amber-200/60" />✦<span className="h-px flex-1 bg-gradient-to-l from-transparent to-amber-200/60" />
        </div>
        <dl className="space-y-1.5 text-[14px]">
          <div className="flex gap-3">
            <dt className="w-12 shrink-0 text-amber-200/85">好物</dt>
            <dd className="break-all">{card.seed}</dd>
          </div>
          {/* M-R225: the trait is the card's only (never in the speech); client 2026-12-01: with the way of speaking */}
          {trait && (
            <div className="flex gap-3">
              <dt className="w-12 shrink-0 text-amber-200/85">性格</dt>
              <dd>{trait}</dd>
            </div>
          )}
          {card.catchphrase && (
            <div className="flex gap-3">
              <dt className="w-12 shrink-0 text-amber-200/85">口ぐせ</dt>
              <dd>「{card.catchphrase}」</dd>
            </div>
          )}
        </dl>
        {card.intro && <p className="mt-3 text-center text-[13px] leading-relaxed text-amber-50/90">{card.intro}</p>}
      </div>
      {egg && <SmallEgg growth={eggGrowth ?? 0} size={22} />}
    </div>
  );
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((r) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => r(im);
    im.onerror = () => r(null);
    im.src = src;
  });
}

function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, lh: number) {
  let line = '';
  for (const ch of [...text]) {
    if (ctx.measureText(line + ch).width > w) {
      ctx.fillText(line, x, y);
      y += lh;
      line = ch;
    } else line += ch;
  }
  if (line) ctx.fillText(line, x, y);
  return y + lh;
}

/** the card as a PNG (1080×1920, a phone wallpaper; fits a story post too) */
export async function cardPng(card: BatiCard): Promise<Blob | null> {
  const W = 1080;
  const H = 1920;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#1d2a52');
  bg.addColorStop(1, '#05060f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = card.rare ? '#f7cf62' : 'rgba(255,240,210,0.45)';
  ctx.lineWidth = card.rare ? 18 : 8;
  if (card.rare) {
    ctx.shadowColor = 'rgba(255,205,90,0.8)';
    ctx.shadowBlur = 40;
  }
  ctx.strokeRect(60, 60, W - 120, H - 120);
  ctx.shadowBlur = 0;
  const img = card.imageUrl ? await loadImage(card.imageUrl) : null;
  if (img) {
    const s = Math.min(760 / img.width, 760 / img.height);
    ctx.drawImage(img, (W - img.width * s) / 2, 220 + (760 - img.height * s) / 2, img.width * s, img.height * s);
  }
  const font = '"Hiragino Sans", "Noto Sans JP", sans-serif';
  ctx.fillStyle = '#fbe9c0';
  ctx.textAlign = 'center';
  ctx.font = `36px ${font}`;
  ctx.fillText(`${card.rare ? '✦ めずらしい' : ''}${card.wish ? ' ☾ ねがいの子' : ''}`, W / 2, 160);
  ctx.font = `bold 88px ${font}`;
  ctx.fillText(card.name ?? '……', W / 2, 1100);
  ctx.font = `40px ${font}`;
  ctx.fillText(`${bornDate(card.bornAt)}生まれ・${eggName(card.egg)} ${eggMark(card.egg)}`, W / 2, 1175);
  ctx.textAlign = 'left';
  ctx.font = `44px ${font}`;
  let y = wrap(ctx, `好物：${card.seed}`, 140, 1300, W - 280, 60);
  if (card.trait) y = wrap(ctx, `性格：${card.trait}`, 140, y + 10, W - 280, 60);
  y = wrap(ctx, `性格：${cardTrait(card)}`, 140, y + 10, W - 280, 60);
  y = wrap(ctx, `口ぐせ：${card.catchphrase}`, 140, y + 10, W - 280, 60);
  ctx.font = `40px ${font}`;
  wrap(ctx, card.intro, 140, y + 40, W - 280, 58);
  return new Promise((r) => {
    try {
      c.toBlob((b) => r(b), 'image/png');
    } catch {
      // a picture from another origin without CORS taints the canvas: the card is drawn again without it
      r(null);
    }
  });
}

/** share (phones) or download the card's picture */
export async function exportCard(card: BatiCard): Promise<boolean> {
  let blob = await cardPng(card);
  if (!blob && card.imageUrl) blob = await cardPng({ ...card, imageUrl: null });
  if (!blob) return false;
  const name = `bati-${card.name ?? 'card'}.png`;
  const file = new File([blob], name, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file] });
      return true;
    } catch {
      /* closed: download instead */
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return true;
}

/** the 'baticard' story step: the card in the chat, then 〔次へ〕 (no card yet — an old account: it goes on) */
export function BatiCardStep({ card, onNext }: { card?: BatiCard; onNext: () => void }) {
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!card) onNext();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!card) return null;
  return (
    <div className="absolute inset-0 z-[46] flex animate-[fadeIn_0.4s_ease-out] flex-col items-center justify-center gap-5 overflow-hidden bg-[#05060f] px-6">
      {/* client 2026-11-27 (ref 08): the Moon temple behind the card, dimmed, a few motes of light */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/onboarding/s/moon-temple.jpg" alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover" />
      <span aria-hidden className="absolute inset-0 bg-[radial-gradient(120%_80%_at_50%_40%,rgba(5,6,15,0.25),rgba(5,6,15,0.82))]" />
      <span aria-hidden className="mystic-motes absolute inset-0" />
      <BatiCardView mystic card={card} />
      <button onClick={onNext} disabled={busy} className="relative rounded-full border border-amber-200/70 bg-black/30 px-10 py-2.5 tracking-[0.3em] text-amber-50 backdrop-blur-sm [font-family:'Shippori_Mincho','Hiragino_Mincho_ProN','Yu_Mincho','Noto_Serif_JP',serif] disabled:opacity-40">
        次へ
      </button>
    </div>
  );
}
