'use client';

import { BANK_PITCH_MAX, BANK_PITCH_MIN, BANK_SPEED_RANGE, BANK_VOICES, type BankVoiceSpec } from '@obolo/shared';
import { useState } from 'react';
import { useAuth } from '@/lib/auth';
import { getApi } from '@/lib/api';
import { bankVoiceAnswer, bankVoiceOnFor, myBankVoice, saveBankSend, trySample, useBankSend } from '@/lib/voicebank/play';

/**
 * Your stock voice (client 2026-12-14, shared bankVoice.ts): one of our voices, made yours with the pitch, the speed and
 * 「キャラ」 (rounder ↔ brighter). Kept on your profile; every choice plays a short sample made on this phone. 〔声でおくる〕
 * decides whether your words go with it (this phone). In the talk's rune dial, under the mini voice. Only while the stock
 * voices are open for you (testers' 〔声のバンク〕, 〔コスモス後〕, or for everyone).
 */
export const BANK_SETTINGS_WORDS = {
  title: '声のバンク',
  voice: '声',
  pitch: '高さ',
  speed: 'はやさ',
  character: 'キャラ',
  round: 'まるく',
  bright: 'きらっと',
  send: '声でおくる',
  sample: 'きいてみる',
} as const;

export function BankVoiceSettings() {
  const { me, setMe } = useAuth();
  const send = useBankSend();
  const [spec, setSpec] = useState<BankVoiceSpec>(() => myBankVoice(me));
  const [saving, setSaving] = useState(false);
  if (!bankVoiceOnFor(me)) return null;
  const save = async (next: BankVoiceSpec, sample = true) => {
    setSpec(next);
    if (sample) void trySample(next);
    setSaving(true);
    try {
      setMe(await getApi().saveSysStory(bankVoiceAnswer(next)));
    } catch {
      /* kept on this screen; tried again with the next change */
    } finally {
      setSaving(false);
    }
  };
  const chip = (on: boolean) => `min-h-[38px] rounded-xl px-1 text-[13px] font-bold ${on ? 'bg-[linear-gradient(180deg,#fff3cf,#e2c27a)] text-[#2a1d05]' : 'border border-[rgba(240,215,150,.25)] bg-white/[.05] text-[#f4f1ff]'}`;
  const slider = (label: string, key: 'pitch' | 'speed' | 'character', min: number, max: number, step: number, ends?: [string, string]) => (
    <label className="mb-1.5 block px-1">
      <span className="flex justify-between text-[12px] text-[#c9cff5]/90">
        <span>{label}</span>
        {ends && (
          <span className="opacity-75">
            {ends[0]} ↔ {ends[1]}
          </span>
        )}
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={spec[key]}
        onChange={(e) => setSpec({ ...spec, [key]: Number(e.target.value) })}
        onPointerUp={() => void save(spec)}
        onKeyUp={() => void save(spec)}
        className="h-9 w-full accent-[#e2c27a]"
        data-testid={`bank-${key}`}
      />
    </label>
  );
  return (
    <div className="mb-2 border-t border-[rgba(240,215,150,.18)] pt-2" data-testid="bank-settings" data-saving={saving ? '1' : '0'}>
      <div className="mb-1 flex items-center justify-between px-1">
        <p className="text-[12.5px] font-bold tracking-[0.1em] text-amber-100/90">{BANK_SETTINGS_WORDS.title}</p>
        <button onClick={() => saveBankSend(!send)} aria-pressed={send} className={`${chip(send)} px-3`} data-testid="bank-send">
          {BANK_SETTINGS_WORDS.send}
        </button>
      </div>
      <div className="mb-1.5 grid grid-cols-4 gap-1">
        {BANK_VOICES.map((v) => (
          <button key={v.id} onClick={() => void save({ ...spec, voice: v.id })} aria-pressed={spec.voice === v.id} className={chip(spec.voice === v.id)} title={v.note} data-testid={`bank-voice-${v.id}`}>
            {v.ja}
          </button>
        ))}
      </div>
      {slider(BANK_SETTINGS_WORDS.pitch, 'pitch', BANK_PITCH_MIN, BANK_PITCH_MAX, 0.5)}
      {slider(BANK_SETTINGS_WORDS.speed, 'speed', BANK_SPEED_RANGE[0], BANK_SPEED_RANGE[1], 0.05)}
      {slider(BANK_SETTINGS_WORDS.character, 'character', -1, 1, 0.1, [BANK_SETTINGS_WORDS.round, BANK_SETTINGS_WORDS.bright])}
      <button onClick={() => void trySample(spec)} className="min-h-[36px] w-full rounded-xl border border-[rgba(240,215,150,.3)] text-[12.5px] text-[#f1dfae]" data-testid="bank-sample">
        {BANK_SETTINGS_WORDS.sample}
      </button>
    </div>
  );
}
