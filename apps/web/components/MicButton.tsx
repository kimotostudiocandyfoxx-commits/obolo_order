'use client';

import { MoonMic, SigilMicGlyph, StopGlyph } from '@/components/dachi/MoonMic';

/**
 * The big mic of every text box (client decision 2026-10-07: mic first). Tap = start / stop.
 * Shows what is being heard while listening and a short hint on how to fix a part.
 */
export function MicButton({
  listening,
  interim,
  supported,
  error,
  onToggle,
  size = 76,
  caption,
  advice,
  thinking = false,
  level,
}: {
  listening: boolean;
  interim: string;
  supported: boolean;
  error: 'denied' | 'failed' | null;
  onToggle: () => void;
  size?: number;
  /** replaces the default hint under the button */
  caption?: string;
  /** what to do about a mic that could not hear (lib/mic/core micAdvice) */
  advice?: string;
  /** the recording is being turned into words */
  thinking?: boolean;
  /** the voice's level 0..1 (lib/useDictation `level`): the light round the mic */
  level?: number | null;
}) {
  return (
    <div className="flex flex-col items-center">
      {/* client 2026-12-11: the 魔方陣 mic (components/dachi/MoonMic) — every mic of the app is the same one; `size` scales it */}
      <span style={{ transform: `scale(${(size / 104).toFixed(3)})`, margin: `${((size / 104 - 1) * 78).toFixed(0)}px` }}>
        <MoonMic level={listening && !thinking ? (level ?? null) : null} active={listening} disabled={!supported} onClick={onToggle} label={listening ? '録音をとめる' : '話して入力'} testId="mic-button">
          {listening ? <StopGlyph /> : <SigilMicGlyph />}
        </MoonMic>
      </span>
      <p className="mt-2 min-h-[1.25rem] text-center text-xs font-black text-violet-500">
        {caption ??
          (!supported
          ? 'このブラウザではマイクが使えないので、文字で入力してね'
          : thinking
            ? (interim || '…')
          : !listening && advice
            ? advice
          : error === 'denied'
            ? 'マイクが許可されていないよ'
            : error === 'failed'
              ? 'うまく聞き取れなかった…もう一度タップしてね'
              : listening
                ? interim || 'きいてるよ… 話しおわったら、もう一度タップ'
                : 'タップして話してね')}
      </p>
    </div>
  );
}
