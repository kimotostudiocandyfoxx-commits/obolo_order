/** a coarse device label from the User-Agent ("iPad / Safari"): shown in the member's own session list, so they can tell their devices apart. Never the raw header. */
export function deviceLabel(ua: string | string[] | undefined): string | null {
  const s = Array.isArray(ua) ? ua[0] : ua;
  if (!s) return null;
  const os = /iPad/.test(s) ? 'iPad' : /iPhone|iPod/.test(s) ? 'iPhone' : /Android/.test(s) ? 'Android' : /Macintosh|Mac OS X/.test(s) ? 'Mac' : /Windows/.test(s) ? 'Windows' : /Linux/.test(s) ? 'Linux' : null;
  const br = /Edg\//.test(s) ? 'Edge' : /OPR\/|Opera/.test(s) ? 'Opera' : /Firefox\/|FxiOS/.test(s) ? 'Firefox' : /Chrome\/|CriOS/.test(s) ? 'Chrome' : /Safari\//.test(s) ? 'Safari' : null;
  const l = [os, br].filter(Boolean).join(' / ');
  return l || null;
}
