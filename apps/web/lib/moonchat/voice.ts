/**
 * EXPERIMENTAL free voice for the Moon friend chat: the browser's own speechSynthesis (on device, no cost, nothing is sent anywhere).
 * Each friend gets a deterministic profile (pitch spread 1.3-2.0, rate 0.9-1.3) so that every friend sounds like their own odd little character.
 * Pure parts (profile, cleanup, queue) are tested with a mocked speechSynthesis; the browser parts are thin. Spec: design/spec/moon-core/VOICE-READING.md
 */

export type VoiceProfile = { voicePref: number; pitch: number; rate: number; /** prefer a female-sounding Japanese voice */ female?: boolean };
/** Bati's own voice (owner 12/21: a high, cute character voice; free on-device speech; pitch 2 is the maximum the browser allows) */
export const BATI_VOICE_ID = 'bati';
export const BATI_PROFILE: VoiceProfile = { voicePref: 0, pitch: 1.9, rate: 1.1, female: true };
export const BATI_SAMPLE = 'バティだよ、きょうは なにを つくろうか';
export type VoiceOverride = Partial<VoiceProfile> & { voiceURI?: string };
export type VoiceOverrides = Record<string, VoiceOverride>;

export const PITCH_MIN = 0; export const PITCH_MAX = 2;
export const RATE_MIN = 0.5; export const RATE_MAX = 2;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** a small stable hash of the friend id (FNV-1a) */
export function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** the friend's default voice: always the same for the same id; pitch 1.3-2.0, rate 0.9-1.3 */
export function profileFor(id: string): VoiceProfile {
  if (id === BATI_VOICE_ID) return { ...BATI_PROFILE };
  const h = hashId(id);
  const a = (h % 1000) / 999;
  const b = (Math.imul(h ^ 0x9e3779b9, 2654435761) >>> 0) % 1000 / 999;
  return { voicePref: (h >>> 10) % 8, pitch: Math.round((1.3 + a * 0.7) * 100) / 100, rate: Math.round((0.9 + b * 0.4) * 100) / 100 };
}

/** the profile with the owner's lab tuning on top (clamped) */
export function resolveProfile(id: string, o?: VoiceOverrides): VoiceProfile & { voiceURI?: string } {
  const base = profileFor(id); const x = o?.[id];
  if (!x) return base;
  return { female: base.female, voicePref: Math.max(0, Math.floor(num(x.voicePref, base.voicePref))), pitch: clamp(num(x.pitch, base.pitch), PITCH_MIN, PITCH_MAX), rate: clamp(num(x.rate, base.rate), RATE_MIN, RATE_MAX), voiceURI: x.voiceURI };
}

const EMOJI = /[\p{Extended_Pictographic}\p{Emoji_Presentation}\u200d\ufe0f\u20e3]/gu;
/** what is read: no emoji, no sticker/mark markers like [:happy:] or {{..}}, no URLs, no lone symbols; null when nothing speakable is left */
export function cleanForSpeech(text: string): string | null {
  const s = text
    .replace(/\[[:#@][^\]]*\]|\{\{[^}]*\}\}|:[a-z0-9_+-]{2,}:/gi, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(EMOJI, ' ')
    .replace(/[~〜♪♫♬☆★♡♥*_#<>^]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+([、。！？!?,.])/g, '$1')
    .trim();
  return /[\p{L}\p{N}]/u.test(s) ? s : null;
}

export type VoiceLike = { name: string; lang: string; voiceURI: string; localService?: boolean };
const isJa = (v: VoiceLike) => /^ja([-_]|$)/i.test(v.lang);
/** Japanese voices first (ja-JP before other ja), then the rest; stable */
export function japaneseVoices<T extends VoiceLike>(all: readonly T[]): T[] {
  return all.filter(isJa).sort((a, b) => Number(/^ja[-_]JP$/i.test(b.lang)) - Number(/^ja[-_]JP$/i.test(a.lang)));
}
/** the voice for a friend: the owner's pick if still there, else the deterministic preference among Japanese voices; null = none (the browser default is used) */
const FEMALE_NAME = /kyoko|o-?ren|nanami|haruka|mizuki|ayumi|sayaka|ichiro-?no|female|google\s*日本語|女/i;
export function pickVoice<T extends VoiceLike>(all: readonly T[], p: { voicePref: number; voiceURI?: string; female?: boolean }): T | null {
  if (p.voiceURI) { const m = all.find((v) => v.voiceURI === p.voiceURI); if (m) return m; }
  let ja = japaneseVoices(all);
  if (p.female) ja = [...ja.filter((v) => FEMALE_NAME.test(v.name) && !/ichiro/i.test(v.name)), ...ja.filter((v) => !FEMALE_NAME.test(v.name) || /ichiro/i.test(v.name))];
  return ja.length ? ja[p.voicePref % ja.length] : null;
}

/** the minimum of speechSynthesis / SpeechSynthesisUtterance the queue needs (so it can be mocked) */
export type SynthLike = {
  speak(u: any): void; cancel(): void; pause?(): void; resume?(): void; getVoices(): VoiceLike[];
  speaking?: boolean; pending?: boolean;
  addEventListener?(t: string, f: () => void): void; removeEventListener?(t: string, f: () => void): void;
};
export type UtteranceCtor = new (text: string) => { text: string; lang: string; pitch: number; rate: number; volume: number; voice: any; onend: any; onerror: any };

export type VoiceQueue = {
  /** a user gesture: speak a silent utterance so iOS lets later speech start */
  unlock(): void;
  /** queue one display line for a friend (own lines must never be passed here) */
  say(friendId: string, text: string): boolean;
  /** stop everything now (tap-skip / flush / leaving / mute) */
  cancel(): void;
  setOverrides(o: VoiceOverrides): void;
  setEnabled(on: boolean): void;
  voices(): VoiceLike[];
  /** speak a sample with this profile now (the lab's ためす) */
  test(friendId: string, text?: string): void;
  readonly count: number;
};

export function createVoiceQueue(synth: SynthLike, Utt: UtteranceCtor, o: { enabled?: boolean; overrides?: VoiceOverrides; onChange?: () => void } = {}): VoiceQueue {
  let enabled = !!o.enabled; let overrides: VoiceOverrides = o.overrides ?? {}; let unlocked = false; let count = 0;
  const speakNow = (text: string, id: string) => {
    const pr = resolveProfile(id, overrides);
    const u = new Utt(text);
    u.lang = 'ja-JP'; u.pitch = pr.pitch; u.rate = pr.rate; u.volume = 1;
    const v = pickVoice(synth.getVoices(), pr); if (v) { u.voice = v; u.lang = v.lang || 'ja-JP'; }
    count++;
    const end = () => { count = Math.max(0, count - 1); o.onChange?.(); };
    u.onend = end; u.onerror = end;
    // iOS: a stuck (paused) queue is freed by resume(); cancel() first when something is wedged
    if (synth.speaking === false && synth.pending) synth.cancel();
    synth.speak(u);
    synth.resume?.();
  };
  return {
    unlock() { if (unlocked) return; unlocked = true; try { const u = new Utt(' '); u.volume = 0; u.lang = 'ja-JP'; synth.speak(u); } catch { /* ignore */ } },
    say(id, text) { if (!enabled) return false; const t = cleanForSpeech(text); if (!t) return false; try { speakNow(t, id); return true; } catch { return false; } },
    cancel() { count = 0; try { synth.cancel(); } catch { /* ignore */ } },
    setOverrides(x) { overrides = x; },
    setEnabled(on) { enabled = on; if (!on) { count = 0; try { synth.cancel(); } catch { /* ignore */ } } },
    voices() { try { return synth.getVoices(); } catch { return []; } },
    test(id, text = id === BATI_VOICE_ID ? BATI_SAMPLE : 'こんにちは。きょうは、おつきさまがきれいだね。') { try { synth.cancel(); speakNow(text, id); } catch { /* ignore */ } },
    get count() { return count; },
  };
}

// ---- browser side
export const VOICE_LS = 'obolo.moonchat.voice';
export const VOICE_TUNE_LS = 'obolo.moonchat.voice.tune';
export const readVoiceOn = (q?: string | null): boolean => {
  if (q === '1') return true; if (q === '0') return false;
  try { return localStorage.getItem(VOICE_LS) === '1'; } catch { return false; }
};
export const saveVoiceOn = (on: boolean) => { try { localStorage.setItem(VOICE_LS, on ? '1' : '0'); } catch { /* not saved */ } };
export const readTune = (): VoiceOverrides => { try { const v = JSON.parse(localStorage.getItem(VOICE_TUNE_LS) ?? '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
export const saveTune = (t: VoiceOverrides) => { try { localStorage.setItem(VOICE_TUNE_LS, JSON.stringify(t)); } catch { /* not saved */ } };

export const voiceSupported = (): boolean => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
/** the browser queue (null where speechSynthesis is missing) */
export function browserVoiceQueue(o: Parameters<typeof createVoiceQueue>[2] = {}): VoiceQueue | null {
  if (!voiceSupported()) return null;
  return createVoiceQueue(window.speechSynthesis as unknown as SynthLike, SpeechSynthesisUtterance as unknown as UtteranceCtor, o);
}
/** voices arrive late (iOS/Chrome): call back now and on voiceschanged */
export function onVoices(cb: (v: VoiceLike[]) => void): () => void {
  if (!voiceSupported()) { cb([]); return () => {}; }
  const s = window.speechSynthesis; const f = () => cb(s.getVoices());
  f(); s.addEventListener('voiceschanged', f);
  return () => s.removeEventListener('voiceschanged', f);
}
/** a plain-words hint for the lab: no voice / no Japanese voice / which voice is used (pitch effect cannot be detected: the owner listens) */
export function voiceHint(all: readonly VoiceLike[], supported = true): string {
  if (!supported) return 'このブラウザでは声が使えません';
  if (!all.length) return '声の一覧をまっています';
  const ja = japaneseVoices(all);
  return ja.length ? `にほんごの声：${ja.length}こ（高さが変わらない声もあります。きいて決めてください）` : 'にほんごの声が見つかりません（設定>アクセシビリティ>読み上げコンテンツ>声）';
}
