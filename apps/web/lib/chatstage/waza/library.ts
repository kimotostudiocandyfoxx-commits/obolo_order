// Chat stage: the shipped わざ. Each is a JSON document in ./data (the format of types.ts); validateWaza gates every one in tests. New わざ = a new JSON file + one line here.
import type { WazaScript } from './types';
import jumpDogeza from './data/jump-dogeza.json';
import spinPose from './data/spin-pose.json';
import zukkoke from './data/zukkoke.json';
import doya from './data/doya.json';
import hirahira from './data/hirahira.json';
import bikkuri from './data/bikkuri.json';
import guts from './data/guts.json';
import nemunemu from './data/nemunemu.json';
import jitabata from './data/jitabata.json';
import ojigi from './data/ojigi.json';

const all = [jumpDogeza, spinPose, zukkoke, doya, hirahira, bikkuri, guts, nemunemu, jitabata, ojigi] as unknown as WazaScript[];
/** picker order */
export const WAZA_LIST: readonly WazaScript[] = all;
export const WAZA: Readonly<Record<string, WazaScript>> = Object.fromEntries(all.map((w) => [w.id, w]));
export const wazaOf = (id: string | null | undefined): WazaScript | null => (id ? WAZA[id] ?? null : null);
