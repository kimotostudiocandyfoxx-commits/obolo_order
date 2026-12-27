// mounts the real lab component (components/human3d/Human3dLab.tsx) outside Next for the offline checks; assets are served from /human3d/
import { createRoot } from 'react-dom/client';
import { Human3dLab } from '../../../apps/web/components/human3d/Human3dLab';
createRoot(document.getElementById('root')!).render(<Human3dLab />);
