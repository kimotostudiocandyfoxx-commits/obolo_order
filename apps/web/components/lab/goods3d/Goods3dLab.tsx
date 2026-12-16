'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { snapshotGoods } from '@/lib/goods3d/snapshot';
import { buildGoods, disposeGoods, GOODS_TEMPLATES, templateOf, type GoodsTemplateId } from '@/lib/goods3d/templates';
import { loadFreeform } from '@/lib/goods3d/scene';
import { loadArt, type GoodsSource } from '@/lib/goods3d/source';

/**
 * Lab: 3D グッズ (client 2026-12-16). Pick an art → see it on every goods template as a 2D snapshot (what shelves show),
 * tap one → the 3D viewer (turn it, pinch, double-tap to reset). Free-form models made on Runware are listed too.
 * ?art=<id> picks a demo art, ?open=<template|free id> opens one at once (for recordings).
 */
const GoodsViewer = dynamic(() => import('@/components/goods3d/GoodsViewer').then((m) => m.GoodsViewer), { ssr: false });

const ARTS = [
  { id: 'mikie', ja: 'MIKIE の絵', url: '/planets/cast/mikie/art.webp' },
  { id: 'monban', ja: '門番の絵', url: '/planets/cast/monban/art.webp' },
  { id: 'sister', ja: '妹の絵', url: '/planets/cast/sister/art.webp' },
  { id: 'ebi', ja: 'えびのぬいぐるみ（切り抜き）', url: '/planets/cast/ebi/goods-cut.webp' },
  { id: 'croco', ja: 'ワニの扇子（切り抜き）', url: '/planets/cast/croco/goods-cut.webp' },
  { id: 'kororin', ja: 'コロリン（切り抜き）', url: '/lab/kororin-slime/master.webp' },
];

type Free = { id: string; ja: string; url: string; yen?: number; tris?: number; kb?: number };
type Card = { key: string; ja: string; snap?: string; source: GoodsSource; base?: string };

export function Goods3dLab() {
  const q = typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search);
  const [artId, setArtId] = useState(q.get('art') ?? 'mikie');
  const [bases, setBases] = useState<Partial<Record<GoodsTemplateId, string>>>({});
  const [cards, setCards] = useState<Card[]>([]);
  const [free, setFree] = useState<Free[]>([]);
  const [open, setOpen] = useState<Card | null>(null);
  const art = ARTS.find((a) => a.id === artId) ?? ARTS[0];

  useEffect(() => {
    fetch('/goods3d/free/index.json')
      .then((r) => (r.ok ? r.json() : []))
      .then((j: Free[]) => setFree(j))
      .catch(() => setFree([]));
  }, []);

  // the shelf: one snapshot per template, made in the browser (production makes them once at craft time)
  useEffect(() => {
    let alive = true;
    const urls: string[] = [];
    (async () => {
      const im = await loadArt(art.url);
      const out: Card[] = [];
      for (const t of GOODS_TEMPLATES) {
        const base = bases[t.id] ?? t.bases[0];
        const g = buildGoods({ template: t.id, art: im, base });
        const blob = await snapshotGoods(g, { size: 384 });
        disposeGoods(g);
        const u = URL.createObjectURL(blob);
        urls.push(u);
        out.push({ key: t.id, ja: t.ja, snap: u, base, source: { kind: 'template', template: t.id, art: art.url, base } });
        if (!alive) return;
        setCards([...out]);
      }
    })().catch(() => undefined);
    return () => {
      alive = false;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [art.url, bases]);

  // free-form snapshots
  const [freeSnaps, setFreeSnaps] = useState<Record<string, string>>({});
  useEffect(() => {
    let alive = true;
    (async () => {
      for (const f of free) {
        const g = await loadFreeform(f.url);
        const blob = await snapshotGoods(g, { size: 384, turn: -0.3 });
        disposeGoods(g);
        if (!alive) return;
        const u = URL.createObjectURL(blob);
        setFreeSnaps((s) => ({ ...s, [f.id]: u }));
      }
    })().catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [free]);

  // ?open= for recordings
  useEffect(() => {
    const o = q.get('open');
    if (!o || open) return;
    const c = cards.find((x) => x.key === o);
    const f = free.find((x) => x.id === o);
    if (c) setOpen(c);
    else if (f) setOpen({ key: f.id, ja: f.ja, source: { kind: 'free', url: f.url } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards, free]);

  const chip = 'shrink-0 rounded-full border px-3 py-1.5 text-[13px] font-bold transition-colors';
  return (
    <div className="min-h-[100dvh] bg-[#f3ece0] pb-16 text-[#2b211c]" data-testid="goods3d-lab" data-cards={cards.length} style={{ fontFamily: '"Zen Maru Gothic", system-ui, sans-serif' }}>
      <header className="px-4 pt-[calc(env(safe-area-inset-top)+16px)]">
        <h1 className="text-xl font-black tracking-wide">3Dグッズ（試作）</h1>
        <p className="mt-1 text-[13px] leading-relaxed text-[#5a4a3e]">絵を選ぶと、全部のグッズになります。タップすると3Dで、指でくるくる回せます。</p>
      </header>
      <div className="mt-3 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist">
        {ARTS.map((a) => (
          <button key={a.id} type="button" className={`${chip} ${a.id === artId ? 'border-[#2b211c] bg-[#2b211c] text-[#f3ece0]' : 'border-[#b9a88f] bg-[#fbf7ef]'}`} onClick={() => setArtId(a.id)} data-testid={`art-${a.id}`}>
            {a.ja}
          </button>
        ))}
      </div>
      <section className="mt-4 grid grid-cols-2 gap-3 px-4 sm:grid-cols-3 lg:grid-cols-5">
        {cards.map((c) => {
          const t = templateOf(c.key as GoodsTemplateId);
          return (
            <div key={c.key} className="rounded-2xl bg-[#fbf7ef] p-2 shadow-[0_2px_0_#d8ccb8]">
              <button type="button" className="block w-full" onClick={() => setOpen(c)} data-testid={`goods-${c.key}`} aria-label={`${c.ja}を3Dで見る`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={c.snap} alt="" className="aspect-square w-full object-contain" />
                <div className="mt-1 text-center text-[13px] font-black">{c.ja}</div>
              </button>
              {t.bases.length > 1 ? (
                <div className="mt-1 flex justify-center gap-1.5">
                  {t.bases.map((b) => (
                    <button key={b} type="button" aria-label={`色 ${b}`} className={`h-5 w-5 rounded-full border ${b === c.base ? 'border-2 border-[#2b211c]' : 'border-[#b9a88f]'}`} style={{ background: b }} onClick={() => setBases((s) => ({ ...s, [t.id]: b }))} />
                  ))}
                </div>
              ) : null}
            </div>
          );
        })}
      </section>
      {free.length ? (
        <>
          <h2 className="mt-6 px-4 text-[15px] font-black">自由な形（3D生成）</h2>
          <section className="mt-2 grid grid-cols-2 gap-3 px-4 sm:grid-cols-3 lg:grid-cols-5">
            {free.map((f) => (
              <button key={f.id} type="button" className="rounded-2xl bg-[#fbf7ef] p-2 shadow-[0_2px_0_#d8ccb8]" onClick={() => setOpen({ key: f.id, ja: f.ja, source: { kind: 'free', url: f.url } })} data-testid={`free-${f.id}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {freeSnaps[f.id] ? <img src={freeSnaps[f.id]} alt="" className="aspect-square w-full object-contain" /> : <div className="aspect-square w-full" />}
                <div className="mt-1 text-center text-[13px] font-black">{f.ja}</div>
                <div className="text-center text-[11px] text-[#7a6a5c]">{f.yen ? `約${f.yen}円` : ''}{f.tris ? ` ・ ${Math.round(f.tris / 1000)}k面` : ''}{f.kb ? ` ・ ${f.kb}KB` : ''}</div>
              </button>
            ))}
          </section>
        </>
      ) : null}
      {open ? (
        <div className="fixed inset-0 z-50 flex flex-col bg-[radial-gradient(ellipse_at_50%_40%,#fbf6ea,#e6dac6)]" data-testid="goods-open">
          <div className="flex items-center justify-between px-4 pt-[calc(env(safe-area-inset-top)+12px)]">
            <div className="text-[17px] font-black">{open.ja}</div>
            <button type="button" className="rounded-full bg-[#2b211c] px-4 py-2 text-[14px] font-black text-[#f3ece0]" onClick={() => setOpen(null)} data-testid="goods-close">
              とじる
            </button>
          </div>
          <div className="relative min-h-0 flex-1">
            <GoodsViewer source={open.source} />
          </div>
          <p className="pb-[calc(env(safe-area-inset-bottom)+14px)] text-center text-[12px] text-[#6a5a4c]">ドラッグで回す ・ ピンチで寄る ・ ダブルタップで元に戻る</p>
        </div>
      ) : null}
    </div>
  );
}
