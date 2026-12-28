// mounts the real lab component (components/chat3d/Chat3dLab.tsx) outside Next for the offline checks; assets are served from /animal3d /human3d /chat3d
import { createRoot } from 'react-dom/client';
import { Chat3dLab } from '../../apps/web/components/chat3d/Chat3dLab';
createRoot(document.getElementById('root')!).render(<Chat3dLab />);
