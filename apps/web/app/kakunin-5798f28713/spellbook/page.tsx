'use client';

import type { SavedSpell, SpellTag } from '@obolo/shared';
import { useState } from 'react';
import { SpellBookSheet } from '@/components/bati/SpellBook';

const tag = (ja: string, group: SpellTag['group'] = 'theme'): SpellTag => ({ ja, en: ja, group });
const ago = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
const SPELLS: SavedSpell[] = [
  { id: 's1', kind: 'art', name: '夜の海の水彩', tags: [tag('夜の海'), tag('水彩', 'style'), tag('静か', 'mood')], createdAt: ago(30), usedAt: null, starred: true },
  { id: 's2', kind: 'art', name: '魔法の森の油絵', tags: [tag('魔法の森'), tag('油絵', 'style')], createdAt: ago(5), usedAt: null },
  { id: 's3', kind: 'art', name: 'ねこのパステル', tags: [tag('ねこ'), tag('パステル', 'style'), tag('明るい', 'mood')], createdAt: ago(50), usedAt: null },
  { id: 's4', kind: 'art', name: '星空のステンドグラス', tags: [tag('星空'), tag('ステンドグラス', 'style')], createdAt: ago(2), usedAt: null, starred: true },
  { id: 's5', kind: 'lookup', name: '月の裏側には何がある？', tags: [tag('月の裏側には何がある？')], createdAt: ago(70), usedAt: null },
  { id: 's6', kind: 'voice', name: 'ぷりぷりぷりり、うひょひょ', tags: [tag('ぷりぷりぷりり、うひょひょ')], createdAt: ago(60), usedAt: null },
  { id: 's7', kind: 'song', name: '夏の海のポップ', tags: [tag('夏の海'), tag('ポップ', 'genre')], createdAt: ago(1), usedAt: null },
];

/**
 * /kakunin-5798f28713/spellbook — {bati}'s スペルブック on its own (M-R388 / M-R389) with stand-in spells: ?day=N is the
 * journey day (default 5: サーチ〜ソング learned, the rest sealed). ★ and the cast buttons only change this page.
 */
export default function SpellBookPreview() {
  const [day] = useState(() => {
    if (typeof window === 'undefined') return 5;
    const d = Number(new URLSearchParams(window.location.search).get('day'));
    return Number.isFinite(d) && d > 0 ? d : 5;
  });
  const [cast, setCast] = useState<string | null>(null);
  return (
    <main className="relative mx-auto h-[100svh] max-w-[480px] overflow-hidden bg-black">
      <SpellBookSheet day={day} spells={SPELLS} onClose={() => setCast('とじる')} onCast={(s, way) => setCast(`${s.name}：${way === 'again' ? 'もう一度唱える' : '少し変えて唱える'}`)} />
      {cast && <p className="absolute inset-x-0 top-2 z-[70] text-center text-[12px] text-white/80">{cast}</p>}
    </main>
  );
}
