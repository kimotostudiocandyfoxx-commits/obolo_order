'use client';

import { useEffect, useRef, useState } from 'react';
import { currentEnv, recognizerClass, type Recognizer } from './env';

/**
 * Words appearing WHILE a ダチ voice message is recorded (client 2026-12-08: the mic-first talk) — the phone's own
 * recogniser, free. Where it may run is decided in lib/mic/liveWords.ts (liveWordsPlan): beside the recorder on
 * Chrome / Edge on Android and the desktop; never beside the recorder on iPhone / iPad (two captures silence each
 * other) — there only when no recorder runs. Best effort: any error just stops the live words.
 */
export function liveCaptionAllowed(env = currentEnv(), hasRecognizer = !!recognizerClass()): boolean {
  return hasRecognizer && env.os !== 'ios' && !env.inApp;
}

type Results = ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;

/**
 * The words of one recogniser session, rebuilt from EVERY result each time (not added up from resultIndex): Safari's
 * recogniser may keep growing one result instead of finishing it, so adding up would repeat words.
 */
export function sessionText(results: Results): string {
  let s = '';
  for (let i = 0; i < results.length; i++) s += results[i][0].transcript;
  return s;
}

/** the live words of a take: `text` (earlier sessions + this one) while `active`; `enabled` comes from the plan */
export function useLiveCaption(active: boolean, enabled: boolean, lang = 'ja-JP'): { text: string } {
  const [text, setText] = useState('');
  const rec = useRef<Recognizer | null>(null);
  useEffect(() => {
    if (!active || !enabled) return;
    const R = recognizerClass();
    if (!R) return;
    // the recogniser ends after a pause (and Apple's after about a minute): what it heard is kept, a new one starts
    let before = '';
    let now = '';
    let alive = true;
    setText('');
    const start = () => {
      const r = new R();
      r.lang = lang;
      r.interimResults = true;
      r.continuous = true;
      r.onresult = (e) => {
        now = sessionText(e.results);
        if (alive) setText(before + now);
      };
      r.onerror = () => {
        alive = false;
      };
      r.onend = () => {
        if (!alive || rec.current !== r) return;
        before += now;
        now = '';
        try {
          start();
        } catch {
          alive = false;
        }
      };
      rec.current = r;
      r.start();
    };
    try {
      start();
    } catch {
      alive = false;
    }
    return () => {
      alive = false;
      const r = rec.current;
      rec.current = null;
      try {
        r?.abort();
      } catch {
        /* already ended */
      }
    };
  }, [active, enabled, lang]);
  return { text };
}
