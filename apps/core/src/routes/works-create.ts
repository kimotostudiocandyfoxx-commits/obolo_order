import { PostBody, WorkCreateBody, WorkGenreBody } from '@obolo/core-types';
import { z } from 'zod';
import { requireViewer } from '../auth/guard';
import { CoreError } from '../errors';
import { createWork, deleteOwnWork, listOwnWorks, postWork, setWorkGenre, unpostWork } from '../works/create';
import { toDtos } from '../works/service';
import { idemKey, type RouteCtx } from './context';

export function registerWorksCreateRoutes(c: RouteCtx): void {
  const { app, db, clock, money, wd } = c;
  const Id = z.object({ id: z.guid() });
  const one = async (row: Parameters<typeof toDtos>[1][number]) => {
    const [dto] = await toDtos(wd, [row]);
    if (!dto) throw new CoreError('INTERNAL', 'Work cannot be shown');
    return dto;
  };

  app.post('/v1/works', { preHandler: c.authed }, async (req, reply) => {
    const me = requireViewer(req);
    const body = WorkCreateBody.parse(req.body);
    const r = await createWork(db, money, { ownerId: me.id, body, createKey: idemKey(req, false), now: clock(), open: c.openPlanets });
    return reply.status(r.created ? 201 : 200).send(await one(r.work));
  });
  app.post('/v1/works/:id/post', { preHandler: c.authed }, async (req) => {
    const { id } = Id.parse(req.params);
    const body = PostBody.parse(req.body ?? {});
    return one(await postWork(db, { ownerId: requireViewer(req).id, workId: id, price: body.price, now: clock(), open: c.openPlanets }));
  });
  /** the author fixes a wrong genre pick on their own voice (SATURN-GENRES §5-6); the voice stays where it is */
  app.patch('/v1/works/:id/genre', { preHandler: c.authed }, async (req) => {
    const { id } = Id.parse(req.params);
    const body = WorkGenreBody.parse(req.body);
    return one(await setWorkGenre(db, { ownerId: requireViewer(req).id, workId: id, genre: body.genre, open: c.openPlanets }));
  });
  app.post('/v1/works/:id/unpost', { preHandler: c.authed }, async (req) => {
    const { id } = Id.parse(req.params);
    return one(await unpostWork(db, { ownerId: requireViewer(req).id, workId: id, now: clock() }));
  });
  app.delete('/v1/works/:id', { preHandler: c.authed }, async (req, reply) => {
    const { id } = Id.parse(req.params);
    await deleteOwnWork(db, { ownerId: requireViewer(req).id, workId: id, now: clock() });
    return reply.status(204).send();
  });
  app.get('/v1/me/works', { preHandler: c.authed }, async (req) => {
    const q = z.object({ state: z.enum(['private', 'posted', 'back', 'all']).default('all'), cursor: z.string().regex(/^\d{1,5}$/).optional(), limit: z.coerce.number().int().min(1).max(88).default(50) }).parse(req.query);
    const offset = Number(q.cursor ?? 0);
    const rows = await listOwnWorks(db, { ownerId: requireViewer(req).id, state: q.state, offset, limit: q.limit + 1 });
    const page = rows.slice(0, q.limit);
    return { items: await toDtos(wd, page), nextCursor: rows.length > q.limit ? String(offset + q.limit) : null };
  });
}
