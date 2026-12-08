/**
 * Client 2026-12-08 (ホームの設計): whether the home on screen is a repainted stage set (homeSet.ts). The residents' layouts
 * (rows.ts, marsSky.ts, mercury.ts) then take their set tables — the same number of places, kept off the painted seat,
 * vehicle and your place — while the story (which keeps the old pictures) takes the old ones. The home sets it while it
 * renders (PlanetTemplateHome); only one home is on screen at a time.
 */
let on = false;
export const setsOn = (): boolean => on;
export function applySetMode(v: boolean): void {
  on = v;
}
