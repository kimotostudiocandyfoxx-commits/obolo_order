'use client';

import { animalOf, type Bati2Season, type BatiFormView } from '@obolo/shared';
import { useEffect, useState } from 'react';
import { BatiGacha } from '@/components/onboarding/BatiSteps';
import { VoiceField } from '@/components/onboarding/StoryExtras';

/** the egg cracked over the water: the approved eggs' picture (story half-eggs-winter-summer-1, M-R499) */
const EGGS_BG = '/onboarding/s/half-eggs-winter-summer-1.jpg';

/**
 * H1 (半月編 HALF-S001, M-R493): {bati2}'s birth. OBOLON 「好きな動物を、教えてほしい。」 — a big mic in the middle, 「話して
 * みよう」 with small examples, 〔文字で答える〕 in the corner (VoiceField). The words as said go in the bubble; {animal} is
 * the animal's name only (shared animalOf). Then the chosen egg glows and cracks and the four forms of the egg × the
 * animal float over the water (the food gacha's ritual, BatiGacha); the one tapped becomes {bati2}.
 */
export function Bati2Birth({
  egg,
  mode,
  animal,
  onSaid,
  onForms,
  onPick,
  onDone,
}: {
  egg: Bati2Season;
  /** 'ask': the animal by voice (then the story goes on: OBOLON 「、、、そうか、わかった。」); 'hatch': the egg cracks */
  mode: 'ask' | 'hatch';
  /** the animal kept at 'ask' (the hatch's seed) */
  animal: string;
  /** the words as said (shown in the bubble) and the animal kept */
  onSaid: (said: string, animal: string) => void;
  /** the egg cracks: the four forms (painted ≈30 s; the gacha's orbs breathe meanwhile) */
  onForms: (animal: string) => Promise<BatiFormView[]>;
  /** the form tapped becomes {bati2}: its picture */
  onPick: (id: string) => Promise<string>;
  /** 'hatch': the picture of {bati2}; 'ask': '' */
  onDone: (url: string) => void;
}) {
  const [said, setSaid] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [forms, setForms] = useState<BatiFormView[] | null>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    if (mode !== 'hatch') return;
    let live = true;
    setErr(null);
    onForms(animal)
      .then((f) => live && setForms(f))
      .catch((e: unknown) => {
        if (!live) return;
        const code = (e as { code?: string } | null)?.code;
        setErr(code === 'MODERATION' ? 'その言葉では、生まれなかった……' : 'うまく生まれなかった……');
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, animal, tries]);

  if (mode === 'hatch') {
    if (err)
      return (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-end gap-3 bg-black/70 px-6 pb-16" data-testid="bati2-birth-retry">
          <p className="text-center text-sm text-rose-200">{err}</p>
          <button onClick={() => setTries((n) => n + 1)} className="rounded-full border border-amber-200/80 px-8 py-3 tracking-widest text-amber-50">
            もう一度
          </button>
        </div>
      );
    return <BatiGacha egg={egg === 'winter' ? 'moon' : 'sun'} bg={EGGS_BG} forms={forms} onPick={onPick} onDone={onDone} />;
  }

  const go = () => {
    const words = said.trim();
    if (!words) return;
    onSaid(words, animalOf(words));
    onDone('');
  };
  return (
    <div className="pb-safe absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black via-black/85 to-transparent px-6 pt-20" data-testid="bati2-birth">
      <div className="mx-auto mb-4 flex max-w-sm animate-[fadeUp_0.6s_ease-out] flex-col gap-3">
        <p className="text-center text-sm tracking-widest text-amber-50/85">話してみよう</p>
        <VoiceField steady value={said} onChange={setSaid} placeholder="例：ねこ／おおかみ／ペンギン／りゅう" maxLength={30} />
        <button onClick={go} disabled={!said.trim()} className="rounded-full border border-amber-200/80 bg-gradient-to-b from-amber-200/25 to-amber-500/10 py-3.5 text-lg tracking-widest text-amber-50 disabled:opacity-40">
          これにする
        </button>
      </div>
    </div>
  );
}
