/**
 * The brush UI kit (client 2026-12-14: 全惑星のUI・操作感・効果音を本番レベルに、筆のタッチで、その惑星らしく).
 * One kit for every planet so the per-planet polish never invents its own buttons again. See design/quality/kit.md
 * (what each part is for, where it goes) and /lab/brushui (all of it on every planet, phone and iPad).
 */
export { BrushUi, useUiTokens, useUiScale, KIT_CSS } from './BrushUi';
export { InkButton, ScaledStroke, Splash, type InkButtonProps, type InkButtonVariant } from './InkButton';
export { InkIconButton, type InkIconButtonProps } from './InkIconButton';
export { InkChips, type InkChip } from './InkChips';
export { InkPanel, panelMask } from './InkPanel';
export { InkToastHost, inkToast, toastMs } from './InkToast';
export { InkCutIn } from './InkCutIn';
export { InkGoldCutIn, GOLD_PLATE, GOLD_INK } from './InkGoldCutIn';
export { GoldStorm, warmGoldStorm } from './GoldStorm';
export { InkProgress, InkSpinner } from './InkProgress';
export { InkCoach } from './InkCoach';
export { InkTransition } from './InkTransition';
export { InkStroke, InkSprite, strokeLayers } from './InkStroke';
export { useInkGesture, type InkGestureHandlers } from './useInkGesture';
export { playSe, preloadSe, BRUSHUI_SE, type BrushSe } from '@/lib/brushui/sound';
export { haptic } from '@/lib/brushui/haptics';
export { uiTokens, type UiPlanet, type UiTokens } from '@/lib/brushui/tokens';
