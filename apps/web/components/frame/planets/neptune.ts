import type { FrameTheme } from '../themes';

/** neptune's winged frame theme (one file per planet: components/frame/themes.ts gathers them) */
export const neptune: FrameTheme = { id: 'neptune', label: '貝がらの円 (海王星)', ring: { kind: 'shell', palette: ['#f7e6ee', '#e3b9cf', '#b98aa8', '#efd0df'], edge: '#8a5c7a', width: 15 }, wing: { tint: ['#e9e2f7', '#ffffff'], edge: '#d3c9ea' }, plate: { bg: ['#fffafc', '#f4e3ec'], border: '#dab5c9', ink: '#5a3a52' }, hole: 0.435, art: { frame: null, wing: null } };
