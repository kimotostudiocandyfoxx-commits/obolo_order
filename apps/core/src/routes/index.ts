import type { RouteCtx } from './context';
import { registerManaRoutes } from './mana';
import { registerMakingRoutes } from './making';
import { registerMediaRoutes } from './media';
import { registerWorksCreateRoutes } from './works-create';

/** M2 route groups (mana, making, media upload, work create/post). One call from app.ts, so the M1 route table stays untouched. */
export function registerMoneyRoutes(c: RouteCtx): void {
  registerManaRoutes(c);
  registerMakingRoutes(c);
  registerMediaRoutes(c);
  registerWorksCreateRoutes(c);
}
