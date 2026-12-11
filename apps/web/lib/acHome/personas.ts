/**
 * Client 2026-12-11 (AC art, decision): one full-size persona per member, used everywhere — no minis. Every persona holds
 * one open palm up (the character's left hand: the picture's right side), so each planet's magic floats over it and the
 * same picture serves the floor, the sky and the planet's portrait form (design/style-ac/LAYOUT.md).
 *
 * A pose is a cut-out picture (transparent, trimmed to the figure) with the point just above its palm where the planet's
 * item floats (`palm`: x, y as fractions of the picture, found by the hand detector — design/style-ac/palm/tools/palm.py).
 */
export type AcPose = {
  src: string;
  /** width / height of the picture */
  aspect: number;
  /** where the item floats, just above the open palm (fractions of the picture) */
  palm: readonly [number, number];
};

export type AcPersona = {
  stand: AcPose;
  /** the flying pose (same person, same clothes, the same palm up); none: a flyer uses the standing picture */
  fly?: AcPose | null;
};

/**
 * The 8 synthetic test people in the 8 approved personas (design/style-ac/palm, synthetic — never real users). Only for
 * the tester's 〔ACホームの見本〕 (lib/acHome/sample.ts): a member's own AC persona comes with step 3 (the persona pipeline).
 */
export const SAMPLE_AC_PEOPLE: readonly { id: string; name: string; persona: AcPersona }[] = [
  { id: 'ac-p6', name: 'ひろし', persona: { stand: { src: '/ac/personas/p6-stand.webp', aspect: 0.6554, palm: [0.8392, 0.2707] }, fly: { src: '/ac/personas/p6-fly.webp', aspect: 1.0436, palm: [0.7319, 0.2448] } } },
  { id: 'ac-p7', name: 'ふみえ', persona: { stand: { src: '/ac/personas/p7-stand.webp', aspect: 0.6231, palm: [0.8882, 0.2759] }, fly: { src: '/ac/personas/p7-fly.webp', aspect: 1.0141, palm: [0.9257, 0.2317] } } },
  { id: 'ac-p3', name: 'あや', persona: { stand: { src: '/ac/personas/p3-stand.webp', aspect: 0.6475, palm: [0.8211, 0.2357] }, fly: { src: '/ac/personas/p3-fly.webp', aspect: 1.1258, palm: [0.7672, 0.2122] } } },
  { id: 'ac-p1', name: 'みお', persona: { stand: { src: '/ac/personas/p1-stand.webp', aspect: 0.6647, palm: [0.8563, 0.2896] }, fly: { src: '/ac/personas/p1-fly.webp', aspect: 1.1694, palm: [0.6537, 0.2235] } } },
  { id: 'ac-p8', name: 'るい', persona: { stand: { src: '/ac/personas/p8-stand.webp', aspect: 0.5989, palm: [0.882, 0.282] }, fly: { src: '/ac/personas/p8-fly.webp', aspect: 1.1727, palm: [0.9342, 0.2578] } } },
  { id: 'ac-p2', name: 'そうた', persona: { stand: { src: '/ac/personas/p2-stand.webp', aspect: 0.5877, palm: [0.8829, 0.2763] }, fly: { src: '/ac/personas/p2-fly.webp', aspect: 0.9619, palm: [0.914, 0.287] } } },
  { id: 'ac-p5', name: 'まゆみ', persona: { stand: { src: '/ac/personas/p5-stand.webp', aspect: 0.6587, palm: [0.8565, 0.2726] }, fly: { src: '/ac/personas/p5-fly.webp', aspect: 0.9681, palm: [0.9154, 0.2686] } } },
  { id: 'ac-p4', name: 'けんと', persona: { stand: { src: '/ac/personas/p4-stand.webp', aspect: 0.6547, palm: [0.8491, 0.2843] }, fly: { src: '/ac/personas/p4-fly.webp', aspect: 1.3007, palm: [0.8718, 0.295] } } },
];

/** a picture's palm point when it is shown mirrored (a person on the right faces the centre) */
export const palmOf = (pose: AcPose, mirror: boolean): [number, number] => [mirror ? 1 - pose.palm[0] : pose.palm[0], pose.palm[1]];

/**
 * Client 2026-12-11 (who stands on each home): the sample people's planet figures, made with the production pipeline from
 * their synthetic looks (design/style-ac/figmodes): the kororin ball (Saturn), the planet minis, the Mercury ship with
 * them DJing (the layered compose), the Mars rider. The Moon: none (the full-size persona).
 */
const SAMPLE_FIGURE_PLACES = ['saturn', 'jupiter', 'mercury', 'mars', 'venus', 'uranus', 'pluto', 'neptune'] as const;
export function sampleFigure(id: string, place: string): string | null {
  if (!(SAMPLE_FIGURE_PLACES as readonly string[]).includes(place)) return null;
  return `/ac/sample/${place}/${id.replace(/^ac-/, '')}.webp`;
}
