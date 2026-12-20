import { z } from 'zod';
import { yenToMicro } from './formulas';

/**
 * Model cost table (provider cost of one unit, micro-yen). EVERY NUMBER HERE IS A PLACEHOLDER flagged for the owner: the real values come
 * from the providers' price lists and `gen_costs` of the old system. The price a user pays is derived from it by makingPriceTenths (cost + card
 * fee share, then +8%). The ids are generic on purpose: the generators are chosen later; the table can be overridden with MODEL_COSTS_JSON.
 */
export interface ModelCost {
  unit: string;
  costMicroYen: number;
  placeholder: boolean;
}
export const DEFAULT_MODEL_COSTS: Readonly<Record<string, ModelCost>> = {
  'image.fast': { unit: 'image', costMicroYen: yenToMicro(0.2), placeholder: true },
  'image.standard': { unit: 'image', costMicroYen: yenToMicro(0.6), placeholder: true },
  'image.quality': { unit: 'image', costMicroYen: yenToMicro(4), placeholder: true },
  'song.standard': { unit: 'song', costMicroYen: yenToMicro(18), placeholder: true },
  'song.long': { unit: 'song', costMicroYen: yenToMicro(36), placeholder: true },
  'cover.fast': { unit: 'image', costMicroYen: yenToMicro(0.3), placeholder: true },
};

const Override = z.record(z.string().min(1).max(64), z.object({ unit: z.string().min(1).max(32), costMicroYen: z.number().int().positive().max(1_000_000_000_000) }));

export function loadModelCosts(json?: string): Readonly<Record<string, ModelCost>> {
  if (!json) return DEFAULT_MODEL_COSTS;
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('Bad core configuration: MODEL_COSTS_JSON is not JSON');
  }
  const r = Override.safeParse(parsed);
  if (!r.success) throw new Error(`Bad core configuration: MODEL_COSTS_JSON: ${r.error.issues[0]?.message ?? 'invalid'}`);
  return Object.fromEntries(Object.entries(r.data).map(([k, v]) => [k, { ...v, placeholder: false }]));
}
