/**
 * The shared stage (client 2026-12-06, step 2): the parts Mars's theater was made of, for every planet's place.
 * The planet's look and words: lib/player/stage.ts (STAGE).
 *  - Warp: the camera dives from the tapped figure into the place's light (and back out)
 *  - useFullscreen / useChrome / FullscreenChrome / FullscreenLine / BlurFill: the item over the whole screen
 *  - EndCard: THE END · 〔次の…〕 (by itself after 5 s) · 〔もう一度〕 · 〔この人の〇〇へ〕 · 〔もどる〕
 *  - IdleScreen / Leader / PlaceholderPoster: never a black screen; the 3·2·1 before an item; an empty frame
 *  - Preload / usePlaceAmbience: the next item loading early; the place's air
 * The kept media elements that iPhone unlocks with the first tap: ../PooledMedia and lib/player/mediaPool.
 */
export { Warp, warpFromEl, type WarpFrom } from "./Warp";
export { BlurFill, FullscreenChrome, FullscreenLine, stageScale, useChrome, useFinePointer, useFullscreen, useStageScale, type UpNextItem } from "./fullscreen";
export { EndCard, END_NEXT_MS, IdleScreen, Leader, LEADER_MS, PlaceholderPoster, SCREEN_KEYFRAMES } from "./screens";
export { Preload, usePlaceAmbience } from "./media";
export { RoomBackdrop, coverBox, areaInCover, type BackdropArea } from "./RoomBackdrop";
export { PooledMedia } from "../PooledMedia";
export { WhereChip, type WherePlanet } from "./WhereChip";
export { AnimeCutIn } from './AnimeCutIn';
