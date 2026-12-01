'use client';

import { useEffect, useState } from 'react';
import { GUIDE_DISMISSED_KEY, guideWords, inAppPlan, LINE_TRIED_KEY, type InAppPlan } from '@/lib/inApp';

/**
 * Out of the in-app browsers (client 2026-12-01, lib/inApp.ts): inside LINE the page goes once to the same address with
 * `openExternalBrowser=1`; inside Instagram / Facebook / X / TikTok … a full-screen guide 「Safariで開いてね」 points at
 * the ⋯ menu, with 〔URLをコピー〕 (and 〔Chromeで開く〕 on Android) and 〔このまま続ける〕 (put away for this tab).
 * `?inappGuide=1` shows it anywhere (for a look at it).
 */
const read = (k: string) => {
  try {
    return sessionStorage.getItem(k) === '1';
  } catch {
    return false;
  }
};
const keep = (k: string) => {
  try {
    sessionStorage.setItem(k, '1');
  } catch {
    /* private mode: for this page only */
  }
};

export function InAppGuide() {
  const [plan, setPlan] = useState<InAppPlan | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const href = window.location.href;
    const p = inAppPlan({ href, ua: navigator.userAgent, lineTried: read(LINE_TRIED_KEY), dismissed: read(GUIDE_DISMISSED_KEY), force: new URL(href).searchParams.get('inappGuide') === '1' });
    if (p.redirect) {
      // once per tab: if LINE stays here after all, the guide shows next time instead of a loop
      keep(LINE_TRIED_KEY);
      window.location.replace(p.redirect);
      return;
    }
    if (p.guide) setPlan(p);
  }, []);

  if (!plan?.guide) return null;
  const w = guideWords(plan.env);
  const close = () => {
    keep(GUIDE_DISMISSED_KEY);
    setPlan(null);
  };
  const copy = async () => {
    const url = window.location.href.replace(/([?&])inappGuide=1&?/, '$1').replace(/[?&]$/, '');
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      window.prompt('URL', url);
    }
  };
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={w.title}
      data-testid="inapp-guide"
      className="fixed inset-0 z-[300] overflow-y-auto bg-[radial-gradient(120%_70%_at_80%_0%,#2a2350_0%,#0b0a1f_55%,#04040b_100%)] px-6 text-amber-50"
      style={{ fontFamily: '"Shippori Mincho", "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif' }}
    >
      {/* the arrow up to the menu at the top right */}
      <svg aria-hidden viewBox="0 0 120 140" className="inapp-arrow pointer-events-none absolute right-10 top-[calc(40px+env(safe-area-inset-top))] h-[118px] w-[100px] text-amber-200" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
        <path d="M18 132 C 30 82, 62 52, 100 22" strokeDasharray="5 7" opacity={0.85} />
        <path d="M80 18 L102 20 L98 42" />
      </svg>
      <span aria-hidden className="pointer-events-none absolute right-[14px] top-[calc(4px+env(safe-area-inset-top))] grid h-9 w-9 place-items-center rounded-full border border-amber-200/70 text-[18px] leading-none text-amber-100 shadow-[0_0_18px_rgba(255,210,130,.45)]">
        ⋯
      </span>
      <div className="mx-auto flex min-h-full w-full max-w-sm flex-col items-center justify-center pb-10 pt-40 text-center">
        <div aria-hidden className="mb-5 h-16 w-16 rounded-full bg-[radial-gradient(circle_at_40%_35%,#fff6d8,#e8b75a_55%,#7a4d12)] shadow-[0_0_40px_rgba(255,200,110,.55)]" />
        <h2 className="text-[24px] font-bold tracking-[0.12em] text-amber-100 [text-shadow:0_0_18px_rgba(255,206,120,.5)]">{w.title}</h2>
        <p className="mt-3 text-[13px] leading-relaxed text-amber-50/75">{w.lead}</p>
        <ol className="mt-6 w-full space-y-2.5 text-left">
          {w.steps.map((s, i) => (
            <li key={s} className="flex items-center gap-3 rounded-2xl border border-amber-200/25 bg-white/[.05] px-4 py-3 text-[15px]">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-amber-200/70 text-[13px] text-amber-100">{i + 1}</span>
              {s}
            </li>
          ))}
        </ol>
        {plan.intent && (
          <a href={plan.intent} data-testid="inapp-chrome" className="mt-6 w-full rounded-full border border-amber-200/80 bg-gradient-to-b from-amber-200/25 to-amber-500/10 py-3.5 text-[16px] tracking-widest text-amber-50 shadow-[0_0_24px_rgba(255,210,130,0.25)]">
            Chromeで開く
          </a>
        )}
        <button type="button" onClick={() => void copy()} data-testid="inapp-copy" className={`${plan.intent ? 'mt-3' : 'mt-6'} w-full rounded-full border border-amber-200/60 bg-black/30 py-3 text-[15px] tracking-widest text-amber-50`}>
          {copied ? `コピーしました。${w.browser}に貼りつけてね` : 'URLをコピー'}
        </button>
        <button type="button" onClick={close} data-testid="inapp-continue" className="mt-5 text-[13px] tracking-wider text-amber-50/60 underline underline-offset-4">
          このまま続ける
        </button>
      </div>
    </div>
  );
}
