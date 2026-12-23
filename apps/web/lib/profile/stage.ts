import type { ReactNode } from 'react';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { RobeStyle } from '@/lib/memberColor/robeRecolour';
import type { EarId } from './ears';
import type { GlassesId } from './glasses';

/**
 * The STAGE interface (owner 2026-12-22): the visual top area of the profile flow (the floating mirror, the summon-pad shell, the hologram figure, the big animal,
 * the rotating colour figures) is a separate, swappable component from the CONTROLS (swipe rows, buttons) and the flow state / data layer.
 * The stage gets PLAIN PROPS only and reports back through three events; the controls and the state know nothing about how it renders.
 * Default implementation: components/profile/Stage2D.tsx (2D art). A 3D scene (the figure standing on the summon-pad shell) can replace it by implementing the same props:
 * `<ProfileFlow Stage={Stage3D} />`. Layout rule: stage on top, controls at the bottom.
 */
/** the state of the photo -> figure generation: idle (nothing taken) > captured (the picture is in the mirror) > generating (shell closed, waiting loop) > ready (the figure is there) | failed (gentle retry) */
export type PhotoState = 'idle' | 'captured' | 'generating' | 'ready' | 'failed';
export type StageStep = 'photo' | 'animal' | 'colour' | 'confirm' | 'done';
export type StageProps = {
  step: StageStep;
  /** the chosen animal (the ears; also the big picture on the animal step) */
  animal: EarId | null;
  /** the chosen member colour ("結社の色") and robe style */
  colour: MemberColorId | null;
  robe: RobeStyle;
  /** the standard sunglasses (default 'round') */
  glasses: GlassesId | null;
  /** the colours in the order the colour step rotates through them */
  colours: readonly MemberColorId[];
  photo: { state: PhotoState; /** the picture, memory only (an object URL); null once absorbed / discarded */ url: string | null; /** ms epoch the current `generating` wait began (the waiting picture's elapsed clock; the stage falls back to its own clock when absent) */ startedAt?: number | null };
  /** the member's own GENERATED figure (stage 2B; the finished 512x768 webp), present once `photo.state` is 'ready'. Optional and additive: a stage that ignores it keeps working (ProfileFlow also provides it through `GeneratedFigureCtx`, which the shared `Figure` component reads) */
  figureUrl?: string | null;
  /** the animals the animal step offers (the ear mirrors), in order */
  animals?: readonly EarId[];
  /** the animal step: the member swiped to another mirror */
  onPickAnimal?: (id: EarId) => void;
  /** the mirror (or the shutter mark) was tapped: take the photo */
  onShutter: () => void;
  /** the colour step was swiped: +1 = the next colour comes forward, -1 = the previous */
  onRotate: (delta: -1 | 1) => void;
  /** the animal step's look: 'mirrors' (DEFAULT, owner 2026-12-22) = a carousel of whole pre-made mirrors, one per animal, the mirrors themselves are the selector; 'holo' = the cloud mirror stays and hologram ears change on it; 'big' = the chosen animal drawn big (lab flags ?animalstage=) */
  animalStage?: 'mirrors' | 'holo' | 'big';
  /** why the generation failed, in two groups: 'photo' = the picture was unusable, 'other' = anything else (the failed screen words it; default 'other') */
  failKind?: 'photo' | 'other';
  /** generation failed and the member asked again (the failed screen's ONE button) */
  onRetry: () => void;
  /** (Stage 2C, optional, backward compatible) the stage shows the LIVE front camera in the mirror and hands the shot over as a file (memory only, never stored / uploaded); without it, or when the camera is denied, a tap calls onShutter (file input) */
  onCapture?: (file: File) => void;
  /** (optional) the photo step with a picture: a tap on the mirror asks to take it again (frees the picture); without it a tap calls onShutter */
  onRetake?: () => void;
  /** (optional) the small shutter mark under the mirror was tapped: the number goes up by one each time (the stage takes the shot) */
  shutterTick?: number;
};
export type StageComponent = (props: StageProps) => ReactNode;
