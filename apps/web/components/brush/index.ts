/** client 2026-12-13 — the shared brush effects (see design/style-ac/brush/notes.md for where each one goes) */
export { BrushLayer, useBrush, reducedMotion, type BrushHandle } from './BrushLayer';
export { BrushSweep } from './BrushSweep';
export { PaintGrade } from './PaintGrade';
export { RimStroke } from './RimStroke';
export { BRUSH_PALETTES, MOOD_INKS, brushPalette, type BrushMood, type BrushPlanet, type BrushPalette } from '@/lib/brush/palette';
export { BRUSH_PRESETS, type BrushPreset, type InkColour, type InkOpts } from '@/lib/brush/field';
