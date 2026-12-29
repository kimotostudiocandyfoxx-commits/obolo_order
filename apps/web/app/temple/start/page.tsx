import { StartEntry } from '@/components/temple/StartEntry';
import { BrushArrival } from '@/components/moon3d/BrushArrival';

/** /temple/start: the REAL start of the story (login -> gate -> MONBAN's reception -> hall -> fitting room -> rocket -> the Moon) for a new member, its resume, and the fitting-room revisit with ?revisit=1 (「きがえる」). Design: design/spec/moon-core/TEMPLE-START.md section 21. */
export const metadata = { title: 'はじまり' };
export default function StartPage() { return <><BrushArrival planet="earth" /><StartEntry /></>; }
