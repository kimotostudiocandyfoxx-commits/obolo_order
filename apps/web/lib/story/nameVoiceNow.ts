import type { LineVoiceNowBody, LineVoiceNowView } from '@obolo/shared';
import type { Step } from '@/lib/onboarding/script';
import { voiceKey } from './voice';

/**
 * M-R350 (client 2026-11-29): OBOLON says the name right after it is given. The first line with {name} after the
 * story's name step is voiced at once (POST /voice/lines/now); the player holds a short 間 for it (OBOLON silent, the
 * light breathing) up to NAME_VOICE_WAIT_MS, then goes on without it — a line marked needsVoice is then skipped
 * (words and voice), any other plays its fixed words.
 */
export const NAME_VOICE_WAIT_MS = 5000;

/** steps the player runs through without stopping (nothing said, nothing asked) */
const PASS = new Set<Step['t']>(['label', 'set', 'scene', 'bgm', 'se', 'cam', 'face', 'fore', 'sprite', 'cutin', 'motes', 'enter', 'fx', 'screen', 'clock']);

export interface NameLineAhead {
  index: number;
  who: string;
  text: string;
  /** the name-lines.json key (as the background asks use) */
  key: string;
  /** it comes right after the name step (only silent steps between): the player waits for its voice */
  next: boolean;
}

/** the first spoken line with {name} after the name step at `from` (null: none on this day) */
export function nameLineAfter(steps: Step[], from: number): NameLineAhead | null {
  let next = true;
  for (let k = from + 1; k < steps.length; k++) {
    const s = steps[k];
    if (s.t === 'say' && s.text.includes('{name}')) return { index: k, who: s.voice ?? s.who, text: s.text, key: voiceKey(s.who, undefined, s.text), next };
    if (!PASS.has(s.t)) next = false;
  }
  return null;
}

/**
 * Ask for the line's voice now. Resolves with its file, or null when it is not there within `wait` ms (or cannot be
 * made); `late` gets a file that comes after that (kept for when the line is shown again).
 */
export function nameVoiceNow(
  ask: (body: LineVoiceNowBody) => Promise<LineVoiceNowView>,
  body: LineVoiceNowBody,
  wait = NAME_VOICE_WAIT_MS,
  late?: (url: string) => void,
): Promise<string | null> {
  const call = ask(body).then(
    (r) => r.url,
    () => null,
  );
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), wait)));
  return Promise.race([call, timeout]).then((url) => {
    clearTimeout(timer);
    if (!url && late) void call.then((u) => u && late(u));
    return url;
  });
}
