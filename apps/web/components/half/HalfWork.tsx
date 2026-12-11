'use client';

import { WorkCard } from '@/components/atelier/WorkCard';
import type { Work } from '@/components/atelier/work';

/**
 * client 2026-12-11 (「最新のものにつないで」): a 半月編 making is shown on the atelier's own work card — the same face,
 * player, wave and lyrics as every work — read only: no 〔やり直し〕 (made once), no 〔ここを直す〕, no flying here.
 */
export function HalfWork({ w }: { w: Work }) {
  const none = () => undefined;
  return (
    <div className="w-full" data-testid={`half-work-${w.kind}`}>
      <WorkCard w={w} busy={false} onWear={none} onPick={none} onRecorded={none} />
    </div>
  );
}

/** the work a 中級 making is shown as (ready, read only) */
export const halfWork = (kind: Work['kind'], o: Partial<Work> & { id: string }): Work => ({ prompt: '', status: 'ready', ...o, kind });
