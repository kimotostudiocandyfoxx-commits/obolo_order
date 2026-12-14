import { z } from 'zod';
import { isCosmosAfter } from './chapters';

/**
 * Client 2026-12-13 (persona v7 in the app): the member's persona made from their own face on our painted bodies — the
 * first set of the Moon's Day 2 profile step. 16 painted bodies (8 + 8: the "hairless in the hood" repaints of the
 * concept types), shown as ONE set of 8 picked by a non-gendered toggle (かっこいい系 / きれい系; the first one from the
 * photo's look, switchable at any time). Per member: a painted head set (GPT, from the photo, never stored), then per body a
 * swap of the head crop (Seedream pro, 4 references), pasted back on the untouched body, the skin matched, the paint
 * matched, a QA gate (likeness, hair, skin, pose) with up to 2 silent re-rolls. The member picks one, an outfit accent
 * (8 swatches + おまかせ, recoloured in code: the image colour / aura stays separate) and optionally a face item (the world
 * masks, sunglasses, a cloth mask: previewed as a cheap overlay, painted into the head on 決定, kept for good). On 決定 the
 * flying pose is made too. Switching later between the personas already made is free (composites only).
 * Behind its switch: on in 〔コスモス後〕, for a tester's own 〔新しいペルソナ〕 (`sys.persona7`), or PERSONA7=on; off for
 * everyone else (the old look flow stays).
 */

export const P7_KEY = 'look.p7';
/** a tester's own switch, '1' = on */
export const P7_SWITCH_KEY = 'sys.persona7';

export type P7Set = 'cool' | 'pretty';
export const P7_SETS: readonly { id: P7Set; ja: string }[] = [
  { id: 'cool', ja: 'かっこいい系' },
  { id: 'pretty', ja: 'きれい系' },
];
export type P7BodyId = string;
export type P7Body = { id: P7BodyId; set: P7Set | 'start'; ja: string };
/** the initial 16 (concept types 1–21: the pretty set 1, 3, 5, 7, 9, 11, 13, 16, all hood up; the cool set 4, 8, 15, 17–21) */
export const P7_BODIES: readonly P7Body[] = [
  { id: 'c01-f', set: 'pretty', ja: '星屑テックシェル' },
  { id: 'c03-f', set: 'pretty', ja: '夜桜の羽織' },
  { id: 'c05-f', set: 'pretty', ja: '白金の結社長' },
  { id: 'c07-f', set: 'pretty', ja: '祈りのヴェール' },
  { id: 'c09-f', set: 'pretty', ja: '流星スカーフ' },
  { id: 'c11-f', set: 'pretty', ja: '浮遊する紋章' },
  { id: 'c13-f', set: 'pretty', ja: '仮面舞踏会' },
  { id: 'c16-f', set: 'pretty', ja: 'ゴシック・ケープ' },
  { id: 'c04-m', set: 'cool', ja: '呪紋ストリート' },
  { id: 'c08-m', set: 'cool', ja: 'ルーンの外套' },
  { id: 'c15-m', set: 'cool', ja: '電脳の修行僧' },
  { id: 'c17-m', set: 'cool', ja: '黒曜の祭服パーカー' },
  { id: 'c18-m', set: 'cool', ja: '夜行テックポンチョ' },
  { id: 'c19-m', set: 'cool', ja: '影の巡礼者' },
  { id: 'c20-m', set: 'cool', ja: '深淵のスタジャン' },
  { id: 'c21-m', set: 'cool', ja: '月蝕の修道服' },
];
/**
 * Client 2026-12-14 (the start look): on Moon Day 2 everyone first wears the SAME hood as KIMORIN — one shared painted
 * body, the member's face painted into it once, the hood colour picked (recoloured in code) and, if wanted, a mask or
 * sunglasses (painted once per pose on the body itself and laid over: no painting per member). The 16 types above stay in
 * the code behind their unlock (`p7TypesOn`: later a story milestone or 着がえる with mana; for now a tester's own switch).
 */
export const P7_START_BODY: P7Body = { id: 'kh', set: 'start', ja: 'キモリンのフード' };
export const isP7Start = (id: string | null | undefined): boolean => id === P7_START_BODY.id;
export const p7Body = (id: string | null | undefined): P7Body | undefined => (isP7Start(id) ? P7_START_BODY : P7_BODIES.find((b) => b.id === id));
export const p7BodiesOf = (set: P7Set): readonly P7Body[] => P7_BODIES.filter((b) => b.set === set);
export const isP7Set = (s: unknown): s is P7Set => s === 'cool' || s === 'pretty';
/** the first set from the photo's look (never asked, never shown as a gender): a masculine look → かっこいい系, else きれい系 */
export const p7DefaultSet = (presentation: 'masc' | 'fem' | 'neutral' | null | undefined): P7Set => (presentation === 'masc' ? 'cool' : 'pretty');
/** the web picture of a body's choice backdrop (made once from the body's own painted place) */
export const p7BackdropOf = (body: string): string => `/look/p7/backdrop/${body}.webp`;
/** the web overlay data of a body (accent mask, face points) for the live previews */
export const p7PreviewOf = (body: string): { accent: string; meta: string } => ({ accent: `/look/p7/accent/${body}.png`, meta: `/look/p7/meta/${body}.json` });

/** the 16 types' unlock: a tester's own 〔8タイプ〕 for now (`sys.p7types` = '1') */
export const P7_TYPES_KEY = 'sys.p7types';
export const p7TypesOn = (story: Record<string, string> | null | undefined): boolean => story?.[P7_TYPES_KEY] === '1';

// ---------- the outfit accent (recoloured in code) ----------

export type P7AccentId = 'auto' | 'teal' | 'crimson' | 'amber' | 'emerald' | 'cobalt' | 'violet' | 'rose' | 'silver';
/** hex: the swatch (and the colour the accent parts take, their own shading kept) */
export type P7Accent = { id: P7AccentId; ja: string; hex: string };
export const P7_ACCENTS: readonly P7Accent[] = [
  { id: 'auto', ja: 'おまかせ', hex: '#c9a75a' },
  { id: 'teal', ja: 'ティール', hex: '#1f9e9a' },
  { id: 'crimson', ja: 'クリムゾン', hex: '#b3203a' },
  { id: 'amber', ja: 'アンバー', hex: '#d98e1f' },
  { id: 'emerald', ja: 'エメラルド', hex: '#1f9a5a' },
  { id: 'cobalt', ja: 'コバルト', hex: '#2f55c8' },
  { id: 'violet', ja: 'バイオレット', hex: '#7b3fc4' },
  { id: 'rose', ja: 'ローズ', hex: '#d9578f' },
  { id: 'silver', ja: 'シルバー', hex: '#b8bcc6' },
];
export const p7Accent = (id: string | null | undefined): P7Accent => P7_ACCENTS.find((a) => a.id === id) ?? P7_ACCENTS[0];
/** the colour picked just before at the water bowl (the gacha's palette) → the start look's first hood colour (changeable) */
const FROM_GACHA: Record<string, P7AccentId> = { red: 'crimson', orange: 'amber', yellow: 'amber', green: 'emerald', sky: 'teal', blue: 'cobalt', purple: 'violet', pink: 'rose', white: 'silver' };
export const p7AccentOfColour = (colour: string | null | undefined): P7AccentId => (colour && FROM_GACHA[colour]) || 'auto';

/** sRGB (0–255) → CIE Lab (D65), the same numbers on the server and in the browser */
export function rgbToLab(r: number, g: number, b: number): [number, number, number] {
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const R = lin(r);
  const G = lin(g);
  const B = lin(b);
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  const z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
export function labToRgb(L: number, a: number, b: number): [number, number, number] {
  const fy = (L + 16) / 116;
  const fx = fy + a / 500;
  const fz = fy - b / 200;
  const inv = (t: number) => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787);
  const x = inv(fx) * 0.95047;
  const y = inv(fy);
  const z = inv(fz) * 1.08883;
  const R = x * 3.2406 + y * -1.5372 + z * -0.4986;
  const G = x * -0.9689 + y * 1.8758 + z * 0.0415;
  const B = x * 0.0557 + y * -0.204 + z * 1.057;
  const g = (c: number) => {
    const v = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
    return Math.max(0, Math.min(255, Math.round(v * 255)));
  };
  return [g(R), g(G), g(B)];
}

/**
 * The accent recolour on RGBA pixels (in place): where `mask` (one byte per pixel, 0–255 weight) is set, the pixel takes
 * the accent's hue and saturation and keeps its own luminosity (the W3C 'color' blend: the painted shading stays);
 * おまかせ leaves the picture as painted. The browser previews the very same blend live (CSS mix-blend-mode: color,
 * the accent mask as its mask-image), so the preview and the final picture match.
 */
export function p7Recolour(px: Uint8Array | Uint8ClampedArray, mask: Uint8Array | Uint8ClampedArray, accent: P7Accent): void {
  if (accent.id === 'auto') return;
  const hex = accent.hex.replace('#', '');
  const cs = [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
  const lum = (r: number, g: number, b: number) => 0.3 * r + 0.59 * g + 0.11 * b;
  const ls = lum(cs[0], cs[1], cs[2]);
  for (let i = 0, n = mask.length; i < n; i++) {
    const w = mask[i];
    if (!w) continue;
    const o = i * 4;
    // SetLum(Cs, Lum(Cb)) with ClipColor
    const d = lum(px[o], px[o + 1], px[o + 2]) - ls;
    let r = cs[0] + d;
    let g = cs[1] + d;
    let b = cs[2] + d;
    const l = lum(r, g, b);
    const mn = Math.min(r, g, b);
    const mx = Math.max(r, g, b);
    if (mn < 0) {
      r = l + ((r - l) * l) / (l - mn);
      g = l + ((g - l) * l) / (l - mn);
      b = l + ((b - l) * l) / (l - mn);
    }
    if (mx > 255) {
      r = l + ((r - l) * (255 - l)) / (mx - l);
      g = l + ((g - l) * (255 - l)) / (mx - l);
      b = l + ((b - l) * (255 - l)) / (mx - l);
    }
    const k = w / 255;
    px[o] = Math.max(0, Math.min(255, Math.round(px[o] * (1 - k) + r * k)));
    px[o + 1] = Math.max(0, Math.min(255, Math.round(px[o + 1] * (1 - k) + g * k)));
    px[o + 2] = Math.max(0, Math.min(255, Math.round(px[o + 2] * (1 - k) + b * k)));
  }
}

// ---------- the face items (painted into the head on 決定; a cheap overlay while choosing) ----------

export type P7FaceKind = 'mask' | 'shades' | 'cloth';
/** what the overlay preview draws over the face: the eyes band, the upper face, the lower face or all of it */
export type P7FaceRegion = 'eyes' | 'upper' | 'lower' | 'full';
export type P7Face = { id: string; kind: P7FaceKind; ja: string; from: string; region: P7FaceRegion; colours: [string, string]; item: string };
/** the world catalogue (12: two from Japan) + the sunglasses + the cloth mask + both together (concepts8: mask9 / mask8) */
export const P7_FACES: readonly P7Face[] = [
  { id: 'kitsune', kind: 'mask', ja: '狐の半面', from: '日本', region: 'upper', colours: ['#f4efe6', '#c8312b'], item: 'a white lacquered fox (kitsune) half-mask covering the forehead, eyes and nose down to the upper lip, with BOLD, clearly visible vermilion red and gold painted markings: red flame-shaped strokes over the brows and around the eyes, red-tipped pointed ears, gold lines along the snout; narrow eye slits; the mouth and chin stay visible. The red and gold must be strong and saturated, not faint.' },
  { id: 'oni', kind: 'mask', ja: '鬼の面', from: '日本', region: 'full', colours: ['#a51f1f', '#d9a63a'], item: 'a festival oni mask in deep red lacquer with two small horns, golden eyes, carved brows and small tusks, playful-fierce, covering the whole face.' },
  { id: 'venice', kind: 'mask', ja: 'ヴェネツィアの仮面', from: 'イタリア', region: 'eyes', colours: ['#d8b25a', '#f2ead8'], item: 'a Venetian carnival colombina half-mask in gold and ivory with painted swirls, small pearls and a short spray of dark feathers at one side, covering the eyes and upper cheeks; nose tip, mouth and chin stay visible.' },
  { id: 'greek', kind: 'mask', ja: 'ギリシャ劇の仮面', from: 'ギリシャ', region: 'full', colours: ['#ece6da', '#caa55a'], item: 'an ancient Greek theatre mask inspired by the comedy mask, in pale marble-white with soft gold trim, wide almond eye holes and an open smiling mouth shape, covering the whole face, elegant and stylised.' },
  { id: 'opera', kind: 'mask', ja: '京劇の面', from: '中国', region: 'full', colours: ['#c4232b', '#111111'], item: 'a mask painted in the style of Peking opera face painting: bold red, black and white symmetrical patterns with curved brows and gold accents, a thin lacquered mask covering the whole face.' },
  { id: 'hahoe', kind: 'mask', ja: '韓国の仮面劇の面', from: '韓国', region: 'full', colours: ['#b98a55', '#6b4a2b'], item: 'a wooden Korean mask dance (talchum) inspired festival mask, warm natural wood tone, gently smiling crescent eyes and a kind carved smile, a separate hinged chin, covering the whole face; an original design inspired by the style, not a replica.' },
  { id: 'lucha', kind: 'mask', ja: 'ルチャ・リブレのマスク', from: 'メキシコ', region: 'upper', colours: ['#1f3fa8', '#e2b53c'], item: 'a Mexican lucha libre wrestling mask in deep blue fabric with bold gold and white flame patterns around the eyes, eye and mouth openings with gold trim, fitting the head; mouth and chin visible through the opening.' },
  { id: 'topeng', kind: 'mask', ja: 'トペン（舞踊の面）', from: 'インドネシア', region: 'upper', colours: ['#d4a647', '#7a3b1e'], item: 'a Balinese topeng dance inspired mask, carved wood painted warm gold with refined features, arched brows, a serene expression and fine painted details, covering the upper face to the upper lip; an original design inspired by the dance theatre.' },
  { id: 'kente', kind: 'mask', ja: '模様の木彫り仮面', from: '西アフリカ風', region: 'full', colours: ['#d8a21f', '#2f7a3a'], item: 'a contemporary carved wooden art mask decorated with bold geometric patterns inspired by West African kente textile (gold, green, red and black stripes and blocks), a modern decorative design, not a ritual object, covering the whole face with eye slits.' },
  { id: 'fasnacht', kind: 'mask', ja: 'ファスナハトの仮面', from: 'スイス', region: 'full', colours: ['#f1c9a8', '#d6455a'], item: 'a Swiss Basel Fasnacht carnival larve mask, a playful oversized papier-mache face with rosy painted cheeks, a long nose and a mischievous grin, painted in bright colours, covering the whole face.' },
  { id: 'visor', kind: 'mask', ja: 'サイバーバイザー', from: 'モダン', region: 'full', colours: ['#15181f', '#33e0ff'], item: 'a sleek cyber visor-mask, a single curved dark glass band across the eyes with a thin glowing cyan line, joined to a smooth matte black lower-face plate; the whole face is hidden, high-tech and clean.' },
  { id: 'veil', kind: 'mask', ja: '口元のベール', from: 'モダン', region: 'lower', colours: ['#3b2a5c', '#d8b25a'], item: 'a sheer dark violet mouth veil of fine silk hanging from just below the eyes, covering the nose, mouth and chin, with tiny gold beads on its lower edge; the eyes stay visible.' },
  { id: 'shades', kind: 'shades', ja: 'グラサン', from: '', region: 'eyes', colours: ['#121218', '#8a6ad8'], item: 'bold dark wrap-around sunglasses, a single curved smoky lens with a cool violet-gold reflection, wide enough to hide the eyes and brows completely, thin metal arms going back under the hair or hood.' },
  { id: 'cloth', kind: 'cloth', ja: '布マスク', from: '', region: 'lower', colours: ['#17171b', '#9aa0ad'], item: 'a sleek matte black techwear cloth face mask covering the nose, mouth and chin, softly folded fabric with a small faint silver rune stitched on one side; the eyes stay visible.' },
  { id: 'shades-cloth', kind: 'cloth', ja: 'グラサン＋布マスク', from: '', region: 'full', colours: ['#121218', '#17171b'], item: 'bold dark wrap-around sunglasses with a single curved smoky lens hiding the eyes and brows, AND a sleek matte black cloth face mask covering the nose, mouth and chin, so the face is hidden but the head shape, hair and skin tone stay; a mysterious secret-society look.' },
];
export const p7Face = (id: string | null | undefined): P7Face | undefined => (id ? P7_FACES.find((f) => f.id === id) : undefined);
/** the start look's face items: painted once on the shared body and laid over (the see-through veil would show the body's own face, so it is left out) */
export const P7_START_FACES: readonly P7Face[] = P7_FACES.filter((f) => f.id !== 'veil');
/** the web picture of a face item painted on a body (the live preview is the very layer the server lays over) */
export const p7FaceLayerOf = (body: string, face: string): string => `/look/p7/face/${body}/${face}.webp`;

// ---------- the member's record (users.onboarding_json `look.p7`) ----------

export type P7Angle = 'f' | 'r' | 'l';
export type P7Record = {
  /** the photo the heads were painted from (a short hash; the photo itself is never stored) */
  photo: string;
  set: P7Set;
  /** the painted head set (per angle) and its likeness line */
  heads: Partial<Record<P7Angle, string>>;
  lines?: Partial<Record<P7Angle, number>>;
  /** the personas made (unlocked): body → the standing composite (no accent, no face item) */
  made: Record<P7BodyId, string>;
  /** their media ids (the choice screen's cards) */
  ids?: Record<P7BodyId, string>;
  /** flying composites made so far (body → picture) */
  fly?: Record<P7BodyId, string>;
  /** face items painted in so far: `${body}.${pose}.${face}` → picture (kept for good) */
  faces?: Record<string, string>;
  /** the persona worn now */
  wear?: { body: P7BodyId; accent: P7AccentId; face: string | null; stand: string; fly: string | null };
};
export function p7RecordOf(json: Record<string, unknown> | null | undefined): P7Record | null {
  const raw = json?.[P7_KEY];
  let r: unknown = raw;
  if (typeof raw === 'string') {
    try {
      r = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  const o = r as Partial<P7Record> | null;
  if (!o || typeof o.photo !== 'string' || !isP7Set(o.set) || typeof o.made !== 'object' || !o.made) return null;
  return { photo: o.photo, set: o.set, heads: o.heads ?? {}, lines: o.lines ?? {}, made: o.made, ids: o.ids ?? {}, fly: o.fly ?? {}, faces: o.faces ?? {}, ...(o.wear ? { wear: o.wear } : {}) };
}
export const p7FaceKey = (body: string, pose: 'stand' | 'fly', face: string) => `${body}.${pose}.${face}`;

/**
 * client 2026-12-14: the start look's back view (rides, the over-the-shoulder shots, the walk to the rocket) — the hood
 * body painted once from behind (no face: nobody's own), recoloured per hood colour exactly like the front (p7Recolour on
 * its own hood mask) and served as a web picture: ¥0 per member, derived, so every start-look member has it at once.
 * A square cut-out like every back view (1024, the figure about 94% of its height, centred).
 */
export const p7StartBackOf = (accent: string | null | undefined): string => `/look/p7/back/${P7_START_BODY.id}/${p7Accent(accent).id}.webp`;
/** the back view of the look worn now when it is the start look (its wear record's standing picture is the look), else null */
export function p7StartBack(json: Record<string, unknown> | null | undefined, avatarUrl: string | null | undefined): string | null {
  if (!avatarUrl) return null;
  const w = p7RecordOf(json)?.wear;
  return w && isP7Start(w.body) && w.stand === avatarUrl ? p7StartBackOf(w.accent) : null;
}

/** the switch: PERSONA7=on for everyone, 〔コスモス後〕, or a tester's own 〔新しいペルソナ〕 */
export function persona7On(u: { tester?: boolean | null; story?: Record<string, string> | null } | null | undefined, switchOn: string | undefined): boolean {
  if ((switchOn ?? '').trim().toLowerCase() === 'on') return true;
  if (!u) return false;
  if (isCosmosAfter(u.story ?? null)) return true;
  return !!u.tester && u.story?.[P7_SWITCH_KEY] === '1';
}

/** the gacha's streamed candidate of a p7 pull carries its body; the choice screen's card */
export type P7Candidate = { id: string; url: string; body: P7BodyId };

/**
 * 決定 (and a later free switch): the persona by its card (`id`) or its body, the accent, the face item; `photo` (the
 * same photo, still on the screen, never stored) lets the flying pose be checked against it
 */
export const P7WearBody = z.object({
  id: z.string().max(80).optional(),
  body: z.string().max(40).optional(),
  accent: z.enum(['auto', 'teal', 'crimson', 'amber', 'emerald', 'cobalt', 'violet', 'rose', 'silver']),
  face: z.string().max(40).nullable().optional(),
  photo: z.object({ mime: z.enum(['image/jpeg', 'image/png', 'image/webp']), data: z.string().min(100).max(2_000_000) }).optional(),
});
export type P7WearBody = z.infer<typeof P7WearBody>;
export type P7Pic = { id: string; url: string; aspect: number; palm: [number, number] };
export type P7WearResult = { stand: P7Pic; fly: P7Pic | null };
