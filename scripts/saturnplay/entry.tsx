// QA harness (not shipped): the lab page without Next, bundled by build.sh.
import { createRoot } from 'react-dom/client';
import SaturnLab from '@/components/saturn/SaturnLab';
createRoot(document.getElementById('root')!).render(<SaturnLab />);
