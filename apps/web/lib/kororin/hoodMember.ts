/**
 * Client 2026-12-16 (このコロリンを最新版として): every member's Saturn kororin as the hooded galaxy ball (route a of
 * design/style-ac/kororin/slime.md) — one shared painted master (public/kororin/hood), the member put on it in code
 * at ¥0 a member: the sky and the hood in their colour, ears from the minis' ear atlas, the mascot face. Drawn once a
 * member in this browser and kept as object URLs (open and blink), so the homes show it as a plain picture.
 *
 * Behind the newest switch (hoodKororinHere): 〔コスモス後〕 and testers; everyone else keeps today's painted ball.
 */
import { newestHere } from '@/lib/cosmosAfter';
import { drawHoodBall, type EarAtlas, type EarKind, type HoodDesign, type HoodMember } from './hoodBall';

export const HOOD_BASE = '/kororin/hood';
/** a tester's own switch in this browser (or ?kororin=hood once) */
export const HOOD_TESTER_KEY = 'obolo.kororinHood';

export function hoodKororinHere(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    const q = new URLSearchParams(window.location.search).get('kororin');
    if (q === 'hood' || q === 'hood-all') window.localStorage.setItem(HOOD_TESTER_KEY, '1');
    return newestHere() || window.localStorage.getItem(HOOD_TESTER_KEY) === '1';
  } catch {
    return false;
  }
}

/** a preview of every kororin on the home in the hooded design, the cast too (?kororin=hood-all; the demo homes are all cast) */
export function hoodAllHere(): boolean {
  try {
    return typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('kororin') === 'hood-all';
  } catch {
    return false;
  }
}

/** the member colours a kororin can take when the member has none of their own (the start look's hood colours) */
export const HOOD_PALETTE: [number, number, number][] = [
  [200, 40, 50], [24, 150, 150], [120, 70, 190], [200, 120, 40], [40, 90, 200], [230, 120, 170], [70, 160, 70], [240, 240, 240], [30, 30, 36], [220, 190, 60],
];
export const HOOD_EARS: EarKind[] = ['fox', 'cat', 'rabbit', 'bear', 'hamster'];

/** a stable small hash of a string (the same member always gets the same kororin) */
export function hashOf(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** '#rrggbb' / '#rgb' / 'rgb(r,g,b)' → [r,g,b]; null for anything else */
export function parseColour(c: string | null | undefined): [number, number, number] | null {
  if (!c) return null;
  const t = c.trim();
  let m = /^#([0-9a-f]{6})$/i.exec(t);
  if (m) {
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  m = /^#([0-9a-f]{3})$/i.exec(t);
  if (m) return [0, 1, 2].map((i) => parseInt(m![1][i] + m![1][i], 16)) as [number, number, number];
  m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(t);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  return null;
}

/**
 * The member as the kororin knows them: their own colour when the home has it (the name tag's dot), else one from
 * the palette by their key; ears and the face's small cues chosen by the key (members can't pick these yet — the
 * production look will carry their chosen ears; until then the same member always looks the same).
 */
export function hoodMemberOf(key: string, colour?: string | null): HoodMember {
  const h = hashOf(key);
  const own = parseColour(colour);
  return {
    id: key,
    colour: own ?? HOOD_PALETTE[h % HOOD_PALETTE.length],
    ears: HOOD_EARS[(h >>> 4) % HOOD_EARS.length],
    freckles: ((h >>> 8) & 7) === 0,
    glasses: ((h >>> 11) & 15) === 0 ? 'round' : null,
    eyeSize: 0.92 + (((h >>> 15) & 7) / 7) * 0.24,
  };
}

export interface HoodPictures {
  open: string;
  blink: string;
  /** the picture's width ÷ height (the ears make it a little taller than the ball) */
  aspect: number;
}

type Shared = { design: HoodDesign; ear: EarAtlas; master: HTMLImageElement; earImg: HTMLImageElement };
let shared: Promise<Shared> | null = null;
const made = new Map<string, Promise<HoodPictures>>();

const load = (src: string) =>
  new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.decoding = 'async';
    i.onload = () => res(i);
    i.onerror = () => rej(new Error(src));
    i.src = src;
  });

function sharedArt(): Promise<Shared> {
  shared ??= (async () => {
    const [design, ear] = (await Promise.all([fetch(`${HOOD_BASE}/design.json`).then((r) => r.json()), fetch('/rig/minis2/ears.json').then((r) => r.json())])) as [HoodDesign, EarAtlas];
    const [master, earImg] = await Promise.all([load(`${HOOD_BASE}/${design.src}`), load(`/rig/minis2/${ear.src}`)]);
    return { design, ear, master, earImg };
  })();
  shared.catch(() => {
    shared = null;
  });
  return shared;
}

const blobUrl = (c: HTMLCanvasElement) => new Promise<string>((res, rej) => c.toBlob((b) => (b ? res(URL.createObjectURL(b)) : rej(new Error('toBlob'))), 'image/webp', 0.9));

/** this member's hooded kororin (open and blink), drawn once in this browser. `S`: the picture's ball height (px) */
export function hoodPictures(m: HoodMember, S = 256): Promise<HoodPictures> {
  const key = `${m.id}|${m.colour.join(',')}|${m.ears}|${S}`;
  let p = made.get(key);
  if (!p) {
    p = (async () => {
      const a = await sharedArt();
      const sheet = document.createElement('canvas');
      const tmp = document.createElement('canvas');
      const W = Math.ceil(((a.design.w * S) / a.design.h + 2) * 3);
      sheet.width = W;
      sheet.height = Math.ceil(S * 1.6);
      const sp = drawHoodBall(sheet.getContext('2d')!, 0, 0, S, m, a.design, a.master, a.ear, a.earImg, tmp);
      const cut = (st: 'open' | 'blink') => {
        const [x, y, w, h] = sp.cells[st];
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        c.getContext('2d')!.drawImage(sheet, x, y, w, h, 0, 0, w, h);
        return blobUrl(c);
      };
      const [open, blink] = await Promise.all([cut('open'), cut('blink')]);
      return { open, blink, aspect: sp.aspect };
    })();
    p.catch(() => made.delete(key));
    made.set(key, p);
  }
  return p;
}
