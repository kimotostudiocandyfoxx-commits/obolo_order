// The Saturn props (trike body, gramophone house, mic cottage) are ONE mesh / ONE material each. The glTF material is swapped for a Lambert on the SAME texture: the app renders display-referred (outputColorSpace Linear,
// raw-sRGB textures, like the animal material), the Tripo texture already carries soft baked shading, so the lights only add a gentle form.
import * as THREE from 'three';

export function propMaterial(src: THREE.Material): THREE.MeshLambertMaterial {
  const map = (src as THREE.MeshStandardMaterial).map ?? null; if (map) { map.colorSpace = THREE.NoColorSpace; map.anisotropy = 4; }
  return new THREE.MeshLambertMaterial({ map });
}
