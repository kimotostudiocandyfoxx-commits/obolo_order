// Chat stage: the two rows above the mic row, as data. Row 1 = スタイル chips (36 px, 44 px hit): only ふつう in the product, the test styles behind ?styles=test. Row 2 = the sticker row (V3 chips):
// emotions (the old art), the ダンス stickers and the わざ (a gold frame + a small star); the singing preview starts it with おまかせ. Pure, tested.
import type { StickerSlot } from '@/lib/moonchat/stickers';
import { AUTO_ITEM, DANCE_ITEMS, WAZA_ITEMS, type ExtraItem } from './waza/catalog';
import { STYLE_BY_ID, styleIds } from './waza/style';

export type RowKind = 'emotion' | 'dance' | 'waza';
export type RowItem = { id: string; name: string; kind: RowKind; /** emotion: the old art (a round head-and-shoulders thumbnail) */ slot?: StickerSlot; /** dance / waza: the drawn glyph key */ glyph?: string };
const ofExtra = (x: ExtraItem): RowItem => ({ id: x.id, name: x.name, kind: x.kind, glyph: x.glyph });
/** the sticker row: emotions, ダンス, わざ; `singing` puts おまかせ (the dance chosen by tempo and mood) first */
export function stickerRow(emotions: StickerSlot[], singing: boolean): RowItem[] {
  return [...(singing ? [ofExtra(AUTO_ITEM)] : []), ...emotions.map((s): RowItem => ({ id: s.id, name: s.name ?? s.id, kind: 'emotion', slot: s })), ...DANCE_ITEMS.map(ofExtra), ...WAZA_ITEMS.map(ofExtra)];
}
export type StyleItem = { id: string; name: string };
export const styleRow = (testFlag: boolean): StyleItem[] => styleIds(testFlag).map((id) => ({ id, name: STYLE_BY_ID[id].ja }));
/** heights of the new row (the style row's chips are 36 px; the 44 px row is the hit area: 4 px padding above and below) */
export const STYLE_CHIP_H = 36; export const STYLE_ROW_H = 44;
