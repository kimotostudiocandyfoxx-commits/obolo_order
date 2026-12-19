import type { FrameTheme } from '../themes';

/** mercury's winged frame theme (one file per planet: components/frame/themes.ts gathers them) */
export const mercury: FrameTheme = { id: 'mercury', label: 'レコード盤 (水星)', ring: { kind: 'vinyl', palette: ['#4a4f63', '#23263a', '#12131f', '#33374d'], edge: '#0b0b14', width: 16 }, wing: { tint: ['#dfe6f5', '#ffffff'], edge: '#c5cfe6' }, plate: { bg: ['#f5f7fc', '#dfe5f2'], border: '#aab4cf', ink: '#23263a' }, hole: 0.43, art: { frame: null, wing: null } };
