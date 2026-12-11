/**
 * The member's voice on ElevenLabs (M-R470: the voice seed's clone, made only after joining and only when they choose it).
 * Its name carries the member's whole id, so an account's voices can be found and removed exactly — none of anyone else's.
 */
export const ELEVENLABS_API = 'https://api.elevenlabs.io';

/** the name a member's seed voice gets on ElevenLabs */
export const seedVoiceName = (userId: string): string => `obolo-${userId}-seed`;

type Fetch = typeof fetch;

/**
 * client 2026-12-11: when an account is deleted, its voice on ElevenLabs goes too. Finds the voices named for this member
 * (the seed's, and any 半月編 temporary one still there: `obolo-{id}-tmp-…`) and deletes each; returns how many went. No
 * key, or nothing there: 0. Never throws (the account's own deletion goes on).
 */
export async function deleteSeedVoices(key: string | undefined, userId: string, f: Fetch = fetch): Promise<number> {
  if (!key) return 0;
  const name = seedVoiceName(userId);
  const mine = `obolo-${userId}-`;
  try {
    const res = await f(`${ELEVENLABS_API}/v2/voices?search=${encodeURIComponent(mine)}&page_size=100`, { headers: { 'xi-api-key': key } });
    if (!res.ok) return 0;
    const j = (await res.json()) as { voices?: { voice_id?: string; name?: string }[] };
    let n = 0;
    for (const v of j.voices ?? []) {
      if (!v.voice_id || !(v.name === name || v.name?.startsWith(`${mine}tmp-`))) continue;
      const del = await f(`${ELEVENLABS_API}/v1/voices/${encodeURIComponent(v.voice_id)}`, { method: 'DELETE', headers: { 'xi-api-key': key } });
      if (del.ok) n++;
    }
    return n;
  } catch {
    return 0;
  }
}
