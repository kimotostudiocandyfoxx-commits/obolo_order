// The ONE place the Saturn art textures (Tier A, owner-approved 2026-12-30) are loaded: sky strip, seamless sand + macro layer, My Record's top, the vinyl groove, the genre labels, the mesa strata, the trees / bushes and the wood atlas.
// Shared by My Saturn, the house interior and the explore scenes (import `createSaturnTextures`, never load these files yourself). Files: apps/web/public/saturn/*.webp, made by scripts/profileart/saturn-process.py (+ saturn-tile.mjs).
//   - Textures exist at once (a 1 px placeholder), the picture swaps in when it has loaded (materials update by themselves; `loaded` resolves when all are in).
//   - Quality tiers (low / mid / high) cap the size of each map: a bigger file is drawn down to the cap once, on load (no extra files). `memMB()` estimates the GPU memory (mipmaps included); the tier caps keep it under TEX_BUDGET_MB.
import * as THREE from 'three';
import type { GenreId } from '@/lib/saturnplay/config';

export type QualityTier = 'low' | 'mid' | 'high';
export const TIER_ORDER: QualityTier[] = ['low', 'mid', 'high'];
export const SATURN_TEX = { sky: '/saturn/sky-strip.webp', sandA: '/saturn/sand-a.webp', sandB: '/saturn/sand-b.webp', record: '/saturn/record-my.webp', groove: '/saturn/vinyl-groove.webp', labels: '/saturn/labels-atlas.webp', strata: '/saturn/mesa-strata.webp', trees: '/saturn/trees-atlas.webp', wood: '/saturn/wood-atlas.webp' } as const;
export type TexKey = keyof typeof SATURN_TEX;
/** the longest side allowed per tier (px). high = sky 2560, sand 1024 + 512, record 768, atlases 768 (about 24 MB with mipmaps). */
export const TIER_CAP: Record<QualityTier, Record<TexKey, number>> = {
  high: { sky: 2400, sandA: 1024, sandB: 512, record: 768, groove: 256, labels: 512, strata: 768, trees: 768, wood: 768 },
  mid: { sky: 2048, sandA: 512, sandB: 256, record: 768, groove: 256, labels: 256, strata: 512, trees: 512, wood: 512 },
  low: { sky: 1536, sandA: 256, sandB: 256, record: 512, groove: 256, labels: 256, strata: 384, trees: 384, wood: 384 },
};
/** the GPU texture memory budget for the whole set at the top tier (design target, owner 2026-12-30: <= ~24 MB) */
export const TEX_BUDGET_MB = 24;
/** one strip repeat covers this much azimuth (rad); the sky shader's u = az / SKY_SPAN. The strip wraps seamlessly (saturn-tile.mjs --wrap, edge diff <= 6). */
export const SKY_SPAN = 3.0;
/** which of the 4 label discs (lavender rings, mint stars, pink waves, yellow dots; 2 x 2 atlas, row-major) goes with each genre */
export const LABEL_OF_GENRE: Record<GenreId, 0 | 1 | 2 | 3> = { food: 3, pet: 3, vent: 0, retire: 1, fan: 2, game: 0, murmur: 3, voiceplay: 1 };
/** a cell of a cols x rows atlas as [u0, v0, du, dv] (v up, like three's uv), inset a little so mip filtering does not bleed the neighbours */
export const cellRect = (cols: number, rows: number, i: number, inset = 0.004): [number, number, number, number] => { const cx = i % cols, cy = Math.floor(i / cols); return [cx / cols + inset, 1 - (cy + 1) / rows + inset, 1 / cols - inset * 2, 1 / rows - inset * 2]; };
/** estimated GPU bytes of an RGBA texture with mipmaps */
export const estimateMB = (w: number, h: number) => (w * h * 4 * 1.34) / (1024 * 1024);
/** the capped size of a w x h image under a cap on the longest side */
export const cappedSize = (w: number, h: number, cap: number): [number, number] => { const k = Math.min(1, cap / Math.max(w, h)); return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))]; };
/** the sizes shipped (for the budget test): [w, h] per file */
export const SHIPPED_SIZE: Record<TexKey, [number, number]> = { sky: [3072, 572], sandA: [1024, 1024], sandB: [512, 512], record: [1024, 1024], groove: [512, 512], labels: [512, 512], strata: [1152, 768], trees: [768, 640], wood: [1152, 768] };
export const tierMemMB = (t: QualityTier) => (Object.keys(SHIPPED_SIZE) as TexKey[]).reduce((s, k) => { const [w, h] = cappedSize(...SHIPPED_SIZE[k], TIER_CAP[t][k]); return s + estimateMB(w, h); }, 0);

export type SaturnTextures = { tier: QualityTier; /** step to another tier: the maps are redrawn from the decoded files at that tier's caps (smaller = less GPU memory) */ setTier(t: QualityTier): void; sky: THREE.Texture; sandA: THREE.Texture; sandB: THREE.Texture; recordMy: THREE.Texture; vinylGroove: THREE.Texture; labels: THREE.Texture; strata: THREE.Texture; trees: THREE.Texture; wood: THREE.Texture; /** resolves when every picture is in (never rejects: a file that fails keeps its placeholder) */ loaded: Promise<void>; /** estimated GPU MB of what is in memory now */ memMB(): number; dispose(): void };
const ph = (hex: string) => { const c = document.createElement('canvas'); c.width = c.height = 2; const g = c.getContext('2d')!; g.fillStyle = hex; g.fillRect(0, 0, 2, 2); return c; };
const PH: Record<TexKey, string> = { sky: '#f6d6bf', sandA: '#f6dca8', sandB: '#f3d49a', record: '#7d6a98', groove: '#8c7aa6', labels: '#00000000', strata: '#d8946c', trees: '#00000000', wood: '#d9a566' };
const WRAP: Record<TexKey, [THREE.Wrapping, THREE.Wrapping]> = { sky: [THREE.RepeatWrapping, THREE.ClampToEdgeWrapping], sandA: [THREE.RepeatWrapping, THREE.RepeatWrapping], sandB: [THREE.RepeatWrapping, THREE.RepeatWrapping], record: [THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping], groove: [THREE.MirroredRepeatWrapping, THREE.MirroredRepeatWrapping], labels: [THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping], strata: [THREE.MirroredRepeatWrapping, THREE.MirroredRepeatWrapping], trees: [THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping], wood: [THREE.RepeatWrapping, THREE.RepeatWrapping] };
const ANISO: Partial<Record<TexKey, number>> = { sandA: 8, sandB: 4, groove: 4, wood: 4, strata: 4 };

export function createSaturnTextures(tier0: QualityTier = 'mid', o: { maxAnisotropy?: number; baseUrl?: string } = {}): SaturnTextures {
  let tier = tier0; const base = o.baseUrl ?? ''; const sizes = new Map<TexKey, [number, number]>(); const imgs = new Map<TexKey, HTMLImageElement>(); let dead = false;
  const mkTex = (k: TexKey) => { const t = new THREE.Texture(ph(PH[k])); t.colorSpace = THREE.SRGBColorSpace; [t.wrapS, t.wrapT] = WRAP[k]; t.anisotropy = Math.min(o.maxAnisotropy ?? 8, ANISO[k] ?? 1); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; sizes.set(k, [2, 2]); return t; };
  const T = { sky: mkTex('sky'), sandA: mkTex('sandA'), sandB: mkTex('sandB'), recordMy: mkTex('record'), vinylGroove: mkTex('groove'), labels: mkTex('labels'), strata: mkTex('strata'), trees: mkTex('trees'), wood: mkTex('wood') };
  const target: Record<TexKey, THREE.Texture> = { sky: T.sky, sandA: T.sandA, sandB: T.sandB, record: T.recordMy, groove: T.vinylGroove, labels: T.labels, strata: T.strata, trees: T.trees, wood: T.wood };
  const apply = (k: TexKey, img: HTMLImageElement) => { const [w, h] = cappedSize(img.naturalWidth, img.naturalHeight, TIER_CAP[tier][k]); let src: CanvasImageSource = img; if (w < img.naturalWidth) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, w, h); src = c; } const t = target[k]; t.dispose(); /* free the GPU copy first: the 2 px placeholder (or the bigger tier) was allocated as immutable storage */ t.image = src as HTMLImageElement; sizes.set(k, [w, h]); t.needsUpdate = true; };
  const load = (k: TexKey) => new Promise<void>((res) => { const img = new Image(); img.decoding = 'async'; img.onload = () => { if (dead) return res(); imgs.set(k, img); apply(k, img); res(); }; img.onerror = () => res(); img.src = base + SATURN_TEX[k]; });
  const loaded = Promise.all((Object.keys(SATURN_TEX) as TexKey[]).map(load)).then(() => undefined);
  return { get tier() { return tier; }, setTier(t) { if (t === tier) return; tier = t; for (const [k, img] of imgs) apply(k, img); }, ...T, loaded, memMB: () => [...sizes.values()].reduce((s, [w, h]) => s + estimateMB(w, h), 0), dispose() { dead = true; for (const t of Object.values(T)) t.dispose(); } };
}
/** the tier to start with: ?tier=low|mid|high, else the stored choice (localStorage saturn.tier), else a guess from the device (memory, cores, screen) */
export function pickTier(search = typeof window === 'undefined' ? '' : window.location.search): QualityTier {
  const q = new URLSearchParams(search).get('tier'); if (q === 'low' || q === 'mid' || q === 'high') return q;
  try { const s = window.localStorage.getItem('saturn.tier'); if (s === 'low' || s === 'mid' || s === 'high') return s; } catch { /* private mode */ }
  const nav = (typeof navigator === 'undefined' ? {} : navigator) as { deviceMemory?: number; hardwareConcurrency?: number }; const mem = nav.deviceMemory ?? 4, cores = nav.hardwareConcurrency ?? 4;
  return mem <= 2 || cores <= 4 ? 'low' : mem >= 8 && cores >= 8 ? 'high' : 'mid';
}
export const rememberTier = (t: QualityTier) => { try { window.localStorage.setItem('saturn.tier', t); } catch { /* private mode */ } };
