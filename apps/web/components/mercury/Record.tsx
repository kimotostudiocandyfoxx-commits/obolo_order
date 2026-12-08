import { Sticker } from '@/components/jupiter/sticker';
import type { StickerMade } from '@/lib/onboarding/made';

/** A record with the art in its middle (spins while it plays) — kept from the day-5 Mercury lesson of before */
export function Record({ s, playing, size = 200 }: { s: StickerMade; playing: boolean; size?: number }) {
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <div className={`absolute inset-0 rounded-full bg-[repeating-radial-gradient(circle,#111_0_2px,#222_2px_4px)] shadow-2xl ${playing ? 'animate-[spin_4s_linear_infinite]' : ''}`}>
        <div className="absolute inset-[18%]">
          <Sticker s={s} size={size * 0.64} />
        </div>
      </div>
      <span className="absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/90" />
    </div>
  );
}
