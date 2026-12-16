import type * as THREE from 'three';
import { loadFreeform } from './scene';
import { buildGoods, type GoodsTemplateId } from './templates';

/** what a goods item is made from: a template with the member's art on it, or a generated free-form model */
export type GoodsSource =
  | { kind: 'template'; template: GoodsTemplateId; art: string; base?: string }
  | { kind: 'free'; url: string };

/** an art URL → an image ready for a texture (CORS-safe for our own media) */
export const loadArt = (url: string) =>
  new Promise<HTMLImageElement>((ok, ng) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.decoding = 'async';
    im.onload = () => ok(im);
    im.onerror = () => ng(new Error(`art failed: ${url}`));
    im.src = url;
  });

/** builds (or loads) the item for a source; the caller disposes it (disposeGoods) */
export async function goodsObject(src: GoodsSource): Promise<THREE.Object3D> {
  if (src.kind === 'free') return loadFreeform(src.url);
  const art = await loadArt(src.art);
  return buildGoods({ template: src.template, art, base: src.base });
}
