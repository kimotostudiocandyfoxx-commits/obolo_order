// ?animalv3=1 (pilot animals only): attach the code-built glasses + face decals to a loaded avatar and keep the decal look / tint in step with setStyle. Off by default; the current animals stay as they are.
import type { AvatarModel } from '@/lib/avatar/load';
import { MEMBER_COLORS } from '@/lib/planet/memberColor';
import { FACE_TABLE, V3_PILOT, animalV3On } from './animalFace';
import { attachFaceV3, type V3Face, type V3Look } from './faceV3';

export type V3Avatar = AvatarModel & { v3?: V3Face };
export async function installV3(model: AvatarModel): Promise<void> {
  const a = model.animal; if (!animalV3On() || !V3_PILOT.has(a) || typeof document === 'undefined') return;
  const spec = FACE_TABLE[a]; const face = attachFaceV3(model, a, { bench: !!spec.bench, look: 'soft' }); (model as V3Avatar).v3 = face;
  const apply = () => { const look: V3Look = model.style.look === 'normal' || model.style.look === 'bold' ? model.style.look : 'soft'; face.setLook(look, MEMBER_COLORS[model.style.colour]?.hex); };
  const orig = model.setStyle.bind(model); model.setStyle = async (c, l, r) => { await orig(c, l, r); apply(); }; apply();
  const od = model.dispose.bind(model); model.dispose = () => { face.dispose(); od(); };
}
