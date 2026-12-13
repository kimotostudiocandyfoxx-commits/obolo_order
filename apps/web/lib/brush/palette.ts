/**
 * client 2026-12-13 — the brush effects' colours, one set per planet. The sprites are painted in white (design/style-ac/brush)
 * and tinted here, so a stroke over Mars glows sunset gold and the same stroke on the Moon is moon-silver.
 * The look follows the client's MISAKO stills: warm gold light against deep blue / violet shade.
 *  - light: the main stroke colour (motion strokes, trails, the sweep)
 *  - glow: glitter, stars and rim light (the brightest)
 *  - shade: the cool counter-colour (dry scrapes, ink blooms, the grade's shadow side)
 *  - accent: a second warm note (motes)
 */
export type BrushPlanet = 'moon' | 'mercury' | 'venus' | 'mars' | 'jupiter' | 'saturn' | 'uranus' | 'neptune' | 'pluto';

export interface BrushPalette {
  light: string;
  glow: string;
  shade: string;
  accent: string;
}

export const BRUSH_PALETTES: Record<BrushPlanet, BrushPalette> = {
  moon: { light: '#e9e6ff', glow: '#fffaf0', shade: '#4b4a9c', accent: '#c9b8ff' },
  mercury: { light: '#dfe9f5', glow: '#ffffff', shade: '#2f4f7a', accent: '#a9d4ff' },
  venus: { light: '#ffd9a8', glow: '#fff4d6', shade: '#6b3a7a', accent: '#ff9fb5' },
  mars: { light: '#ffc46b', glow: '#fff1c4', shade: '#3b2f7a', accent: '#ff8a4c' },
  jupiter: { light: '#ffd08a', glow: '#fff6dc', shade: '#4a3a6e', accent: '#ffb35c' },
  saturn: { light: '#f7d58b', glow: '#fffbe6', shade: '#45306e', accent: '#e9a6ff' },
  uranus: { light: '#bff3ee', glow: '#f2fffd', shade: '#1f4d6b', accent: '#7fe0d6' },
  neptune: { light: '#9fd0ff', glow: '#eef8ff', shade: '#1c2f6e', accent: '#6fb6ff' },
  pluto: { light: '#d9ccff', glow: '#fbf8ff', shade: '#2e2a5e', accent: '#a7b4ff' },
};

export const brushPalette = (planet: BrushPlanet | undefined): BrushPalette => BRUSH_PALETTES[planet ?? 'mars'] ?? BRUSH_PALETTES.mars;

/**
 * client 2026-12-13 — the three moods used across ALL the UI (magic-making, buttons, transitions, chat, homes), the same on
 * every planet so the mood reads as this world's own:
 *  - mystic 神秘的: violet ink smoke, faint runes, a violet and teal glimmer
 *  - magic 魔法的: spiralling trails, brush-drawn glyph circles, sparkling bursts
 *  - divine 神々しい: gold light rays, halo sweeps, feather-like light, white-gold glitter
 */
export type BrushMood = 'mystic' | 'magic' | 'divine';

export const MOOD_INKS: Record<BrushMood, { main: string; second: string; glint: string }> = {
  mystic: { main: '#8f7fe0', second: '#62d9cc', glint: '#d9ccff' },
  magic: { main: '#c79bff', second: '#ffcf73', glint: '#fff2c9' },
  divine: { main: '#ffd98a', second: '#fff0c4', glint: '#fffaf0' },
};
