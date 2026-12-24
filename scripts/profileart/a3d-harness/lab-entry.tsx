// mounts the real lab component (components/animal3d/Animal3dLab.tsx) outside Next for the offline checks; assets are served from /animal3d/
import { createRoot } from 'react-dom/client';
import { Animal3dLab } from '../../../apps/web/components/animal3d/Animal3dLab';
createRoot(document.getElementById('root')!).render(<Animal3dLab />);
