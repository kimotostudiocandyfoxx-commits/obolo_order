'use client';

/**
 * client 2026-12-12 (chat style lab) — the chat's text in the AC world. A line is written like glowing ink: each
 * character blooms in with a soft gold/persona-colour glow that settles into crisp readable text, in step with the
 * melody (one note per two characters, lib/talk/melody). Emphasis words (the "!" phrase, praise / love / magic words)
 * are gilded. Time-driven (`ms` since the line started) so the lab can render any frame; reduced motion: plain text.
 *
 * Type: body = Zen Maru Gothic 700 (round, very readable on phones); names / emphasis / banners = Shippori Mincho B1
 * (elegant display mincho); Latin = Cinzel.
 */
export const FONT_HREF = 'https://fonts.googleapis.com/css2?family=Shippori+Mincho+B1:wght@700;800&family=Cinzel:wght@600;700&family=Zen+Maru+Gothic:wght@700&display=swap';
export const BODY = "'Zen Maru Gothic', 'Hiragino Maru Gothic ProN', system-ui, sans-serif";
export const DISPLAY = "'Shippori Mincho B1', 'Shippori Mincho', 'Hiragino Mincho ProN', serif";
export const LATIN = "'Cinzel', 'Shippori Mincho B1', serif";

const EMPH = /(最高|大好き|好き|魔法|すごい|やった|おめでとう|天才|神|シャケ|忘れてた)/;

/** which characters are emphasised: an emphasis word, or the phrase right before a "！" */
export function emphasisMask(text: string): boolean[] {
  const ch = [...text];
  const mask = ch.map(() => false);
  let m: RegExpExecArray | null;
  const re = new RegExp(EMPH.source, 'g');
  const s = ch.join('');
  while ((m = re.exec(s))) {
    const start = [...s.slice(0, m.index)].length;
    for (let i = 0; i < [...m[0]].length; i++) mask[start + i] = true;
  }
  ch.forEach((c, i) => {
    if (!/[!！]/.test(c)) return;
    for (let j = i - 1; j >= 0 && j >= i - 4 && !/[、。！!？?\s]/.test(ch[j]); j--) mask[j] = true;
  });
  return mask;
}

export function RuneText({ text, ms, msPerChar, hue, level, still = false }: { text: string; ms: number; msPerChar: number; hue: number; level: 1 | 2 | 3; still?: boolean }) {
  const ch = [...text];
  const mask = emphasisMask(text);
  const glow = `hsl(${hue} 90% 72%)`;
  return (
    <span style={{ fontFamily: BODY, letterSpacing: '0.02em' }}>
      {ch.map((c, i) => {
        const age = still ? 9999 : ms - i * msPerChar;
        if (age < 0) return <span key={i} style={{ opacity: 0 }}>{c}</span>;
        const k = Math.min(1, age / 380); // 0 → just written, 1 → settled
        const emph = mask[i];
        const bloom = (1 - k) * (emph ? 1 : 0.8);
        return (
          <span
            key={i}
            style={{
              display: 'inline-block',
              opacity: Math.min(1, 0.25 + k * 1.2),
              transform: `translateY(${(1 - k) * 4}px) scale(${1 + bloom * 0.12})`,
              filter: k < 1 ? `blur(${(1 - k) * 1.4}px)` : undefined,
              fontFamily: emph ? DISPLAY : undefined,
              fontWeight: emph ? 800 : 700,
              fontSize: emph && level >= 2 ? '1.12em' : undefined,
              ...(emph
                ? { background: 'linear-gradient(180deg,#fffbe8 0%,#f7d77d 55%,#c8902e 100%)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }
                : { color: '#fbf8ff' }),
              textShadow: emph ? undefined : `0 0 ${2 + bloom * 14}px ${glow}, 0 1px 2px rgba(0,0,0,0.6)`,
              ...(emph ? { filter: `drop-shadow(0 0 ${3 + bloom * 12}px ${glow}) drop-shadow(0 1px 1px rgba(0,0,0,.6))${k < 1 ? ` blur(${(1 - k) * 1.2}px)` : ''}` } : {}),
            }}
          >
            {c}
          </span>
        );
      })}
    </span>
  );
}

/** the crystal speech bubble: dark glass, a gold hairline, filigree corners and a name plate in the persona's colour */
export function CrystalBubble({ name, hue, level, children }: { name: string; hue: number; level: 1 | 2 | 3; children: React.ReactNode }) {
  const edge = `hsl(${hue} 70% 72%)`;
  const corner = (r: number) => (
    <svg width="26" height="26" viewBox="0 0 26 26" className="absolute" style={{ transform: `rotate(${r}deg)`, ...(r === 0 ? { left: 4, top: 4 } : r === 90 ? { right: 4, top: 4 } : r === 180 ? { right: 4, bottom: 4 } : { left: 4, bottom: 4 }) }} aria-hidden>
      <path d="M2 22 V8 Q2 2 8 2 H22" fill="none" stroke="#f5d27a" strokeWidth="1.2" />
      <path d="M6 22 V11 Q6 6 11 6 H22" fill="none" stroke="#f5d27a" strokeOpacity=".45" strokeWidth=".8" />
      <circle cx="8" cy="8" r="1.6" fill="#f5d27a" />
    </svg>
  );
  return (
    <div
      className="relative rounded-[18px] px-5 pb-4 pt-6"
      style={{
        background: 'linear-gradient(160deg, rgba(30,26,70,0.82), rgba(10,10,32,0.86))',
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
        border: `1px solid rgba(245,210,122,0.55)`,
        boxShadow: `inset 0 0 0 3px rgba(10,10,32,0.6), inset 0 0 0 4px ${edge.replace(')', ' / 0.35)')}, 0 0 ${level >= 2 ? 30 : 18}px ${edge.replace(')', ' / 0.35)')}`,
      }}
    >
      {[0, 90, 180, 270].map(corner)}
      {/* the name plate */}
      <div
        className="absolute -top-3 left-5 flex items-center gap-1.5 rounded-full px-3 py-[3px]"
        style={{ background: 'linear-gradient(180deg,#2a2150,#140f2e)', border: '1px solid #f5d27a', boxShadow: `0 0 10px ${edge.replace(')', ' / 0.5)')}` }}
      >
        <span className="h-2 w-2 rotate-45" style={{ background: edge, boxShadow: `0 0 6px ${edge}` }} />
        <span style={{ fontFamily: DISPLAY, fontWeight: 800, letterSpacing: '0.25em', fontSize: 12, color: '#f5e2ad' }}>{name}</span>
      </div>
      <div className={level >= 2 ? 'text-[21px] leading-[1.5]' : 'text-[18px] leading-[1.6]'}>{children}</div>
    </div>
  );
}
