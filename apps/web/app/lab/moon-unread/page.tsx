'use client';

import dynamic from 'next/dynamic';

/**
 * /lab/moon-unread: the six hand-painted unread marks side by side (counts 1 / 3 / 9 / 10+, night sky and the lavender quilt floor, 1x and zoomed, on a friend and in a list row),
 * an arrival button, and a live 3D plaza link per variant. Queries: ?still=1 (no motion)  ?zoom=2.4
 * Spec: design/spec/moon-core/UNREAD-MARK.md
 */
const UnreadLab = dynamic(() => import('@/components/moonmark/UnreadLab').then((m) => m.UnreadLab), { ssr: false });

export default function MoonUnreadPage() {
  return <UnreadLab />;
}
