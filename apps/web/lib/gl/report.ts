import { uaFamily, type UaFamily } from './support';

/**
 * 3D failure events, counted so the REAL failure rate can be measured after the release. There is no client logging backend in the app yet (nothing to reuse in lib/api), so this is only the thin hook:
 * the event is handed to a sink the host registers (`setGlSink`, e.g. the future cloud-log poster) and is also fired as a DOM `CustomEvent('obolo:gl', { detail })`. Nothing is sent anywhere by this module.
 *
 * Events (design/spec/moon-core/TEMPLE-START.md, "3D failures"):
 *   gl_unsupported   the capability check said no       reason: no_canvas | no_webgl | no_webgl2 | small_texture
 *   gl_init_fail     the 3D world threw while starting  reason: world_throw
 *   gl_context_lost  the WebGL context was lost         reason: n1 | n2  (the second one ends in the notice)
 *   gl_asset_fail    a needed file did not load, 3 times  reason: asset
 * Fields: { event, reason, ua: UaFamily, screen }. NO user id, name, birth, IP, full user agent, URL or timing. `screen` = the screen's own short name ('templestart').
 */
export type GlEventName = 'gl_unsupported' | 'gl_init_fail' | 'gl_context_lost' | 'gl_asset_fail';
export type GlEvent = { event: GlEventName; reason: string; ua: UaFamily; screen: string };
let sink: ((e: GlEvent) => void) | null = null;
export const setGlSink = (f: ((e: GlEvent) => void) | null) => { sink = f; };
export function buildGlEvent(event: GlEventName, reason: string, screen: string, ua?: string | null): GlEvent {
  return { event, reason: reason.replace(/[^a-z0-9_]/gi, '').slice(0, 24), ua: uaFamily(ua), screen: screen.replace(/[^a-z0-9_]/gi, '').slice(0, 24) };
}
export function reportGl(event: GlEventName, reason: string, screen: string): GlEvent {
  const e = buildGlEvent(event, reason, screen, typeof navigator === 'undefined' ? null : navigator.userAgent);
  try { sink?.(e); } catch { /* a broken sink never breaks the screen */ }
  try { if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('obolo:gl', { detail: e })); } catch { /* nothing to do */ }
  return e;
}
