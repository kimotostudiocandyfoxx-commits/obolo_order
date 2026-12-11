'use client';

import { useEffect, useState } from 'react';

/**
 * The tester's 〔ACホームの見本〕 (client 2026-12-11, step 2): fills every AC home — the Moon's great hall and each planet
 * with a stage, live or not — with the 8 synthetic palm-up personas (lib/acHome/personas.ts SAMPLE_AC_PEOPLE), so the new
 * template can be seen on a phone before the members' own personas exist. On this device only: a flag in localStorage
 * (TesterBar), or ?ac=sample on the address (?ac=off: off again).
 */
export const AC_SAMPLE_KEY = 'obolo.acSample';
export const AC_SAMPLE_EVENT = 'obolo:ac-sample';

export function readAcSample(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const q = new URLSearchParams(window.location.search).get('ac');
    if (q === 'sample') localStorage.setItem(AC_SAMPLE_KEY, '1');
    else if (q === 'off') localStorage.removeItem(AC_SAMPLE_KEY);
    return localStorage.getItem(AC_SAMPLE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setAcSample(on: boolean) {
  try {
    if (on) localStorage.setItem(AC_SAMPLE_KEY, '1');
    else localStorage.removeItem(AC_SAMPLE_KEY);
  } catch {
    /* private mode: nothing kept */
  }
  window.dispatchEvent(new Event(AC_SAMPLE_EVENT));
}

/** is the sample on (read after mount: the server render never shows it) */
export function useAcSample(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const read = () => setOn(readAcSample());
    read();
    window.addEventListener(AC_SAMPLE_EVENT, read);
    return () => window.removeEventListener(AC_SAMPLE_EVENT, read);
  }, []);
  return on;
}
