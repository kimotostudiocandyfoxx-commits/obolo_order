// QA harness (not shipped): the Pluto lab page without Next, bundled by build.sh. ?followers=1 shows Bati and Bluena as on the real page.
import { createRoot } from 'react-dom/client';
import PlutoLab from '@/components/pluto/PlutoLab';
import { PlanetFollowers } from '@/components/follower/PlanetFollowers';
createRoot(document.getElementById('root')!).render(<PlutoLab followers={(anchor, hidden) => <PlanetFollowers scene="pluto" hidden={hidden} anchor={() => anchor.current?.() ?? null} />} />);
