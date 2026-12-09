import type { MicEnv } from './core';

/**
 * Where the words shown WHILE a ダチ voice message is spoken come from (client 2026-12-09: 「iPhone だったり Android に
 * 入っている無料の読み取り機能だと微妙なの？…お金かかんないからそっちがいい」).
 *
 *  'browser' — the phone's own recogniser (free): Chrome / Edge on Android and the desktop, where it runs beside the
 *              recorder without silencing it.
 *  'none'    — nothing live (Firefox, in-app browsers on Android; iPhone / iPad beside a recorder, where Safari's
 *              recogniser and the recorder would silence each other): the server hears the take after the stop.
 *  (The paid ElevenLabs live words for iPhone / iPad were removed on 2026-12-09: there the take's own words, heard by
 *  the server after the stop, fill the panel.)
 *
 * Whichever gave the words, they go WITH the take (POST /dachi/voice?words=…) so the take is never heard a second time
 * (no second paid call): the server hears it only when no live words came.
 *
 * `sendsRecording` false (shared DACHI_VOICE_SENDS_RECORDING — the "mini voice" being evaluated sends the words only):
 * no recorder runs while speaking, so iPhone / iPad use their free recogniser alone too (`record: false`).
 *
 * What the iPhone / iPad recogniser is relied on for (WebKit's webkitSpeechRecognition, Safari 14.5+, checked 2026-12):
 * `lang = 'ja-JP'` and `interimResults = true` are passed to the system recogniser; `continuous` is unreliable there
 * (it may end after a pause, or keep growing one result), so the hook restarts on `onend` and rebuilds the text from
 * every result each time; Apple's recogniser ends a session after about a minute — the voice message's own cap is
 * shorter. Running it at the same time as getUserMedia is what does not work.
 */
export type LiveEngine = 'browser' | 'none';
export type LivePlan = { engine: LiveEngine; record: boolean };

export function liveWordsPlan(o: { env: Pick<MicEnv, 'os' | 'inApp'>; hasRecognizer: boolean; sendsRecording: boolean }): LivePlan {
  const ios = o.env.os === 'ios';
  if (!o.sendsRecording) return { engine: o.hasRecognizer ? 'browser' : 'none', record: false };
  // beside the recorder: the free recogniser wherever it does not fight the recorder for the microphone
  if (o.hasRecognizer && !ios && !o.env.inApp) return { engine: 'browser', record: true };
  return { engine: 'none', record: true };
}

/** the words the card keeps: the live words, unless they are empty or clearly cut short beside the take's own */
export function pickCaption(live: string, heard: string): string {
  const l = live.trim();
  const h = heard.trim();
  if (!l) return h;
  if (!h) return l;
  return [...l].length >= 0.6 * [...h].length ? l : h;
}

