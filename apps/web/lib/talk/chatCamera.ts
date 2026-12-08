import type { FxLevel } from './chatFx';
import { lineKind, type Direction } from './direction';

/**
 * client 2026-12-08 — the camera grammar of a ダチ / group talk, by the viewer's 演出:
 *  - ひかえめ ('calm'): none — the side-by-side stage as it was
 *  - ふつう / つよめ, a talk of two: shot / reverse-shot (切り返し) — the one speaking faces the camera, big and lit; the
 *    listener's back in the blurred foreground when their back view exists (else a close-up "ギュン" on the speaker);
 *    a new speaker is a CUT to the reverse angle; the same speaker again holds (つよめ pushes in a little more)
 *  - a shared moment (a laugh, a gift — a work or a file, a sticker-like short cheer): a wide two-shot
 *  - a shout at つよめ: the punch (a fast push with a small shake); at ふつう a close-up
 *  - a group: a close-up on the speaker with a quick spotlight cut; when several have spoken within moments, wide
 * Only lines of the talk get a direction (the stage plays them as it plays the story's).
 */
export type ChatLine = { id: string; who: string; text: string; kind: 'voice' | 'text' | 'work' | 'file'; at: number };

const SHARED = /[wｗ]{2,}|笑|ありがと|おめでと|やった|最高|すご[いー]|わーい|ナイス|👍|🎉|😂|🤣/;
const BURST_MS = 15_000;

export function chatDirections(lines: readonly ChatLine[], o: { level: FxLevel; selfId?: string; backs: ReadonlySet<string>; group?: boolean }): Map<string, Direction> {
  const out = new Map<string, Direction>();
  if (o.level === 'calm') return out;
  const self = o.selfId ?? 'me';
  const strong = o.level === 'strong';
  let prev: ChatLine | null = null;
  lines.forEach((l, k) => {
    const newSpeaker = !prev || prev.who !== l.who;
    const listener = newSpeaker && prev ? prev.who : self === l.who ? (prev?.who ?? l.who) : self;
    const kind = lineKind(l.text);
    let d: Direction;
    if (o.group) {
      // several voices within moments: everyone in view; else the spotlight on whoever speaks
      const recent = lines.slice(Math.max(0, k - 2), k + 1);
      const voices = new Set(recent.filter((r) => l.at - r.at < BURST_MS).map((r) => r.who));
      if (voices.size >= 3 || (voices.size >= 2 && SHARED.test(l.text))) d = { shot: 'wide', cut: newSpeaker };
      else if (kind === 'shout' && strong) d = { shot: 'punch', cut: newSpeaker, stir: true };
      else d = { shot: 'mcu', cut: newSpeaker };
    } else if (l.kind === 'work' || l.kind === 'file' || SHARED.test(l.text)) d = { shot: 'two', cut: newSpeaker };
    else if (kind === 'shout') d = strong ? { shot: 'punch', cut: newSpeaker, stir: true } : { shot: 'mcu', cut: newSpeaker };
    else if (o.backs.has(listener) && listener !== l.who) d = { shot: 'ots', on: listener, cut: newSpeaker };
    else d = { shot: newSpeaker || !strong ? 'mcu' : 'push', cut: newSpeaker };
    out.set(l.id, d);
    prev = l;
  });
  return out;
}
