'use client';

import { BANK_VOICE_PREF_ANSWER, bankVoiceOf, bankVoiceOn, encodeBankVoice, type BankReading, type BankVoiceSpec, type BankVoiceView, type Me } from '@obolo/shared';
import { useEffect, useState } from 'react';
import { audioCtx, unlockAudio } from '@/lib/onboarding/audio';
import { playBuffer, type Clip } from '@/lib/voice/webVoice';
import { loadBank2, mouthOf, renderOffline2, type Plan2 } from './bank2';

/**
 * 声のバンク on this phone (client 2026-12-14, shared bankVoice.ts): a message's words in the sender's stock voice, made
 * here from the voice's bank (static files, cached) and played like any voice clip (one at a time, the mouth follows
 * its loudness). Nothing is sent or stored for it. The member's own settings live on their profile (Me.story).
 */
export async function playBankVoice(view: BankVoiceView, opts: { volume?: number } = {}): Promise<{ plan: Plan2; clip: Clip | null } | null> {
  const c = unlockAudio() ?? audioCtx();
  if (!c) return null;
  try {
    const bank = await loadBank2(c, view.spec.voice);
    const { buffer, plan } = await renderOffline2(bank, view.reading, view.spec);
    if (c.state !== 'running') return { plan, clip: null };
    return { plan, clip: playBuffer(buffer, { volume: opts.volume ?? 0.95 }) };
  } catch {
    return null;
  }
}

/** when each of the words' characters shows, spread over the voice (the bank's units are not tied to characters) */
export function charTimes(len: number, totalMs: number): number[] {
  const n = Math.max(1, len);
  return Array.from({ length: len }, (_, i) => Math.round((i / n) * Math.max(0, totalMs - 200)));
}

/** the mouth (for the member-look viseme module): vowel and time of each unit */
export const bankMouth = mouthOf;

/** a quick sample of a voice and settings (the settings sheet): a fixed line with its reading made here, no server */
export const SAMPLE_READING: BankReading = { kana: 'やっほー、きょーも いっしょに あそぼーね！' };
export function trySample(spec: BankVoiceSpec) {
  return playBankVoice({ spec, reading: SAMPLE_READING });
}

/** is the stock voice open for me (BANK_VOICE is the server's switch; here: 〔コスモス後〕 and the tester toggle) */
export const bankVoiceOnFor = (me: Pick<Me, 'tester' | 'story'> | null | undefined) => bankVoiceOn(me ? { tester: me.tester, story: me.story } : null, process.env.NEXT_PUBLIC_BANK_VOICE);

/** my settings (from the profile) */
export const myBankVoice = (me: Pick<Me, 'story'> | null | undefined): BankVoiceSpec => bankVoiceOf(me?.story);
/** the profile answer that keeps them (POST /me/story/sys) */
export const bankVoiceAnswer = (s: BankVoiceSpec): Record<string, string> => ({ [BANK_VOICE_PREF_ANSWER]: encodeBankVoice(s) });

/** 〔声でおくる〕: whether my typed and spoken words go with my stock voice (this phone; on by default) */
const SEND_KEY = 'obolo.bankVoiceSend';
export const BANK_SEND_CHANGED = 'obolo:bank-voice-send';
export function readBankSend(): boolean {
  try {
    return localStorage.getItem(SEND_KEY) !== '0';
  } catch {
    return true;
  }
}
export function saveBankSend(on: boolean) {
  try {
    localStorage.setItem(SEND_KEY, on ? '1' : '0');
  } catch {
    /* private mode: this visit only */
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(BANK_SEND_CHANGED, { detail: on }));
}
export function useBankSend(): boolean {
  const [on, setOn] = useState(true);
  useEffect(() => {
    setOn(readBankSend());
    const f = (e: Event) => setOn(!!(e as CustomEvent<boolean>).detail);
    window.addEventListener(BANK_SEND_CHANGED, f);
    return () => window.removeEventListener(BANK_SEND_CHANGED, f);
  }, []);
  return on;
}
