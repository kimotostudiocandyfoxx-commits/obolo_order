import { createPlanetMini } from '../../../apps/web/components/lab/planetmini/scene';
const c = document.createElement('canvas');
c.style.width = innerWidth + 'px'; c.style.height = innerHeight + 'px'; c.width = innerWidth; c.height = innerHeight;
document.body.appendChild(c);
const q = new URLSearchParams(location.search);
const api = createPlanetMini(c, JSON.parse(q.get('s') || '{}'));
(window as any).pm = api;
api.ready.then(() => ((window as any).__ready = true)).catch((e) => ((window as any).__err = String(e)));
