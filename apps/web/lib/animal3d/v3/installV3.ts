// ?animalv3=1: the v3 bare-face bodies (public/animal3d-v3/<a>.*) with the code-built glasses and the face picture hung on the head bone; setStyle keeps them in step. Off by default until the owner approves; the current animals are untouched.
import type { AvatarModel } from '@/lib/avatar/load';
import type { V3AnimalId } from './animalFace';
import { attachFaceV3, type V3Face } from './faceV3';

export type V3Avatar = AvatarModel & { v3?: V3Face };
/** hangs the parts on an avatar of a v3 body; resolves when the glasses are on and the first face picture is drawn */
export async function installV3(model: AvatarModel): Promise<void> {
  if (typeof document === 'undefined') return; const face = await attachFaceV3(model, model.animal as V3AnimalId); (model as V3Avatar).v3 = face;
  const orig = model.setStyle; model.setStyle = async (c, l, r) => { await Promise.all([orig.call(model, c, l, r), face.setLook(l ?? null, c)]); };
  const od = model.dispose; model.dispose = () => { face.dispose(); od.call(model); }; await face.setLook(model.style.look, model.style.colour);
}
