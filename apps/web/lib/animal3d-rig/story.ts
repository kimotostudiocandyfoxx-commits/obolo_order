// Story characters that use the same skeleton / gait but are NOT selectable as a profile animal (the profile list stays the 8 of PROFILE_ANIMAL_IDS).
// The fox: no 3D model yet (see ANIMAL-RIG.md "Fox"); fits.json already has a template fit for it, build.mjs rigs it as soon as public/animal3d/fox.glb exists.
export const STORY_CHARACTERS = ['fox'] as const;
export type StoryCharacterId = (typeof STORY_CHARACTERS)[number];
