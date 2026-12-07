/**
 * The cypher's one-shot sounds in ONE table (client 2026-12-07). Each entry is a list of recorded files (public/sfx,
 * sources and licences in docs/sfx/LICENSES.md) played in turn / at random; an empty list = the sound made in code
 * (engine.ts). A file that fails to load is skipped, and if none loads the code-made sound plays. To swap a sound:
 * drop the file under public/sfx/ and list it here — nothing else changes.
 */
export const CYPHER_SFX: Record<CypherSfx, readonly string[]> = {
  // the DJ hand-over between people: still made in code (no recorded scratch yet)
  scratch: [],
  // a cheer tap (stacked on cheer streaks): the client's two Pixabay air horns, alternated
  horn: ['/sfx/cypher/horn-a.mp3', '/sfx/cypher/horn-b.mp3'],
  // the crowd on a cheer: a cheer and two swells cut from the auditorium crowd (Pixabay)
  crowd: ['/sfx/cypher/crowd-cheer.mp3', '/sfx/cypher/crowd-swell-a.mp3', '/sfx/cypher/crowd-swell-b.mp3'],
  // the end of a round: cheering and applause (Pixabay)
  applause: ['/sfx/cypher/crowd-applause.mp3'],
  // the crowd's "oh!" when the beat drops out before the last person, and at the battle's result (Pixabay)
  shocked: ['/sfx/cypher/crowd-shocked.mp3'],
  // a playful "aww" when someone is skipped mid-turn (sparingly) (Pixabay)
  aww: ['/sfx/cypher/crowd-aww.mp3'],
  // the rise into the drop and back in after the beat cut (Kenney CC0)
  riser: ['/sfx/transition/riser.mp3'],
  // a cheer streak milestone (Kenney CC0)
  sparkle: ['/sfx/pickup/sparkle.mp3'],
};

export type CypherSfx = 'scratch' | 'horn' | 'crowd' | 'applause' | 'shocked' | 'aww' | 'riser' | 'sparkle';
