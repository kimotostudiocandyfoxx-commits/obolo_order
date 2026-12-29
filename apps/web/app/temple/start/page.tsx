import { StartEntry } from '@/components/temple/StartEntry';

/** /temple/start: the REAL start of the story (login -> gate -> MONBAN's reception -> hall -> fitting room -> rocket -> the Moon) for a new member, its resume, and the fitting-room revisit with ?revisit=1 (「きがえる」). Design: design/spec/moon-core/TEMPLE-START.md section 19. */
export const metadata = { title: 'はじまり' };
export default function StartPage() { return <StartEntry />; }
