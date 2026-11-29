import { BLUENA_SEND_WORDS, type BluenaSendable, type CastChoicesView, type DachiWorkCard, type HomePlanet } from '@obolo/shared';
import { castOfWork, castWork } from '@/lib/planetTemplate/castWorks';

/**
 * M-R360 〔Bluenaから送る〕 in a ダチ thread: the works you kept in Bluena with 〔Bluenaにしまう〕 on a planet.
 *  - members' works (GET /dachi/threads/:id/kept): the server builds each card and says whether this ダチ may see it
 *    (`ok`); one that may not is shown dimmed and cannot be sent. Sent as { kept: { kind, id } }.
 *  - the residents' works (the app's own characters, kept on GET /me/cast): seen by everyone, sent as a work card with
 *    whose work it is in its words.
 */
export type KeptRow =
  | { key: string; from: 'member'; row: BluenaSendable; image: string | null; ok: boolean; at: string }
  | { key: string; from: 'cast'; card: DachiWorkCard; by: string; image: string | null; ok: true; at: string };

const CAST_KIND: Record<HomePlanet, DachiWorkCard['kind']> = {
  saturn: 'kororin',
  jupiter: 'art',
  mercury: 'song',
  mars: 'song',
  venus: 'radio',
  uranus: 'art',
  pluto: 'art',
  neptune: 'art',
};

/** an app path made absolute (the card's URLs are full ones) */
const full = (u: string | null | undefined, origin: string) => (!u ? undefined : /^https?:\/\//.test(u) ? u : origin ? `${origin}${u.startsWith('/') ? '' : '/'}${u}` : undefined);

/** the residents' kept works as cards (newest first) */
export function castKeptRows(v: CastChoicesView | null | undefined, origin: string): KeptRow[] {
  return (v?.saved ?? []).flatMap((s): KeptRow[] => {
    const m = castOfWork({ id: s.id });
    if (!m) return [];
    const w = castWork(m.planet, m.cast, 'oshi', s.savedAt);
    const image = w.thumbUrl ?? (m.planet === 'jupiter' ? w.url : null);
    const card: DachiWorkCard = {
      kind: CAST_KIND[m.planet],
      title: (w.title ?? '').slice(0, 60),
      text: BLUENA_SEND_WORDS.by(m.cast.name).slice(0, 200),
      ...(full(w.url, origin) ? { url: full(w.url, origin) } : {}),
      ...(full(image, origin) ? { posterUrl: full(image, origin) } : {}),
    };
    return [{ key: `c:${s.id}`, from: 'cast', card, by: m.cast.name, image: full(image, origin) ?? null, ok: true, at: s.savedAt }];
  });
}

/** both lists in one, newest first */
export function keptRows(members: readonly BluenaSendable[], cast: CastChoicesView | null | undefined, origin: string): KeptRow[] {
  const m: KeptRow[] = members.map((r) => ({ key: `${r.kind}:${r.id}`, from: 'member', row: r, image: r.card.posterUrl ?? (r.card.kind === 'art' ? (r.card.url ?? null) : null), ok: r.ok, at: r.savedAt }));
  return [...m, ...castKeptRows(cast, origin)].sort((a, b) => b.at.localeCompare(a.at));
}
