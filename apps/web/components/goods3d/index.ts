/**
 * 3D goods (client 2026-12-16) — what other screens import. Always load the viewer with next/dynamic so three.js and R3F
 * stay out of every bundle that does not open an item:
 *
 *   const GoodsViewer = dynamic(() => import('@/components/goods3d/GoodsViewer').then((m) => m.GoodsViewer), { ssr: false });
 *   <GoodsViewer source={{ kind: 'template', template: 'mug', art: work.url, base: '#f6f3ec' }} />
 *   <GoodsViewer source={{ kind: 'free', url: goods.modelUrl }} />
 *
 * Shelves and lists show the item's snapshot (lib/goods3d/snapshot.ts, made once at craft time), never a live 3D view.
 */
export { goodsObject, loadArt, type GoodsSource } from '@/lib/goods3d/source';
export { snapshotGoods } from '@/lib/goods3d/snapshot';
export { GOODS_TEMPLATES, templateOf, templateOfKind, type GoodsTemplateId, type GoodsTemplate } from '@/lib/goods3d/templates';
