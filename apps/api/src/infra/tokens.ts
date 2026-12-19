export const KV = Symbol('KV');
export const QUEUE = Symbol('QUEUE');
export const EMAIL = Symbol('EMAIL');
export const LLM = Symbol('LLM');
/** R17: each picture use on its own model — the art (ART_MODEL), the look (LOOK_MODEL), {bati} (BATI_MODEL), the kororin (KORORIN_MODEL) */
export const IMAGES = Symbol('IMAGES');
export const LOOK_IMAGES = Symbol('LOOK_IMAGES');
export const BATI_IMAGES = Symbol('BATI_IMAGES');
export const KORORIN_IMAGES = Symbol('KORORIN_IMAGES');
/** client 2026-11-27: one evolve / transform step (shared LOOK_STEP_MODEL) and a {bati}'s birth picture (BATI_BIRTH_MODEL) */
export const LOOK_STEP_IMAGES = Symbol('LOOK_STEP_IMAGES');
/** client 2026-12-01: the own-look planet gacha's painter (shared LOOK_GACHA_MODEL at LOOK_GACHA_SIZE, 3:4) */
export const LOOK_GACHA_IMAGES = Symbol('LOOK_GACHA_IMAGES');
export const BATI_BIRTH_IMAGES = Symbol('BATI_BIRTH_IMAGES');
/** client 2026-12-11: the AC world births behind the switch (shared BATI_AC_MODEL / BATI2_AC_MODEL, batiAcOn) */
export const BATI_AC_IMAGES = Symbol('BATI_AC_IMAGES');
export const BATI2_AC_IMAGES = Symbol('BATI2_AC_IMAGES');
/** client 2026-12-11: {bati2}'s species base, painted once per species (shared BATI2_BASE_MODEL) */
export const BATI2_BASE_IMAGES = Symbol('BATI2_BASE_IMAGES');
/** client 2026-11-25: the member's planet figures — the Saturn chibi (SATURN_CHIBI_MODEL), the Saturn ball (SATURN_BALL_MODEL), the seven planets' chibis (PLANET_CHIBI_MODEL) */
export const SATURN_CHIBI_IMAGES = Symbol('SATURN_CHIBI_IMAGES');
export const SATURN_BALL_IMAGES = Symbol('SATURN_BALL_IMAGES');
export const PLANET_CHIBI_IMAGES = Symbol('PLANET_CHIBI_IMAGES');
/** M-R398 (client 2026-12-02): the Saturn MV's pose pictures (shared MV_POSE_MODEL at MV_POSE_SIZE, 9:16) */
export const MV_POSE_IMAGES = Symbol('MV_POSE_IMAGES');
/** client 2026-12-04: a member's own Mercury ship (Seedream 5.0 Flash, shared mercuryShip.ts) */
export const MERCURY_SHIP_IMAGES = Symbol('MERCURY_SHIP_IMAGES');
/** client 2026-12-06: a member's Mars rider (GPT-Image-2.5 Sunburst, medium) */
export const MARS_RIDER_IMAGES = Symbol('MARS_RIDER_IMAGES');
/** client 2026-12-12 (AC art, step 3): the members' AC personas (shared AC_PERSONA_MODEL), behind AC_PERSONA */
export const AC_PERSONA_IMAGES = Symbol('AC_PERSONA_IMAGES');
/** client 2026-12-13 (persona v7): the member's painted heads (GPT high), the head swaps and the face items (Seedream pro) */
export const P7_HEAD_IMAGES = Symbol('P7_HEAD_IMAGES');
export const P7_SWAP_IMAGES = Symbol('P7_SWAP_IMAGES');
export const P7_FACE_IMAGES = Symbol('P7_FACE_IMAGES');
/** 2026-12-19 (user-head-pipeline.md): the 3D head's chibi views (GPT-Image-2.5 Sunburst, medium) */
export const HEAD3D_IMAGES = Symbol('HEAD3D_IMAGES');
/** Bati's conversation: Claude Haiku 5.5 when its key is set, else the same chain as LLM */
export const BUDDY_LLM = Symbol('BUDDY_LLM');
/** client 2026-11-25: a book's chapters (NOVEL_MODEL) and a game's code (GAME_MODEL), each its own provider chain */
export const NOVEL_LLM = Symbol('NOVEL_LLM');
/** R17: the game tiers — GAME_LLM the full chain (GAME_MODEL_FULL), the cheap one (GAME_MODEL_CHEAP), the trial's (GAME_MODEL_TRIAL) */
export const GAME_LLM = Symbol('GAME_LLM');
export const GAME_CHEAP_LLM = Symbol('GAME_CHEAP_LLM');
export const GAME_TRIAL_LLM = Symbol('GAME_TRIAL_LLM');
/** R13: a song's lyrics with metatags (LYRICS_MODEL: Gemini Flash now, Claude by config) */
export const LYRICS_LLM = Symbol('LYRICS_LLM');
/** R14: the model that builds a spell first (SPELL_MODEL: Gemini Flash now, Claude by config) */
export const SPELL_LLM = Symbol('SPELL_LLM');
/** M-R325: the cut-out's last resort (a background-removal model; null when not configured) */
export const CUTOUT_MODEL = Symbol('CUTOUT_MODEL');
