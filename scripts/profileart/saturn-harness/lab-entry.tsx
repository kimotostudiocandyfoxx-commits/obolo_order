// mounts the real lab component (components/lab/saturn/SaturnAssetsLab.tsx) outside Next for the offline renders; assets come from /saturn/ and /animal3d/ (symlinks in the served dir)
import { createRoot } from 'react-dom/client';
import SaturnAssetsLab from '../../../apps/web/components/lab/saturn/SaturnAssetsLab';
createRoot(document.getElementById('root')!).render(<SaturnAssetsLab />);
