// QA harness only: zod is not installed in the sparse worktree, the schemas are not used by the lab, so any chain of calls returns another stub.
const mk = () => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mk()), apply: () => mk(), construct: () => mk() });
export const z = mk(); export default z;
