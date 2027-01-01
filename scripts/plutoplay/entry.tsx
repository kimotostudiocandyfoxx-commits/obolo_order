// QA harness (not shipped): the Pluto lab page without Next, bundled by build.sh.
import { createRoot } from 'react-dom/client';
import PlutoLab from '@/components/pluto/PlutoLab';
createRoot(document.getElementById('root')!).render(<PlutoLab />);
