'use client';

import { NEO_PITCH, parseTtsUrl, pauseText } from '@obolo/shared';
import { getBlob } from './api/idb';
import { audioCtx } from './onboarding/audio';
import { playClip, type Clip } from './voice/webVoice';

/**
 * One shared <audio> element for voice playback: starting a clip stops the previous one,
 * and reusing a single element keeps iOS Safari happy (it is "unlocked" by the first tap).
 * URL schemes: https:// (Bunny CDN / API), idb:<id> (demo recordings), tts:<text> / tts:<style>.<neo>:<text>
 * (speech synthesis: sample voices and the NEO voice).
 */
type Listener = (state: { url: string | null; playing: boolean; progress: number }) => void;

let el: HTMLAudioElement | null = null;
let currentUrl: string | null = null;
/** what the <audio> element holds (its events only count while that is the current clip) */
let elUrl: string | null = null;
let objectUrl: string | null = null;
const listeners = new Set<Listener>();
let ttsTimer: ReturnType<typeof setInterval> | null = null;
let ttsWatchdog: ReturnType<typeof setTimeout> | null = null;
let ttsSeq = 0;
/** M-R239: the clip playing through Web Audio (it keeps quiet with the silent switch on); the element is the fallback */
let web: { url: string; clip: Clip; timer: ReturnType<typeof setInterval> } | null = null;
let webSeq = 0;

function stopWeb() {
  if (!web) return;
  clearInterval(web.timer);
  web.clip.stop();
  web = null;
}

/** plays through Web Audio; false when there is no Web Audio at all (then the <audio> element) */
async function playWeb(url: string, key = url): Promise<boolean> {
  if (!audioCtx()) return false;
  const seq = ++webSeq;
  const clip = await playClip(url);
  if (seq !== webSeq || currentUrl !== key) {
    clip?.stop();
    return true;
  }
  if (!clip) throw new Error('could not play');
  const started = Date.now();
  const timer = setInterval(() => emit(true, Math.min(0.99, (Date.now() - started) / 1000 / clip.duration)), 150);
  web = { url: key, clip, timer };
  emit(true, 0);
  void clip.done.then(() => {
    if (web?.clip !== clip) return;
    clearInterval(timer);
    web = null;
    emit(false, Math.min(1, (Date.now() - started) / 1000 / clip.duration));
  });
  return true;
}

function emit(playing: boolean, progress = 0) {
  for (const l of listeners) l({ url: currentUrl, playing, progress });
}

function audio(): HTMLAudioElement {
  if (!el) {
    el = new Audio();
    el.preload = 'auto';
    const mine = () => elUrl !== null && elUrl === currentUrl;
    el.addEventListener('timeupdate', () => el && mine() && emit(!el.paused, el.duration ? el.currentTime / el.duration : 0));
    el.addEventListener('ended', () => mine() && emit(false, 1));
    el.addEventListener('pause', () => el && mine() && emit(false, el.duration ? el.currentTime / el.duration : 0));
    el.addEventListener('play', () => mine() && emit(true, 0));
  }
  return el;
}

export function subscribeAudio(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function stopAudio() {
  stopWeb();
  if (el && !el.paused) el.pause();
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  if (ttsTimer) clearInterval(ttsTimer);
  if (ttsWatchdog) clearTimeout(ttsWatchdog);
  ttsTimer = null;
  ttsWatchdog = null;
  emit(false);
}

export async function toggleAudio(url: string): Promise<void> {
  if (currentUrl === url && web?.url === url) {
    stopWeb();
    emit(false);
    return;
  }
  if (currentUrl === url && el && !el.paused) {
    el.pause();
    return;
  }
  // Safari drops an utterance spoken right after cancel(): give it a moment when one was talking
  const wasSpeaking = typeof speechSynthesis !== 'undefined' && (speechSynthesis.speaking || speechSynthesis.pending);
  stopAudio();
  currentUrl = url;

  if (url.startsWith('tts:')) {
    const tts = parseTtsUrl(url)!;
    const text = tts.text;
    // client 2026-11-30: a written pause (「、、、」「……」) is read as one 、 at most (@obolo/shared voicePause.ts)
    const u = new SpeechSynthesisUtterance(pauseText(text));
    u.lang = /[\u3040-\u30ff\u4e00-\u9faf]/.test(text) ? 'ja-JP' : 'en-US';
    const voice = speechSynthesis.getVoices().find((v) => v.lang.replace('_', '-').startsWith(u.lang.slice(0, 2)));
    if (voice) u.voice = voice;
    u.rate = tts.style?.rate ?? 1.05;
    // NEO voice: the style's pitch × the NEO form's own pitch (P-VOICE-1)
    u.pitch = Math.min(2, Math.max(0, (tts.style?.pitch ?? 1) * (NEO_PITCH[tts.neo ?? ''] ?? 1)));
    u.volume = tts.style?.volume ?? 1;
    const started = Date.now();
    const est = Math.max(1500, (text.length * 140) / (u.rate || 1));
    const seq = ++ttsSeq;
    const finish = (progress = 1) => {
      if (seq !== ttsSeq || currentUrl !== url) return;
      if (ttsTimer) clearInterval(ttsTimer);
      if (ttsWatchdog) clearTimeout(ttsWatchdog);
      ttsTimer = null;
      ttsWatchdog = null;
      emit(false, progress);
    };
    u.onend = () => finish(1);
    // could not speak: move on without counting it as heard
    u.onerror = () => finish(0);
    ttsTimer = setInterval(() => emit(true, Math.min(0.98, (Date.now() - started) / est)), 150);
    // a voice that never starts or never reports its end must not hold up the next one
    ttsWatchdog = setTimeout(() => {
      speechSynthesis.cancel();
      finish(0);
    }, est * 1.8 + 2500);
    if (wasSpeaking) setTimeout(() => seq === ttsSeq && speechSynthesis.speak(u), 80);
    else speechSynthesis.speak(u);
    emit(true, 0);
    return;
  }

  if (await playWeb(url)) return;
  const a = audio();
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = null;
  if (url.startsWith('idb:')) {
    const blob = await getBlob(url.slice(4));
    if (!blob) throw new Error('missing clip');
    objectUrl = URL.createObjectURL(blob);
    elUrl = url;
    a.src = objectUrl;
  } else {
    elUrl = url;
    a.src = url;
  }
  await a.play();
}

/** Plays a local blob (composer preview). */
export async function playBlob(blob: Blob, key: string): Promise<void> {
  stopAudio();
  currentUrl = key;
  elUrl = key;
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = URL.createObjectURL(blob);
  if (await playWeb(objectUrl, key)) return;
  const a = audio();
  a.src = objectUrl;
  await a.play();
}

/** Resumes the clip that was paused (true), or false when `url` is not the paused clip. */
export function resumeAudio(url: string): boolean {
  if (!el || currentUrl !== url || elUrl !== url || !el.paused || el.ended) return false;
  void el.play().catch(() => undefined);
  return true;
}

/** Pauses the current clip where it is (resumeAudio picks it up again). */
export function pauseAudio() {
  if (el && !el.paused) el.pause();
}
