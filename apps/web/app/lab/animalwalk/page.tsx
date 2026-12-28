'use client';

import dynamic from 'next/dynamic';

/** The rigged animals walking (skeleton + procedural gait): /lab/animalwalk?animal=dog&color=ruri&clip=auto&speed=1&cam=side. See design/spec/moon-core/ANIMAL-RIG.md */
const AnimalWalkLab = dynamic(() => import('@/components/animalwalk/AnimalWalkLab').then((m) => m.AnimalWalkLab), { ssr: false });

export default function AnimalWalkPage() {
  return <AnimalWalkLab />;
}
