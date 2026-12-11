import ASSET_VERSIONS from './assetVersions.json';
/**
 * Onboarding motion videos (vertical 1080×1920, made by the client).
 * Encode new ones with scripts/encode-onboarding.sh <video> <motion-number>, then add the number here.
 * PLACEHOLDER (P-OB-4): served from apps/web/public/onboarding for the demo; move to Bunny CDN by
 * setting NEXT_PUBLIC_ONBOARDING_MEDIA_BASE (e.g. https://obolo.b-cdn.net/onboarding).
 */
export const MEDIA_BASE = (process.env.NEXT_PUBLIC_ONBOARDING_MEDIA_BASE || '/onboarding').replace(/\/$/, '');

/** Motions that have been delivered. Missing ones render a placeholder so the whole story is testable. */
/** Motion id: Day 1 uses plain numbers (m7.mp4); later days use "<day>-<n>" (m2-1.mp4). */
export type MotionId = number | string;

export const AVAILABLE_MOTIONS: ReadonlySet<MotionId> = new Set<MotionId>([
  // Day 1
  1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15, 16, 17, 19, 27, 28, 29,
  // Day 2
  '2-1', '2-2', '2-3', '2-9', '2-10',
  // motion 7 in two (client 2026-10-15): the doors close / MONBAN appears in the smoke
  '7-a', '7-b',
  // Day 1 without the words painted in (production 2026-10-19): the words are set in code
  '1-c', '5-f', '27-c',
  // loops without their fade to black at both ends (no dark flash where they loop)
  '9-l', '28-l',
  // made with Seedance 2.5 (2026-10-20): the joins of day 1
  'd1-open', 'd1-fold', 'd1-arrive', 'd1-gate-loop', 'd1-monban',
  // made with Seedance 2.5 (2026-10-21): day 2 (docs/story-rewrite/day2-video-plan.md)
  'd2-ticket', 'd2-ticket-give', 'd2-kimorin-face', 'd2-glasses-up', 'd2-kimorin-startle',
  'd2-kimorin-leave', 'd2-kimorin-back', 'd2-floor-open', 'd2-descend', 'd2-gem', 'd2-cards', 'd2-book',
  'd2-launch', 'd2-rocket-in', 'd2-landing', 'd2-moon-enter', 'd2-pinpon', 'd2-transform', 'd2-dragon',
  'd2-kimorin-back-normal', 'd2-altar', 'd2-hatch-sun', 'd2-hatch-earth', 'd2-pinpon-earth', 'd2-pinpon-sun',
  'd2-moon-night',
  // the gate of the script of 2026-10-22
  'd2-step-in',
  // motion 12 in two (client 2026-10-22, day 2): through the gate | on into the hall — KIMORIN calls in between
  '12-a', '12-b', 'd2-sky', 'd2-monban-walkin', 'd2-reveal',
  // the paper airplane (Seedance) and the look back through the gate (a whip pan made from its two pictures)
  'd2-plane', 'd2-look-back',
  // KIMORIN's entrance up the avenue, his walk into the temple, OBOLON's light (client 2026-10-22)
  'd2-kimorin-walkup', 'd2-obolon-appear',
  // Day 3
  '3-1', '3-3', '3-4', '3-6', '3-7',
  // Day 4
  '4-1',
]);

/**
 * Motions planned and being made (Seedance, docs/story-rewrite/day2-video-plan.md): until they arrive the
 * story shows a placeholder; the test of days 1–3 lets these through and nothing else.
 */
export const PLANNED_MOTIONS: ReadonlySet<MotionId> = new Set<MotionId>([]);

/**
 * Sound effects that have a made file (onboarding/se-<id>.mp3, design/story-audio-queue.json). Others are
 * synthesised in the browser (lib/story/sfx.ts).
 */
export const SE_FILES: ReadonlySet<string> = new Set<string>([
  'bell', 'blip', 'boing', 'chime', 'crackers', 'ding', 'egg-crack', 'footsteps', 'gate-close', 'gong', 'heartbeat', 'knock', 'magic', 'paper', 'pop', 'portal', 'rocket', 'smoke', 'sparkle', 'stamp', 'thud', 'whoosh', 'arrive', 'riddle', 'pinpon', 'pinpon-muffled', 'pin', 'veil',
  // day 2 told with pictures (client 2026-11-28; design/story-audio-queue.json, trimmed by scripts/rocket/master-se.sh)
  'whip', 'glint', 'stone-door', 'hall-reveal', 'beam', 'star-sky', 'streak-up', 'zoom-back', 'gem-hum', 'dissolve', 'into-light',
  // the eggs rising out of the water bowl (playtest 2026-11-28)
  'water-rise',
]);
export const seUrl = (id: string) => `${MEDIA_BASE}/se-${id}.mp3`;

/**
 * Who is already drawn in a still (so their standee is not added over it while they speak). Stills named
 * with kimorin / monban show them; the rest are listed.
 */
const STILL_CAST: Record<string, string[]> = {
  's/d2-gate-two-inside': ['KIMORIN', 'MONBAN'],
  's/d2-gate-open': ['MONBAN'],
  's/d2-hall-run': ['KIMORIN', 'MONBAN', 'OBOLON'],
  's/d2-moon-bed': ['KIMORIN'],
  's/d2-launch-pit': [],
  's/d2-invite-hand': ['KIMORIN', 'MONBAN'],
  's/rocket-over-sea': ['KIMORIN'], // he speaks from inside the rocket: the picture stays clear
  // day 5's Jupiter forest: the Kaiser is the white daikon tree in it (he also stands in the row) — soft behind him
  // until its painted-out version is in (lib/onboarding/plates.ts STILL_CLEAN)
  's/jupiter-daikon': ['大根カイザー'],
};
/**
 * One-picture cuts (staging_D08_END: 88円のくだり・太陽・エクリプス): the picture is the whole frame — nobody stands in
 * the row over it (the speaker is named on the line), and it stays sharp (no backdrop blur).
 */
export const CUT_STILLS: ReadonlySet<string> = new Set([
  's/kimorin-cough-calm-1',
  's/cutin-kimorin-thunder-b-2',
  's/kimorin-collapse-1',
  's/kimorin-walkaway-noglobe-2',
  's/kimorin-feet-stop-2',
  's/kimorin-detective-2',
  's/sun-gold4-tree-2',
  's/sun-gold6-tree-two-1',
  's/sun-gold6-tree-two-2',
  's/sun-gold6-eclipse-two-2',
]);
export const isCutStill = (still: string | null | undefined): boolean => !!still && CUT_STILLS.has(still);
/** M-R486: from the rocket field on, the black sphere IS OBOLON — his figure is never drawn; he is heard (voice + text) */
export const OBOLON_HEARD_STILLS: ReadonlySet<string> = new Set(['s/sun-black-sphere-1', 's/sun-black-sphere-inside-2', ...CUT_STILLS]);

/** M-R477 (the 10th night): MONBAN speaks from the light on the wall — a flat picture, never standing in the room */
export const MONBAN_HEARD_STILLS: ReadonlySet<string> = new Set(['s/moon-bluena-light-1', 's/moon-wall-light-2', 's/moon-monban-screen-1']);

export function stillShows(still: string, who: string): boolean {
  const w = who.startsWith('KIMORIN') ? 'KIMORIN' : who;
  if (STILL_CAST[still]) return STILL_CAST[still].includes(w);
  return (w === 'KIMORIN' && still.includes('kimorin')) || (w === 'MONBAN' && still.includes('monban'));
}

export const motionUrl = (n: MotionId) => `${MEDIA_BASE}/m${n}.mp4`;
export const posterUrl = (n: MotionId) => `${MEDIA_BASE}/m${n}.jpg`;
export const hasMotion = (n: MotionId) => AVAILABLE_MOTIONS.has(n) || (typeof n === 'string' && n.startsWith('film-'));
/** a luxury film's parts and its sound (scripts/films/split.py): mfilm-<id>-<k>.mp4 and bgm-film-<id>.m4a */
export const filmParts = (id: string, n: number): MotionId[] => Array.from({ length: n }, (_, k) => `film-${id}-${k + 1}`);

/**
 * Pictures replaced under the same name: a version on the URL, because the browsers keep /onboarding for a day (and a
 * week stale). 2026-11-27: OBOLON's new look (the client's own picture, design/refs/2026-11-27-story/05) — his
 * cut-out, and the nine stills he floats in (the same orb laid over the painted one); MONBAN repainted (design/cast/,
 * scripts/cast/build.py) — his standing picture, the four poses and the back view (monban-close and monban-halo are new
 * names).
 */
const REPLACED: Record<string, number> = {
  monban: 2,
  'monban-back': 2,
  'monban-x-arms': 2,
  'monban-x-point': 2,
  'monban-x-stop': 2,
  'monban-x-talk': 2,
  obolon: 2,
  'obolon-pit': 2,
  's/d2-hall-kimorin': 2,
  's/d2-hall-kimorin-squint': 2,
  's/d2-hall-kimorin-up': 2,
  's/d2-hall-run': 2,
  's/d2-hall-sky-monban': 2,
  's/d2-moon-in': 2,
  's/d2-moon-kimorin': 2,
  's/d2-moon-kimorin-half': 2,
  's/d2-moon-kimorin-squint': 2,
  // repainted after the Runware top-up (2026-11-30, design/playtest-art-queue.json)
  's/hatch-pinpon-earth': 2,
  's/hatch-pinpon-sun': 2,
  's/rv-kimorin': 2,
  // KIMORIN's robe without the dragon wing (client e3904ed4; design/kimorin-art-queue.json repainted 2026-11-30, and
  // the angle views from scripts/views/views.py)
  'kimorin-sun-back': 2,
  'kimorin-sun-q3': 2,
  'kimorin-sun-side': 2,
  'kimorin-sun': 2,
  'kimorin-sun-body': 2,
  'kimorin-sun-tail': 2,
  'kimorin-sun-mouth': 2,
  'kimorin-xs-talk': 2,
  'kimorin-xs-talk-body': 2,
  'kimorin-xs-talk-tail': 2,
  'kimorin-xs-talk-mouth': 2,
  'kimorin-xs-lecture': 2,
  'kimorin-xs-lecture-body': 2,
  'kimorin-xs-lecture-tail': 2,
  'kimorin-xs-lecture-mouth': 2,
  'kimorin-xs-joy': 2,
  'kimorin-xs-joy-body': 2,
  'kimorin-xs-joy-tail': 2,
  'kimorin-xs-joy-mouth': 2,
  'kimorin-xs-point': 2,
  'kimorin-xs-point-body': 2,
  'kimorin-xs-point-tail': 2,
  'kimorin-xs-point-mouth': 2,
  'kimorin-xs-shock': 2,
  'kimorin-xs-shock-body': 2,
  'kimorin-xs-shock-tail': 2,
  'kimorin-xs-shock-mouth': 2,
  'kimorin-xs-smug': 2,
  'kimorin-xs-smug-body': 2,
  'kimorin-xs-smug-tail': 2,
  'kimorin-xs-smug-mouth': 2,
  'kimorin-xs-tears': 2,
  'kimorin-xs-tears-body': 2,
  'kimorin-xs-tears-tail': 2,
  'kimorin-xs-tears-mouth': 2,
  'kimorin-xs-think': 2,
  'kimorin-xs-think-body': 2,
  'kimorin-xs-think-tail': 2,
  'kimorin-xs-think-mouth': 2,
  'kimorin-xs-blush': 2,
  'kimorin-xs-blush-body': 2,
  'kimorin-xs-blush-tail': 2,
  'kimorin-xs-blush-mouth': 2,
};
/** client 2026-11-30: each picture's content hash (scripts/asset-versions.mjs, run before every build), so a repainted
 *  picture under the same name is never mixed with a cached one (its mouth patch landed beside the old face) */
const hashOf = (file: string): string | undefined => (ASSET_VERSIONS as Record<string, string>)[file];
const ver = (name: string, ext = 'webp') => {
  const h = hashOf(`${name}.${ext}`);
  return h ? `?v=${h}` : REPLACED[name] ? `?v=${REPLACED[name]}` : '';
};
/** Character images shown over the motions (transparent WebP). */
export const spriteUrl = (name: string) => `${MEDIA_BASE}/${name}.webp${ver(name, 'webp')}`;
/** a picture's path under /onboarding as written in a manifest (lib/story/views.json), with its version when replaced */
export const versioned = (url: string) => {
  const m = url.match(/^\/onboarding\/(.+)\.(webp|jpg)$/);
  return m ? `${url}${ver(m[1], m[2])}` : url;
};
/** Still background images (JPEG). */
export const stillUrl = (name: string) => `${MEDIA_BASE}/${name}.jpg${ver(name, 'jpg')}`;
/**
 * Stills with an open-mouth patch (`<still>-mouth.webp`, same size): the one drawn in it speaks with a moving
 * mouth (client 2026-10-29: KIMORIN's mouth opens and closes whenever he talks).
 */
export const STILL_MOUTH: Record<string, string> = Object.fromEntries(
  [
    's/d2-reveal-end',
    's/d2-kimorin-mouth-only',
    's/rv-kimorin',
    's/d2-gate-two-inside',
    's/d2-gate-kimorin-face',
    's/d2-hall-kimorin-up',
    's/d2-hall-run',
    's/d2-pinpon-end',
    's/d2-moon-kimorin',
    's/d2-moon-kimorin-squint',
    's/d2-kimorin-after',
    // design/playtest-art-queue.json, painted 2026-11-30 (each with an -open edit → <still>-mouth.webp, scripts/playtest/build.py)
    's/tk-kimorin',
    's/tk-kimorin-shock',
    's/tk-kimorin-sky',
    's/tk-kimorin-sly',
    's/tk-kimorin-cough',
    's/tk-kimorin-sky2',
    's/tk-kimorin-surprised2',
    's/tk-kimorin-surprised',
    's/tk-kimorin-wary',
    's/d2-gate-kimorin-face-goggles-up',
    's/d2-hall-run-goggles-up',
    's/d2-kimorin-after-nowing',
    's/bw-kimorin',
    's/bw-kimorin-robe',
  ].map((s) => [s, 'KIMORIN']),
);
export const stillMouthUrl = (name: string) => `${MEDIA_BASE}/${name}-mouth.webp${ver(`${name}-mouth`, 'webp')}`;

/**
 * Tracks that are not in the public folder but come from the media bucket (kept out of the public repository like the
 * rocket song; docs/media.md). Everything else is public/onboarding/bgm-<track>.m4a. Such a track loops from its start
 * when it ends (no BGM_LOOPS points).
 *  - (2026-11-30: 'd2-profile', the client's look-making music, moved to public/onboarding/bgm-d2-profile.m4a — v2)
 *  - 'd2-profile' (M-R364, client 2026-11-29): the client's music while the member makes their space look on day 2 —
 *    photo → the four pictures → the transforms → decided (D03-S004 → D03-S004d); about 287 s.
 */
export const BGM_REMOTE: Record<string, string> = {
};
/** Background music tracks (by the client, DJ SHACHO). Converted to AAC 128 kbps. */
export const bgmUrl = (track: string) => BGM_REMOTE[track] ?? `${MEDIA_BASE}/bgm-${track}.m4a`;
/**
 * PLACEHOLDER (P-OB-8): BGM level under the motions' own sound (0–1). All files are loudness-
 * normalised to −16 LUFS (scripts/normalize-audio.sh); the music now sits about level with the
 * motions' sound (client asked for clearly audible BGM, 2026-10-04).
 */
export const BGM_VOLUME = 0.9;

/**
 * Per-track level (client: the MONBAN music must be clearly audible). Client 2026-11-28 (the lines must be clearly heard
 * over all the music): the voices are about −16 LUFS while they speak (mono lines on both speakers), and under a line the
 * music plays at level × the mixer (0.8) × VOICE_DIP (0.35), i.e. level − 11 dB. A track's loud parts (short-term
 * loudness, 98th percentile) then sit ≥ 10 dB under the voice with: d1-hq 0.8 (its loud parts −13.4 LUFS; it was 0.9),
 * d2-kimorin 1 (−15.2), d2-temple 0.85 (−13.8), d2-crimson 0.9 (−14.4).
 */
export const BGM_LEVELS: Record<string, number> = {
  opening: 0.9,
  monban: 1,
  obolon: 0.9,
  comedy: 0.6,
  suspect: 0.75,
  'd1-hq': 0.8,
  // client 2026-12-02: the HQ music of days 1 and 2
  hq2: 0.8,
  'd2-kimorin': 1,
  'd2-temple': 0.85,
  'd2-crimson': 0.9,
  // M-R364: as loud as the day-2 temple music; under a line it dips like every track (never cut by the voice / the mic)
  'd2-profile': 0.85,
  // client 2026-11-30: day 2's arrival (−13.9), Saturn's home "Neon Diner" (−15.0) and its cypher on ▶ (−15.3); the two
  // Saturn tracks play on the planet home (lib/planetTemplate/sfx.ts, trackGain), dipping under a kororin's voice there
  'd2-arrive': 0.85,
  'saturn-home': 1,
  'saturn-cypher': 1,
};
export const bgmLevel = (track: string) => BGM_LEVELS[track] ?? BGM_VOLUME;
/**
 * Tracks that loop inside the file (seconds: [start, end]): the client's day-2 music (2026-11-28) ends in a fade or stops
 * short, so its loop version (design/bgm/*-source.mp3 → bgm-<track>.m4a) crossfades the bars before `end` into the bars
 * before `start`, and after `end` the file carries on with what follows `start` for 0.5 s — the jump end → start is
 * seamless, and the first time through the whole opening is heard. Other tracks loop from their end to their start.
 */
export const BGM_LOOPS: Record<string, readonly [number, number]> = {
  'd2-kimorin': [50.1574, 101.07],
  'd2-temple': [66.1089, 154.78],
  'd2-crimson': [82.9066, 168.44],
  // client 2026-11-30 (design/bgm/tools/build.py; each ends in a fade or a stop): day 2's arrival, Saturn's home, the
  // cypher (its loop is 80 bars at 171.7 BPM, so the kororins' hop count stays on the beat — lib/planetTemplate/sound.ts)
  'd2-arrive': [81.8121, 212.99],
  'saturn-home': [40.146, 146.59],
  'saturn-cypher': [49.6763, 161.52],
};

/**
 * The rocket song of day 2 (「今を生きるって」, KIMORIN singing, 74.68 s; client M-R358, 2026-11-29), played by the `mv`
 * step under the still cuts of lib/onboarding/mv/rocket.json. Kept out of the public repository: copied from the client's
 * Google Cloud Storage (story/rocket-mv/rocket-song-v2.mp3) to Cloudflare R2 (docs/media.md). Its outro plays on under
 * KIMORIN's lines in the rocket after the last cut.
 */
export const ROCKET_SONG_URL = 'https://media.obolo.life/story/rocket-mv/rocket-song-v2.mp3';

/**
 * M-R398 (client 2026-12-02): the finished Saturn MV of day 3 (D04-S002; 720x1280, 30 fps, 81.3 s, the last 1.4 s fading
 * to black) replaces the placeholder still + song of M-R366 (story/saturn-mv/saturn-song.mp3 is no longer used). Its
 * background, the Sushimon, KIMORIN and the light are baked in; the app draws the user's and the inviter's cut-outs and
 * the subtitles over it (lib/onboarding/mv/saturn.json, components/story/MvPlayer.tsx). Copied from the client's Google
 * Cloud Storage (story/saturn-mv/saturn-mv-base.mp4) to Cloudflare R2 by the "Saturn MV to R2" workflow
 * (.github/workflows/saturn-mv-r2.yml): the video remuxed to play from the start (played muted) and its music alone
 * (the MV's clock, on the story's unlocked audio context).
 */
export const SATURN_MV_VIDEO_URL = 'https://media.obolo.life/story/saturn-mv/saturn-mv-base-v3.mp4'; // v3 (client 2026-12-03): いかチョロ's pompoms bigger in 「土星が大好き」's 4th cut
export const SATURN_MV_AUDIO_URL = 'https://media.obolo.life/story/saturn-mv/saturn-mv-audio-v3.m4a';
