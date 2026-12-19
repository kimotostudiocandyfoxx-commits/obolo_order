import type { FrameTheme } from '../themes';

/** uranus's winged frame theme (one file per planet: components/frame/themes.ts gathers them) */
export const uranus: FrameTheme = { id: 'uranus', label: '看板の円 (天王星)', ring: { kind: 'sign', palette: ['#9fd6e6', '#5fb0c9', '#3a86a3', '#7cc3d8'], edge: '#24607a', width: 15 }, wing: { tint: ['#d9eef5', '#ffffff'], edge: '#bcdce8' }, plate: { bg: ['#fffaf0', '#efe4cc'], border: '#a9c4cc', ink: '#24506a' }, hole: 0.435, art: { frame: null, wing: null } };
