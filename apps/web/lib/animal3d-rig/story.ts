// Story characters that use the same skeleton / gait but are NOT selectable as a profile animal (the profile list stays the 8 of PROFILE_ANIMAL_IDS).
// The fox (owner's first candidate g14-fox, see PROFILE-3D.md "Fox" / ANIMAL-RIG.md "Fox"): public/animal3d/fox.glb + masks, rigged by build.mjs with the fit in fits.json (3 bone bushy tail, ears). Not selectable in the profile.
export const STORY_CHARACTERS = ['fox'] as const;
export type StoryCharacterId = (typeof STORY_CHARACTERS)[number];
