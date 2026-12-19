import type { FrameTheme } from '../themes';
import { creamPlate, whiteWing } from './shared';

/** saturn's winged frame theme (one file per planet: components/frame/themes.ts gathers them) */
export const saturn: FrameTheme = { id: 'saturn', label: 'ボイス盤 (土星)', ring: { kind: 'record', palette: ['#e8c468', '#b98a3a', '#6f4a1a', '#d9a94b'], edge: '#3a2410', width: 14 }, wing: whiteWing, plate: creamPlate, hole: 0.43, art: { frame: null, wing: null } };
