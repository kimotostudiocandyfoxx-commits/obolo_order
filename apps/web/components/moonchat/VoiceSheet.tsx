'use client';

import { useEffect, useState } from 'react';
import { PITCH_MAX, PITCH_MIN, RATE_MAX, RATE_MIN, japaneseVoices, onVoices, resolveProfile, voiceHint, voiceSupported, type VoiceLike, type VoiceOverrides, type VoiceQueue } from '@/lib/moonchat/voice';
import { FONT } from './TypeLine';

const CREAM = '#fff4d8';
const NIGHT = '#1d1633';

/** LAB ONLY (?voicelab=1): tune pitch / rate / voice per friend on the device and listen. Not part of the production-style UI. */
export function VoiceSheet({ ids, names, queue, tune, onTune, onClose, initial }: { ids: readonly string[]; names: Record<string, string>; queue: VoiceQueue | null; tune: VoiceOverrides; onTune: (t: VoiceOverrides) => void; onClose: () => void; initial: string }) {
  const [id, setId] = useState(initial);
  const [voices, setVoices] = useState<VoiceLike[]>([]);
  useEffect(() => onVoices(setVoices), []);
  const ja = japaneseVoices(voices);
  const pr = resolveProfile(id, tune);
  const set = (patch: Partial<{ pitch: number; rate: number; voiceURI: string }>) => onTune({ ...tune, [id]: { ...tune[id], ...patch } });
  const shown = pr.voiceURI && ja.find((v) => v.voiceURI === pr.voiceURI) ? pr.voiceURI : ja.length ? ja[pr.voicePref % ja.length].voiceURI : '';
  const row = { display: 'flex', alignItems: 'center', gap: 8, margin: '6px 0' } as const;
  const btn = { padding: '3px 10px', borderRadius: 999, border: `2px solid ${CREAM}`, background: 'transparent', color: CREAM, fontFamily: FONT, fontSize: 13, cursor: 'pointer' } as const;
  return (
    <div data-voice-sheet onClick={(e) => e.stopPropagation()} style={{ position: 'absolute', left: 10, top: 44, width: 'min(340px, calc(100% - 20px))', maxHeight: 'calc(100% - 60px)', overflowY: 'auto', zIndex: 8, padding: '10px 12px', borderRadius: 14, background: 'rgba(29,22,51,0.92)', color: CREAM, fontFamily: FONT, fontSize: 13, border: `2px solid ${CREAM}` }}>
      <div style={{ ...row, justifyContent: 'space-between', margin: 0 }}><b>こえの設定</b><button style={btn} onClick={onClose}>とじる</button></div>
      <div data-voice-hint style={{ opacity: 0.85, margin: '4px 0 6px', lineHeight: 1.4 }}>{voiceHint(voices, voiceSupported())}</div>
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
        {ids.map((x) => <button key={x} data-vs-friend={x} onClick={() => setId(x)} style={{ ...btn, padding: '1px 7px', fontSize: 12, background: x === id ? CREAM : 'transparent', color: x === id ? NIGHT : CREAM }}>{names[x] ?? x}</button>)}
      </div>
      <label style={row}><span style={{ width: 44 }}>たかさ</span><input data-vs-pitch type="range" min={PITCH_MIN} max={PITCH_MAX} step={0.05} value={pr.pitch} onChange={(e) => set({ pitch: Number(e.target.value) })} style={{ flex: 1 }} /><span style={{ width: 34 }}>{pr.pitch.toFixed(2)}</span></label>
      <label style={row}><span style={{ width: 44 }}>はやさ</span><input data-vs-rate type="range" min={RATE_MIN} max={RATE_MAX} step={0.05} value={pr.rate} onChange={(e) => set({ rate: Number(e.target.value) })} style={{ flex: 1 }} /><span style={{ width: 34 }}>{pr.rate.toFixed(2)}</span></label>
      <label style={row}><span style={{ width: 44 }}>こえ</span>
        <select data-vs-voice value={shown} onChange={(e) => set({ voiceURI: e.target.value })} style={{ flex: 1, minWidth: 0, fontFamily: FONT, fontSize: 13 }}>
          {!ja.length && <option value="">（なし）</option>}
          {ja.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name}{v.localService === false ? '（ネット）' : ''}</option>)}
        </select>
      </label>
      <div style={{ ...row, justifyContent: 'space-between' }}>
        <button data-vs-test style={btn} onClick={() => { queue?.unlock(); queue?.test(id); }}>ためす</button>
        <button style={btn} onClick={() => { const t = { ...tune }; delete t[id]; onTune(t); }}>もどす</button>
      </div>
    </div>
  );
}
