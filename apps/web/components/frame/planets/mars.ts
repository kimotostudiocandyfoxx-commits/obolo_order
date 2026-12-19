import type { FrameTheme } from '../themes';

/** mars's winged frame theme (one file per planet: components/frame/themes.ts gathers them) */
export const mars: FrameTheme = { id: 'mars', label: 'フィルムの窓 (火星)', ring: { kind: 'film', palette: ['#6a4a3a', '#3a2620', '#1f1410', '#4a3228'], edge: '#140c08', width: 17 }, wing: { tint: ['#f4dccf', '#ffffff'], edge: '#e2c3b4' }, plate: { bg: ['#fff6ee', '#f1dccb'], border: '#c9a58e', ink: '#3a2620' }, hole: 0.43, art: { frame: null, wing: null } };
