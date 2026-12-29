import { EnterApp } from '@/components/enter/EnterApp';
import { BrushArrival } from '@/components/moon3d/BrushArrival';

/** /enter: the front door of the new world (the Moon plaza on the real core). Stable member address; becomes the site's front door when NEXT_PUBLIC_NEW_WORLD=1 (lib/core/newWorld.ts). */
/** (the rocket from Jupiter / the Earth hands over with a brush cover: BrushArrival lifts it; it does nothing without that flag) */
export default function EnterPage() { return <><BrushArrival planet="moon" /><EnterApp /></>; }
