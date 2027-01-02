// QA harness (not shipped): the My Uranus lab page without Next, bundled by build.sh.
import { createRoot } from 'react-dom/client';
import UranusLab from '@/components/uranusBalloon/UranusLab';
createRoot(document.getElementById('root')!).render(<UranusLab />);
