// QA harness for the animal plaza (components/meadow/animalPlaza.ts): mounts the real MeadowCanvas in a bare page (no Next). ?planet=jupiter|mercury ?animalplaza=1|0 ?animal=&colour=&look=
// window.__meadowManual = true -> the loop is driven by __meadow.step(dt) (fixed step). Bundled by scratchpad/bundle.sh, driven by scratchpad/plaza.mjs.
import { createRoot } from 'react-dom/client';
import { useRef } from 'react';
import { MeadowCanvas } from '@/components/meadow/MeadowCanvas';
import { setCurrentPlanet } from '@/lib/planet/current';
import { MOON_DEST } from '@/lib/moon3d/destinations';
import { eightPushed, startMeadow, type MeadowInput } from '@/lib/meadow/world';
(window as unknown as { __meadowManual: boolean }).__meadowManual = new URLSearchParams(location.search).get('manual') !== '0';
setCurrentPlanet(new URLSearchParams(location.search).get('planet') ?? 'jupiter');
function App() {
  const st = useRef(startMeadow(eightPushed([]))).current; st.speedMul = 1;
  const inp = useRef<MeadowInput>({ hold: false, dx: 0, dz: 0, amt: 0 });
  (window as unknown as { __inp: unknown; __st: unknown }).__inp = inp.current; (window as unknown as { __st: unknown }).__st = st;
  return <div style={{ position: 'fixed', inset: 0 }}><MeadowCanvas st={st} inp={inp} selfMini={2} member="p2" onView={(v) => { (window as unknown as { __view: unknown }).__view = v; }} /></div>;
}
(window as unknown as { __moonDest: unknown }).__moonDest = MOON_DEST;
document.body.style.margin = '0';
createRoot(document.body.appendChild(document.createElement('div'))).render(<App />);
