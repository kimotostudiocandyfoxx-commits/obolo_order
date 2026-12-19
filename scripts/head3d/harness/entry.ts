// Lab scene + the e2e heads registered at run time (scripts/head3d/cap.mjs). ?s=<state json>&extra=<members.json url>
import { createPlanetMini, registerMembers } from '../../../apps/web/components/lab/planetmini/scene';
const q = new URLSearchParams(location.search);
const extra = q.get('extra');
if (extra) {
  const j = await (await fetch(extra)).json();
  registerMembers(j.members, j.meta);
}
const c = document.createElement('canvas');
c.style.width = innerWidth + 'px'; c.style.height = innerHeight + 'px'; c.width = innerWidth; c.height = innerHeight;
document.body.appendChild(c);
const api = createPlanetMini(c, JSON.parse(q.get('s') || '{}'));
(window as any).pm = api;
api.ready.then(() => ((window as any).__ready = true)).catch((e) => ((window as any).__err = String(e)));
