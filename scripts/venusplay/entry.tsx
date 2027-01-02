// QA harness (not shipped): the Venus lab page without Next, bundled by build.sh.
import { createRoot } from 'react-dom/client';
import { PlanetFollowers } from '@/components/follower/PlanetFollowers';
import VenusLab from '@/components/venus/VenusLab';
createRoot(document.getElementById('root')!).render(<VenusLab followers={(anchor, hidden) => (anchor ? <PlanetFollowers scene="venus" anchor={() => anchor.current?.() ?? null} hidden={hidden} /> : <PlanetFollowers scene="room" />)} />);
