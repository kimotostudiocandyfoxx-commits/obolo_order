import { gachaColour } from './lookGacha';
import { RECORD_COLOURS, type RecordColour } from './planetHome';

/**
 * Client 2026-12-05 (story: 月の工房 7., 画面設計/saturn.md, 土星_自分のレコード.md): the member's Saturn record colour is
 * not chosen any more (no picker on day 3, no asking {bati}) — it is decided automatically: from the favourite colour
 * picked on day 2 (`d2.f_d03_colour`, a GACHA_PALETTE id), mapped to the nearest record colour; else from their look's
 * main hue; else a stable hash of their id. 'black' only for a dark / colourless pick.
 */
const TINTED = RECORD_COLOURS.filter((c) => c.color) as readonly { id: RecordColour; color: string }[];

const rgb = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/./g, (x) => x + x) : h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** hue 0..360, saturation and lightness 0..1 */
export function hexHsl(hex: string): [number, number, number] {
  const [r, g, b] = rgb(hex).map((x) => x / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return [h, s, l];
}

const hueGap = (a: number, b: number) => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};

/** the tinted record colour whose hue is nearest */
export function nearestRecordColour(hue: number): RecordColour {
  let best: RecordColour = TINTED[0].id;
  let gap = Infinity;
  for (const c of TINTED) {
    const g = hueGap(hue, hexHsl(c.color)[0]);
    if (g < gap) {
      gap = g;
      best = c.id;
    }
  }
  return best;
}

/** a hex colour → its record colour ('black' for a dark or nearly grey one) */
export function recordColourOfHex(hex: string): RecordColour {
  const [h, s, l] = hexHsl(hex);
  if (l < 0.18 || s < 0.12) return 'black';
  return nearestRecordColour(h);
}

const hashOf = (id: string) => [...id].reduce((x, ch) => (x * 31 + ch.charCodeAt(0)) >>> 0, 7);

/** where the day-2 favourite colour is kept in a member's story answers */
export const DAY2_COLOUR_KEY = 'd2.f_d03_colour';

export function autoRecordColour(o: { colour?: string | null; hue?: number | null; id: string }): RecordColour {
  const hex = o.colour ? (gachaColour(o.colour)?.hex ?? (/^#[0-9a-f]{3,8}$/i.test(o.colour) ? o.colour : null)) : null;
  if (hex) return recordColourOfHex(hex);
  if (typeof o.hue === 'number' && Number.isFinite(o.hue)) return nearestRecordColour(((o.hue % 360) + 360) % 360);
  return TINTED[hashOf(o.id) % TINTED.length].id;
}
