'use client';

import { MoonBatiButton } from '@/components/bati/MoonBatiButton';
import { Suspense } from 'react';
import { BluenaView } from '@/components/bluena/BluenaView';
import { RequireAuth } from '@/components/RequireAuth';

/** Bluena: your works (〔作品〕) and your talks with your ダチ (〔通信〕) — docs/工房とブルーナ_設計.md §3.3・§11 */
export default function BluenaPage() {
  return (
    <RequireAuth>
      <Suspense>
        <BluenaView />
        {/* client 2026-12-11: {bati} always at the bottom right — 「〇〇をさがして」「〇〇に送って」 from Bluena too */}
        <MoonBatiButton lift={8} />
      </Suspense>
    </RequireAuth>
  );
}
