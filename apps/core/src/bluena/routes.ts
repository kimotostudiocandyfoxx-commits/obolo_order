import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { CollectBody, FolderCreateBody, FolderItemBody, FolderOrderBody, FolderRenameBody } from '@obolo/core-types';
import { requireViewer } from '../auth/guard';
import type { CoreConfig } from '../config';
import { CoreError } from '../errors';
import { idemKey } from '../routes/context';
import { addToFolder, collectFromMessage, collectWork, createFolder, deleteFolder, loadShelf, removeFromFolder, renameFolder, reorderFolderItems, reorderFolders, type BluenaCtx } from './service';

/** Stage 3A step 2 routes (COLLECT_CORE_ENABLED, off by default: FEATURE_DISABLED). Mutable documents carry `version`; `If-Match` is optional and 409 STALE_VERSION when it differs. */
export function registerBluenaRoutes(app: FastifyInstance, c: BluenaCtx & { cfg: CoreConfig; authed: (req: FastifyRequest) => Promise<void> }): void {
  const pre = [
    c.authed,
    async () => {
      if (!c.cfg.COLLECT_CORE_ENABLED) throw new CoreError('FEATURE_DISABLED', 'Bluena in the core is not switched on');
    },
  ];
  const Id = z.object({ id: z.guid() });
  const ifMatch = (req: FastifyRequest): number | null => {
    const h = req.headers['if-match'];
    if (h === undefined || h === '') return null;
    const m = /^(?:W\/)?"?(\d{1,9})"?$/.exec(String(h).trim());
    if (!m) throw new CoreError('BAD_REQUEST', 'If-Match must be a version number');
    return Number(m[1]);
  };
  const test = () => c.cfg.CORE_ENV === 'test';

  app.get('/v1/me/bluena', { preHandler: pre }, async (req) => loadShelf(c, requireViewer(req).id));

  app.post('/v1/me/collects', { preHandler: pre }, async (req, reply) => {
    const me = requireViewer(req).id;
    const b = CollectBody.parse(req.body);
    const key = idemKey(req, false);
    const r = b.messageId ? await collectFromMessage(c, me, b.messageId, key) : await collectWork(c, me, b.workId as string, key);
    return reply.status(r.already ? 200 : 201).send(r);
  });

  app.post('/v1/me/collect-folders', { preHandler: pre }, async (req, reply) => {
    const { title } = FolderCreateBody.parse(req.body);
    const r = await createFolder(c, requireViewer(req).id, title, idemKey(req, false), ifMatch(req), test());
    return reply.status(r.created ? 201 : 200).send(r);
  });
  app.put('/v1/me/collect-folders/order', { preHandler: pre }, async (req) => {
    const { ids } = FolderOrderBody.parse(req.body);
    return reorderFolders(c, requireViewer(req).id, ids, ifMatch(req), test());
  });
  app.patch('/v1/me/collect-folders/:id', { preHandler: pre }, async (req) => {
    const { id } = Id.parse(req.params);
    const { title } = FolderRenameBody.parse(req.body);
    return renameFolder(c, requireViewer(req).id, id, title, ifMatch(req));
  });
  app.delete('/v1/me/collect-folders/:id', { preHandler: pre }, async (req, reply) => {
    const { id } = Id.parse(req.params);
    await deleteFolder(c, requireViewer(req).id, id, ifMatch(req), test());
    return reply.status(204).send();
  });
  app.post('/v1/me/collect-folders/:id/items', { preHandler: pre }, async (req, reply) => {
    const { id } = Id.parse(req.params);
    const b = FolderItemBody.parse(req.body);
    const r = await addToFolder(c, requireViewer(req).id, id, b.itemId, b.at, ifMatch(req));
    return reply.status(r.already ? 200 : 201).send(r);
  });
  app.put('/v1/me/collect-folders/:id/items/order', { preHandler: pre }, async (req) => {
    const { id } = Id.parse(req.params);
    const { ids } = FolderOrderBody.parse(req.body);
    return reorderFolderItems(c, requireViewer(req).id, id, ids, ifMatch(req));
  });
  app.delete('/v1/me/collect-folders/:id/items/:itemId', { preHandler: pre }, async (req) => {
    const p = z.object({ id: z.guid(), itemId: z.guid() }).parse(req.params);
    return removeFromFolder(c, requireViewer(req).id, p.id, p.itemId, ifMatch(req));
  });
}
