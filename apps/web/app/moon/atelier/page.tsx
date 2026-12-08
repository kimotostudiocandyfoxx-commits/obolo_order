import { redirect } from 'next/navigation';

/** the old "月の工房" address: the Moon itself now (client 2026-12-08) — its query (?kind, ?tab, ?dachi, ?job …) carries over */
export default async function OldAtelierPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(await searchParams)) for (const one of Array.isArray(v) ? v : v === undefined ? [] : [v]) q.append(k, one);
  const s = q.toString();
  redirect(s ? `/moon?${s}` : '/moon');
}
