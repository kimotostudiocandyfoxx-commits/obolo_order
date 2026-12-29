import { worksStore, type WorkFailCode, type WorksStore } from '@/lib/works/store';

/**
 * Bati's chat: a picture she made goes into the member's Bluena ('made' row) as a PRIVATE work (BATI-TALK-MAKE.md, CONSISTENCY-PLAN F6).
 * Cost 0: the generator is a FAKE for now (a seeded picture drawn on the device); the real one (the making engine: quote -> charge -> complete) plugs in at `ImageGenerator`.
 * The save is the same two calls every made work uses: the file (`uploadFile`: register -> put -> complete) then `create` (kind 'art', not posted: flying it is a separate action).
 * A retry with the same `key` returns the same work, so a flaky line never makes two copies. Bluena starts EMPTY for everybody (owner D5): this is the only way an item gets in here.
 */
export type MadeImage = { bytes: Uint8Array; mime: 'image/jpeg' | 'image/webp' };
export type ImageGenerator = (o: { prompt: string; seed: number }) => Promise<MadeImage>;

/** the words in the chat once it is saved (minimal, no 'AI') */
export const MADE_NOTE = 'ブルーナに入れました';
export const MADE_FAIL_NOTE = 'ブルーナに いれられなかった';

const hash = (s: string): number => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
export const seedOf = (s: string): number => hash(s);

/** the lab's stand-in generator: a soft two-colour sky with a few stars, drawn on a canvas (512 px, JPEG). Deterministic per seed. Not for node (tests pass their own generator). */
export const fakeImageGenerator: ImageGenerator = async ({ seed }) => {
  if (typeof document === 'undefined') throw new Error('no canvas');
  const N = 512;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d');
  if (!g) throw new Error('no canvas');
  let s = seed || 1;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const hue = Math.floor(rnd() * 360);
  const grad = g.createLinearGradient(0, 0, 0, N);
  grad.addColorStop(0, `hsl(${hue} 55% 22%)`);
  grad.addColorStop(1, `hsl(${(hue + 40) % 360} 60% 62%)`);
  g.fillStyle = grad; g.fillRect(0, 0, N, N);
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,248,220,${0.3 + rnd() * 0.6})`; g.beginPath(); g.arc(rnd() * N, rnd() * N * 0.7, 1 + rnd() * 2.6, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = `hsl(${(hue + 200) % 360} 40% 14%)`;
  g.beginPath(); g.arc(N * (0.3 + rnd() * 0.4), N * 1.05, N * (0.35 + rnd() * 0.15), 0, Math.PI * 2); g.fill();
  const blob: Blob | null = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.82));
  if (!blob) throw new Error('no image');
  return { bytes: new Uint8Array(await blob.arrayBuffer()), mime: 'image/jpeg' };
};

export type SaveMade = { ok: true; workId: string; created: boolean } | { ok: false; code: WorkFailCode | 'GENERATE' };

/** make (fake) + save one picture as the member's own private work. Never throws. */
export async function saveMadeImage(o: { title: string; prompt?: string; key: string; store?: WorksStore; generate?: ImageGenerator }): Promise<SaveMade> {
  const store = o.store ?? worksStore();
  let img: MadeImage;
  try { img = await (o.generate ?? fakeImageGenerator)({ prompt: o.prompt ?? o.title, seed: seedOf(o.key) }); } catch { return { ok: false, code: 'GENERATE' }; }
  const up = await store.uploadFile({ bytes: img.bytes, mime: img.mime, kind: 'image' });
  if (!up.ok) return { ok: false, code: up.error.code };
  const made = await store.create({ kind: 'art', title: o.title, mediaId: up.value.mediaId }, o.key.length >= 8 ? o.key : `${o.key}-made`);
  return made.ok ? { ok: true, workId: made.value.work.id, created: made.value.created } : { ok: false, code: made.error.code };
}
