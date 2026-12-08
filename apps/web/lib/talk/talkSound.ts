/**
 * The talks' sound (client 2026-12-08: バティにたのむ): the talk screens keep no mute button — {bati} mutes and
 * unmutes ("音を消して", or its first chip while a voice plays). One flag for every talk (kept on the device) and whether
 * a voice is playing now (so {bati} guesses the chip). TalkScene follows `TALK_SOUND_EVENT`.
 */
export const TALK_MUTE_KEY = 'obolo.talk.muted';
export const TALK_SOUND_EVENT = 'obolo:talk-sound';

let playing = false;

export function isTalkMuted(): boolean {
  try {
    return localStorage.getItem(TALK_MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setTalkMuted(on: boolean) {
  try {
    if (on) localStorage.setItem(TALK_MUTE_KEY, '1');
    else localStorage.removeItem(TALK_MUTE_KEY);
  } catch {
    /* private mode: this visit only */
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(TALK_SOUND_EVENT, { detail: { muted: on } }));
}

export function isTalkPlaying(): boolean {
  return playing;
}

export function setTalkPlaying(on: boolean) {
  playing = on;
}
