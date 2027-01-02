// QA harness (not shipped): the Neptune lab page without Next, bundled by build.sh.
import { createRoot } from 'react-dom/client';
import NeptuneLab from '@/components/neptune/NeptuneLab';
createRoot(document.getElementById('root')!).render(<NeptuneLab />);
