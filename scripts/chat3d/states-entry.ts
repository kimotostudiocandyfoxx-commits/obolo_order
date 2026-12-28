// harness: window.__s.show(kind, state, {preset, px, yaw, pose}) -> renders one avatar with a mouth state and returns a PNG data URL; window.__s.info()
import { SharedRenderer, PRESETS } from '../../apps/web/lib/chat3d/sharedRenderer';
import { loadAvatar, type Avatar } from '../../apps/web/lib/chat3d/avatar';
import type { MouthState } from '../../apps/web/lib/chat3d/mouth';
const q = new URLSearchParams(location.search); const W = +(q.get('w') ?? 512);
const sr = new SharedRenderer(W, W); document.body.style.margin = '0'; document.body.style.background = q.get('bg') ?? '#f3ecd9';
const cache = new Map<string, Avatar>();
(window as unknown as { __s: unknown }).__s = {
  ready: true,
  async show(kind: string, color: string, state: MouthState, o: { preset?: keyof typeof PRESETS; px?: number; yaw?: number; skin?: number } = {}) {
    const k = `${kind}-${color}-${o.skin ?? ''}`; let a = cache.get(k); if (!a) { a = await loadAvatar({ kind: kind as 'dog', color: color as 'sakura', skin: o.skin }); const f = sr.measureFill(a); (window as unknown as { __fill: Record<string, unknown> }).__fill = { ...((window as unknown as { __fill?: Record<string, unknown> }).__fill ?? {}), [k]: f?.map((x) => Math.round(x * 255)) }; cache.set(k, a); }
    a.freeze(state); a.root.rotation.y = ((o.yaw ?? 0) * Math.PI) / 180;
    const c = sr.snapshot(a, o.preset ?? 'head', o.px ?? 360, q.get('bg') ?? '#f3ecd9'); return c.toDataURL('image/png');
  },
  info: () => ({ ...sr.info() }),
};
