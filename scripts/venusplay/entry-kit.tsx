// QA harness (not shipped): the shared plaza-kit page without Next, for e2e/plaza-kit.spec.ts with PLAZA_PLANET=venus (serve: scripts/venusplay/kit-serve.py).
import { createRoot } from 'react-dom/client';
import Page from '@/app/lab/plaza-kit/page';
createRoot(document.getElementById('root')!).render(<Page />);
