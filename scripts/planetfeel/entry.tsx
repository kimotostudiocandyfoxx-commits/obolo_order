// QA harness (not shipped): one planet's lab page without Next, bundled by build.mjs. PLANET is replaced at build time, so a bundle holds only the planet it shows.
import { createRoot } from 'react-dom/client';
declare const PLANET: string;
const show = (C: React.ComponentType) => createRoot(document.getElementById('root')!).render(<C />);
async function main() {
  (window as unknown as { __facts: unknown }).__facts = await (await import('./facts')).factsOf(PLANET);
  if (PLANET === 'jupiter' || PLANET === 'mercury') {
    (window as unknown as { __meadowManual: boolean }).__meadowManual = true;
    (await import('@/lib/planet/current')).setCurrentPlanet(PLANET);
    show((await import('@/components/meadow/MeadowLab')).MeadowLab);
  } else if (PLANET === 'saturn') show((await import('@/components/saturn/SaturnLab')).default);
  else if (PLANET === 'venus') show((await import('@/components/venus/VenusLab')).default);
  else if (PLANET === 'mars') show((await import('@/components/marsplay/MarsLab')).default);
  else if (PLANET === 'uranus') show((await import('@/components/uranusBalloon/UranusLab')).default);
  else if (PLANET === 'neptune') show((await import('@/components/neptune/NeptuneLab')).default);
  else show((await import('@/components/pluto/PlutoLab')).default);
}
void main();
