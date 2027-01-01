// QA-only stand-in for `zod` (the pose / gait bundles import @obolo/shared, whose schemas are never evaluated for their values): every property / call returns the same callable proxy.
const p = new Proxy(function () {}, { get: (_, k) => (k === 'then' ? undefined : p), apply: () => p, construct: () => p });
export const z = p; export default p;
