/** Core CI installs only the core's dependencies. The web files the contract tests read (components/profile/lists.ts) import react for a context only; this stub stands in for it there. */
export const createContext = <T,>(v: T) => ({ _v: v });
export const useContext = <T,>(c: { _v: T }) => c._v;
export default { createContext, useContext };
