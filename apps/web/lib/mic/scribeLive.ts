'use client';

import type { DachiLiveToken } from '@obolo/shared';
import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Client 2026-12-09 (the one big mic): the words appear WHILE a ダチ voice message is spoken — on iPhone / iPad too.
 *
 * There the browser's own recogniser cannot run beside the recorder (two captures silence each other: lib/mic/hear.ts),
 * so the words come from ElevenLabs Scribe v2 Realtime, fed from the SAME MediaStream the recorder records (one
 * capture): an AudioWorklet taps it, the samples are brought down to 16 kHz 16-bit PCM and sent over the websocket the
 * page opens with a single-use token from our server (POST /dachi/voice/live — the key never reaches the page).
 *
 * Wire format (ElevenLabs' @elevenlabs/client 1.40 RealtimeConnection, 2026-12):
 *   wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=…&audio_format=pcm_16000
 *     &language_code=ja&commit_strategy=vad
 *   → { message_type: 'input_audio_chunk', audio_base_64, commit, sample_rate: 16000 }
 *   ← { message_type: 'session_started' | 'partial_transcript' | 'committed_transcript', text } (errors: other types)
 *
 * Best effort: any failure just leaves the live words where they are; the take's own words (the server, after the
 * stop) fill in. Price: $0.22 an hour of audio (2026-11), about ¥0.6 a minute.
 */

export const LIVE_RATE = 16000;
/** how much audio goes in one message (ElevenLabs suggests 0.1–1 s chunks) */
const CHUNK_MS = 100;
/** after the stop: how long the last words may take to come back */
const FINISH_MS = 1400;

// ── pure parts (tested) ──

/** float samples at `from` Hz → 16 kHz, averaged per output sample (a plain low-pass for the decimation) */
export function downsample(input: Float32Array, from: number, to = LIVE_RATE): Float32Array {
  if (from === to) return input;
  const ratio = from / to;
  const n = Math.floor(input.length / ratio);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.floor(i * ratio);
    const b = Math.min(input.length, Math.floor((i + 1) * ratio));
    let s = 0;
    for (let j = a; j < b; j++) s += input[j];
    out[i] = b > a ? s / (b - a) : input[a] ?? 0;
  }
  return out;
}

/** float −1..1 → little-endian 16-bit PCM */
export function toPcm16(f: Float32Array): Uint8Array {
  const out = new Uint8Array(f.length * 2);
  const v = new DataView(out.buffer);
  for (let i = 0; i < f.length; i++) {
    const x = Math.max(-1, Math.min(1, f[i]));
    v.setInt16(i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true);
  }
  return out;
}

export function toBase64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

/** the websocket address of one session */
export function liveUrl(t: Pick<DachiLiveToken, 'url' | 'model' | 'token' | 'language'>): string {
  const p = new URLSearchParams({ model_id: t.model, token: t.token, audio_format: 'pcm_16000', language_code: t.language, commit_strategy: 'vad' });
  return `${t.url}?${p}`;
}

export type LiveWords = { committed: string; partial: string };
export const NO_WORDS: LiveWords = { committed: '', partial: '' };

/** one message from ElevenLabs folded into the words so far (committed segments + the one still forming) */
export function foldLive(w: LiveWords, msg: { message_type?: string; text?: string }): LiveWords {
  const text = (msg.text ?? '').trim();
  if (msg.message_type === 'partial_transcript') return { ...w, partial: text };
  if (msg.message_type === 'committed_transcript') return { committed: joinJa(w.committed, text), partial: '' };
  return w;
}
export const liveText = (w: LiveWords) => joinJa(w.committed, w.partial);

/** Japanese runs on without spaces; a space only between two latin words */
function joinJa(a: string, b: string): string {
  if (!a) return b;
  if (!b) return a;
  return /[A-Za-z0-9]$/.test(a) && /^[A-Za-z0-9]/.test(b) ? `${a} ${b}` : a + b;
}

/**
 * The caption the card starts from once the take's own words come back from the server (heard from the whole cleaned
 * take, after the stop). The member watched the live words form, so they stay — unless they are empty, or clearly
 * worse: much shorter than what the whole take gave (cut off at the start / end, under 60 %).
 * A caption the member already touched is never replaced (the caller's rule).
 */
export function pickCaption(live: string, heard: string): string {
  const l = live.trim();
  const h = heard.trim();
  if (!l) return h;
  if (!h) return l;
  return [...l].length >= 0.6 * [...h].length ? l : h;
}

// ── the browser part ──

const WORKLET = `class T extends AudioWorkletProcessor{process(i){const c=i[0]&&i[0][0];if(c)this.port.postMessage(c.slice(0));return true}}registerProcessor('obolo-live-tap',T)`;

type Tap = { stop: () => void };
type Session = { ws: WebSocket | null; tap: Tap | null; done: (() => void) | null; closed: boolean; flush: () => void; send: (b64: string, commit?: boolean) => void };

/** the stream's samples, a block at a time, on a context of its own (iOS: made after the capture opened — meter.ts) */
async function tapStream(stream: MediaStream, onBlock: (f: Float32Array, rate: number) => void): Promise<Tap | null> {
  const C: typeof AudioContext | undefined = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!C) return null;
  const ctx = new C();
  void ctx.resume().catch(() => undefined);
  const src = ctx.createMediaStreamSource(stream);
  // nothing is heard: the tap goes into a silent gain
  const sink = ctx.createGain();
  sink.gain.value = 0;
  sink.connect(ctx.destination);
  let node: AudioNode;
  if (ctx.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
    try {
      await ctx.audioWorklet.addModule(url);
    } finally {
      URL.revokeObjectURL(url);
    }
    const w = new AudioWorkletNode(ctx, 'obolo-live-tap');
    w.port.onmessage = (e: MessageEvent<Float32Array>) => onBlock(e.data, ctx.sampleRate);
    node = w;
  } else {
    // older Safari: the deprecated processor still works
    const sp = ctx.createScriptProcessor(4096, 1, 1);
    sp.onaudioprocess = (e) => onBlock(e.inputBuffer.getChannelData(0).slice(0), ctx.sampleRate);
    node = sp;
  }
  src.connect(node);
  node.connect(sink);
  return {
    stop: () => {
      try {
        src.disconnect();
        node.disconnect();
      } catch {
        /* gone already */
      }
      void ctx.close().catch(() => undefined);
    },
  };
}

/**
 * The live words of one take: open while `stream` is set (the recorder's own stream, only while recording).
 * `finish()` (call it at the stop) asks for the last words and resolves with the whole text, at most FINISH_MS later.
 * `getToken` failing (no key, a member not recorded, the day's cap) simply means no live words.
 */
export function useScribeLive(stream: MediaStream | null, getToken: () => Promise<DachiLiveToken>, enabled = true) {
  const [words, setWords] = useState<LiveWords>(NO_WORDS);
  const now = useRef<LiveWords>(NO_WORDS);
  const session = useRef<Session | null>(null);
  const tokenRef = useRef(getToken);
  tokenRef.current = getToken;

  useEffect(() => {
    if (!stream || !enabled || typeof WebSocket === 'undefined') return;
    const s: Session = { ws: null, tap: null, done: null, closed: false, flush: () => undefined, send: () => undefined };
    session.current = s;
    now.current = NO_WORDS;
    setWords(NO_WORDS);
    const queue: string[] = [];
    let pending: Float32Array[] = [];
    let pendingLen = 0;
    const send = (b64: string, commit = false) => {
      const m = JSON.stringify({ message_type: 'input_audio_chunk', audio_base_64: b64, commit, sample_rate: LIVE_RATE });
      if (s.ws?.readyState === WebSocket.OPEN) s.ws.send(m);
      else if (queue.length < 600) queue.push(m); // the first minute waits for the socket
    };
    const flush = () => {
      if (!pendingLen) return;
      const all = new Float32Array(pendingLen);
      let o = 0;
      for (const p of pending) all.set(p, o), (o += p.length);
      pending = [];
      pendingLen = 0;
      send(toBase64(toPcm16(all)));
    };
    void (async () => {
      // the tap first: the words from the first syllable, even while the token is asked for
      s.tap = await tapStream(stream, (f, rate) => {
        if (s.closed) return;
        const d = downsample(f, rate);
        pending.push(d);
        pendingLen += d.length;
        if (pendingLen >= (LIVE_RATE * CHUNK_MS) / 1000) flush();
      }).catch(() => null);
      if (s.closed) return s.tap?.stop();
      let t: DachiLiveToken;
      try {
        t = await tokenRef.current();
      } catch {
        s.tap?.stop();
        s.tap = null;
        return;
      }
      if (s.closed) return s.tap?.stop();
      const ws = new WebSocket(liveUrl(t));
      s.ws = ws;
      ws.onopen = () => {
        for (const m of queue.splice(0)) ws.send(m);
      };
      ws.onmessage = (e) => {
        let msg: { message_type?: string; text?: string };
        try {
          msg = JSON.parse(String(e.data));
        } catch {
          return;
        }
        const next = foldLive(now.current, msg);
        if (next !== now.current) {
          now.current = next;
          setWords(next);
        }
        if (msg.message_type === 'committed_transcript' && s.done) s.done();
      };
      ws.onerror = () => s.done?.();
      ws.onclose = () => s.done?.();
    })();
    s.flush = flush;
    s.send = send;
    return () => {
      // the stop: finish() has taken over the socket (or the page went away)
      s.tap?.stop();
      s.tap = null;
      if (!s.done) {
        s.closed = true;
        try {
          s.ws?.close();
        } catch {
          /* closed */
        }
      }
    };
  }, [stream, enabled]);

  /** the stop: the last audio committed, the last words waited for (briefly), then the socket closed */
  const finish = useCallback(async (): Promise<string> => {
    const s = session.current;
    session.current = null;
    if (!s) return liveText(now.current);
    const ws = s.ws;
    if (ws && ws.readyState === WebSocket.OPEN) {
      await new Promise<void>((resolve) => {
        const t = setTimeout(resolve, FINISH_MS);
        s.done = () => (clearTimeout(t), resolve());
        try {
          s.flush();
          s.send('', true);
        } catch {
          resolve();
        }
      });
    }
    s.closed = true;
    s.tap?.stop();
    try {
      ws?.close();
    } catch {
      /* closed */
    }
    // a partial never committed still counts: it was on the screen
    return liveText(now.current);
  }, []);

  return { text: liveText(words), finish };
}
