import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setCurrentPlanet } from '@/lib/planet/current';
import { getPlazaProvider } from '@/lib/planet/plazas';
import { runPlazaContract } from '../../../../packages/core-types/contract/plazaProvider.contract';
import { providerSubject } from './testkit';

/** the contract against the web's own mock (flag off): the baseline the core adapter has to match */
runPlazaContract({ describe, it, beforeAll, expect }, 'web mock', async () => providerSubject({ provider: getPlazaProvider, now: Date.now(), hidesFriendsOnlyWorks: false }));
afterAll(() => void setCurrentPlanet('jupiter'));
