import { installRoomSource } from '@/lib/interior/mock';
import { installHostShow } from '@/lib/planet/hostShow';
import { installContentProviders } from '@/lib/planet/providers';
import { installPlazaProvider, mockPlazaProvider } from '@/lib/planet/plazas';
import { jupiterMockProvider } from '@/lib/showtime/jupiterProvider';
import type { ContentProvider } from '@/lib/showtime/types';
import { createCoreClient, type CoreClient } from './client';
import { createCoreContentProvider } from './coreContentProvider';
import { CORE_PLANETS, createCorePlazaProvider, type CorePlazaProvider } from './corePlazaProvider';
import { CORE_URL, coreDevUser } from './flag';
import { showItemOf } from './mapping';

/**
 * Puts the core behind every seam the scenes read through (provider, rooms, the host's sofa, Showtime's content), once, before they mount.
 * `uninstallCore()` puts the mock back exactly. Nothing here runs when the flag is off (CoreGate never calls it).
 */
export interface CoreHandle {
  provider: CorePlazaProvider;
  /** every released planet's list, rooms and flying works are in */
  ready: Promise<void>;
}
let handle: CoreHandle | null = null;

export function installCore(o: { client?: CoreClient } = {}): CoreHandle {
  if (handle) return handle;
  const client = o.client ?? createCoreClient({ baseUrl: CORE_URL, devUser: () => coreDevUser() });
  const provider = createCorePlazaProvider(client, mockPlazaProvider);
  installPlazaProvider(provider);
  installRoomSource((userId, now) => provider.roomOf(userId, now));
  installHostShow((p) => {
    const flying = provider.flyingOf(p.userId, p.planetId);
    return flying ? flying.map((w) => showItemOf(w, { authorId: `host-${p.userId}`, gardenKey: p.userId })) : null;
  });
  const content = new Map<string, ContentProvider>();
  installContentProviders((planet) => {
    if (!(CORE_PLANETS as readonly string[]).includes(planet)) return null;
    let c = content.get(planet);
    if (!c) content.set(planet, (c = createCoreContentProvider(planet, provider, planet === 'jupiter' ? jupiterMockProvider : { ...jupiterMockProvider, planet })));
    return c;
  });
  handle = { provider, ready: Promise.all(CORE_PLANETS.map((p) => provider.prefetch(p))).then(() => undefined) };
  return handle;
}

export function uninstallCore(): void {
  handle = null;
  installPlazaProvider(null);
  installRoomSource(null);
  installHostShow(null);
  installContentProviders(null);
}
