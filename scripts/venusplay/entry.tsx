// QA harness (not shipped): the Venus lab page without Next, bundled by build.sh.
import { createRoot } from 'react-dom/client';
import VenusLab from '@/components/venus/VenusLab';
createRoot(document.getElementById('root')!).render(<VenusLab />);
