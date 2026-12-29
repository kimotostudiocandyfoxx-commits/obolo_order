// Phase C: load one default-profile animal (public/animal3d/<animal>.glb + masks + look overlays) and switch member colour / look without rebuilding.
// THIN WRAPPER since W1-a: the one shared loader lives in `lib/avatar/load.ts` (prototype cache, own skeleton + material per instance, setStyle(colour, look, robe?)). The old names stay so the fitting room and the labs keep working.
// Model convention (scripts/profileart/a3d-process.mjs): ONE mesh, feet on y = 0, 1.0 unit tall (the hero-length unit: scale the group to the plaza's figure height), centred on x/z, facing +z.
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import { ANIMAL3D_BASE, loadAvatarModel, type AvatarModel } from '@/lib/avatar/load';

export { ANIMAL3D_BASE };
/** the old name of an avatar model (same object: root, material, setStyle, triangles, rig, play / setMoveSpeed / update / emote, dispose) */
export type Animal3d = AvatarModel;
export const loadAnimal3d = (animal: ProfileAnimalId, base: string = ANIMAL3D_BASE): Promise<Animal3d> => loadAvatarModel(animal, { base });
