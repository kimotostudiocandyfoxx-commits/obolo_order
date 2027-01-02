// QA harness (not shipped): the Mars lab page without Next, bundled by build.sh.
import { createRoot } from 'react-dom/client';
import MarsLab from '@/components/marsplay/MarsLab';
createRoot(document.getElementById('root')!).render(<MarsLab />);
