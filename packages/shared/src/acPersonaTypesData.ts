/**
 * Client 2026-12-12: the AC persona types as DATA (read by acPersona.ts). Each planet gets its own 8 choices, all
 * different directions (futuristic, divine, isekai, …) with exactly one `safe` casual option — designed 8 at a time by
 * the design work and added here (one object per type). planet 'test' = the 8 of 2026-12-11, test data only.
 * outfit: what they wear and carry — worn, on the belt or on the back, NEVER held in the hands (the hands are empty, one
 * palm up). colour: the main colour (a GACHA_PALETTE id). sample: the sample picture (a web path), when made.
 * backdrop: the type's pre-made place (a web path, e.g. /look/ac/backdrop/<id>.webp) — the gacha's choice screen stands the
 * painted persona in it (a soft contact shadow, a rim light); null until the design made it.
 */
export const AC_PERSONA_TYPE_DATA = [
 {
  "id": "test-oracle",
  "planet": "test",
  "ja": "光の神官",
  "colour": "white",
  "outfit": "a flowing pure WHITE priestly robe with gold trim and a thin golden circlet (main colours: white and gold), a few petals drifting",
  "sample": null,
  "backdrop": null
 },
 {
  "id": "test-street",
  "planet": "test",
  "ja": "ストリートの旅人",
  "colour": "red",
  "safe": true,
  "outfit": "an oversized vivid RED hooded sweatshirt (main colour: strong red), dark charcoal trousers and dark boots, a confident relaxed stance",
  "sample": null,
  "backdrop": null
 },
 {
  "id": "test-navigator",
  "planet": "test",
  "ja": "星の航海士",
  "colour": "blue",
  "outfit": "a long NAVY BLUE coat embroidered with SILVER constellations, silver buttons, a silver astrolabe and a rolled star chart worn on the belt (main colours: navy and silver)",
  "sample": null,
  "backdrop": null
 },
 {
  "id": "test-battlemage",
  "planet": "test",
  "ja": "戦いの魔法使い",
  "colour": "black",
  "outfit": "dark layered BLACK and OXBLOOD leather armour with bracers and a long tattered oxblood-red cape (main colours: black and dark oxblood red), small ELECTRIC BLUE sparks dancing around the bracers",
  "sample": null,
  "backdrop": null
 },
 {
  "id": "test-alchemist",
  "planet": "test",
  "ja": "錬金術師",
  "colour": "green",
  "outfit": "a long DEEP FOREST-GREEN coat over a brown leather waistcoat and a cream shirt, brown leather straps with small brass vials on the belt (main colours: deep green and brown leather)",
  "sample": null,
  "backdrop": null
 },
 {
  "id": "test-archmage",
  "planet": "test",
  "ja": "大魔導士",
  "colour": "orange",
  "outfit": "an ornate CRIMSON wizard robe with gold embroidery and a high collar (main colour: deep crimson, accents gold), a tall twisted wooden staff with a glowing amber crystal strapped across the back",
  "sample": null,
  "backdrop": null
 },
 {
  "id": "test-monk",
  "planet": "test",
  "ja": "月の修道士",
  "colour": "yellow",
  "outfit": "a simple EARTHY BROWN monk robe with the hood resting down on the shoulders so the hair shows (main colour: warm earth brown, undyed wool), a rope belt with wooden prayer beads hanging from it",
  "sample": null,
  "backdrop": null
 },
 {
  "id": "test-bard",
  "planet": "test",
  "ja": "月の吟遊詩人",
  "colour": "purple",
  "outfit": "a VIOLET performer's jacket with a short violet half-cape and light silver trim (main colour: rich violet), a glowing crystal lute slung across the back on a strap (NOT being played)",
  "sample": null,
  "backdrop": null
 }
] as const;
