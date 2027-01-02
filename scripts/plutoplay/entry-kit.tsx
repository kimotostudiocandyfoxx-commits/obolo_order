// QA harness (not shipped): /lab/plaza-kit without Next, for e2e/plaza-kit.spec.ts in Pluto's words and colours (PLAZA_PLANET=pluto)
import { createRoot } from 'react-dom/client';
import Page from '@/app/lab/plaza-kit/page';
createRoot(document.getElementById('root')!).render(<Page />);
