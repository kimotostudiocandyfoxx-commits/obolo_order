/** REBUILD v3 animals (design/spec/moon-core/ANIMAL-RIG.md): public/animal3d-v3/<animal>.*, all nine; `?animalv3=1` turns them on, off until the owner approves. To switch everybody over: ANIMAL3D_V3_DEFAULT = true (`?animalv3=0` then shows the former bodies) */
export const ANIMAL3D_V3_DEFAULT: boolean = false;
export const animalV3On = (): boolean => { if (typeof location === 'undefined') return false; const m = /[?&]animalv3=([01])(&|$)/.exec(location.search ?? ''); return m ? m[1] === '1' : ANIMAL3D_V3_DEFAULT; };
