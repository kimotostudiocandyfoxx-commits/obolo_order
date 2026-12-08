import type { MicEnv } from './core';

/**
 * Where the words shown WHILE a ダチ voice message is spoken come from (client 2026-12-09: 「iPhone だったり Android に
 * 入っている無料の読み取り機能だと微妙なの？…お金かかんないからそっちがいい」).
 *
 *  'browser' — the phone's own recogniser (free): Chrome / Edge on Android and the desktop, where it runs beside the
 *              recorder without silencing it.
 *  'scribe'  — ElevenLabs Scribe v2 Realtime (paid, about ¥0.6 a minute): ONLY iPhone / iPad while the message still
 *              sends the recording. There Safari's recogniser and the recorder are two captures of the one microphone
 *              and one silences the other (lib/mic/hear.ts) — the take would go out empty. The server can turn it off
 *              (LIVE_WORDS=off → the token answers LIVE_OFF) and the page then waits for the take's words.
 *  'none'    — nothing live (Firefox, in-app browsers on Android, …): the server hears the take after the stop.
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
export type LiveEngine = 'browser' | 'scribe' | 'none';
export type LivePlan = { engine: LiveEngine; record: boolean };

export function liveWordsPlan(o: { env: Pick<MicEnv, 'os' | 'inApp'>; hasRecognizer: boolean; sendsRecording: boolean; hasStreamTap: boolean }): LivePlan {
  const ios = o.env.os === 'ios';
  if (!o.sendsRecording) return { engine: o.hasRecognizer ? 'browser' : 'none', record: false };
  // beside the recorder: the free recogniser wherever it does not fight the recorder for the microphone
  if (o.hasRecognizer && !ios && !o.env.inApp) return { engine: 'browser', record: true };
  // the paid live words only on iPhone / iPad (an in-app browser there too: the same WebKit)
  if (ios && o.hasStreamTap) return { engine: 'scribe', record: true };
  return { engine: 'none', record: true };
}

/** after LIVE_OFF (no key, LIVE_WORDS=off) the page stops asking for this visit */
let liveOff = false;
export const liveWordsOff = () => liveOff;
export const markLiveWordsOff = () => void (liveOff = true);
