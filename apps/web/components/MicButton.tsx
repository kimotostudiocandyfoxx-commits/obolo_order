'use client';

import { MicAura } from '@/components/mic/MicAura';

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
      <button
        type="button"
        onClick={onToggle}
        disabled={!supported}
        aria-label={listening ? '録音をとめる' : '話して入力'}
        className={`relative flex items-center justify-center rounded-full text-white shadow-[0_6px_0_rgba(150,80,190,.35)] transition active:translate-y-0.5 disabled:opacity-40 ${
          listening ? 'bg-gradient-to-br from-rose-400 to-pink-500' : 'bg-gradient-to-br from-[#f39bd0] to-[#b58cff]'
        }`}
        style={{ width: size, height: size }}
      >
        <MicAura level={level ?? null} active={listening && !thinking} spread={0.7} light />
        {listening ? (
          <span className="relative block rounded-md bg-white" style={{ width: size * 0.3, height: size * 0.3 }} />
        ) : (
          <svg className="relative" width={size * 0.46} height={size * 0.46} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
            <rect x="8.5" y="3" width="7" height="12" rx="3.5" fill="currentColor" />
            <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
          </svg>
        )}
      </button>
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
