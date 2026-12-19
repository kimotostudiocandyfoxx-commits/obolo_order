import type { FrameTheme } from '../themes';

/** pluto's winged frame theme (one file per planet: components/frame/themes.ts gathers them) */
export const pluto: FrameTheme = { id: 'pluto', label: '絵本の円 (冥王星)', ring: { kind: 'book', palette: ['#b88a6a', '#8a5a3e', '#5a3624', '#a2704f'], edge: '#3a2216', width: 16 }, wing: { tint: ['#eadff0', '#ffffff'], edge: '#d4c6df' }, plate: { bg: ['#fff7ea', '#f0dfc0'], border: '#cdb28a', ink: '#4a2e1e' }, hole: 0.43, art: { frame: null, wing: null } };
