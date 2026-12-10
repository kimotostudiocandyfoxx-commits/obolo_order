/**
 * Client 2026-12-10 (shared/voiceFix.ts): the in-app homophone dictionary — reading (ひらがな) → its words, most
 * likely first. Built from IPADIC (NAIST licence, not GPL; public/dict/IPADIC-NOTICE.txt) by
 * scripts/voice-dict/build.py: about 92k readings, ~1 MB on the wire (gzip). Fetched only when a word is first tapped,
 * once per page; the browser keeps it in its cache after that.
 */

export type FixDict = { wordsOf: (reading: string) => string[]; readingsOf: (word: string) => string[] };

export const FIX_DICT_URL = '/dict/homophones.json';

let loading: Promise<FixDict> | null = null;

/** the dictionary, fetched once (a failure leaves an empty one, and the next tap tries again) */
export function loadFixDict(f: typeof fetch = fetch): Promise<FixDict> {
  if (!loading) {
    loading = f(FIX_DICT_URL)
      .then((r) => (r.ok ? (r.json() as Promise<{ r?: Record<string, string[]> }>) : Promise.reject(new Error(String(r.status)))))
      .then((j) => fixDictOf(j.r ?? {}))
      .catch(() => {
        loading = null;
        return fixDictOf({});
      });
  }
  return loading;
}

/** the lookups over one table; the word → readings index is built the first time it is asked for */
export function fixDictOf(r: Record<string, string[]>): FixDict {
  let back: Map<string, string[]> | null = null;
  return {
    wordsOf: (reading) => r[reading] ?? [],
    readingsOf: (word) => {
      if (!back) {
        back = new Map();
        for (const [k, ws] of Object.entries(r)) for (const w of ws) back.set(w, [...(back.get(w) ?? []), k]);
      }
      return back.get(word) ?? [];
    },
  };
}
