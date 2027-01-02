// QA harness (not shipped): the Mars lab page without Next, bundled by build.sh.
import { createRoot } from 'react-dom/client';
import MarsLab from '@/components/marsplay/MarsLab';
import { BrushArrival } from '@/components/moon3d/BrushArrival';
createRoot(document.getElementById('root')!).render(<><MarsLab /><BrushArrival planet="mars" /></>);
