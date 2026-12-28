'use client';

import dynamic from 'next/dynamic';

/** Animal hair / wigs (kazari) try-on: /lab/animalhair?animal=cat&style=bob&hair=chestnut&color=sakura&look=soft&view=35. See design/spec/moon-core/ANIMAL-HAIR-3D.md */
const AnimalHairLab = dynamic(() => import('@/components/animal3d/AnimalHairLab').then((m) => m.AnimalHairLab), { ssr: false });

export default function AnimalHairPage() {
  return <AnimalHairLab />;
}
