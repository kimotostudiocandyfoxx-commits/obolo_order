import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { BATI2_FORM_VOICE_LEAN, BATI2_FORMS, type Bati2Season, type Bati2VoiceStyle } from '@obolo/shared';

/**
 * H1 (半月編 HALF-S001, M-R493 / M-R499): {bati2} — the winter / summer egg × the member's favourite animal, four forms
 * to pick from, painted in the approved references' style (story design/story/out/half-bati2-*: winter wolf, winter
 * penguin, summer cat, summer dragon — passed to the painter as the style sheet of the egg's season). 3〜4 heads tall,
 * a little grander than {bati} (a two-head food mascot), the big eyes and the cuteness kept.
 */

const sheets: Partial<Record<Bati2Season, Promise<{ data: Buffer; mime: string }>>> = {};
/** the season's two approved references side by side (apps/api/assets/bati2-style-<season>.jpg) */
export const bati2Style = (season: Bati2Season) =>
  (sheets[season] ??= readFile(resolve(__dirname, `../../assets/bati2-style-${season}.jpg`)).then((data) => ({ data, mime: 'image/jpeg' })));

/** what makes each of the four forms differ (the same animal and season; the gacha's spread) */
export interface Bati2Plan {
  id: string;
  /** the form's short name on its card (Japanese, ≤ 10 chars) */
  name: string;
  /** the English direction for the painter */
  look: string;
}

const SEASON: Record<Bati2Season, { mood: string; motifs: string[]; names: string[] }> = {
  winter: {
    mood: 'calm and a little cool, gentle eyes, a quiet confident smile',
    motifs: [
      'a soft knitted scarf in icy blue, tiny snowflake marks in its fur',
      'frost-crystal tips on its ears or crest, a small glowing lantern held in one paw',
      'a short winter cape with a snowflake clasp, a faint aurora shimmer in its fur',
      'clear ice-crystal accents like a crown of frost, its coat white and silver-blue',
    ],
    names: ['こなゆき', 'ひょうか', 'オーロラ', 'ふゆのよる'],
  },
  summer: {
    mood: 'bright and hot-blooded, a big open grin, one paw raised with energy',
    motifs: [
      'a light cream cape fluttering, a small sun mark on its forehead',
      'warm sunset-orange accents, little sparkles of light around it',
      'a flame-like tuft or crest, golden summer patterns on its body',
      'a festival-style sash in gold and red, sunflower-yellow highlights',
    ],
    names: ['ひだまり', 'なつぞら', 'ほむら', 'まつり'],
  },
};

/** the four forms of the egg (fixed order: the same egg and animal always shows the same four kinds) */
export function bati2Plans(season: Bati2Season): Bati2Plan[] {
  const s = SEASON[season];
  return Array.from({ length: BATI2_FORMS }, (_, i) => ({ id: `${season}-${i + 1}`, name: s.names[i], look: s.motifs[i] }));
}

/**
 * The painter's prompt: the animal in the style sheet's look (the references are the style only — never their animal),
 * full body, centred, on a flat key colour that the cut-out removes.
 */
export function bati2Prompt(animal: string, season: Bati2Season, plan: Bati2Plan, keyWords: string): string {
  const s = SEASON[season];
  return [
    `A cute anime-style mascot character: a ${animal} (the animal named "${animal}"), as the companion born from a ${season} egg.`,
    'Match the art style, line work, shading and proportions of the reference sheet exactly: a chibi-like body about 3 to 4 heads tall, big sparkling eyes with highlights, soft pink cheeks, clean bold outlines, rich but soft colours.',
    'Use the reference ONLY for style and proportions — draw the animal named above, not the animals in the reference.',
    `Personality: ${s.mood}.`,
    `This variation: ${plan.look}.`,
    'Full body, standing, facing the viewer, centred, the whole character inside the frame with some margin, no text, no logo, no frame, no ground shadow beyond a faint soft one.',
    `Background: a completely flat ${keyWords}, nothing else, and that colour appears nowhere on the character.`,
  ].join(' ');
}

/** a name for the card when the member says an animal we cannot read (never empty) */
export function bati2CardName(animal: string, plan: Bati2Plan): string {
  return `${plan.name}の${animal}`.slice(0, 16);
}

/**
 * client 2026-12-11 (AC world style): {bati2} painted in the new painterly animated-film world (design/style-ac: the
 * charref sheets' wording). The same animal × season × form plan and the same 3〜4-heads companion (big eyes, cute), only
 * the touch changes. References: the AC style pictures (style only) — see bati2AcRefs. Flat key colour like the classic.
 */
export const BATI2_AC_STYLE =
  'Painterly animated feature film look (like a moving oil/gouache painting: thick, clearly visible painterly brush strokes and canvas texture across the whole figure, not a smooth digital render, not flat anime cel shading and not glossy 3D, simplified bold shapes, minimal line art, rich painterly colour). ' +
  'Lighting: a toned-down warm golden RIM light from behind only outlining the silhouette, plus a neutral soft key light on the front, so the creature keeps its own true colours and is NOT tinted gold.';

/**
 * client 2026-12-11 (the voice coverage audit, design/style-ac/bati2-audit): with the season's one mood every winter
 * form looked "cute" and every summer form "genki", so six of the eight voices were never used. In the AC births each
 * of the four forms carries its own vibe — the same order as the voices (form 1 cute, 2 mystic, 3 cool, 4 genki,
 * shared BATI2_FORM_VOICE_LEAN) — inside its season's tone, so the four look different and each has its voice.
 */
const SEASON_TONE: Record<Bati2Season, string> = {
  winter: 'its winter tone: cool icy colours and a crisp, clear air',
  summer: 'its summer tone: warm sunny colours and a bright, lively air',
};
const VIBE_LOOK: Record<Bati2VoiceStyle, string> = {
  cute: 'sweet and soft — a shy gentle smile, round soft shapes, paws held together near its chest',
  mystic: 'dreamy and mysterious — softly glowing half-closed eyes, a serene faint smile, a faint magical glow and a few floating sparkles around it',
  cool: 'composed and proud — calm confident eyes, a small knowing smile, standing tall with its chin slightly up, one paw on its hip',
  genki: 'bursting with energy — a big open grin, one paw raised high, a lively bouncy pose',
};

export function bati2PromptAc(animal: string, season: Bati2Season, plan: Bati2Plan, keyWords: string): string {
  const vibe = BATI2_FORM_VOICE_LEAN[plan.id];
  return [
    'The reference pictures are ONLY for the painting style (brushwork, canvas texture, colour handling, light) — never copy their scenery, buildings, people or creatures.',
    BATI2_AC_STYLE,
    `The character: a small magical companion creature that is a ${animal} (the animal named "${animal}"), born from a ${season} egg — clearly that animal at a glance.`,
    'A little companion about 3 to 4 heads tall, big expressive shiny eyes, soft and lovable, alive and a little mysterious, like a creature sidekick in an animated fantasy film.',
    `Personality and expression: ${vibe ? VIBE_LOOK[vibe] : SEASON[season].mood}; ${SEASON_TONE[season]}.`,
    `This variation: ${plan.look}.`,
    'Full body, standing, facing the viewer, camera slightly below, centred, the whole character inside the frame with some margin. One character only, no text, no logo, no frame, no floor, no cast shadow.',
    `Background: a completely flat ${keyWords}, nothing else, and that colour appears nowhere on the character (no green rim light or glow).`,
  ].join(' ');
}

const acSheets: Promise<{ data: Buffer; mime: string }>[] = [];
/**
 * the AC references, style only (apps/api/assets/bati2-ac-style-1..3.jpg, 768 px): the two people-free style pictures
 * (design/style-ac/refs) and the AC Bati sheet (design/style-ac/charref/bati/front) — the painted creature touch
 */
export const bati2AcStyle = () => {
  if (!acSheets.length) for (const n of [1, 2, 3]) acSheets.push(readFile(resolve(__dirname, `../../assets/bati2-ac-style-${n}.jpg`)).then((data) => ({ data, mime: 'image/jpeg' })));
  return Promise.all(acSheets);
};
