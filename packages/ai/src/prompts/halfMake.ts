import type { HalfAngle, HalfBookBubble } from '@obolo/shared';

/**
 * 半月編 H2 (story P06, M-R494): the 中級 art / movie cut / book prompts. GPT-Image-2.5 Sunburst (medium) paints the art
 * and the chosen cuts with the member's space look (reference 1) and, when there is one, their {bati2} (reference 2);
 * the added manga pages are the cheap model's (FLUX.2 klein). Words are never painted: the app lays the balloons on.
 */
export const HALF_ANGLE_EN: Record<HalfAngle, string> = {
  low: 'low-angle shot from near the ground looking up at them, they look strong and heroic against the sky',
  aerial: 'aerial shot from high above, a wide bird’s-eye view that shows how vast the place is, the two small in it',
  wide: 'wide establishing shot from far away, the two small figures inside a big beautiful landscape',
  close: 'close-up shot, faces and expressions fill the frame, shallow depth of field',
};

const NO_TEXT = 'No text, no letters, no logos, no watermark, no speech balloons.';

/** HALF-S003: the place the member wants to go with {bati2}, from the chosen angle */
export function halfArtPrompt(place: string, angle: HalfAngle, withBati2: boolean): string {
  const who = withBati2
    ? 'the person from reference image 1 (keep their face, hair, outfit and colours exactly) together with their companion creature from reference image 2 (keep its design exactly)'
    : 'the person from reference image 1 (keep their face, hair, outfit and colours exactly) with a small loyal animal companion';
  return [
    `A finished illustration of ${who}, side by side, at this place: ${place.slice(0, 120)}.`,
    `Camera: ${HALF_ANGLE_EN[angle]}.`,
    'Rich cinematic light, painterly anime illustration, vivid but gentle colours, a feeling of a promise to go there one day.',
    NO_TEXT,
  ].join(' ');
}

/** HALF-S005: one cut of the member's MV painted again at the 中級 quality from its own words and the chosen angle */
export function halfCutPrompt(sceneWords: string, angle: HalfAngle, hero: string): string {
  return [
    `A music-video still: ${sceneWords.slice(0, 400) || hero}.`,
    `The main character is the person from reference image 1 (${hero.slice(0, 160)}) — keep their look exactly.`,
    `Camera: ${HALF_ANGLE_EN[angle]}.`,
    'Cinematic, dramatic light, the climax of the song, painterly anime illustration.',
    NO_TEXT,
  ].join(' ');
}

/** HALF-S007: one added manga page (klein): panels with art only — the app writes the balloons and the effect words */
export function halfMangaPagePrompt(scene: string): string {
  return [
    `A Japanese manga page in black and white with screentone and a few dynamic panels (3 to 4 panels): ${scene.slice(0, 400)}.`,
    'Speed lines and focus lines where it is exciting, clean ink, expressive faces.',
    'Leave the panels free of any writing.',
    NO_TEXT,
  ].join(' ');
}

/** HALF-S007's added story: the LLM writes 2–4 manga pages as JSON (the scene to draw, the balloons, one effect word) */
export function halfMangaSystem(side: 'before' | 'after', pages: number): string {
  return [
    'You write a very short manga for a picture book made from a music video. Japanese, simple words for teens (15–20).',
    side === 'before' ? 'The pages come BEFORE the music video: what happened just before it.' : 'The pages come AFTER the music video: what happened next.',
    `Write exactly ${pages} pages. Each page: "scene" (English, what to draw, the main character and their companion creature, no names of real people),`,
    '"caption" (Japanese narration, at most 30 characters, may be empty), "bubbles" (1–3 speech balloons: {"who":"me"|"bati2"|"other","text": Japanese, at most 24 characters}),',
    'and "sfx" (one Japanese sound-effect word like ドン or キラッ, may be empty).',
    'Keep it kind and safe: no violence, no romance, no brands, no real people. Answer only JSON: {"pages":[...]}.',
  ].join('\n');
}

export type HalfMangaPlan = { scene: string; caption: string; bubbles: HalfBookBubble[]; sfx: string };

/** the LLM's answer read safely (a broken answer → null, the caller falls back) */
export function readHalfManga(raw: string, max: number): HalfMangaPlan[] | null {
  try {
    const m = /\{[\s\S]*\}/.exec(raw);
    const j = JSON.parse(m ? m[0] : raw) as { pages?: unknown };
    if (!Array.isArray(j.pages)) return null;
    const out: HalfMangaPlan[] = [];
    for (const p of j.pages.slice(0, max)) {
      if (!p || typeof p !== 'object') continue;
      const o = p as Record<string, unknown>;
      const scene = typeof o.scene === 'string' ? o.scene.slice(0, 400) : '';
      if (!scene) continue;
      const bubbles = (Array.isArray(o.bubbles) ? o.bubbles : [])
        .map((b) => (b && typeof b === 'object' ? (b as Record<string, unknown>) : {}))
        .filter((b) => typeof b.text === 'string' && b.text.trim())
        .slice(0, 3)
        .map((b) => ({ who: b.who === 'me' || b.who === 'bati2' ? b.who : 'other', text: String(b.text).trim().slice(0, 24) }) as HalfBookBubble);
      out.push({ scene, caption: typeof o.caption === 'string' ? o.caption.trim().slice(0, 30) : '', bubbles, sfx: typeof o.sfx === 'string' ? o.sfx.trim().slice(0, 6) : '' });
    }
    return out.length ? out : null;
  } catch {
    return null;
  }
}

/** when the LLM fails: plain pages from the member's own words (still a story, never an error) */
export function halfMangaFallback(side: 'before' | 'after', said: string, pages: number): HalfMangaPlan[] {
  const start = side === 'before' ? 'just before the music video, ' : 'right after the music video, ';
  const lines = side === 'before' ? ['……はじまりは、ここから。', 'いくよ！', 'ドキドキする。'] : ['……そのあと。', 'まだ、終わらない！', 'つづく。'];
  return Array.from({ length: pages }, (_, i) => ({
    scene: `${start}the main character and their companion creature, scene ${i + 1} of the story: ${said.slice(0, 200)}`,
    caption: i === 0 ? said.slice(0, 30) : '',
    bubbles: [{ who: i % 2 ? 'bati2' : 'me', text: lines[i % lines.length] } as HalfBookBubble],
    sfx: i === pages - 1 ? 'キラッ' : '',
  }));
}
