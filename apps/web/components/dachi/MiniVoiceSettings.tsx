'use client';

import { MicMark } from './ChatDock';
import { MINI_ANIMAL_LABEL, MINI_ANIMALS, MINI_PITCH_LABEL, MINI_PITCHES, LOOK_ANIMAL_KEY, miniPitchOf } from '@obolo/shared';
import { useState } from 'react';
import { useAuth } from '@/lib/auth';
import { playMiniVoice } from '@/lib/voice/miniVoice';
import { measureMyPitch, miniSpecOf, saveMiniPrefs, useMiniPrefs } from '@/lib/voice/miniVoicePrefs';

/**
 * Your mini voice (client 2026-12-09): the animal and the pitch step (ひくめ / ふつう / たかめ — never a gender label),
 * kept on this phone; 「声の高さをはかる」 listens to 3 seconds of your voice here (nothing is uploaded) and picks the
 * step. Each choice plays a short sample. In the talk's rune dial, under ギャグ / 演出.
 */
const SAMPLE = 'やっほー、げんき？';
export const MINI_SETTINGS_WORDS = {
  title: 'ミニ声',
  animal: 'どうぶつ',
  pitch: '声の高さ',
  measure: '自分の声ではかる',
  measuring: '3秒、なにか話してね…',
  measured: (p: string) => `「${p}」にしたよ`,
  failed: 'うまくはかれなかったよ',
} as const;

export function MiniVoiceSettings() {
  const { me } = useAuth();
  const prefs = useMiniPrefs();
  const spec = miniSpecOf(me?.id ?? '', prefs, me?.story?.[LOOK_ANIMAL_KEY]);
  const [note, setNote] = useState<string | null>(null);
  const [measuring, setMeasuring] = useState(false);
  const pick = (p: Parameters<typeof saveMiniPrefs>[0]) => {
    saveMiniPrefs(p);
    void playMiniVoice(SAMPLE, { ...spec, ...p });
  };
  const measure = async () => {
    setMeasuring(true);
    setNote(MINI_SETTINGS_WORDS.measuring);
    try {
      const hz = await measureMyPitch(3000);
      if (!hz) return setNote(MINI_SETTINGS_WORDS.failed);
      const step = miniPitchOf(hz);
      saveMiniPrefs({ measuredHz: hz, pitch: step });
      setNote(MINI_SETTINGS_WORDS.measured(MINI_PITCH_LABEL[step]));
      void playMiniVoice(SAMPLE, { ...spec, pitch: step });
    } catch {
      setNote(MINI_SETTINGS_WORDS.failed);
    } finally {
      setMeasuring(false);
    }
  };
  const chip = (on: boolean) => `min-h-[38px] rounded-xl px-2 text-[13px] font-bold ${on ? 'bg-[linear-gradient(180deg,#fff3cf,#e2c27a)] text-[#2a1d05]' : 'border border-[rgba(240,215,150,.25)] bg-white/[.05] text-[#f4f1ff]'}`;
  return (
    <div className="mb-2 border-t border-[rgba(240,215,150,.18)] pt-2" data-testid="mini-settings">
      <p className="mb-1 px-1 text-[12.5px] font-bold tracking-[0.1em] text-amber-100/90">{MINI_SETTINGS_WORDS.title}</p>
      <div className="mb-1.5 grid grid-cols-4 gap-1">
        {MINI_ANIMALS.map((a) => (
          <button key={a} onClick={() => pick({ animal: a })} aria-pressed={spec.animal === a} className={chip(spec.animal === a)} data-testid={`mini-animal-${a}`}>
            {MINI_ANIMAL_LABEL[a]}
          </button>
        ))}
      </div>
      <div className="mb-1.5 flex gap-1">
        {MINI_PITCHES.map((p) => (
          <button key={p} onClick={() => pick({ pitch: p })} aria-pressed={spec.pitch === p} className={`flex-1 ${chip(spec.pitch === p)}`} data-testid={`mini-pitch-${p}`}>
            {MINI_PITCH_LABEL[p]}
          </button>
        ))}
      </div>
      <button onClick={() => void measure()} disabled={measuring} className="min-h-[36px] w-full rounded-xl border border-[rgba(240,215,150,.3)] text-[12.5px] text-[#f1dfae] disabled:opacity-60" data-testid="mini-measure">
        <MicMark className="mr-1" />
        {MINI_SETTINGS_WORDS.measure}
      </button>
      {note && <p className="mt-1 px-1 text-[11.5px] text-[#c9cff5]/85" role="status">{note}</p>}
    </div>
  );
}
