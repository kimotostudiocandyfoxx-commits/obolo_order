'use client';

import dynamic from 'next/dynamic';

/** マイムーン用 3D 部品 (月型ベッドソファ / 雲のリング) を iPad で見るラボ。 */
const MoonAssetsViewer = dynamic(() => import('./Viewer').then((m) => m.MoonAssetsViewer), { ssr: false });

export default function MoonAssetsPage() {
  return <MoonAssetsViewer />;
}
