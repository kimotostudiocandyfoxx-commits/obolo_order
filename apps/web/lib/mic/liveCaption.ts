'use client';

import { useEffect, useRef, useState } from 'react';
import { currentEnv, recognizerClass, type Recognizer } from './env';

/**
 * Words appearing WHILE a ダチ voice message is recorded (client 2026-12-08: the mic-first talk). The browser's own
 * recogniser runs beside the recorder where that is safe — Chrome / Edge on Android and the desktop. Never on iPhone /
 * iPad: there two captures at once silence each other (lib/mic/hear.ts), and the recording is what is sent; their
 * words come from the server once the take is made ready. Free (the platform's recogniser), best effort: any error
 * just stops the live words.
 */
export function liveCaptionAllowed(env = currentEnv(), hasRecognizer = !!recognizerClass()): boolean {
  return hasRecognizer && env.os !== 'ios' && !env.inApp;
}

/** the live words of a take: `text` (final so far + the part still forming) while `active` */
export function useLiveCaption(active: boolean, lang = 'ja-JP'): { text: string; supported: boolean } {
  const [text, setText] = useState('');
  const rec = useRef<Recognizer | null>(null);
  const supported = typeof window !== 'undefined' && liveCaptionAllowed();
  useEffect(() => {
    if (!active || !supported) return;
    const R = recognizerClass();
    if (!R) return;
    let finals = '';
    let alive = true;
    setText('');
    const r = new R();
    r.lang = lang;
    r.interimResults = true;
    r.continuous = true;
    r.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) finals += res[0].transcript;
        else interim += res[0].transcript;
      }
      if (alive) setText(finals + interim);
    };
    r.onerror = () => {
      alive = false;
    };
    // Chrome ends the recogniser after a pause: started again while the take goes on
    r.onend = () => {
      if (alive && rec.current === r) {
        try {
          r.start();
        } catch {
          alive = false;
        }
      }
    };
    rec.current = r;
    try {
      r.start();
    } catch {
      alive = false;
    }
    return () => {
      alive = false;
      rec.current = null;
      try {
        r.abort();
      } catch {
        /* already ended */
      }
    };
  }, [active, supported, lang]);
  return { text, supported };
}
