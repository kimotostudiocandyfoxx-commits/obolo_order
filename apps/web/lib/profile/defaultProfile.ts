/**
 * Default profile (design/spec/moon-core/PROFILE-DEFAULT.md): the 8 choosable animals (the older 12-face list in animals.ts is the photo-less placeholder set). Fox is the story's special character and is NOT one of them.
 * Each animal = one base image (robe in its own source colour) + one region map (same size, one id per pixel, see REGION_IDS) recoloured by palette.
 */
export const PROFILE_ANIMAL_IDS = ['dog', 'cat', 'rabbit', 'sheep', 'wolf', 'deer', 'hamster', 'koala'] as const;
export type ProfileAnimalId = (typeof PROFILE_ANIMAL_IDS)[number];
export const isProfileAnimalId = (s: unknown): s is ProfileAnimalId => typeof s === 'string' && (PROFILE_ANIMAL_IDS as readonly string[]).includes(s);

/** region ids in the region map (value = R channel decode: id = round((R - 20) / 26); 0 = fixed: fur, sunglasses, clasp, trousers, white boots, outline) */
export const REGION_NAMES = ['fixed', 'robe', 'trim', 'boot', 'ear', 'forehead', 'cheek', 'blush', 'tail'] as const;
export type RegionName = (typeof REGION_NAMES)[number];
export type TintRegionName = Exclude<RegionName, 'fixed'>;
export const TINT_REGIONS: readonly TintRegionName[] = REGION_NAMES.slice(1) as TintRegionName[];
export const regionIdOf = (n: RegionName) => REGION_NAMES.indexOf(n);

/** repo-relative sources (design art, not shipped yet; the shipped copies will be resized webp under public/ later) */
export const PROFILE_ANIMAL_SOURCES: Record<ProfileAnimalId, { image: string; sourceColour: string; note: string }> = {
  dog: { image: 'design/concepts/animal-robe/final-set12/g12-dog3.webp', sourceColour: 'wakaba', note: 'D3' },
  cat: { image: 'design/concepts/animal-robe/final-set12/g12-cat.webp', sourceColour: 'fuji', note: 'C3' },
  rabbit: { image: 'design/concepts/animal-robe/final-set9/f9-rabbit.webp', sourceColour: 'sakura', note: '' },
  sheep: { image: 'design/concepts/animal-robe/final-set12/g12-sheep.webp', sourceColour: 'coral', note: '' },
  wolf: { image: 'design/concepts/animal-robe/final-set9/f9-wolf-R.webp', sourceColour: 'ruri', note: '' },
  deer: { image: 'design/concepts/animal-robe/final-set12/g12-deer.webp', sourceColour: 'mint', note: '' },
  hamster: { image: 'design/concepts/animal-robe/final-set12/g15-hamster-H1.webp', sourceColour: 'tamago', note: 'H1 golden hamster (replaced the mouse, owner decision)' },
  koala: { image: 'design/concepts/animal-robe/final-set12/g12-koala.webp', sourceColour: 'sky', note: '' },
};
