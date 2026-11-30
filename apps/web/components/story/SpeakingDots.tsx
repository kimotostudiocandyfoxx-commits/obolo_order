/**
 * The three dots that bounce while a character is about to speak (the story's chat bubbles) — the same motion wherever
 * something is "on its way": client 2026-11-30, also above 「文字にしています…」 while the mic's words are being written
 * (components/onboarding/StoryExtras.tsx VoiceField). `globals.css` typingDot.
 */
export function SpeakingDots({ className = '', dot = 'h-1.5 w-1.5 bg-amber-100/80', testId }: { className?: string; dot?: string; testId?: string }) {
  // a caller's own gap wins (two gap classes would fight)
  const gap = /(^|\s)gap-/.test(className) ? '' : 'gap-1.5';
  return (
    <span className={`flex items-center ${gap} ${className}`} aria-label="…" role="img" data-testid={testId}>
      {[0, 1, 2].map((d) => (
        <span key={d} className={`rounded-full ${dot}`} style={{ animation: `typingDot 1s ${d * 0.16}s ease-in-out infinite` }} />
      ))}
    </span>
  );
}
