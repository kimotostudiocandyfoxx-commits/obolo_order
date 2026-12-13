import { describe, expect, it, vi } from 'vitest';
import { PlanetHomeController } from './planet-home.controller';
import type { PlanetHomeService } from './planet-home.service';
import type { KvStore } from '../infra/kv';

// R94 logs: GET /planet-home/:planet/person/cast-hatg came back 400 (a WARNING per call) — cast and demo people fly in
// the trip and the shows but are not members. They get the "anyone else" answer with no lookup.
describe('GET /planet-home/:planet/person/:id with a cast or demo id', () => {
  const person = vi.fn(async () => ({ planet: 'mars' as const, person: null, rel: null, works: [] }));
  const c = new PlanetHomeController({ person } as unknown as PlanetHomeService, {} as KvStore);

  it('answers empty, without asking the service', async () => {
    expect(await c.person('me', 'mars', 'cast-hatg')).toEqual({ planet: 'mars', person: null, rel: null, works: [] });
    expect(person).not.toHaveBeenCalled();
  });

  it('a member id still goes to the service', async () => {
    await c.person('me', 'venus', '3f2504e0-4f89-41d3-9a0c-0305e82c3301');
    expect(person).toHaveBeenCalledWith('me', 'venus', '3f2504e0-4f89-41d3-9a0c-0305e82c3301');
  });
});
