// QA harness (not shipped): the Bati comparison page without Next, bundled by build.sh with ENTRY=entry-cmp.tsx.
import { createRoot } from 'react-dom/client';
import BatiCompare from '@/components/venus/BatiCompare';
createRoot(document.getElementById('root')!).render(<BatiCompare />);
