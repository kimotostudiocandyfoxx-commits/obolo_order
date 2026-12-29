import { TempleScene } from '@/components/temple/TempleScene';
import { BrushArrival } from '@/components/moon3d/BrushArrival';

/** /temple: the Temple on Earth (地球の神殿), the secret society's hall: invite friends, mana, rules. A member-only place (the front door's rules); the hall is a 3D scene like the Moon plaza. */
export const metadata = { title: 'ほんぶ' };
/** the Moon's rocket (2026-12-29) can fly to the Earth: BrushArrival lifts the cover it leaves (does nothing without the Moon's flag) */
export default function TemplePage() { return <><BrushArrival planet="earth" /><TempleScene /></>; }
