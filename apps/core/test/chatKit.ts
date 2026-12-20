import type { World } from './setup';

let n = 0;
export const json = <T = any>(r: { body: string }): T => JSON.parse(r.body); // eslint-disable-line @typescript-eslint/no-explicit-any

/** small builders for the chat tests: people who are ダチ, one-line sends with a fresh Idempotency-Key, and the common reads */
export function chatKit(w: World) {
  const send = (as: string, thread: string, body: object, key?: string) =>
    w.app.inject({ method: 'POST', url: `/v1/threads/${thread}/messages`, payload: body as object, headers: { 'x-dev-user': as, 'idempotency-key': key ?? `k-${++n}-${Math.random().toString(16).slice(2, 8)}` } });
  const say = async (as: string, thread: string, text: string) => {
    const r = await send(as, thread, { kind: 'text', text });
    if (r.statusCode !== 201) throw new Error(`say failed ${r.statusCode} ${r.body}`);
    return json(r) as { id: string; seq: string };
  };
  const dm = async (as: string, friend: string) => {
    const r = await w.send('POST', '/v1/threads/dm', as, { friendId: friend });
    if (r.statusCode !== 200) throw new Error(`dm failed ${r.statusCode} ${r.body}`);
    return json(r).id as string;
  };
  const group = async (as: string, name: string, members: string[]) => {
    const r = await w.send('POST', '/v1/threads/group', as, { name, memberIds: members });
    if (r.statusCode !== 201) throw new Error(`group failed ${r.statusCode} ${r.body}`);
    return json(r).id as string;
  };
  const list = async (as: string, qs = '') => json(await w.get(`/v1/me/threads${qs}`, as));
  const msgs = async (as: string, thread: string, qs = '') => {
    const r = await w.get(`/v1/threads/${thread}/messages${qs}`, as);
    return { ...(r.statusCode === 200 ? json(r) : { items: [] as any[] }), status: r.statusCode } as { status: number; items: any[]; nextBefore: string | null; nextAfter: string | null; hasMore: boolean }; // eslint-disable-line @typescript-eslint/no-explicit-any
  };
  const unread = async (as: string, thread: string): Promise<number> => (await list(as)).items.find((t: { id: string }) => t.id === thread)?.unread ?? -1;
  /** a world: viewer v with friends a b c (a-b also friends) */
  return { send, say, dm, group, list, msgs, unread };
}
export const DAY = 86_400_000;
