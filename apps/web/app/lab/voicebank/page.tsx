'use client';

import { useEffect, useRef, useState } from 'react';
import { type Bank, loadBank, plan, render, type Style, type SynthEvent } from '@/lib/voicebank/synth';

/**
 * /lab/voicebank (client 2026-12-14): a chat line read aloud in a member's own voice, made on the device from a
 * per-member mora bank — ¥0 a message. Test voices are voices we own (KIMORIN, Bati), never a real member.
 */
const SAMPLES = ['おはよう！今日もいい天気だね。', 'ねえ、さっきの曲すごくよかったよ！', 'え、ほんとに？ありがとう。', '土星のライブ、一緒に行こうよ。', 'ちょっと待ってて、すぐ戻るね。'];
// readings of the samples (kuromoji on the server would give these for any line)
const READINGS: Record<string, string> = {
  'おはよう！今日もいい天気だね。': 'おはよう！きょうもいいてんきだね。',
  'ねえ、さっきの曲すごくよかったよ！': 'ねえ、さっきのきょくすごくよかったよ！',
  'え、ほんとに？ありがとう。': 'え、ほんとに？ありがとう。',
  '土星のライブ、一緒に行こうよ。': 'どせいのらいぶ、いっしょにいこうよ。',
  'ちょっと待ってて、すぐ戻るね。': 'ちょっとまってて、すぐもどるね。',
};

export default function VoiceBankLab() {
  const ctxRef = useRef<AudioContext | null>(null);
  const [list, setList] = useState<{ id: string; label: string }[]>([]);
  const [voice, setVoice] = useState('');
  const [style, setStyle] = useState<Style>('clear');
  const [text, setText] = useState(SAMPLES[0]);
  const [bank, setBank] = useState<Bank | null>(null);
  const [info, setInfo] = useState('');
  const [now, setNow] = useState<SynthEvent | null>(null);

  useEffect(() => {
    void fetch('/lab/voicebank/index.json').then((r) => r.json()).then((j: { banks: { id: string; label: string }[] }) => {
      setList(j.banks);
      setVoice(j.banks[0]?.id ?? '');
    });
  }, []);
  useEffect(() => {
    if (!voice) return;
    const ctx = (ctxRef.current ??= new AudioContext());
    const t0 = performance.now();
    setBank(null);
    void loadBank(ctx, `/lab/voicebank/${voice}.json`).then((b) => {
      setBank(b);
      setInfo(`バンク ${Math.round((b.bytes ?? 0) / 1024)} KB・${Object.keys(b.units).length} 音・読み込み ${Math.round(performance.now() - t0)} ms`);
    });
  }, [voice]);

  const play = () => {
    const ctx = ctxRef.current;
    if (!ctx || !bank) return;
    void ctx.resume();
    const t0 = performance.now();
    const p = plan(bank, READINGS[text] ?? text, style, Date.now() % 1000);
    const start = ctx.currentTime + 0.05;
    render(ctx, bank, p, style, ctx.destination, start);
    setInfo((s) => `${s.split('・合成')[0]}・合成 ${(performance.now() - t0).toFixed(1)} ms`);
    for (const e of p.events) setTimeout(() => setNow(e), (start - ctx.currentTime + e.t) * 1000);
    setTimeout(() => setNow(null), (start - ctx.currentTime + p.total) * 1000);
  };

  return (
    <main style={{ minHeight: '100dvh', padding: 16, background: '#1b1420', color: '#f4ead8', fontFamily: 'sans-serif' }}>
      <h1 style={{ fontSize: 20 }}>声のバンク（自分の声で読み上げ・1通0円）</h1>
      <p style={{ fontSize: 12, opacity: 0.7 }}>テスト用の声はアプリのキャラクターの声だけ（KIMORIN・バティ）。本物のメンバーの声は使っていません。</p>
      <label style={{ display: 'block', margin: '12px 0 4px' }}>声</label>
      <select value={voice} onChange={(e) => setVoice(e.target.value)} style={{ width: '100%', padding: 8 }}>
        {list.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
      </select>
      <div style={{ display: 'flex', gap: 8, margin: '12px 0' }}>
        {(['clear', 'cute'] as Style[]).map((s) => (
          <button key={s} onClick={() => setStyle(s)} style={{ flex: 1, padding: 10, background: style === s ? '#c8553d' : '#3a2c3f', color: '#fff', border: 0, borderRadius: 8 }}>
            {s === 'clear' ? 'はっきり' : 'かわいく'}
          </button>
        ))}
      </div>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} style={{ width: '100%', padding: 8, fontSize: 16 }} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '8px 0' }}>
        {SAMPLES.map((s) => <button key={s} onClick={() => setText(s)} style={{ fontSize: 12, padding: '4px 8px' }}>{s.slice(0, 8)}…</button>)}
      </div>
      <button onClick={play} disabled={!bank} style={{ width: '100%', padding: 14, fontSize: 18, background: '#e0b04a', border: 0, borderRadius: 10 }}>
        {bank ? '読み上げる' : '読み込み中…'}
      </button>
      <p style={{ fontSize: 12, marginTop: 8 }}>{info}</p>
      <div style={{ fontSize: 40, textAlign: 'center', height: 56 }} data-mora={now?.mora ?? ''} data-vowel={now?.vowel ?? ''}>
        {now?.mora || ' '}
      </div>
      <p style={{ fontSize: 12, opacity: 0.7 }}>口の形（母音）: {now?.vowel ?? '—'}　※漢字の読みは見本の5文だけ。他の文の漢字は音の数だけ合わせた仮の音になります。</p>
    </main>
  );
}
