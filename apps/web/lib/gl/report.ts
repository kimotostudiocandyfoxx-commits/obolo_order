import { browserGlSender } from './beacon';
import { uaFamily, type UaFamily } from './support';

/**
 * 3D failure events, counted so the REAL failure rate can be measured after the release. The event is handed to the sink (`setGlSink`, default = the beacon to the core) and is also fired as a DOM `CustomEvent('obolo:gl', { detail })`. The built-in sink (lib/gl/beacon.ts) posts the event to the core (design/spec/moon-core/GL-TELEMETRY.md).
 *
 * Events (design/spec/moon-core/TEMPLE-START.md, "3D failures"):
 *   gl_unsupported   the capability check said no       reason: no_canvas | no_webgl | no_webgl2 | small_texture
 *   gl_init_fail     the 3D world threw while starting  reason: world_throw
 *   gl_context_lost  the WebGL context was lost         reason: n1 | n2  (the second one ends in the notice)
 *   gl_asset_fail    a needed file did not load, 3 times  reason: asset
 *   gl_ok            the 3D screen started fine (the DENOMINATOR of the failure share)  reason: ok. Call `reportGlOk(screen)` once when a 3D screen is up.
 * Fields: { event, reason, ua: UaFamily, screen }. NO user id, name, birth, IP, full user agent, URL or timing. `screen` = the screen's own short name ('templestart').
 */
export type GlEventName = 'gl_unsupported' | 'gl_init_fail' | 'gl_context_lost' | 'gl_asset_fail' | 'gl_ok';
export type GlEvent = { event: GlEventName; reason: string; ua: UaFamily; screen: string };
type Sink = (e: GlEvent) => void;
/** undefined = nobody chose: the built-in beacon to the core is used (lib/gl/beacon.ts; off when the build has no core URL). `setGlSink(null)` turns sending off; `setGlSink(fn)` replaces it (tests). */
let sink: Sink | null | undefined;
let defaultSink: Sink | null | undefined;
export const setGlSink = (f: Sink | null) => { sink = f; };
export const resetGlSink = () => { sink = undefined; defaultSink = undefined; };
const activeSink = (): Sink | null => (sink !== undefined ? sink : (defaultSink ??= browserGlSender()));
export function buildGlEvent(event: GlEventName, reason: string, screen: string, ua?: string | null): GlEvent {
  return { event, reason: reason.replace(/[^a-z0-9_]/gi, '').slice(0, 24), ua: uaFamily(ua), screen: screen.replace(/[^a-z0-9_]/gi, '').slice(0, 24) };
}
export function reportGl(event: GlEventName, reason: string, screen: string): GlEvent {
  const e = buildGlEvent(event, reason, screen, typeof navigator === 'undefined' ? null : navigator.userAgent);
  try { activeSink()?.(e); } catch { /* a broken sink never breaks the screen */ }
  try { if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('obolo:gl', { detail: e })); } catch { /* nothing to do */ }
  return e;
}
/** the 3D screen came up: the denominator of the failure share (one event per tab session per screen; see beacon.ts) */
export const reportGlOk = (screen: string): GlEvent => reportGl('gl_ok', 'ok', screen);
