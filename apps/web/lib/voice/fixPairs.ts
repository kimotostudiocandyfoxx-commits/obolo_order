import { learnFix, mergeFixPairs, readFixPairs, type VoiceFixPair } from '@obolo/shared';
import { useSyncExternalStore } from 'react';
import { getApi } from '@/lib/api';

/**
 * Client 2026-12-10 (「スマホの中で覚える」): the mendings the member made (heard → chosen), kept on this phone at once
 * and sent to the member's account a moment later (a new phone learns them too). Offline, they wait on the phone and go
 * with the next one. Per device storage can be missing (a private window): then they live for the page only.
 */

const KEY = 'obolo.voiceFix.v1';
const DIRTY = 'obolo.voiceFix.dirty';

let pairs: VoiceFixPair[] | null = null;
const subs = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;
let synced = false;

function read(): VoiceFixPair[] {
  if (pairs) return pairs;
  try {
    pairs = readFixPairs(localStorage.getItem(KEY));
  } catch {
    pairs = [];
  }
  return pairs;
}

function write(next: VoiceFixPair[], dirty: boolean) {
  pairs = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
    if (dirty) localStorage.setItem(DIRTY, '1');
  } catch {
    /* no storage: this page only */
  }
  subs.forEach((f) => f());
}

function isDirty(): boolean {
  try {
    return localStorage.getItem(DIRTY) === '1';
  } catch {
    return true;
  }
}

/** sends this phone's list (merged on the server) and takes the merged one back; quiet on failure (tried again later) */
async function push() {
  timer = null;
  try {
    const r = await getApi().saveVoiceFixes(read());
    write(mergeFixPairs(read(), r.pairs), false);
    try {
      localStorage.removeItem(DIRTY);
    } catch {
      /* ignore */
    }
  } catch {
    /* offline / signed out: stays marked, goes with the next one */
  }
}

/** once a page: the account's list merged in (and this phone's waiting ones sent) */
export async function syncFixPairs(): Promise<void> {
  if (synced) return;
  synced = true;
  try {
    const r = await getApi().voiceFixes();
    write(mergeFixPairs(read(), r.pairs), isDirty());
    if (isDirty()) await push();
  } catch {
    synced = false;
  }
}

/** one mending learned: kept here now, sent a few seconds later (several picks go as one) */
export function learnPair(from: string, to: string) {
  const next = learnFix(read(), from, to);
  if (next === read()) return;
  write(next, true);
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void push(), 4000);
}

export function fixPairsNow(): VoiceFixPair[] {
  return typeof window === 'undefined' ? [] : read();
}

const EMPTY: VoiceFixPair[] = [];
export function useFixPairs(): VoiceFixPair[] {
  return useSyncExternalStore(
    (f) => (subs.add(f), () => void subs.delete(f)),
    () => read(),
    () => EMPTY,
  );
}
