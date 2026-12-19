import type { FrameTheme } from '../themes';

/**
 * Venus (radio shows): a placeholder radio-dial ring (tick marks round the dial and small radio-wave arcs on top), drawn until its
 * art lands (all-planets plan P5). Warm cream / rose, white wings.
 */
export const venus: FrameTheme = { id: 'venus', label: 'ラジオのダイヤル (金星)', ring: { kind: 'dial', palette: ['#ffe3c8', '#f2b48e', '#c97a5e', '#f6c9a6'], edge: '#7a4232', width: 15 }, wing: { tint: ['#f6e3e8', '#ffffff'], edge: '#e6c9d2' }, plate: { bg: ['#fff8f1', '#f6e0d0'], border: '#d9ad94', ink: '#5a2e22' }, hole: 0.43, art: { frame: null, wing: null } };
