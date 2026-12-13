'use client';

import { RequireAuth } from '@/components/RequireAuth';
import { PouchSales } from '@/components/pouch/PouchSales';

/** client 2026-12-13 (ポーチ): the maker's PRIVATE 売上 — only ever shown to them */
export default function PouchSalesPage() {
  return (
    <RequireAuth>
      <PouchSales />
    </RequireAuth>
  );
}
